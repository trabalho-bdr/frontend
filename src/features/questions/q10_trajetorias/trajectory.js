const normalize = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

export function electionOutcome(row) {
  const status = normalize(row.situacao || row.resultado);
  if (/^ELEITO(?:$|[ _])/.test(status)) return 'elected';
  if (['NAO_ELEITO', 'NAO ELEITO', 'SUPLENTE'].includes(status)) return 'not-elected';
  return 'unknown';
}

export function electoralHistory(rows = []) {
  return rows
    .filter((row) => row.ano != null && String(row.ano).trim() && Number.isFinite(Number(row.ano)))
    .map((row) => ({
      ...row,
      ano: Number(row.ano),
      cargo: row.cargo || 'Cargo não informado',
      outcome: electionOutcome(row),
    }))
    .sort((a, b) => a.ano - b.ano || String(a.id).localeCompare(String(b.id)));
}

export function officeChanges(history) {
  return history.flatMap((row, index) => {
    const previous = history[index - 1];
    return previous &&
      previous.cargo !== row.cargo &&
      previous.cargo !== 'Cargo não informado' &&
      row.cargo !== 'Cargo não informado'
      ? [{ from: previous.cargo, to: row.cargo, fromYear: previous.ano, year: row.ano }]
      : [];
  });
}

export const officeLevels = [
  'Outros cargos / sem informação',
  'Vereador',
  'Prefeito',
  'Deputado estadual / distrital',
  'Deputado federal',
  'Senador',
  'Governador',
  'Presidente',
];

const officeTypes = new Map([
  ['VEREADOR', 1],
  ['PREFEITO', 2],
  ['DEPUTADO ESTADUAL', 3],
  ['DEPUTADO DISTRITAL', 3],
  ['DEPUTADO FEDERAL', 4],
  ['SENADOR', 5],
  ['GOVERNADOR', 6],
  ['PRESIDENTE', 7],
]);

export const officeLevel = (office) => officeTypes.get(normalize(office)) || 0;

export function ballotYears(history, elections = []) {
  const base = elections.length
    ? elections.map(({ ano }) => Number(ano))
    : Array.from({ length: 12 }, (_, index) => 2002 + index * 2);
  return [...new Set([...base, ...history.map(({ ano }) => ano)])].sort((a, b) => a - b);
}

export function interrupted(before, after, elections = []) {
  if (after.ano - before.ano <= 2) return false;
  if (!elections.length) return after.ano - before.ano > 4;
  return elections.some(
    ({ ano, cargo, uf }) =>
      ano > before.ano &&
      ano < after.ano &&
      [before, after].some(
        (row) => normalize(row.cargo) === normalize(cargo) && (!row.uf || row.uf === uf),
      ),
  );
}

export function trajectorySummary(rows = []) {
  const history = electoralHistory(rows);
  const years = [...new Set(history.map(({ ano }) => ano))];
  const first = years[0],
    last = years.at(-1);
  const wins = history.filter(({ outcome }) => outcome === 'elected').length;
  const offices = [
    ...new Set(
      history.map(({ cargo }) => cargo).filter((cargo) => cargo !== 'Cargo não informado'),
    ),
  ];
  const parties = [...new Set(history.map(({ partido }) => partido).filter(Boolean))];
  const hasReturn = years.some((year, index) => index > 0 && year - years[index - 1] > 4);
  return { history, years, first, last, wins, offices, parties, hasReturn };
}

export function trajectoryReading(summary) {
  const { first, last, years, wins, offices, hasReturn } = summary;
  if (!years.length) return [];
  const period =
    first === last
      ? `Há registro em um único ano eleitoral, ${first}.`
      : `Os registros vão de ${first} a ${last}, um intervalo de ${last - first} anos entre o primeiro e o último registro.`;
  const elections = `O acervo reúne ${years.length} ${years.length === 1 ? 'eleição observada' : 'eleições observadas'} e ${wins} ${wins === 1 ? 'vitória registrada' : 'vitórias registradas'}.`;
  return [
    period,
    elections,
    offices.length > 1 && `A pessoa disputou ${offices.length} cargos distintos.`,
    hasReturn && 'Houve retorno observado após um intervalo superior a quatro anos.',
  ].filter(Boolean);
}
