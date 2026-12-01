SELECT DISTINCT upper(trim(p.sigla)) AS sigla, p.nome
FROM __SQL_fragment_0__ c
JOIN __SQL_fragment_1__ e USING (id_eleicao)
JOIN __SQL_fragment_2__ p ON p.id_partido = c.id_partido
WHERE e.ano = ?
  AND upper(strip_accents(trim(e.cargo))) = ?
  AND c.uf IN ('CE', 'MA', 'MS', 'RJ', 'RN', 'RS', 'BR')
  AND (? IS NULL OR c.uf = ?)
  AND (? IS NULL OR c.id_municipio = ?)
  AND nullif(trim(p.sigla), '') IS NOT NULL
ORDER BY sigla, p.nome
