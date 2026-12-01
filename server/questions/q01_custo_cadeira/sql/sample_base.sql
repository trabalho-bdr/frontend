WITH contests AS (
  SELECT c.*, e.ano, UPPER(g.nome) cargo, e.turno,
    CASE WHEN UPPER(g.nome) = 'PRESIDENTE' THEN 'BR' ELSE __SQL_state_uf__ END contest_uf
  FROM __SQL_db__.main.Candidatura c
  JOIN __SQL_db__.main.Eleicao e USING (id_eleicao)
  JOIN __SQL_db__.main.Cargo g USING (id_cargo)
  WHERE e.ano BETWEEN 2002 AND __SQL_last_year__
    AND e.tipo_eleicao NOT ILIKE '%SUPLEMENTAR%'
    AND (
      (UPPER(g.nome) <> 'PRESIDENTE' AND __SQL_state_uf_filter__)
      OR (UPPER(g.nome) = 'PRESIDENTE' AND __SQL_state_uf__ IN ('BR','BRASIL'))
    )
  QUALIFY ROW_NUMBER() OVER (
    PARTITION BY COALESCE(c.id_candidato,c.id_candidatura), e.ano, cargo, contest_uf,
      CASE WHEN cargo IN ('VEREADOR','PREFEITO') THEN c.id_municipio END
    ORDER BY e.turno DESC, c.id_candidatura
  ) = 1
), expenses AS (
  SELECT d.id_candidatura, SUM(d.valor) gastos
  FROM __SQL_db__.main.Despesa_Candidatura d
  JOIN contests c USING (id_candidatura)
  GROUP BY d.id_candidatura
), b AS (
  SELECT c.id_candidatura id, c.nome_urna nome, c.ano, c.cargo, c.contest_uf uf,
    CASE WHEN c.cargo IN ('PREFEITO','VEREADOR') THEN c.id_municipio END municipio_id,
    CASE WHEN c.cargo IN ('PREFEITO','VEREADOR') THEN m.nome END municipio,
    p.sigla partido, c.situacao_registro, c.patrimonio, d.gastos, r.votos,
    CASE WHEN r.eleito THEN 'ELEITO'
      WHEN UPPER(r.situacao) IN ('NÃO ELEITO','NAO ELEITO') THEN 'NAO_ELEITO'
      WHEN UPPER(r.situacao) = 'SUPLENTE' THEN 'SUPLENTE'
      ELSE 'INDEFINIDO' END situacao
  FROM contests c
  LEFT JOIN expenses d USING (id_candidatura)
  LEFT JOIN __SQL_db__.main.Resultado_Candidatura r USING (id_candidatura)
  LEFT JOIN __SQL_db__.main.Partido p USING (id_partido)
  LEFT JOIN __SQL_db__.main.Municipio m USING (id_municipio)
)
