export const patterns = [
  {
    id: 'unica',
    name: 'Participação única',
    method: 'A pessoa aparece em um único ano eleitoral no acervo.',
    reading: 'aparecem em apenas uma eleição observada.',
    example: ['Uma eleição'],
  },
  {
    id: 'continua',
    name: 'Participação contínua',
    method: 'A pessoa aparece em mais de um ano, sempre com até quatro anos entre registros.',
    reading: 'constam em mais de uma eleição sem intervalos superiores a quatro anos.',
    example: ['Ano inicial', '+4 anos', '+8 anos'],
  },
  {
    id: 'retorno',
    name: 'Retorno eleitoral',
    method: 'Há mais de quatro anos entre pelo menos dois registros consecutivos da pessoa.',
    reading: 'voltaram a aparecer no acervo após um intervalo superior a quatro anos.',
    example: ['Ano inicial', null, '+8 anos'],
  },
];

export function patternDistribution(rows = []) {
  const counts = new Map(rows.map(({ tipo, pessoas }) => [tipo, pessoas]));
  const groups = patterns.map((pattern) => ({ ...pattern, count: counts.get(pattern.id) || 0 }));
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  if (!total) return [];
  const shares = groups.map(({ count }) => (100 * count) / total);
  const units = shares.map(Math.floor);
  const remainders = shares.map((share, index) => ({ index, rest: share - units[index] }));
  remainders.sort((a, b) => b.rest - a.rest || a.index - b.index);
  const missing = 100 - units.reduce((sum, count) => sum + count, 0);
  for (const { index } of remainders.slice(0, missing)) units[index] += 1;
  return groups.map((group, index) => ({
    ...group,
    share: shares[index],
    units: units[index],
    total,
  }));
}
