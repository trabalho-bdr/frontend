# Q09 — Publicidade eleitoral

## Responsabilidade e granularidade

Descrição original de despesa e candidatura; totais e evolução mantêm recortes próprios.

## Método preservado

repository.py consulta; evolution.py compara eleições; normalization.py classifica e gera SQL/CSV para revisão. API /api/bdr/q9/*; adaptadores em bdr_paineis e q9_normalizacao preservam consumidores.

## Ausências, normalização e limites

Classificação é revisável: explícita, ambígua ou não publicitária. Materiais selecionados não equivalem ao total da campanha. O gerador não executa SQL remoto.

## Manutenção

- Serviço: `service.py`; consultas: `sql/`. Consultas comuns ficam em `../shared/sql/`, com referência local para evitar cópias.
- Entrada validada no adaptador HTTP; execução injetada por `ResearchContext`. Valores do usuário usam parâmetros preparados.
- Frontend correspondente: `src/features/questions/q09_publicidade/`.
- Regressão: `tests/test_pesquisa.py`, `tests/test_exploration.py` e testes específicos da API. Q09 também usa os testes de classificação e evolução monetária.
- Retornar método, cobertura e limitações junto aos valores. Não alterar denominadores durante uma mudança visual.

## Reportagem A democracia nas telas

`GET /api/bdr/q9/publicidade-digital`, em `server/bdr_paineis/main.py`, aceita UF, município, partido e critério de classificação. Com ano e cargo, retorna os indicadores e até cinco fichas do recorte. Sem os dois parâmetros, compara os cargos registrados na tabela eleitoral ao longo dos cinco anos. A disponibilidade do ano vem da presença de despesas no acervo. Para um recorte municipal, a comparação mantém o município e indica os cargos incompatíveis.

`digital.py` e `sql/digital_totals.sql` aplicam a normalização da Q9 às categorias das despesas contratadas e agregam por candidatura na fonte. A disponibilidade independe do ano no código. A cobertura parcial reflete candidaturas sem valor informado ou lançamentos publicitários sem valor. Sem despesas no recorte, os indicadores não substituem a ausência por zero. Valores nominais são agregados em centavos e arredondados para exibição no frontend.

- A frequência usa candidaturas com valor digital líquido positivo no numerador e candidaturas com alguma despesa de valor informado no denominador, como na Investigação B.
- A participação financeira divide o valor digital pela publicidade contratada elegível no mesmo recorte. Nas fichas, esse denominador é restrito à própria candidatura.
- A concentração divide a soma de até cinco valores positivos pelo total digital do recorte. Com valores digitais ausentes nos lançamentos ou saldos digitais negativos por candidatura, a concentração fica indisponível. Quando a cobertura das candidaturas é parcial, a leitura limita-se aos registros conhecidos.
- Empates compartilham a posição. O identificador da candidatura estabelece a ordem entre valores iguais e o endpoint informa quantos empatados ficaram fora das cinco fichas. O catálogo fornece retratos oficiais, quando disponíveis. Cada ficha leva à prestação de contas da candidatura.

`tests/test_q9_digital_story.py` executa o SQL em DuckDB com filtros, empates, cobertura parcial, ano indisponível e inclusão de registros de 2026.

Na validação HTTP local com o MotherDuck, o ranking de vereador em 2024 retornou cinco fichas com retratos em cerca de 6 segundos. O calendário sem filtros territoriais retornou 50 células para 10 cargos em cerca de 20 segundos. As células de 2026 estavam indisponíveis. O tempo depende do volume de despesas do recorte e do estado do cache da API.
