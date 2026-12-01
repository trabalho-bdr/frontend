// Leituras derivadas da resposta de /brasil/escolaridade; nada aqui acessa a rede.
export const fmt = (value, digits = 1) =>
  value == null || !Number.isFinite(value)
    ? 'Não informado'
    : value.toLocaleString('pt-BR', { maximumFractionDigits: digits });

// "1 em cada N" a partir de uma parcela em %.
export const oneIn = (percent) => (percent > 0 ? Math.round(100 / percent) : null);

const byGrau = (data, grau) => data.categorias.find((c) => c.grau === grau);

// Soma de vários graus como se fossem um só grupo.
export function group(data, graus) {
  const rows = graus.map((g) => byGrau(data, g)).filter(Boolean);
  const sum = (key) => rows.reduce((total, r) => total + (r[key] || 0), 0);
  const eleitores = sum('pct_eleitores');
  const candidatos = sum('pct_candidatos');
  return {
    pct_eleitores: eleitores,
    pct_candidatos: candidatos,
    pct_eleitores_ajustado: sum('pct_eleitores_ajustado'),
    pct_eleitos: sum('pct_eleitos'),
    candidatos: sum('candidatos'),
    esperados: sum('esperados'),
    razao: eleitores ? candidatos / eleitores : null,
  };
}

export const SUPERIOR = [8];
export const MEDIO_COMPLETO = [6];
export const ATE_FUNDAMENTAL_INCOMPLETO = [1, 2, 3];
export const MEDIO_OU_SUPERIOR = [6, 8];

export function schoolInsights(data) {
  if (!data?.categorias || !data.resumo?.candidatos_conhecidos || !data.resumo?.eleitores_conhecidos)
    return null;
  const superior = group(data, SUPERIOR);
  const medio = group(data, MEDIO_COMPLETO);
  const baixa = group(data, ATE_FUNDAMENTAL_INCOMPLETO);
  const dois_tercos = group(data, MEDIO_OU_SUPERIOR);
  const ajuste = data.ajuste_idade || {};
  const bruto = ajuste.superior_eleitores;
  const ajustado = ajuste.superior_eleitores_ajustado;
  const candidatos = ajuste.superior_candidatos;
  const fosso = candidatos != null && bruto != null ? candidatos - bruto : null;
  const geracional = ajustado != null && bruto != null ? ajustado - bruto : null;
  const lugares = data.lugares || {};
  return {
    total: data.resumo.candidatos_conhecidos,
    superior,
    medio,
    baixa,
    dois_tercos,
    // Se a lista de candidatos fosse um retrato do eleitorado.
    retrato: {
      superior_a_mais: superior.candidatos - superior.esperados,
      baixa_a_menos: baixa.esperados - baixa.candidatos,
    },
    idade: {
      bruto,
      ajustado,
      candidatos,
      fosso,
      geracional,
      persiste: candidatos != null && ajustado != null ? candidatos - ajustado : null,
      parte_geracional: fosso > 0 && geracional != null ? (100 * geracional) / fosso : null,
    },
    lugares: {
      analisados: lugares.analisados || 0,
      acima: lugares.com_candidatos_acima || 0,
      todos_acima: lugares.analisados > 0 && lugares.com_candidatos_acima === lugares.analisados,
      correlacao: lugares.correlacao || null,
      minimo: lugares.minimo_candidatos,
    },
    // O fosso se forma antes das urnas ou elas o ampliam?
    urnas: {
      candidatos: superior.pct_candidatos,
      eleitos: superior.pct_eleitos,
      diferenca: superior.pct_eleitos - superior.pct_candidatos,
      eleitos_total: data.resumo.eleitos_conhecidos,
    },
    analfabetos: {
      eleitores: byGrau(data, 1)?.eleitores || 0,
      candidatos: byGrau(data, 1)?.candidatos || 0,
    },
  };
}

// Frase curta sobre o que as urnas fazem com o fosso (limite de 2 pontos para "parecido").
export function urnasText(urnas) {
  if (urnas.eleitos_total < 30) return null;
  if (Math.abs(urnas.diferenca) <= 2)
    return 'A parcela de diplomados entre os eleitos é parecida com a dos candidatos: o fosso se forma antes das urnas.';
  return urnas.diferenca > 0
    ? 'Entre os eleitos há ainda mais diplomados do que entre os candidatos: as urnas ampliam o fosso.'
    : 'Entre os eleitos há menos diplomados do que entre os candidatos: as urnas reduzem o fosso.';
}

// Município → lista ordenada pela diferença (candidatos − eleitores com diploma, em pontos).
export function rankMunicipalities(list = [], order = 'menor') {
  const sorted = [...list].sort((a, b) => a.diferenca - b.diferenca || a.nome.localeCompare(b.nome));
  return order === 'maior' ? sorted.reverse() : sorted;
}

export function pageOf(list, page, size = 10) {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(Math.max(page, 1), pages);
  return { page: current, pages, items: list.slice((current - 1) * size, current * size) };
}

// Intensidade de 0 a 1 para colorir pela diferença; sem dado ou sem escala devolve null.
export function intensity(value, max) {
  if (value == null || !Number.isFinite(value) || !max || max <= 0) return null;
  return Math.min(1, Math.max(0, value / max));
}

export const UF_CODE = {
  RO: '11', AC: '12', AM: '13', RR: '14', PA: '15', AP: '16', TO: '17',
  MA: '21', PI: '22', CE: '23', RN: '24', PB: '25', PE: '26', AL: '27', SE: '28', BA: '29',
  MG: '31', ES: '32', RJ: '33', SP: '35', PR: '41', SC: '42', RS: '43',
  MS: '50', MT: '51', GO: '52', DF: '53',
};
