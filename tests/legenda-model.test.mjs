import test from 'node:test';
import assert from 'node:assert/strict';
import { partySeries, aggregateSeries, rankExtremes, legendRate } from '../src/data/legenda.js';

test('history retains every party, missing elections and true zeroes', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({
    ano: 2024,
    id_partido: i,
    partido: 'Sigla ' + i,
    legenda: i,
    nominais: 100,
  }));
  const series = partySeries(rows, 'VEREADOR');
  assert.equal(series.length, 12);
  assert.equal(series.find((s) => s.id === '0').points.find((p) => p.ano === 2024).valor, 0);
  assert.equal(series[0].points.find((p) => p.ano === 2020).valor, null);
  assert.ok(series.every((s) => s.points.every((p) => p.ano % 4 === 0)));
});
test('aggregate uses vote counts rather than a mean of party percentages', () => {
  const rows = [
    { ano: 2024, legenda: 90, nominais: 10 },
    { ano: 2024, legenda: 10, nominais: 890 },
  ];
  assert.equal(aggregateSeries(rows, 'VEREADOR').points.at(-1).valor, 10);
  assert.equal(legendRate(null, 10), null);
  assert.equal(legendRate(0, 0), null);
  assert.equal(legendRate(0, 10), 0);
  assert.equal(legendRate(-1, 10), null);
});
test('rankings preserve zeroes and never repeat a territory in both groups', () => {
  const rows = Array.from({ length: 6 }, (_, i) => ({
    id: String(i),
    nome: 'Lugar ' + i,
    valor: i,
  }));
  const result = rankExtremes([...rows, { id: 'missing', valor: null }]);
  assert.equal(result.count, 6);
  assert.equal(result.top.length, 3);
  assert.equal(result.bottom.length, 3);
  assert.equal(result.bottom[0].valor, 0);
  assert.equal(new Set([...result.top, ...result.bottom].map((r) => r.id)).size, 6);
  assert.equal(rankExtremes([rows[0]]).single.length, 1);
});
