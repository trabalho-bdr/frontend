import test from 'node:test';
import assert from 'node:assert/strict';
import { overviewOffices, partyChanges, voteRate } from '../src/data/legendaStory.js';

test('overview weighs vote counts and keeps cargo elections separate', () => {
  const rows = [
    { cargo: 'VEREADOR', ano: 2020, legenda: 1, nominais: 9 },
    { cargo: 'VEREADOR', ano: 2020, legenda: 0, nominais: 90 },
    { cargo: 'VEREADOR', ano: 2024, legenda: 2, nominais: 98 },
    { cargo: 'DEPUTADO FEDERAL', ano: 2022, legenda: 50, nominais: 50 },
  ];
  const result = overviewOffices(rows, ['VEREADOR', 'DEPUTADO FEDERAL']);
  assert.deepEqual(result[0].points, [
    { ano: 2020, valor: 1 },
    { ano: 2024, valor: 2 },
  ]);
  assert.deepEqual(result[1].points, [{ ano: 2022, valor: 50 }]);
  assert.equal(
    overviewOffices(
      [...rows, { cargo: 'VEREADOR', ano: 2024, legenda: null, nominais: 50 }],
      ['VEREADOR'],
    )[0].points[1].valor,
    null,
  );
});
test('growth retains zero, excludes gaps and does not merge party renamings', () => {
  const rows = [
    { uf: 'CE', partido: 'A', id_partido: 1, ano: 2018, legenda: 0, nominais: 100 },
    { uf: 'CE', partido: 'A', id_partido: 1, ano: 2022, legenda: 5, nominais: 95 },
    { uf: 'RN', partido: 'A', ano: 2022, legenda: 20, nominais: 80 },
    { uf: 'RS', partido: 'OLD', id_partido: 2, ano: 2018, legenda: 20, nominais: 80 },
    { uf: 'RS', partido: 'NEW', id_partido: 2, ano: 2022, legenda: 30, nominais: 70 },
  ];
  const changes = partyChanges(rows);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].delta, 5);
  assert.equal(changes[0].before, 0);
  assert.equal(voteRate({ legenda: null, nominais: 100 }), null);
  assert.deepEqual(partyChanges(rows.filter((r) => r.ano === 2022)), []);
});
