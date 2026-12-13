import test from 'node:test';
import assert from 'node:assert/strict';
import { mediana, indicadores, comparacao, ficha, perguntar, dataset } from '../lib/core.js';

test('mediana não distorce com imóvel gigante', () => {
  assert.equal(mediana([1, 2, 1000]), 2);
  assert.equal(mediana([]), null);
});
test('indicadores do recorte batem com os dados', () => {
  const ind = indicadores();
  assert.equal(ind.total_imoveis, dataset.imoveis.length);
  assert.ok(ind.aguardando_percentual >= 0 && ind.aguardando_percentual <= 100);
  assert.ok(ind.tamanho_tipico_ha > 0);
});
test('comparação explica sem julgar', () => {
  const c = comparacao(dataset.imoveis[0]);
  assert.match(c.texto, /imóvel típico/);
  assert.doesNotMatch(c.texto, /irregular|ilegal/i);
});
test('ficha traz comparação', () => {
  assert.ok(ficha(dataset.imoveis[0]).comparacao.texto.length > 10);
});
test('agente responde tamanho típico, pequenos e percentual', () => {
  assert.match(perguntar('Qual o tamanho típico?').resposta, /típico/);
  assert.match(perguntar('Quantos são imóveis pequenos?').resposta, /módulos fiscais/);
  assert.match(perguntar('Qual o percentual aguardando análise?').resposta, /%/);
});
test('agente continua não inventando', () => {
  assert.match(perguntar('Quem é o dono do maior imóvel?').resposta, /Não consigo|não invento/);
});
