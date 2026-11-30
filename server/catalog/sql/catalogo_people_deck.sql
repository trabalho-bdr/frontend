WITH eligible AS (
    SELECT DISTINCT c.id_candidato
    FROM __SQL_db__.main.Candidatura c
    JOIN __SQL_db__.main.Eleicao e USING (id_eleicao)
    WHERE e.ano BETWEEN 2002 AND 2024
      AND c.uf IN ('CE','MA','MS','RJ','RN','RS')
      AND e.tipo_eleicao NOT ILIKE '%SUPLEMENTAR%'
      AND nullif(trim(c.nome_urna),'') IS NOT NULL
      AND __SQL_scope__
), identities AS (
    SELECT p.id_candidato
    FROM __SQL_db__.main.Candidato p SEMI JOIN eligible USING (id_candidato)
    GROUP BY p.id_candidato
    HAVING count(DISTINCT nullif(trim(p.titulo_eleitoral),'')) <= 1
       AND count(DISTINCT p.dt_nascimento) <= 1
), portraits AS (
    __SQL_portraits__
), sample AS (
    SELECT i.id_candidato, p.foto_id, p.ano_foto,
           coalesce(list_contains(?::VARCHAR[], i.id_candidato), false) already_shown,
           hash(i.id_candidato, ?) shuffle_key
    FROM identities i LEFT JOIN portraits p USING (id_candidato)
    ORDER BY already_shown, foto_id IS NULL, shuffle_key, id_candidato
    LIMIT 3
)
