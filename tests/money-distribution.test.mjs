import test from 'node:test';
import assert from 'node:assert/strict';
import {
  campaignMetrics,
  moneyDistribution,
} from '../src/features/questions/q09_publicidade/moneyDistribution.js';

test('category proportions use the selected modality and reject duplicate or incomplete partitions', () => {
  const grupos = [
    { grupo: 'Materiais impressos', valor: 60 },
    { grupo: 'Adesivos e botons', valor: 40 },
  ];
  const categorias = [
    { grupo: 'Materiais impressos', categoria: 'Impressão', valor: 60 },
    { grupo: 'Adesivos e botons', categoria: 'Adesivos', valor: 30 },
    { grupo: 'Adesivos e botons', categoria: 'Botons', valor: 10 },
  ];
  const data = { resumo: { publicidade: 100 }, grupos, categorias };
  assert.deepEqual(
    moneyDistribution(data)[0].breakdown.map(({ share }) => share),
    [0.6, 0.3, 0.1],
  );
  assert.equal(
    moneyDistribution({ ...data, categorias: categorias.slice(0, 2) })[0].breakdown,
    null,
  );
  assert.equal(
    moneyDistribution({
      ...data,
      categorias: [categorias[0], { ...categorias[1], valor: 20 }, { ...categorias[1], valor: 20 }],
    })[0].breakdown,
    null,
  );
  assert.equal(
    moneyDistribution({
      ...data,
      categorias: [
        categorias[0],
        { ...categorias[1], valor: 50 },
        { ...categorias[2], valor: -10 },
      ],
    })[0].breakdown,
    null,
  );
});

test('campaign metrics use the declared total and suppress inconsistent ratios', () => {
  assert.deepEqual(campaignMetrics({ publicidade: 50, candidaturas: 3, total_campanha: 200 }), {
    total: 50,
    candidacies: 3,
    share: 0.25,
  });
  assert.equal(campaignMetrics({ publicidade: 50, total_campanha: 0 }).share, null);
  assert.equal(campaignMetrics({ publicidade: 50, total_campanha: 40 }).share, null);
});

test('detail labels follow the same macro category and preserve the contracted amount', () => {
  const rows = moneyDistribution({
    resumo: { publicidade: 20.5 },
    grupos: [
      { grupo: 'Materiais impressos', valor: 12.5 },
      { grupo: 'Publicidade e marketing sem modalidade definida', valor: 8 },
    ],
    categorias: [
      { grupo: 'Materiais impressos', categoria: 'Santinhos' },
      { grupo: 'Materiais impressos', categoria: 'Santinhos' },
      {
        grupo: 'Publicidade e marketing sem modalidade definida',
        categoria: 'Propaganda genérica',
      },
    ],
  });
  assert.deepEqual(rows[0].details, ['Santinhos']);
  assert.equal(rows[0].value, 1250);
  assert.equal(rows[1].id, 'unspecified');
  assert.deepEqual(rows[1].details, ['Propaganda genérica']);
});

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
