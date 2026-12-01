-- Escolaridade do eleitorado × dos candidatos (1º turno de eleição ordinária), em uma
-- única consulta no formato "longo": cada linha tem uma `parte` que diz o que ela é.
--   dist      uma linha por grau (0 = não informado): eleitores, candidatos, eleitos
--   idade     faixa etária × grau: eleitores e candidatos
--   genero    gênero × grau: eleitores, candidatos e eleitos
--   municipio um município (com população): eleitores/candidatos com grau conhecido e os
--             de superior completo; UFs e portes são somados a partir dessas linhas
-- O perfil do eleitorado cobre só parte dos municípios; os candidatos entram apenas
-- nos municípios que têm perfil naquele ano, para os dois lados falarem do mesmo lugar.
-- $universo: 1 = eleitores de 18 anos ou mais, 0 = todas as idades.
WITH elei AS (
  SELECT p.id_municipio, m.nome AS municipio, m.uf,
         CASE strip_accents(upper(p.escolaridade))
           WHEN 'ANALFABETO' THEN 1
           WHEN 'LE E ESCREVE' THEN 2
           WHEN 'ENSINO FUNDAMENTAL INCOMPLETO' THEN 3
           WHEN 'ENSINO FUNDAMENTAL COMPLETO' THEN 4
           WHEN 'ENSINO MEDIO INCOMPLETO' THEN 5
           WHEN 'ENSINO MEDIO COMPLETO' THEN 6
           WHEN 'SUPERIOR INCOMPLETO' THEN 7
           WHEN 'SUPERIOR COMPLETO' THEN 8
         END AS grau,
         CASE WHEN p.idade_minima IS NULL THEN NULL
              WHEN p.idade_minima < 18 THEN 0
              WHEN p.idade_minima < 25 THEN 1
              WHEN p.idade_minima < 35 THEN 2
              WHEN p.idade_minima < 45 THEN 3
              WHEN p.idade_minima < 60 THEN 4
              ELSE 5 END AS banda,
         CASE strip_accents(upper(p.genero))
           WHEN 'MASCULINO' THEN 1
           WHEN 'FEMININO' THEN 2
         END AS gen,
         p.eleitores
  FROM Perfil_Eleitorado p
  JOIN Municipio m USING (id_municipio)
  WHERE p.ano = $ano
    AND ($uf = '' OR m.uf = $uf)
    AND ($universo = 0 OR (p.idade_minima IS NOT NULL AND p.idade_minima >= 18))
),
popu AS (
  -- população mais recente do município (usada só para o porte)
  SELECT id_municipio, ARG_MAX(populacao, ano_referencia) FILTER (WHERE populacao IS NOT NULL) AS pop
  FROM Indicadores_Municipio
  GROUP BY id_municipio
),
scoped AS (
  SELECT c.id_candidato, c.sequencial, e.turno, c.id_municipio, c.idade, c.escolaridade, r.eleito
  FROM Candidatura c
  JOIN Eleicao e USING (id_eleicao)
  LEFT JOIN Resultado_Candidatura r USING (id_candidatura)
  WHERE c.id_cargo = $cargo
    AND e.ano = $ano
    AND e.tipo_eleicao ILIKE '%ordin%'
    AND e.tipo_eleicao NOT ILIKE '%extraordin%'
    AND c.id_municipio IN (SELECT DISTINCT id_municipio FROM elei)
),
people AS (
  SELECT id_candidato, sequencial,
         MAX(id_municipio) FILTER (WHERE turno = 1) AS id_municipio,
         MAX(idade) FILTER (WHERE turno = 1) AS idade,
         MAX(escolaridade) FILTER (WHERE turno = 1) AS escolaridade,
         BOOL_OR(COALESCE(eleito, FALSE)) AS eleito,
         BOOL_OR(turno = 1) AS no_turno1
  FROM scoped
  GROUP BY id_candidato, sequencial
),
cand AS (
  SELECT p.id_municipio, p.eleito,
         CASE strip_accents(upper(p.escolaridade))
           WHEN 'ANALFABETO' THEN 1
           WHEN 'LE E ESCREVE' THEN 2
           WHEN 'ENSINO FUNDAMENTAL INCOMPLETO' THEN 3
           WHEN 'ENSINO FUNDAMENTAL COMPLETO' THEN 4
           WHEN 'ENSINO MEDIO INCOMPLETO' THEN 5
           WHEN 'ENSINO MEDIO COMPLETO' THEN 6
           WHEN 'SUPERIOR INCOMPLETO' THEN 7
           WHEN 'SUPERIOR COMPLETO' THEN 8
         END AS grau,
         CASE WHEN p.idade IS NULL THEN NULL
              WHEN p.idade < 25 THEN 1
              WHEN p.idade < 35 THEN 2
              WHEN p.idade < 45 THEN 3
              WHEN p.idade < 60 THEN 4
              ELSE 5 END AS banda,
         CASE strip_accents(upper(k.genero))
           WHEN 'MASCULINO' THEN 1
           WHEN 'FEMININO' THEN 2
         END AS gen
  FROM people p
  LEFT JOIN Candidato k ON k.id_candidato = p.id_candidato
  WHERE p.no_turno1
),
dist AS (
  SELECT g.grau,
         COALESCE(e.n, 0) AS n1, COALESCE(c.n, 0) AS n2, COALESCE(c.w, 0) AS n3
  FROM (SELECT UNNEST(range(0, 9)) AS grau) g
  LEFT JOIN (SELECT COALESCE(grau, 0) AS grau, SUM(eleitores) AS n
             FROM elei GROUP BY 1) e USING (grau)
  LEFT JOIN (SELECT COALESCE(grau, 0) AS grau, COUNT(*) AS n,
                    COUNT(*) FILTER (WHERE eleito) AS w
             FROM cand GROUP BY 1) c USING (grau)
),
idade AS (
  SELECT banda, grau, COALESCE(e.n, 0) AS n1, COALESCE(c.n, 0) AS n2
  FROM (SELECT banda, grau, SUM(eleitores) AS n FROM elei
        WHERE banda BETWEEN 1 AND 5 AND grau IS NOT NULL GROUP BY 1, 2) e
  FULL JOIN (SELECT banda, grau, COUNT(*) AS n FROM cand
             WHERE banda IS NOT NULL AND grau IS NOT NULL GROUP BY 1, 2) c
  USING (banda, grau)
),
genero AS (
  SELECT gen, grau, COALESCE(e.n, 0) AS n1, COALESCE(c.n, 0) AS n2, COALESCE(c.w, 0) AS n3
  FROM (SELECT gen, grau, SUM(eleitores) AS n FROM elei
        WHERE gen IS NOT NULL AND grau IS NOT NULL GROUP BY 1, 2) e
  FULL JOIN (SELECT gen, grau, COUNT(*) AS n, COUNT(*) FILTER (WHERE eleito) AS w FROM cand
             WHERE gen IS NOT NULL AND grau IS NOT NULL GROUP BY 1, 2) c
  USING (gen, grau)
),
mun AS (
  SELECT e.id_municipio, ANY_VALUE(e.municipio) AS municipio, ANY_VALUE(e.uf) AS uf,
         ANY_VALUE(pp.pop) AS pop,
         SUM(e.eleitores) FILTER (WHERE e.grau IS NOT NULL) AS n1,
         COALESCE(ANY_VALUE(c.n), 0) AS n2,
         COALESCE(SUM(e.eleitores) FILTER (WHERE e.grau = 8), 0) AS n3,
         COALESCE(ANY_VALUE(c.sup), 0) AS n4
  FROM elei e
  LEFT JOIN popu pp USING (id_municipio)
  LEFT JOIN (SELECT id_municipio, COUNT(*) FILTER (WHERE grau IS NOT NULL) AS n,
                    COUNT(*) FILTER (WHERE grau = 8) AS sup
             FROM cand GROUP BY 1) c USING (id_municipio)
  GROUP BY e.id_municipio
)
SELECT 'dist' AS parte, grau, NULL::INTEGER AS banda, NULL::INTEGER AS gen,
       NULL::VARCHAR AS id_municipio, NULL::VARCHAR AS municipio, NULL::VARCHAR AS uf,
       NULL::BIGINT AS pop, n1, n2, n3, NULL::BIGINT AS n4
FROM dist
UNION ALL
SELECT 'idade', grau, banda, NULL, NULL, NULL, NULL, NULL, n1, n2, NULL, NULL FROM idade
UNION ALL
SELECT 'genero', grau, NULL, gen, NULL, NULL, NULL, NULL, n1, n2, n3, NULL FROM genero
UNION ALL
SELECT 'municipio', NULL, NULL, NULL, id_municipio, municipio, uf, pop, n1, n2, n3, n4 FROM mun
