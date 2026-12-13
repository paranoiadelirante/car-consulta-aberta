import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buscar, porCodigo, ficha, formatarArea, situacaoExplicada, dataset } from '../lib/core.js';

test('formatarArea: hectares com comparação concreta, zero e não consta', () => {
  assert.equal(formatarArea(null), 'não consta');
  assert.match(formatarArea(0), /0 hectares/);
  assert.match(formatarArea(0.5), /menos de um campo de futebol/);
  assert.match(formatarArea(42.5), /^42,5 hectares \(cerca de 60 campos de futebol\)$/);
  assert.match(formatarArea(7.14), /10 campos de futebol/);
});

test('busca tolerante a formatação do código', () => {
  assert.equal(buscar({ q: 'ex 0000001 aaaa1111' }).length, 1);
  assert.equal(buscar({ q: 'EX0000001AAAA1111' }).length, 1);
  assert.ok(porCodigo('ex-0000001-aaaa 1111'));
  assert.ok(buscar({ q: 'exemplo' }).length >= 10);
});

test('ficha em conversa, sem sigla sem explicação', () => {
  for (const i of dataset.imoveis) {
    const f = ficha(i);
    const texto = [...f.conversa, ...Object.keys(f.areas), ...f.sinais.map((s) => s.texto), f.aviso].join(' ');
    // Nenhuma sigla técnica solta: APP só aparece com o nome por extenso antes.
    for (const m of texto.matchAll(/\bAPP\b/g)) assert.ok(texto.slice(0, m.index).includes('Preservação Permanente'), 'APP sem explicação antes');
    assert.doesNotMatch(texto, /WFS|GeoJSON|hash|dataset|endpoint|hidrografia|triagem/i);
    for (const a of f.areas_detalhe) {
      assert.ok(a.nome.length > 3 && a.explicacao.length > 20, a.nome);
    }
    assert.ok(f.conversa[0].includes('hectares') || f.conversa[0].includes('não consta'));
  }
});

test('situação explicada para leigo, pendente não é punição', () => {
  assert.match(situacaoExplicada('PE').explicacao, /não é punição/);
  assert.equal(situacaoExplicada('AT').cor, 'verde');
  assert.match(situacaoExplicada('XX').rotulo, /não consta/);
});

test('barra de proporção soma percentuais coerentes', () => {
  const f = ficha(porCodigo('EX-0000001-AAAA1111'));
  assert.equal(f.barra.length, 4);
  const app = f.barra[0];
  assert.equal(app.percentual, 7.5); // 3,2 de 42,5 ha
  const semDado = ficha(porCodigo('EX-0000001-DDDD4444'));
  assert.equal(semDado.barra[0].percentual, null); // não consta, nunca inventado
});

test('interface sem jargão na tela principal', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const visivel = html.replace(/<details[\s\S]*?<\/details>/g, '');
  assert.doesNotMatch(visivel, /WFS|GeoJSON|hash|dataset|endpoint|recorte|triagem/i);
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /dados de exemplo/i);
  assert.match(html, /para técnicos/i);
});
