# Q10 — Trajetórias eleitorais

## Responsabilidade e granularidade

Coorte de pessoas com identidade consistente selecionadas pelo recorte. A cobertura vem da coluna de UF das candidaturas, e o histórico reúne os registros disponíveis em todo o acervo.

Para executar a Questão 10 com a amostra, configure `MOTHERDUCK_DATABASE` com a URL de compartilhamento indicada em `server/.env.example` e reinicie o backend. O DuckDB cria visões de compatibilidade em memória sobre a amostra, acessada em modo somente leitura. Como a amostra não traz título eleitoral, a verificação de conflitos por pessoa usa a data de nascimento disponível.

## Método preservado

Agrupa sequências de participação, continuidade e retorno após intervalo maior que quatro anos. Cargos e mudanças organizacionais são indicadores adicionais.

## Ausências, normalização e limites

Primeiro/último registro não provam estreia ou saída da política. Candidatura não é mandato. Ausência no acervo não comprova interrupção de atividade.

## Manutenção

- Serviço: `service.py`; consultas: `sql/`. Consultas comuns ficam em `../shared/sql/`, com referência local para evitar cópias.
- Entrada validada no adaptador HTTP; execução injetada por `ResearchContext`. Valores do usuário usam parâmetros preparados.
- Frontend correspondente: `src/features/questions/q10_trajetorias/`.
- Regressão: `tests/test_pesquisa.py`, `tests/test_exploration.py` e testes específicos da API. Q09 também usa os testes de classificação e evolução monetária.
- Retornar método, cobertura e limitações junto aos valores. Não alterar denominadores durante uma mudança visual.
