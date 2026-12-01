, elected AS (
  SELECT id, nome, partido, uf, municipio, cargo, votos,
    CASE WHEN gastos >= 0 AND isfinite(gastos) THEN gastos END gastos,
    COUNT(*) OVER () total_eleitos,
    ROW_NUMBER() OVER (
      ORDER BY CASE WHEN gastos >= 0 AND isfinite(gastos) THEN gastos END ASC NULLS LAST,
        votos DESC NULLS LAST, id
    ) rn_menor,
    ROW_NUMBER() OVER (
      ORDER BY CASE WHEN gastos >= 0 AND isfinite(gastos) THEN gastos END DESC NULLS LAST,
        votos DESC NULLS LAST, id
    ) rn_maior
  FROM scoped WHERE situacao = 'ELEITO'
)
SELECT id, nome, partido, uf, municipio, cargo, votos, gastos
FROM elected
WHERE total_eleitos <= 150 OR rn_menor <= 75 OR rn_maior <= 75
ORDER BY gastos DESC NULLS LAST, votos DESC NULLS LAST, id
LIMIT 150
