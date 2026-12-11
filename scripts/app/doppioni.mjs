/**
 * Gli incantesimi lanciati da oggetti e privilegi (Libro nero, pietre dell'Inviare, pergamene, Passi del fatato):
 * dnd5e tiene sul PG una copia dell'incantesimo, legata all'attività con `flags.dnd5e.cachedFor`. Per sapere se la
 * copia c'è gia' la cerca per compendio d'origine (`sourcedItems.get(spell.uuid)`): se il compendio cambia (inglese al
 * posto dell'italiano, una traduzione) non la trova e ne crea un'altra. Cosi' a ogni level up spuntavano doppioni, spesso
 * in inglese. Qui: se per la stessa attivita' una copia c'e' gia', la nuova non si crea.
 */
import { log } from "../constants.mjs";

/** La copia gia' presente sull'attore per la stessa attivita', se c'e'. Puro, per i test. */
export function copiaGiaPresente(items, dati) {
  const per = dati?.flags?.dnd5e?.cachedFor;
  if (!per || dati?.type !== "spell") return null;
  for (const i of items ?? []) {
    if (i?.type === "spell" && (i.flags?.dnd5e?.cachedFor ?? i.getFlag?.("dnd5e", "cachedFor")) === per) return i;
  }
  return null;
}

let installato = false;
// Copie appena chieste ma non ancora sul PG: dnd5e a volte ne crea piu' d'una nella stessa chiamata.
const inArrivo = new Set();

export function installaControlloDoppioni() {
  if (installato || game.system.id !== "dnd5e") return;
  installato = true;
  Hooks.on("preCreateItem", (item, dati) => {
    const actor = item.parent;
    if (!(actor instanceof Actor)) return;
    const gia = copiaGiaPresente(actor.items, dati);
    const per = dati?.flags?.dnd5e?.cachedFor;
    const chiave = per && dati?.type === "spell" ? `${actor.uuid}|${per}` : null;
    if (!gia) {
      if (!chiave) return;
      if (inArrivo.has(chiave)) {
        log(`copia doppia di «${dati.name}» per ${actor.name} nella stessa creazione: non creata`);
        return false;
      }
      inArrivo.add(chiave);
      setTimeout(() => inArrivo.delete(chiave), 3000);
      return;
    }
    log(`copia di «${dati.name}» per ${actor.name} non creata: c'e' gia' «${gia.name}»`);
    return false;
  });
}
