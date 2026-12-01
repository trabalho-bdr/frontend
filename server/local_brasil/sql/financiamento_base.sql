-- Composição do financiamento por candidatura (1º turno de eleições ordinárias).
-- Público/privado segue Receita_Candidatura.tipo_financiamento, sem reclassificar.
-- Eleito considera também o 2º turno da mesma candidatura.
WITH cand AS (
  SELECT c.id_candidatura, c.id_candidato, c.sequencial, c.id_partido, c.nome_urna,
         c.uf, c.id_municipio, c.id_cargo, e.ano, e.cd_eleicao
  FROM Candidatura c
  JOIN Eleicao e USING (id_eleicao)
  WHERE e.turno = 1
    AND e.tipo_eleicao ILIKE '%ordin%'
    AND e.tipo_eleicao NOT ILIKE '%extraordin%'
    AND ($cargo = 0 OR c.id_cargo = $cargo)
    AND ($uf = '' OR c.uf = $uf)
    AND ($ano = 0 OR e.ano = $ano)
    AND ($partido = '' OR c.id_partido = $partido)
    AND ($municipio = '' OR c.id_municipio = $municipio)
),
fin AS (
  SELECT
    id_candidatura,
    SUM(valor) FILTER (WHERE tipo_financiamento = 'PUBLICO') AS pub,
    SUM(valor) FILTER (WHERE tipo_financiamento = 'PRIVADO') AS pri,
    SUM(valor) FILTER (WHERE tipo_financiamento = 'NAO_INFORMADO') AS ni
  FROM Receita_Candidatura
  SEMI JOIN cand USING (id_candidatura)
  GROUP BY id_candidatura
),
eleito AS (
  -- O 2º turno é outra eleição (outro cd_eleicao): liga pela candidatura (sequencial) e ano.
  SELECT c.id_candidato, c.sequencial, e.ano, BOOL_OR(r.eleito) AS eleito
  FROM Candidatura c
  JOIN Eleicao e USING (id_eleicao)
  JOIN Resultado_Candidatura r USING (id_candidatura)
  WHERE ($cargo = 0 OR c.id_cargo = $cargo)
    AND e.tipo_eleicao ILIKE '%ordin%'
    AND e.tipo_eleicao NOT ILIKE '%extraordin%'
    AND ($uf = '' OR c.uf = $uf)
    AND ($ano = 0 OR e.ano = $ano)
  GROUP BY ALL
),
base AS (
  SELECT
    cand.ano,
    cand.id_candidatura,
    cand.id_partido,
    cand.nome_urna,
    cand.uf,
    cand.id_municipio,
    cand.id_cargo,
    COALESCE(el.eleito, FALSE) AS eleito,
    r.votos,
    COALESCE(fin.pub, 0) AS pub,
    COALESCE(fin.pri, 0) AS pri,
    COALESCE(fin.ni, 0) AS ni
  FROM cand
  JOIN Resultado_Candidatura r USING (id_candidatura)
  LEFT JOIN eleito el USING (id_candidato, sequencial, ano)
  LEFT JOIN fin USING (id_candidatura)
)
__SQL_consulta__
