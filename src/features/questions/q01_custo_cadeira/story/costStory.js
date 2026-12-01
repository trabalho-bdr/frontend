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

export function trimChartFrame(count) {
  const fullWidth = 24 * 18 + 8;
  const columns = Math.max(8, Math.max(0, count));
  const width = columns * 18 + 8;
  return {
    width,
    height: 116,
    maxWidthRem: Number(((width * 42) / fullWidth).toFixed(3)),
  };
}

export function trimMean(summary, top, count) {
  const removed = Math.min(Math.max(0, count), trimLimit(summary, top));
  const sum = top.slice(0, removed).reduce((total, expense) => total + expense, 0);
  return ratio(
    Number.isFinite(summary.gasto_eleitos) ? Math.max(0, summary.gasto_eleitos - sum) : null,
    summary.eleitos_com_valor - removed,
  );
}

function hasSeatExpense(seat) {
  return Number.isFinite(seat?.gastos) && seat.gastos >= 0;
}

export function sortSeatsByCost(seats) {
  return [...seats].sort((a, b) => {
    const aKnown = hasSeatExpense(a);
    const bKnown = hasSeatExpense(b);
    if (aKnown !== bKnown) return aKnown ? -1 : 1;
    if (aKnown && a.gastos !== b.gastos) return a.gastos - b.gastos;
    const voteDiff = (b.votos ?? -1) - (a.votos ?? -1);
    if (voteDiff) return voteDiff;
    return String(a.id).localeCompare(String(b.id), 'pt-BR');
  });
}

function seatTier(seat, positiveIndex, positiveCount) {
  if (!hasSeatExpense(seat)) return 'unknown';
  if (seat.gastos === 0) return 'zero';
  if (positiveCount <= 1) return 'low';
  const q = positiveIndex / (positiveCount - 1);
  if (q < 0.25) return 'low';
  if (q < 0.5) return 'mid-low';
  if (q < 0.75) return 'mid-high';
  return 'high';
}

function hemicycleRadii(n) {
  if (n <= 12) return [182];
  if (n <= 28) return [230, 156];
  if (n <= 52) return [252, 190, 128];
  if (n <= 80) return [262, 214, 166, 118];
  if (n <= 112) return [268, 229, 190, 151, 112];
  return [270, 238, 206, 174, 142, 110];
}

export function seatLayout(seats) {
  const n = seats.length;
  if (!n) return [];
  const radii = hemicycleRadii(n);
  const counts = allocate(radii, n);
  const radialGap = radii.length > 1 ? radii[0] - radii[1] : Infinity;
  const chords = [];
  const points = radii
    .flatMap((radius, lane) => {
      const count = counts[lane];
      if (!count) return [];
      const span = count === 1 ? 0 : n <= 4 ? Math.min(0.84, 0.24 * count) * Math.PI : Math.PI;
      const start = Math.PI / 2 + span / 2;
      if (count > 1) {
        const stepAngle = span / (count - 1);
        chords.push(2 * radius * Math.sin(stepAngle / 2));
      }
      return Array.from({ length: count }, (_, index) => {
        const angle = count === 1 ? Math.PI / 2 : start - (span * index) / (count - 1);
        return {
          x: Number((300 + radius * Math.cos(angle)).toFixed(3)),
          y: Number((286 - radius * Math.sin(angle)).toFixed(3)),
          angle,
          radius,
        };
      });
    })
    .sort((a, b) => b.angle - a.angle || b.radius - a.radius);
  const minGap = Math.min(radialGap, ...chords);
  const r = n === 1 ? 22 : Number(Math.max(6.5, Math.min(18, minGap * 0.36)).toFixed(2));
  const ordered = sortSeatsByCost(seats);
  const knownCount = ordered.filter(hasSeatExpense).length;
  const positiveSeats = ordered.filter((seat) => hasSeatExpense(seat) && seat.gastos > 0);
  let knownRank = 0;
  let positiveIndex = 0;
  return ordered.map((seat, index) => {
    const known = hasSeatExpense(seat);
    if (known) knownRank += 1;
    const tier = seatTier(seat, positiveIndex, positiveSeats.length);
    if (known && seat.gastos > 0) positiveIndex += 1;
    return {
      ...seat,
      ...points[index],
      r,
      tier,
      costRank: known ? knownRank : null,
      knownCount,
    };
  });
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
