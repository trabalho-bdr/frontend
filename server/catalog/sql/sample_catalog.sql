CREATE VIEW __SQL_catalog__.main.Eleicao AS
SELECT DISTINCT c.id_eleicao || ':' || c.id_cargo id_eleicao,
    e.ano, g.nome cargo, e.data, e.turno, e.tipo_eleicao
FROM __SQL_source__.main.Candidatura c
JOIN __SQL_source__.main.Eleicao e USING (id_eleicao)
JOIN __SQL_source__.main.Cargo g USING (id_cargo);

CREATE VIEW __SQL_catalog__.main.Candidatura AS
SELECT c.* EXCLUDE (id_eleicao),
    c.id_eleicao || ':' || c.id_cargo id_eleicao,
    c.escolaridade escolaridade_candidatura, d.gastos gastos_campanha_total
FROM __SQL_source__.main.Candidatura c
LEFT JOIN (
    SELECT id_candidatura, SUM(valor) gastos
    FROM __SQL_source__.main.Despesa_Candidatura
    GROUP BY id_candidatura
) d USING (id_candidatura);

CREATE VIEW __SQL_catalog__.main.Candidato AS
SELECT c.*, c.nome nome_civil, c.data_nascimento dt_nascimento,
    NULL::VARCHAR titulo_eleitoral, NULL::VARCHAR ocupacao
FROM __SQL_source__.main.Candidato c;

CREATE VIEW __SQL_catalog__.main.Resultado_Candidatura AS
SELECT r.id_candidatura, e.turno, r.votos,
    COALESCE(r.situacao, CASE WHEN r.eleito THEN 'ELEITO' END) resultado
FROM __SQL_source__.main.Resultado_Candidatura r
JOIN __SQL_source__.main.Candidatura c USING (id_candidatura)
JOIN __SQL_source__.main.Eleicao e USING (id_eleicao);

CREATE VIEW __SQL_catalog__.main.Partido AS SELECT * FROM __SQL_source__.main.Partido;
CREATE VIEW __SQL_catalog__.main.Municipio AS SELECT * FROM __SQL_source__.main.Municipio;

CREATE VIEW __SQL_catalog__.main.Despesa_Candidatura AS
SELECT d.*, d.tipo_despesa categoria FROM __SQL_source__.main.Despesa_Candidatura d;

CREATE VIEW __SQL_catalog__.main.Foto_Candidato AS
SELECT f.*, c.sequencial sq_candidato, NULL::TIMESTAMP coletada_em
FROM __SQL_source__.main.Foto_Candidato f
JOIN __SQL_source__.main.Candidatura c USING (id_candidatura, id_candidato);
