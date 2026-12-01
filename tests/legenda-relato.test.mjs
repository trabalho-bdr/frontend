import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditTerritoryRanking,
  canonicalSigla,
  classifyPartyArchetypes,
  flagParties,
  hemicycleLayout,
  officeStory,
  oneIn,
  partyStory,
  stateDriverSummary,
  stateStickers,
  summarizeBenchAndPool,
  sumRate,
} from '../src/data/legendaRelato.js';

test('sumRate divides summed counts and keeps unknown groups missing', () => {
  const r = sumRate([
    { legenda: 10, nominais: 90 },
    { legenda: 30, nominais: 70 },
  ]);
  assert.equal(r.rate, 20);
  assert.equal(r.total, 200);
  assert.equal(sumRate([{ legenda: null, nominais: 10 }]), null);
  assert.equal(sumRate([]), null);
});

test('oneIn turns shares into readable ratios', () => {
  assert.equal(oneIn(6.49).text, '1 em cada 15');
  assert.equal(oneIn(4.15).text, '1 em cada 24');
  assert.equal(oneIn(81.4).text, '8 em cada 10');
  assert.equal(oneIn(0), null);
  assert.equal(oneIn(null), null);
});

test('officeStory compares the two latest elections of the office only', () => {
  const rows = [
    { cargo: 'VEREADOR', ano: 2020, legenda: 5, nominais: 95 },
    { cargo: 'VEREADOR', ano: 2024, legenda: 3, nominais: 97 },
    { cargo: 'DEPUTADO FEDERAL', ano: 2022, legenda: 50, nominais: 50 },
  ];
  const s = officeStory(rows, 'VEREADOR');
  assert.deepEqual(s.years, [2020, 2024]);
  assert.equal(s.before.rate, 5);
  assert.equal(s.after.rate, 3);
  assert.equal(s.delta, -2);
  assert.equal(officeStory(rows, 'DEPUTADO FEDERAL').delta, null);
});

test('state stickers mark missing pairs instead of zero', () => {
  const rows = {
    VEREADOR: [
      { uf: 'CE', ano: 2020, partido: 'A', legenda: 10, nominais: 90 },
      { uf: 'CE', ano: 2024, partido: 'A', legenda: 5, nominais: 95 },
      { uf: 'RN', ano: 2024, partido: 'A', legenda: 5, nominais: 95 },
    ],
  };
  const [ce, rn] = stateStickers(rows, ['VEREADOR'], ['CE', 'RN']);
  assert.equal(ce.delta, -5);
  assert.equal(rn.before, null);
  assert.equal(rn.delta, null);
});

test('partyStory reports shares, comparable siglas and exclusions', () => {
  const rows = [
    { ano: 2018, uf: 'CE', partido: 'A', legenda: 10, nominais: 90 },
    { ano: 2022, uf: 'CE', partido: 'A', legenda: 30, nominais: 970 },
    { ano: 2022, uf: 'RN', partido: 'A', legenda: 10, nominais: 990 },
    { ano: 2022, uf: 'CE', partido: 'B', legenda: 60, nominais: 40 },
    { ano: 2022, uf: 'CE', partido: 'C', legenda: null, nominais: 10 },
  ];
  const s = partyStory(rows);
  assert.deepEqual(s.years, [2018, 2022]);
  assert.equal(s.legendaTotal, 100);
  assert.equal(s.excluded, 1);
  assert.equal(s.parties[0].partido, 'B');
  assert.equal(s.parties[0].share, 60);
  const a = s.parties.find((p) => p.partido === 'A');
  assert.equal(a.rate, 2);
  assert.equal(a.delta, -8);
  assert.equal(s.comparable, 1);
  assert.equal(s.fell, 1);
  assert.deepEqual(
    flagParties(s.parties, { minVotes: 50 }).map((p) => p.partido),
    ['B'],
  );
});

test('partyStory harmonizes renames when requested without gluing mergers', () => {
  assert.equal(canonicalSigla('PR', 2018, true), 'PL');
  assert.equal(canonicalSigla('DEM', 2018, true), 'DEM');
  const rows = [
    { ano: 2018, uf: 'CE', partido: 'PR', legenda: 20, nominais: 80 },
    { ano: 2018, uf: 'CE', partido: 'DEM', legenda: 10, nominais: 90 },
    { ano: 2022, uf: 'CE', partido: 'PL', legenda: 10, nominais: 90 },
    { ano: 2022, uf: 'CE', partido: 'UNIÃO', legenda: 5, nominais: 95 },
  ];
  const raw = partyStory(rows, { harmonize: false });
  assert.equal(raw.parties.find((p) => p.partido === 'PL').delta, null);
  const harm = partyStory(rows, { harmonize: true });
  const pl = harm.parties.find((p) => p.partido === 'PL');
  assert.equal(pl.delta, -10);
  assert.equal(pl.renamedFrom, 'PR');
  const uniao = harm.parties.find((p) => p.partido === 'UNIÃO');
  assert.equal(uniao.delta, null);
  assert.equal(uniao.event?.kind, 'fusao');
});

test('classifyPartyArchetypes separates brand+name giants, flag parties, and nominal machines', () => {
  const parties = [
    { partido: 'PT', legenda: 300000, nominais: 2700000, total: 3000000, rate: 10 },
    { partido: 'UNIÃO', legenda: 30000, nominais: 2570000, total: 2600000, rate: 1.15 },
    { partido: 'PSTU', legenda: 4500, nominais: 5500, total: 10000, rate: 45 },
  ];
  const groups = classifyPartyArchetypes(parties, 5);
  assert.deepEqual(
    groups.marcaENome.map((p) => p.partido),
    ['PT'],
  );
  assert.deepEqual(
    groups.bandeira.map((p) => p.partido),
    ['PSTU'],
  );
  assert.deepEqual(
    groups.nomes.map((p) => p.partido),
    ['UNIÃO'],
  );
});

test('auditTerritoryRanking flags zero-nominal source anomalies instead of ranking them as 100%', () => {
  const rows = [
    { id: '1', nome: 'Itapecuru Mirim', uf: 'MA', legenda: 1284, nominais: 0, valor: 100 },
    { id: '2', nome: 'Porto Alegre', uf: 'RS', legenda: 44794, nominais: 628253, valor: 6.66 },
    { id: '3', nome: 'Travesseiro', uf: 'RS', legenda: 6, nominais: 1754, valor: 0.34 },
  ];
  const res = auditTerritoryRanking(rows);
  assert.equal(res.anomalies.length, 1);
  assert.equal(res.anomalies[0].nome, 'Itapecuru Mirim');
  assert.equal(res.top[0].nome, 'Porto Alegre');
  assert.equal(res.bottom[0].nome, 'Travesseiro');
});

test('summarizeBenchAndPool and stateDriverSummary compute seats and state drivers cleanly', () => {
  const bench = summarizeBenchAndPool([
    { id_partido: '1', partido: 'PL', legenda: 200, nominais: 800, cadeiras: 3, candidaturas: 10 },
    { id_partido: '2', partido: 'NOVO', legenda: 50, nominais: 150, cadeiras: 0, candidaturas: 5 },
  ]);
  assert.equal(bench.totalSeats, 3);
  assert.equal(bench.totalVotes, 1200);
  assert.equal(bench.votesPerSeat, 400);
  assert.equal(bench.withSeats.length, 1);
  assert.equal(bench.withoutSeats.length, 1);

  const driver = stateDriverSummary(
    [
      { ano: 2018, uf: 'RN', partido: 'PT', legenda: 2000, nominais: 8000 },
      { ano: 2022, uf: 'RN', partido: 'PL', legenda: 6000, nominais: 6000 },
      { ano: 2022, uf: 'RN', partido: 'PT', legenda: 1000, nominais: 9000 },
    ],
    'RN',
  );
  assert.equal(driver.topLegenda[0].partido, 'PL');
  assert.ok(driver.delta > 0);

  const hemi = hemicycleLayout(
    Array.from({ length: 133 }, (_, i) => ({ id: String(i), partido: i < 50 ? 'PL' : 'PT' })),
  );
  assert.equal(hemi.points.length, 133);
  assert.ok(hemi.points[0].x < hemi.points.at(-1).x);
});
