# Q10 — Investigação A

A página apresenta a abertura, o panorama coletivo e a consulta individual em sequência. O panorama usa a mesma coorte da abertura. A consulta individual tem filtros próprios e reconstrói o histórico completo da pessoa selecionada.

## Panorama coletivo

O serviço da Q10 deduplica os anos eleitorais por pessoa e classifica identidades consistentes em três grupos mutuamente exclusivos.

- **Participação única** corresponde a um único ano eleitoral observado.
- **Participação contínua** corresponde a dois ou mais anos sem intervalo superior a quatro anos.
- **Retorno eleitoral** corresponde a dois ou mais anos com pelo menos um intervalo superior a quatro anos.

A matriz usa o método dos maiores restos para distribuir exatamente 100 símbolos. O painel exibe as contagens originais e o percentual calculado sobre o total original, formatado com até duas casas decimais. Os esquemas com anos são exemplos ilustrativos. O universo cobre CE, MA, MS, RJ, RN e RS. As categorias descrevem registros no acervo e não estabelecem início, fim ou suspensão da carreira.

## Consulta individual

- `GET /api/catalogo/opcoes?longitudinal=true` fornece a cobertura eleitoral, os partidos e os municípios do recorte. A seleção de município exige UF e cargo municipal, conforme as regras do catálogo.
- `GET /api/catalogo/pessoas?longitudinal=true` busca por nome civil ou de urna e pagina por pessoa. UF, município, partido e cargo são condições para localizar a pessoa. `trajetoria` e `com_vitoria` são avaliados sobre o histórico completo dentro da cobertura.
- `GET /api/catalogo/pessoas/{id}/trajetoria` reutiliza a validação de identidade e o histórico do fichário, com os retratos oficiais disponíveis. A resposta não inclui números de documentos. O perfil completo continua acessível pelos links existentes.

## Leitura do gráfico

O eixo horizontal usa anos com registros eleitorais, inclusive 2026 quando o acervo os receber. Cada ponto representa uma candidatura observada, com o último turno consolidado conforme o catálogo. Candidaturas distintas no mesmo ano e nível recebem um pequeno deslocamento visual para seleção.

Vereador, prefeito, deputado estadual ou distrital, deputado federal, senador, governador e presidente ocupam níveis analíticos de 1 a 7. Vices, suplentes de senador, cargos desconhecidos e demais cargos ficam na faixa auxiliar, com o cargo original disponível no detalhe. A hierarquia serve à leitura visual.

Vitória tem ponto preenchido e não eleição tem ponto vazado. A categoria de não eleição inclui suplência e o detalhe preserva a classificação original. Resultado indefinido ou sem informação usa losango. Situação de registro indeferida ou cancelada não é usada para inferir derrota.

Os pontos são ligados cronologicamente. O tracejado indica eleição intermediária disponível para o cargo e a UF de pelo menos um dos registros vizinhos. Essa verificação usa a cobertura do acervo por cargo e UF e não comprova que o município específico teve registros completos. Se a consulta de cobertura falhar, o gráfico usa como referência o intervalo operacional superior a quatro anos. A síntese apresenta apenas fatos observados, como anos distintos, vitórias, cargos e intervalos.

## Ficha eleitoral

A ficha fica ao lado do gráfico em telas largas e acima dele em telas estreitas. A moldura reserva espaço no fluxo antes de carregar o retrato. A imagem é centralizada com `object-fit: contain`, preservando a proporção original. A ficha possui estilos próprios, pois a folha do catálogo é carregada somente nas páginas que a importam.

O ponto selecionado no gráfico determina o nome de urna e prioriza o retrato da candidatura correspondente. O endpoint longitudinal vincula as fotografias à candidatura e à identidade validadas no catálogo. Sem retrato correspondente, a ficha usa uma fotografia de referência da mesma pessoa com o ano de origem visível. Se a imagem falhar, a ficha tenta os retratos restantes da pessoa e apresenta as iniciais quando nenhuma imagem pode ser carregada. Os indicadores e as listas de cargos e partidos continuam representando a trajetória completa.

## Validação

`tests/trajectory.test.mjs` cobre a alocação dos pictogramas, os níveis de cargo, símbolos, intervalos, inclusão de 2026 e texto automático. `tests/test_catalog.py` verifica a combinação de filtros, o acesso ao histórico completo da pessoa e a leitura de 2026 a partir dos registros.
