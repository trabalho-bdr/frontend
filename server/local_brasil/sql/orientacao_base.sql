-- Votos por município, eleição ordinária (1º turno) e eixo político-partidário.
-- $ids/$eixos: classificação de Orientacao_Partidaria estendida às renomeações
-- de shared/parties.json. Partidos sem classificação ficam em SEM CLASSIFICACAO.
WITH mapa AS (
  SELECT unnest($ids) AS id_partido, unnest($eixos) AS eixo
),
base AS (
  SELECT
    e.ano,
    m.regiao,
    m.uf,
    m.id_municipio,
    m.nome AS municipio_nome,
    COALESCE(mapa.eixo, 'SEM CLASSIFICACAO') AS eixo,
    v.votos_nominais + v.votos_legenda AS votos
  FROM Votos_Partido_Municipio v
  JOIN Eleicao e USING (id_eleicao)
  JOIN Municipio m USING (id_municipio)
  LEFT JOIN mapa USING (id_partido)
  WHERE e.turno = 1
    AND e.tipo_eleicao ILIKE '%ordin%'
    AND v.id_cargo = $cargo
    AND ($regiao = '' OR m.regiao = $regiao)
    AND ($uf = '' OR m.uf = $uf)
    AND ($municipio = '' OR m.id_municipio = $municipio)
)
__SQL_consulta__
