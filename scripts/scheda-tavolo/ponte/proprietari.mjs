// COPIA di foundry-ponte-dashboard/scripts/proprietari.mjs (origin/main): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
/**
 * Chi possiede un attore su Foundry, per il portale: ogni giocatrice vede solo i suoi PG. Puro.
 * Conta solo il livello «proprietario» (3); il master (isGM) non è una giocatrice e la voce `default`
 * (il livello di tutti) non è una persona.
 */
const PROPRIETARIO = 3;

/** @param {Record<string, number>|undefined} ownership  @param {{id: string, nome: string, isGM: boolean}[]} utenti */
export function proprietariDi(ownership, utenti) {
  if (!ownership || typeof ownership !== "object") return [];
  return utenti.filter((u) => !u.isGM && ownership[u.id] >= PROPRIETARIO).map((u) => ({ id: u.id, nome: u.nome }));
}
