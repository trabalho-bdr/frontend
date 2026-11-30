import test from 'node:test';
import {officeVoteSummary} from '../src/data/territorioStory.js';
import assert from 'node:assert/strict';

test('office overview counts each profile denominator once and keeps all parties in totals',()=>{
  const result=officeVoteSummary([{partido:'A',grupo:0,votos:40,total:100,municipios:2},{partido:'B',grupo:0,votos:60,total:100,municipios:2},{partido:'A',grupo:1,votos:200,total:200,municipios:1}]);
  assert.equal(result.total,300);assert.equal(result.municipalities,3);
  assert.equal(result.parties[0].share,80);assert.equal(result.parties[1].share,20);
  assert.equal(officeVoteSummary([]).total,0);
});
import {
  profileBand,
  turnoutGroups,
  partyProfiles,
  leadersByProfile,
  municipalityPoints,
  association,
  rankedAssociation,
  turnoutComparison,
  topPartiesByBand,
  stateTurnoutStickers,
  cityExtremes,
  crossProfileMatrix,
  cityRelativePosition,
  rankMunicipalities,
  beeswarmBands,
  pieSectorPath,
  alluvialPartyLayout,
  histogramBins,
  buildAbstentionTimeline,
  groupGovernorsByState,
} from '../src/data/territorioStory.js';

test('rank association handles ties and recognises nonlinear ordered data', () => {
  assert.equal(
    rankedAssociation(
      [
        { x: 1, y: 2 },
        { x: 1, y: 2 },
        { x: 3, y: 9 },
      ],
      'x',
      'y',
    ),
    1,
  );
  assert.equal(
    rankedAssociation(
      [
        { x: 1, y: 2 },
        { x: 1, y: 3 },
        { x: 1, y: 9 },
      ],
      'x',
      'y',
    ),
    null,
  );
  assert.equal(profileBand(20000, 'pib_pc'), 1);
  assert.equal(profileBand(50000, 'pib_pc'), 2);
});
test('municipality and electorate comparison uses only reconciled common cities', () => {
  const before = [
    { id: 'a', aptos: 100, abstencoes: 20, abstencao: 20 },
    { id: 'b', aptos: 1000, abstencoes: 200, abstencao: 20 },
    { id: 'c', aptos: 20, abstencoes: 10, abstencao: 50 },
  ];
  const after = [
    { id: 'a', aptos: 100, abstencoes: 10, abstencao: 10 },
    { id: 'b', aptos: 1000, abstencoes: 300, abstencao: 30 },
    { id: 'c', aptos: 20, abstencoes: 10, abstencao: null },
  ];
  const x = turnoutComparison(before, after);
  assert.equal(x.n, 2);
  assert.equal(x.down, 1);
  assert.equal(x.before, 20);
  assert.ok(x.after > 28);
});

test('turnout uses summed counts and excludes conflicting or missing rates', () => {
  const groups = turnoutGroups([
    { populacao: 1000, aptos: 100, abstencoes: 50, abstencao: 50 },
    { populacao: 2000, aptos: 900, abstencoes: 90, abstencao: 10 },
    { populacao: 3000, aptos: 900, abstencoes: 900, abstencao: null },
    { populacao: null, aptos: 100, abstencoes: 100, abstencao: 100 },
  ]);
  assert.equal(groups[0].value, 14);
  assert.equal(groups[0].n, 2);
  assert.equal(groups[2].value, null);
});
test('profile boundaries retain zero and missing values remain missing', () => {
  assert.equal(profileBand(null), null);
  assert.equal(profileBand(20000), 0);
  assert.equal(profileBand(100000), 1);
  assert.equal(profileBand(100001), 2);
  assert.equal(profileBand(0, 'idhm'), 0);
  assert.equal(profileBand(0.6, 'idhm'), 1);
  assert.equal(profileBand(0.7, 'idhm'), 2);
});
test('party profiles use all valid votes and zero-fill only known profile universes', () => {
  const p = partyProfiles([
    { partido: 'A', grupo: 0, votos: 40, total: 100, municipios: 2 },
    { partido: 'B', grupo: 0, votos: 60, total: 100, municipios: 2 },
    { partido: 'B', grupo: 1, votos: 200, total: 200, municipios: 3 },
  ]);
  const a = p.find((r) => r.party === 'A');
  assert.equal(a.groups[0].value, 40);
  assert.equal(a.groups[1].value, 0);
  assert.equal(a.groups[2], null);
  assert.equal(leadersByProfile(p)[0].party, 'B');
  assert.equal(leadersByProfile(p)[2], null);
});
test('scatter excludes absent observations and nonpositive logarithmic coordinates', () => {
  const r = [
    { populacao: 0, abstencao: 0 },
    { populacao: 10, abstencao: 0 },
    { populacao: null, abstencao: 10 },
  ];
  assert.equal(municipalityPoints(r, 'populacao', 'abstencao').length, 1);
  assert.equal(
    association(
      [
        { x: 1, y: 1 },
        { x: 1, y: 2 },
        { x: 1, y: 3 },
      ],
      'x',
      'y',
    ),
    null,
  );
});

test('topPartiesByBand, stateTurnoutStickers and cityExtremes summarize slices without averaging rates', () => {
  const profiles = partyProfiles([
    { partido: 'MDB', grupo: 0, votos: 60, total: 100, municipios: 4, concentracao_media: 38 },
    { partido: 'PP', grupo: 0, votos: 30, total: 100, municipios: 4, concentracao_media: 38 },
    { partido: 'PL', grupo: 2, votos: 80, total: 200, municipios: 2, concentracao_media: 24 },
  ]);
  const bands = topPartiesByBand(profiles, 2);
  assert.deepEqual(
    bands[0].leaders.map((l) => l.party),
    ['MDB', 'PP'],
  );
  assert.equal(bands[2].leaders[0].party, 'PL');

  const stickers = stateTurnoutStickers(
    [
      { uf: 'CE', aptos: 100, abstencoes: 10, abstencao: 10, votos_validos: 90, votos_partido: 45 },
      {
        uf: 'CE',
        aptos: 300,
        abstencoes: 50,
        abstencao: 16.6,
        votos_validos: 210,
        votos_partido: 15,
      },
    ],
    ['CE', 'RN'],
  );
  assert.equal(stickers[0].abstencao, 15);
  assert.equal(stickers[0].partyShare, 20);
  assert.equal(stickers[1].abstencao, null);

  const ext = cityExtremes(
    [
      { id: '1', nome: 'A', uf: 'CE', abstencao: 12 },
      { id: '2', nome: 'B', uf: 'RS', abstencao: 31 },
    ],
    'abstencao',
    1,
  );
  assert.equal(ext.highest[0].nome, 'B');
  assert.equal(ext.lowest[0].nome, 'A');

  const mat = crossProfileMatrix(
    [
      { populacao: 10000, pib_pc: 15000, aptos: 100, abstencoes: 14, abstencao: 14 },
      { populacao: 250000, pib_pc: 60000, aptos: 1000, abstencoes: 260, abstencao: 26 },
    ],
    'pib_pc',
  );
  assert.equal(mat.rows[0].cells[0].abstencao, 14);
  assert.equal(mat.rows[2].cells[1].abstencao, 26);
  assert.equal(
    cityRelativePosition([{ pib_pc: 10 }, { pib_pc: 20 }, { pib_pc: 30 }], 'pib_pc', 20),
    67,
  );
});

test('rankMunicipalities excludes missing values, filters by size, and keeps real rank under search', () => {
  const sample = [
    { id: '1', nome: 'Paraíso das Águas', uf: 'MS', populacao: 5500, idhm: null, abstencao: 18 },
    { id: '2', nome: 'São Gonçalo', uf: 'RJ', populacao: 896000, idhm: 0.739, abstencao: 27.5 },
    { id: '3', nome: 'Canoas', uf: 'RS', populacao: 347000, idhm: 0.75, abstencao: 31.9 },
    { id: '4', nome: 'Severiano Melo', uf: 'RN', populacao: 6000, idhm: 0.59, abstencao: 8.2 },
  ];

  const ascIdh = rankMunicipalities(sample, { metric: 'idhm', order: 'asc' });
  assert.equal(ascIdh.totalRanked, 3);
  assert.equal(ascIdh.missingCount, 1);
  assert.equal(ascIdh.items[0].nome, 'Severiano Melo');
  assert.equal(ascIdh.items[0].rank, 1);

  const searchRank = rankMunicipalities(sample, {
    metric: 'abstencao',
    order: 'desc',
    query: 'sao goncalo',
  });
  assert.equal(searchRank.totalRanked, 4);
  assert.equal(searchRank.items.length, 1);
  assert.equal(searchRank.items[0].rank, 2);

  const smallOnly = rankMunicipalities(sample, { metric: 'abstencao', order: 'asc', porte: '0' });
  assert.equal(smallOnly.totalRanked, 2);
  assert.equal(smallOnly.items[0].nome, 'Severiano Melo');

  const swarm = beeswarmBands(sample, 'populacao');
  assert.equal(swarm.bands.length, 3);
  assert.equal(swarm.bands[0].dots.length, 2);
  assert.equal(swarm.bands[2].dots.length, 2);

  const sector = pieSectorPath(50, 50, 30, 25);
  assert.ok(sector.startsWith('M 50 50 L 50 20 A 30 30'));

  const alluvial = alluvialPartyLayout(
    partyProfiles([
      { partido: 'MDB', grupo: 0, votos: 40, total: 100, municipios: 4 },
      { partido: 'PL', grupo: 0, votos: 20, total: 100, municipios: 4 },
      { partido: 'MDB', grupo: 1, votos: 15, total: 100, municipios: 3 },
      { partido: 'PL', grupo: 1, votos: 35, total: 100, municipios: 3 },
    ]),
  );
  assert.equal(alluvial.nodesByBand[0][0].party, 'MDB');
  assert.equal(alluvial.nodesByBand[1][0].party, 'PL');
  assert.ok(alluvial.ribbons.length >= 2);

  const hist = histogramBins(sample, 'abstencao', 8);
  assert.equal(hist.bins.length, 8);
  assert.equal(hist.posPct(8.2), 0);
  assert.equal(hist.posPct(31.9), 100);

  const tl = buildAbstentionTimeline(
    [
      { ano: 2002, grupo: 0, abstencao: 18, municipios: 10 },
      { ano: 2004, grupo: 0, abstencao: 13, municipios: 10 },
      { ano: 2024, grupo: 0, abstencao: 14, municipios: 10 },
    ],
    [],
    'municipal',
  );
  assert.deepEqual(tl.years, [2004, 2024]);
  assert.equal(tl.bands[0].delta, 1);

  const govs = groupGovernorsByState([
    { uf: 'CE', ano: 2002, nome: 'Lúcio Alcântara', partido: 'PSDB' },
    { uf: 'CE', ano: 2022, nome: 'Elmano de Freitas', partido: 'PT' },
  ]);
  assert.equal(govs.length, 1);
  assert.equal(govs[0].atual.nome, 'Elmano de Freitas');
});
