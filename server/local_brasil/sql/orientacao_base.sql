-- Votos por município, eleição ordinária (1º turno) e eixo político-partidário.
-- $ids/$eixos: classificação de Orientacao_Partidaria estendida às renomeações
-- de shared/parties.json. Partidos sem classificação ficam em SEM CLASSIFICACAO.
-- Porte: população do Censo 2022 (Indicadores_Municipio), faixas do IBGE.
WITH mapa AS (
  SELECT unnest($ids) AS id_partido, unnest($eixos) AS eixo
),
porte AS (
  SELECT id_municipio,
    CASE
      WHEN pop <= 20000 THEN 'pequeno'
      WHEN pop <= 100000 THEN 'medio'
      WHEN pop <= 500000 THEN 'grande'
      ELSE 'metropole' END AS porte
  FROM (
    SELECT id_municipio, MAX(populacao) FILTER (WHERE ano_referencia = 2022) AS pop
    FROM Indicadores_Municipio GROUP BY 1
  )
  WHERE pop IS NOT NULL
),
base AS (
  SELECT
    e.ano,
    m.regiao,
    m.uf,
    m.id_municipio,
    m.nome AS municipio_nome,
    porte.porte,
    COALESCE(mapa.eixo, 'SEM CLASSIFICACAO') AS eixo,
    v.votos_nominais + v.votos_legenda AS votos
  FROM Votos_Partido_Municipio v
  JOIN Eleicao e USING (id_eleicao)
  JOIN Municipio m USING (id_municipio)
  LEFT JOIN porte USING (id_municipio)
  LEFT JOIN mapa USING (id_partido)
  WHERE e.turno = 1
    AND e.tipo_eleicao ILIKE '%ordin%'
    AND e.tipo_eleicao NOT ILIKE '%extraordin%'
    AND v.id_cargo = $cargo
    AND ($regiao = '' OR m.regiao = $regiao)
    AND ($uf = '' OR m.uf = $uf)
    AND ($municipio = '' OR m.id_municipio = $municipio)
    AND ($porte = '' OR porte.porte = $porte)
)
__SQL_consulta__
