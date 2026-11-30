export const metrics = {
  pib_pc: {
    label: 'PIB por habitante',
    reference: 'PIB e população de 2022',
    unit: 'R$ por habitante',
    groups: ['Abaixo de R$ 20 mil', 'R$ 20 a 50 mil', 'A partir de R$ 50 mil'],
  },
  populacao: {
    label: 'População',
    reference: 'Censo 2022',
    unit: 'habitantes',
    groups: ['Até 20 mil', '20 a 100 mil', 'Mais de 100 mil'],
  },
  aptos: {
    label: 'Eleitorado',
    reference: 'Ano da eleição',
    unit: 'eleitores aptos',
    groups: ['Até 20 mil', '20 a 100 mil', 'Mais de 100 mil'],
  },
  idhm: {
    label: 'IDHM',
    reference: 'Referência 2010',
    unit: 'IDHM',
    groups: ['Abaixo de 0,600', '0,600 a 0,699', 'A partir de 0,700'],
  },
};
export const known = (v) => typeof v === 'number' && Number.isFinite(v);

export function officeVoteSummary(rows) {
  const denominators=new Map();
  for(const r of rows) if(r.total>0) denominators.set(r.grupo,{total:r.total,municipios:r.municipios});
  const total=[...denominators.values()].reduce((s,r)=>s+r.total,0);
  return {total,municipalities:[...denominators.values()].reduce((s,r)=>s+(r.municipios||0),0),
    parties:partyProfiles(rows).map((p)=>({party:p.party,votes:p.votes,share:total?100*p.votes/total:null}))};
}
export function profileBand(value, metric = 'populacao') {
  if (!known(value) || value < 0) return null;
  if (metric === 'pib_pc') return value < 20000 ? 0 : value < 50000 ? 1 : 2;
  return metric === 'idhm'
    ? value < 0.6
      ? 0
      : value < 0.7
        ? 1
        : 2
    : value <= 20000
      ? 0
      : value <= 100000
        ? 1
        : 2;
}
export function turnoutGroups(rows, metric = 'populacao') {
  return metrics[metric].groups.map((label, band) => {
    const members = rows.filter(
      (r) =>
        profileBand(r[metric], metric) === band &&
        known(r.abstencao) &&
        r.aptos > 0 &&
        known(r.abstencoes),
    );
    const aptos = members.reduce((n, r) => n + r.aptos, 0);
    const abstencoes = members.reduce((n, r) => n + r.abstencoes, 0);
    return {
      label,
      band,
      n: members.length,
      aptos,
      abstencoes,
      value: aptos ? (100 * abstencoes) / aptos : null,
    };
  });
}
export function partyProfiles(rows) {
  const parties = new Map();
  for (const r of rows) {
    if (!known(r.votos) || !(r.total > 0)) continue;
    const p = parties.get(r.partido) || { party: r.partido, votes: 0, groups: [null, null, null] };
    p.votes += r.votos;
    p.groups[r.grupo] = { ...r, value: (100 * r.votos) / r.total };
    parties.set(r.partido, p);
  }
  const result = [...parties.values()].sort(
    (a, b) => b.votes - a.votes || a.party.localeCompare(b.party),
  );
  // An absent party cell is zero only when the profile has a known denominator.
  const denominators = new Map(rows.filter((r) => r.total > 0).map((r) => [r.grupo, r]));
  for (const p of result)
    for (let i = 0; i < 3; i++) {
      if (!p.groups[i] && denominators.has(i))
        p.groups[i] = {
          grupo: i,
          value: 0,
          votos: 0,
          total: denominators.get(i).total,
          municipios: denominators.get(i).municipios,
          municipios_com_votos: 0,
          concentracao_media: denominators.get(i).concentracao_media,
        };
    }
  return result;
}
export function leadersByProfile(parties) {
  return [0, 1, 2].map(
    (i) =>
      [...parties]
        .filter((p) => known(p.groups[i]?.value))
        .sort(
          (a, b) => b.groups[i].value - a.groups[i].value || a.party.localeCompare(b.party),
        )[0] || null,
  );
}
export function municipalityPoints(rows, metric, target) {
  return rows
    .filter((r) => known(r[metric]) && known(r[target]) && (metric === 'idhm' || r[metric] > 0))
    .map((r) => ({ ...r, x: r[metric], y: r[target] }));
}
export function median(values) {
  const a = values.filter(known).sort((x, y) => x - y);
  return a.length
    ? (a[Math.floor((a.length - 1) / 2)] + a[Math.ceil((a.length - 1) / 2)]) / 2
    : null;
}
export function association(rows, x, y) {
  const pairs = rows.filter((r) => known(r[x]) && known(r[y]));
  if (pairs.length < 3) return null;
  const mean = (k) => pairs.reduce((s, r) => s + r[k], 0) / pairs.length;
  const mx = mean(x),
    my = mean(y);
  const den = Math.sqrt(
    pairs.reduce((s, r) => s + (r[x] - mx) ** 2, 0) *
      pairs.reduce((s, r) => s + (r[y] - my) ** 2, 0),
  );
  return den ? pairs.reduce((s, r) => s + (r[x] - mx) * (r[y] - my), 0) / den : null;
}
export function associationLabel(value) {
  if (!known(value)) return 'Sem pares suficientes para identificar uma associação.';
  const strength = Math.abs(value);
  if (strength < 0.2)
    return 'Não aparece uma tendência consistente de aumento ou queda entre os municípios.';
  return `O resultado tende a ${value > 0 ? 'aumentar' : 'diminuir'} com o indicador. A associação por ordenação é ${strength < 0.4 ? 'fraca' : strength < 0.7 ? 'moderada' : 'forte'}.`;
}
export function rankedAssociation(rows, x, y) {
  const pairs = rows.filter((r) => known(r[x]) && known(r[y]));
  const rank = (key) => {
    const sorted = pairs.map((r, i) => ({ i, v: r[key] })).sort((a, b) => a.v - b.v),
      result = [];
    for (let i = 0; i < sorted.length; ) {
      let j = i + 1;
      while (j < sorted.length && sorted[j].v === sorted[i].v) j++;
      for (let k = i; k < j; k++) result[sorted[k].i] = (i + j - 1) / 2;
      i = j;
    }
    return result;
  };
  const a = rank(x),
    b = rank(y);
  return association(
    pairs.map((_, i) => ({ a: a[i], b: b[i] })),
    'a',
    'b',
  );
}
export function turnoutComparison(before, after) {
  const valid = (r) => known(r.abstencao) && known(r.abstencoes) && r.aptos > 0;
  const old = new Map(before.filter(valid).map((r) => [String(r.id), r]));
  const pairs = after.filter((r) => valid(r) && old.has(String(r.id)));
  const rate = (rows) => {
    const den = rows.reduce((s, r) => s + r.aptos, 0);
    return den ? (100 * rows.reduce((s, r) => s + r.abstencoes, 0)) / den : null;
  };
  return {
    n: pairs.length,
    down: pairs.filter((r) => r.abstencao < old.get(String(r.id)).abstencao).length,
    before: rate(pairs.map((r) => old.get(String(r.id)))),
    after: rate(pairs),
  };
}
export function stateAssociations(rows, metric, target) {
  return [...new Set(rows.map((r) => r.uf))].sort().map((uf) => {
    const members = municipalityPoints(
      rows.filter((r) => r.uf === uf),
      metric,
      target,
    );
    return { uf, n: members.length, value: rankedAssociation(members, metric, target) };
  });
}

/**
 * Computes top N parties inside each of the 3 socioeconomic/size bands (0, 1, 2),
 * plus concentration of the leading party in each band.
 */
export function topPartiesByBand(parties, limit = 3) {
  return [0, 1, 2].map((band) => {
    const ranked = [...(parties || [])]
      .filter((p) => known(p.groups?.[band]?.value) && p.groups[band].value > 0)
      .sort(
        (a, b) => b.groups[band].value - a.groups[band].value || a.party.localeCompare(b.party),
      );
    const sample = ranked[0]?.groups?.[band] || null;
    return {
      band,
      municipios: sample?.municipios ?? 0,
      concentracao: sample?.concentracao_media ?? null,
      leaders: ranked.slice(0, limit).map((p) => ({
        party: p.party,
        value: p.groups[band].value,
        votos: p.groups[band].votos,
        municipiosComVotos: p.groups[band].municipios_com_votos,
      })),
    };
  });
}

/**
 * Summarizes abstention and party vote share per state (UF) for tactile state stickers.
 */
export function stateTurnoutStickers(rows, ufs) {
  return (ufs || []).map((uf) => {
    const cityRows = (rows || []).filter((r) => r.uf === uf);
    const validTurnout = cityRows.filter(
      (r) => known(r.abstencao) && known(r.abstencoes) && r.aptos > 0,
    );
    const aptos = validTurnout.reduce((s, r) => s + r.aptos, 0);
    const abstencoes = validTurnout.reduce((s, r) => s + r.abstencoes, 0);

    const validVotes = cityRows.filter(
      (r) => known(r.votos_validos) && r.votos_validos > 0 && known(r.votos_partido),
    );
    const totalVotes = validVotes.reduce((s, r) => s + r.votos_validos, 0);
    const partyVotes = validVotes.reduce((s, r) => s + r.votos_partido, 0);

    return {
      uf,
      municipios: cityRows.length,
      aptos,
      abstencoes,
      abstencao: aptos > 0 ? (100 * abstencoes) / aptos : null,
      partyShare: totalVotes > 0 ? (100 * partyVotes) / totalVotes : null,
    };
  });
}

/**
 * Returns highest and lowest municipalities for a chosen target ('abstencao' or 'participacao_partido').
 */
export function cityExtremes(rows, target = 'abstencao', limit = 5) {
  const valid = (rows || []).filter((r) => known(r[target]));
  const desc = [...valid].sort(
    (a, b) => b[target] - a[target] || a.nome.localeCompare(b.nome, 'pt-BR'),
  );
  const asc = [...valid].sort(
    (a, b) => a[target] - b[target] || a.nome.localeCompare(b.nome, 'pt-BR'),
  );
  return {
    highest: desc.slice(0, limit),
    lowest: asc.slice(0, limit),
    total: valid.length,
  };
}

/**
 * Builds a 3 (Population size: <=20k, 20-100k, >100k) x 2 (Economic cut: below vs above cut)
 * matrix of summed abstention rates and top party share if present.
 */
export function crossProfileMatrix(rows, econMetric = 'pib_pc') {
  const cut = econMetric === 'idhm' ? 0.66 : 25000;
  const sizeLabels = ['Pequenas (até 20 mil)', 'Médias (20 a 100 mil)', 'Grandes (+100 mil)'];
  const econLabels =
    econMetric === 'idhm'
      ? ['Menor IDHM (< 0,66)', 'Maior IDHM (0,66+)']
      : ['Menor PIB/pessoa (< R$ 25 mil)', 'Maior PIB/pessoa (R$ 25 mil+)'];

  const grid = sizeLabels.map((sLabel, sIdx) => ({
    sizeBand: sIdx,
    sizeLabel: sLabel,
    cells: econLabels.map((eLabel, eIdx) => {
      const members = (rows || []).filter((r) => {
        if (!known(r.populacao) || !known(r[econMetric])) return false;
        if (!known(r.abstencao) || !known(r.abstencoes) || !(r.aptos > 0)) return false;
        const sb = profileBand(r.populacao, 'populacao');
        const eb = r[econMetric] >= cut ? 1 : 0;
        return sb === sIdx && eb === eIdx;
      });
      const aptos = members.reduce((sum, r) => sum + r.aptos, 0);
      const abstencoes = members.reduce((sum, r) => sum + r.abstencoes, 0);
      const validVotes = members.filter(
        (r) => known(r.votos_validos) && r.votos_validos > 0 && known(r.votos_partido),
      );
      const totV = validVotes.reduce((sum, r) => sum + r.votos_validos, 0);
      const parV = validVotes.reduce((sum, r) => sum + r.votos_partido, 0);

      return {
        econBand: eIdx,
        econLabel: eLabel,
        n: members.length,
        aptos,
        abstencoes,
        abstencao: aptos > 0 ? (100 * abstencoes) / aptos : null,
        partyShare: totV > 0 ? (100 * parV) / totV : null,
      };
    }),
  }));

  return { econMetric, econLabels, rows: grid };
}

/**
 * Computes 0..100 relative rank position of a value among all valid municipal values for a visual ruler.
 */
export function cityRelativePosition(rows, key, value) {
  if (!known(value)) return null;
  const vals = (rows || [])
    .map((r) => r[key])
    .filter(known)
    .sort((a, b) => a - b);
  if (!vals.length) return null;
  const below = vals.filter((v) => v <= value).length;
  return Math.round((100 * below) / vals.length);
}

const foldText = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * Ranks municipalities by a chosen indicator without turning missing values into zero.
 * Preserves each municipality's true rank in the active slice even when filtering by text search.
 */
export function rankMunicipalities(
  rows,
  { metric = 'abstencao', order = 'desc', porte = '', query = '' } = {},
) {
  const byPorte =
    porte === '' || porte === null || porte === undefined
      ? rows || []
      : (rows || []).filter((r) => profileBand(r.populacao, 'populacao') === Number(porte));

  const valid = [];
  let missingCount = 0;
  for (const r of byPorte) {
    if (known(r?.[metric])) valid.push(r);
    else missingCount += 1;
  }

  const dir = order === 'asc' ? 1 : -1;
  valid.sort((a, b) => {
    const diff = (a[metric] - b[metric]) * dir;
    if (diff !== 0) return diff;
    return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR');
  });

  const maxValue = valid.reduce((acc, r) => Math.max(acc, Math.abs(r[metric])), 0);

  let currentRank = 0;
  let prevValue = null;
  const ranked = valid.map((row, idx) => {
    if (idx === 0 || row[metric] !== prevValue) {
      currentRank = idx + 1;
      prevValue = row[metric];
    }
    return {
      ...row,
      rank: currentRank,
      value: row[metric],
    };
  });

  const q = foldText(query.trim());
  const items = q ? ranked.filter((r) => foldText(`${r.nome} ${r.uf}`).includes(q)) : ranked;

  return {
    items,
    totalRanked: ranked.length,
    missingCount,
    maxValue,
  };
}

/**
 * Deterministic beeswarm layout of municipalities across the 3 socioeconomic bands,
 * positioned horizontally by abstention rate (%) without random jitter.
 */
export function beeswarmBands(
  rows,
  metric = 'populacao',
  { xMin = 5, xMax = 35, binStep = 0.38, maxOffset = 34 } = {},
) {
  const groups = turnoutGroups(rows, metric);
  const span = xMax - xMin;
  const xPct = (val) => Math.max(0, Math.min(100, ((val - xMin) / span) * 100));

  const bands = [0, 1, 2].map((bIdx) => {
    const members = (rows || [])
      .filter(
        (r) => known(r?.[metric]) && known(r?.abstencao) && profileBand(r[metric], metric) === bIdx,
      )
      .sort((a, b) => a.abstencao - b.abstencao || (b.aptos || 0) - (a.aptos || 0));

    const bins = new Map();
    const dots = members.map((city) => {
      const clamped = Math.max(xMin, Math.min(xMax, city.abstencao));
      const binKey = Math.round((clamped - xMin) / binStep);
      const count = bins.get(binKey) || 0;
      bins.set(binKey, count + 1);

      const stepIdx = count === 0 ? 0 : Math.ceil(count / 2) * (count % 2 === 1 ? 1 : -1);
      const rawDy = stepIdx * 3.1;
      const dy = Math.max(-maxOffset, Math.min(maxOffset, rawDy));
      const r = (city.aptos || 0) >= 200000 ? 4.8 : (city.aptos || 0) >= 60000 ? 3.6 : 2.3;

      return {
        id: String(city.id),
        nome: city.nome,
        uf: city.uf,
        populacao: city.populacao,
        abstencao: city.abstencao,
        x: xPct(clamped),
        dy,
        r,
      };
    });

    const summary = groups[bIdx] || { label: '', value: null, n: 0 };
    return {
      band: bIdx,
      label: summary.label,
      n: summary.n,
      abstencao: summary.value,
      meanX: known(summary.value) ? xPct(summary.value) : null,
      dots,
    };
  });

  return { xMin, xMax, ticks: [5, 10, 15, 20, 25, 30, 35], bands };
}

/**
 * SVG path for a clockwise pie sector starting at 12 o'clock (-90deg), representing a 0..100% share.
 */
export function pieSectorPath(cx, cy, r, pctValue) {
  if (!known(pctValue) || pctValue <= 0 || r <= 0) return '';
  if (pctValue >= 99.9) {
    return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`;
  }
  const angle = (pctValue / 100) * Math.PI * 2 - Math.PI / 2;
  const x = cx + r * Math.cos(angle);
  const y = cy + r * Math.sin(angle);
  const largeArc = pctValue > 50 ? 1 : 0;
  return `M ${cx} ${cy} L ${cx} ${cy - r} A ${r} ${r} 0 ${largeArc} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`;
}

/**
 * Computes a stacked Alluvial / Sankey-Bump ribbon layout across the 3 territorial bands
 * so party thicknesses reflect vote shares and labels never overlap.
 */
export function alluvialPartyLayout(
  profiles,
  { topN = 6, width = 560, height = 276, nodeWidth = 18, minNodeH = 13, padGap = 9 } = {},
) {
  const chosen = (profiles || []).slice(0, topN);
  if (!chosen.length) return { nodesByBand: [[], [], []], ribbons: [], width, height };

  const nodeHalfW = nodeWidth / 2;
  const edgePad = Math.max(118, nodeHalfW + 24);
  const xCenters = [edgePad, width / 2, width - edgePad];
  const yTop = 36;
  const availH = height - yTop - 14 - Math.max(0, chosen.length - 1) * padGap;

  const colSums = [0, 1, 2].map((bIdx) =>
    chosen.reduce((acc, p) => acc + Math.max(0, p.groups[bIdx]?.value || 0), 0),
  );
  const maxColSum = Math.max(20, ...colSums);
  const extraMin = chosen.length * minNodeH;
  const scaleH = Math.max(24, availH - extraMin);

  const nodesByBand = [0, 1, 2].map((bIdx) => {
    const ordered = chosen
      .filter((p) => known(p.groups[bIdx]?.value))
      .sort((a, b) => (b.groups[bIdx].value || 0) - (a.groups[bIdx].value || 0));

    let cursorY = yTop;
    return ordered.map((p, rankIdx) => {
      const val = Math.max(0, p.groups[bIdx].value || 0);
      const h = minNodeH + (val / maxColSum) * scaleH;
      const node = {
        party: p.party,
        band: bIdx,
        rank: rankIdx + 1,
        value: val,
        x0: xCenters[bIdx] - nodeHalfW,
        x1: xCenters[bIdx] + nodeHalfW,
        xCenter: xCenters[bIdx],
        y0: cursorY,
        y1: cursorY + h,
        yMid: cursorY + h / 2,
        h,
      };
      cursorY += h + padGap;
      return node;
    });
  });

  const ribbons = [];
  for (const p of chosen) {
    for (const [bFrom, bTo] of [
      [0, 1],
      [1, 2],
    ]) {
      const n0 = nodesByBand[bFrom].find((n) => n.party === p.party);
      const n1 = nodesByBand[bTo].find((n) => n.party === p.party);
      if (!n0 || !n1) continue;
      const xMid = (n0.x1 + n1.x0) / 2;
      const d = [
        `M ${n0.x1} ${n0.y0.toFixed(1)}`,
        `C ${xMid.toFixed(1)} ${n0.y0.toFixed(1)}, ${xMid.toFixed(1)} ${n1.y0.toFixed(1)}, ${n1.x0} ${n1.y0.toFixed(1)}`,
        `L ${n1.x0} ${n1.y1.toFixed(1)}`,
        `C ${xMid.toFixed(1)} ${n1.y1.toFixed(1)}, ${xMid.toFixed(1)} ${n0.y1.toFixed(1)}, ${n0.x1} ${n0.y1.toFixed(1)}`,
        'Z',
      ].join(' ');
      ribbons.push({ party: p.party, from: bFrom, to: bTo, d });
    }
  }

  return { nodesByBand, ribbons, xCenters, width, height };
}

/**
 * Computes a compact distribution histogram across valid municipalities (clamping extreme upper
 * outliers at the 98th percentile for skewed economic metrics) so the active city can be pinpointed.
 */
export function histogramBins(rows, metric = 'abstencao', binCount = 32) {
  const vals = (rows || [])
    .map((r) => r?.[metric])
    .filter(known)
    .sort((a, b) => a - b);
  if (!vals.length) return { bins: [], min: 0, max: 0, posPct: () => null };

  const min = vals[0];
  const p98 = vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.98))];
  const max = metric === 'pib_pc' && p98 > min ? p98 : vals[vals.length - 1];
  const span = max - min || 1;

  const counts = Array.from({ length: binCount }, () => 0);
  for (const v of vals) {
    const clamped = Math.max(min, Math.min(max, v));
    const idx = Math.min(binCount - 1, Math.floor(((clamped - min) / span) * binCount));
    counts[idx] += 1;
  }
  const peak = Math.max(1, ...counts);
  const bins = counts.map((count, idx) => ({
    idx,
    count,
    heightPct: Math.round((count / peak) * 100),
    from: min + (idx / binCount) * span,
    to: min + ((idx + 1) / binCount) * span,
  }));

  const posPct = (v) =>
    known(v)
      ? Math.max(0, Math.min(100, ((Math.min(max, Math.max(min, v)) - min) / span) * 100))
      : null;

  return { bins, min, max, posPct };
}

/**
 * Organizes longitudinal abstention rows (2002–2024) into 3 band series + overall series,
 * optionally filtered by cycle ('municipal' = 2004..2024, 'geral' = 2002..2022, or 'all').
 */
export function buildAbstentionTimeline(abstencaoSerie, abstencaoGeral = [], cycle = 'all') {
  const keepYear = (y) => {
    if (cycle === 'municipal') return y % 4 === 0;
    if (cycle === 'geral') return y % 4 === 2;
    return true;
  };

  const years = [
    ...new Set(
      [...(abstencaoSerie || []), ...(abstencaoGeral || [])]
        .map((r) => r.ano)
        .filter((y) => Number.isInteger(y) && keepYear(y)),
    ),
  ].sort((a, b) => a - b);

  const bands = [0, 1, 2].map((bIdx) => {
    const pts = years.map((y) => {
      const found = (abstencaoSerie || []).find((r) => r.ano === y && r.grupo === bIdx);
      return {
        ano: y,
        value: found && known(found.abstencao) ? found.abstencao : null,
        municipios: found?.municipios ?? 0,
      };
    });
    const validPts = pts.filter((p) => known(p.value));
    const first = validPts[0] || null;
    const last = validPts.at(-1) || null;
    const delta = first && last && first.ano !== last.ano ? last.value - first.value : null;
    return { band: bIdx, points: pts, first, last, delta };
  });

  const overall = years.map((y) => {
    const found = (abstencaoGeral || []).find((r) => r.ano === y);
    return { ano: y, value: found && known(found.abstencao) ? found.abstencao : null };
  });

  return { years, bands, overall };
}

/**
 * Groups elected governors (2002–2022) by UF in chronological order, marking the latest winner.
 */
export function groupGovernorsByState(governadores, ufs = ['CE', 'MA', 'MS', 'RJ', 'RN', 'RS']) {
  return ufs
    .map((uf) => {
      const byYear = new Map();
      for (const g of governadores || []) {
        if (g.uf === uf && !byYear.has(g.ano)) byYear.set(g.ano, g);
      }
      const history = [...byYear.values()].sort((a, b) => a.ano - b.ano);
      return {
        uf,
        atual: history.at(-1) || null,
        historico: history,
      };
    })
    .filter((s) => s.historico.length > 0);
}
