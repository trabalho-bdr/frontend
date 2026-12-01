# Q05 — Votos de legenda

## Responsabilidade e granularidade

Partido, município e eleição proporcional no primeiro turno.

## Método preservado

Votos de legenda divididos por votos nominais mais votos de legenda, com contagens completas e eleições equivalentes. Histórico de nomes é opcional.

## Apresentação narrativa

No modo local (`LOCAL_DUCKDB_PATH`), `LegendaLocal.jsx` consulta as rotas `/api/legenda-investigacao/local/*`. Os filtros de cargo, ano, UF, município da votação e partido vêm das tabelas originais do DuckDB, sem calendário fixo nem recorte de seis UFs. Todos os cargos cadastrados aparecem; cargos sem contagens próprias ficam desabilitados e identificados. Majoritários e cargos sem sistema proporcional exibem as contagens registradas com a indicação de que voto de legenda não é aplicável.

O modo local reutiliza os componentes visuais originais de `LegendaRelato.jsx`: cartões de panorama, mural de adesivos por UF, cartela de partidos e plenário com fotos e destaque individual. O gráfico “Nome e legenda: a composição da votação” permanece na série histórica. `panorama`, `historico-estados` e `historico_partidos` fornecem os dados desses componentes sem limitar o calendário. A seleção de ano define o fim das comparações dos adesivos; no primeiro ano há contagem, sem inventar um par anterior. A série do gráfico mantém todos os anos do recorte.

O ano seleciona os totais, as distribuições e os eleitos; a série conserva o restante do recorte e mostra todos os anos disponíveis. Município delimita votos; cadeiras de deputados/senadores continuam estaduais e a eleição presidencial usa a chapa nacional BR no último turno observado. Para vereadores e prefeitos, é necessário escolher um município para consultar os eleitos. A consulta de eleitos é única, sem uma requisição por UF; o plenário admite a bancada nacional sem sobrepor os assentos. Fotos são lidas diretamente da tabela local e servidas pela rota própria.

As somas são calculadas antes da divisão. Células incompletas não recebem percentual, ausência não é zero e suplementares/extraordinárias e segundo turno são excluídos dos totais de votos. Os identificadores originais de partido (por exemplo, `13-PT`) são parâmetros preparados. Reinicie a API após atualizar o arquivo para invalidar o cache. Sem configuração local, a página anterior é preservada.

`LegendaStory.jsx` apresenta primeiro o panorama dos três cargos, sem UF pré-selecionada. A exploração usa `serie-local` para votos por partido no estado ou município, e `crescimento` para comparar a participação de uma mesma sigla entre eleições nos seis estados. Esta comparação permanece estadual quando um município está selecionado. A rota `disputa` continua estadual para deputados e exige município para vereador; as fotos reutilizam os retratos oficiais validados do catálogo. Nenhum snapshot do protótipo substitui consultas indisponíveis.

Os pontos representam 1% dos votos válidos e admitem preenchimento parcial. A direção do gráfico estadual representa ganho ou perda de participação dentro do partido, não crescimento da votação total. Adesivos mostram até três eleitos do recorte e não atribuem causalidade individual aos votos de legenda.

## Ausências, normalização e limites

Sigla original preservada. Fusões e incorporações não são tratadas como simples renomeações. Não deduzir cadeiras diretamente da proporção.

## Manutenção

- Serviço: `service.py`; consultas: `sql/`. Consultas comuns ficam em `../shared/sql/`, com referência local para evitar cópias.
- Entrada validada no adaptador HTTP; execução injetada por `ResearchContext`. Valores do usuário usam parâmetros preparados.
- Frontend correspondente: `src/features/questions/q05_votos_legenda/`.
- Regressão: `tests/test_pesquisa.py`, `tests/test_exploration.py` e testes específicos da API. Q09 também usa os testes de classificação e evolução monetária.
- Retornar método, cobertura e limitações junto aos valores. Não alterar denominadores durante uma mudança visual.
