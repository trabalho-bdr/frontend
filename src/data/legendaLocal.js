// Dependent filters follow actual vote records, rather than fixed calendars.
export function normalizeLegendaScope(catalog, selected = {}) {
  const available = catalog.cargos.filter((c) => c.anos.length);
  const office =
    available.find((c) => String(c.id) === String(selected.cargo)) ||
    available.find((c) => c.id === 6) ||
    available[0];
  if (!office) return null;
  const ano = office.anos.includes(Number(selected.ano)) ? Number(selected.ano) : office.anos[0];
  const ufs = new Set(
    catalog.eleicoes.filter((e) => e.cargo === office.id && e.ano === ano).map((e) => e.uf),
  );
  const uf = ufs.has(selected.uf) ? selected.uf : '';
  return {
    cargo: String(office.id),
    ano: String(ano),
    uf,
    municipio: uf && uf === selected.uf ? selected.municipio || '' : '',
    partido: selected.partido || '',
  };
}

export const legendaTotal = (record) =>
  record && record.legenda != null && record.nominais != null
    ? Number(record.legenda) + Number(record.nominais)
    : null;
