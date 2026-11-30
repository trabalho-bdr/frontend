import { metricChange } from './historySeries.js';

const indicators = ['participation', 'valor', 'mediana', 'candidaturas', 'frequencia'];

const patterns = [
  ['participation', -1, 'mediana', 1, 'Menos espaço no orçamento, maior gasto mediano'],
  ['participation', 1, 'frequencia', -1, 'Mais espaço no orçamento, menor frequência de uso'],
  ['frequencia', 1, 'mediana', -1, 'Uso mais frequente, menor gasto mediano'],
  ['valor', 1, 'participation', -1, 'Mais dinheiro contratado, menor fatia do orçamento'],
  ['participation', 1, 'mediana', 1, 'Mais espaço no orçamento e maior gasto mediano'],
];

export function historyInsights(interval, mode) {
  const changes = indicators.map((key) => ({ key, change: metricChange(interval, mode, key) }));
  const observed = changes.filter(({ change }) => change);
  const direction = (key) => observed.find((entry) => entry.key === key)?.change.direction;
  const rising = observed.filter(({ change }) => change.direction > 0);
  const falling = observed.filter(({ change }) => change.direction < 0);
  const pattern = patterns.find(
    ([first, a, second, b]) => direction(first) === a && direction(second) === b,
  );
  let headline = 'Observações insuficientes para cruzar os indicadores';
  let highlights = observed.slice(0, 2).map(({ key }) => key);

  if (observed.length >= 2) {
    if (mode === 'unspecified') {
      headline = 'O que mudou nos registros sem modalidade informada';
    } else if (rising.length === observed.length || falling.length === observed.length) {
      const subject =
        observed.length === indicators.length
          ? 'Todos os indicadores'
          : 'Os indicadores comparáveis';
      headline = subject + (rising.length ? ' aumentaram' : ' diminuíram');
    } else if (pattern) {
      const [first, , second, , title] = pattern;
      headline = title;
      highlights = [first, second];
    } else if (rising.length && falling.length) {
      headline = 'Os indicadores seguiram direções distintas';
      highlights = [rising[0].key, falling[0].key];
    } else if (direction('participation') === 0) {
      headline = 'A participação financeira ficou praticamente estável';
      highlights = ['participation', (rising[0] || falling[0] || observed[1]).key];
    } else if (!rising.length && !falling.length) {
      headline = 'Os indicadores comparáveis ficaram estáveis';
    } else {
      headline = 'Parte dos indicadores mudou';
      highlights = [
        (rising[0] || falling[0]).key,
        observed.find(({ change }) => !change.direction).key,
      ];
    }
  }

  return {
    headline,
    featured: highlights.map((key) => observed.find((entry) => entry.key === key)),
    remaining: observed.filter(({ key }) => !highlights.includes(key)),
    missing: changes.filter(({ change }) => !change).map(({ key }) => key),
  };
}
