# Questão 1 — Limpeza da interface e inventário

## Estado inicial e escopo

A Q1 aparecia como investigação direta e como primeira exploração de Dinheiro e poder. A segunda entrada montava a mesma investigação, mais dois blocos expansíveis com consultas próprias. O índice anunciava uma resposta descritiva. A abertura provisória agora mostra apenas a identificação, o título, a pergunta e o estado de reconstrução. A navegação de Dinheiro e poder continua oferecendo acesso às outras investigações.

A base é `iara/modificar-interface` em `66c7a8a`, alinhada com a referência local `origin/iara/modificar-interface`. O commit `484e7a6`, ponta da Q9, é ancestral dessa base e ainda estava fora de `dev` nas referências locais. A branch `refactor-q1-editorial-shell` preserva as modificações preexistentes em `README.md`, `server/.env.example` e `server/core/database.py`, bem como a pasta não rastreada `q9-q10-alteracoes/`. Esses arquivos estão fora do commit da Q1.

## Rotas e estado

| Entrada | Comportamento |
| --- | --- |
| `#page=investigacoes&q=1` ou `#page=investigacoes&story=1` | Rota direta de `ResearchPage`, com retorno para As dez perguntas |
| `#page=campanhas&story=custo&theme=dinheiro` | Q1 incorporada em `MoneySection`. A seleção padrão em Campanhas também é custo |
| `#page=plenario&story=custo` e `#page=plenario&story=gastos` | Aliases convertidos por `moneyDestination` para a rota temática acima |
| `#page=campanhas&story=candidatura&theme=dinheiro` | Rota independente para lançamentos da campanha, com busca ou `q1_candidaturaId`. O atalho interno da Q1 foi retirado |

`routes.js`, `filterScope.js`, `investigationContext.js` e `App.jsx` conservam o tratamento do hash. O prefixo `q1_` é compartilhado pelo acervo, inclusive Q9 e Q10. Abrange ano, cargo, UF, partido, município, pessoa, candidatura e estado do catálogo. O painel antigo também escrevia `indicador`, `visao` e `perfil` sob esse prefixo e persistia `q1_scope` em `sessionStorage`. A abertura provisória não lê nem escreve esse estado. A normalização da rota e a navegação geral continuam ativas.

## Inventário da interface retirada

| Caminho | Funcionalidades que estavam disponíveis |
| --- | --- |
| `src/pages/ResearchPage.jsx` e `research.css` | Abertura analítica com descoberta dinâmica, suporte geral a pergunta original expansível, ano, cargo, UF, município e partido, seletor de métrica financeira, resumo com cobertura e medianas, gráfico padrão e comparação entre eleições equivalentes, método, fontes e link para IPCA, registros exportáveis e ações para candidatos, partidos, territórios e exploração temática. O componente `PartyHistory` exibia nota e fonte do TSE para siglas com histórico local. `QuestionOneShell.jsx` é montado antes dos hooks de `Question` |
| `src/features/questions/q01_custo_cadeira/` e `components/exhibition/ResearchCharts.jsx` | `definition.js` descreve a entrada, `summary.js` interpreta o resultado, `index.js` habilita mapa e plenário, `Chart.jsx` renderiza a série. O estado do cartão da Q1 passou para Em reconstrução |
| `components/exhibition/ExplorationWorkbench.jsx` | Modos de registros, mapa municipal, comparação de recortes, busca de pessoas e plenário quando elegível. Oferecia seleção e paginação de registros, ficha territorial, fixação de recortes para comparação, seleção por nome como alternativa ao 3D e acesso a fichas. No mapa, o campo financeiro era `valor` |
| `components/questao1/CostInvestigation.jsx` e `questao1.css` | Bloco Aprofundar por estado, partido e perfil. Visões Estado, Município, Partido, Perfil e Evolução. Ranking com inversão e extremos, barras comparativas, seleção de grupo, comparação lado a lado e indicadores complementares expansíveis. Dois conjuntos de agregados sustentavam o destaque e o panorama. O painel detalhava o cálculo, permitia aplicar partido ou município do grupo, abrir o plenário da seleção e seguir para Atlas, Mural ou Fichário |
| `components/Plenario3D.jsx` | Maquete opcional de até 72 pessoas eleitas do recorte, ordenadas por votação, com seleção de assento e abertura da ficha. Cores e detalhes usavam dados de perfil, partido e origem de financiamento. Era uma amostra de visualização |
| `components/exhibition/SpendingStory.jsx`, `SpendingBands.jsx`, `Story.jsx`, `exhibition.css` e `reading.css` | Bloco Gasto e eleição com faixas extremas, diferença de taxas, proveniência, medianas de eleitos e não eleitos, quatro quartis e exportação de registros sob expansão. Links para patrimônio e votos e cadeiras |
| `src/pages/MoneySection.jsx` e `money-section.css` | Hospedava os dois blocos expansíveis e oferecia atalho para lançamentos. Agora monta apenas a abertura da Q1 no conteúdo de custo, dentro da navegação temática |

O principal conteúdo histórico permanece em código, inclusive o caminho legado de `Question` e seus auxiliares compartilhados. `QuestionOneShell.jsx` e `question-one.css` formam uma abertura independente, em fluxo vertical, sem efeitos, estado, filtros ou consultas.

## Serviços, endpoints e consultas SQL

A contagem inclui **17 modelos SQL exclusivos da Q1** e **3 modelos analíticos compartilhados diretamente usados pela interface anterior**, totalizando **20**. As bases, consultas de catálogo e arquivos de dados abaixo são dependências transversais e ficam fora da contagem. Uma execução de endpoint pode usar mais de um modelo ou omitir um deles conforme o recorte.

| Endpoint | Consumidor anterior e SQL |
| --- | --- |
| `/api/pesquisa/1` | `useResearchData` no carregamento e `ExplorationWorkbench` na comparação. `questions/q01_custo_cadeira/service.py::calculate` compõe `candidate_scope` com `service_calculate_01.sql` |
| `/api/pesquisa/1/municipios` | Mapa sob demanda. `service.py::municipalities` usa `questions/shared/repository.py::candidate_municipalities` e `repository_candidate_municipalities_01.sql` |
| `/api/exposicao/gastos` | `SpendingStory` via `useEvidence` e `loadEvidence`. `exhibition.py::spending` usa `exhibition_definitions_05.sql` para as faixas e reaproveita sua CTE com `exhibition_spending_01.sql` para o resumo. `exhibition_spending_02.sql` contém apenas o marcador do SELECT, fora da contagem |
| `/api/questao1/partidos` | Opções do painel por ano, cargo e UF. `questao1_get_partidos_01.sql` |
| `/api/questao1/eleitos` | Plenário do painel e do explorador. Ano, cargo, UF, município, partido, perfil, grupo e limite até 72. `questao1_get_eleitos_01.sql` |
| `/api/questao1/explorar` | Recorte e panorama do painel. Ano, cargo, UF, município, partido, visão, indicador e perfil. `questao1_get_explorar_01.sql` |
| `/api/questao1/overview` | Cliente disponível sem montagem na Q1 auditada. Agregado `01`, série `02`, menor custo por voto de eleito `03`, maior gasto de não eleito `04`, UFs `05`. Parâmetros de ano, cargo, UF e município |
| `/api/questao1/ranking` | Cliente disponível sem montagem na Q1 auditada. Ano, cargo, UF, município, partido, resultado, ordenação, limite e deslocamento. `questao1_get_ranking_01.sql` |
| `/api/questao1/dispersao` | Cliente disponível sem montagem na Q1 auditada. Ano, cargo, UF, município, partido e máximo de pontos. Estatísticas `01` e pontos `02` |
| `/api/questao1/dossie` | Cliente disponível sem montagem na Q1 auditada. Ano, cargo e UF. Partido `01`, UF `02`, comparação de cargos `03`, histograma `04`, pontos `05` |

Os arquivos `questao1_get_*.sql` estão em `server/questions/q01_custo_cadeira/sql/compatibility/`. `server/questao1.py` registra as sete rotas de compatibilidade, consumidas por `src/data/questao1Client.js`. `server/pesquisa.py` encaminha a investigação ao módulo Q1. `useCatalog` consultava `/api/catalogo/opcoes` para eleições, partidos e municípios. A busca de pessoas do explorador consultava `/api/catalogo/pessoas`. `server/refresh_v4_reference.py` também referencia a infraestrutura legada.

As tabelas centrais são `Candidatura` (`gastos_campanha_total`, patrimônio, idade, escolaridade e chaves), `Eleicao` (ano, cargo e tipo), `Resultado_Candidatura` (turno, voto e resultado), `Partido`, `Municipio` e `Candidato` (identidade e perfil na base do catálogo). A Q1 analítica usa a CTE compartilhada `b`, de `catalogo_definitions_01.sql`, por meio de `catalogo.py::BASE` e `candidate_scope`. A base reduz por pessoa, disputa e ano ao último turno observado e resolve resultados antes da agregação. O router de compatibilidade lê o esquema de `pipeline_bdr_der_completo_v4` por `core.sql` e `core.dependencies`. O detalhamento de eleitos usa `load_receipts` e `funding_group` da Q8 para classificar financiamento por sequencial, UF e cargo quando disponível.

## Métricas e regras de negócio

**Definição principal.** `valor = total ÷ eleitos`. O numerador é a soma das despesas declaradas conhecidas de todas as candidaturas do recorte, inclusive as derrotadas. O denominador é a contagem de candidaturas com resultado normalizado `ELEITO`, inclusive eleitos sem gasto conhecido. A unidade é R$ por eleito registrado. A ausência de despesa ou de eleitos pode produzir valor nulo. O cálculo não consulta vagas ofertadas nem comprova posse ou exercício de mandato.

**Despesas dos eleitos.** `apenas_eleitos = gasto_eleitos ÷ eleitos` usa somente as despesas conhecidas dos eleitos no numerador e mantém todos os eleitos registrados no denominador. Logo, com cobertura incompleta, esse valor difere da média dos gastos conhecidos dos eleitos. A mediana usa só eleitos com despesa conhecida. O cálculo consultado usa o agregado `Candidatura.gastos_campanha_total` e não reconcilia lançamentos contratados com pagamentos efetivos. A tela independente de prestação de contas não é fonte desse agregado nesta análise.

| Pergunta e apresentação | Cálculo, unidade e recorte |
| --- | --- |
| Como o custo mudou entre eleições? `Chart.jsx`, resumo e barras de `ResearchPage` | `service_calculate_01` agrega por ano, sem o filtro de ano selecionado, e mantém cargo, território e sigla. Expõe contagem de candidaturas, cobertura de gastos, eleitos, totais e mediana. Inclui gastos finitos e não negativos. `corrigido = valor × fator IPCA`, base dezembro/2024, convenção dezembro a dezembro. Sem fator, valor corrigido nulo |
| Onde o custo difere? Mapa de `ExplorationWorkbench` | Agregado por município no ano, cargo e partido. `valor = despesas conhecidas ÷ eleitos` em `repository_candidate_municipalities_01`. Municípios com dados ausentes permanecem distintos de zero |
| Onde e entre quais grupos o custo difere? `CostInvestigation` | `explorar_01` agrega por UF, município, partido, ano ou perfil. Usa soma de despesas finitas e não negativas ÷ eleitos e mediana de gastos conhecidos dos eleitos. A taxa é 100 × eleitos ÷ resultados definidos na faixa de gasto, incluindo derrotas e suplência no denominador. Exibe contagens, cobertura e condição parcial. A visão UF mantém as seis UFs, a municipal exige UF e vereador, e a evolução compara dois anos da mesma classe de eleição |
| Quem gasta mais se elege mais? `SpendingStory` e `SpendingBands` | Candidaturas com gasto não negativo e resultado definido, primeiro turno. Quatro grupos por ordenação de gasto, nominal. Taxa = 100 × eleitos ÷ candidaturas da faixa. Diferença entre taxas extremas em pontos percentuais. Medianas de despesa por resultado. Ano, cargo, UF e possível contexto herdado de partido e município |
| Quais pessoas estão por trás dos números? Dois plenários | Lista nominal de eleitos por votação, limitada a 72. `eleitos_01` traz despesa e votos individuais e atributos usados nas fichas e agrupamentos. O limite cenográfico nunca entra no denominador da métrica agregada |
| Qual o panorama nominal? API `overview` | Soma declarada ÷ eleitos e cobertura, distinção de zero e positivo, medianas de gasto e votos por resultado, mediana de despesa por voto em pares positivos, extremos por candidato, quociente entre medianas positivas e variação temporal 100 × (novo − antigo) ÷ antigo. Retorna até três descobertas. Unidade por ano, UF ou recorte consultado, conforme o bloco |
| Quem mais gastou, recebeu votos ou teve maior despesa por voto? API `ranking` | Ranking paginado por candidatura e resultado definido. Custo individual por voto = despesa ÷ votos nominais. Ordenar pelo quociente exige despesa e votação positivas. Ordenações alternativas usam gasto ou votos decrescentes |
| Como despesa e votos se associam? API `dispersao` | Pearson em escala log10 e linear sobre pares positivos, R² do coeficiente logarítmico, medianas e contagens de exclusão. Pontos limitados por cotas de resultado. A associação é descritiva |
| Como se distribui o gasto por partido, UF e cargo? API `dossie` | Total e total ÷ eleitos, mínimo positivo, quartis e mediana positivos, máximo e maior gasto dos derrotados/suplentes. Comparação estadual × federal por sigla no ano geral, com 2022 como referência se municipal. Histograma de sete faixas específicas do cargo, percentual = eleitos da faixa ÷ soma das faixas. Também entrega pontos de despesa e votação |

### Filtros e cobertura

- A interface compartilhada oferecia ano, cargo, UF, partido e município para cargos tratados como municipais. As opções dependiam do catálogo. O agregado histórico remove a restrição de ano e pode incluir anos anteriores a 2018 se presentes na base e no recorte.
- O painel dedicado oferece vereadores em 2020/2024 e deputados estaduais e federais em 2018/2022, com CE, MA, MS, RJ, RN e RS. Perfis incluem escolaridade, idades abaixo de 30, 30–44, 45–59 e 60+, patrimônio em faixas de zero, até R$ 100 mil, até R$ 1 milhão e acima, e gastos em faixas de zero, até R$ 10 mil, até R$ 100 mil e acima. A ausência tem grupo próprio.
- O router legado também aceita Presidente em 2018/2022, limpando UF e município nesse caso. `explorar` rejeita o cargo e `eleitos` e `partidos` retornam listas vazias. Algumas consultas legadas sem UF não impõem em SQL a lista das seis UFs, portanto a extensão real depende do conteúdo da tabela. O painel e `explorar` impõem a cobertura explicitamente.
- Despesas ausentes, negativas e não finitas exigem tratamento consistente. A série principal e `explorar` filtram valores finitos e não negativos. Vários agregados de compatibilidade somam o campo bruto. As consultas legadas que juntam resultados diretamente não adotam a mesma deduplicação da base principal. A descrição de primeiro turno em `explorar` não é acompanhada de filtro explícito de turno no SQL auditado. Candidaturas registradas, eleitos, vagas disponíveis e vagas exercidas representam denominadores diferentes.

### Auditoria de 2026

O estado informado para o MotherDuck ainda é sem dados de 2026. A CTE do cálculo principal é parametrizável e agrupa por qualquer ano recebido, mas a Q1 usa `catalog_base()` com teto padrão 2024. As opções comuns também têm teto 2024 e `catalogo.filters` rejeita ano explícito acima de 2024. As bases longitudinais parametrizadas para 2026 atendem trajetórias e constituem um caminho distinto. A normalização compartilhada de anos e os recortes do painel legado, `ANOS_VALIDOS`, `overview`, `explorar`, `dossie` e `exhibition.election` têm pares fixos. O IPCA também depende de um fator disponível em `server/data/ipca.json`. A abertura provisória independe de ano.

## Infraestrutura e dependências preservadas

Foram preservados os endpoints, SQL, serviços, testes, fixtures, estilos legados, transformações, módulos de contexto e funções do catálogo. Q2, Q8 e Q9 continuam acessíveis pela navegação temática. Permanecem compartilhados Recharts, React Three Fiber, Three.js, o mapa, o cliente HTTP, os componentes de evidência, os filtros de catálogo e as rotas para perfis, Atlas, legendas, territórios, plenário proporcional e lançamentos. A Q9 também escreve parâmetros `q1_` e a Q10 tem seu fluxo longitudinal próprio.

## Riscos e pendências

Para reaproveitar as análises, conferir coortes, etapas da despesa, turnos, qualidade do vínculo de resultados, cobertura por cargo/UF/ano e o tratamento de suplência e ausência. Validar se os agregados brutos e deduplicados convergem no mesmo recorte antes de reuni-los em uma narrativa. Para 2026, confirmar ingestão, escopo, IPCA e elegibilidade dos cargos e ajustar a configuração em conjunto com testes de fronteira, preservando as regras compartilhadas de outras investigações. O banco de produção não foi consultado para conferir cobertura ou reconciliar as etapas da despesa.

## Validação

- Build de produção com `npm.cmd run build`. Concluído com avisos do Vite sobre divisão de módulos e tamanho de chunks.
- Suíte de frontend com `npm.cmd test`. Os 145 testes passaram, incluindo rotas, contexto, Q1, Q9 e trajetórias.
- Suíte de API com `unittest discover -s tests -p 'test_*.py'`. Os 200 testes passaram com as dependências de teste em pasta temporária e com token e URL de compartilhamento do MotherDuck vazios apenas no processo de teste. A primeira execução com a URL local ativa falhou em dois testes de conexão simulada que esperavam o caminho padrão.
- Edge headless com o build de produção. Foram abertas a rota direta, Dinheiro e poder e o alias de Plenário. As três exibiram a abertura sem os filtros, detalhes, gráficos e ações legados e sem requisições para `/api/`. Foi conferido o retorno ao índice, a navegação de Dinheiro e poder para a Q9 e a montagem das rotas Q2 e Q10. As páginas com dados foram verificadas quanto à montagem, com foco na navegação local.
