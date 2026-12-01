-- Resumo do recorte inteiro (não depende da página): vagas, acertos do "topo de
-- patrimônio", percentil do eleito típico, casos extremos e a faixa do ranking.
, tot AS (
  SELECT COUNT(*) AS total,
         COUNT(*) FILTER (WHERE conhecido) AS conhecidos,
         COUNT(*) FILTER (WHERE eleito) AS eleitos,
         COUNT(*) FILTER (WHERE conhecido AND eleito) AS eleitos_conhecidos
  FROM ranked
),
faixa AS (
  -- até 100 fatias iguais do ranking, da mais rica para a mais pobre
  SELECT LIST({'n': n, 'e': e} ORDER BY b) AS curva
  FROM (
    SELECT CAST(floor((posicao - 1) * LEAST(100, total_conhecidos) / total_conhecidos) AS INTEGER) AS b,
           COUNT(*) AS n, COUNT(*) FILTER (WHERE eleito) AS e
    FROM ranked WHERE conhecido GROUP BY 1
  )
)
SELECT t.total, t.conhecidos, t.eleitos, t.eleitos_conhecidos,
       COUNT(*) FILTER (WHERE r.conhecido AND r.eleito AND r.posicao <= t.eleitos_conhecidos) AS acertos_topo,
       MEDIAN(r.posicao::DOUBLE / r.total_conhecidos) FILTER (WHERE r.conhecido AND r.eleito) AS percentil_mediano_eleito,
       MEDIAN(r.patrimonio) FILTER (WHERE r.conhecido AND r.eleito) AS mediana_eleitos,
       MEDIAN(r.patrimonio) FILTER (WHERE r.conhecido AND NOT r.eleito) AS mediana_nao_eleitos,
       MAX(r.patrimonio) AS patrimonio_maximo,
       (SELECT COUNT(*) FROM people WHERE no_turno1 AND NOT definido) AS sem_resultado,
       (SELECT {'nome': nome_urna, 'patrimonio': patrimonio, 'posicao': posicao, 'uf': uf}
          FROM ranked WHERE conhecido AND eleito ORDER BY patrimonio ASC, posicao DESC LIMIT 1) AS eleito_mais_pobre,
       (SELECT {'nome': nome_urna, 'patrimonio': patrimonio, 'posicao': posicao, 'uf': uf}
          FROM ranked WHERE conhecido AND NOT eleito ORDER BY posicao ASC LIMIT 1) AS rico_nao_eleito,
       (SELECT {'nome': nome_urna, 'patrimonio': patrimonio, 'posicao': posicao, 'uf': uf}
          FROM ranked WHERE conhecido AND eleito ORDER BY posicao ASC LIMIT 1) AS eleito_mais_rico,
       ANY_VALUE(f.curva) AS curva
FROM ranked r CROSS JOIN tot t CROSS JOIN faixa f
GROUP BY t.total, t.conhecidos, t.eleitos, t.eleitos_conhecidos
