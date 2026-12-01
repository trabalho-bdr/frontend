SELECT e.ano,UPPER(e.cargo) cargo,
      SUM(v.votos_legenda) legenda,SUM(v.votos_nominais) nominais,
      100.0*SUM(v.votos_legenda)/NULLIF(SUM(v.votos_legenda+v.votos_nominais),0) valor
      FROM {db}.main.Votos_Partido_Municipio v
      JOIN {db}.main.Eleicao e USING(id_eleicao)
      JOIN {db}.main.Municipio m USING(id_municipio)
      WHERE e.ano BETWEEN 2002 AND 2024 AND v.turno=1 AND e.turno=1
        AND e.tipo_eleicao NOT ILIKE '%SUPLEMENTAR%'
        AND UPPER(e.cargo) IN ('VEREADOR','DEPUTADO FEDERAL','DEPUTADO ESTADUAL')
        AND m.uf IN ('CE','MA','MS','RJ','RN','RS')
      GROUP BY 1,2 ORDER BY 1,2
