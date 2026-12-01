SELECT COUNT(*) FILTER(WHERE situacao='ELEITO') eleitos,
       COUNT(*) FILTER(WHERE situacao='ELEITO' AND gastos>=0 AND isfinite(gastos)) com_valor,
       SUM(gastos) FILTER(WHERE situacao='ELEITO' AND gastos>=0 AND isfinite(gastos)) soma,
       MEDIAN(gastos) FILTER(WHERE situacao='ELEITO' AND gastos>=0 AND isfinite(gastos)) mediana,
       COUNT(*) FILTER(WHERE gastos>=0 AND isfinite(gastos)) candidaturas_com_valor,
       SUM(gastos) FILTER(WHERE gastos>=0 AND isfinite(gastos)) total
FROM scoped
