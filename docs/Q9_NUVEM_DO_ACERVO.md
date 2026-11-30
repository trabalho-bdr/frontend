# Q9 · Nuvem documental

A nuvem de `iara/modificar-interface` (`PublicityCloud.jsx`, `publicityCloud.js` e `publicity-cloud.css`) recebia categorias padronizadas de `/api/bdr/q9/despesas`. A seção documental reaproveita seu empacotamento SVG medido em Canvas, tipografia, escala por raiz quadrada e mapa de calor. Tamanho e cor indicam a métrica escolhida. O layout não muda ao selecionar um termo. A tabela e os lançamentos usam os dados da seção documental.

## Fonte, classificação e texto

`GET /api/bdr/q9/expressoes` usa as tabelas e filtros da Q9. `cloud_scope.sql` usa semijoin das candidaturas com a eleição e um registro por `id_despesa`, pois a unidade é o lançamento. Se houver registros conflitantes com o mesmo ID, a escolha ordena por candidatura, descrição e valor decrescente. Identificadores ausentes ficam fora. A fonte textual é `Despesa_Candidatura.categoria`, o rótulo original que a v4 apresenta nos lançamentos. Não é uma transcrição de nota fiscal nem necessariamente a descrição integral do fornecedor. O texto do lançamento é preservado, e a nuvem usa as classificações sugeridas da Q9.

`cloud_text.py` normaliza caixa, espaços e acentos para pesquisa. Pontuação separa trechos. Unigramas, pares e trios contíguos são recuperados dos textos após exclusão de números e termos administrativos selecionados. Preposições internas são preservadas quando ligam palavras relevantes. Um mapa pequeno trata somente variantes lexicais explícitas. Sem correção automática por similaridade ou lista fixa de resultados. Uma expressão por lançamento evita dupla contagem de repetições. Termos compartilhados exibem sua distribuição de lançamentos por modalidade no painel de detalhes.

## Medidas, paginação e evidência

- Lançamentos contam IDs distintos. Candidaturas contam IDs distintos associados. Valor contratado soma os valores conhecidos com sinal e indica quando há lançamentos sem valor. Um lançamento pode pertencer a várias expressões, portanto os totais por expressão não são aditivos.
- O banco agrupa por texto e candidatura antes do índice de expressões. O servidor mantém cache por recorte e janela de três minutos, com até oito recortes. Busca por palavras normalizadas alcança todo o índice. As respostas trazem até 24 expressões ordenadas pela métrica e até oito lançamentos por página de evidência. A nuvem dimensiona valores positivos, e a tabela preserva valores nulos e não positivos.
- A consulta de evidências recebe a expressão selecionada, pagina pelo mesmo universo e acrescenta dados públicos de candidatura e território sem multiplicar registros. O botão abre a prestação de contas existente pela chave da candidatura. A consulta começa ao aproximar a seção da tela e cancela respostas obsoletas.
- O catálogo de opções da Q9 distingue ano indisponível de recorte vazio. A lista segue preparada para 2026. Falhas de consulta exibem opção de tentar novamente.

## Verificação

Na v4, a consulta de prefeito em Presidente Dutra (MA), 2024, retornou 72 expressões, com oito lançamentos na primeira página da expressão selecionada. A consulta de deputado estadual no MA em 2026 retornou o estado de ano indisponível. O teste DuckDB cobre deduplicação por ID, repetição textual, valor ausente, filtros e recuperação da descrição original.
