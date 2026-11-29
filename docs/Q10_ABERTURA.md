# Q10 · Uma vida nas urnas

A abertura editorial entra nas rotas da Questão 10 pelo `ResearchPage.jsx`. As análises, filtros e ferramentas de pesquisa de trajetórias vêm depois da abertura.

- `ElectoralHero.jsx` apresenta a abertura, os três indicadores e o fichário. O resultado de `/api/pesquisa/10` fornece o número de pessoas identificadas e os anos mínimo e máximo observados no recorte. 2002–2026 indica apenas o período previsto.
- `ElectoralCard.jsx` usa o retrato oficial do catálogo quando disponível e as iniciais como alternativa. As fichas vêm de `/api/catalogo/pessoas`, ordenadas pelos registros mais antigos no recorte e limitadas a três pessoas. São exemplos editoriais, sem pretensão de representatividade. Os dados detalhados de cada ficha consideram o histórico registrado da pessoa.
- `heroData.js` conta anos eleitorais distintos. Participação única significa um ano observado, retorno indica um intervalo superior a quatro anos e sequência indica mais de um ano sem intervalo superior a quatro anos. O primeiro e o último registro não equivalem à estreia e ao encerramento de uma carreira. Vitórias registradas não provam exercício de mandato.
- `electoral-hero.css` empilha as colunas em telas estreitas. O cartão em primeiro plano tem flutuação breve e inclinação no cursor. A preferência por movimento reduzido desativa os efeitos. Botões permitem trocar fichas por toque ou teclado e abrir o perfil já existente.

Sem resposta da API, a interface mostra indisponibilidade ou permite repetir a consulta das fichas. Não há dados simulados nem consulta ou dependência nova no backend.

Na v4, o recorte de vereador em Fortaleza retornou 4.435 pessoas com registros de 2002 a 2024. O catálogo retornou três fichas, duas com URL de retrato oficial. O build e 138 testes JavaScript passaram. A ferramenta de navegação estava indisponível, portanto a inspeção visual ficou pendente.
