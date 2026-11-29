WITH recorte AS MATERIALIZED (
    SELECT DISTINCT c.id_candidatura, e.ano, upper(strip_accents(trim(e.cargo))) cargo
    FROM __SQL_candidatura__ c JOIN __SQL_eleicao__ e USING (id_eleicao)
    WHERE __SQL_where__
), lancamentos AS MATERIALIZED (
    SELECT d.id_candidatura, d.categoria,
           CASE WHEN isfinite(d.valor) THEN try_cast(d.valor AS DECIMAL(24,2)) END valor
    FROM __SQL_despesa_candidatura__ d SEMI JOIN recorte USING (id_candidatura)
), normalizacao AS (
    __SQL_normalizacao__
), modalidades AS (
    SELECT categoria_original AS categoria,
           CASE WHEN count(DISTINCT grupo_despesa) > 1
                THEN error('Classificações publicitárias conflitantes na Q9')
                ELSE any_value(grupo_despesa) END grupo
    FROM normalizacao
    WHERE eh_publicidade_sugerida IS TRUE
      AND (? OR (status_classificacao = 'ALIAS_EXPLICITO' AND requer_revisao IS FALSE))
    GROUP BY categoria_original
), classificados AS (
    SELECT d.id_candidatura, d.valor, n.categoria IS NOT NULL publicidade,
           coalesce(list_contains(?::VARCHAR[], n.grupo), false) digital
    FROM lancamentos d LEFT JOIN modalidades n USING (categoria)
), despesas AS (
    SELECT id_candidatura, count(*) registros, count(valor) conhecidos,
           sum(valor) FILTER (WHERE digital) digital,
           sum(valor) FILTER (WHERE publicidade) publicidade,
           count(*) FILTER (WHERE publicidade AND valor IS NULL) publicidade_sem_valor,
           count(*) FILTER (WHERE digital AND valor IS NULL) digital_sem_valor
    FROM classificados
    GROUP BY id_candidatura
), candidaturas AS MATERIALIZED (
    SELECT r.*, d.conhecidos > 0 AS com_valor, d.digital, d.publicidade,
           coalesce(d.registros, 0) registros,
           coalesce(d.publicidade_sem_valor, 0) publicidade_sem_valor,
           coalesce(d.digital_sem_valor, 0) digital_sem_valor
    FROM recorte r LEFT JOIN despesas d USING (id_candidatura)
)
SELECT ano, cargo, count(*) candidaturas,
       count(*) FILTER (WHERE com_valor) com_valor, sum(registros) registros,
       count(*) FILTER (WHERE digital > 0) usuarias, sum(digital) digital, sum(publicidade) publicidade,
       sum(publicidade_sem_valor) publicidade_sem_valor, sum(digital_sem_valor) digital_sem_valor,
       count(*) FILTER (WHERE digital < 0) ajustes
       __SQL_ranking__
FROM __SQL_agregacao__
GROUP BY ano, cargo
