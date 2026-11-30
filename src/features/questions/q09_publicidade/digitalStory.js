export function digitalQuery(scope, calendar = false) {
  const params = new URLSearchParams({ criterio: scope.criterio || 'sugeridas' });
  if (!calendar) {
    params.set('ano', scope.ano);
    params.set('cargo', scope.cargo);
  }
  if (scope.uf) params.set('uf', scope.uf);
  if (scope.municipioId) params.set('id_municipio', scope.municipioId);
  if (scope.partido) params.set('partido', scope.partido);
  return params.toString();
}

export function matrixUnits(share, population = 100) {
  if (
    !Number.isFinite(share) ||
    share < 0 ||
    share > 1 ||
    !Number.isSafeInteger(population) ||
    population < 1
  )
    return null;
  const units = Math.min(100, population);
  return { units, filled: Math.round(share * units) };
}
