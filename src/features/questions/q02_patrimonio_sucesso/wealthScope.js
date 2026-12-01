// Escopo e opções de filtro da Q2, derivados de uma única leitura de
// /brasil/patrimonio/opcoes (linhas ano × cargo × UF com patrimônio conhecido).
export const CARGO_LABEL = {
  1: 'Presidente',
  3: 'Governador',
  5: 'Senador',
  6: 'Deputado federal',
  7: 'Deputado estadual',
  11: 'Prefeito',
  13: 'Vereador',
};
export const CARGO_ID = {
  PRESIDENTE: 1,
  GOVERNADOR: 3,
  SENADOR: 5,
  'DEPUTADO FEDERAL': 6,
  'DEPUTADO ESTADUAL': 7,
  PREFEITO: 11,
  VEREADOR: 13,
};
const CARGO_NAME = Object.fromEntries(Object.entries(CARGO_ID).map(([name, id]) => [id, name]));
export const cargoName = (id) => CARGO_NAME[Number(id)] || '';
// Só prefeito e vereador têm município na base; para os demais cargos o local é a UF.
export const MUNICIPAL_CARGOS = [11, 13];
export const isMunicipal = (cargo) => MUNICIPAL_CARGOS.includes(Number(cargo));

// A UF "BR" guarda o presidente; ela não é uma opção de filtro.
const isState = (uf) => uf && uf !== 'BR';
const uniq = (list) => [...new Set(list)];
const sameUf = (row, uf) => !uf || row.uf === uf;

export function buildOptions(recortes = []) {
  const rows = recortes.map((r) => ({ ...r, ano: Number(r.ano), cargo: Number(r.cargo) }));
  return {
    rows,
    years: (cargo, uf = '') =>
      uniq(rows.filter((r) => (!cargo || r.cargo === cargo) && sameUf(r, uf)).map((r) => r.ano)).sort(
        (a, b) => b - a,
      ),
    cargos: (ano, uf = '') =>
      uniq(rows.filter((r) => r.ano === ano && sameUf(r, uf)).map((r) => r.cargo)).sort(
        (a, b) => a - b,
      ),
    ufs: (ano, cargo) =>
      uniq(rows.filter((r) => r.ano === ano && r.cargo === cargo && isState(r.uf)).map((r) => r.uf)).sort(),
  };
}

// Mantém o escopo dentro do que existe: ano → cargo → UF.
export function normalizeScope(input = {}, options) {
  const rows = options?.rows || [];
  const fallback = { ano: 2024, cargo: 13, uf: '', excluirZero: Boolean(input.excluirZero) };
  if (!rows.length) {
    return {
      ...fallback,
      ano: Number(input.ano) || fallback.ano,
      cargo: Number(input.cargo) || fallback.cargo,
      uf: input.uf || '',
      municipio: '',
    };
  }
  const wantedCargo = Number(input.cargo) || fallback.cargo;
  const years = options.years(null);
  const ano = years.includes(Number(input.ano)) ? Number(input.ano) : years[0];
  const cargos = options.cargos(ano);
  const cargo = cargos.includes(wantedCargo) ? wantedCargo : cargos[0];
  const ufs = options.ufs(ano, cargo);
  const uf = ufs.includes(input.uf) ? input.uf : '';
  return {
    ano,
    cargo,
    uf,
    // O município só vale para cargo municipal e com a UF escolhida.
    municipio: uf && isMunicipal(cargo) && input.municipio ? String(input.municipio) : '',
    excluirZero: Boolean(input.excluirZero),
  };
}

// Consulta ao backend; UF vazia = todas as UFs (presidente fica em "BR").
export function wealthQuery(scope) {
  return new URLSearchParams({
    ano: String(scope.ano),
    cargo: String(scope.cargo),
    uf: scope.uf || '',
    municipio: scope.municipio || '',
    excluir_zero: scope.excluirZero ? '1' : '0',
  }).toString();
}

// Consulta do ranking: o mesmo recorte, mais busca, ordem e paginação.
export function rankingQuery(scope, { busca = '', soEleitos = false, ordem = 'patrimonio_desc' } = {}, offset = 0, limit = 30) {
  return new URLSearchParams({
    ano: String(scope.ano),
    cargo: String(scope.cargo),
    uf: scope.uf || '',
    municipio: scope.municipio || '',
    busca,
    so_eleitos: soEleitos ? '1' : '0',
    ordem,
    limite: String(limit),
    deslocamento: String(offset),
  }).toString();
}

// Valores que cada eixo de comparação aceita, mantendo os demais filtros.
export function axisChoices(axis, scope, options) {
  if (axis === 'ano') return options.years(scope.cargo, scope.uf).map(String);
  if (axis === 'cargo') return options.cargos(scope.ano, scope.uf).map(String);
  return ['', ...options.ufs(scope.ano, scope.cargo)];
}
