-- Patrimônio declarado × eleição: uma única consulta devolve cortes, faixas e
-- contagens (1º turno de eleição ordinária; $uf vazio = todas as UFs).
-- O patrimônio só consta na linha do 1º turno e o resultado final pode estar na
-- linha do 2º; por isso as linhas de todos os turnos da mesma pessoa e eleição
-- (id_candidato + sequencial) são reunidas antes de contar.
WITH scoped AS (
  SELECT c.id_candidato, c.sequencial, e.turno,
         CAST(c.patrimonio AS DOUBLE) AS pat, r.eleito, r.situacao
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
         MAX(pat) FILTER (WHERE turno = 1) AS patrimonio,
         BOOL_OR(COALESCE(eleito, FALSE)) AS eleito,
         BOOL_OR(turno = 1 AND (situacao ILIKE '%ELEITO%' OR situacao ILIKE 'SUPLENTE'
                                OR situacao ILIKE 'M%DIA' OR situacao ILIKE '2%TURNO')) AS definido,
         BOOL_OR(turno = 1) AS no_turno1
  FROM scoped
  GROUP BY id_candidato, sequencial
),
known AS (
  SELECT * FROM people
  WHERE no_turno1 AND definido AND patrimonio IS NOT NULL AND isfinite(patrimonio)
    AND patrimonio >= 0 AND ($excluir_zero = 0 OR patrimonio > 0)
),
cuts AS (
  SELECT COUNT(*) FILTER (WHERE patrimonio > 0) AS n_pos,
         QUANTILE_CONT(patrimonio, [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9])
           FILTER (WHERE patrimonio > 0) AS q10,
         QUANTILE_CONT(patrimonio, [0.25, 0.5, 0.75]) FILTER (WHERE patrimonio > 0) AS q4
  FROM known
),
setup AS (
  -- Decis exigem ao menos 30 candidaturas de patrimônio positivo por grupo.
  SELECT n_pos,
         CASE WHEN n_pos >= 300 THEN 10 ELSE 4 END AS bins,
         CASE WHEN n_pos >= 300 THEN q10 ELSE q4 END AS cortes
  FROM cuts
),
grouped AS (
  SELECT CASE WHEN k.patrimonio = 0 THEN 0
              ELSE 1 + len(list_filter(s.cortes, x -> x < k.patrimonio)) END AS faixa,
         k.patrimonio, k.eleito, s.bins, s.n_pos
  FROM known k CROSS JOIN setup s
)
SELECT faixa,
       COUNT(*) AS candidaturas,
       SUM(CASE WHEN eleito THEN 1 ELSE 0 END) AS eleitos,
       MIN(patrimonio) AS minimo,
       MAX(patrimonio) AS maximo,
       MEDIAN(patrimonio) AS mediana,
       ANY_VALUE(bins) AS bins,
       ANY_VALUE(n_pos) AS n_pos,
       (SELECT COUNT(*) FROM people WHERE no_turno1) AS total_candidaturas,
       (SELECT COUNT(*) FROM people
         WHERE no_turno1 AND patrimonio IS NOT NULL AND isfinite(patrimonio)
           AND patrimonio >= 0) AS total_conhecidos,
       (SELECT COUNT(*) FROM people WHERE no_turno1 AND definido) AS total_definidos
FROM grouped
GROUP BY faixa
ORDER BY faixa
