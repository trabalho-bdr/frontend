import { hasNumber, legendRate } from './legenda.js';

export const latestYears = (rows) =>
  [...new Set(rows.map((r) => Number(r.ano)))].sort((a, b) => a - b).slice(-2);
export const voteRate = (r) => (r ? legendRate(r.legenda, r.nominais) : null);
export function overviewOffices(rows, offices) {
  return offices.map((cargo) => {
    const items = rows.filter((r) => r.cargo === cargo);
    return {
      cargo,
      points: latestYears(items).map((ano) => {
        const entries = items.filter((r) => Number(r.ano) === ano);
        return {
          ano,
          valor:
            entries.length && entries.every((r) => hasNumber(r.legenda) && hasNumber(r.nominais))
              ? legendRate(
                  entries.reduce((s, r) => s + Number(r.legenda), 0),
                  entries.reduce((s, r) => s + Number(r.nominais), 0),
                )
              : null,
        };
      }),
    };
  });
}
export function partyChanges(rows) {
  const [first, last] = latestYears(rows);
  if (first == null || last == null) return [];
  const before = new Map(
    rows.filter((r) => Number(r.ano) === first).map((r) => [r.uf + '|' + r.partido, r]),
  );
  return rows
    .filter((r) => Number(r.ano) === last)
    .flatMap((r) => {
      const a = before.get(r.uf + '|' + r.partido),
        old = voteRate(a),
        current = voteRate(r);
      if (old === null || current === null) return [];
      return [
        {
          ...r,
          first,
          last,
          before: old,
          after: current,
          delta: current - old,
          oldVotes: Number(a.legenda),
          newVotes: Number(r.legenda),
        },
      ];
    });
}
