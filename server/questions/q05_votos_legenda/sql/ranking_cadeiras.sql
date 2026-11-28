WITH resultados AS (
SELECT id_candidatura,
CASE WHEN COUNT(DISTINCT UPPER(TRIM(resultado)))=1 THEN MAX(UPPER(TRIM(resultado))) ELSE NULL END resultado
FROM {db}.main.Resultado_Candidatura GROUP BY 1
)
SELECT CASE WHEN ?='municipios' THEN CAST(c.id_municipio AS VARCHAR) ELSE c.uf END id,COUNT(DISTINCT c.id_candidatura) FILTER(WHERE r.resultado LIKE 'ELEITO%') cadeiras
FROM {db}.main.Candidatura c
JOIN {db}.main.Eleicao e USING(id_eleicao)
LEFT JOIN resultados r USING(id_candidatura)
WHERE e.ano=? AND UPPER(e.cargo)=? AND e.turno=1
AND e.tipo_eleicao NOT ILIKE '%SUPLEMENTAR%'
AND c.uf IN ('CE','MA','MS','RJ','RN','RS')
AND (?='' OR c.uf=?) AND (?='' OR CAST(c.id_municipio AS VARCHAR)=?)
AND (?='' OR CAST(c.id_partido AS VARCHAR)=?) GROUP BY 1
