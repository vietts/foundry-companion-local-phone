/**
 * Trascinare oggetti (dai compendi, dalla barra degli oggetti, da un altro PG) sulla Scheda del tavolo.
 *
 * Foundry da solo copierebbe l'oggetto e basta. Qui il rilascio passa dalle funzioni della scheda PG di dnd5e, cosi'
 * valgono le sue regole: finestra degli avanzamenti (talenti, specie, background, sottoclasse), classe gia' presente =
 * level up, consumabili uguali sommati, equipaggiato/sintonizzato/preparato azzerati, contenitori col contenuto.
 * Se dnd5e cambia quelle funzioni e non le trova, si torna alla copia semplice di Foundry invece di rompersi.
 *
 * Le funzioni di dnd5e si chiamano con la nostra scheda come `this`: servono `inventorySource`, il set statico
 * `unsupportedItemTypes` e `tabGroups.primary` (da noi non c'e' la scheda «inventory": un incantesimo resta un
 * incantesimo, non diventa una pergamena). Il `super` dentro i metodi di dnd5e resta il loro: e' legato a dove sono
 * scritti, non a chi li chiama.
 */

/** I metodi di dnd5e che usiamo, nell'ordine in cui si chiamano fra loro. */
export const METODI_DND5E = ["_onDropCreateItems", "_onDropSingleItem", "_onDropResetData", "_onDropStackConsumables"];

/** Il prototipo della scheda PG di dnd5e, se ha tutto quello che serve; altrimenti null. */
export function protoDnd5e(sistema = globalThis.dnd5e) {
  const proto = sistema?.applications?.actor?.CharacterActorSheet?.prototype;
  return proto && METODI_DND5E.every(m => typeof proto[m] === "function") ? proto : null;
}

/** Tipi che la scheda PG di dnd5e rifiuta (vuoto oggi per i PG; se un giorno cambia, vale anche qui). */
export function tipiRifiutati(sistema = globalThis.dnd5e) {
  return sistema?.applications?.actor?.CharacterActorSheet?.unsupportedItemTypes ?? new Set();
}

/** Il trascinamento porta qualcosa che si puo' lasciare qui? (Foundry scrive i dati in text/plain.) */
export function portaDati(event) {
  return [...(event?.dataTransfer?.types ?? [])].includes("text/plain");
}

/**
 * La cornice si illumina mentre ci passa sopra qualcosa da lasciare. dragenter/dragleave arrivano anche entrando e
 * uscendo dai figli: si conta, e allo zero si spegne.
 */
export function evidenziaRilascio(cornice, puo) {
  let dentro = 0;
  const spegni = () => { dentro = 0; cornice.classList.remove("fs-rilascio"); };
  cornice.addEventListener("dragenter", ev => {
    if (!puo() || !portaDati(ev)) return;
    dentro++;
    cornice.classList.add("fs-rilascio");
  });
  cornice.addEventListener("dragleave", () => {
    if (dentro && --dentro === 0) spegni();
  });
  cornice.addEventListener("drop", spegni);
  cornice.addEventListener("dragend", spegni);
}
