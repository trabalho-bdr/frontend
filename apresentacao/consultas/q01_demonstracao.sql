-- 1. São Luís e Timon: compare as mesmas cidades em 2020 e 2024.
, cidades AS (
    SELECT ano, municipio_id, MIN(municipio) AS cidade,
           COUNT(*) AS candidaturas,
           COUNT(*) FILTER (WHERE situacao = 'ELEITO') AS eleitos,
           COUNT(despesa) AS com_despesa,
           SUM(despesa) AS gasto_total,
           SUM(despesa) FILTER (WHERE situacao = 'ELEITO') AS gasto_eleitos,
           MEDIAN(despesa) FILTER (WHERE situacao = 'ELEITO') AS mediana_eleitos
    FROM dados
    WHERE ano IN (2020, 2024) AND CAST(municipio_id AS VARCHAR) IN ('2111300', '2112209')
    GROUP BY ano, municipio_id
)
SELECT cidade, ano, candidaturas, eleitos, com_despesa,
       ROUND(gasto_total, 2) AS gasto_total,
       ROUND(gasto_total / NULLIF(eleitos, 0), 2) AS custo_coletivo_por_cadeira,
       ROUND(mediana_eleitos, 2) AS mediana_eleitos,
       ROUND(100 * gasto_eleitos / NULLIF(gasto_total, 0), 1) AS percentual_gasto_eleitos
FROM cidades
ORDER BY cidade, ano;

-- 2. São Luís em 2024: encontre uma campanha eleita de baixo gasto
-- e uma campanha cara que terminou como suplente ou não eleita.
, extremos AS (
    SELECT nome, partido, votos, situacao, despesa,
           CASE WHEN situacao = 'ELEITO' THEN 'Eleito de baixo gasto'
                ELSE 'Campanha cara sem vitória' END AS caso,
           ROW_NUMBER() OVER (
               PARTITION BY situacao = 'ELEITO'
               ORDER BY CASE WHEN situacao = 'ELEITO' THEN despesa ELSE -despesa END,
                        votos DESC NULLS LAST, id
           ) AS posicao
    FROM dados
    WHERE ano = 2024 AND CAST(municipio_id AS VARCHAR) = '2111300'
      AND situacao IN ('ELEITO', 'NAO_ELEITO', 'SUPLENTE') AND despesa IS NOT NULL
)
SELECT caso, nome, partido, votos, situacao, ROUND(despesa, 2) AS gasto
FROM extremos
WHERE posicao <= 3
ORDER BY caso, posicao;

-- 3. Maranhão em 2024: reproduza as quatro filas da interface.
, faixas AS (
    SELECT despesa, situacao, NTILE(4) OVER (ORDER BY despesa, id) AS faixa
    FROM dados
    WHERE ano = 2024 AND despesa IS NOT NULL AND situacao <> 'INDEFINIDO'
)
SELECT faixa, MIN(despesa) AS gasto_minimo, MAX(despesa) AS gasto_maximo,
       COUNT(*) AS candidaturas,
       COUNT(*) FILTER (WHERE situacao = 'ELEITO') AS eleitos,
       ROUND(100.0 * COUNT(*) FILTER (WHERE situacao = 'ELEITO') / COUNT(*), 1)
           AS percentual_eleitos
FROM faixas
GROUP BY faixa
ORDER BY faixa;
