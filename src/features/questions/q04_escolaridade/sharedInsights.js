// Lógica pura da investigação da Q2 (patrimônio × chance de eleição).
// Tudo aqui é derivado das linhas já devolvidas por /pesquisa/2; nada acessa a rede.
const Z = 1.96;

export function wilson(events, n) {
  if (!n) return [null, null];
  const p = events / n;
  const denom = 1 + (Z * Z) / n;
  const center = (p + (Z * Z) / (2 * n)) / denom;
  const half = (Z * Math.sqrt((p * (1 - p)) / n + (Z * Z) / (4 * n * n))) / denom;
  return [100 * (center - half), 100 * (center + half)];
}

// Razão de taxas (risco relativo) A ÷ B com IC 95% pelo método do log.
export function riskRatio(a, b) {
  if (!a?.candidaturas || !b?.candidaturas || !a.eleitos || !b.eleitos) return null;
  const ratio = a.eleitos / a.candidaturas / (b.eleitos / b.candidaturas);
  const se = Math.sqrt(
    1 / a.eleitos - 1 / a.candidaturas + 1 / b.eleitos - 1 / b.candidaturas,
  );
  return {
    ratio,
    low: ratio * Math.exp(-Z * se),
    high: ratio * Math.exp(Z * se),
    percentMore: 100 * (ratio - 1),
  };
}

export const medianRatio = (a, b) =>
  a?.mediana > 0 && b?.mediana > 0 ? a.mediana / b.mediana : null;

export const notElectedShare = (row) =>
  row?.candidaturas ? 100 * (1 - row.eleitos / row.candidaturas) : null;

export const rate = (row) => (row?.candidaturas ? (100 * row.eleitos) / row.candidaturas : null);

// Em quantas pessoas, aproximadamente, 1 se elege ("1 em cada 8").
export const oneIn = (row) => (row?.eleitos ? Math.round(row.candidaturas / row.eleitos) : null);

// Ganho de taxa do decil 1 ao 5 e do 5 ao 10. Só com decis completos.
export function gainSplit(positives, bins) {
  if (bins !== 10) return null;
  const at = (n) => positives.find((r) => r.faixa === n);
  const [d1, d5, d10] = [at(1), at(5), at(10)];
  if (!d1 || !d5 || !d10) return null;
  const first = rate(d5) - rate(d1);
  const second = rate(d10) - rate(d5);
  const total = first + second;
  return {
    first,
    second,
    perFirst: first / 4,
    perSecond: second / 5,
    firstShare: total > 0 ? (100 * first) / total : null,
  };
}

// Um grupo pequeno "parece" ir bem ou mal por acaso; checa se a taxa de
// referência cai dentro do seu intervalo de confiança.
export function smallGroup(row, reference) {
  if (!row) return null;
  const [low, high] = [
    row.intervalo_inferior ?? wilson(row.eleitos, row.candidaturas)[0],
    row.intervalo_superior ?? wilson(row.eleitos, row.candidaturas)[1],
  ];
  const ref = rate(reference);
  return {
    row,
    low,
    high,
    small: Boolean(row.amostra_pequena) || row.candidaturas < 100,
    referenceInside: ref != null && ref >= low && ref <= high,
  };
}

export function wealthInsights(data) {
  const rows = (data?.rows || []).filter((r) => r.candidaturas > 0 && r.valor != null);
  const bins = data?.bins || (rows.reduce((m, r) => Math.max(m, r.faixa ?? 0), 0) >= 5 ? 10 : 4);
  const positives = rows.filter((r) => r.faixa !== 0).sort((a, b) => a.faixa - b.faixa);
  const zero = rows.find((r) => r.faixa === 0) || null;
  if (positives.length < 2) return null;
  const poorest = positives[0];
  const richest = positives.at(-1);
  const middle = bins === 10 ? positives.find((r) => r.faixa === 5) || null : null;
  const summary = data?.summary || {};
  return {
    bins,
    unit: bins === 10 ? 'decil' : 'quartil',
    total: rows.reduce((sum, r) => sum + r.candidaturas, 0),
    positives,
    zero,
    poorest,
    richest,
    middle,
    risk: riskRatio(richest, poorest),
    medians: medianRatio(richest, poorest),
    notElected: { poorest: notElectedShare(poorest), richest: notElectedShare(richest) },
    gain: gainSplit(positives, bins),
    zeroCheck: smallGroup(zero, poorest),
    coverage: {
      candidaturas: summary.candidaturas ?? null,
      conhecidos: summary.conhecidos ?? null,
      semPatrimonio:
        summary.candidaturas != null && summary.conhecidos != null
          ? summary.candidaturas - summary.conhecidos
          : null,
    },
  };
}

const pt = (v, d = 1) => v.toLocaleString('pt-BR', { maximumFractionDigits: d });
const money = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');

// Fala curta (~75 s) montada com os números do recorte. Null quando o recorte
// não permite contraste entre extremos.
export function buildTalk(ins, scopeLabel = '') {
  if (!ins?.risk) return null;
  const { poorest, richest, risk, medians, notElected } = ins;
  const part = (n) => `${n}º ${ins.unit}`;
  return [
    'Se a campanha custa caro, ter patrimônio alto garante a vitória? Não garante, mas ajuda, e dá para medir.',
    `${scopeLabel ? scopeLabel + ': d' : 'D'}ividimos os candidatos em ${ins.bins} grupos de tamanho parecido, do menos ao mais rico.`,
    `No grupo mais pobre (${part(1)}, até ${money(poorest.maximo)}), ${pt(rate(poorest))}% se elegeram: 1 em cada ${oneIn(poorest)}.`,
    `No mais rico, com patrimônio mediano de ${money(richest.mediana)}, ${pt(rate(richest))}%: 1 em cada ${oneIn(richest)}.`,
    `É ${pt(risk.ratio)} vezes mais chance (intervalo de ${pt(risk.low)} a ${pt(risk.high)}).`,
    medians
      ? `Mas olhe a escala: o patrimônio é cerca de ${pt(medians, 0)} vezes maior, a chance só ${pt(risk.ratio)} vezes.`
      : '',
    `E mesmo no topo, ${pt(notElected.richest, 0)}% das candidaturas não se elegem.`,
    'É uma associação, não uma causa: patrimônio anda junto com partido, experiência e estrutura de campanha.',
  ]
    .filter(Boolean)
    .join(' ');
}

export const fmt = (v, digits = 1) =>
  v == null || !Number.isFinite(v)
    ? 'Não informado'
    : v.toLocaleString('pt-BR', { maximumFractionDigits: digits });

// O hash da URL é a rota do site: um <a href="#id"> comum levaria à tela inicial.
export function jumpTo(id) {
  return (event) => {
    event.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
}
