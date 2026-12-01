, bands AS (
  SELECT gastos, situacao, NTILE(4) OVER (ORDER BY gastos, id) faixa
  FROM scoped WHERE gastos >= 0 AND isfinite(gastos) AND situacao <> 'INDEFINIDO'
)
SELECT faixa, COUNT(*) candidaturas, COUNT(*) FILTER (WHERE situacao = 'ELEITO') eleitos,
  MIN(gastos) minimo, MAX(gastos) maximo
FROM bands GROUP BY faixa ORDER BY faixa
