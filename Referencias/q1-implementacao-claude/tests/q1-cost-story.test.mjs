import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/features/questions/q01_custo_cadeira/story/costStory.js';

const row = { ano: 2024, candidaturas: 1000, com_valor: 800, eleitos: 100, total: 10_000_000, gasto_eleitos: 4_000_000, mediana: 30_000, valor: 100_000, corrigido: 100_000 };

test('cupom: total por cadeira = parte do eleito + parte dos derrotados', () => {
  const r = S.receiptOf(row);
  assert.equal(r.total, 100_000);
  assert.equal(r.eleito, 40_000);
  assert.equal(r.derrotados, 60_000);
  assert.equal(r.eleito + r.derrotados, r.total);
  assert.equal(r.cobertura, 80);
});

test('cupom: valores reais multiplicam pelo fator e sem fator ficam nominais', () => {
  assert.equal(S.receiptOf(row, 1.5, true).total, 150_000);
  assert.equal(S.receiptOf(row, null, true).real, false);
  assert.equal(S.receiptOf(row, 1.5, false).total, 100_000);
});

test('cupom: sem eleitos ou sem total não inventa número; gasto dos eleitos ausente não vira zero', () => {
  assert.equal(S.receiptOf({ ...row, eleitos: 0 }), null);
  assert.equal(S.receiptOf({ ...row, total: null }), null);
  const r = S.receiptOf({ ...row, gasto_eleitos: null });
  assert.equal(r.eleito, null);
  assert.equal(r.derrotados, null);
  assert.equal(r.total, 100_000);
});

test('de cada R$ 100: soma exata e proporção correta', () => {
  assert.deepEqual(S.hundredOf(row), { eleitos: 40, derrotados: 60 });
  const h = S.hundredOf({ ...row, total: 3, gasto_eleitos: 1 });
  assert.equal(h.eleitos + h.derrotados, 100);
  assert.equal(S.hundredOf({ ...row, gasto_eleitos: null }), null);
  assert.deepEqual(S.allocate([0, 0]), [0, 0]);
});

test('etiquetas: anos sem dados viram pendentes (2026) e o ano real vem do IPCA', () => {
  const t = S.tagsFor(S.TRACKS[1], [{ ano: 2018, valor: 2e6, corrigido: 2.78e6 }, { ano: 2022, valor: 3e6, corrigido: 3.29e6 }]);
  assert.deepEqual(t.map((x) => x.status), ['ok', 'ok', 'pending']);
  assert.equal(t[0].real, 2.78e6);
  assert.ok(Math.abs(t[0].wages - 2e6 / 954) < 1e-9);
  const fallback = S.tagsFor(S.TRACKS[0], [{ ano: 2024, valor: 1e5 }], { factors: { 2024: 1 } });
  assert.equal(fallback[1].real, 1e5);
});

test('variação real entre etiquetas', () => {
  assert.match(S.realChange({ ano: 2018, real: 100 }, { ano: 2022, real: 150 }), /50% mais cara que em 2018/);
  assert.match(S.realChange({ ano: 2018, real: 100 }, { ano: 2022, real: 80 }), /20% mais barata/);
  assert.match(S.realChange({ ano: 2018, real: 100 }, { ano: 2022, real: 100.2 }), /o mesmo que/);
  assert.equal(S.realChange({ ano: 2018, real: null }, { ano: 2022, real: 1 }), '');
});

test('escala em folhas de salário mínimo', () => {
  assert.deepEqual(S.scaleUnit(7), { unit: 1, full: 7, partial: 0 });
  assert.equal(S.scaleUnit(450).unit, 100);
  assert.equal(S.scaleUnit(450).full, 4);
  assert.ok(S.scaleUnit(2_000_000).unit >= 1000);
  assert.equal(S.scaleUnit(0), null);
});

const dist = { eleitos: 6, com_valor: 5, soma: 6000, mediana: 300, topo: [5000, 400, 300, 200, 100] };
test('tire as mais caras: a média cai rumo à mediana e respeita o limite', () => {
  assert.equal(S.trimMean(dist, 0), 1200);
  assert.equal(S.trimMean(dist, 1), 250);
  assert.ok(S.trimMean(dist, 1) < S.trimMean(dist, 0));
  assert.equal(S.trimLimit(dist), 4); // nunca remove todas as campanhas
  assert.equal(S.trimMean(dist, 99), S.trimMean(dist, 4));
  assert.equal(S.trimMean({ ...dist, com_valor: 0 }, 1), null);
  assert.match(S.trimText(dist, 1), /cai de R\$ 1\.200 para R\$ 250/);
});

test('hemiciclo: um assento por eleito, ordem esquerda→direita, partidos em cunhas', () => {
  const layout = S.seatLayout(72);
  assert.equal(layout.length, 72);
  assert.ok(layout.every((s, i) => i === 0 || layout[i - 1].theta >= s.theta));
  assert.equal(S.seatLayout(0).length, 0);
  const seats = S.arrangeSeats([
    { id: 1, partido: 'B', votos: 10, gastos: 100 }, { id: 2, partido: 'A', votos: 5, gastos: 0 },
    { id: 3, partido: 'A', votos: 9, gastos: null }, { id: 4, partido: 'B', votos: 1, gastos: 50 },
  ], 70);
  assert.deepEqual(seats.map((s) => s.id), [3, 2, 1, 4]);
  assert.deepEqual(seats.map((s) => s.state), ['ausente', 'zero', 'informado', 'informado']);
  assert.equal(seats[2].total, 170);
  assert.equal(seats[0].total, 70);
  assert.deepEqual(S.quorum(seats), { informado: 2, zero: 1, ausente: 1, total: 4 });
});

const bands = [1, 2, 3, 4].map((f) => ({ faixa: f, candidaturas: 250, eleitos: f * 10, taxa: f * 10, minimo: (f - 1) * 1000, maximo: f * 1000 }));
test('simulador: faixa pelo gasto e controle logarítmico', () => {
  assert.equal(S.bandForSpend(bands, 500).faixa, 1);
  assert.equal(S.bandForSpend(bands, 1000).faixa, 1);
  assert.equal(S.bandForSpend(bands, 2500).faixa, 3);
  assert.equal(S.bandForSpend(bands, 99999).faixa, 4);
  assert.equal(S.bandForSpend([], 10), null);
  assert.equal(S.spendFromSlider(0, 100, 100000), 100);
  assert.equal(S.spendFromSlider(1, 100, 100000), 100000);
  assert.equal(S.spendFromSlider(0.5, 100, 100000), Math.round(10 ** 3.5));
  assert.match(S.queueText(bands[2], 2500), /faixa 3.*30 de cada 100 se elegeram/);
});
