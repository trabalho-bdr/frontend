-- Recortes comparáveis: ano × cargo municipal × UF, só com candidatos nos municípios
-- que têm perfil do eleitorado naquele ano.
SELECT e.ano, c.id_cargo AS cargo, c.uf, COUNT(*) AS candidaturas
FROM Candidatura c
JOIN Eleicao e USING (id_eleicao)
JOIN (SELECT DISTINCT id_municipio, ano FROM Perfil_Eleitorado) pe
  ON pe.id_municipio = c.id_municipio AND pe.ano = e.ano
WHERE e.turno = 1
  AND e.tipo_eleicao ILIKE '%ordin%'
  AND e.tipo_eleicao NOT ILIKE '%extraordin%'
  AND c.id_cargo IN (11, 13)
GROUP BY ALL
ORDER BY e.ano DESC, c.id_cargo, c.uf
