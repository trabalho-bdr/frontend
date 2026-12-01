WITH t AS (
  SELECT gastos, NTILE(10) OVER (ORDER BY gastos DESC) decil
  FROM scoped WHERE gastos>=0 AND isfinite(gastos)
)
SELECT SUM(gastos) FILTER(WHERE decil=1) topo, SUM(gastos) total FROM t
