# Q9 · Investigação A

A página da Q9 apresenta cabeçalho, recorte global e a primeira seção de Descobrir em sequência. O endereço deixa de usar `q9_tab`. Investigar e Consultar o acervo são etapas futuras.

`QuestionNineShell` mantém o recorte. `useMoneyDistribution` consulta a API, cancela requisições obsoletas e separa os estados de resposta. `moneyDistribution` calcula a perspectiva por R$ 100. `MoneyInvestigation` apresenta a cédula, os cartões, a barra proporcional e a síntese. CSS e React usam as dependências existentes.

O endpoint GET `/api/bdr/q9/despesas` reutiliza a consulta de despesas contratadas e o critério de classificação sugerida. Aceita sigla de partido como filtro opcional e mantém ano, cargo, UF e município. A disponibilidade do ano é verificada em `/api/bdr/q9/opcoes` quando o recorte não retorna publicidade. A lista de anos prevista inclui 2026. A disponibilidade efetiva depende de registros de despesas no esquema e nas seis UFs do acervo. Falhas da API apresentam um estado separado.

Cada grupo elegível da API entra uma vez. Impressos, adesivos e botons, bandeiras, faixas e banners compõem publicidade física. Impulsionamento e mídia paga e produção audiovisual mantêm os respectivos grupos. A veiculação em rádio, TV e imprensa permanece em outras modalidades porque a origem agrega meios diferentes. A publicidade sem modalidade definida aparece separadamente. Despesas cuja natureza publicitária é indeterminada ficam fora do denominador. O detalhe de cada cartão lista os grupos de origem.

O comprimento dos segmentos usa a proporção antes do arredondamento. Os valores em reais e percentuais usam maiores restos para totalizar 100,00. Totais líquidos incompatíveis com a barra recebem aviso. Mediana e alcance exigem agregações próprias por candidatura. A obra usa a perspectiva por R$ 100 nesta etapa.

## Refinamento da cena

`Banknote.jsx` desenha a cédula em SVG, com roseta guilloché, textura, serial e urna. A perspectiva e a iluminação respondem ao cursor por propriedades CSS. A composição mantém a cédula e a barra próximas durante a rolagem em telas amplas e empilha a cena no mobile.

Quando disponíveis, as animações ligadas à rolagem desdobram a barra e deslocam levemente as ilustrações de `ModeIllustration.jsx`. A lista, os valores e a barra ficam acessíveis desde que o recorte carregue, inclusive em navegadores sem suporte à animação de rolagem e com movimento reduzido.

A seleção na lista altera a marcação da barra e um único painel com o valor equivalente, o valor contratado e as categorias padronizadas retornadas pela API. A faixa hachurada conserva a participação da publicidade sem modalidade informada no denominador. A agregação e o cálculo das parcelas seguem a regra descrita acima.

## Auditoria dos filtros eleitorais

O seletor original fazia uma única chamada a `/api/municipios?uf=MA`. O endpoint usa `limit=35` por padrão e o SQL `app_municipios_01.sql` aplica `ORDER BY m.nome LIMIT ?`. A API da v4 devolvia 35 registros, terminando em Bom Lugar, e o frontend renderizava esse array inteiro. Não havia truncamento adicional no React.

O seletor agora usa `GET /api/catalogo/estados/{uf}/municipios`, cujos SQLs `catalogo_municipalities_01.sql` e `catalogo_municipalities_02.sql` paginam e contam diretamente o cadastro territorial. Na v4, a contagem de MA é 217, com 217 IDs distintos verificados entre as páginas. A busca local por nome é insensível a caixa e acentos. O território não depende de gastos, ano ou partido. Um município inválido no endereço é sinalizado como fora da cobertura da UF, enquanto a investigação continua a distinguir ausência de despesas e indisponibilidade do ano.

`GET /api/bdr/q9/partidos-recorte` lista partidos vinculados às candidaturas do ano, cargo, UF e município, sem exigir despesas. A interface pesquisa por nome e sigla e envia a sigla registrada ao endpoint analítico existente. Renomeações, fusões e incorporações não são usadas para agrupar siglas. A fidelidade histórica depende dos nomes e vínculos que a fonte preservou.

Trocar a UF limpa município e partido. Trocar ano ou cargo limpa partido e conserva o município se o novo cargo também for municipal. O componente compartilhado `SearchSelect` permite pesquisar localmente e selecionar com setas, Enter e Escape. A lista usa rolagem interna e os pedidos anteriores são cancelados quando o recorte muda.

O prefixo `q1_` é o contrato de contexto compartilhado entre `App`, `routes.js` e `investigationContext.js`. A Q9 continua a ler e escrever o recorte nesse formato para preservar links e transições existentes. Chaves como `etapa` vêm da navegação compartilhada e `criterio` pode vir da apresentação legada. Esta investigação mantém seu critério explícito, independentemente dessas chaves.

## Cédula proporcional e leitura financeira

A cédula usa a mesma partição da barra de 100%. A posição da faixa é a soma das participações anteriores, e sua largura é calculada antes do arredondamento. Barra e lista compartilham a seleção. A lista mantém os segmentos estreitos acessíveis. A descoberta abaixo da cédula usa o maior valor do recorte e identifica empates. A observação sobre modalidade não informada aparece a partir de 5% do total, um limiar editorial.

A API existente `GET /api/bdr/q9/despesas` usa `repository_resumo_01.sql` para agregar os registros por candidatura e descrição, e o repositório agrupa cada valor elegível uma vez por grupo e categoria padronizada. A composição interna usa `categorias[].valor`, agrega rótulos iguais de grupos distintos e divide pelo valor da modalidade. Duplicatas de grupo e categoria, valores negativos e divergências em centavos impedem a visualização proporcional. Nesses casos, a interface mantém os nomes disponíveis.

As métricas usam `resumo.publicidade`, `resumo.candidaturas` e `resumo.total_campanha` no mesmo recorte. A contagem representa candidaturas distintas com registros publicitários elegíveis. A participação divide a publicidade pelo total contratado declarado com valor numérico, quando a razão é válida. Valores ausentes não têm participação calculada. O endpoint mede despesas contratadas, e a interface não apresenta desembolsos efetivos. Nenhuma consulta nova é necessária.
