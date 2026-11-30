# Questão 9 — inventário e base da reconstrução

Branch de trabalho: `refactor-q9-editorial-shell`. A implementação anterior permanece no histórico da branch de origem `nicole/ajustes-questoes`; os componentes e serviços permanecem no repositório. Alterações preexistentes em `README.md`, `server/.env.example`, `server/core/database.py` e `q9-q10-alteracoes/` não pertencem à refatoração visual.

## Entradas e apresentação anterior

- `src/pages/ResearchPage.jsx`: rota `#page=perguntas&story=9` (também `investigacoes`), anteriormente renderizava `PublicityInvestigation`. O registro `src/features/questions/q09_publicidade` define título, questão original, resumo e destino para campanhas.
- `src/components/exhibition/PublicityInvestigation.jsx`: narrativa, filtros de ano/cargo/UF/município, seleção de candidatura, critério de classificação, resumo de despesas, indicadores, grupos/categorias, nuvem, comparação e seção expansível de classificação, cobertura e registros. `CandidateSearch`, `PublicityCloud`, `PublicityComparison` e `publicityScope.js` são reaproveitáveis, sujeitos à revisão da legibilidade.
- `integrations/bdr/PainelQ9.tsx`, `integrations/bdr/nuvemQ9.ts`, `integrations/bdr/App.tsx`, `src/components/PaineisBDR.jsx`: painel alternativo de publicidade com exploração, evolução, distribuição, ranking, candidatura e exportação; estilos em `src/components/paineis-bdr.css` e `integrations/bdr/painel-q9.css`. Continua acessível pelas entradas legadas de campanhas.
- `src/pages/Adesivaria.jsx` e `src/adesivaria/*`: ranking de materiais, busca e painel de candidatura; compartilham o domínio de despesas classificadas, mas possuem recorte e interface próprios.
- `src/pages/PrestacaoDeContas.jsx`: exploração de despesas por candidatura e registros. `src/data/exhibition.js` liga a pergunta 9 a `campanhas/publicidade`; `src/App.jsx` compõe as rotas de perguntas, campanhas, catálogo e prestação de contas.

## Backend e dados preservados

- `server/app.py`: `/api/analysis/9`, `/api/despesas/resumo-categorias`, `/api/despesas/regras`, `/api/adesivaria`, `/api/adesivaria/candidatura/{candidate_id}`, `/api/candidate-expenses/{candidate_id}`, `/api/municipios` e montagem de `/api/bdr`.
- `server/bdr_paineis/main.py`: `/api/bdr/q9/opcoes`, `/partidos`, `/evolucao`, `/candidatos` e `/despesas`. Parâmetros incluem ano, cargo, UF, ID do município, partido (evolução), critério, ID de candidatura, busca e atualização do cache.
- `server/questions/q09_publicidade/{repository,service,evolution,normalization}.py`: seleção de fontes e recortes, classificação, normalização, resumos e comparação longitudinal. Os 28 arquivos em `server/questions/q09_publicidade/sql` cobrem opções, fontes, normalização, resumo, candidaturas, evolução e materiais da Adesivaria.
- `server/adesivaria.py` e `server/q9_normalizacao/`: recortes e materialização/classificação. `server/core/database.py`, `server/core/sql.py` e `server/questions/shared/` são infraestrutura compartilhada entre questões; a refatoração da interface não os altera.

## Nova navegação e limites desta etapa

`src/pages/QuestionNineShell.jsx` concentra as abas Panorama, Evolução, Estratégias, Território, Adesivaria e Candidaturas. A aba fica no parâmetro `q9_tab` do hash, permitindo link direto e navegação pelo histórico. Ano, cargo, UF, município e partido aparecem em um único bloco e o recorte é guardado no endereço pelos parâmetros `q1_*`. Município aparece apenas para cargo municipal e UF definida. Os atalhos de Adesivaria e catálogo seguem ativos.

Os gráficos, indicadores, nuvens, comparações, ranking e seção expansível da apresentação anterior saíram temporariamente da página de perguntas. Nenhuma métrica substituta foi criada. Cada aba contém uma área vazia explicitamente sinalizada para reconstrução posterior. O painel BDR e as páginas Adesivaria e prestação de contas permanecem operantes nas próprias entradas.

## Riscos e pendências

- A antiga apresentação e o painel BDR ainda coexistem em outras rotas; uma etapa posterior deverá decidir se serão substituídos ou reaproveitados.
- O campo de partido nesta estrutura é uma sigla livre e ainda não possui opções contextuais validadas; antes de ligar uma análise, consultar a disponibilidade real e definir a semântica do filtro para cada serviço.
- Os serviços têm coberturas e parâmetros distintos. É preciso documentar por aba denominadores, valores contratados, normalização das categorias, ausência de registros, comparabilidade temporal e granularidade territorial antes de exibir conclusões.
- O banco MotherDuck pode estar indisponível no ambiente local. Um build estático não valida consultas reais nem a renderização visual em navegador.

## Etapa seguinte: retirada da Adesivaria ativa

A navegação da Q9 contém agora cinco abas, nesta ordem: Panorama, Evolução, Estratégias, Território e Candidaturas. O índice exibido é derivado dessa lista. A seção expansível que montava `Adesivaria.jsx` em `MoneySection.jsx` foi retirada, assim como os atalhos do Atlas, perfil individual, investigação de custo e a ação legada da Q9. Nenhum componente de materiais é renderizado pela rota de campanhas ou pela página de perguntas. `Adesivaria.jsx`, seus componentes auxiliares, SQL, serviços e endpoints permanecem no código-fonte para reaproveitamento.

Links antigos com `page=adesivos` continuam a resolver para `campanhas/publicidade`, que apresenta a Q9 limpa. O parâmetro antigo `q9_tab=adesivaria` é normalizado para `panorama` sem conservar uma aba vazia. A prestação de contas individual usa a rota `campanhas/candidatura` e não foi alterada; o painel BDR conserva seus serviços e entrada independente.
