import test from 'node:test';
import assert from 'node:assert/strict';
import { moneyDistribution } from '../src/features/questions/q09_publicidade/moneyDistribution.js';

test('disjoint source groups aggregate and displayed amounts total exactly R$ 100', () => {
  const groups = [
    'Materiais impressos',
    'Adesivos e botons',
    'Publicidade digital paga',
    'Produção audiovisual',
    'Veiculação em rádio, TV e imprensa',
    'Publicidade e marketing sem modalidade definida',
  ];
  const rows = moneyDistribution({
    resumo: { publicidade: 6 },
    grupos: groups.map((grupo) => ({ grupo, valor: 1 })),
  });
  assert.equal(rows.length, 5);
  assert.deepEqual(rows[0].categories, groups.slice(0, 2));
  assert.equal(rows.find((row) => row.id === 'other').categories[0], groups[4]);
  assert.equal(
    rows.reduce((total, row) => total + row.units, 0),
    10000,
  );
});

test('negative macro totals and inconsistent denominators cannot produce a segmented bar', () => {
  const grupos = [
    { grupo: 'Materiais impressos', valor: -1 },
    { grupo: 'Produção audiovisual', valor: 2 },
  ];
  assert.deepEqual(moneyDistribution({ resumo: { publicidade: 1 }, grupos }), []);
  assert.deepEqual(moneyDistribution({ resumo: { publicidade: 3 }, grupos: grupos.slice(1) }), []);
});
