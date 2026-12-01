# Guia do banco local `pipeline_bdr_brasil.duckdb`

Este guia é para quem vai escrever consultas SQL no banco local das eleições brasileiras. Ele descreve conexão, tabelas, colunas, ligações, armadilhas e exemplos. Os dados não fazem parte do repositório: o arquivo `.duckdb` é distribuído à parte.

Atualizado em 01/12/2026.

## 1. Visão geral

O arquivo reúne as eleições de 2002 a 2026 num único banco DuckDB: candidaturas, resultados, votos por partido e município, receitas, despesas, eleitorado e indicadores municipais.

| Item | Cobertura |
| --- | --- |
| Anos | 2002 a 2026, a cada 2 anos |
| Eleições gerais | 2002, 2006, 2010, 2014, 2018, 2022, 2026: presidente, governador, senador, deputados federal, estadual e distrital |
| Eleições municipais | 2004, 2008, 2012, 2016, 2020, 2024: prefeito, vice-prefeito, vereador |
| Território | 27 UFs e 5.571 municípios; presidente usa a UF `BR` |
| Objetos | 18 tabelas e 10 views prontas (`VW_*`) |
| Maiores tabelas | Perfil_Eleitorado (14,8 mi linhas), Despesa_Candidatura (7,2 mi), Receita_Candidatura (4,3 mi), Votos_Partido_Municipio (3,6 mi), Candidatura (3,0 mi) |

Abra sempre em modo somente leitura. O arquivo é a fonte de várias aplicações, e uma escrita acidental altera os dados de todos.

## 2. Como conectar

Qualquer cliente DuckDB 1.x abre o arquivo. Troque o caminho dos exemplos pelo local do arquivo na sua máquina.

**Python** (`pip install duckdb`):

```python
import duckdb

con = duckdb.connect(r"C:\entrega_bdr\pipeline_bdr_brasil.duckdb", read_only=True)
df = con.execute("SELECT * FROM Cargo").df()   # .df() exige pandas; .fetchall() não
```

Passe valores como parâmetros (`?` ou `$nome`), nunca concatenando texto na SQL:

```python
con.execute("SELECT * FROM Municipio WHERE uf = $uf", {"uf": "CE"}).fetchall()
```

**Linha de comando** (binário `duckdb`):

```
duckdb -readonly C:\entrega_bdr\pipeline_bdr_brasil.duckdb
```

**DBeaver ou outro cliente gráfico:** crie uma conexão DuckDB apontando para o arquivo e marque *Read-only*.

**Neste projeto:** o backend lê o caminho da variável `LOCAL_DUCKDB_PATH` em `server/.env`.

Para explorar a estrutura direto no banco: `SHOW TABLES;`, `DESCRIBE Candidatura;` e `SELECT * FROM duckdb_constraints();` (chaves primárias e estrangeiras).

## 3. Mapa das tabelas

`Candidatura` é o centro: quase toda consulta passa por ela. Todas as ligações usam colunas de mesmo nome, então `JOIN ... USING (id_...)` funciona em todas.

```mermaid
erDiagram
    Candidato ||--o{ Candidatura : id_candidato
    Eleicao ||--o{ Candidatura : id_eleicao
    Cargo ||--o{ Candidatura : id_cargo
    Partido ||--o{ Candidatura : id_partido
    Municipio ||--o{ Candidatura : id_municipio
    Estado ||--o{ Municipio : uf
    Partido ||--o| Orientacao_Partidaria : id_partido
    Candidatura ||--|| Resultado_Candidatura : id_candidatura
    Candidatura ||--o{ Receita_Candidatura : id_candidatura
    Candidatura ||--o{ Despesa_Candidatura : id_candidatura
    Candidato ||--o| Foto_Candidato : id_candidato
    Eleicao ||--o{ Votos_Partido_Municipio : id_eleicao
    Partido ||--o{ Votos_Partido_Municipio : id_partido
    Municipio ||--o{ Votos_Partido_Municipio : id_municipio
    Eleicao ||--o{ Participacao_Eleitoral : id_eleicao
    Municipio ||--o{ Participacao_Eleitoral : id_municipio
    Municipio ||--o{ Perfil_Eleitorado : id_municipio
    Municipio ||--o{ Indicadores_Municipio : id_municipio
```

`Votos_Partido_Municipio` e `Participacao_Eleitoral` também têm `id_cargo` e se ligam a Eleicao, Cargo, Partido e Municipio sem passar por Candidatura.

## 4. Dicionário de colunas

Todos os identificadores (`id_*`) são texto (VARCHAR), exceto `id_cargo` (inteiro). Valores em reais são DECIMAL(18,2), nominais (sem correção pela inflação).

### Pessoas e candidaturas

| Tabela | Coluna | Significado |
| --- | --- | --- |
| Candidato | id_candidato | Pessoa (chave). Uma pessoa tem várias candidaturas ao longo dos anos |
| Candidato | nome, data_nascimento, uf_nascimento | Dados civis |
| Candidato | genero | MASCULINO, FEMININO, NÃO DIVULGÁVEL, NÃO INFORMADO |
| Candidato | raca | Cor/raça declarada |
| Candidato | metodo_identificacao | Como a pessoa foi unificada entre anos: CPF, NOME_NASCIMENTO ou CANDIDATURA (sem ligação) |
| Candidatura | id_candidatura | Uma candidatura numa eleição e turno (chave) |
| Candidatura | id_candidato, id_eleicao, id_cargo, id_partido, id_municipio | Ligações; `id_municipio` só vale para cargos municipais |
| Candidatura | uf | UF da disputa; `BR` para presidente |
| Candidatura | sequencial | Número da candidatura no TSE; repete-se no 1º e no 2º turno |
| Candidatura | numero_urna, nome_urna | Número e nome na urna |
| Candidatura | idade, escolaridade, ocupacao | Na data da eleição |
| Candidatura | situacao_registro, reeleicao | Situação do registro; se concorria à reeleição |
| Candidatura | patrimonio | Bens declarados; só na linha do 1º turno; ausente antes de 2006 |
| Resultado_Candidatura | id_candidatura | Uma linha por candidatura (chave) |
| Resultado_Candidatura | votos, percentual_votos, colocacao | Votos nominais |
| Resultado_Candidatura | situacao | Texto do TSE: ELEITO, ELEITO POR QP, ELEITO POR MÉDIA, SUPLENTE, NÃO ELEITO, 2º TURNO, MÉDIA, registros negados etc. |
| Resultado_Candidatura | eleito | Booleano pronto: use este em vez de interpretar `situacao` |
| Foto_Candidato | id_candidato, id_candidatura, imagem | Foto (BLOB) e metadados; evite `SELECT *` (pesado) |

### Eleições e cadastros

| Tabela | Coluna | Significado |
| --- | --- | --- |
| Eleicao | id_eleicao | Uma eleição por ano, tipo e turno (chave); não tem cargo |
| Eleicao | ano, turno, data | turno = 1 ou 2 |
| Eleicao | tipo_eleicao | Eleição Ordinária, Eleição Extraordinária, Eleição Suplementar (grafias variam em maiúsculas) |
| Eleicao | cd_eleicao, descricao | Código e nome do TSE; o 2º turno tem outro código |
| Cargo | id_cargo, nome | 1 Presidente, 2 Vice-Presidente, 3 Governador, 4 Vice-Governador, 5 Senador, 6 Deputado Federal, 7 Deputado Estadual, 8 Deputado Distrital, 9 e 10 Suplentes de Senador, 11 Prefeito, 12 Vice-Prefeito, 13 Vereador, 25 Conselheiro Distrital |
| Cargo | esfera, poder, sistema | FEDERAL/ESTADUAL/MUNICIPAL; EXECUTIVO/LEGISLATIVO; MAJORITARIO/PROPORCIONAL |
| Partido | id_partido, numero, sigla, nome | 78 partidos, inclusive extintos |
| Orientacao_Partidaria | id_partido, eixo | ESQUERDA, CENTRO-ESQUERDA, CENTRO, CENTRO-DIREITA, DIREITA; só 24 siglas atuais |
| Estado | uf, nome, regiao, codigo_ibge | 27 UFs + `BR` (Brasil) + `ZZ` (exterior) |
| Municipio | id_municipio, cod_tse, nome, uf, regiao | `id_municipio` = código IBGE de 7 dígitos |

### Votos, eleitorado e território

| Tabela | Coluna | Significado |
| --- | --- | --- |
| Votos_Partido_Municipio | id_eleicao, id_cargo, id_partido, id_municipio | Chave composta |
| Votos_Partido_Municipio | votos_nominais, votos_legenda | Votos do partido no município |
| Participacao_Eleitoral | id_eleicao, id_cargo, id_municipio | Chave composta |
| Participacao_Eleitoral | eleitorado_apto, comparecimento, abstencoes, votos_brancos, votos_nulos, taxa_abstencao | Por município, cargo e turno |
| Perfil_Eleitorado | id_municipio, ano, genero, faixa_etaria, escolaridade | Chave composta; anos 2002 a 2026 |
| Perfil_Eleitorado | idade_minima, eleitores | Eleitores aptos por perfil |
| Indicadores_Municipio | id_municipio, ano_referencia | Chave composta; referências de 1991 a 2026 (27 anos, não todos) |
| Indicadores_Municipio | populacao, pib, pib_per_capita, idhm | Indicadores do IBGE/PNUD; nem todo ano tem todos |

### Dinheiro de campanha

| Tabela | Coluna | Significado |
| --- | --- | --- |
| Receita_Candidatura | id_receita, id_candidatura | Uma linha por receita declarada |
| Receita_Candidatura | origem_receita, fonte_recurso | Texto do TSE (recursos próprios, pessoas físicas, partido etc.; grafias variam) |
| Receita_Candidatura | tipo_financiamento | PUBLICO, PRIVADO ou NAO_INFORMADO |
| Receita_Candidatura | valor | Reais |
| Despesa_Candidatura | id_despesa, id_candidatura | Uma linha por despesa declarada |
| Despesa_Candidatura | tipo_despesa | Categoria do TSE (cerca de 70 valores distintos) |
| Despesa_Candidatura | publicidade | Booleano: a categoria é de publicidade/propaganda |
| Despesa_Candidatura | valor | Reais; pode ser negativo (estorno) |

### Views prontas (`VW_*`)

São atalhos já agregados. Confira a definição antes de usar numa análise: `SELECT sql FROM duckdb_views() WHERE view_name = 'VW_...'`.

| View | Grão (uma linha por) |
| --- | --- |
| VW_Desempenho_Candidatura | candidatura, com partido, cargo, votos, eleito, receitas e despesas somadas |
| VW_Trajetoria_Candidato | pessoa: primeira e última eleição, disputas, vitórias, retornos, partidos |
| VW_Candidaturas_UF | ano × UF × cargo: candidaturas, eleitos, receitas, despesas, patrimônio |
| VW_Custo_Por_Cadeira | ano × UF × cargo × partido: cadeiras, despesa, custo por cadeira |
| VW_Votos_Partido_UF | ano × turno × UF × cargo × partido: votos e participação |
| VW_Votos_Legenda | ano × turno × UF × cargo × partido: votos nominais × legenda |
| VW_Orientacao_UF / VW_Orientacao_Municipio | ano × turno × território × cargo × eixo: votos e participação |
| VW_Participacao_UF | ano × turno × UF × cargo: comparecimento e abstenção |
| VW_Indicadores_UF | UF × ano de referência: população, PIB, IDHM médio |

## 5. Regras e armadilhas

A maioria dos erros de contagem vem de cinco pontos: turno, tipo de eleição, cargo, eleito no 2º turno e valores ausentes.

1. **Filtre o tipo de eleição.** Para eleições regulares use `tipo_eleicao ILIKE '%ordin%' AND tipo_eleicao NOT ILIKE '%extraordin%'`. Só `ILIKE '%ordin%'` também pega as extraordinárias (municípios com eleição refeita) e duplica prefeitos. Suplementares (`'%suplementar%'`) são eleições refeitas fora do calendário.
2. **Escolha o turno.** `Eleicao` tem uma linha por turno. Contagens de candidaturas, patrimônio e dinheiro usam `turno = 1`; sem esse filtro, quem foi ao 2º turno conta duas vezes.
3. **O cargo fica nos fatos, não na eleição.** `Eleicao` não tem cargo: ele está em `Candidatura.id_cargo`, `Votos_Partido_Municipio.id_cargo` e `Participacao_Eleitoral.id_cargo`.
4. **Eleito no 2º turno.** O 2º turno é outra eleição (outro `id_eleicao` e `cd_eleicao`) e outra linha de `Candidatura`. Para saber se uma candidatura do 1º turno venceu, ligue as duas por `(id_candidato, sequencial, ano)` e use `BOOL_OR(eleito)` (exemplo 1).
5. **Presidente usa UF `BR`.** Filtros por UF excluem o presidente; para incluí-lo, trate `uf = 'BR'` à parte.
6. **Ausente não é zero.** `patrimonio` nulo = não declarado; candidatura sem linha em `Receita_Candidatura`/`Despesa_Candidatura` = sem declaração. Use `LEFT JOIN` e não converta nulo em 0 em médias.
7. **Some antes de juntar.** Uma candidatura tem muitas receitas e despesas. Agregue cada uma por `id_candidatura` numa CTE e só depois junte, ou os valores se multiplicam.
8. **Textos do TSE variam.** `tipo_eleicao`, `situacao`, `origem_receita` e nomes de cargo aparecem com maiúsculas, acentos e grafias diferentes. Compare com `ILIKE` ou `upper(strip_accents(...))`.
9. **Vereador e prefeito precisam de município.** Agrupe por `id_municipio` nesses cargos; nos demais, `id_municipio` é vazio.
10. **Tabelas grandes.** Filtre ano e cargo cedo; leia `Despesa_Candidatura` e `Receita_Candidatura` só para os `id_candidatura` do recorte (`SEMI JOIN` ou CTE).

## 6. Consultas de exemplo

As seis consultas foram testadas no arquivo e rodam em menos de 2 segundos.

**1. Prefeitos eleitos por partido em 2024, incluindo quem venceu no 2º turno**

```sql
WITH c1 AS (
  SELECT c.id_candidato, c.sequencial, c.id_partido, e.ano
  FROM Candidatura c JOIN Eleicao e USING (id_eleicao)
  WHERE e.ano = 2024 AND e.turno = 1 AND c.id_cargo = 11
    AND e.tipo_eleicao ILIKE '%ordin%' AND e.tipo_eleicao NOT ILIKE '%extraordin%'
),
venceu AS (
  SELECT c.id_candidato, c.sequencial, e.ano, BOOL_OR(r.eleito) AS eleito
  FROM Candidatura c JOIN Eleicao e USING (id_eleicao)
  JOIN Resultado_Candidatura r USING (id_candidatura)
  WHERE e.ano = 2024 AND c.id_cargo = 11
    AND e.tipo_eleicao ILIKE '%ordin%' AND e.tipo_eleicao NOT ILIKE '%extraordin%'
  GROUP BY ALL
)
SELECT p.sigla, COUNT(*) AS prefeitos
FROM c1 JOIN venceu v USING (id_candidato, sequencial, ano)
JOIN Partido p USING (id_partido)
WHERE v.eleito
GROUP BY p.sigla ORDER BY prefeitos DESC;
```

**2. Dinheiro público e privado por cargo em 2022**

```sql
WITH cand AS (
  SELECT c.id_candidatura, g.nome AS cargo
  FROM Candidatura c JOIN Eleicao e USING (id_eleicao) JOIN Cargo g USING (id_cargo)
  WHERE e.ano = 2022 AND e.turno = 1
    AND e.tipo_eleicao ILIKE '%ordin%' AND e.tipo_eleicao NOT ILIKE '%extraordin%'
)
SELECT cand.cargo,
       SUM(r.valor) FILTER (WHERE r.tipo_financiamento = 'PUBLICO') AS publico,
       SUM(r.valor) FILTER (WHERE r.tipo_financiamento = 'PRIVADO') AS privado
FROM Receita_Candidatura r JOIN cand USING (id_candidatura)
GROUP BY cand.cargo ORDER BY publico DESC;
```

**3. Parcela de mulheres entre candidaturas e eleitos a vereador, por ano**

```sql
SELECT e.ano,
       AVG((p.genero = 'FEMININO')::INT) AS parcela_candidaturas,
       AVG((p.genero = 'FEMININO')::INT) FILTER (WHERE r.eleito) AS parcela_eleitos
FROM Candidatura c
JOIN Eleicao e USING (id_eleicao)
JOIN Candidato p USING (id_candidato)
JOIN Resultado_Candidatura r USING (id_candidatura)
WHERE c.id_cargo = 13 AND e.turno = 1
  AND e.tipo_eleicao ILIKE '%ordin%' AND e.tipo_eleicao NOT ILIKE '%extraordin%'
  AND p.genero IN ('FEMININO', 'MASCULINO')
GROUP BY e.ano ORDER BY e.ano;
```

**4. Votos para prefeito por eixo político em cada UF (2024)**

```sql
SELECT m.uf, COALESCE(o.eixo, 'SEM CLASSIFICACAO') AS eixo,
       SUM(v.votos_nominais + v.votos_legenda) AS votos
FROM Votos_Partido_Municipio v
JOIN Eleicao e USING (id_eleicao)
JOIN Municipio m USING (id_municipio)
LEFT JOIN Orientacao_Partidaria o USING (id_partido)
WHERE e.ano = 2024 AND e.turno = 1 AND v.id_cargo = 11
  AND e.tipo_eleicao ILIKE '%ordin%' AND e.tipo_eleicao NOT ILIKE '%extraordin%'
GROUP BY ALL ORDER BY m.uf, votos DESC;
```

**5. Gasto com publicidade nas campanhas a deputado federal, por ano**

```sql
WITH cand AS (
  SELECT c.id_candidatura, e.ano
  FROM Candidatura c JOIN Eleicao e USING (id_eleicao)
  WHERE c.id_cargo = 6 AND e.turno = 1
    AND e.tipo_eleicao ILIKE '%ordin%' AND e.tipo_eleicao NOT ILIKE '%extraordin%'
)
SELECT cand.ano,
       SUM(d.valor) AS despesa_total,
       SUM(d.valor) FILTER (WHERE d.publicidade) AS publicidade
FROM Despesa_Candidatura d JOIN cand USING (id_candidatura)
GROUP BY cand.ano ORDER BY cand.ano;
```

**6. Abstenção para prefeito por porte do município (2024)**

```sql
WITH pop AS (  -- população mais recente de cada município
  SELECT id_municipio, populacao FROM Indicadores_Municipio
  QUALIFY ROW_NUMBER() OVER (PARTITION BY id_municipio ORDER BY ano_referencia DESC) = 1
)
SELECT CASE WHEN pop.populacao < 20000 THEN '1 até 20 mil'
            WHEN pop.populacao < 100000 THEN '2 20 a 100 mil'
            WHEN pop.populacao < 500000 THEN '3 100 a 500 mil'
            ELSE '4 mais de 500 mil' END AS porte,
       SUM(p.abstencoes) / SUM(p.eleitorado_apto) AS taxa_abstencao
FROM Participacao_Eleitoral p
JOIN Eleicao e USING (id_eleicao)
JOIN pop USING (id_municipio)
WHERE e.ano = 2024 AND e.turno = 1 AND p.id_cargo = 11
  AND e.tipo_eleicao ILIKE '%ordin%' AND e.tipo_eleicao NOT ILIKE '%extraordin%'
GROUP BY 1 ORDER BY 1;
```

## 7. Lacunas conhecidas

Estas faltas estão no próprio arquivo; uma consulta correta vai mostrá-las como vazio ou zero.

| Lacuna | Efeito numa consulta |
| --- | --- |
| Receitas de 2002 são todas `NAO_INFORMADO` | Não há como separar dinheiro público e privado em 2002 |
| Patrimônio só a partir de 2006 (gerais) e 2008 (municipais) | `patrimonio` nulo em 2002 e 2004 |
| Presidente 2006 sem eleito marcado | `eleito` falso para todos os candidatos de 2006 |
| 22 municípios sem votos nominais de vereador nem situação em 2024 (GO 8, MA 7, PA 4, MT, PI e SE 1 cada) | Esses municípios não têm eleitos a vereador em 2024 |
| Brasília (DF) não tem prefeito nem vereadores; Fernando de Noronha (PE) não tem eleição municipal | Sem dados municipais para os dois |
| Municípios criados depois de 2004 | Sem dados nas eleições anteriores à criação |
| `Orientacao_Partidaria` cobre 24 siglas atuais | Partidos extintos ou fundidos ficam sem eixo; trate como "sem classificação" |
| `Indicadores_Municipio` não tem todos os anos para todos os indicadores | Use o ano de referência mais recente disponível (exemplo 6) |
| 2026 inclui os resultados já carregados no arquivo | Confira a data de atualização antes de tratar 2026 como final |
