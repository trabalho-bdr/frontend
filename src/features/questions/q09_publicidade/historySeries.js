import { moneyDistribution } from './moneyDistribution.js';

export const municipalYears = [2004, 2008, 2012, 2016, 2020, 2024];
export const generalYears = [2002, 2006, 2010, 2014, 2018, 2022, 2026];
export const modeOrder = ['physical', 'audiovisual', 'digital', 'other', 'unspecified'];
export const financialMetrics = ['valor', 'mediana', 'frequencia'];

export function cycleYears(year) {
  return municipalYears.includes(Number(year)) ? municipalYears : generalYears;
}

export function historyRecord(year, data, availability) {
  if (!data) return { year, status: 'error' };
  if (availability && !availability.some((entry) => Number(entry.ano) === year))
    return { year, status: 'unavailable' };
  const { historico, resumo } = data;
  if (!historico.registros_campanha) return { year, status: availability ? 'empty' : 'error' };
  const rows = moneyDistribution(data);
  const stats = historico.modalidades;
  const advertisingPartial = Object.values(stats).some((item) => item.parcial);
  const partial = resumo.sem_valor > 0 || advertisingPartial;
  const zero =
    resumo.publicidade === 0 &&
    Object.values(stats).some((item) => item.valor === 0) &&
    !resumo.ajustes_negativos &&
    !partial;
  return {
    year,
    status: rows.length ? 'ready' : zero ? 'zero' : 'no-composition',
    rows,
    stats,
    partial,
    advertisingPartial,
    total: resumo.publicidade,
    candidates: resumo.candidaturas,
    coveredCandidates: historico.candidaturas_com_valor,
    normalization: data.origem_normalizacao,
  };
}

export function measure(record, id, metric) {
  const stat = record?.stats?.[id];
  if (!stat || stat.parcial || stat.valor == null) return null;
  if (metric === 'participation') {
    if (record.status !== 'ready') return null;
    return record.rows.find((row) => row.id === id)?.share ?? (stat.valor === 0 ? 0 : null);
  }
  const value = stat[metric];
  if (!Number.isFinite(value)) return null;
  if (metric === 'frequencia' || metric === 'candidaturas') {
    const covered = record.coveredCandidates;
    const count = stat.candidaturas;
    if (
      !Number.isSafeInteger(covered) ||
      covered <= 0 ||
      !Number.isSafeInteger(count) ||
      count < 0 ||
      count > covered ||
      stat.frequencia !== count / covered
    )
      return null;
  }
  return value;
}

export function changeBetween(first, last, id) {
  if (!first || !last || first.normalization !== last.normalization) return null;
  const initial = measure(first, id, 'participation');
  const final = measure(last, id, 'participation');
  if (initial == null || final == null) return null;
  return {
    initial,
    final,
    points: final - initial,
    relative: initial === 0 ? null : (final - initial) / initial,
  };
}

export const stabilityTolerance = 0.1;

export function metricChange(interval, mode, metric) {
  if (!interval || interval.first.normalization !== interval.last.normalization) return null;
  const { first, last } = interval;
  if (metric === 'participation' && (first.advertisingPartial || last.advertisingPartial))
    return null;
  const initial = measure(first, mode, metric);
  const final = measure(last, mode, metric);
  if (initial == null || final == null) return null;
  const difference = final - initial;
  const points = metric === 'frequencia' ? difference * 100 : difference;
  const relative = initial > 0 ? (100 * difference) / initial : null;
  const direction =
    metric === 'participation' && Math.abs(points) <= stabilityTolerance + 1e-12
      ? 0
      : Math.sign(difference);
  return { initial, final, difference, points, relative, direction };
}

export function comparisonIntervals(timeline) {
  return timeline.flatMap((first, index) =>
    timeline
      .slice(index + 1)
      .filter((last) =>
        modeOrder.some(
          (id) =>
            changeBetween(first, last, id) ||
            financialMetrics.some((metric) => metricChange({ first, last }, id, metric)),
        ),
      )
      .map((last) => ({ first, last, id: first.year + '-' + last.year })),
  );
}

export function intervalChanges(interval) {
  return modeOrder
    .map((id) => ({
      id,
      change: interval ? changeBetween(interval.first, interval.last, id) : null,
    }))
    .sort((a, b) => (b.change?.points ?? -Infinity) - (a.change?.points ?? -Infinity));
}

export function informedExtremes(changes) {
  const valid = changes.filter(({ id, change }) => id !== 'unspecified' && change);
  const gains = valid.filter(({ change }) => change.points > 0);
  const losses = valid.filter(({ change }) => change.points < 0);
  return {
    gain: gains.filter(({ change }) => Math.abs(change.points - gains[0].change.points) < 1e-9),
    loss: losses.filter(
      ({ change }) => Math.abs(change.points - losses.at(-1).change.points) < 1e-9,
    ),
  };
}
