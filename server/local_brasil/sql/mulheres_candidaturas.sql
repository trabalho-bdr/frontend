-- Candidaturas com resultado por gênero (1º turno de eleições ordinárias).
-- Eleito considera também o 2º turno. $ano = 0 traz todas as eleições do cargo.
WITH cand AS (
  SELECT ca.id_candidatura, ca.id_candidato, ca.sequencial, ca.id_municipio,
         ca.uf, ca.nome_urna, ca.id_partido, e.ano, e.cd_eleicao, p.genero
  FROM Candidatura ca
  JOIN Candidato p USING (id_candidato)
  JOIN Eleicao e USING (id_eleicao)
  WHERE e.turno = 1
    AND e.tipo_eleicao ILIKE '%ordin%'
    AND e.tipo_eleicao NOT ILIKE '%extraordin%'
    AND ca.id_cargo = $cargo
    AND ($ano = 0 OR e.ano = $ano)
    AND p.genero IN ('FEMININO', 'MASCULINO')
),
eleito AS (
  -- O 2º turno é outra eleição (outro cd_eleicao): liga pela candidatura (sequencial) e ano.
  SELECT c.id_candidato, c.sequencial, e.ano, BOOL_OR(r.eleito) AS eleito
  FROM Candidatura c
  JOIN Eleicao e USING (id_eleicao)
  JOIN Resultado_Candidatura r USING (id_candidatura)
  WHERE c.id_cargo = $cargo AND ($ano = 0 OR e.ano = $ano)
    AND e.tipo_eleicao ILIKE '%ordin%' AND e.tipo_eleicao NOT ILIKE '%extraordin%'
  GROUP BY ALL
),
base AS (
  SELECT cand.ano, cand.id_municipio, cand.uf, cand.nome_urna, pa.sigla AS partido,
         cand.genero = 'FEMININO' AS mulher,
         COALESCE(el.eleito, FALSE) AS eleito, r.votos, cand.id_candidatura
  FROM cand
  JOIN Resultado_Candidatura r USING (id_candidatura)
  LEFT JOIN eleito el USING (id_candidato, sequencial, ano)
  LEFT JOIN Partido pa ON pa.id_partido = cand.id_partido
)
__SQL_consulta__
