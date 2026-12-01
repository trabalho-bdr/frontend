# Prompt para o Codex: reproduzir os efeitos visuais e a estilização das cenas

Cole este prompt no Codex ao pedir uma nova cena ou uma nova pergunta. A implementação de referência está em
`src/features/questions/q01_custo_cadeira/story/` (Q1) e nos componentes de pontos da Q9. Leia esses arquivos antes de escrever qualquer código.

---

## Papel e objetivo

Você é desenvolvedor frontend sênior e analista de dados. Cada pergunta do projeto "Arquivo da Democracia" deve ser entendida por uma pessoa leiga **sem ler porcentagem nem gráfico de eixos**. Em vez de gráficos, use uma **metáfora física** (cupom fiscal, etiqueta de preço, plenário, filas de pessoas, cabo de guerra, grade de pontos) e **um número grande** por tela. Cada cena responde a uma única pergunta e explica, na própria tela, o que o número é e o que ele não é.

## Regras de dados e honestidade (valem mais que o visual)

1. **Nunca invente número.** Sem dado, mostre "ainda não apurado" (etiqueta tracejada e listrada), nunca zero. Ausente ≠ zero: diferencie "informado", "zero declarado" e "ausente" (três estados visuais).
2. **Diga o denominador.** Custo por cadeira = despesa conhecida de todas as candidaturas ÷ eleitos registrados. Escreva isso na tela. Eleito registrado não comprova mandato exercido.
3. **Descreva, não explique causa.** Onde houver associação (gasto × eleição), inclua aviso fixo em bloco com borda vermelha: "não prova que dinheiro compra voto". Evite "preço do voto" e comparar custo de campanha com salário do cargo.
4. **Valores em reais de 2024 (IPCA) por padrão**, com alternância para nominal e rótulo explícito do que está sendo mostrado. Faixas de gasto são nominais: avise.
5. **Amostras avisam que são amostras** ("72 eleitos mais votados de N eleitos") e **recortes pequenos avisam que oscilam** (menos de 15 cadeiras).
6. **2026** não existe no banco: o código trata ano ausente como estado vazio, e não como erro.
7. Compare só o que é comparável: eleição de cidade (2020, 2024) separada de eleição de estado e país (2018, 2022, 2026).
8. Português do Brasil, aspas e apóstrofos tipográficos (“ ” ’), "R$ 100" sempre com espaço, sem caixa-alta em rótulos de gráfico.

## Arquitetura obrigatória

- **Lógica pura em `algo.js`** (sem DOM): cálculos, textos gerados, posições, regras de tema. Teste com `node --test` (ver `tests/q1-cost-story.test.mjs`). Todo texto com número nasce de função pura, para o texto nunca divergir do gráfico.
- **Um componente por cena**, mais um container que busca dados com `request()` do `data/client.js` (cache e cancelamento já prontos), usa `AbortController` e trata `loading`, `error`, `empty` e `pending` explicitamente.
- **Backend:** SQL em arquivo, reuso de `candidate_scope`, ausente tratado com `gastos >= 0 AND isfinite(gastos)`. Valide o SQL em DuckDB real numa tabela sintética (ver `tests/test_q01_distribution.py`).
- **Sem `<table>`** em componentes de tela (há um teste que falha). Use `<dl>`, `<ul>`, `<figure>` ou SVG, com `role` e `aria-label`.
- CSS por cena, com prefixo (`cs-` para Q1, `pw-`/`ds-` para Q9), tokens em variáveis CSS, sem mexer no CSS global.

## Linguagem visual

**Paleta (papel e tinta):** fundo do app `#f2e8d3` com pontilhado; cartão `#fbf4e2`; tinta `#2b2924`; apagado `#5f584a`; linha `#988e7b`; azul `#173e78` (quem se elegeu, papel); vermelho `#a63c30` (quem perdeu, alerta, "telas"); verde `#245b4d` (destaque positivo, eleitos nas filas); amarelo `#e9bb40` (seleção). Uma cor de destaque por tela; no máximo quatro categorias.

**Tipografia:** títulos de cena em Georgia 400, grandes (`clamp(1.8rem, 3.6vw, 2.8rem)`), `line-height` 1.08. Números gigantes em *Barlow Condensed* peso 300 (fino, com unidade pequena embaixo: "de R$ 100"). Corpo em *DM Sans*. Cupom em *IBM Plex Mono*. Largura de leitura `max-width: 56–62ch`.

**Composição:** uma cena = título em serifa + frase de uma linha + **uma** visualização + aviso. Rótulos colados no desenho (colchete lateral fino + texto girado em SVG), nunca legenda separada. Sem eixos, sem grade de fundo.

## Os efeitos, um por um

1. **Cupom fiscal que "imprime".** Fundo `#fffdf6`, sombra suave, `rotate(-.6deg)`. Borda de baixo serrilhada com máscara:
   `mask: conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) 50%/14px 100%`.
   Cada linha é `dt` + preenchimento pontilhado (`<i>` com `flex:1; border-bottom:1px dotted`) + `dd`. A linha de total tem `border-block: 3px double`. A linha "não encontradas" é listrada (`repeating-linear-gradient(135deg…)`) e esmaecida. Entrada: linhas começam em `opacity:0` e animam `translateY(-8px)→0` com `animation-delay: calc(var(--i) * 150ms)`.
2. **Grade de pontos 10×10 (R$ 100).** 100 `<circle>` em SVG, preenchidos de baixo para cima (`row = 9 - floor(i/10)`), repartidos pelo método do maior resto para somar exatamente 100. Entrada: `transform-box: fill-box; transform-origin:center`, animação `scale(.2) translateY(-30px)→none` com `--i * 9ms` de atraso. Rótulos laterais: `<rect>` de 3px + `<text>` girado (`rotate(-90)`/`rotate(90)`).
3. **Etiquetas penduradas.** `li` com borda 2px, canto superior reto e inferior arredondado; `::before` é o furo e `::after` é o barbante (`bottom:100%`, 2.6rem). `transform-origin: 50% -2.6rem` e animação `@keyframes` de balanço (`rotate(-9deg)` → `4deg` → `0`, `cubic-bezier(.3,1.3,.5,1)`). Valor nominal em `<s>` vermelho; valor corrigido grande. Ano sem dado: borda tracejada e fundo listrado.
4. **Controle "tire as mais caras".** `<input type="range">` com `accent-color` vermelho; barras SVG das maiores despesas que ganham `opacity:.15; translateY(-16px)` (com `transform-box: fill-box`) quando removidas; linha tracejada vermelha para a média e linha contínua verde para a mediana. O texto acima vem de `trimText()`.
5. **Plenário em SVG (hemiciclo).** Fileiras concêntricas com mais assentos nos arcos externos, ângulo `θ = π·(1 − (j+.5)/n)`, assentos ordenados por `θ` e agrupados por partido. Cada assento é um círculo cujo raio é `6 + 8·√(total/máx)` e cujo preenchimento é um `linearGradient` com paradas duras (azul = gasto da pessoa, vermelho = parte rateada). Ausente = padrão listrado; zero declarado = contorno vazio. `role="button"`, `tabIndex=0`, Enter/Espaço selecionam. Painel de quórum no estilo painel de votação: fundo `#1d2a2a`, fonte mono, LEDs de 12px.
6. **Filas de 100 pessoas.** Figura = círculo + path de tronco; preenchida de baixo para cima; a faixa do controle logarítmico ganha `outline` sólido. Aviso de associação sempre visível.
7. **Cabo de guerra.** Corda com `repeating-linear-gradient(90deg…)`, nó vermelho com `transition: left .7s cubic-bezier(.3,1.3,.5,1)`; o nó vai para o lado **mais caro**.
8. **Fundo que muda com os dados (Q9).** Tema por variáveis CSS (`--pw-bg`, `--c-papel`…) em classes `is-dusk` e `is-screen`, com `transition: background-color .9s, color .9s`. O tema é função pura da fatia de telas (`themeFor`): só escurece quando o dado cresce. Escolha cores legíveis em cada tema.
9. **Rolagem narrativa (Q9).** Palco `position: sticky; top: 12px` ao lado de passos `min-height: 70vh`. Um `IntersectionObserver` com `rootMargin: '-45% 0px -45% 0px'` define o passo ativo; os pontos mudam de posição por `style.transform = translate()` com `transition: transform 1s cubic-bezier(.55,.1,.2,1)`. No celular, o palco fica fixo no topo com 52vh. Ao voltar acima da cena, reinicie no passo 0.
10. **Entrada única por cena.** Hook `useInView(threshold)` marca `seen` uma vez; a classe `is-in` dispara as animações. Se `IntersectionObserver` não existir, `seen = true`.

## Acessibilidade e desempenho

- `prefers-reduced-motion`: desligue animações e transições e force `opacity:1`. A informação nunca depende só de movimento ou só de cor (use textura, forma e rótulo).
- Todo SVG informativo tem `role="img"` e `aria-label` com o resumo em palavras; interações têm teclado e `aria-live="polite"` para a frase que muda.
- Contraste mínimo AA nos três temas; não use texto cinza claro sobre papel.
- Nada de 3D nas novas cenas. Prefira SVG e CSS; evite mais de ~400 nós SVG animados por cena.
- Mobile primeiro: colunas viram uma, grade de filas vira 2×2, palco fixo com altura limitada.

## Como entregar e verificar

1. Escreva primeiro a lógica pura e os testes; depois os componentes; por fim o CSS.
2. Rode `node --test tests/*.test.mjs`, `npx vite build` e os testes Python do backend.
3. **Verifique no navegador** com Playwright: intercepte `**/api/**` com dados simulados, role até cada cena, espere as animações (~2,5 s), tire `screenshot` por cena em 1200px e 390px de largura e confira: sobreposição de rótulos, quebras de linha em números grandes, estados vazio/ausente e erro de console.
4. Resuma no final: o que mudou, o que foi simulado e o que depende de dados reais (por exemplo 2026).

## Pedido atual

<descreva aqui a pergunta, o recorte de anos, os endpoints existentes e a metáfora desejada>
