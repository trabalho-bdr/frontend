-- Aptos e comparecimento totais no 1º turno de eleições ordinárias (sem divisão por gênero:
-- Participacao_Eleitoral não traz essa informação). Por município, usa o cargo com maior
-- eleitorado registrado para não somar o mesmo eleitor em vários cargos.
WITH por_municipio AS (
  SELECT
    e.ano,
    p.id_municipio,
    MAX(p.eleitorado_apto) AS aptos,
    MAX(p.comparecimento) AS compareceram
  FROM Participacao_Eleitoral p
  JOIN Eleicao e USING (id_eleicao)
  WHERE e.turno = 1 AND e.tipo_eleicao ILIKE '%ordin%'
    AND e.tipo_eleicao NOT ILIKE '%extraordin%'
  GROUP BY ALL
)
SELECT ano, SUM(aptos)::BIGINT AS aptos, SUM(compareceram)::BIGINT AS compareceram
FROM por_municipio
GROUP BY ano
ORDER BY ano
