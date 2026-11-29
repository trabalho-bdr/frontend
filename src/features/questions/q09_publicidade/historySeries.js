import { moneyDistribution } from './moneyDistribution.js';

export const municipalYears = [2020, 2024];
export const generalYears = [2018, 2022, 2026];
export const modeOrder = ['physical', 'audiovisual', 'digital', 'other', 'unspecified'];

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
  const partial = resumo.sem_valor > 0 || Object.values(stats).some((item) => item.parcial);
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
    total: resumo.publicidade,
    candidates: resumo.candidaturas,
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
  return stat[metric] ?? null;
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
