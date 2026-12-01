import test from 'node:test';
import assert from 'node:assert/strict';
import {
  changeBetween,
  comparisonIntervals,
  cycleYears,
  historyRecord,
  informedExtremes,
  intervalChanges,
  measure,
  metricChange,
} from '../src/features/questions/q09_publicidade/historySeries.js';
import { historyInsights } from '../src/features/questions/q09_publicidade/historyInsights.js';
import { moneyDistribution } from '../src/features/questions/q09_publicidade/moneyDistribution.js';

test('comparison pairs exclude missing years and changes retain signed order', () => {
  const first = historyRecord(2018, response(75, 25));
  const second = historyRecord(2022, response(70, 30));
  const available = historyRecord(2026, response(55, 45));
  assert.deepEqual(
    comparisonIntervals([first, second, { year: 2026, status: 'unavailable' }]).map(({ id }) => id),
    ['2018-2022'],
  );
  assert.equal(comparisonIntervals([first, second, available]).length, 3);
  const changes = intervalChanges({ first, last: second });
  assert.deepEqual(
    changes.slice(0, 2).map(({ id, change }) => [id, change.points]),
    [
      ['digital', 5],
      ['physical', -5],
    ],
  );
  assert.equal(changes.find(({ id }) => id === 'unspecified').change, null);
});

test('editorial extremes keep ties, exclude unspecified spending and handle missing directions', () => {
  const changes = [
    { id: 'unspecified', change: { points: 8 } },
    { id: 'digital', change: { points: 1.25 } },
    { id: 'audiovisual', change: { points: 1.25 } },
    { id: 'physical', change: { points: 0 } },
    { id: 'other', change: null },
  ];
  const { gain, loss } = informedExtremes(changes);
  assert.deepEqual(
    gain.map(({ id }) => id),
    ['digital', 'audiovisual'],
  );
  assert.deepEqual(loss, []);
  assert.deepEqual(informedExtremes(changes.slice(3)), { gain: [], loss: [] });
});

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
  assert.deepEqual(cycleYears(2024), [2004, 2008, 2012, 2016, 2020, 2024]);
  assert.deepEqual(cycleYears(2026), [2002, 2006, 2010, 2014, 2018, 2022, 2026]);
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

function measured(year, share, median, users, covered) {
  const data = response(100000 - share, share);
  data.historico.candidaturas_com_valor = covered;
  Object.assign(data.historico.modalidades.digital, {
    mediana: median,
    candidaturas: users,
    frequencia: users / covered,
  });
  return historyRecord(year, data);
}

test('integrated reading distinguishes nominal intensity, share, count and adoption', () => {
  const first = measured(2020, 2730, 6000, 100, 200);
  const last = measured(2024, 1030, 12750, 200, 800);
  const interval = { first, last };
  const result = historyInsights(interval, 'digital');
  assert.deepEqual(
    result.featured.map(({ key }) => key),
    ['participation', 'mediana'],
  );
  assert.ok(Math.abs(result.featured[0].change.points + 1.7) < 1e-12);
  assert.equal(result.featured[1].change.relative, 112.5);
  assert.equal(metricChange(interval, 'digital', 'candidaturas').difference, 100);
  assert.equal(metricChange(interval, 'digital', 'frequencia').points, -25);
  assert.deepEqual(result.missing, []);
  assert.equal(historyInsights(interval, 'unspecified').missing.length, 5);
});

test('financial comparisons cover confirmed zero, partial values and unavailable years', () => {
  const first = measured(2018, 0, null, 0, 200);
  const last = measured(2022, 100, 100, 1, 200);
  const interval = { first, last };
  assert.equal(metricChange(interval, 'digital', 'valor').relative, null);
  assert.equal(metricChange(interval, 'digital', 'valor').difference, 100);
  assert.equal(metricChange(interval, 'digital', 'mediana'), null);
  assert.equal(metricChange(interval, 'digital', 'participation').direction, 0);
  assert.equal(metricChange(interval, 'digital', 'participation').points, 0.1);
  assert.equal(
    metricChange(
      { first, last: { ...last, advertisingPartial: true } },
      'digital',
      'participation',
    ),
    null,
  );
  assert.equal(
    metricChange({ first, last: { ...last, normalization: 'fallback' } }, 'digital', 'valor'),
    null,
  );
  assert.equal(
    metricChange({ first, last: { year: 2026, status: 'unavailable' } }, 'digital', 'frequencia'),
    null,
  );
  assert.equal(measure({ ...last, coveredCandidates: 100 }, 'digital', 'frequencia'), null);
  assert.equal(
    comparisonIntervals([first, last].map((record) => ({ ...record, status: 'no-composition' })))
      .length,
    1,
  );
});
