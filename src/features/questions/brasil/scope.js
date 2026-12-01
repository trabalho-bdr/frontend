// Nomes de cargo usados no contexto de investigação → id_cargo da base nacional local.
export const CARGO_IDS = {
  VEREADOR: 13,
  PREFEITO: 11,
  'DEPUTADO ESTADUAL': 7,
  'DEPUTADO FEDERAL': 6,
  SENADOR: 5,
  GOVERNADOR: 3,
  PRESIDENTE: 1,
};

export const MUNICIPAL_CARGOS = [13, 11];

// Cargo equivalente quando o ano escolhido não tem o cargo atual
// (eleição municipal ↔ eleição geral): o legislativo vira legislativo, o executivo vira executivo.
const EQUIVALENTE = { 13: [7, 6], 7: [13], 6: [13], 11: [3, 1], 3: [11], 1: [11], 5: [11] };

/** Anos com dado em `key` (ex.: 'anos_orientacao'), do mais recente ao mais antigo. */
export function yearsOf(cargos, key) {
  return [...new Set(cargos.flatMap((c) => c[key] || []))].sort((a, b) => b - a);
}

/** Cargos disputados no ano (com dado em `key`), na ordem da lista. */
export function cargosOf(cargos, key, ano) {
  return cargos.filter((c) => (c[key] || []).includes(Number(ano)));
}

/**
 * Ajusta ano e cargo a uma combinação que existe: ano válido (senão o mais recente)
 * e cargo disputado naquele ano (senão o equivalente, senão o primeiro do ano).
 */
export function fitYearCargo(cargos, key, ano, cargo) {
  const anos = yearsOf(cargos, key);
  if (!anos.length) return { ano, cargo };
  const a = anos.includes(Number(ano)) ? Number(ano) : anos[0];
  const validos = cargosOf(cargos, key, a).map((c) => c.id);
  if (validos.includes(cargo)) return { ano: a, cargo };
  const eq = (EQUIVALENTE[cargo] || []).find((id) => validos.includes(id));
  return { ano: a, cargo: eq ?? validos[0] ?? cargo };
}
