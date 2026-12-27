/** Le regole della scheda del tavolo che non dipendono da Foundry (provate in tests/scheda-tavolo.test.mjs). */

/**
 * Il nuovo valore degli slot quando si tocca la casella `n` (da 1) e ne restano `attuale`: come le caselle di dnd5e,
 * toccare l'ultima piena la svuota, toccarne un'altra riempie fino a lei.
 */
export function prossimoValoreSlot(n, attuale) {
  return n === attuale ? n - 1 : n;
}

/** Dove si scrivono gli slot di una fila: `slot-3` → system.spells.spell3.value, `slot-pact` → system.spells.pact.value. */
export function percorsoSlot(risorsa) {
  const m = /^slot-(pact|\d)$/.exec(risorsa ?? "");
  if (!m) return null;
  return `system.spells.${m[1] === "pact" ? "pact" : `spell${m[1]}`}.value`;
}

/** Di chi sono le cariche di una fila: `uso-<oggetto>` o `uso-<oggetto>-<attività>`, e dove si scrivono gli usi spesi. */
export function percorsoUso(risorsa) {
  const m = /^uso-([A-Za-z0-9]+)(?:-([A-Za-z0-9]+))?$/.exec(risorsa ?? "");
  if (!m) return null;
  return { id: m[1], attivita: m[2] ?? null, percorso: m[2] ? `system.activities.${m[2]}.uses.spent` : "system.uses.spent" };
}

/** Uno dei paesaggi dietro la scheda, sempre lo stesso per lo stesso attore (a ogni ridisegno non deve cambiare). */
export function sfondoPer(id, quanti = 4) {
  let h = 0;
  for (const c of String(id ?? "")) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return (h % quanti) + 1;
}

/**
 * Le classi che con le regole 2024 cambiano gli incantesimi preparati dopo un riposo lungo (chierico, druido e mago
 * tutta la lista, paladino e ranger uno). Bardo, stregone e warlock li cambiano solo salendo di livello.
 */
const PREPARANO_DOPO_RIPOSO = new Set(["cleric", "druid", "wizard", "paladin", "ranger", "artificer"]);
export const preparaDopoRiposo = identificatore => PREPARANO_DOPO_RIPOSO.has(String(identificatore ?? "").toLowerCase());

/**
 * Umani 2024, tratto «Intraprendente» (resourceful): Ispirazione eroica a ogni riposo lungo. dnd5e la lascia scrivere a
 * mano. Si aggiunge ai dati del riposo prima che li salvi (hook dnd5e.preRestCompleted), con qualsiasi scheda.
 */
export function ispirazioneDopoRiposo(actor, result) {
  if (!(result?.longRest || result?.type === "long") || actor?.type !== "character" || !result.updateData) return false;
  if (![...(actor.items ?? [])].some(i => i.type === "feat" && i.system?.identifier === "resourceful")) return false;
  result.updateData["system.attributes.inspiration"] = true;
  return true;
}

/**
 * Chi vede la finestra degli incantesimi dopo un riposo lungo. Il riposo di gruppo lo fa il master per tutti, e nel
 * suo client arriva un riposo per ogni PG: lui la vede solo per i PG che non gioca nessuna giocatrice.
 */
export function apriDopoRiposo(actor, user, utenti) {
  if (!actor?.isOwner || !user) return false;
  if (!user.isGM) return true;
  return !(utenti ?? []).some(u => !u.isGM && (actor.ownership?.[u.id] ?? actor.ownership?.default ?? 0) >= 3);
}
