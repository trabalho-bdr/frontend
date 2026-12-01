-- Recortes com patrimônio declarado conhecido: ano × cargo × UF, numa só leitura.
SELECT e.ano,
       c.id_cargo AS cargo,
       ca.nome AS cargo_nome,
       c.uf,
       COUNT(*) AS candidaturas,
       COUNT(*) FILTER (WHERE c.patrimonio >= 0) AS com_patrimonio
FROM Candidatura c
JOIN Eleicao e USING (id_eleicao)
JOIN Cargo ca USING (id_cargo)
WHERE e.turno = 1
  AND e.tipo_eleicao ILIKE '%ordin%'
  AND e.tipo_eleicao NOT ILIKE '%extraordin%'
  AND c.id_cargo IN (1, 3, 5, 6, 7, 11, 13)
GROUP BY ALL
HAVING COUNT(*) FILTER (WHERE c.patrimonio >= 0) > 0
ORDER BY e.ano DESC, c.id_cargo, c.uf
