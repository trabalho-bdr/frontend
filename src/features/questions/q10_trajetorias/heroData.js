export const plannedPeriod = '2002–2026';

function period(first, last) {
  return first === last ? String(first) : [first, last].join('–');
}

export function observedPeriod(rows = []) {
  const known = rows.filter(
    ({ primeiro, ultimo }) =>
      Number.isInteger(primeiro) && Number.isInteger(ultimo) && primeiro <= ultimo,
  );
  return known.length
    ? period(
        Math.min(...known.map(({ primeiro }) => primeiro)),
        Math.max(...known.map(({ ultimo }) => ultimo)),
      )
    : null;
}

export function electoralCard(row) {
  const years = [...new Set((row.anos || []).filter(Number.isInteger))].sort((a, b) => a - b);
  const interval = years.some((year, index) => index > 0 && year - years[index - 1] > 4);
  const tag =
    years.length === 1
      ? 'Uma eleição observada'
      : interval
        ? 'Retorno eleitoral'
        : years.length > 1
          ? 'Sequência eleitoral'
          : 'Trajetória no acervo';
  return { ...row, name: row.nome_pessoa || row.nome, elections: years.length || null, tag };
}
