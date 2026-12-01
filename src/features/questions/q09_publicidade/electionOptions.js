import { request } from '../../../data/client.js';

export async function loadMunicipalities(uf, options, fetchPage = request) {
  const path = '/catalogo/estados/' + encodeURIComponent(uf) + '/municipios';
  const first = await fetchPage(path + '?completo=true', options);
  const pages = await Promise.all(
    Array.from({ length: Math.max(0, Math.ceil(first.total / first.limit) - 1) }, (_, index) =>
      fetchPage(path + '?offset=' + (index + 1) * first.limit, options),
    ),
  );
  const rows = [first, ...pages].flatMap((page) => page.rows);
  const unique = new Map(rows.map((row) => [String(row.id), row]));
  if (unique.size !== first.total) throw new Error('Catálogo territorial incompleto');
  return [...unique.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

export async function loadParties(query, options) {
  // Prazo maior: no Brasil inteiro a lista pode esperar na fila atrás das consultas de despesas.
  const { partidos } = await request('/bdr/q9/partidos-recorte?' + query, {
    timeout: 120000,
    ...options,
  });
  const namesBySigla = new Map();
  for (const { sigla, nome } of partidos) {
    if (!namesBySigla.has(sigla)) namesBySigla.set(sigla, new Set());
    if (nome) namesBySigla.get(sigla).add(nome);
  }
  return [...namesBySigla].map(([value, names]) => ({
    value,
    label: value,
    description: [...names].join(' · '),
  }));
}
