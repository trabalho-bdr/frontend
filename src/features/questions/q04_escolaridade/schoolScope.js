// Escopo da Q4: ano × cargo municipal (prefeito ou vereador) × UF, mais o universo do
// eleitorado. As opções vêm de uma única leitura de /brasil/escolaridade/opcoes.
export { buildOptions } from './sharedScope.js';

export const CARGOS = { 13: 'Vereador', 11: 'Prefeito' };

export function normalizeSchoolScope(input = {}, options) {
  const rows = options?.rows || [];
  const universo = input.universo === 'todos' ? 'todos' : '18mais';
  if (!rows.length) {
    return {
      ano: Number(input.ano) || 2024,
      cargo: Number(input.cargo) || 13,
      uf: input.uf || '',
      universo,
    };
  }
  const years = options.years(null);
  const ano = years.includes(Number(input.ano)) ? Number(input.ano) : years[0];
  const cargos = options.cargos(ano);
  const cargo = cargos.includes(Number(input.cargo)) ? Number(input.cargo) : cargos[0];
  const ufs = options.ufs(ano, cargo);
  return { ano, cargo, uf: ufs.includes(input.uf) ? input.uf : '', universo };
}

export function schoolQuery(scope) {
  return new URLSearchParams({
    ano: String(scope.ano),
    cargo: String(scope.cargo),
    uf: scope.uf || '',
    universo: scope.universo || '18mais',
  }).toString();
}

// Valores que cada eixo de comparação aceita, mantendo os demais filtros.
export function schoolAxisChoices(axis, scope, options) {
  if (axis === 'ano') return options.years(scope.cargo, scope.uf).map(String);
  if (axis === 'cargo') return options.cargos(scope.ano, scope.uf).map(String);
  return ['', ...options.ufs(scope.ano, scope.cargo)];
}
