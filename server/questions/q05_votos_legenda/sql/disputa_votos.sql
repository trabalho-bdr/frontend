SELECT p.id_partido,p.sigla partido,
      SUM(v.votos_legenda) legenda,SUM(v.votos_nominais) nominais
      FROM {db}.main.Votos_Partido_Municipio v
      JOIN {db}.main.Eleicao e USING(id_eleicao)
      JOIN {db}.main.Municipio m USING(id_municipio)
      JOIN {db}.main.Partido p USING(id_partido)
      WHERE e.ano=? AND UPPER(e.cargo)=? AND m.uf=?
        AND (?='' OR CAST(m.id_municipio AS VARCHAR)=?)
        AND e.turno=1 AND v.turno=1 AND e.tipo_eleicao NOT ILIKE '%SUPLEMENTAR%'
      GROUP BY 1,2
