SELECT p.id_partido,p.sigla partido,SUM(v.votos_legenda) legenda,SUM(v.votos_nominais) nominais
FROM {db}.main.Votos_Partido_Municipio v
JOIN {db}.main.Eleicao e USING(id_eleicao)
JOIN {db}.main.Municipio m USING(id_municipio)
JOIN {db}.main.Partido p USING(id_partido)
WHERE UPPER(e.cargo)=? AND e.ano BETWEEN 2002 AND 2024
AND m.uf IN ('CE','MA','MS','RJ','RN','RS')
AND e.turno=1 AND v.turno=1 AND e.tipo_eleicao NOT ILIKE '%SUPLEMENTAR%'
AND (?='' OR m.uf=?) AND (?='' OR CAST(m.id_municipio AS VARCHAR)=?)
AND e.ano=? GROUP BY 1,2
