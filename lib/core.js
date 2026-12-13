import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(join(here, '..', 'data', 'recorte-exemplo.json'), 'utf8');
export const dataset = JSON.parse(raw);
export const datasetHash = createHash('sha256').update(raw).digest('hex').slice(0, 16);

export const STATUS = {
  AT: 'Ativo',
  PE: 'Pendente (aguardando análise ou resposta)',
  SU: 'Suspenso',
  CA: 'Cancelado',
};
export const TIPO = {
  IRU: 'Imóvel rural',
  AST: 'Assentamento de reforma agrária',
  PCT: 'Povos e comunidades tradicionais',
};

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function buscar({ q = '', status = '', minArea = null, maxArea = null } = {}) {
  return dataset.imoveis.filter((i) => {
    if (q && !norm(i.cod_imovel).includes(norm(q)) && !norm(i.municipio).includes(norm(q))) return false;
    if (status && i.status !== status) return false;
    if (minArea != null && !(i.area_ha >= minArea)) return false;
    if (maxArea != null && !(i.area_ha <= maxArea)) return false;
    return true;
  });
}

export function porCodigo(cod) {
  return dataset.imoveis.find((i) => norm(i.cod_imovel) === norm(cod)) || null;
}

const fmt = (v, suf = ' ha') => (v == null ? 'não consta' : `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}${suf}`);

/** Regras determinísticas de consistência. Indicativos de triagem, nunca julgamento. */
export function sinais(i) {
  const out = [];
  const soma = ['app_ha', 'reserva_legal_ha', 'area_consolidada_ha']
    .map((k) => i[k]).filter((v) => v != null).reduce((a, b) => a + b, 0);
  if (i.area_ha != null && soma > i.area_ha * 1.02) {
    out.push({ regra: 'soma-de-areas', nivel: 'atencao',
      texto: `A soma de APP + Reserva Legal + área consolidada (${fmt(soma)}) passa da área total declarada (${fmt(i.area_ha)}). Pode ser sobreposição legítima de camadas ou erro de declaração — vale conferir.` });
  }
  if (i.hidrografia && i.app_ha === 0) {
    out.push({ regra: 'app-zero-com-agua', nivel: 'atencao',
      texto: 'Há hidrografia declarada, mas a Área de Preservação Permanente (APP) consta como zero. Rios e nascentes costumam exigir faixa de APP.' });
  }
  if (i.reserva_legal_ha != null && i.area_ha > 0 && i.reserva_legal_ha / i.area_ha < 0.2) {
    out.push({ regra: 'reserva-legal-baixa', nivel: 'info',
      texto: `A Reserva Legal declarada (${fmt(i.reserva_legal_ha)}) é menos de 20% da área total. Existem exceções legais (pequena propriedade, compensação etc.) — é um indicativo para triagem, não uma irregularidade.` });
  }
  if (i.area_recompor_ha != null && i.area_recompor_ha > 0) {
    out.push({ regra: 'area-a-recompor', nivel: 'info',
      texto: `Consta área a recompor de ${fmt(i.area_recompor_ha)} — vegetação que o cadastro indica precisar de recuperação.` });
  }
  const faltantes = ['app_ha', 'reserva_legal_ha', 'area_recompor_ha'].filter((k) => i[k] == null);
  if (faltantes.length) {
    out.push({ regra: 'dados-faltantes', nivel: 'info',
      texto: `Alguns campos não constam neste registro (${faltantes.join(', ')}). Sem eles, parte da análise não é possível.` });
  }
  if (i.status === 'PE') out.push({ regra: 'status-pendente', nivel: 'info', texto: 'Cadastro pendente: aguardando análise do órgão estadual ou resposta do declarante a uma notificação.' });
  if (i.status === 'SU') out.push({ regra: 'status-suspenso', nivel: 'atencao', texto: 'Cadastro suspenso no sistema. A situação oficial só o órgão estadual confirma.' });
  if (i.status === 'CA') out.push({ regra: 'status-cancelado', nivel: 'atencao', texto: 'Cadastro cancelado. Este registro não deve ser usado como prova de regularidade.' });
  return out;
}

export function ficha(i) {
  if (!i) return null;
  return {
    cod_imovel: i.cod_imovel,
    municipio: `${i.municipio}/${i.uf}`,
    situacao: STATUS[i.status] || 'não consta',
    tipo: TIPO[i.tipo] || 'não consta',
    area_total: fmt(i.area_ha),
    modulos_fiscais: i.modulos_fiscais == null ? 'não consta' : i.modulos_fiscais.toLocaleString('pt-BR'),
    data_cadastro: i.data_cadastro || 'não consta',
    areas: {
      'Área de Preservação Permanente (APP) — faixa protegida perto de rios e nascentes': fmt(i.app_ha),
      'Reserva Legal — parte do imóvel que deve manter vegetação nativa': fmt(i.reserva_legal_ha),
      'Vegetação nativa — mata/vegetação natural declarada': fmt(i.vegetacao_nativa_ha),
      'Área consolidada — área já ocupada por agricultura/pecuária antes de 2008': fmt(i.area_consolidada_ha),
      'Área a recompor — vegetação a recuperar segundo o cadastro': fmt(i.area_recompor_ha),
    },
    sinais: sinais(i),
    aviso: 'Sinais de consistência são indicativos de triagem calculados por regras públicas. Não são julgamento de regularidade ambiental; a situação oficial é a do órgão estadual no SICAR.',
  };
}

export function resumo() {
  const im = dataset.imoveis;
  const porStatus = {};
  for (const i of im) porStatus[i.status] = (porStatus[i.status] || 0) + 1;
  return {
    total_imoveis: im.length,
    area_total_ha: Math.round(im.reduce((a, i) => a + (i.area_ha || 0), 0) * 10) / 10,
    por_status: Object.fromEntries(Object.entries(porStatus).map(([k, v]) => [STATUS[k] || k, v])),
    com_area_a_recompor: im.filter((i) => i.area_recompor_ha > 0).length,
    fonte: dataset.meta,
    hash_dataset: datasetHash,
  };
}

/** Agente determinístico em PT: só responde o que o dado sustenta. */
export function perguntar(pergunta, codSelecionado = null) {
  const p = norm(pergunta);
  const im = dataset.imoveis;
  const base = { fonte: dataset.meta.rotulo, hash_dataset: datasetHash, consulta: null };
  const resp = (texto, consulta) => ({ resposta: texto, ...base, consulta });

  if (/quantos imoveis (tem|ha|existem)|total de imoveis|quantos cadastros/.test(p) && !/aguardando|pendente|cancelad|suspens/.test(p)) {
    return resp(`O recorte tem ${im.length} imóveis cadastrados.`, 'COUNT(*) sobre o recorte');
  }
  if (/aguardando|pendente|em analise/.test(p)) {
    const n = im.filter((i) => i.status === 'PE').length;
    return resp(`${n} imóveis estão pendentes (aguardando análise ou resposta a notificação), de ${im.length} no recorte.`, "COUNT(*) WHERE status='PE'");
  }
  if (/cancelad/.test(p)) {
    const n = im.filter((i) => i.status === 'CA').length;
    return resp(`${n} cadastro(s) cancelado(s) no recorte.`, "COUNT(*) WHERE status='CA'");
  }
  if (/suspens/.test(p)) {
    const n = im.filter((i) => i.status === 'SU').length;
    return resp(`${n} cadastro(s) suspenso(s) no recorte.`, "COUNT(*) WHERE status='SU'");
  }
  if (/area total|tamanho total|soma.*area/.test(p)) {
    const t = im.reduce((a, i) => a + (i.area_ha || 0), 0);
    return resp(`A área total declarada do recorte é ${fmt(Math.round(t * 10) / 10)}.`, 'SUM(area_ha)');
  }
  if (/maior imovel|maior area/.test(p)) {
    const m = [...im].sort((a, b) => b.area_ha - a.area_ha)[0];
    return resp(`O maior imóvel do recorte é ${m.cod_imovel}, com ${fmt(m.area_ha)} (situação: ${STATUS[m.status]}).`, 'ORDER BY area_ha DESC LIMIT 1');
  }
  if (/recompor/.test(p)) {
    if (codSelecionado) {
      const i = porCodigo(codSelecionado);
      if (!i) return resp('Não encontrei esse código no recorte.', `WHERE cod_imovel='${codSelecionado}'`);
      return resp(i.area_recompor_ha == null
        ? `Para ${i.cod_imovel}, a área a recompor não consta no registro.`
        : i.area_recompor_ha > 0
          ? `Sim. ${i.cod_imovel} tem ${fmt(i.area_recompor_ha)} de área a recompor declarada.`
          : `Não. ${i.cod_imovel} não declara área a recompor (zero).`,
        `SELECT area_recompor_ha WHERE cod_imovel='${i.cod_imovel}'`);
    }
    const lista = im.filter((i) => i.area_recompor_ha > 0);
    return resp(`${lista.length} imóveis declaram área a recompor, somando ${fmt(Math.round(lista.reduce((a, i) => a + i.area_recompor_ha, 0) * 10) / 10)}.`, 'WHERE area_recompor_ha > 0');
  }
  if (/situacao|status/.test(p) && codSelecionado) {
    const i = porCodigo(codSelecionado);
    if (!i) return resp('Não encontrei esse código no recorte.', `WHERE cod_imovel='${codSelecionado}'`);
    return resp(`A situação de ${i.cod_imovel} é: ${STATUS[i.status] || 'não consta'}.`, `SELECT status WHERE cod_imovel='${i.cod_imovel}'`);
  }
  return resp('Não consigo responder isso com os dados do recorte. Posso responder sobre: total de imóveis, pendentes/cancelados/suspensos, área total, maior imóvel, área a recompor e situação de um imóvel selecionado. Se o dado não sustenta a resposta, eu digo — não invento.', 'nenhuma consulta executada (pergunta fora do escopo dos dados)');
}

export function exportarCSV(lista) {
  const cols = ['cod_imovel', 'municipio', 'uf', 'area_ha', 'modulos_fiscais', 'status', 'tipo', 'data_cadastro', 'app_ha', 'reserva_legal_ha', 'vegetacao_nativa_ha', 'area_consolidada_ha', 'area_recompor_ha'];
  const esc = (v) => (v == null ? '' : `"${String(v).replace(/"/g, '""')}"`);
  return [cols.join(';'), ...lista.map((i) => cols.map((c) => esc(i[c])).join(';'))].join('\n');
}

export function exportarGeoJSON(lista) {
  return {
    type: 'FeatureCollection',
    fonte: dataset.meta.rotulo,
    observacao: 'Geometria não incluída neste recorte de demonstração; no recorte real, a geometria vem do WFS oficial do SICAR.',
    features: lista.map((i) => ({ type: 'Feature', geometry: null, properties: { ...i, situacao: STATUS[i.status] || null } })),
  };
}
