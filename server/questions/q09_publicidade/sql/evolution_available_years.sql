SELECT DISTINCT e.ano FROM __SQL_fragment_0__ c
 JOIN __SQL_fragment_1__ e USING(id_eleicao)
 WHERE e.ano BETWEEN 2002 AND 2026 AND upper(strip_accents(trim(e.cargo)))=?
 AND e.tipo_eleicao NOT ILIKE '%SUPLEMENTAR%'
 AND c.uf IS NOT NULL AND (? IS NULL OR c.uf=?)
 AND (? IS NULL OR c.id_municipio=?) ORDER BY e.ano
