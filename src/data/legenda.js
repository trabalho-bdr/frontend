export const legendaOffices = ['VEREADOR', 'DEPUTADO FEDERAL', 'DEPUTADO ESTADUAL'];
export const legendaNames = {
  VEREADOR: 'Vereador',
  'DEPUTADO DISTRITAL': 'Deputado distrital',
  PRESIDENTE: 'Presidente',
  GOVERNADOR: 'Governador',
  PREFEITO: 'Prefeito',
  SENADOR: 'Senador',
  'CONSELHEIRO DISTRITAL': 'Conselheiro distrital',
  'DEPUTADO FEDERAL': 'Deputado federal',
  'DEPUTADO ESTADUAL': 'Deputado estadual',
};
export const electionYears = (cargo) =>
  Array.from({ length: 12 }, (_, i) => 2002 + 2 * i).filter(
    (y) => y % 4 === (cargo === 'VEREADOR' ? 0 : 2),
  );
export const hasNumber = (n) =>
  n !== null && n !== undefined && n !== '' && Number.isFinite(Number(n));
export function legendRate(legenda, nominais) {
  return hasNumber(legenda) &&
    hasNumber(nominais) &&
    Number(legenda) >= 0 &&
    Number(nominais) >= 0 &&
    Number(legenda) + Number(nominais) > 0
    ? (100 * Number(legenda)) / (Number(legenda) + Number(nominais))
    : null;
}
export function partySeries(rows, cargo) {
  const years = electionYears(cargo),
    groups = new Map();
  for (const r of rows) {
    const key = String(r.id_partido);
    if (!groups.has(key))
      groups.set(key, {
        id: key,
        name: r.partido || 'Não informado',
        points: years.map((ano) => ({ ano, valor: null })),
      });
    const point = groups.get(key).points.find((p) => p.ano === Number(r.ano));
    if (point) point.valor = legendRate(r.legenda, r.nominais);
  }
  return [...groups.values()].sort(
    (a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id),
  );
}
export function aggregateSeries(rows, cargo) {
  return {
    id: 'agregado',
    name: 'Agregado do recorte',
    points: electionYears(cargo).map((ano) => {
      const items = rows.filter((r) => Number(r.ano) === ano);
      return {
        ano,
        valor:
          items.length && items.every((r) => hasNumber(r.legenda) && hasNumber(r.nominais))
            ? legendRate(
                items.reduce((s, r) => s + Number(r.legenda), 0),
                items.reduce((s, r) => s + Number(r.nominais), 0),
              )
            : null,
      };
    }),
  };
}
export function rankExtremes(rows) {
  const valid = rows
    .filter((r) => hasNumber(r.valor))
    .sort(
      (a, b) =>
        Number(b.valor) - Number(a.valor) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'),
    );
  const size = Math.min(5, Math.floor(valid.length / 2));
  return {
    top: valid.slice(0, size),
    bottom: size ? valid.slice(-size).reverse() : [],
    single: valid.length === 1 ? valid : [],
    count: valid.length,
  };
}
