SELECT ano_participacao ano,
  CASE WHEN COUNT(DISTINCT eleitorado_apto) = 1 THEN MAX(eleitorado_apto) END aptos,
  CASE WHEN COUNT(DISTINCT abstencoes) = 1 THEN MAX(abstencoes) END abstencoes,
  CASE
    WHEN COUNT(DISTINCT eleitorado_apto) = 1 AND COUNT(DISTINCT abstencoes) = 1 AND MAX(eleitorado_apto) > 0
    THEN 100.0 * MAX(abstencoes) / MAX(eleitorado_apto)
  END abstencao
FROM __SQL_fragment_0__.main.Participacao_Eleitoral
WHERE id_municipio = ? AND ano_participacao BETWEEN 2002 AND 2024 AND ano_participacao % 2 = 0
GROUP BY ano_participacao
ORDER BY ano_participacao
