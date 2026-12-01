WITH census AS (
  SELECT id_municipio,
    MAX(populacao) FILTER (WHERE ano_referencia=2022) populacao,
    MAX(pib) FILTER (WHERE ano_referencia=2022) pib,
    MAX(idhm) FILTER (WHERE ano_referencia=2010) idhm
  FROM __SQL_fragment_0__.main.Censo_Municipio GROUP BY id_municipio
), turnout AS (
  SELECT id_municipio,
    CASE WHEN COUNT(DISTINCT eleitorado_apto)=1 THEN MAX(eleitorado_apto) END aptos
  FROM __SQL_fragment_0__.main.Participacao_Eleitoral
  WHERE ano_participacao=? AND (cargo IS NULL OR UPPER(cargo)=?) GROUP BY id_municipio
), votes AS (
  SELECT v.id_municipio,p.sigla partido,SUM(v.votos_nominais+v.votos_legenda) votos
  FROM __SQL_fragment_0__.main.Votos_Partido_Municipio v
  JOIN __SQL_fragment_0__.main.Eleicao e USING(id_eleicao)
  JOIN __SQL_fragment_0__.main.Partido p USING(id_partido)
  JOIN __SQL_fragment_0__.main.Municipio m USING(id_municipio)
  WHERE m.uf IN ('CE','MA','MS','RJ','RN','RS') AND (?='' OR m.uf=?)
    AND e.ano=? AND UPPER(e.cargo)=? AND e.turno=1 AND v.turno=1
    AND e.tipo_eleicao NOT ILIKE '%SUPLEMENTAR%'
  GROUP BY v.id_municipio,p.sigla
), dimensions AS (
  SELECT m.id_municipio,
    CASE ? WHEN 'populacao' THEN c.populacao WHEN 'pib_pc' THEN c.pib/NULLIF(c.populacao,0) WHEN 'idhm' THEN c.idhm ELSE t.aptos END valor
  FROM __SQL_fragment_0__.main.Municipio m
  LEFT JOIN census c USING(id_municipio) LEFT JOIN turnout t USING(id_municipio)
  WHERE (?='' OR CAST(CASE WHEN c.populacao IS NULL THEN NULL WHEN c.populacao<=20000 THEN 0 WHEN c.populacao<=100000 THEN 1 ELSE 2 END AS VARCHAR)=?)
), bands AS (
  SELECT id_municipio, CASE
    WHEN valor IS NULL OR valor<0 THEN NULL
    WHEN ?='idhm' THEN CASE WHEN valor<0.6 THEN 0 WHEN valor<0.7 THEN 1 ELSE 2 END
    WHEN ?='pib_pc' THEN CASE WHEN valor<20000 THEN 0 WHEN valor<50000 THEN 1 ELSE 2 END
    ELSE CASE WHEN valor<=20000 THEN 0 WHEN valor<=100000 THEN 1 ELSE 2 END
  END grupo FROM dimensions
), totals AS (
  SELECT v.id_municipio,b.grupo,SUM(v.votos) total FROM votes v
  JOIN bands b USING(id_municipio) WHERE b.grupo IS NOT NULL
  GROUP BY v.id_municipio,b.grupo HAVING SUM(v.votos)>0
), denominators AS (
  SELECT grupo,SUM(total) total,COUNT(*) municipios FROM totals GROUP BY grupo
), numerators AS (
  SELECT v.partido,t.grupo,SUM(v.votos) votos,COUNT(*) FILTER(WHERE v.votos>0) municipios_com_votos FROM votes v
  JOIN totals t USING(id_municipio) GROUP BY v.partido,t.grupo
), strengths AS (
  SELECT id_municipio,MAX(votos) maior FROM votes GROUP BY id_municipio
), competition AS (
  SELECT t.grupo,AVG(100.0*s.maior/t.total) concentracao_media
  FROM totals t JOIN strengths s USING(id_municipio) GROUP BY t.grupo
)
SELECT n.partido,n.grupo,n.votos,n.municipios_com_votos,d.total,d.municipios,c.concentracao_media,
  100.0*n.votos/d.total participacao
FROM numerators n JOIN denominators d USING(grupo) JOIN competition c USING(grupo) ORDER BY n.partido,n.grupo
