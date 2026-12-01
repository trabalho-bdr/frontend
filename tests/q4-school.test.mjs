import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOptions,
  normalizeSchoolScope,
  schoolQuery,
  schoolAxisChoices,
} from '../src/features/questions/q04_escolaridade/schoolScope.js';
import {
  schoolInsights,
  oneIn,
  urnasText,
} from '../src/features/questions/q04_escolaridade/schoolInsights.js';

const options = buildOptions([
  { ano: 2024, cargo: 13, uf: 'MA' },
  { ano: 2024, cargo: 13, uf: 'RS' },
  { ano: 2024, cargo: 11, uf: 'MA' },
  { ano: 2012, cargo: 13, uf: 'MA' },
]);

test('escopo: ano, cargo e UF se ajustam ao que existe', () => {
  assert.deepEqual(normalizeSchoolScope({ ano: 2012, cargo: 11, uf: 'RS' }, options), {
    ano: 2012,
    cargo: 13,
    uf: '',
    universo: '18mais',
  });
  assert.equal(normalizeSchoolScope({ ano: 2024, cargo: 13, uf: 'RS', universo: 'todos' }, options).universo, 'todos');
  assert.equal(schoolQuery({ ano: 2024, cargo: 13, uf: '', universo: '18mais' }), 'ano=2024&cargo=13&uf=&universo=18mais');
  assert.deepEqual(schoolAxisChoices('ano', { ano: 2024, cargo: 13, uf: '' }, options), ['2024', '2012']);
  assert.deepEqual(schoolAxisChoices('uf', { ano: 2024, cargo: 13, uf: '' }, options), ['', 'MA', 'RS']);
});

const cat = (grau, el, ca, extra = {}) => ({
  grau,
  eleitores: el * 100,
  candidatos: ca * 10,
  pct_eleitores: el,
  pct_candidatos: ca,
  pct_eleitores_ajustado: el,
  pct_eleitos: ca,
  esperados: (el / 100) * 1000,
  ...extra,
});

test('insights: razão, retrato, dois terços e ajuste de idade', () => {
  const data = {
    resumo: { candidatos_conhecidos: 1000, eleitores_conhecidos: 100000, eleitos_conhecidos: 100 },
    categorias: [
      cat(1, 4, 0),
      cat(2, 6, 3),
      cat(3, 24, 11),
      cat(6, 28, 40),
      cat(8, 10, 28),
    ],
    ajuste_idade: { superior_eleitores: 10, superior_eleitores_ajustado: 13, superior_candidatos: 28 },
    lugares: { analisados: 10, com_candidatos_acima: 10, minimo_candidatos: 10, correlacao: { pearson: 0.3 } },
  };
  const r = schoolInsights(data);
  assert.equal(r.superior.razao, 2.8);
  assert.equal(r.dois_tercos.pct_candidatos, 68);
  assert.equal(Math.round(r.baixa.pct_candidatos), 14);
  assert.ok(Math.abs(r.retrato.superior_a_mais - 180) < 1e-9); // 280 candidatos contra 100 esperados
  assert.equal(r.idade.geracional, 3);
  assert.equal(r.idade.persiste, 15);
  assert.equal(Math.round(r.idade.parte_geracional), 17);
  assert.equal(r.lugares.todos_acima, true);
  assert.equal(oneIn(10), 10);
  assert.equal(oneIn(0), null);
});

test('texto das urnas: parecido, amplia ou reduz', () => {
  assert.match(urnasText({ diferenca: 1, eleitos_total: 100 }), /antes das urnas/);
  assert.match(urnasText({ diferenca: 5, eleitos_total: 100 }), /ampliam/);
  assert.match(urnasText({ diferenca: -5, eleitos_total: 100 }), /reduzem/);
  assert.equal(urnasText({ diferenca: 5, eleitos_total: 10 }), null);
  assert.equal(schoolInsights({ categorias: [], resumo: {} }), null);
});

import { rankMunicipalities, pageOf, intensity, UF_CODE } from '../src/features/questions/q04_escolaridade/schoolInsights.js';

test('ranking de municípios: ordem, páginas de 10 e escala de cor', () => {
  const list = Array.from({ length: 23 }, (_, i) => ({ nome: 'M' + i, diferenca: i - 3 }));
  const asc = rankMunicipalities(list, 'menor');
  assert.equal(asc[0].diferenca, -3);
  assert.equal(rankMunicipalities(list, 'maior')[0].diferenca, 19);
  const p3 = pageOf(asc, 3, 10);
  assert.equal(p3.pages, 3);
  assert.equal(p3.items.length, 3);
  assert.equal(pageOf(asc, 99, 10).page, 3);
  assert.equal(pageOf([], 1).pages, 1);
  assert.equal(intensity(15, 30), 0.5);
  assert.equal(intensity(-4, 30), 0);
  assert.equal(intensity(null, 30), null);
  assert.equal(UF_CODE.MA, '21');
});
