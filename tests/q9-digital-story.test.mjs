import assert from 'node:assert/strict';
import test from 'node:test';
import {
  digitalQuery,
  matrixUnits,
} from '../src/features/questions/q09_publicidade/digitalStory.js';

test('a reportagem mantém o recorte e o calendário amplia somente ano e cargo', () => {
  const scope = {
    ano: 2024,
    cargo: 'VEREADOR',
    uf: 'CE',
    municipioId: '123',
    partido: 'PT',
    criterio: 'explicitas',
  };
  const exact = new URLSearchParams(digitalQuery(scope));
  assert.equal(exact.get('ano'), '2024');
  assert.equal(exact.get('cargo'), 'VEREADOR');
  exact.delete('ano');
  exact.delete('cargo');
  assert.deepEqual(
    Object.fromEntries(exact),
    Object.fromEntries(new URLSearchParams(digitalQuery(scope, true))),
  );
});

test('a matriz conserva contagens pequenas e representa proporções grandes por cem', () => {
  assert.deepEqual(matrixUnits(2 / 7, 7), { units: 7, filled: 2 });
  assert.deepEqual(matrixUnits(0.315, 250), { units: 100, filled: 32 });
  assert.deepEqual(matrixUnits(0), { units: 100, filled: 0 });
  assert.equal(matrixUnits(null), null);
  assert.equal(matrixUnits(1.2), null);
});
