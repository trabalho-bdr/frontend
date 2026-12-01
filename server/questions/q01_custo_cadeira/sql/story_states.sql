SELECT uf id, uf nome, uf, COUNT(*) candidaturas,
  COUNT(*) FILTER (WHERE situacao = 'ELEITO') eleitos,
  COUNT(*) FILTER (WHERE gastos >= 0 AND isfinite(gastos)) com_valor,
  SUM(gastos) FILTER (WHERE gastos >= 0 AND isfinite(gastos)) total
FROM scoped GROUP BY uf ORDER BY uf
