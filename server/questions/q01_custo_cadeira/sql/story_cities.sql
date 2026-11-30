SELECT municipio_id id, MIN(municipio) nome, uf, COUNT(*) candidaturas,
  COUNT(*) FILTER (WHERE situacao = 'ELEITO') eleitos,
  COUNT(*) FILTER (WHERE gastos >= 0 AND isfinite(gastos)) com_valor,
  SUM(gastos) FILTER (WHERE gastos >= 0 AND isfinite(gastos)) total
FROM scoped WHERE municipio_id IS NOT NULL AND municipio IS NOT NULL
GROUP BY municipio_id, uf ORDER BY nome, uf, id
