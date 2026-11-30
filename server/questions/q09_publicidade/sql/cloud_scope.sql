SELECT d.id_despesa, d.id_candidatura, d.categoria AS descricao,
       CASE WHEN isfinite(d.valor) THEN try_cast(d.valor AS DECIMAL(24,2)) END valor
FROM __SQL_fragment_0__ d
SEMI JOIN (SELECT c.id_candidatura FROM __SQL_fragment_1__ WHERE __SQL_fragment_2__)
USING (id_candidatura)
WHERE d.id_despesa IS NOT NULL
QUALIFY row_number() OVER (
    PARTITION BY d.id_despesa
    ORDER BY d.id_candidatura, d.categoria NULLS LAST, d.valor DESC NULLS LAST
) = 1
