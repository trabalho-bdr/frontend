// Formatação e escalas compartilhadas pelas perguntas 07 e 08 (base nacional local).
export const pct = (value, digits = 0) =>
  value == null
    ? '—'
    : (value * 100).toLocaleString('pt-BR', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }) + '%';
export const num = (value) => (value == null ? '—' : Math.round(value).toLocaleString('pt-BR'));
export const money = (value) =>
  value == null
    ? '—'
    : value.toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        maximumFractionDigits: value >= 1000 ? 0 : 2,
      });
export const moneyShort = (value) => {
  if (value == null) return '—';
  if (value >= 1e9)
    return 'R$ ' + (value / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' bi';
  if (value >= 1e6)
    return 'R$ ' + (value / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
  return money(value);
};

// Escala divergente validada (esquerda ↔ direita, centro neutro). Sem classificação usa hachura.
export const AXES = [
  { key: 'ESQUERDA', label: 'Esquerda', color: '#9f2f27' },
  { key: 'CENTRO-ESQUERDA', label: 'Centro-esquerda', color: '#dc6f3a' },
  { key: 'CENTRO', label: 'Centro', color: '#d3cdc2' },
  { key: 'CENTRO-DIREITA', label: 'Centro-direita', color: '#5591d6' },
  { key: 'DIREITA', label: 'Direita', color: '#284f91' },
  {
    key: 'SEM CLASSIFICACAO',
    label: 'Sem classificação',
    color: 'url(#qb-hatch)',
    swatch: '#ebe5d9',
  },
];
export const axisOf = (key) => AXES.find((axis) => axis.key === key) || AXES[AXES.length - 1];

export const FUNDING = {
  publico: { label: 'Público', color: '#11845d' },
  privado: { label: 'Privado', color: '#c08a2e' },
  nao_informado: { label: 'Não informado', color: 'url(#qb-hatch)', swatch: '#ebe5d9' },
};

export const SCOPE_LABEL = {
  brasil: 'Brasil',
  regiao: 'Região',
  uf: 'Estado',
  municipio: 'Município',
};
