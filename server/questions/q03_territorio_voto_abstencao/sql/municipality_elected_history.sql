WITH contests AS (
  SELECT c.id_candidatura id, c.id_candidato, c.nome_urna nome, c.id_municipio municipio_id,
    c.id_partido, c.uf, e.ano, UPPER(e.cargo) cargo, e.turno eleicao_turno,
    ROW_NUMBER() OVER (
      PARTITION BY COALESCE(c.id_candidato, c.id_candidatura), e.ano, UPPER(e.cargo), c.uf, c.id_municipio
      ORDER BY e.turno DESC, c.id_candidatura
    ) contest_rank
  FROM __SQL_fragment_0__.main.Candidatura c
  JOIN __SQL_fragment_0__.main.Eleicao e USING (id_eleicao)
  WHERE e.ano BETWEEN 2002 AND 2024
    AND c.id_municipio = ?
    AND UPPER(e.cargo) IN ('PREFEITO', 'VEREADOR')
    AND c.uf IN ('CE', 'MA', 'MS', 'RJ', 'RN', 'RS')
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
SELECT c.id, c.id_candidato, c.nome, c.municipio_id, m.nome municipio, c.uf, c.ano, c.cargo,
  pt.sigla partido, r.votos, COALESCE(c.eleicao_turno, r.turno_resultado, 1) turno
FROM contests c
JOIN results r USING (id)
LEFT JOIN __SQL_fragment_0__.main.Partido pt USING (id_partido)
LEFT JOIN __SQL_fragment_0__.main.Municipio m ON m.id_municipio = c.municipio_id
WHERE c.contest_rank = 1
  AND UPPER(r.resultado) IN ('ELEITO', 'ELEITO POR QP', 'ELEITO POR MÉDIA')
ORDER BY c.ano, c.cargo, r.votos DESC NULLS LAST, c.nome
