export function trajectoryPortraits(history, selected) {
  if (!selected?.id_candidato) return [];
  const ordered = [selected, ...history.slice().reverse()];
  const options = new Map();
  for (const row of ordered) {
    if (row.id_candidato !== selected.id_candidato || !row.foto_url || options.has(row.foto_url))
      continue;
    options.set(row.foto_url, {
      url: row.foto_url,
      year: row.foto_ano,
      reference: row.id !== selected.id || row.foto_referencia === true,
    });
  }
  return [...options.values()];
}
