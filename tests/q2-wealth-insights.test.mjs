import test from 'node:test';
import assert from 'node:assert/strict';
import {
  riskRatio,
  medianRatio,
  notElectedShare,
  wilson,
  gainSplit,
  wealthInsights,
  buildTalk,
  smallGroup,
} from '../src/features/questions/q02_patrimonio_sucesso/wealthInsights.js';

const d1 = { faixa: 1, candidaturas: 5176, eleitos: 620, mediana: 3000, maximo: 7000, valor: 11.98 };
const d5 = { faixa: 5, candidaturas: 5542, eleitos: 1204, mediana: 80000, valor: 21.73 };
const d10 = { faixa: 10, candidaturas: 5104, eleitos: 1527, mediana: 916734, valor: 29.92 };
const zero = { faixa: 0, candidaturas: 69, eleitos: 11, mediana: 0, valor: 15.94, amostra_pequena: false };

test('razão de taxas D10/D1 ≈ 2,5 com IC 2,3–2,7', () => {
  const r = riskRatio(d10, d1);
  assert.ok(Math.abs(r.ratio - 2.5) < 0.01);
  assert.ok(Math.abs(r.low - 2.3) < 0.05);
  assert.ok(Math.abs(r.high - 2.7) < 0.05);
  assert.ok(Math.abs(r.percentMore - 150) < 1);
});

test('razão de medianas ≈ 306 e % que não se elege', () => {
  assert.ok(Math.abs(medianRatio(d10, d1) - 305.6) < 0.5);
  assert.ok(Math.abs(notElectedShare(d10) - 70.1) < 0.1);
  assert.ok(Math.abs(notElectedShare(d1) - 88.0) < 0.1);
});

test('Wilson do grupo zero: 11 de 69 → 9,1% a 26,3%', () => {
  const [lo, hi] = wilson(11, 69);
  assert.ok(Math.abs(lo - 9.1) < 0.2 && Math.abs(hi - 26.3) < 0.2);
});

test('grupo zero é pequeno demais: taxa do D1 cai dentro do seu IC', () => {
  const check = smallGroup(zero, d1);
  assert.equal(check.small, true);
  assert.equal(check.referenceInside, true);
});

test('ganho D1→D5 concentra ~54% do total (decis completos)', () => {
  const rows = [d1, d5, d10];
  const g = gainSplit(rows, 10);
  assert.ok(Math.abs(g.first - 9.75) < 0.1);
  assert.ok(Math.abs(g.firstShare - 54) < 1);
  assert.equal(gainSplit(rows, 4), null);
});

test('wealthInsights e fala sem decis 5 não quebram', () => {
  const ins = wealthInsights({ bins: 10, rows: [zero, d1, d10], summary: { candidaturas: 100, conhecidos: 90 } });
  assert.equal(ins.gain, null);
  assert.equal(ins.coverage.semPatrimonio, 10);
  assert.match(buildTalk(ins), /1 em cada 8/);
  assert.equal(wealthInsights({ rows: [d1] }), null);
});
