import test from 'node:test';
import assert from 'node:assert/strict';
import { buscar, porCodigo, ficha, sinais, perguntar, resumo, exportarCSV, exportarGeoJSON, dataset } from '../lib/core.js';

test('dataset de demonstração está rotulado como fictício', () => {
  assert.match(dataset.meta.rotulo, /DEMONSTRAÇÃO/);
  assert.ok(dataset.imoveis.length >= 10);
});
test('busca por código e por status', () => {
  assert.equal(buscar({ q: 'AAAA1111' }).length, 1);
  assert.ok(buscar({ status: 'PE' }).every((i) => i.status === 'PE'));
  assert.ok(buscar({ minArea: 100 }).every((i) => i.area_ha >= 100));
});
test('ficha traduz e marca não consta', () => {
  const f = ficha(porCodigo('EX-0000001-DDDD4444'));
  assert.equal(f.situacao, 'Suspenso');
  assert.ok(Object.values(f.areas).some((v) => v === 'não consta'));
});
test('regras de consistência disparam nos casos certos', () => {
  const regras = (cod) => sinais(porCodigo(cod)).map((s) => s.regra);
  assert.ok(regras('EX-0000001-BBBB2222').includes('app-zero-com-agua'));
  assert.ok(regras('EX-0000001-EEEE5555').includes('soma-de-areas'));
  assert.ok(regras('EX-0000001-HHHH8888').includes('status-cancelado'));
  assert.equal(regras('EX-0000001-CCCC3333').length, 0);
});
test('agente responde com consulta e fonte; fora do escopo, declara', () => {
  const a = perguntar('Quantos imóveis estão aguardando análise?');
  assert.match(a.resposta, /pendentes/); assert.ok(a.consulta.includes('PE')); assert.ok(a.hash_dataset);
  const b = perguntar('Qual o nome do dono do imóvel?');
  assert.match(b.resposta, /Não consigo responder/);
});
test('agente responde área a recompor do selecionado e não consta', () => {
  assert.match(perguntar('tem área a recompor?', 'EX-0000001-BBBB2222').resposta, /Sim/);
  assert.match(perguntar('tem área a recompor?', 'EX-0000001-DDDD4444').resposta, /não consta/);
});
test('resumo e exportações', () => {
  const r = resumo(); assert.equal(r.total_imoveis, dataset.imoveis.length); assert.ok(r.hash_dataset);
  assert.ok(exportarCSV(buscar({})).startsWith('cod_imovel;'));
  const g = exportarGeoJSON(buscar({ status: 'AT' }));
  assert.equal(g.type, 'FeatureCollection'); assert.ok(g.features.length > 0);
});
test('nenhum campo pessoal no dataset', () => {
  for (const i of dataset.imoveis) for (const k of Object.keys(i)) assert.doesNotMatch(k, /cpf|nome|propriet/i);
});
