WITH contests AS (
  SELECT c.id_candidatura id, c.id_candidato, c.nome_urna nome, c.id_partido, c.uf,
    e.ano, e.turno eleicao_turno,
    ROW_NUMBER() OVER (
      PARTITION BY COALESCE(c.id_candidato, c.id_candidatura), e.ano, c.uf
      ORDER BY e.turno DESC, c.id_candidatura
    ) contest_rank
  FROM __SQL_fragment_0__.main.Candidatura c
  JOIN __SQL_fragment_0__.main.Eleicao e USING (id_eleicao)
  WHERE e.ano BETWEEN 2002 AND 2024
    AND UPPER(e.cargo) = 'GOVERNADOR'
    AND c.uf IN ('CE', 'MA', 'MS', 'RJ', 'RN', 'RS')
    AND (? = '' OR c.uf = ?)
    AND e.tipo_eleicao NOT ILIKE '%SUPLEMENTAR%'
), last_results AS (
  SELECT * FROM __SQL_fragment_0__.main.Resultado_Candidatura
  QUALIFY DENSE_RANK() OVER (PARTITION BY id_candidatura ORDER BY turno DESC) = 1
), results AS (
  SELECT id_candidatura id,
    CASE WHEN COUNT(DISTINCT resultado) = 1 THEN MAX(resultado) END resultado,
    CASE WHEN COUNT(DISTINCT votos) = 1 THEN MAX(votos) END votos,
    MAX(turno) turno_resultado
  FROM last_results GROUP BY 1
)
SELECT c.id, c.id_candidato, c.nome, c.uf, c.ano, 'GOVERNADOR' cargo,
  pt.sigla partido, r.votos, COALESCE(c.eleicao_turno, r.turno_resultado, 1) turno
FROM contests c
JOIN results r USING (id)
LEFT JOIN __SQL_fragment_0__.main.Partido pt USING (id_partido)
WHERE c.contest_rank = 1
  AND UPPER(r.resultado) IN ('ELEITO', 'ELEITO POR QP', 'ELEITO POR MÉDIA')
ORDER BY c.uf, c.ano, r.votos DESC NULLS LAST
