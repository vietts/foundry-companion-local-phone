/**
 * Lo stato della guida per un wizard e le foto per il riepilogo. Niente di Foundry qui dentro: si prova con node.
 */

/** Apertura ancora su, passi gia' saltati, riepilogo confermato. */
export const statoNuovo = () => ({ apertura: true, saltati: new Set(), confermato: false });

/**
 * Dopo ogni render del wizard la conferma va chiesta di nuovo: se c'e' stato un render, il salvataggio non e'
 * avvenuto (dnd5e ha trovato un errore nel passo e lo mostra di nuovo).
 */
export function dopoRender(st) {
  st.confermato = false;
}

/** Livello, PF massimi, slot e oggetti: per il confronto prima/dopo. */
export function fotografa(a) {
  const slot = {};
  for (const [k, v] of Object.entries(a.system?.spells ?? {})) {
    if (!(v?.max > 0)) continue;
    slot[k] = k === "pact" ? { max: v.max, livello: v.level } : { max: v.max };
  }
  return {
    livello: a.system?.details?.level ?? 0,
    pfMax: a.system?.attributes?.hp?.max ?? 0,
    slot,
    oggetti: [...(a.items ?? [])].map(i => ({ id: i.id, name: i.name, type: i.type }))
  };
}

/**
 * Il clone del wizard come sara' dopo: dnd5e lo ricalcola (reset) solo quando va avanti di un passo, e l'ultimo
 * passo si invia solo dopo «Completa»; senza ricalcolo i PF dell'ultimo passo non comparirebbero.
 */
export function fotoDelClone(app) {
  app.clone.reset?.();
  return fotografa(app.clone);
}

/** Il livello del personaggio dopo il level up (uno alla volta): il totale, non quello della classe. */
export const livelloNuovo = actor => (actor.system?.details?.level ?? 0) + 1;

/**
 * L'attore del wizard guidato, solo se e' la finestra attiva: la lista delle scelte si apre da li'.
 * Cosi' un GM che sceglie qualcosa per un altro attore, nello stesso momento, ha la finestra normale di dnd5e.
 */
export function attoreGuidaAttiva(aperti, finestraAttiva) {
  return finestraAttiva && aperti.has(finestraAttiva) ? finestraAttiva.actor ?? null : null;
}
