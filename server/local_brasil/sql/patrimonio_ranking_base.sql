-- Base do ranking de candidatos por patrimônio (1º turno de eleição ordinária).
-- Reúne os turnos de cada pessoa (id_candidato + sequencial): o patrimônio e a
-- identificação vêm do 1º turno; "eleito" vale se ganhou em qualquer turno.
-- Só entram candidaturas com resultado definido. A posição (1 = mais rico) é
-- calculada só entre quem declarou patrimônio; quem não declarou aparece à parte,
-- sem virar zero.
WITH scoped AS (
  SELECT c.id_candidato, c.sequencial, c.id_municipio, c.uf, c.nome_urna, c.id_partido,
         e.turno, CAST(c.patrimonio AS DOUBLE) AS pat, r.eleito, r.situacao, r.votos
  FROM Candidatura c
  JOIN Eleicao e USING (id_eleicao)
  LEFT JOIN Resultado_Candidatura r USING (id_candidatura)
  WHERE c.id_cargo = $cargo
    AND e.ano = $ano
    AND e.tipo_eleicao ILIKE '%ordin%'
    AND e.tipo_eleicao NOT ILIKE '%extraordin%'
    AND ($uf = '' OR c.uf = $uf)
    AND ($municipio = '' OR c.id_municipio = $municipio)
),
people AS (
  SELECT id_candidato, sequencial,
         MAX(nome_urna) FILTER (WHERE turno = 1) AS nome_urna,
         MAX(uf) FILTER (WHERE turno = 1) AS uf,
         MAX(id_municipio) FILTER (WHERE turno = 1) AS id_municipio,
         MAX(id_partido) FILTER (WHERE turno = 1) AS id_partido,
         MAX(pat) FILTER (WHERE turno = 1) AS patrimonio,
         MAX(votos) FILTER (WHERE turno = 1) AS votos,
         BOOL_OR(COALESCE(eleito, FALSE)) AS eleito,
         CASE WHEN BOOL_OR(COALESCE(eleito, FALSE))
              THEN ARG_MAX(situacao, turno) FILTER (WHERE COALESCE(eleito, FALSE))
              ELSE ARG_MAX(situacao, turno) END AS situacao,
         MAX(turno) AS ultimo_turno,
         BOOL_OR(turno = 1 AND (situacao ILIKE '%ELEITO%' OR situacao ILIKE 'SUPLENTE'
                                OR situacao ILIKE 'M%DIA' OR situacao ILIKE '2%TURNO')) AS definido,
         BOOL_OR(turno = 1) AS no_turno1
  FROM scoped
  GROUP BY id_candidato, sequencial
),
valid AS (
  SELECT *,
         (patrimonio IS NOT NULL AND isfinite(patrimonio) AND patrimonio >= 0) AS conhecido
  FROM people
  WHERE no_turno1 AND definido
),
ranked AS (
  SELECT *,
         CASE WHEN conhecido THEN ROW_NUMBER() OVER (
                PARTITION BY conhecido
                ORDER BY patrimonio DESC NULLS LAST, votos DESC NULLS LAST, id_candidato)
         END AS posicao,
         COUNT(*) FILTER (WHERE conhecido) OVER () AS total_conhecidos
  FROM valid
)
