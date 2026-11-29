import test from 'node:test';
import assert from 'node:assert/strict';
import {
  changeBetween,
  cycleYears,
  historyRecord,
  measure,
} from '../src/features/questions/q09_publicidade/historySeries.js';
import { moneyDistribution } from '../src/features/questions/q09_publicidade/moneyDistribution.js';

function response(physical, digital) {
  return {
    origem_normalizacao: 'views_q9',
    resumo: {
      publicidade: physical + digital,
      sem_valor: 0,
      candidaturas: 2,
      ajustes_negativos: 0,
    },
    grupos: [
      { grupo: 'Materiais impressos', valor: physical },
      { grupo: 'Publicidade digital paga', valor: digital },
    ],
    historico: {
      registros_campanha: 2,
      modalidades: { physical: { valor: physical }, digital: { valor: digital } },
    },
  };
}

test('compatible cycles, unchanged composition and variation by share', () => {
  assert.deepEqual(cycleYears(2024), [2020, 2024]);
  assert.deepEqual(cycleYears(2026), [2018, 2022, 2026]);
  const first = historyRecord(2020, response(75, 25));
  const last = historyRecord(2024, response(140, 60));
  assert.deepEqual(first.rows, moneyDistribution(response(75, 25)));
  assert.deepEqual(changeBetween(first, last, 'digital'), {
    initial: 25,
    final: 30,
    points: 5,
    relative: 0.2,
  });
  assert.equal(changeBetween(first, { ...last, normalization: 'other' }, 'digital'), null);
});

test('unavailable, empty, partial, zero and request failure remain distinct', () => {
  const data = response(0, 0);
  assert.equal(historyRecord(2026, data, [{ ano: 2022 }]).status, 'unavailable');
  assert.equal(historyRecord(2026, null, []).status, 'error');
  assert.equal(
    historyRecord(2026, { ...data, historico: { registros_campanha: 0 } }, [{ ano: 2026 }]).status,
    'empty',
  );
  assert.equal(historyRecord(2026, data, [{ ano: 2026 }]).status, 'zero');
  assert.equal(measure(historyRecord(2026, data), 'digital', 'participation'), null);
  assert.equal(measure(historyRecord(2026, response(100, 0)), 'digital', 'participation'), 0);
  data.historico.modalidades.digital.parcial = true;
  assert.equal(measure(historyRecord(2026, data), 'digital', 'valor'), null);
});
