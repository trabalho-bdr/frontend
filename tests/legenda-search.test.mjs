import test from 'node:test';
import assert from 'node:assert/strict';
import { placeOptions } from '../src/data/legendaSearch.js';
const states = [
  { uf: 'CE', nome: 'Ceará' },
  { uf: 'MA', nome: 'Maranhão' },
];
test('initial local choices include the general view and states, without requiring a wizard', () => {
  const options = placeOptions(states, [], '', 'VEREADOR');
  assert.equal(options[0].key, 'all');
  assert.equal(options.length, 3);
  assert.deepEqual(options[1], {
    key: 'uf-CE',
    label: 'Ceará',
    type: 'Estado / CE',
    uf: 'CE',
    municipio: '',
    municipioNome: '',
  });
  assert.equal(placeOptions(states, [], 'ceara', 'VEREADOR')[0].uf, 'CE');
});
test('municipal search ignores accents, retains IDs and excludes places outside coverage', () => {
  const towns = [
    { id: '1', nome: 'São Luís', uf: 'MA' },
    { id: '1', nome: 'São Luís', uf: 'MA' },
    { id: '2', nome: 'São Paulo', uf: 'SP' },
  ];
  const options = placeOptions(states, towns, 'sao', 'VEREADOR');
  assert.equal(options.length, 1);
  assert.equal(options[0].municipio, '1');
  assert.equal(options[0].municipioNome, 'São Luís');
  assert.equal(options[0].uf, 'MA');
});
test('deputy scope offers states without municipal choices', () => {
  const options = placeOptions(
    states,
    [{ id: '1', nome: 'Fortaleza', uf: 'CE' }],
    '',
    'DEPUTADO FEDERAL',
  );
  assert.ok(options.every((o) => o.municipio === ''));
  assert.equal(
    placeOptions(
      states,
      [{ id: '1', nome: 'Fortaleza', uf: 'CE' }],
      'Fortaleza',
      'DEPUTADO ESTADUAL',
    ).length,
    0,
  );
});
