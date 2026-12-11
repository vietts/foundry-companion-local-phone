import test from "node:test";
import assert from "node:assert/strict";

// Dalla revisione del ramo: ogni test riproduce un difetto trovato.

test("incantesimo da oggetto: la copia si ritrova anche se il compendio d'origine non torna", async () => {
  const { installaCopiaRitrovata } = await import("../scripts/app/doppioni.mjs");
  const copia = { type: "spell", name: "Passo velato", getFlag: (s, k) => s === "dnd5e" && k === "cachedFor" ? ".Item.passi.Activity.c" : undefined };
  const altra = { type: "spell", name: "Scudo", getFlag: () => undefined };
  class Cast {
    constructor(rel) { this.relativeUUID = rel; this.actor = { items: [altra, copia] }; }
    get cachedSpell() { return undefined; } // dnd5e: sourcedItems non la trova
  }
  installaCopiaRitrovata(Cast);
  assert.equal(new Cast(".Item.passi.Activity.c").cachedSpell, copia);
  assert.equal(new Cast(".Item.libro.Activity.x").cachedSpell, undefined);
  installaCopiaRitrovata(Cast); // due volte: non si avvolge due volte
  assert.equal(new Cast(".Item.passi.Activity.c").cachedSpell, copia);
});

test("incantesimo da oggetto: se dnd5e la trova da sé, vale la sua", async () => {
  const { installaCopiaRitrovata } = await import("../scripts/app/doppioni.mjs");
  const sua = { name: "sua" };
  class Cast {
    constructor() { this.relativeUUID = ".x"; this.actor = { items: [] }; }
    get cachedSpell() { return sua; }
  }
  installaCopiaRitrovata(Cast);
  assert.equal(new Cast().cachedSpell, sua);
});

test("riposo lungo di gruppo: la finestra degli incantesimi si apre a chi gioca il PG, non al master", async () => {
  const { apriDopoRiposo } = await import("../scripts/scheda-tavolo/regole.mjs");
  const master = { id: "gm", isGM: true };
  const ayla = { id: "p1", isGM: false };
  const pg = { isOwner: true, ownership: { default: 0, gm: 3, p1: 3 } };
  const utenti = [master, ayla];
  assert.equal(apriDopoRiposo(pg, master, utenti), false);
  assert.equal(apriDopoRiposo(pg, ayla, utenti), true);
  const pgDelMaster = { isOwner: true, ownership: { default: 0, gm: 3 } };
  assert.equal(apriDopoRiposo(pgDelMaster, master, utenti), true);
  assert.equal(apriDopoRiposo({ isOwner: false, ownership: {} }, ayla, utenti), false);
});

test("equipaggia: se l'aggiornamento non cambia niente il bottone torna attivo", async () => {
  const { suBottone } = await import("../scripts/scheda-tavolo/equip.mjs");
  const b = { disabled: false, isConnected: true };
  let durante;
  await suBottone(b, async () => { durante = b.disabled; });
  assert.equal(durante, true);
  assert.equal(b.disabled, false);
  const fallito = { disabled: false, isConnected: true };
  await assert.rejects(suBottone(fallito, async () => { throw new Error("no"); }));
  assert.equal(fallito.disabled, false);
  const sostituito = { disabled: false, isConnected: false };
  await suBottone(sostituito, async () => {});
  assert.equal(sostituito.disabled, true, "il bottone vecchio, tolto dal ridisegno, non si tocca");
});

test("riquadro dell'oggetto ridisegnato: resta dove si stava leggendo e col fuoco sul bottone", async () => {
  const { rifaiConservando } = await import("../scripts/scheda-tavolo/monta.mjs");
  const doc = { activeElement: null };
  const bottone = (azione) => ({ dataset: { fsOgg: azione }, focus() { doc.activeElement = this; } });
  let bottoni = [bottone("togli")];
  doc.activeElement = bottoni[0];
  const pannello = {
    ownerDocument: doc, scrollTop: 240,
    contains: (x) => bottoni.includes(x),
    querySelectorAll: () => bottoni
  };
  rifaiConservando(pannello, () => { bottoni = [bottone("togli")]; pannello.scrollTop = 0; doc.activeElement = null; });
  assert.equal(pannello.scrollTop, 240);
  assert.equal(doc.activeElement, bottoni[0]);
});
