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

const AVVOLTO = Symbol("fcp-copia-ritrovata");

/**
 * dnd5e cerca la copia solo per compendio d'origine: se non torna (compendio cambiato, o il level up che toglie
 * `_stats.compendiumSource`) non la trova, prova a crearne un'altra e il lancio dall'oggetto si rompe. Qui, se dnd5e
 * non la trova, la cerchiamo per attivita' (`flags.dnd5e.cachedFor`), che e' quello che la lega davvero.
 */
export function installaCopiaRitrovata(Classe) {
  const proto = Classe?.prototype;
  if (!proto || proto[AVVOLTO]) return;
  const originale = Object.getOwnPropertyDescriptor(proto, "cachedSpell")?.get;
  if (!originale) return;
  Object.defineProperty(proto, "cachedSpell", {
    configurable: true,
    get() {
      const sua = originale.call(this);
      if (sua) return sua;
      for (const i of this.actor?.items ?? []) {
        if (i?.type === "spell" && i.getFlag?.("dnd5e", "cachedFor") === this.relativeUUID) return i;
      }
      return undefined;
    }
  });
  proto[AVVOLTO] = true;
}

let installato = false;
// Copie appena chieste ma non ancora sul PG: dnd5e a volte ne crea piu' d'una nella stessa chiamata.
const inArrivo = new Set();

export function installaControlloDoppioni() {
  if (installato || game.system.id !== "dnd5e") return;
  installato = true;
  installaCopiaRitrovata(CONFIG.DND5E?.activityTypes?.cast?.documentClass);
  // Arrivata la copia, il controllo sopra basta: la finestra serve solo mentre la creazione e' in volo.
  Hooks.on("createItem", (item) => {
    const per = item.getFlag?.("dnd5e", "cachedFor");
    if (per && item.parent) inArrivo.delete(`${item.parent.uuid}|${per}`);
  });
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
