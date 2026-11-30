import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocate,
  amount,
  electionYear,
  factorFor,
  knotPosition,
  seatLayout,
  trimLimit,
  trimMean,
  yearStatus,
} from '../src/features/questions/q01_custo_cadeira/story/costStory.js';

test('distribui cem pontos pelo maior resto com desempate estável', () => {
  assert.deepEqual(allocate([1, 1, 1, 0]), [34, 33, 33, 0]);
  assert.deepEqual(allocate([0, 0, 0, 0]), [0, 0, 0, 0]);
});

test('preserva zero informado e impede valor nominal no modo corrigido sem IPCA', () => {
  assert.equal(factorFor({ factors: { 2024: 1 } }, 2026, true), null);
  assert.equal(amount(50, null), null);
  assert.equal(amount(null, 1), null);
  assert.equal(amount(0, 1), 0);
});

test('só retira despesas representadas e mantém pelo menos um eleito', () => {
  const row = { eleitos_com_valor: 3, gasto_eleitos: 180 };
  assert.equal(trimLimit(row, [110, 70, 0]), 2);
  assert.equal(trimMean(row, [110, 70, 0], 500), 0);
  assert.equal(trimMean(row, [110], 500), 35);
  assert.equal(trimMean({ eleitos_com_valor: 0, gasto_eleitos: null }, [], 0), null);
});

test('hemiciclo mantém todos os assentos entre um e 72 e os agrupa por partido', () => {
  for (let size = 1; size <= 72; size++) {
    const seats = Array.from({ length: size }, (_, id) => ({ id, partido: id % 2 ? 'A' : 'B' }));
    const layout = seatLayout(seats);
    assert.equal(layout.length, size);
    assert.equal(new Set(layout.map(({ x, y }) => `${x}:${y}`)).size, size);
    assert.deepEqual(
      layout.map(({ partido }) => partido),
      seats.map(({ partido }) => partido).sort(),
    );
  }
});

test('compara zero, empates e dados indisponíveis no cabo de guerra', () => {
  assert.equal(knotPosition(0, 0), 50);
  assert.equal(knotPosition(150, 50), 25);
  assert.equal(knotPosition(null, 1), null);
});
test('preserva ano compatível mesmo sem registros e escolhe o último ano observado quando troca de ciclo', () => {
  assert.equal(electionYear([2018, 2022, 2026], [2018, 2022], 2026), 2026);
  assert.equal(electionYear([2018, 2022, 2026], [2018, 2022], 2024), 2022);
  assert.equal(electionYear([2018, 2022, 2026], [], 2024, [2018, 2022, 2024]), 2022);
  assert.equal(electionYear([2020, 2024], [2020, 2024], 2022), 2024);
});

test('distingue ano ausente do banco, cargo sem registros e ano disponível', () => {
  assert.match(yearStatus(2026, [2022], [2022, 2024]), /incorporado/);
  assert.match(yearStatus(2022, [], [2022, 2024]), /Cargo sem registros/);
  assert.equal(yearStatus(2022, [2022], [2022, 2024]), '');
});
