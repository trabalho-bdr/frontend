SELECT id_candidato, foto_id, ano_foto
FROM (
    SELECT f.id_candidato, c.id_candidatura foto_id, f.ano_foto,
           f.largura, f.altura
    FROM __SQL_db__.main.Foto_Candidato f
    JOIN identities i ON i.id_candidato=f.id_candidato
    JOIN __SQL_db__.main.Candidatura c
      ON c.id_candidato=f.id_candidato AND c.uf=f.uf AND c.sequencial=f.sq_candidato
    JOIN __SQL_db__.main.Eleicao e ON e.id_eleicao=c.id_eleicao AND e.ano=f.ano_foto
    WHERE __SQL_photo_test__
    QUALIFY row_number() OVER (
        PARTITION BY c.id_candidatura ORDER BY f.coletada_em DESC NULLS LAST, f.sha256
    ) = 1
) linked
QUALIFY row_number() OVER (
    PARTITION BY id_candidato ORDER BY least(largura, altura) DESC, ano_foto DESC, foto_id
) = 1
