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
/** Só letras e números: "ex 0000001 aaaa" encontra "EX-0000001-AAAA1111". */
const compacto = (s) => norm(s).replace(/[^a-z0-9]/g, '');

export function buscar({ q = '', status = '', minArea = null, maxArea = null } = {}) {
  return dataset.imoveis.filter((i) => {
    if (q && !compacto(i.cod_imovel).includes(compacto(q)) && !norm(i.municipio).includes(norm(q))) return false;
    if (status && i.status !== status) return false;
    if (minArea != null && !(i.area_ha >= minArea)) return false;
    if (maxArea != null && !(i.area_ha <= maxArea)) return false;
    return true;
  });
}

export function porCodigo(cod) {
  return dataset.imoveis.find((i) => compacto(i.cod_imovel) === compacto(cod)) || null;
}

const fmt = (v, suf = ' hectares') => (v == null ? 'não consta' : `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}${suf}`);

/**
 * Área em linguagem de gente: hectares + comparação concreta.
 * 1 hectare = 10.000 m² ≈ 1,4 campo de futebol (campo oficial ≈ 0,714 ha).
 */
export function formatarArea(v) {
  if (v == null) return 'não consta';
  const ha = Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  if (v === 0) return '0 hectares (nada declarado)';
  const campos = v / 0.714;
  const comp = campos < 1
    ? 'menos de um campo de futebol'
    : `cerca de ${campos.toLocaleString('pt-BR', { maximumFractionDigits: campos < 10 ? 1 : 0 })} campos de futebol`;
  return `${ha} hectares (${comp})`;
}

/** Situação do cadastro explicada para quem nunca viu o CAR. */
export const SITUACAO_EXPLICADA = {
  AT: { rotulo: 'Cadastro ativo', cor: 'verde',
    explicacao: 'O cadastro está valendo no sistema. Isso não é um atestado de que está tudo certo com o meio ambiente — a análise detalhada é do órgão estadual.' },
  PE: { rotulo: 'Aguardando análise', cor: 'ambar',
    explicacao: 'O cadastro foi enviado e ainda espera a análise do órgão estadual, ou uma resposta de quem declarou. Isso é muito comum e não é punição.' },
  SU: { rotulo: 'Cadastro suspenso', cor: 'vermelho',
    explicacao: 'O cadastro está suspenso no sistema e não deve ser usado como prova de regularidade até o órgão estadual esclarecer a situação.' },
  CA: { rotulo: 'Cadastro cancelado', cor: 'vermelho',
    explicacao: 'Este cadastro foi cancelado e não vale mais. Ele continua aparecendo aqui só como registro histórico.' },
};
export function situacaoExplicada(status) {
  return SITUACAO_EXPLICADA[status] || { rotulo: 'Situação não consta', cor: 'ambar',
    explicacao: 'Não consta a situação deste cadastro nos dados que temos.' };
}

/** Regras determinísticas de consistência. Indicativos de triagem, nunca julgamento. */
export function sinais(i) {
  const out = [];
  const soma = ['app_ha', 'reserva_legal_ha', 'area_consolidada_ha']
    .map((k) => i[k]).filter((v) => v != null).reduce((a, b) => a + b, 0);
  if (i.area_ha != null && soma > i.area_ha * 1.02) {
    out.push({ regra: 'soma-de-areas', nivel: 'atencao',
      texto: `Somando a área de preservação, a reserva de mata e a área já ocupada, dá ${fmt(soma)} — mais que o tamanho total declarado do imóvel (${fmt(i.area_ha)}). Às vezes essas áreas se sobrepõem de verdade; outras vezes é erro de declaração. Vale conferir com o órgão estadual.` });
  }
  if (i.hidrografia && i.app_ha === 0) {
    out.push({ regra: 'app-zero-com-agua', nivel: 'atencao',
      texto: 'O cadastro diz que há rio, córrego ou nascente no imóvel, mas a área de preservação das margens consta como zero. Margens de água costumam precisar de uma faixa protegida com mata.' });
  }
  if (i.reserva_legal_ha != null && i.area_ha > 0 && i.reserva_legal_ha / i.area_ha < 0.2) {
    out.push({ regra: 'reserva-legal-baixa', nivel: 'info',
      texto: `A reserva de mata nativa declarada (${fmt(i.reserva_legal_ha)}) é menos de um quinto do imóvel. A regra geral pede pelo menos um quinto, mas há exceções previstas em lei (propriedade pequena, compensação em outra área etc.). É só um sinal para conferir, não quer dizer que esteja irregular.` });
  }
  if (i.area_recompor_ha != null && i.area_recompor_ha > 0) {
    out.push({ regra: 'area-a-recompor', nivel: 'info',
      texto: `Consta uma área de ${fmt(i.area_recompor_ha)} que precisa recuperar a vegetação, segundo o próprio cadastro.` });
  }
  const faltantes = ['app_ha', 'reserva_legal_ha', 'area_recompor_ha'].filter((k) => i[k] == null);
  if (faltantes.length) {
    out.push({ regra: 'dados-faltantes', nivel: 'info',
      texto: 'Algumas informações não constam neste cadastro. Sem elas, parte da leitura fica incompleta — por isso mostramos "não consta" em vez de chutar um número.' });
  }
  if (i.status === 'PE') out.push({ regra: 'status-pendente', nivel: 'info', texto: 'Este cadastro ainda aguarda a análise do órgão estadual, ou uma resposta de quem declarou. Isso é comum e não é punição.' });
  if (i.status === 'SU') out.push({ regra: 'status-suspenso', nivel: 'atencao', texto: 'Este cadastro está suspenso no sistema. Só o órgão estadual pode confirmar o motivo e a situação oficial.' });
  if (i.status === 'CA') out.push({ regra: 'status-cancelado', nivel: 'atencao', texto: 'Este cadastro foi cancelado e não deve ser usado como prova de regularidade.' });
  return out;
}

/** Cada área com nome de gente primeiro; o termo técnico vem depois, explicado. */
export const AREAS = [
  { campo: 'app_ha', nome: 'Área de preservação das margens', termo: 'Área de Preservação Permanente (APP)',
    explicacao: 'Faixa perto de rios, córregos e nascentes que deve ficar com mata, para proteger a água.', cor: '#2e6b34' },
  { campo: 'reserva_legal_ha', nome: 'Reserva de mata nativa', termo: 'Reserva Legal',
    explicacao: 'Parte do imóvel que a lei manda manter com vegetação natural. A regra geral é pelo menos um quinto do imóvel, com exceções.', cor: '#5a8a4a' },
  { campo: 'vegetacao_nativa_ha', nome: 'Mata e vegetação natural', termo: 'Vegetação nativa',
    explicacao: 'Quanto de mata e vegetação natural foi declarado no imóvel.', cor: '#8fae6b' },
  { campo: 'area_consolidada_ha', nome: 'Área já ocupada há muito tempo', termo: 'Área consolidada',
    explicacao: 'Parte já usada para plantação ou criação desde antes de 2008, quando a lei atual foi desenhada.', cor: '#c8a24a' },
  { campo: 'area_recompor_ha', nome: 'Área que precisa recuperar a vegetação', termo: 'Área a recompor',
    explicacao: 'Parte que o próprio cadastro indica que precisa voltar a ter vegetação.', cor: '#b3613c' },
];

export function ficha(i) {
  if (!i) return null;
  const sit = situacaoExplicada(i.status);
  const preservado = (i.app_ha || 0) + (i.reserva_legal_ha || 0);
  const conversa = [
    i.area_ha == null
      ? 'O tamanho total deste imóvel não consta no cadastro.'
      : `Este imóvel tem ${formatarArea(i.area_ha)}, em ${i.municipio}/${i.uf}.`,
    (i.app_ha == null && i.reserva_legal_ha == null)
      ? 'Não consta quanto dele deve ficar preservado.'
      : `Desse total, ${formatarArea(preservado)} são de preservação declarada (margens de água + reserva de mata).`,
    i.area_recompor_ha == null
      ? 'Não consta se há área precisando recuperar a vegetação.'
      : i.area_recompor_ha > 0
        ? `E ${formatarArea(i.area_recompor_ha)} precisam recuperar a vegetação, segundo o cadastro.`
        : 'Não consta área precisando recuperar a vegetação.',
    `Situação do cadastro: ${sit.rotulo.toLowerCase()}. ${sit.explicacao}`,
  ];
  const barra = AREAS
    .filter((a) => ['app_ha', 'reserva_legal_ha', 'area_consolidada_ha', 'area_recompor_ha'].includes(a.campo))
    .map((a) => ({
      nome: a.nome, cor: a.cor, hectares: i[a.campo],
      percentual: (i[a.campo] != null && i.area_ha > 0)
        ? Math.round((i[a.campo] / i.area_ha) * 1000) / 10 : null,
    }));
  return {
    cod_imovel: i.cod_imovel,
    municipio: `${i.municipio}/${i.uf}`,
    situacao: STATUS[i.status] || 'não consta',
    situacao_explicada: sit,
    conversa,
    barra,
    tipo: TIPO[i.tipo] || 'não consta',
    area_total: formatarArea(i.area_ha),
    area_total_ha: i.area_ha,
    modulos_fiscais: i.modulos_fiscais == null ? 'não consta' : i.modulos_fiscais.toLocaleString('pt-BR'),
    data_cadastro: i.data_cadastro || 'não consta',
    areas: Object.fromEntries(AREAS.map((a) => [
      `${a.nome} (${a.termo}) — ${a.explicacao}`, formatarArea(i[a.campo]),
    ])),
    areas_detalhe: AREAS.map((a) => ({
      nome: a.nome, termo_tecnico: a.termo, explicacao: a.explicacao,
      valor: formatarArea(i[a.campo]), hectares: i[a.campo],
    })),
    sinais: sinais(i),
    comparacao: comparacao(i),
    aviso: 'Os sinais abaixo são apenas indícios para conferir, calculados por regras públicas e simples. Eles não dizem se o imóvel está regular ou irregular — quem decide isso é o órgão estadual.',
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
    indicadores: indicadores(),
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
  if (/dono|proprietario|possuidor|cpf|cnpj/.test(p)) {
    return resp('Não consigo responder isso: os dados públicos do CAR não trazem nome de dono, e nós nunca mostramos dado pessoal. Posso responder sobre tamanho, situação e áreas do cadastro.', 'nenhuma consulta executada (dado pessoal não consta da base pública)');
  }

  if (/percentual|porcentagem|proporcao/.test(p)) {
    const n = im.filter((i) => i.status === 'PE').length;
    return resp(im.length ? `${Math.round((n / im.length) * 100)}% dos cadastros do recorte aguardam análise (${n} de ${im.length}).` : 'O recorte está vazio.', "COUNT(status='PE') / COUNT(*)");
  }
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
  if (/tipico|mediana|tamanho comum/.test(p)) {
    const t = mediana(im.map((i) => i.area_ha));
    return resp(t == null ? 'Não consta o tamanho dos imóveis do recorte.' : `O imóvel típico deste recorte tem ${formatarArea(t)}. Usamos o valor do meio para um imóvel gigante não distorcer a conta.`, 'MEDIAN(area_ha)');
  }
  if (/pequeno|modulo/.test(p)) {
    const n = im.filter((i) => i.modulos_fiscais != null && i.modulos_fiscais <= 4).length;
    return resp(`${n} de ${im.length} cadastros são de imóveis pequenos (até 4 módulos fiscais, a medida que a lei usa para definir pequena propriedade).`, 'COUNT(*) WHERE modulos_fiscais <= 4');
  }
  return resp('Não consigo responder isso com os dados do recorte. Posso responder sobre: total de imóveis, pendentes/cancelados/suspensos, área total, maior imóvel, tamanho típico, imóveis pequenos, área a recompor e situação de um imóvel selecionado. Se o dado não sustenta a resposta, eu digo — não invento.', 'nenhuma consulta executada (pergunta fora do escopo dos dados)');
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

/** Mediana simples, para comparar sem distorcer com imóvel gigante. */
export function mediana(valores) {
  const v = valores.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const meio = Math.floor(v.length / 2);
  return v.length % 2 ? v[meio] : Math.round(((v[meio - 1] + v[meio]) / 2) * 10) / 10;
}

/** Indicadores do recorte em linguagem simples (padrão: resumo primeiro). */
export function indicadores() {
  const im = dataset.imoveis;
  const aguardando = im.filter((i) => i.status === 'PE').length;
  const pequenos = im.filter((i) => i.modulos_fiscais != null && i.modulos_fiscais <= 4).length;
  const recompor = im.filter((i) => i.area_recompor_ha > 0);
  return {
    total_imoveis: im.length,
    aguardando_analise: aguardando,
    aguardando_percentual: im.length ? Math.round((aguardando / im.length) * 100) : 0,
    tamanho_tipico_ha: mediana(im.map((i) => i.area_ha)),
    pequenos_ate_4_modulos: pequenos,
    com_area_a_recompor: recompor.length,
    area_a_recompor_total_ha: Math.round(recompor.reduce((a, i) => a + i.area_recompor_ha, 0) * 10) / 10,
    fonte: dataset.meta,
    hash_dataset: datasetHash,
  };
}

/** Comparação honesta do imóvel com o recorte (contexto, não julgamento). */
export function comparacao(i) {
  if (!i) return null;
  const im = dataset.imoveis;
  const tipico = mediana(im.map((x) => x.area_ha));
  const maiores = im.filter((x) => x.area_ha != null && i.area_ha != null && x.area_ha > i.area_ha).length;
  return {
    tamanho_tipico_ha: tipico,
    texto: i.area_ha == null || tipico == null
      ? 'Não dá para comparar o tamanho porque ele não consta.'
      : `Para comparar: o imóvel típico deste recorte tem ${formatarArea(tipico)}. ` +
        (i.area_ha >= tipico
          ? `Este é maior que o típico — só ${maiores} de ${im.length} cadastros do recorte são maiores que ele.`
          : `Este é menor que o típico — ${maiores} de ${im.length} cadastros do recorte são maiores que ele.`),
  };
}
