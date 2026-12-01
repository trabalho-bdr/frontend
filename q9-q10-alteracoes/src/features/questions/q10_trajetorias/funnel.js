// Funil de permanência: de cada 100 estreantes, quantos disputam de novo. Módulo puro.

export const STEPS = [
  { passo: 2, label: '2ª eleição' },
  { passo: 3, label: '3ª eleição' },
  { passo: 4, label: '4ª eleição' },
  { passo: 5, label: '5ª eleição' },
];

export const GROUPS = [
  { id: 'perdeu', label: 'Perderam na estreia', tone: 'lost' },
  { id: 'venceu', label: 'Venceram na estreia', tone: 'won' },
];

/** Quantas de 100 pessoas seguem na disputa em `passo` (2 a 5); null se não há dado. */
export function remaining(group, passo) {
  const step = group?.passos?.find((s) => s.passo === passo);
  return step && Number.isFinite(step.por_100) ? step.por_100 : null;
}

/** Quadrados cheios na grade (inteiro 0–100). */
export const filledCount = (porCem) => (Number.isFinite(porCem) ? Math.round(porCem) : 0);

export function headlineFor(data, passo = 2) {
  const lost = remaining(data?.grupos?.perdeu, passo);
  const won = remaining(data?.grupos?.venceu, passo);
  if (lost == null || won == null) return '';
  const nth = STEPS.find((s) => s.passo === passo)?.label ?? passo + 'ª eleição';
  return `De cada 100 pessoas que perderam na estreia, ${filledCount(lost)} chegaram à ${nth}. Entre as que venceram, ${filledCount(won)}.`;
}

export function isUsable(data) {
  return Boolean(data?.grupos?.perdeu?.pessoas && data?.grupos?.venceu?.pessoas);
}
