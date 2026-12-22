import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerPreco, formatarPreco, textoPeriodo, textoValidade, trechos, capacidades, celulas, dividir, mudarCapacidade } from './formato.ts';

test('lerPreco aceita vírgula, ponto, milhar e R$', () => {
  assert.equal(lerPreco('5,99'), 5.99);
  assert.equal(lerPreco('5.99'), 5.99);
  assert.equal(lerPreco('R$ 1.234,50'), 1234.5);
  assert.equal(lerPreco('12'), 12);
  assert.equal(lerPreco('3,9'), 3.9);
  assert.equal(lerPreco(''), null);
});

test('formatarPreco', () => {
  assert.equal(formatarPreco('5,9'), 'R$ 5,90');
  assert.equal(formatarPreco('1234.5'), 'R$ 1.234,50');
  assert.equal(formatarPreco('abc'), '');
});

test('textoValidade preenche dia e datas', () => {
  const t = textoValidade('somente **{dia} ({data})** até {data_completa}', '2026-10-14');
  assert.equal(t, 'somente **quarta-feira (14/10)** até 14/10/2026');
});

test('trechos separa negrito', () => {
  assert.deepEqual(trechos('a **b** c'), [
    { texto: 'a ', negrito: false },
    { texto: 'b', negrito: true },
    { texto: ' c', negrito: false },
  ]);
});

test('celulas e dividir', () => {
  const a = { x: 0, y: 0, w: 800, h: 600 };
  assert.equal(celulas(a, 4).length, 4);
  assert.deepEqual(celulas(a, 3)[2], { x: 200, y: 300, w: 400, h: 300 });
  assert.deepEqual(celulas(a, 1)[0], a);
  assert.deepEqual(celulas(a, 2)[1], { x: 400, y: 0, w: 400, h: 600 });
  assert.deepEqual(dividir([1, 2, 3, 4, 5], capacidades([], 5, 4)), [[1, 2, 3, 4], [5]]);
});

test('textoPeriodo', () => {
  assert.equal(textoPeriodo('2026-12-21', '2026-12-27'), 'Ofertas válidas de **21/12 a 27/12** ou enquanto durarem os nossos estoques.');
});

test('mudar a quantidade de uma arte não mexe nas outras', () => {
  assert.deepEqual(mudarCapacidade([4, 4, 4], 12, 1, 1), [4, 1, 3, 4]);
  assert.deepEqual(mudarCapacidade([4, 1, 3, 4], 12, 1, 2), [4, 2, 2, 4]);
  assert.deepEqual(mudarCapacidade([4, 1, 1, 4], 10, 1, 2), [4, 2, 4]);
  // última arte incompleta: guarda lugar para os próximos produtos
  assert.deepEqual(mudarCapacidade([4, 1], 5, 1, 2), [4, 2]);
  assert.deepEqual(mudarCapacidade([4, 4], 7, 1, 1), [4, 1, 2]);
  assert.deepEqual(capacidades([4, 2], 5, 4), [4, 2]);
  assert.deepEqual(capacidades([4, 1], 6, 4), [4, 1, 4]);
});
