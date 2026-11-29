SELECT c.id_candidatura id,c.nome_urna nome,
      c.id_partido,p.sigla partido,c.id_candidato,e.ano,MAX(r.votos) votos,
      CASE WHEN COUNT(DISTINCT UPPER(TRIM(r.resultado)))<=1
        THEN MAX(UPPER(TRIM(r.resultado))) ELSE 'RESULTADO DIVERGENTE' END resultado
      FROM {db}.main.Candidatura c
      JOIN {db}.main.Eleicao e USING(id_eleicao)
      LEFT JOIN {db}.main.Partido p USING(id_partido)
      LEFT JOIN {db}.main.Resultado_Candidatura r USING(id_candidatura)
      WHERE e.ano=? AND UPPER(e.cargo)=? AND c.uf=?
        AND (?='' OR CAST(c.id_municipio AS VARCHAR)=?)
        AND e.turno=1 AND e.tipo_eleicao NOT ILIKE '%SUPLEMENTAR%'
      GROUP BY 1,2,3,4,5,6 ORDER BY votos DESC NULLS LAST,id
