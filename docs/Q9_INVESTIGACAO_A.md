# Q9 · Investigação A

A página da Q9 apresenta cabeçalho, recorte global e a primeira seção de Descobrir em sequência. O endereço deixa de usar `q9_tab`. Investigar e Consultar o acervo são etapas futuras.

`QuestionNineShell` mantém o recorte. `useMoneyDistribution` consulta a API, cancela requisições obsoletas e separa os estados de resposta. `moneyDistribution` calcula a perspectiva por R$ 100. `MoneyInvestigation` apresenta a cédula, os cartões, a barra proporcional e a síntese. CSS e React usam as dependências existentes.

O endpoint GET `/api/bdr/q9/despesas` reutiliza a consulta de despesas contratadas e o critério de classificação sugerida. Aceita sigla de partido como filtro opcional e mantém ano, cargo, UF e município. A disponibilidade do ano é verificada em `/api/bdr/q9/opcoes` quando o recorte não retorna publicidade. A lista de anos prevista inclui 2026. A disponibilidade efetiva depende de registros de despesas no esquema e nas seis UFs do acervo. Falhas da API apresentam um estado separado.

Cada grupo elegível da API entra uma vez. Impressos, adesivos e botons, bandeiras, faixas e banners compõem publicidade física. Impulsionamento e mídia paga e produção audiovisual mantêm os respectivos grupos. A veiculação em rádio, TV e imprensa permanece em outras modalidades porque a origem agrega meios diferentes. A publicidade sem modalidade definida aparece separadamente. Despesas cuja natureza publicitária é indeterminada ficam fora do denominador. O detalhe de cada cartão lista os grupos de origem.

O comprimento dos segmentos usa a proporção antes do arredondamento. Os valores em reais e percentuais usam maiores restos para totalizar 100,00. Totais líquidos incompatíveis com a barra recebem aviso. Mediana e alcance exigem agregações próprias por candidatura. A obra usa a perspectiva por R$ 100 nesta etapa.
