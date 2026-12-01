SELECT e.ano, UPPER(e.cargo) cargo, m.uf, p.id_partido, p.sigla partido,
CASE WHEN COUNT(*) FILTER(WHERE v.votos_legenda IS NULL OR v.votos_nominais IS NULL)>0
  THEN NULL ELSE SUM(v.votos_legenda) END legenda,
CASE WHEN COUNT(*) FILTER(WHERE v.votos_legenda IS NULL OR v.votos_nominais IS NULL)>0
  THEN NULL ELSE SUM(v.votos_nominais) END nominais
FROM {db}.main.Votos_Partido_Municipio v
JOIN {db}.main.Eleicao e USING(id_eleicao)
JOIN {db}.main.Municipio m USING(id_municipio)
JOIN {db}.main.Partido p USING(id_partido)
WHERE UPPER(e.cargo)=? AND e.ano BETWEEN 2002 AND 2024
AND m.uf IN ('CE','MA','MS','RJ','RN','RS')
AND e.turno=1 AND v.turno=1 AND e.tipo_eleicao NOT ILIKE '%SUPLEMENTAR%'
GROUP BY 1,2,3,4,5 ORDER BY 1,3,5
