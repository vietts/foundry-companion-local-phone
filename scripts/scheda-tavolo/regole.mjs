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

/** Uno dei paesaggi dietro la scheda, sempre lo stesso per lo stesso attore (a ogni ridisegno non deve cambiare). */
export function sfondoPer(id, quanti = 4) {
  let h = 0;
  for (const c of String(id ?? "")) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return (h % quanti) + 1;
}
