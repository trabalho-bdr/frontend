SELECT id, nome, partido, uf, municipio, cargo, votos,
  CASE WHEN gastos >= 0 AND isfinite(gastos) THEN gastos END gastos
FROM scoped WHERE situacao = 'ELEITO'
ORDER BY votos DESC NULLS LAST, id LIMIT 72
