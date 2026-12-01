-- Uma página do ranking; filtros de busca e "só eleitos" valem depois da posição.
SELECT r.posicao, r.id_candidato, r.nome_urna, k.nome AS nome, pa.sigla AS partido,
       r.uf, mu.nome AS municipio, r.patrimonio, r.conhecido, r.eleito, r.situacao,
       r.ultimo_turno, r.votos,
       COUNT(*) OVER () AS filtrados
FROM ranked r
LEFT JOIN Candidato k ON k.id_candidato = r.id_candidato
LEFT JOIN Partido pa ON pa.id_partido = r.id_partido
LEFT JOIN Municipio mu ON mu.id_municipio = r.id_municipio
WHERE ($busca = '' OR r.nome_urna ILIKE '%' || $busca || '%' OR k.nome ILIKE '%' || $busca || '%')
  AND ($so_eleitos = 0 OR r.eleito)
ORDER BY __SQL_ordem__
LIMIT $limite OFFSET $deslocamento
