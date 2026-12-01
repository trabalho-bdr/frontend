import test from 'node:test';
import assert from 'node:assert/strict';
import { filledCount, headlineFor, isUsable, remaining } from '../src/features/questions/q10_trajetorias/funnel.js';

const group = (pessoas, valores) => ({
  pessoas,
  passos: valores.map((por_100, i) => ({ passo: i + 1, pessoas: 0, por_100 })),
});
const data = {
  grupos: { perdeu: group(1000, [100, 31.4, 12, 5, 2]), venceu: group(300, [100, 74.6, 50, 33, 20]) },
};

test('lê quantos de 100 seguem em cada passo', () => {
  assert.equal(remaining(data.grupos.perdeu, 2), 31.4);
  assert.equal(remaining(data.grupos.venceu, 5), 20);
  assert.equal(remaining(null, 2), null);
});

test('arredonda para figuras inteiras e trata ausência', () => {
  assert.equal(filledCount(31.4), 31);
  assert.equal(filledCount(74.6), 75);
  assert.equal(filledCount(null), 0);
});

test('a manchete usa os números do passo escolhido', () => {
  assert.match(headlineFor(data, 2), /perderam na estreia, 31 chegaram à 2ª eleição\. Entre as que venceram, 75\./);
  assert.equal(headlineFor({}, 2), '');
});

test('só é utilizável com os dois grupos preenchidos', () => {
  assert.equal(isUsable(data), true);
  assert.equal(isUsable({ grupos: { perdeu: group(0, []), venceu: group(5, []) } }), false);
});
