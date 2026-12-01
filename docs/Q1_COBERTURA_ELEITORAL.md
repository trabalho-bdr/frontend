# Q1 — Cobertura eleitoral

A reportagem usa `GET /api/pesquisa/1/recortes` para carregar o calendário, os anos observados no banco e as opções do recorte. `GET /api/pesquisa/1/distribuicao` usa a mesma base consolidada para as despesas, a série, as faixas, as candidaturas eleitas e as comparações territoriais.

## Cobertura verificada

Consulta de leitura ao MotherDuck `pipeline_bdr_der_completo_v4`, com dados de 2018 em diante. As seis UFs auditadas são CE, MA, MS, RJ, RN e RS.

| Cargo | Anos com candidaturas no acervo | Recorte da Q1 |
| --- | --- | --- |
| Presidente | Nenhum | Brasil, quando houver registros nacionais |
| Governador e senador | 2018 e 2022 | Seis UFs |
| Deputado federal e estadual | 2018 e 2022 | Seis UFs |
| Prefeito e vereador | 2020 e 2024 | Seis UFs, com município pesquisável após selecionar UF |

O campo `Eleicao.cargo` contém as denominações textuais **GOVERNADOR**, **SENADOR**, **DEPUTADO FEDERAL**, **DEPUTADO ESTADUAL**, **PREFEITO** e **VEREADOR**. Foram encontrados vice-governador, vice-prefeito e primeiro e segundo suplentes de senador como cargos próprios. Eles ficam fora do indicador. Não foram encontrados presidente, vice-presidente ou deputado distrital. O DF está fora da cobertura estadual da Q1. As chaves da eleição, da candidatura e da pessoa são textuais. O turno é registrado em `Eleicao.turno` e em `Resultado_Candidatura.turno`.

O seletor inclui Presidente em 2018, 2022 e 2026. A consulta presidencial admite apenas registros com marcação nacional explícita `BR` ou `BRASIL`, usando a candidatura titular como representante da chapa. Esses códigos são convenções aceitas pela implementação para uma futura ingestão, sem ocorrência presidencial verificável no banco atual. A ingestão deverá confirmar o marcador nacional e que o total da candidatura titular representa a unidade financeira esperada. Registros de UFs e candidaturas a vice não entram no agregado nacional. A deduplicação usa pessoa, cargo e ano com uma única chave nacional de território. A ficha presidencial futura depende de o registro também estar disponível no catálogo individual.

## Restrições auditadas e alterações

- `service.py` antes herdava uma lista de três cargos proporcionais. Agora declara o calendário da reportagem por cargo: 2020 e 2024 para eleições municipais e 2018, 2022 e 2026 para as gerais. A disponibilidade é separada do calendário em `story_elections.sql` e `story_database_years.sql`.
- `catalog_base()`, `catalogo.filters` e `/api/catalogo/opcoes` mantêm o limite e o comportamento padrão do catálogo de 2024. A Q1 usa `candidate_scope` com uma variante de `catalogo_definitions_01.sql` até 2026. O território e a chave de UF da janela são parametrizados, com os valores originais por padrão. A Q1 valida o ano no calendário próprio e reutiliza a validação comum dos demais parâmetros.
- `ANOS_VALIDOS` e os pares fixos de `server/questao1.py`, usados por `questao1Client.js`, pertencem às rotas de compatibilidade do painel anterior. A reportagem permanece nas duas rotas específicas de `server/pesquisa.py`. As rotas legadas, incluindo o resumo genérico `/api/pesquisa/1`, conservam seus contratos.
- `QuestionOneShell.jsx` continua delegando à reportagem. `CostStory.jsx` usa o calendário da API, preserva o ano compatível e informa a substituição por um ano válido quando troca de ciclo. UF, município e partido acompanham as opções do recorte. A persistência no endereço usa `q1story_*`, com leitura inicial dos links `q1_*` anteriores. `filterScope.js` e `investigationContext.js` conservam os contratos usados pela Q9, pela Q10 e pelo acervo.
- `story_states.sql` habilita o cabo de guerra entre UFs para cargos estaduais. A comparação amplia a UF selecionada e preserva ano, cargo e partido. Para prefeito e vereador, a cena compara municípios. Para presidente, a cena territorial é omitida. `Hemicycle.jsx` mantém o SVG para o Legislativo e usa fichas de candidaturas eleitas para disputas executivas. `PriceTags.jsx` distingue ano ausente do banco, cargo sem registros, recorte vazio e IPCA indisponível.

## Método e preparação para 2026

O custo agregado segue como **soma das despesas conhecidas dividida pelos eleitos registrados**. O último turno observado evita contar duas vezes uma candidatura. Disputas executivas são majoritárias, com uma vaga titular por território e segundo turno quando aplicável. Senador é majoritário e o denominador varia conforme os resultados da eleição. Nas seis UFs foram observados 12 eleitos em 2018 e 6 em 2022. Deputados e vereadores disputam vagas em eleições proporcionais. Esses números indicam resultados registrados. A auditoria do esquema não encontrou colunas com nomes que contenham `vaga` ou `cadeira`, e o denominador da Q1 não usa uma estimativa de vagas.

O filtro de partido pode produzir um recorte com despesas conhecidas e zero eleitos. O resultado por eleito é indefinido nesse caso. Despesa zero informada, despesa ausente, cobertura parcial e falha de consulta têm tratamentos distintos. O IPCA segue a referência de dezembro de 2024. O modo nominal permanece disponível quando faltar fator para um ano incorporado.

O MotherDuck retornou 2018, 2020, 2022 e 2024 no intervalo auditado. A consulta e os filtros já aceitam 2026 nos cargos gerais e consultam a disponibilidade real. A validação de 2026 com registros usa testes sintéticos, sem inserir dados no acervo.

## Validação

- Auditoria via SQL de cargos, chaves, turnos, território e presença de candidaturas por cargo e ano no MotherDuck.
- Testes de calendário por cargo, recorte municipal de prefeito, partido sem eleito, deduplicação presidencial com segundo turno, exclusão de registros locais da disputa nacional, zero declarado e ausência de correção em 2026.
- Edge com respostas simuladas para verificar troca de ciclo, limpeza dos filtros na troca de cargo, 2026, aviso de ano ajustado, persistência após recarregar e cenas executiva e legislativa.
- Build de produção concluído, 152 testes de frontend e 205 de API aprovados. A suíte de API usou as dependências temporárias de teste, com o token e a URL de compartilhamento desativados apenas no processo da suíte.
