import test from 'node:test';
import assert from 'node:assert/strict';
import { loadMunicipalities } from '../src/features/questions/q09_publicidade/electionOptions.js';

test('carrega a lista de municípios da UF em uma requisição', async () => {
  let calls = 0;
  const rows = await loadMunicipalities('MA', {}, async (path) => {
    calls += 1;
    assert.equal(path, '/catalogo/estados/MA/municipios?completo=true');
    return {
      total: 2,
      limit: 1500,
      rows: [
        { id: 1, nome: 'São Luís' },
        { id: 2, nome: 'Açailândia' },
      ],
    };
  });
  assert.equal(calls, 1);
  assert.deepEqual(
    rows.map(({ id }) => id),
    [2, 1],
  );
});

test('fetches all municipality pages and sorts the complete list in Portuguese', async () => {
  const source = ['Bom Lugar', 'São Luís', 'Imperatriz', 'Timon', 'Açailândia'];
  const offsets = [];
  const rows = await loadMunicipalities('MA', {}, async (path) => {
    const offset = Number(path.split('offset=')[1] || 0);
    offsets.push(offset);
    return {
      total: source.length,
      limit: 2,
      rows: source.slice(offset, offset + 2).map((nome, index) => ({ id: offset + index, nome })),
    };
  });
  assert.deepEqual(offsets, [0, 2, 4]);
  assert.deepEqual(
    rows.map(({ nome }) => nome),
    ['Açailândia', 'Bom Lugar', 'Imperatriz', 'São Luís', 'Timon'],
  );
});

test('rejects a partial catalogue instead of showing truncated options', async () => {
  await assert.rejects(
    loadMunicipalities('MA', {}, async () => ({
      total: 2,
      limit: 1,
      rows: [{ id: '1', nome: 'Bom Lugar' }],
    })),
    /incompleto/,
  );
});
