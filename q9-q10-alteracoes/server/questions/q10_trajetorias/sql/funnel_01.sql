WITH safe AS (
  SELECT id_candidato FROM __SQL_fragment_0__.main.Candidato
  GROUP BY id_candidato
  HAVING COUNT(DISTINCT dt_nascimento) <= 1
     AND COUNT(DISTINCT NULLIF(TRIM(titulo_eleitoral), '')) <= 1
),
pessoa_ano AS (
  SELECT c.id_candidato, e.ano, bool_or(r.situacao = 'ELEITO') AS venceu
  FROM __SQL_fragment_0__.main.Candidatura c
  JOIN __SQL_fragment_0__.main.Eleicao e USING (id_eleicao)
  JOIN __SQL_fragment_0__.main.Resultado_Candidatura r USING (id_candidatura)
  JOIN safe USING (id_candidato)
  WHERE e.ano BETWEEN 2002 AND 2026
    AND e.tipo_eleicao NOT ILIKE '%SUPLEMENTAR%'
    AND c.uf IN ('CE','MA','MS','RJ','RN','RS')
  GROUP BY c.id_candidato, e.ano
),
ordenado AS (
  SELECT id_candidato, ano, venceu,
         ROW_NUMBER() OVER (PARTITION BY id_candidato ORDER BY ano) AS n
  FROM pessoa_ano
),
pessoas AS (
  SELECT id_candidato, MIN(ano) AS estreia, COUNT(*) AS disputas,
         MAX(CASE WHEN n = 1 THEN CAST(venceu AS INTEGER) END) AS venceu_estreia
  FROM ordenado GROUP BY id_candidato
)
SELECT venceu_estreia = 1 AS venceu_na_estreia,
       COUNT(*) AS pessoas,
       COUNT(*) FILTER (WHERE disputas >= 2) AS disputaram_2,
       COUNT(*) FILTER (WHERE disputas >= 3) AS disputaram_3,
       COUNT(*) FILTER (WHERE disputas >= 4) AS disputaram_4,
       COUNT(*) FILTER (WHERE disputas >= 5) AS disputaram_5
FROM pessoas
WHERE estreia BETWEEN 2004 AND ?
GROUP BY 1
ORDER BY 1
