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
