import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateTiles,
  buildTiles,
  familyOf,
  familyTotals,
  headlineFor,
  summarizeYear,
  TRACKS,
} from '../src/features/questions/q09_publicidade/waffle.js';

test('classifica os grupos normalizados do backend em famílias', () => {
  assert.equal(familyOf('Materiais impressos'), 'papel');
  assert.equal(familyOf('Adesivos e botons'), 'papel');
  assert.equal(familyOf('Bandeiras, faixas e banners'), 'papel');
  assert.equal(familyOf('Publicidade digital paga'), 'tela');
  assert.equal(familyOf('Produção audiovisual'), 'som');
  assert.equal(familyOf('Carro de som e sonorização de propaganda'), 'som');
  assert.equal(familyOf('Veiculação em rádio, TV e imprensa'), 'som');
  assert.equal(familyOf('Publicidade e marketing sem modalidade definida'), 'geral');
  assert.equal(familyOf(null), 'geral');
});

test('distribui sempre exatamente 100 quadrados (maior resto)', () => {
  for (const totals of [
    { a: 1, b: 1, c: 1, d: 0 },
    { a: 29.18, b: 28.79, c: 13.89, d: 10.9 },
    { a: 7, b: 0, c: 0, d: 0 },
  ]) {
    const counts = allocateTiles(totals);
    assert.equal(Object.values(counts).reduce((x, y) => x + y, 0), 100);
  }
  assert.deepEqual(allocateTiles({ a: 0, b: 0 }), { a: 0, b: 0 });
});

test('reproduz a divisão de 2024 documentada para vereador', () => {
  const grupos = [
    { grupo: 'Materiais impressos', valor: 72263242.63 },
    { grupo: 'Adesivos e botons', valor: 71295824.89 },
    { grupo: 'Bandeiras, faixas e banners', valor: 34406274.42 },
    { grupo: 'Publicidade digital paga', valor: 26994219.46 },
    { grupo: 'Produção audiovisual', valor: 20896214.18 },
    // restante do total documentado de R$ 247.671.189,14
    { grupo: 'Publicidade e marketing sem modalidade definida', valor: 21815413.56 },
  ];
  const totals = familyTotals(grupos);
  const total = Object.values(totals).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 247671189.14) < 1);
  assert.ok(Math.abs((100 * totals.papel) / total - 71.86) < 0.01);
  const summary = summarizeYear(2024, { grupos, resumo: { total_campanha: 1e9 } });
  assert.equal(buildTiles(summary.counts).length, 100);
  assert.equal(summary.counts.papel, 72);
});

test('ano sem publicidade vira null e 2026 é marcado como parcial', () => {
  assert.equal(summarizeYear(2024, { grupos: [] }), null);
  assert.equal(summarizeYear(2026, { grupos: [{ grupo: 'Materiais impressos', valor: 5 }] }).partial, true);
});

test('a manchete ignora anos parciais', () => {
  const track = TRACKS.find((t) => t.id === 'estado');
  const mk = (ano, papel, tela) =>
    summarizeYear(ano, {
      grupos: [
        { grupo: 'Materiais impressos', valor: papel },
        { grupo: 'Publicidade digital paga', valor: tela },
      ],
    });
  const { title, sub } = headlineFor([mk(2018, 90, 10), mk(2022, 60, 40), mk(2026, 10, 90)], track);
  assert.match(title, /Em 2022, 60 de cada R\$ 100/);
  assert.match(sub, /de R\$ 10 para R\$ 40 .* entre 2018 e 2022/);
});

test('as trilhas comparam apenas eleições do mesmo tipo', () => {
  assert.deepEqual(TRACKS.map((t) => t.years), [[2020, 2024], [2018, 2022, 2026]]);
});
