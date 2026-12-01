import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOptions,
  normalizeScope,
  wealthQuery,
  axisChoices,
  cargoName,
  rankingQuery,
} from '../src/features/questions/q02_patrimonio_sucesso/wealthScope.js';

const recortes = [
  { ano: 2024, cargo: 13, uf: 'CE' },
  { ano: 2024, cargo: 13, uf: 'SP' },
  { ano: 2024, cargo: 11, uf: 'CE' },
  { ano: 2022, cargo: 1, uf: 'BR' },
  { ano: 2022, cargo: 6, uf: 'RJ' },
  { ano: 2008, cargo: 13, uf: 'CE' },
];
const options = buildOptions(recortes);

test('anos, cargos e UFs saem de uma única leitura', () => {
  assert.deepEqual(options.years(null), [2024, 2022, 2008]);
  assert.deepEqual(options.years(13), [2024, 2008]);
  assert.deepEqual(options.cargos(2022), [1, 6]);
  assert.deepEqual(options.ufs(2024, 13), ['CE', 'SP']);
  assert.deepEqual(options.ufs(2022, 1), []); // BR não é opção de UF
});

test('normalizeScope corrige cargo e UF que não existem naquele ano', () => {
  const s = normalizeScope({ ano: 2022, cargo: 13, uf: 'CE' }, options);
  assert.equal(s.ano, 2022);
  assert.equal(s.cargo, 1);
  assert.equal(s.uf, '');
  assert.equal(normalizeScope({ ano: 1999 }, options).ano, 2024);
  assert.equal(normalizeScope({ ano: 2024, cargo: 13, uf: 'SP' }, options).uf, 'SP');
});

test('consulta ao backend', () => {
  assert.equal(
    wealthQuery({ ano: 2022, cargo: 1, uf: '', excluirZero: true }),
    'ano=2022&cargo=1&uf=&municipio=&excluir_zero=1',
  );
});

test('eixos de comparação respeitam o que existe', () => {
  const scope = { ano: 2024, cargo: 13, uf: '' };
  assert.deepEqual(axisChoices('ano', scope, options), ['2024', '2008']);
  assert.deepEqual(axisChoices('cargo', scope, options), ['11', '13']);
  assert.deepEqual(axisChoices('uf', scope, options), ['', 'CE', 'SP']);
  assert.equal(cargoName(13), 'VEREADOR');
});

test('município só vale para cargo municipal com UF', () => {
  const rows = buildOptions([
    { ano: 2024, cargo: 13, uf: 'CE' },
    { ano: 2022, cargo: 6, uf: 'CE' },
  ]);
  assert.equal(normalizeScope({ ano: 2024, cargo: 13, uf: 'CE', municipio: '2304400' }, rows).municipio, '2304400');
  assert.equal(normalizeScope({ ano: 2024, cargo: 13, uf: '', municipio: '2304400' }, rows).municipio, '');
  assert.equal(normalizeScope({ ano: 2022, cargo: 6, uf: 'CE', municipio: '2304400' }, rows).municipio, '');
});

test('consulta do ranking leva filtros, ordem e página', () => {
  const q = new URLSearchParams(
    rankingQuery({ ano: 2022, cargo: 6, uf: 'MA' }, { busca: 'ana', soEleitos: true, ordem: 'votos' }, 50, 25),
  );
  assert.equal(q.get('busca'), 'ana');
  assert.equal(q.get('so_eleitos'), '1');
  assert.equal(q.get('ordem'), 'votos');
  assert.equal(q.get('deslocamento'), '50');
  assert.equal(q.get('limite'), '25');
});
