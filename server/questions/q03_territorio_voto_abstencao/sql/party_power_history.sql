WITH census AS (
  SELECT id_municipio,
    MAX(populacao) FILTER (WHERE ano_referencia=2022) populacao,
    MAX(pib) FILTER (WHERE ano_referencia=2022) pib,
    MAX(idhm) FILTER (WHERE ano_referencia=2010) idhm
  FROM __SQL_fragment_0__.main.Censo_Municipio GROUP BY id_municipio
), muni_band AS (
  SELECT m.id_municipio,
    CASE
      WHEN valor IS NULL OR valor < 0 THEN NULL
      WHEN ? = 'idhm' THEN CASE WHEN valor < 0.6 THEN 0 WHEN valor < 0.7 THEN 1 ELSE 2 END
      WHEN ? = 'pib_pc' THEN CASE WHEN valor < 20000 THEN 0 WHEN valor < 50000 THEN 1 ELSE 2 END
      ELSE CASE WHEN valor <= 20000 THEN 0 WHEN valor <= 100000 THEN 1 ELSE 2 END
    END grupo
  FROM (
    SELECT m.id_municipio, c.populacao,
      CASE ? WHEN 'idhm' THEN c.idhm WHEN 'pib_pc' THEN c.pib / NULLIF(c.populacao, 0) ELSE c.populacao END valor
    FROM __SQL_fragment_0__.main.Municipio m
    LEFT JOIN census c USING (id_municipio)
    WHERE m.uf IN ('CE', 'MA', 'MS', 'RJ', 'RN', 'RS')
      AND (? = '' OR CAST(CASE WHEN c.populacao IS NULL THEN NULL WHEN c.populacao <= 20000 THEN 0 WHEN c.populacao <= 100000 THEN 1 ELSE 2 END AS VARCHAR) = ?)
  ) m
), contests AS (
  SELECT c.id_candidatura, c.id_candidato, c.id_municipio, c.id_partido, c.uf,
    e.ano, UPPER(e.cargo) cargo, e.turno eleicao_turno,
    ROW_NUMBER() OVER (
      PARTITION BY COALESCE(c.id_candidato, c.id_candidatura), e.ano, UPPER(e.cargo), c.uf,
      CASE WHEN UPPER(e.cargo) IN ('VEREADOR', 'PREFEITO') THEN COALESCE(c.id_municipio, '') ELSE '' END
      ORDER BY e.turno DESC, c.id_candidatura
    ) contest_rank
  FROM __SQL_fragment_0__.main.Candidatura c
  JOIN __SQL_fragment_0__.main.Eleicao e USING (id_eleicao)
  WHERE e.ano BETWEEN 2002 AND 2024
    AND c.uf IN ('CE', 'MA', 'MS', 'RJ', 'RN', 'RS')
    AND (? = '' OR c.uf = ?)
    AND UPPER(e.cargo) = ?
    AND e.tipo_eleicao NOT ILIKE '%SUPLEMENTAR%'
), last_results AS (
  SELECT * FROM __SQL_fragment_0__.main.Resultado_Candidatura
  QUALIFY DENSE_RANK() OVER (PARTITION BY id_candidatura ORDER BY turno DESC) = 1
), results AS (
  SELECT id_candidatura,
    CASE WHEN COUNT(DISTINCT resultado) = 1 THEN MAX(resultado) END resultado
  FROM last_results GROUP BY 1
)
SELECT c.ano, pt.sigla partido, b.grupo, COUNT(*) eleitos
FROM contests c
JOIN results r USING (id_candidatura)
JOIN __SQL_fragment_0__.main.Partido pt USING (id_partido)
LEFT JOIN muni_band b ON b.id_municipio = c.id_municipio
WHERE c.contest_rank = 1
  AND UPPER(r.resultado) IN ('ELEITO', 'ELEITO POR QP', 'ELEITO POR MÉDIA')
  AND (c.cargo NOT IN ('VEREADOR', 'PREFEITO') OR b.id_municipio IS NOT NULL)
GROUP BY c.ano, pt.sigla, b.grupo
ORDER BY c.ano, eleitos DESC, pt.sigla
