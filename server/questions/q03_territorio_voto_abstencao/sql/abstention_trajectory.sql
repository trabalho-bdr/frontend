WITH census AS (
  SELECT id_municipio,
    MAX(populacao) FILTER (WHERE ano_referencia=2022) populacao,
    MAX(pib) FILTER (WHERE ano_referencia=2022) pib,
    MAX(idhm) FILTER (WHERE ano_referencia=2010) idhm
  FROM __SQL_fragment_0__.main.Censo_Municipio GROUP BY id_municipio
), muni_band AS (
  SELECT m.id_municipio, m.uf,
    CASE
      WHEN valor IS NULL OR valor < 0 THEN NULL
      WHEN ? = 'idhm' THEN CASE WHEN valor < 0.6 THEN 0 WHEN valor < 0.7 THEN 1 ELSE 2 END
      WHEN ? = 'pib_pc' THEN CASE WHEN valor < 20000 THEN 0 WHEN valor < 50000 THEN 1 ELSE 2 END
      ELSE CASE WHEN valor <= 20000 THEN 0 WHEN valor <= 100000 THEN 1 ELSE 2 END
    END grupo
  FROM (
    SELECT m.id_municipio, m.uf, c.populacao,
      CASE ? WHEN 'idhm' THEN c.idhm WHEN 'pib_pc' THEN c.pib / NULLIF(c.populacao, 0) ELSE c.populacao END valor
    FROM __SQL_fragment_0__.main.Municipio m
    LEFT JOIN census c USING (id_municipio)
    WHERE m.uf IN ('CE', 'MA', 'MS', 'RJ', 'RN', 'RS')
      AND (? = '' OR m.uf = ?)
      AND (? = '' OR CAST(CASE WHEN c.populacao IS NULL THEN NULL WHEN c.populacao <= 20000 THEN 0 WHEN c.populacao <= 100000 THEN 1 ELSE 2 END AS VARCHAR) = ?)
  ) m
), turnout AS (
  SELECT id_municipio, ano_participacao ano,
    CASE WHEN COUNT(DISTINCT eleitorado_apto) = 1 THEN MAX(eleitorado_apto) END aptos,
    CASE WHEN COUNT(DISTINCT abstencoes) = 1 THEN MAX(abstencoes) END abstencoes
  FROM __SQL_fragment_0__.main.Participacao_Eleitoral
  WHERE ano_participacao BETWEEN 2002 AND 2024 AND ano_participacao % 2 = 0
  GROUP BY id_municipio, ano_participacao
)
SELECT t.ano, b.grupo,
  COUNT(*) municipios,
  SUM(t.aptos) aptos,
  SUM(t.abstencoes) abstencoes,
  100.0 * SUM(t.abstencoes) / NULLIF(SUM(t.aptos), 0) abstencao
FROM turnout t
JOIN muni_band b USING (id_municipio)
WHERE b.grupo IS NOT NULL AND t.aptos > 0 AND t.abstencoes IS NOT NULL
GROUP BY t.ano, b.grupo
ORDER BY t.ano, b.grupo
