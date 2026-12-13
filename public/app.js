const $ = (s) => document.querySelector(s);
let selecionado = null;
const jornal = JSON.parse(localStorage.getItem('car-jornal') || '[]');
const STATUS = { AT: 'Ativo', PE: 'Aguardando análise', SU: 'Suspenso', CA: 'Cancelado' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ha = (v) => (v == null ? 'não consta' : `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} hectares`);

async function carregarBanner() {
  try {
    const r = await fetch('/api/resumo'); const d = await r.json();
    $('#banner').textContent =
      `Atenção: os imóveis mostrados aqui são dados de exemplo, inventados para demonstração — não são imóveis reais. ` +
      `São ${d.total_imoveis} cadastros de exemplo, somando ${ha(d.area_total_ha)}. ` +
      `A consulta com código de verdade, no sistema oficial, fica no fim da página.`;
  } catch { $('#banner').textContent = 'Não conseguimos carregar as informações agora. Tente recarregar a página.'; }
}

async function carregarPainel() {
  try {
    const r = await fetch('/api/resumo'); const d = await r.json();
    const ind = d.indicadores || {};
    const cartao = (valor, rotulo) => `<li class="indicador"><strong>${esc(valor)}</strong><span>${esc(rotulo)}</span></li>`;
    $('#painel').innerHTML = `<ul class="indicadores">
      ${cartao(ind.total_imoveis ?? d.total_imoveis, 'cadastros de exemplo nesta página')}
      ${cartao(`${ind.aguardando_percentual ?? 0}%`, 'aguardam análise do órgão estadual')}
      ${cartao(ha(ind.tamanho_tipico_ha), 'é o tamanho do imóvel típico daqui')}
      ${cartao(ind.pequenos_ate_4_modulos ?? 'não consta', 'são imóveis pequenos (até 4 módulos fiscais)')}
      ${cartao(ha(ind.area_a_recompor_total_ha), 'precisam recuperar a vegetação, somando todos')}
    </ul>
    <p><small>Números calculados na hora a partir dos dados de exemplo desta página. Com dados reais, os mesmos números vêm da fonte oficial.</small></p>`;
  } catch { $('#painel').innerHTML = '<p>Não conseguimos carregar os números agora.</p>'; }
}

async function buscar(ev) {
  if (ev) ev.preventDefault();
  const q = $('#q').value.trim(), status = $('#status').value, minArea = $('#minArea').value;
  const params = new URLSearchParams({ q, status });
  if (minArea) params.set('minArea', minArea);
  $('#expCsv').href = `/api/export?format=csv&${params}`;
  $('#expGeo').href = `/api/export?format=geojson&${params}`;
  $('#resumo').textContent = 'Procurando…';
  try {
    const r = await fetch(`/api/imoveis?${params}`); const d = await r.json();
    $('#resumo').textContent = d.total === 0
      ? 'Nenhum imóvel de exemplo bate com essa busca. Confira a escrita ou limpe os filtros para ver todos.'
      : d.total === 1 ? 'Encontramos 1 imóvel. Toque nele para ler a ficha explicada.'
        : `Encontramos ${d.total} imóveis. Toque em um deles para ler a ficha explicada.`;
    $('#lista').innerHTML = d.imoveis.map((i) => `
      <li><button type="button" data-cod="${esc(i.cod_imovel)}" aria-label="Ver ficha do imóvel ${esc(i.cod_imovel)}">
        <span class="cartao-topo"><span class="cod">${esc(i.cod_imovel)}</span>
        <span class="selo selo-${esc(i.status)}">${esc(STATUS[i.status] || i.status)}</span></span>
        <span class="cartao-info">${esc(i.municipio)}/${esc(i.uf)} · ${ha(i.area_ha)}</span>
      </button></li>`).join('');
    document.querySelectorAll('#lista button').forEach((b) => b.addEventListener('click', () => abrirFicha(b.dataset.cod)));
    return d.imoveis;
  } catch {
    $('#resumo').textContent = 'Algo deu errado na busca. Verifique sua conexão e tente de novo.';
    return [];
  }
}

function barraVisual(barra) {
  const partes = barra.filter((p) => p.percentual != null && p.percentual > 0);
  if (!partes.length) return '<p>Não consta a divisão das áreas deste imóvel.</p>';
  const total = partes.reduce((a, p) => a + p.percentual, 0);
  const segmentos = partes.map((p) =>
    `<span class="segmento" style="width:${Math.min(p.percentual, 100)}%;background:${esc(p.cor)}"
      title="${esc(p.nome)}: ${esc(ha(p.hectares))} (${p.percentual.toLocaleString('pt-BR')}% do imóvel)"></span>`).join('');
  const legenda = barra.map((p) => `
    <li><span class="amostra" style="background:${esc(p.cor)}" aria-hidden="true"></span>
    <strong>${esc(p.nome)}:</strong> ${p.percentual == null ? 'não consta' : `${ha(p.hectares)} (${p.percentual.toLocaleString('pt-BR')}% do imóvel)`}</li>`).join('');
  return `<div class="barra" role="img" aria-label="Divisão das áreas do imóvel: ${esc(partes.map((p) => `${p.nome} ${p.percentual.toLocaleString('pt-BR')}%`).join(', '))}">${segmentos}</div>
    <ul class="legenda">${legenda}</ul>
    ${total > 100 ? '<p><small>As partes somam mais que o todo porque algumas áreas se sobrepõem no cadastro — veja os sinais abaixo.</small></p>' : ''}`;
}

async function abrirFicha(cod) {
  selecionado = cod;
  $('#ficha').innerHTML = '<p>Carregando a ficha…</p>';
  try {
    const r = await fetch(`/api/imovel?cod=${encodeURIComponent(cod)}`); const d = await r.json();
    if (!r.ok) {
      $('#ficha').innerHTML = `<p>Não encontramos esse imóvel nos dados de exemplo.
        Se o código for de verdade, use a consulta no sistema oficial, no fim da página.</p>`;
      return;
    }
    const sit = d.situacao_explicada;
    const conversa = d.conversa.map((frase) => `<p class="conversa">${esc(frase)}</p>`).join('');
    const areas = d.areas_detalhe.map((a) => `
      <li class="area-card">
        <strong>${esc(a.nome)}</strong>
        <span class="area-valor">${esc(a.valor)}</span>
        <span class="area-explicacao">${esc(a.explicacao)}</span>
        <small>Termo técnico: ${esc(a.termo_tecnico)}</small>
      </li>`).join('');
    const sinais = d.sinais.length
      ? `<ul class="sinais">${d.sinais.map((s) => `<li class="nivel-${esc(s.nivel)}">${esc(s.texto)}</li>`).join('')}</ul>`
      : '<p>Nenhum sinal de atenção apareceu nas conferências automáticas. Isso não é um atestado — só quer dizer que nada chamou atenção nessas regras simples.</p>';
    $('#ficha').innerHTML = `
      <h3>Imóvel ${esc(d.cod_imovel)}</h3>
      <p class="semaforo semaforo-${esc(sit.cor)}"><span class="luz" aria-hidden="true"></span>
        <strong>${esc(sit.rotulo)}.</strong> ${esc(sit.explicacao)}</p>
      ${conversa}
      ${d.comparacao ? `<p class="comparacao">${esc(d.comparacao.texto)}</p>` : ''}
      <h4>Como o imóvel se divide</h4>
      ${barraVisual(d.barra)}
      <h4>Cada área, explicada</h4>
      <ul class="areas">${areas}</ul>
      <h4>Sinais que merecem uma conferida</h4>
      ${sinais}
      <p><em>${esc(d.aviso)}</em></p>
      <details class="tecnico"><summary>Para técnicos: detalhes do cadastro</summary>
        <p>Tipo: ${esc(d.tipo)} · Módulos fiscais: ${esc(d.modulos_fiscais)} ·
        Cadastrado em: ${esc(d.data_cadastro)} · Município: ${esc(d.municipio)}</p>
      </details>`;
    $('#ficha').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch {
    $('#ficha').innerHTML = '<p>Algo deu errado ao carregar a ficha. Tente de novo.</p>';
  }
}

function desenharJornal() {
  $('#jornal').innerHTML = jornal.slice().reverse().map((e) => `
    <li><strong>${esc(new Date(e.quando).toLocaleString('pt-BR'))}</strong> — “${esc(e.pergunta)}”<br>
    Resposta: ${esc(e.resposta)}<br>
    Consulta executada: <code>${esc(e.consulta)}</code> · Fonte: ${esc(e.fonte)} ·
    Impressão digital da base: <code>${esc(e.hash_dataset)}</code></li>`).join('')
    || '<li>Nenhuma consulta ainda. Faça uma pergunta acima.</li>';
}

async function perguntar(texto) {
  const params = new URLSearchParams({ q: texto });
  if (selecionado) params.set('cod', selecionado);
  $('#resposta').innerHTML = '<p>Pensando com base nos dados…</p>';
  try {
    const r = await fetch(`/api/pergunta?${params}`); const d = await r.json();
    $('#resposta').innerHTML = `<div class="resposta-caixa"><p>${esc(d.resposta)}</p>
      <details class="tecnico"><summary>Para técnicos: como cheguei a essa resposta</summary>
      <p><small>Consulta: <code>${esc(d.consulta)}</code> · Fonte: ${esc(d.fonte)} ·
      Impressão digital da base: <code>${esc(d.hash_dataset)}</code></small></p></details></div>`;
    jornal.push({ quando: d.respondido_em, pergunta: texto, resposta: d.resposta, consulta: d.consulta, fonte: d.fonte, hash_dataset: d.hash_dataset });
    localStorage.setItem('car-jornal', JSON.stringify(jornal.slice(-200)));
    desenharJornal();
  } catch {
    $('#resposta').innerHTML = '<p>Algo deu errado. Verifique sua conexão e tente de novo.</p>';
  }
}

$('#busca').addEventListener('submit', buscar);
$('#ver-todos').addEventListener('click', () => {
  $('#q').value = ''; $('#status').value = ''; $('#minArea').value = ''; buscar();
});
$('#ver-exemplo').addEventListener('click', async () => {
  $('#q').value = ''; $('#status').value = ''; $('#minArea').value = '';
  const lista = await buscar();
  if (lista.length) abrirFicha(lista[0].cod_imovel);
});
$('#pergunta-form').addEventListener('submit', (ev) => { ev.preventDefault(); const t = $('#pergunta').value.trim(); if (t) perguntar(t); });
document.querySelectorAll('.sugestoes button').forEach((b) => b.addEventListener('click', () => perguntar(b.dataset.p)));
$('#exportar-jornal').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(jornal, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'registro-de-consultas.json'; a.click();
});
$('#aovivo-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const cod = $('#aovivo-cod').value.trim();
  if (!cod) { $('#aovivo-resposta').innerHTML = '<p>Digite o código do cadastro para consultar.</p>'; return; }
  $('#aovivo-resposta').innerHTML = '<p>Consultando o sistema oficial do governo… pode levar alguns segundos.</p>';
  try {
    const r = await fetch(`/api/ao-vivo?cod=${encodeURIComponent(cod)}`); const d = await r.json();
    $('#aovivo-resposta').innerHTML = r.ok
      ? `<div class="resposta-caixa"><p><strong>Encontrado no sistema oficial</strong>
         (consultado em ${esc(new Date(d.consultado_em).toLocaleString('pt-BR'))}).</p>
         <details class="tecnico" open><summary>Dados públicos retornados</summary>
         <pre>${esc(JSON.stringify(d.propriedades, null, 2))}</pre></details></div>`
      : `<div class="resposta-caixa"><p>${esc(d.erro)}</p>
         <p>Confira se o código foi digitado completo, com os traços. Se estiver certo,
         o sistema oficial pode estar fora do ar no momento — tente mais tarde.</p></div>`;
  } catch { $('#aovivo-resposta').innerHTML = '<p>Não conseguimos falar com o sistema oficial agora. Tente de novo em alguns minutos.</p>'; }
});

carregarBanner(); carregarPainel(); buscar(); desenharJornal();
