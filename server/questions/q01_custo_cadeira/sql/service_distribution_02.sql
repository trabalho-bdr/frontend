SELECT gastos FROM scoped
WHERE situacao = 'ELEITO' AND gastos >= 0 AND isfinite(gastos)
ORDER BY gastos DESC, id LIMIT 24
