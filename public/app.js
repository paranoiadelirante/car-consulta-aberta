const $ = (s) => document.querySelector(s);
let selecionado = null;
const jornal = JSON.parse(localStorage.getItem('car-jornal') || '[]');
const STATUS = { AT: 'Ativo', PE: 'Pendente', SU: 'Suspenso', CA: 'Cancelado' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function carregarBanner() {
  try {
    const r = await fetch('/api/resumo'); const d = await r.json();
    $('#banner').textContent = `${d.fonte.rotulo}. Recorte: ${d.fonte.recorte} — ${d.total_imoveis} imóveis, ${d.area_total_ha.toLocaleString('pt-BR')} ha. Hash da base: ${d.hash_dataset}.`;
  } catch { $('#banner').textContent = 'Não foi possível carregar o resumo da fonte.'; }
}

async function buscar(ev) {
  if (ev) ev.preventDefault();
  const q = $('#q').value.trim(), status = $('#status').value, minArea = $('#minArea').value;
  const params = new URLSearchParams({ q, status });
  if (minArea) params.set('minArea', minArea);
  $('#expCsv').href = `/api/export?format=csv&${params}`;
  $('#expGeo').href = `/api/export?format=geojson&${params}`;
  const r = await fetch(`/api/imoveis?${params}`); const d = await r.json();
  $('#resumo').textContent = `${d.total} imóvel(is) encontrado(s) neste recorte.`;
  $('#lista').innerHTML = d.imoveis.map((i) => `
    <li><button type="button" data-cod="${esc(i.cod_imovel)}">
      <span class="cod">${esc(i.cod_imovel)}</span>
      <span class="selo ${esc(i.status)}">${esc(STATUS[i.status] || i.status)}</span><br>
      ${esc(i.municipio)}/${esc(i.uf)} — ${Number(i.area_ha).toLocaleString('pt-BR')} ha
    </button></li>`).join('') || '<li>Nenhum imóvel bate com esses filtros neste recorte.</li>';
  document.querySelectorAll('#lista button').forEach((b) => b.addEventListener('click', () => abrirFicha(b.dataset.cod)));
}

async function abrirFicha(cod) {
  selecionado = cod;
  const r = await fetch(`/api/imovel?cod=${encodeURIComponent(cod)}`); const d = await r.json();
  if (!r.ok) { $('#ficha').innerHTML = `<p>${esc(d.erro)}</p>`; return; }
  const linhas = Object.entries(d.areas).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('');
  const sinais = d.sinais.length
    ? `<ul class="sinais">${d.sinais.map((s) => `<li class="nivel-${esc(s.nivel)}">${esc(s.texto)}</li>`).join('')}</ul>`
    : '<p>Nenhum sinal de consistência acionado pelas regras atuais.</p>';
  $('#ficha').innerHTML = `
    <h3>${esc(d.cod_imovel)}</h3>
    <p><strong>Município:</strong> ${esc(d.municipio)} · <strong>Situação:</strong> ${esc(d.situacao)} ·
    <strong>Tipo:</strong> ${esc(d.tipo)} · <strong>Área total:</strong> ${esc(d.area_total)} ·
    <strong>Módulos fiscais:</strong> ${esc(d.modulos_fiscais)} · <strong>Cadastro em:</strong> ${esc(d.data_cadastro)}</p>
    <table><caption class="kicker">Áreas declaradas, traduzidas</caption>${linhas}</table>
    <h4>Sinais de consistência (regras públicas)</h4>${sinais}
    <p><em>${esc(d.aviso)}</em></p>`;
  $('#ficha').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function desenharJornal() {
  $('#jornal').innerHTML = jornal.slice().reverse().map((e) => `
    <li><strong>${esc(new Date(e.quando).toLocaleString('pt-BR'))}</strong> — “${esc(e.pergunta)}”<br>
    Resposta: ${esc(e.resposta)}<br>
    Consulta executada: <code>${esc(e.consulta)}</code> · Fonte: ${esc(e.fonte)} · Hash: <code>${esc(e.hash_dataset)}</code></li>`).join('')
    || '<li>Nenhuma consulta ainda. Faça uma pergunta acima.</li>';
}

async function perguntar(texto) {
  const params = new URLSearchParams({ q: texto });
  if (selecionado) params.set('cod', selecionado);
  const r = await fetch(`/api/pergunta?${params}`); const d = await r.json();
  $('#resposta').innerHTML = `<div class="resposta-caixa"><p>${esc(d.resposta)}</p>
    <p><small>Consulta: <code>${esc(d.consulta)}</code> · Fonte: ${esc(d.fonte)} · Hash: <code>${esc(d.hash_dataset)}</code></small></p></div>`;
  jornal.push({ quando: d.respondido_em, pergunta: texto, resposta: d.resposta, consulta: d.consulta, fonte: d.fonte, hash_dataset: d.hash_dataset });
  localStorage.setItem('car-jornal', JSON.stringify(jornal.slice(-200)));
  desenharJornal();
}

$('#busca').addEventListener('submit', buscar);
$('#pergunta-form').addEventListener('submit', (ev) => { ev.preventDefault(); const t = $('#pergunta').value.trim(); if (t) perguntar(t); });
document.querySelectorAll('.sugestoes button').forEach((b) => b.addEventListener('click', () => perguntar(b.dataset.p)));
$('#exportar-jornal').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(jornal, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'jornal-de-consultas.json'; a.click();
});
$('#aovivo-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const cod = $('#aovivo-cod').value.trim(); if (!cod) return;
  $('#aovivo-resposta').innerHTML = '<p>Consultando o serviço oficial…</p>';
  try {
    const r = await fetch(`/api/ao-vivo?cod=${encodeURIComponent(cod)}`); const d = await r.json();
    $('#aovivo-resposta').innerHTML = r.ok
      ? `<div class="resposta-caixa"><p><strong>Fonte:</strong> ${esc(d.fonte)} (${esc(new Date(d.consultado_em).toLocaleString('pt-BR'))})</p><pre>${esc(JSON.stringify(d.propriedades, null, 2))}</pre></div>`
      : `<div class="resposta-caixa"><p>${esc(d.erro)}</p></div>`;
  } catch { $('#aovivo-resposta').innerHTML = '<p>Erro de rede ao consultar.</p>'; }
});

carregarBanner(); buscar(); desenharJornal();
