// Pure helpers for the legenda storytelling & representation page (Q5).
// Rule: counts are summed first and only then divided; missing values stay missing.
import partiesMeta from '../../shared/parties.json' with { type: 'json' };
import { hasNumber, legendRate } from './legenda.js';

const RENAME_MAP = (() => {
  const map = new Map();
  for (const [oldSigla, newSigla] of partiesMeta.nameGroups || []) {
    map.set(oldSigla, newSigla);
  }
  return map;
})();

const MERGER_CREATIONS = new Set(['UNIÃO', 'PRD']);

export const yearsOf = (rows) =>
  [...new Set((rows || []).map((r) => Number(r.ano)).filter(Number.isFinite))].sort(
    (a, b) => a - b,
  );

/**
 * Harmonizes pure party renames (e.g. PR -> PL after 2006, PRB -> REPUBLICANOS, PPS -> CIDADANIA)
 * without gluing mergers or incorporations (such as DEM + PSL -> UNIÃO or PTB + PATRIOTA -> PRD).
 */
export function canonicalSigla(sigla, year, harmonize = false) {
  const raw = String(sigla || '').trim();
  if (!harmonize || !raw) return raw;
  if (raw === 'PL' && Number(year) < 2006) return raw;
  return RENAME_MAP.get(raw) || raw;
}

/** Returns historical context (rename, merger or incorporation) for a party acronym. */
export function partyEventBadge(sigla) {
  const s = String(sigla || '').trim();
  if (!s) return null;
  const note = partiesMeta.notes?.[s] || '';
  if (MERGER_CREATIONS.has(s)) {
    return {
      kind: 'fusao',
      badge: 'Nova fusão',
      note: note || 'Criado por fusão partidária; sem par direto na eleição anterior.',
    };
  }
  if (partiesMeta.events?.[s]) {
    const [dest, yr] = partiesMeta.events[s];
    return {
      kind: 'evento',
      badge: `→ ${dest} (${yr})`,
      note: note || `Passou por fusão ou incorporação rumo a ${dest} em ${yr}.`,
    };
  }
  const group = (partiesMeta.nameGroups || []).find((g) => g.includes(s));
  if (group) {
    const [oldName, newName] = group;
    return {
      kind: 'renomeacao',
      badge: s === newName ? `antes ${oldName}` : `depois ${newName}`,
      oldName,
      newName,
      note: `Mudança de nome da mesma legenda (${oldName} → ${newName}).${note ? ' ' + note : ''}`,
    };
  }
  return note ? { kind: 'nota', badge: 'Histórico', note } : null;
}

/** Sum a group of rows. Returns null when the group is empty or has any unknown count. */
export function sumRate(rows) {
  if (!rows?.length || rows.some((r) => !hasNumber(r.legenda) || !hasNumber(r.nominais)))
    return null;
  const legenda = rows.reduce((s, r) => s + Number(r.legenda), 0),
    nominais = rows.reduce((s, r) => s + Number(r.nominais), 0);
  const rate = legendRate(legenda, nominais);
  return rate === null ? null : { legenda, nominais, total: legenda + nominais, rate };
}

/** "1 em cada N" for small shares, "N em cada 10" for large ones. */
export function oneIn(rate) {
  if (!hasNumber(rate) || Number(rate) <= 0) return null;
  const r = Number(rate);
  if (r >= 50)
    return {
      kind: 'tenths',
      n: Math.round(r / 10),
      text: `${Math.round(r / 10)} em cada 10`,
    };
  const n = Math.max(1, Math.round(100 / r));
  return { kind: 'one', n, text: n === 1 ? 'quase todos' : `1 em cada ${n}` };
}

/** Before/after comparison of one office using its two latest elections. */
export function officeStory(rows, cargo) {
  const items = (rows || []).filter((r) => r.cargo === cargo);
  const years = yearsOf(items).slice(-2);
  if (years.length < 2) return { cargo, years, before: null, after: null, delta: null };
  const [y1, y2] = years;
  const before = sumRate(items.filter((r) => Number(r.ano) === y1)),
    after = sumRate(items.filter((r) => Number(r.ano) === y2));
  return {
    cargo,
    years,
    before: before && { ano: y1, ...before },
    after: after && { ano: y2, ...after },
    delta: before && after ? after.rate - before.rate : null,
    legendaDelta: before && after ? after.legenda - before.legenda : null,
    totalDelta: before && after ? after.total - before.total : null,
  };
}

/** One sticker per office and state: two latest elections of that office. */
export function stateStickers(rowsByCargo, offices, ufs) {
  return offices.flatMap((cargo) => {
    const rows = rowsByCargo[cargo] || [];
    const years = yearsOf(rows).slice(-2);
    const [y1, y2] = years.length > 1 ? years : [null, years[0]];
    return ufs.map((uf) => {
      const pick = (y) => sumRate(rows.filter((r) => r.uf === uf && Number(r.ano) === y));
      const before = y1 != null ? pick(y1) : null,
        after = y2 != null ? pick(y2) : null;
      return {
        cargo,
        uf,
        y1,
        y2,
        before: before?.rate ?? null,
        after: after?.rate ?? null,
        beforeLegenda: before?.legenda ?? null,
        afterLegenda: after?.legenda ?? null,
        beforeTotal: before?.total ?? null,
        afterTotal: after?.total ?? null,
        delta: before && after ? after.rate - before.rate : null,
      };
    });
  });
}

/**
 * Detailed driver breakdown for one state + cargo slice when inspecting a state sticker.
 */
export function stateDriverSummary(rows, uf, { harmonize = false } = {}) {
  const stateRows = (rows || []).filter((r) => r.uf === uf);
  const years = yearsOf(stateRows).slice(-2);
  if (!years.length) return null;
  const [y1, y2] = years.length > 1 ? years : [null, years[0]];
  const beforeAgg = y1 != null ? sumRate(stateRows.filter((r) => Number(r.ano) === y1)) : null;
  const afterAgg = sumRate(stateRows.filter((r) => Number(r.ano) === y2));
  const story = partyStory(stateRows, { harmonize });
  const topLegenda = story.parties.filter((p) => p.legenda > 0).slice(0, 4);
  const risers = story.parties
    .filter((p) => p.delta !== null && p.delta > 0 && p.total >= 1000)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 3);
  const fallers = story.parties
    .filter((p) => p.delta !== null && p.delta < 0 && p.total >= 1000)
    .sort((a, b) => a.delta - b.delta)
    .slice(0, 3);
  return {
    uf,
    y1,
    y2,
    before: beforeAgg,
    after: afterAgg,
    delta: beforeAgg && afterAgg ? afterAgg.rate - beforeAgg.rate : null,
    legendaDelta: beforeAgg && afterAgg ? afterAgg.legenda - beforeAgg.legenda : null,
    topLegenda,
    risers,
    fallers,
  };
}

/**
 * Party aggregate for one year across the rows given (e.g. the six states).
 * Rows with unknown counts are excluded and reported, never treated as zero.
 */
export function partyTotals(rows, year, { harmonize = false } = {}) {
  const groups = new Map();
  let excluded = 0;
  for (const r of rows || []) {
    if (Number(r.ano) !== year) continue;
    if (!hasNumber(r.legenda) || !hasNumber(r.nominais)) {
      excluded += 1;
      continue;
    }
    const rawSigla = r.partido || 'Não informado';
    const key = canonicalSigla(rawSigla, year, harmonize);
    const g = groups.get(key) || {
      partido: key,
      rawSiglas: new Set(),
      id_partido: r.id_partido,
      legenda: 0,
      nominais: 0,
    };
    g.rawSiglas.add(rawSigla);
    g.legenda += Number(r.legenda);
    g.nominais += Number(r.nominais);
    groups.set(key, g);
  }
  const list = [...groups.values()].map((g) => ({
    partido: g.partido,
    siglasObservadas: [...g.rawSiglas],
    id_partido: g.id_partido,
    legenda: g.legenda,
    nominais: g.nominais,
    total: g.legenda + g.nominais,
    rate: legendRate(g.legenda, g.nominais),
  }));
  const legendaTotal = list.reduce((s, g) => s + g.legenda, 0);
  const validTotal = list.reduce((s, g) => s + g.total, 0);
  return {
    excluded,
    legendaTotal,
    validTotal,
    overallRate: validTotal ? (100 * legendaTotal) / validTotal : null,
    parties: list
      .map((g) => ({
        ...g,
        share: legendaTotal ? (100 * g.legenda) / legendaTotal : null,
        validShare: validTotal ? (100 * g.total) / validTotal : null,
      }))
      .sort((a, b) => b.legenda - a.legenda || a.partido.localeCompare(b.partido, 'pt-BR')),
  };
}

/** Latest-year party totals with the previous election of the same sigla (or renamed sigla) attached. */
export function partyStory(rows, options = {}) {
  const harmonize = Boolean(options?.harmonize);
  const years = yearsOf(rows).slice(-2);
  const [y1, y2] = years.length > 1 ? years : [null, years[0]];
  if (y2 == null)
    return {
      years: [],
      parties: [],
      legendaTotal: 0,
      validTotal: 0,
      overallRate: null,
      excluded: 0,
    };
  const now = partyTotals(rows, y2, { harmonize }),
    before = y1 != null ? partyTotals(rows, y1, { harmonize }) : { parties: [] };
  const old = new Map(before.parties.map((p) => [p.partido, p]));
  const parties = now.parties.map((p) => {
    const prev = old.get(p.partido);
    const renamedFrom =
      prev && prev.siglasObservadas?.find((s) => s !== p.partido)
        ? prev.siglasObservadas.find((s) => s !== p.partido)
        : null;
    return {
      ...p,
      before: prev?.rate ?? null,
      beforeLegenda: prev?.legenda ?? null,
      delta: prev && p.rate !== null && prev.rate !== null ? p.rate - prev.rate : null,
      renamedFrom,
      event: partyEventBadge(p.partido),
    };
  });
  const comparable = parties.filter((p) => p.delta !== null);
  return {
    years: y1 != null ? [y1, y2] : [y2],
    parties,
    legendaTotal: now.legendaTotal,
    validTotal: now.validTotal,
    overallRate: now.overallRate,
    excluded: now.excluded,
    comparable: comparable.length,
    fell: comparable.filter((p) => p.delta < 0).length,
    rose: comparable.filter((p) => p.delta > 0).length,
  };
}

/** Parties whose voters mostly type only the party number, with a minimum size. */
export function flagParties(parties, { minVotes = 1000, minRate = 20, limit = 4 } = {}) {
  return (parties || [])
    .filter((p) => p.total >= minVotes && p.rate !== null && p.rate >= minRate)
    .sort((a, b) => b.rate - a.rate)
    .slice(0, limit);
}

/**
 * Groups parties into 3 distinct, non-overlapping electoral profiles:
 * 1) marcaENome: Major parties (>=3% of valid votes) with above-average party-vote loyalty.
 * 2) bandeira: Programmatic/ideological siglas (>=1,500 votes) with high intra-party legenda (>=7.5%).
 * 3) nomes: Major personalistic machines (>=3% of valid votes) where >96% of votes are nominal.
 */
export function classifyPartyArchetypes(parties, overallRate = 5) {
  const valid = (parties || []).filter((p) => p.rate !== null && p.total > 0);
  const totalVotes = valid.reduce((s, p) => s + p.total, 0);
  const majorCutoff = totalVotes * 0.035;
  const threshold = Math.max(4.5, overallRate || 5);

  const marcaENome = valid
    .filter((p) => p.total >= majorCutoff && p.rate >= threshold)
    .sort((a, b) => b.legenda - a.legenda)
    .slice(0, 4);
  const used = new Set(marcaENome.map((p) => p.partido));

  const bandeira = valid
    .filter(
      (p) => !used.has(p.partido) && p.total >= 1500 && p.rate >= Math.max(7.5, threshold * 1.4),
    )
    .sort((a, b) => b.rate - a.rate)
    .slice(0, 5);
  for (const p of bandeira) used.add(p.partido);

  const nomes = valid
    .filter((p) => !used.has(p.partido) && p.total >= majorCutoff)
    .sort((a, b) => a.rate - b.rate || b.total - a.total)
    .slice(0, 5);

  return { marcaENome, bandeira, nomes };
}

/**
 * Summarizes party vote baskets vs seats won from /legenda-investigacao/resumo.
 */
export function summarizeBenchAndPool(partidos) {
  const rows = (partidos || [])
    .filter((p) => hasNumber(p.legenda) && hasNumber(p.nominais))
    .map((p) => {
      const legenda = Number(p.legenda),
        nominais = Number(p.nominais),
        total = legenda + nominais,
        cadeiras = hasNumber(p.cadeiras) ? Number(p.cadeiras) : null,
        candidaturas = hasNumber(p.candidaturas) ? Number(p.candidaturas) : 0;
      return {
        id_partido: p.id_partido,
        partido: p.partido || 'Não informado',
        legenda,
        nominais,
        total,
        rate: legendRate(legenda, nominais),
        cadeiras,
        candidaturas,
      };
    });
  const totalVotes = rows.reduce((s, r) => s + r.total, 0);
  const totalLegenda = rows.reduce((s, r) => s + r.legenda, 0);
  const knownSeats = rows.every((r) => r.cadeiras !== null);
  const totalSeats = knownSeats ? rows.reduce((s, r) => s + r.cadeiras, 0) : null;
  const enriched = rows
    .map((r) => ({
      ...r,
      voteShare: totalVotes ? (100 * r.total) / totalVotes : null,
      seatShare: totalSeats ? (100 * (r.cadeiras || 0)) / totalSeats : null,
    }))
    .sort((a, b) => (b.cadeiras ?? -1) - (a.cadeiras ?? -1) || b.total - a.total);
  return {
    totalVotes,
    totalLegenda,
    totalSeats,
    votesPerSeat: totalSeats ? Math.round(totalVotes / totalSeats) : null,
    withSeats: enriched.filter((r) => (r.cadeiras || 0) > 0),
    withoutSeats: enriched.filter((r) => r.cadeiras === 0 && r.total > 0).slice(0, 5),
    all: enriched,
  };
}

/**
 * Audits municipal/state territory rankings from /legenda-investigacao/territorios.
 * Flags records where nominais === 0 and legenda > 0 (source data anomaly) instead of ranking them as 100%.
 */
export function auditTerritoryRanking(rows, { minVotes = 0 } = {}) {
  const anomalies = [];
  const valid = [];
  let incomplete = 0;
  for (const r of rows || []) {
    if (!hasNumber(r.legenda) || !hasNumber(r.nominais) || !hasNumber(r.valor)) {
      incomplete += 1;
      continue;
    }
    const legenda = Number(r.legenda),
      nominais = Number(r.nominais),
      total = legenda + nominais;
    if (total <= 0) continue;
    if (nominais === 0 && legenda > 0) {
      anomalies.push({ ...r, legenda, nominais, total, valor: Number(r.valor) });
      continue;
    }
    if (total >= minVotes) {
      valid.push({
        ...r,
        legenda,
        nominais,
        total,
        valor: Number(r.valor),
        cadeiras: hasNumber(r.cadeiras) ? Number(r.cadeiras) : null,
      });
    }
  }
  valid.sort((a, b) => b.valor - a.valor || b.total - a.total);
  const median = valid.length ? valid[Math.floor(valid.length / 2)].valor : null;
  return {
    valid,
    top: valid.slice(0, 6),
    bottom: [...valid].reverse().slice(0, 6),
    median,
    anomalies,
    incomplete,
  };
}

export function hemicycleLayout(seats) {
  const list = seats || [];
  const n = list.length;
  if (!n) return { points: [], dotRadius: 8 };

  const rows =
    n <= 6
      ? 1
      : n <= 16
        ? 2
        : n <= 44
          ? 3
          : n <= 90
            ? 4
            : n <= 165
              ? 6
              : Math.max(8, Math.ceil(Math.sqrt(n) / 1.8));
  const cx = 300,
    cy = 288,
    rMin = rows === 1 ? 190 : 104,
    rMax = 272;

  const radii = Array.from({ length: rows }, (_, k) =>
    rows === 1 ? rMin : rMin + (k * (rMax - rMin)) / (rows - 1),
  );
  const sumR = radii.reduce((s, r) => s + r, 0);
  const quotas = radii.map((r) => (n * r) / sumR);
  const counts = quotas.map((q) => Math.floor(q));
  let rem = n - counts.reduce((s, c) => s + c, 0);
  const order = quotas
    .map((q, i) => ({ i, frac: q - Math.floor(q) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < rem; k++) counts[order[k].i] += 1;

  const slots = [];
  const pad = 0.08;
  for (let k = 0; k < rows; k++) {
    const m = counts[k];
    const r = radii[k];
    for (let j = 0; j < m; j++) {
      const theta = m === 1 ? Math.PI / 2 : Math.PI - pad - (j * (Math.PI - 2 * pad)) / (m - 1);
      slots.push({
        theta,
        r,
        x: Number((cx + r * Math.cos(theta)).toFixed(2)),
        y: Number((cy - r * Math.sin(theta)).toFixed(2)),
      });
    }
  }
  slots.sort((a, b) => b.theta - a.theta || a.r - b.r);

  const dotRadius =
    n <= 25
      ? 12.5
      : n <= 55
        ? 9.8
        : n <= 100
          ? 8
          : n <= 165
            ? 6.8
            : Math.min(5.3, ((rMax - rMin) / (rows - 1)) * 0.4);
  return {
    dotRadius,
    points: list.map((seat, i) => ({
      ...seat,
      x: slots[i].x,
      y: slots[i].y,
    })),
  };
}

export const compactNumber = (n) => {
  if (!hasNumber(n)) return '—';
  const v = Number(n);
  if (Math.abs(v) >= 1e6)
    return (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi';
  if (Math.abs(v) >= 1e4) return Math.round(v / 1e3).toLocaleString('pt-BR') + ' mil';
  return v.toLocaleString('pt-BR');
};
