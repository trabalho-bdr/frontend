const physical = new Set([
  'Materiais impressos',
  'Adesivos e botons',
  'Bandeiras, faixas e banners',
]);

const modes = {
  physical: { label: 'Publicidade física', icon: 'flag' },
  audiovisual: { label: 'Produção audiovisual', icon: 'video' },
  digital: { label: 'Publicidade digital paga', icon: 'phone' },
  other: { label: 'Outras modalidades', icon: 'radio' },
  unspecified: { label: 'Modalidade não informada', icon: 'file' },
};

function modeFor(group) {
  if (physical.has(group)) return 'physical';
  if (group === 'Produção audiovisual') return 'audiovisual';
  if (group === 'Publicidade digital paga') return 'digital';
  if (!group || /sem modalidade|não classificada|não informada|mistos/i.test(group))
    return 'unspecified';
  return 'other';
}

export function campaignMetrics({ publicidade, candidaturas, total_campanha }) {
  return {
    total: publicidade,
    candidacies: Number.isSafeInteger(candidaturas) && candidaturas > 0 ? candidaturas : null,
    share:
      Number.isFinite(total_campanha) && total_campanha > 0 && publicidade <= total_campanha
        ? publicidade / total_campanha
        : null,
  };
}

function categoryBreakdown(categories, total) {
  const labels = new Map();
  const keys = new Set();
  for (const { grupo, categoria, valor } of categories) {
    const key = JSON.stringify([grupo, categoria]);
    if (keys.has(key) || !Number.isFinite(valor) || valor < 0) return null;
    keys.add(key);
    const label = categoria || 'Categoria não informada';
    labels.set(label, (labels.get(label) || 0) + Math.round(valor * 100));
  }
  const rows = [...labels].map(([label, value]) => ({ label, value, share: value / total }));
  if (rows.reduce((sum, row) => sum + row.value, 0) !== total) return null;
  return rows.sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'pt-BR'));
}

export function moneyDistribution(data) {
  const total = data.resumo.publicidade;
  if (!Number.isFinite(total) || total <= 0) return [];
  const buckets = new Map();
  for (const row of data.grupos) {
    const id = modeFor(row.grupo);
    if (!buckets.has(id)) buckets.set(id, { id, ...modes[id], value: 0, categories: [] });
    const bucket = buckets.get(id);
    bucket.value += Math.round(row.valor * 100);
    bucket.categories.push(row.grupo || 'Grupo não informado');
  }
  const rows = [...buckets.values()].sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
  const cents = Math.round(total * 100);
  if (rows.some((row) => row.value < 0) || rows.reduce((sum, row) => sum + row.value, 0) !== cents)
    return [];

  // Largest remainders allocate exactly 10,000 hundredths of the display unit.
  for (const row of rows) {
    row.share = (100 * row.value) / cents;
    row.units = Math.floor(row.share * 100);
  }
  const byRemainder = [...rows].sort((a, b) => b.share * 100 - b.units - (a.share * 100 - a.units));
  const remaining = 10000 - rows.reduce((sum, row) => sum + row.units, 0);
  for (const row of byRemainder.slice(0, remaining)) row.units++;
  for (const row of rows) {
    const categories = (data.categorias || []).filter(
      (category) => modeFor(category.grupo) === row.id,
    );
    row.breakdown = row.value > 0 ? categoryBreakdown(categories, row.value) : null;
    row.details = [...new Set(categories.map((category) => category.categoria).filter(Boolean))];
  }
  return rows.filter((row) => row.value > 0);
}
