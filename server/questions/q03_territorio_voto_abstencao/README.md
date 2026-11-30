# Q03 — Território, voto e abstenção

## Responsabilidade e granularidade

Um registro municipal com indicadores e denominadores reconciliados; votação e participação mantêm seus universos.

## Método preservado

Cruza população, eleitorado apto, IDHM ou PIB por habitante com abstenção ou participação partidária. PIB 2022 conciliado em 1.236 municípios com a API oficial IBGE/SIDRA 5938, variável 37: `https://apisidra.ibge.gov.br/values/t/5938/n6/all/v/37/p/2022`. Mil reais convertidos em reais coincidem com o banco, sem divergências. PIB por habitante é calculado com a população censitária do banco; não mede renda familiar. Correlação usa somente pares completos. SQL comum em shared/repository.py e shared/sql/.

PIB por habitante: abaixo de R$20 mil, de R$20 mil a menos de R$50 mil, a partir de R$50 mil. Os cortes são descritivos. O parâmetro `porte` restringe municípios pelos mesmos limites populacionais em ambas as consultas. Presença é contagem de municípios com votos positivos, com denominador de todos os municípios do perfil com votação conhecida. Concentração é a média municipal da parcela do maior partido, não uma média ponderada por votos.

`/api/pesquisa/3/partidos-perfil` agrega votos por sigla e perfil, com o denominador de todos os votos válidos do mesmo cargo nos municípios do grupo. Ausência de uma sigla em um município com votação conhecida equivale a zero, mantendo o município no denominador. Os cortes são até 20 mil, mais de 20 mil até 100 mil e mais de 100 mil habitantes/eleitores; para IDHM, abaixo de 0,600, de 0,600 a menos de 0,700 e a partir de 0,700. Os perfis não representam classes oficiais de renda.

O panorama de abstenção calcula soma das ausências / soma dos aptos apenas nos municípios com taxa reconciliada. Não mistura cargos ou eleições nos denominadores partidários; a abstenção mantém seu universo municipal anual. Não interpreta diferenças entre eleições gerais e municipais como efeito causal do tempo.

## Ausências, normalização e limites

IDHM de 2010 e referências de 2022 são identificados na resposta. Associação municipal não revela o voto individual; falta de indicador não é zero.

## Manutenção

- Serviço: `service.py`; consultas: `sql/`. Consultas comuns ficam em `../shared/sql/`, com referência local para evitar cópias.
- Entrada validada no adaptador HTTP; execução injetada por `ResearchContext`. Valores do usuário usam parâmetros preparados.
- Frontend correspondente: `src/features/questions/q03_territorio_voto_abstencao/`.
- Regressão: `tests/test_pesquisa.py`, `tests/test_exploration.py` e testes específicos da API. Q09 também usa os testes de classificação e evolução monetária.
- Retornar método, cobertura e limitações junto aos valores. Não alterar denominadores durante uma mudança visual.
