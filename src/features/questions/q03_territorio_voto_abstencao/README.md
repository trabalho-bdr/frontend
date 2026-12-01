# Q03

`definition.js`: texto e destino. `summary.js`: interpretação descritiva. `index.js`: configuração compartilhada.

`ResearchPage.jsx` encaminha a questão 3 para `components/TerritorioStory.jsx`, disponível também em Atlas / Território. A página começa pelo panorama de abstenção por porte em 2022 e 2024, compara perfis e partidos e termina com dispersão e ficha municipal. `data/territorioStory.js` calcula grupos e associações; `components/territorio-story.css` mantém o estilo isolado.

Dados: `/api/pesquisa/3` e `/api/pesquisa/3/partidos-perfil`. Taxas de grupo são razões entre somas, não médias das taxas municipais. PIB 2022 conciliado em 1.236 municípios com IBGE/SIDRA 5938, variável 37 (mil reais convertidos em reais). O indicador por habitante divide o PIB pela população censitária do banco; não deve ser chamado de renda domiciliar nem de série de 2024. SQL e metodologia: `server/questions/q03_territorio_voto_abstencao`.

`porte` restringe ambas as consultas aos mesmos intervalos populacionais (`0`: até 20 mil; `1`: mais de 20 mil até 100 mil; `2`: mais de 100 mil). A associação usa Spearman sobre pares completos, com empates por postos médios, também por UF. Presença conta municípios com votos positivos, sem afirmar candidatura própria. Concentração é a média municipal da parcela do maior partido, abrangendo todas as siglas.
