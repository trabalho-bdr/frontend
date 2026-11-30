const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const number = new Intl.NumberFormat('pt-BR');
const percentage = new Intl.NumberFormat('pt-BR', { maximumSignificantDigits: 6 });

export const money = (value) => (Number.isFinite(value) ? brl.format(value) : '—');
export const int = (value) => (Number.isFinite(value) ? number.format(value) : '—');
export const pct = (value) => (Number.isFinite(value) ? percentage.format(value) + '%' : '—');
export const ratio = (numerator, denominator) =>
  Number.isFinite(numerator) && denominator > 0 ? numerator / denominator : null;
export const share = (numerator, denominator) =>
  Number.isFinite(numerator) && denominator > 0 ? (100 * numerator) / denominator : null;
export const amount = (value, factor) =>
  Number.isFinite(value) && Number.isFinite(factor) ? value * factor : null;
export const factorFor = (inflation, year, real) => {
  if (!real) return 1;
  const factor = inflation?.factors?.[year];
  return Number.isFinite(factor) && factor > 0 ? factor : null;
};

export const groups = [
  ['gasto_eleitos', 'Eleitos'],
  ['gasto_nao_eleitos', 'Não eleitos'],
  ['gasto_suplentes', 'Suplentes'],
  ['gasto_indefinidos', 'Resultado indefinido'],
];

export function allocate(parts, size = 100) {
  const sum = parts.reduce((total, part) => total + part, 0);
  if (sum <= 0) return parts.map(() => 0);
  const exact = parts.map((part) => size * (part / sum));
  const counts = exact.map(Math.floor);
  const remaining = size - counts.reduce((total, count) => total + count, 0);
  exact
    .map((value, index) => ({ index, rest: value - counts[index] }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index)
    .slice(0, remaining)
    .forEach(({ index }) => {
      counts[index] += 1;
    });
  return counts;
}

export const trimLimit = (summary, top) =>
  Math.max(0, Math.min(top.length, summary.eleitos_com_valor - 1));

export function trimMean(summary, top, count) {
  const removed = Math.min(Math.max(0, count), trimLimit(summary, top));
  const sum = top.slice(0, removed).reduce((total, expense) => total + expense, 0);
  return ratio(
    Number.isFinite(summary.gasto_eleitos) ? Math.max(0, summary.gasto_eleitos - sum) : null,
    summary.eleitos_com_valor - removed,
  );
}

export function seatLayout(seats) {
  const n = seats.length;
  if (!n) return [];
  const lanes = Math.min(5, Math.ceil(Math.sqrt(n / 4)));
  const radii = Array.from({ length: lanes }, (_, index) => 260 - index * 44);
  const counts = allocate(radii, n);
  const points = radii
    .flatMap((radius, lane) => {
      const count = counts[lane];
      return Array.from({ length: count }, (_, index) => {
        const angle = Math.PI * (1 - (index + 0.5) / count);
        return { x: 300 + radius * Math.cos(angle), y: 292 - radius * Math.sin(angle), angle };
      });
    })
    .sort((a, b) => b.angle - a.angle);
  return [...seats]
    .sort((a, b) => (a.partido || '').localeCompare(b.partido || '', 'pt-BR'))
    .map((seat, index) => ({ ...seat, ...points[index] }));
}

export function knotPosition(left, right) {
  if (!Number.isFinite(left) || !Number.isFinite(right)) return null;
  return left === right ? 50 : 100 * (right / (left + right));
}
export function electionYear(years, available, selected, databaseYears = available) {
  return years.includes(Number(selected))
    ? Number(selected)
    : ([...years].reverse().find((year) => available.includes(year)) ??
        [...years].reverse().find((year) => databaseYears.includes(year)) ??
        years.at(-1));
}

export function yearStatus(year, available, databaseYears) {
  if (available.includes(year)) return '';
  return databaseYears.includes(year)
    ? 'Cargo sem registros neste ano'
    : 'Ano ainda não incorporado ao acervo';
}
