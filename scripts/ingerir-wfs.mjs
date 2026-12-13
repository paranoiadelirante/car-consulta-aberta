#!/usr/bin/env node
/**
 * Ingestão reproduzível de um recorte real dos dados públicos do SICAR.
 *
 * Fonte oficial pública (sem login, sem CAPTCHA): GeoServer do SICAR,
 * workspace "sicar", uma camada por UF: sicar:sicar_imoveis_<uf>.
 * Campos públicos conhecidos: cod_imovel, status_imovel (AT/PE/SU/CA),
 * tipo_imovel (IRU/AST/PCT), condicao, area (ha). Nenhum dado pessoal
 * de proprietário é publicado nesse serviço — e este script descarta
 * qualquer campo com cara de dado pessoal, por defesa em profundidade.
 *
 * Uso:
 *   node scripts/ingerir-wfs.mjs --uf=ac --limite=500 --saida=data/recorte-ac.json
 *   node scripts/ingerir-wfs.mjs --uf=sp --municipio=3550308   (filtro por código IBGE no cod_imovel)
 *
 * Gentileza com o servidor público: uma requisição por execução, limite
 * padrão baixo, User-Agent identificado. Não rode em loop.
 */
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true];
}));
const uf = String(args.uf || 'ac').toLowerCase();
const limite = Math.min(Number(args.limite || 500), 5000);
const saida = args.saida || `data/recorte-${uf}.json`;

const params = new URLSearchParams({
  service: 'WFS', version: '2.0.0', request: 'GetFeature',
  typeNames: `sicar:sicar_imoveis_${uf}`,
  outputFormat: 'application/json', count: String(limite),
});
if (args.municipio) params.set('cql_filter', `cod_imovel LIKE '${uf.toUpperCase()}-${args.municipio}-%'`);
const url = `https://geoserver.car.gov.br/geoserver/sicar/wfs?${params}`;
console.log('Consultando fonte oficial:', url);

const r = await fetch(url, { signal: AbortSignal.timeout(120000),
  headers: { 'User-Agent': 'car-consulta-aberta (ingestao dados publicos SICAR; contato via GitHub)' } });
if (!r.ok) { console.error('Fonte oficial respondeu', r.status); process.exit(1); }
const geo = await r.json();
const features = geo.features || [];
console.log('Feições recebidas:', features.length);

const imoveis = features.map((f) => {
  const p = { ...f.properties };
  for (const k of Object.keys(p)) if (/cpf|cnpj|nome|propriet|possuidor|email|telefone/i.test(k)) delete p[k];
  return {
    cod_imovel: p.cod_imovel ?? null,
    municipio: p.municipio ?? p.nom_municipio ?? 'não consta',
    uf: uf.toUpperCase(),
    area_ha: p.area ?? p.area_ha ?? null,
    modulos_fiscais: p.modulos_fiscais ?? null,
    status: p.status_imovel ?? p.status ?? null,
    tipo: p.tipo_imovel ?? p.tipo ?? null,
    data_cadastro: p.data_cadastro ?? p.dat_cadastro ?? null,
    app_ha: p.app_ha ?? null,
    reserva_legal_ha: p.reserva_legal_ha ?? null,
    vegetacao_nativa_ha: p.vegetacao_nativa_ha ?? null,
    area_consolidada_ha: p.area_consolidada_ha ?? null,
    area_recompor_ha: p.area_recompor_ha ?? null,
    hidrografia: p.hidrografia ?? null,
    campos_brutos: p,
  };
});

const pacote = {
  meta: {
    rotulo: 'DADOS REAIS — SICAR dados públicos (GeoServer WFS oficial)',
    fonte: url, gerado_em: new Date().toISOString(),
    recorte: `UF ${uf.toUpperCase()}${args.municipio ? ' município IBGE ' + args.municipio : ''} (limite ${limite})`,
    observacao: 'Campos de áreas temáticas (APP/RL/etc.) vêm de camadas separadas do WFS e entram na ingestão completa da aceleração; aqui constam os campos da camada de imóveis.',
  },
  imoveis,
};
const texto = JSON.stringify(pacote, null, 2);
writeFileSync(saida, texto);
console.log('Salvo em', saida, '| sha256:', createHash('sha256').update(texto).digest('hex').slice(0, 16));
