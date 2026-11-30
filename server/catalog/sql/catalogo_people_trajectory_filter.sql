, yearly AS (
    SELECT b.id_candidato, b.ano, bool_or(b.situacao='ELEITO') venceu
    FROM b SEMI JOIN matching USING(id_candidato)
    GROUP BY b.id_candidato, b.ano
), gaps AS (
    SELECT *, lag(ano) OVER(PARTITION BY id_candidato ORDER BY ano) anterior
    FROM yearly
), profiles AS (
    SELECT id_candidato, __SQL_pattern__ tipo, bool_or(venceu) venceu
    FROM gaps GROUP BY id_candidato
), filtered AS (
    SELECT m.* FROM matching m JOIN profiles p USING(id_candidato)
    WHERE (?='' OR p.tipo=?) AND (NOT ? OR p.venceu)
)
