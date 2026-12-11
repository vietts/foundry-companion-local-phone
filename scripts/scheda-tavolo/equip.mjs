/**
 * Equipaggiare e sintonizzare dalla Scheda del tavolo: nel riquadro che si apre toccando un'arma o un oggetto,
 * «Equipaggia» / «Togli» e, per gli oggetti che la vogliono, «Sintonizza» / «Togli la sintonia».
 * Scrive item.system.equipped e item.system.attuned (dnd5e 6): la CA e il resto li ricalcola dnd5e.
 * Le funzioni pure in testa si provano con node.
 */

/**
 * Il disegno del portale non porta l'id degli oggetti: le icone si abbinano agli oggetti per nome, nell'ordine
 * (la seconda icona «Pugnale» va al secondo pugnale). Un nome che non torna resta null: niente bottoni.
 * @param {string[]} nomi   i nomi delle icone, nell'ordine in cui sono disegnate
 * @param {{id:string,name:string}[]} oggetti  gli oggetti candidati, nell'ordine dell'attore
 */
export function abbinaOggetti(nomi, oggetti) {
  const usati = new Set();
  return nomi.map(nome => {
    const o = oggetti.find(x => x.name === nome && !usati.has(x.id));
    if (!o) return null;
    usati.add(o.id);
    return o.id;
  });
}

const ITALIANO = {
  equipaggia: "Equipaggia",
  togli: "Togli",
  sintonizza: "Sintonizza",
  "togli-sintonia": "Togli la sintonia",
  conto: ({ usate, max }) => `${usate} su ${max} oggetti sintonizzati`,
  pieno: ({ usate, max }) => `${usate} su ${max} oggetti sintonizzati: per questo devi toglierne uno`
};

/**
 * I bottoni per un oggetto, o null se non si equipaggia.
 * @param {{equipaggiabile:boolean, equipaggiato:boolean, sintonia:string, sintonizzato:boolean}} o
 * @param {{usate:number, max:number}} sintonia  il conto dell'attore
 * @returns {{bottoni:{azione:string,testo:string,spento:boolean}[], nota:string|null}|null}
 */
export function azioniOggetto(o, { usate, max }, testi = ITALIANO) {
  if (!o.equipaggiabile) return null;
  const b = (azione, spento = false) => ({ azione, testo: testi[azione], spento });
  const bottoni = [b(o.equipaggiato ? "togli" : "equipaggia")];
  let nota = null;
  if (o.sintonia === "required" || o.sintonia === "optional") {
    const pieno = !o.sintonizzato && usate >= max;
    bottoni.push(b(o.sintonizzato ? "togli-sintonia" : "sintonizza", pieno));
    nota = pieno ? testi.pieno({ usate, max }) : testi.conto({ usate, max });
  }
  return { bottoni, nota };
}

/* ---------------- Foundry ---------------- */

/** I dati semplici di un oggetto di dnd5e per azioniOggetto. */
export function statoOggetto(item) {
  const s = item.system ?? {};
  return {
    equipaggiabile: "equipped" in (s._source ?? s),
    equipaggiato: !!s.equipped,
    sintonia: s.attunement ?? "",
    sintonizzato: !!s.attuned
  };
}

export function contoSintonia(actor) {
  const a = actor.system.attributes?.attunement ?? {};
  return { usate: Number(a.value) || 0, max: Number(a.max) || 3 };
}

/** Le voci di testo nella lingua di Foundry. */
export function testiFoundry() {
  const l = k => game.i18n.localize(k);
  return {
    equipaggia: l("FCP.Ogg.Equipaggia"),
    togli: l("FCP.Ogg.Togli"),
    sintonizza: l("FCP.Ogg.Sintonizza"),
    "togli-sintonia": l("FCP.Ogg.TogliSintonia"),
    conto: d => game.i18n.format("FCP.Ogg.Conto", d),
    pieno: d => game.i18n.format("FCP.Ogg.Pieno", d)
  };
}

/** Scrive l'azione sull'oggetto. */
export function applicaAzione(item, azione) {
  const campo = {
    equipaggia: { "system.equipped": true },
    togli: { "system.equipped": false },
    sintonizza: { "system.attuned": true },
    "togli-sintonia": { "system.attuned": false }
  }[azione];
  return campo ? item.update(campo) : null;
}

/**
 * Spegne il bottone mentre l'aggiornamento e' in volo. Di solito il ridisegno lo sostituisce; se l'aggiornamento non
 * cambia niente (un'altra finestra l'aveva gia' fatto) il ridisegno non arriva e il bottone torna attivo qui.
 */
export async function suBottone(b, fn) {
  b.disabled = true;
  try {
    return await fn();
  } finally {
    if (b.isConnected) b.disabled = false;
  }
}
