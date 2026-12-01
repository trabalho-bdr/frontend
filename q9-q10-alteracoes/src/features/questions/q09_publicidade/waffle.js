// Grade "R$ 100 de publicidade": cada quadrado é R$ 1 de cada R$ 100 gastos em publicidade
// identificada. Módulo puro: sem DOM, testável.

export const FAMILIES = [
  {
    id: 'papel',
    label: 'Papel e rua',
    hint: 'santinhos, adesivos, bandeiras e faixas',
    color: '#173e78',
    ink: '#fffaf0',
  },
  {
    id: 'tela',
    label: 'Telas',
    hint: 'impulsionamento pago nas redes',
    color: '#cf4939',
    ink: '#fffaf0',
  },
  {
    id: 'som',
    label: 'Som e imagem',
    hint: 'vídeo, jingle, carro de som, rádio e TV',
    color: '#e9bb40',
    ink: '#263341',
  },
  {
    id: 'geral',
    label: 'Sem tipo definido',
    hint: 'a nota diz só "publicidade" ou "marketing"',
    color: '#b9ab8d',
    ink: '#263341',
  },
];

// Duas trilhas comparáveis: eleição de cidade (2020, 2024) e de estado/país (2018, 2022, 2026).
export const TRACKS = [
  {
    id: 'cidade',
    label: 'Eleição de cidade',
    cargo: 'VEREADOR',
    subject: 'vereador',
    years: [2020, 2024],
  },
  {
    id: 'estado',
    label: 'Eleição de estado e país',
    cargo: 'DEPUTADO FEDERAL',
    subject: 'deputado federal',
    years: [2018, 2022, 2026],
  },
];

// Anos cuja prestação de contas ainda pode estar chegando.
export const PARTIAL_YEARS = new Set([2026]);

const strip = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Classifica um grupo normalizado do backend em uma das quatro famílias. */
export function familyOf(grupo) {
  const name = strip(grupo);
  if (/digital|impulsion|rede|internet/.test(name)) return 'tela';
  if (/impress|adesiv|boton|bandeira|faixa|banner/.test(name)) return 'papel';
  if (/audiovisual|carro de som|sonoriza|radio|televis|\btv\b|imprensa|video|jingle/.test(name))
    return 'som';
  return 'geral';
}

/** Soma o valor de cada família a partir de `grupos` ([{ grupo, valor }]). */
export function familyTotals(grupos = []) {
  const totals = Object.fromEntries(FAMILIES.map((f) => [f.id, 0]));
  for (const row of grupos) {
    const valor = Number(row?.valor);
    if (Number.isFinite(valor) && valor > 0) totals[familyOf(row.grupo)] += valor;
  }
  return totals;
}

/** Maior resto: distribui `size` quadrados e garante que a soma seja exatamente `size`. */
export function allocateTiles(totals, size = 100) {
  const ids = Object.keys(totals);
  const sum = ids.reduce((acc, id) => acc + totals[id], 0);
  if (!(sum > 0)) return Object.fromEntries(ids.map((id) => [id, 0]));
  const raw = ids.map((id) => ({ id, exact: (totals[id] / sum) * size }));
  const result = Object.fromEntries(raw.map((r) => [r.id, Math.floor(r.exact)]));
  let missing = size - Object.values(result).reduce((a, b) => a + b, 0);
  raw
    .map((r) => ({ id: r.id, rest: r.exact - Math.floor(r.exact) }))
    .sort((a, b) => b.rest - a.rest || ids.indexOf(a.id) - ids.indexOf(b.id))
    .forEach((r) => {
      if (missing > 0) {
        result[r.id] += 1;
        missing -= 1;
      }
    });
  return result;
}

/** Lista de 100 ids de família, na ordem de preenchimento (coluna a coluna). */
export function buildTiles(counts) {
  return FAMILIES.flatMap((f) => Array.from({ length: counts[f.id] || 0 }, () => f.id));
}

/** Resume um ano da API em contagens por 100, ou null quando não há publicidade identificada. */
export function summarizeYear(ano, data) {
  const totals = familyTotals(data?.grupos);
  const total = Object.values(totals).reduce((a, b) => a + b, 0);
  if (!(total > 0)) return null;
  const resumo = data?.resumo || {};
  return {
    ano,
    partial: PARTIAL_YEARS.has(ano),
    counts: allocateTiles(totals),
    publicidade: total,
    totalCampanha: Number(resumo.total_campanha) || null,
    emRevisao: Number(resumo.em_revisao) || 0,
  };
}

const family = (id) => FAMILIES.find((f) => f.id === id);

/** Frase principal e frase de comparação, usando só anos com contas completas. */
export function headlineFor(summaries, track) {
  const complete = summaries.filter((s) => s && !s.partial).sort((a, b) => a.ano - b.ano);
  if (!complete.length) return { title: '', sub: '' };
  const last = complete.at(-1);
  const leader = FAMILIES.map((f) => ({ id: f.id, n: last.counts[f.id] }))
    .filter((x) => x.id !== 'geral')
    .sort((a, b) => b.n - a.n)[0];
  const title = `Em ${last.ano}, ${leader.n} de cada R$ 100 em publicidade de ${track.subject} foram para ${family(leader.id).label.toLowerCase()}.`;
  const first = complete[0];
  if (first === last) return { title, sub: '' };
  const a = first.counts.tela,
    b = last.counts.tela;
  const sub =
    a === b
      ? `As telas ficaram em R$ ${a} de cada R$ 100 entre ${first.ano} e ${last.ano}.`
      : `As telas foram de R$ ${a} para R$ ${b} a cada R$ 100 entre ${first.ano} e ${last.ano}.`;
  return { title, sub };
}
