SELECT DISTINCT p.id_partido,p.sigla,p.nome
        FROM __SQL_fragment_0__ c JOIN __SQL_fragment_1__ e USING(id_eleicao)
        JOIN __SQL_fragment_2__ p USING(id_partido)
        WHERE e.ano BETWEEN 2002 AND 2026 AND upper(strip_accents(trim(e.cargo)))=?
        AND c.uf IS NOT NULL AND (? IS NULL OR c.uf=?)
        AND (? IS NULL OR c.id_municipio=?)
        ORDER BY p.sigla,p.id_partido
