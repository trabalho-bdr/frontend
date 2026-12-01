// "O custo de uma cadeira": lógica pura das cenas (sem DOM, testável).
// Regra do método: custo por cadeira = despesa conhecida de TODAS as candidaturas ÷ eleitos registrados.

export const TRACKS = [
  { id: 'cidade', label: 'Eleição de cidade', cargo: 'VEREADOR', subject: 'vereador', years: [2020, 2024] },
  {
    id: 'estado',
    label: 'Eleição de estado e país',
    cargo: 'DEPUTADO FEDERAL',
    subject: 'deputado federal',
    years: [2018, 2022, 2026],
  },
];

// Salário mínimo nacional por ano (R$). Conferir em gov.br antes de publicar; sem valor, a escala some.
export const MIN_WAGE = { 2018: 954, 2019: 998, 2020: 1045, 2021: 1100, 2022: 1212, 2023: 1320, 2024: 1412 };

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

export const money = (v) =>
  !finite(v)
    ? '—'
    : Math.abs(v) >= 1e6
      ? 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi'
      : 'R$ ' + Math.round(v).toLocaleString('pt-BR');
export const int = (v) => (finite(v) ? Math.round(v).toLocaleString('pt-BR') : '—');
export const pct = (v, d = 0) => (finite(v) ? v.toLocaleString('pt-BR', { maximumFractionDigits: d }) + '%' : '—');

export const factorFor = (inflation, ano) => {
  const f = inflation?.factors?.[String(ano)];
  return finite(f) ? f : null;
};

/** Maior resto: reparte `size` unidades entre as partes e garante soma exata. */
export function allocate(parts, size = 100) {
  const sum = parts.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return parts.map(() => 0);
  const raw = parts.map((p) => (p / sum) * size);
  const out = raw.map(Math.floor);
  let missing = size - out.reduce((a, b) => a + b, 0);
  raw
    .map((r, i) => ({ i, rest: r - Math.floor(r) }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i)
    .forEach(({ i }) => {
      if (missing-- > 0) out[i] += 1;
    });
  return out;
}

/** Cupom: a conta de uma cadeira dividida em parte do eleito e parte dos que perderam. */
export function receiptOf(row, factor = null, real = false) {
  if (!row || !finite(row.total) || !row.eleitos) return null;
  const k = real && factor ? factor : 1;
  const total = (row.total / row.eleitos) * k;
  const own = finite(row.gasto_eleitos) ? (row.gasto_eleitos / row.eleitos) * k : null;
  return {
    ano: row.ano,
    real: Boolean(real && factor),
    eleitos: row.eleitos,
    candidaturas: row.candidaturas,
    comValor: row.com_valor,
    cobertura: row.candidaturas ? (100 * row.com_valor) / row.candidaturas : null,
    eleito: own,
    derrotados: own == null ? null : total - own,
    total,
    mediana: finite(row.mediana) ? row.mediana * k : null,
  };
}

/** De cada R$ 100 gastos na disputa, quantos foram de quem se elegeu. */
export function hundredOf(row) {
  if (!row || !finite(row.total) || row.total <= 0 || !finite(row.gasto_eleitos)) return null;
  const [eleitos, derrotados] = allocate([row.gasto_eleitos, row.total - row.gasto_eleitos]);
  return { eleitos, derrotados };
}

/** Quantas "folhas" de salário mínimo desenhar: cada folha vale `unit` salários, no máximo ~20 folhas. */
export function scaleUnit(count) {
  if (!finite(count) || count <= 0) return null;
  const unit = [1, 10, 100, 1000, 10000].find((u) => count / u <= 20) ?? 10000;
  const sheets = count / unit;
  return { unit, full: Math.floor(sheets), partial: sheets - Math.floor(sheets) };
}

/** Uma etiqueta por ano da trilha; anos sem dados viram "ainda não apurado". */
export function tagsFor(track, rows = [], inflation = null) {
  return track.years.map((ano) => {
    const row = rows.find((r) => r.ano === ano);
    if (!row || !finite(row.valor)) return { ano, status: 'pending' };
    const factor = factorFor(inflation, ano);
    const real = finite(row.corrigido) ? row.corrigido : factor ? row.valor * factor : null;
    const wage = MIN_WAGE[ano] ? row.valor / MIN_WAGE[ano] : null;
    return { ano, status: 'ok', nominal: row.valor, real, wages: wage, scale: scaleUnit(wage), minWage: MIN_WAGE[ano] ?? null };
  });
}

/** Frase sobre a variação real entre duas etiquetas consecutivas. */
export function realChange(prev, next) {
  if (!prev?.real || !next?.real) return '';
  const delta = (100 * (next.real - prev.real)) / prev.real;
  const abs = Math.abs(delta).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  if (Math.abs(delta) < 1) return `Em reais de 2024, a cadeira custou o mesmo que em ${prev.ano}.`;
  return `Em reais de 2024, a cadeira ficou ${abs}% ${delta > 0 ? 'mais cara' : 'mais barata'} que em ${prev.ano}.`;
}

/** Controle "tire as campanhas mais caras": média dos eleitos após remover as k maiores despesas. */
export const trimLimit = (d) =>
  d && d.com_valor > 1 ? Math.max(0, Math.min(d.topo?.length || 0, d.com_valor - 1, Math.max(5, Math.ceil(d.com_valor * 0.1)))) : 0;

export function trimMean(d, k, factor = 1) {
  if (!d || !d.com_valor || !finite(d.soma)) return null;
  const kk = Math.min(Math.max(0, k), trimLimit(d));
  const removed = d.topo.slice(0, kk).reduce((a, b) => a + b, 0);
  return ((d.soma - removed) / (d.com_valor - kk)) * factor;
}

export function trimText(d, k, factor = 1) {
  const a = trimMean(d, 0, factor);
  const b = trimMean(d, k, factor);
  const med = finite(d?.mediana) ? d.mediana * factor : null;
  if (a == null) return '';
  if (!k) return `A média do gasto dos eleitos é ${money(a)}. A mediana, o eleito do meio, gastou ${money(med)}.`;
  return `Sem as ${k} campanhas mais caras entre os eleitos, a média cai de ${money(a)} para ${money(b)}. Para comparar, a mediana dos eleitos é ${money(med)}.`;
}

/** Posições do hemiciclo, da esquerda para a direita; fileiras com mais cadeiras nos arcos externos. */
export function seatLayout(n, { cx = 300, cy = 300, inner = 80, outer = 262 } = {}) {
  if (n <= 0) return [];
  const rows = Math.max(1, Math.min(6, Math.ceil(Math.sqrt(n / 4))));
  const radii = Array.from({ length: rows }, (_, i) => (rows === 1 ? outer : inner + (i * (outer - inner)) / (rows - 1)));
  const total = radii.reduce((a, b) => a + b, 0);
  const counts = radii.map((r) => Math.max(1, Math.round((n * r) / total)));
  counts[rows - 1] += n - counts.reduce((a, b) => a + b, 0);
  const seats = radii.flatMap((r, row) =>
    Array.from({ length: counts[row] }, (_, j) => {
      const theta = Math.PI * (1 - (j + 0.5) / counts[row]);
      return { x: cx + r * Math.cos(theta), y: cy - r * Math.sin(theta), theta, row };
    }),
  );
  return seats.sort((a, b) => b.theta - a.theta || a.row - b.row);
}

/** Agrupa os eleitos por partido (cunhas como num plenário) e atribui cada um a um assento. */
export function arrangeSeats(eleitos = [], rateio = null, factor = 1) {
  const ordered = [...eleitos].sort(
    (a, b) => String(a.partido || '').localeCompare(String(b.partido || '')) || (b.votos ?? 0) - (a.votos ?? 0),
  );
  const layout = seatLayout(ordered.length);
  return ordered.map((e, i) => {
    const own = finite(e.gastos) ? e.gastos * factor : null;
    return {
      ...layout[i],
      id: e.id,
      nome: e.nome,
      partido: e.partido,
      municipio: e.municipio,
      uf: e.uf,
      votos: e.votos,
      own,
      rateio,
      state: own == null ? 'ausente' : own === 0 ? 'zero' : 'informado',
      total: (own ?? 0) + (rateio ?? 0),
    };
  });
}

/** Painel de quórum de dados: quantos assentos têm despesa informada, zero declarado ou ausente. */
export function quorum(seats) {
  const c = { informado: 0, zero: 0, ausente: 0 };
  seats.forEach((s) => (c[s.state] += 1));
  return { ...c, total: seats.length };
}

/** Faixa (quartil de gasto) em que cai um gasto X; abaixo da primeira → 1, acima da última → última. */
export function bandForSpend(bands = [], x) {
  if (!bands.length || !finite(x)) return null;
  const sorted = [...bands].sort((a, b) => a.faixa - b.faixa);
  return sorted.find((b) => x <= b.maximo) ?? sorted.at(-1);
}

/** Posição (0–1) do controle em escala logarítmica → gasto em reais. */
export function spendFromSlider(t, min, max) {
  const lo = Math.log10(Math.max(1, min));
  const hi = Math.log10(Math.max(2, max));
  return Math.round(10 ** (lo + (hi - lo) * t));
}

export function queueText(band, x) {
  if (!band) return '';
  return `Entre as ${int(band.candidaturas)} candidaturas da faixa ${band.faixa} (de ${money(band.minimo)} a ${money(band.maximo)}), ${Math.round(band.taxa)} de cada 100 se elegeram. Você escolheu ${money(x)}.`;
}
