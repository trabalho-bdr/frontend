import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocate,
  amount,
  electionYear,
  factorFor,
  knotPosition,
  seatLayout,
  trimChartFrame,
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

test('mantém escala vertical constante quando há poucas barras no gráfico de retirada', () => {
  const one = trimChartFrame(1);
  const six = trimChartFrame(6);
  const full = trimChartFrame(24);
  assert.equal(one.width, 152);
  assert.equal(six.width, 152);
  assert.equal(full.width, 440);
  assert.equal(full.maxWidthRem, 42);
  assert.ok(Math.abs(one.maxWidthRem / one.width - full.maxWidthRem / full.width) < 0.001);
});

test('hemiciclo mantém todos os assentos entre um e 150 sem sobreposição e ordena custos nos extremos', () => {
  for (const size of [1, 2, 3, 4, 5, 12, 13, 28, 29, 52, 72, 112, 133, 150]) {
    const seats = Array.from({ length: size }, (_, id) => ({
      id: String(id),
      partido: id % 2 ? 'A' : 'B',
      gastos: id === 0 && size > 3 ? null : (size - id) * 100,
    }));
    const layout = seatLayout(seats);
    assert.equal(layout.length, size);
    assert.equal(new Set(layout.map(({ x, y }) => `${x}:${y}`)).size, size);
    const known = layout.filter((seat) => seat.gastos != null).map((seat) => seat.gastos);
    assert.deepEqual(
      known,
      [...known].sort((a, b) => a - b),
    );
    if (size > 3) {
      assert.equal(layout.at(-1).gastos, null);
      assert.equal(layout.at(-1).tier, 'unknown');
    }
    for (let i = 0; i < layout.length; i++) {
      for (let j = i + 1; j < layout.length; j++) {
        const dist = Math.hypot(layout[i].x - layout[j].x, layout[i].y - layout[j].y);
        assert.ok(dist >= layout[i].r * 1.9, `sobreposição em size=${size}: ${dist}`);
      }
    }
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
