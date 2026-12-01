, known AS (
  SELECT *, CASE WHEN gastos >= 0 AND isfinite(gastos) THEN gastos END despesa FROM scoped
)
SELECT ano, COUNT(*) candidaturas, COUNT(despesa) com_valor,
  COUNT(*) FILTER (WHERE situacao = 'ELEITO') eleitos,
  COUNT(despesa) FILTER (WHERE situacao = 'ELEITO') eleitos_com_valor,
  COUNT(*) FILTER (WHERE situacao = 'INDEFINIDO') indefinidos,
  HISTOGRAM(COALESCE(NULLIF(TRIM(situacao_registro), ''), 'Sem informação de registro'))
    FILTER (WHERE situacao = 'INDEFINIDO') registros_indefinidos,
  SUM(despesa) total,
  SUM(despesa) FILTER (WHERE situacao = 'ELEITO') gasto_eleitos,
  SUM(despesa) FILTER (WHERE situacao = 'NAO_ELEITO') gasto_nao_eleitos,
  SUM(despesa) FILTER (WHERE situacao = 'SUPLENTE') gasto_suplentes,
  SUM(despesa) FILTER (WHERE situacao = 'INDEFINIDO') gasto_indefinidos,
  MEDIAN(despesa) FILTER (WHERE situacao = 'ELEITO') mediana
FROM known GROUP BY ano ORDER BY ano
