import test from 'node:test';
import assert from 'node:assert/strict';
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
});
