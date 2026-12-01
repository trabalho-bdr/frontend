-- Composição do financiamento por candidatura (1º turno de eleições ordinárias).
-- Público/privado segue Receita_Candidatura.tipo_financiamento, sem reclassificar.
-- Eleito considera também o 2º turno da mesma candidatura.
WITH cand AS (
  SELECT c.id_candidatura, c.id_candidato, c.sequencial, c.id_partido, e.ano, e.cd_eleicao
  FROM Candidatura c
  JOIN Eleicao e USING (id_eleicao)
  WHERE e.turno = 1
    AND e.tipo_eleicao ILIKE '%ordin%'
    AND c.id_cargo = $cargo
    AND ($uf = '' OR c.uf = $uf)
    AND ($ano = 0 OR e.ano = $ano)
    AND ($partido = '' OR c.id_partido = $partido)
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
  SELECT c.id_candidato, c.sequencial, e.ano, e.cd_eleicao, BOOL_OR(r.eleito) AS eleito
  FROM Candidatura c
  JOIN Eleicao e USING (id_eleicao)
  JOIN Resultado_Candidatura r USING (id_candidatura)
  WHERE c.id_cargo = $cargo
    AND ($uf = '' OR c.uf = $uf)
    AND ($ano = 0 OR e.ano = $ano)
  GROUP BY ALL
),
base AS (
  SELECT
    cand.ano,
    cand.id_partido,
    COALESCE(el.eleito, FALSE) AS eleito,
    r.votos,
    COALESCE(fin.pub, 0) AS pub,
    COALESCE(fin.pri, 0) AS pri,
    COALESCE(fin.ni, 0) AS ni
  FROM cand
  JOIN Resultado_Candidatura r USING (id_candidatura)
  LEFT JOIN eleito el USING (id_candidato, sequencial, ano, cd_eleicao)
  LEFT JOIN fin USING (id_candidatura)
)
__SQL_consulta__
