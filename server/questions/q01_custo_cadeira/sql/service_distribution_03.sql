, ranked AS (
  SELECT gastos, ROW_NUMBER() OVER (ORDER BY gastos DESC, id) pos, COUNT(*) OVER () n
  FROM scoped WHERE gastos >= 0 AND isfinite(gastos)
)
SELECT COUNT(*) candidaturas, SUM(gastos) total,
  COUNT(*) FILTER (WHERE pos <= CEIL(n / 10.0)) selecionadas,
  SUM(gastos) FILTER (WHERE pos <= CEIL(n / 10.0)) topo
FROM ranked
