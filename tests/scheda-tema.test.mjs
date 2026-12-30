// Il vestito delle finestre: chi lo prende. Foundry e documento finti, senza DOM.
import { test } from "node:test";
import assert from "node:assert/strict";

const ganci = {};
globalThis.Hooks = { on: (nome, fn) => (ganci[nome] ??= []).push(fn) };
globalThis.document = { body: { classList: { contains: () => false } }, getElementById: () => ({}) };
globalThis.game = { modules: { get: () => ({ version: "prova" }) }, settings: { get: () => ({}) } };
globalThis.foundry = { utils: { getRoute: p => `/${p}` } };
globalThis.fromUuidSync = uuid => (uuid === "Actor.dh" ? attore("SchedaTavoloDh") : null);

const { haSchedaTavolo, installaTemaWizard } = await import("../scripts/scheda-tavolo/tema.mjs");

function attore(scheda) {
  return { id: "a1", documentName: "Actor", type: "character", getFlag: () => scheda && `foundry-companion-local-phone.${scheda}` };
}
function elemento() {
  const classi = new Set();
  return { ownerDocument: globalThis.document, classList: { add: c => classi.add(c), contains: c => classi.has(c) }, style: { setProperty() {} } };
}
const render = (nome, app) => { const el = elemento(); for (const fn of ganci[`render${nome}`] ?? []) fn(app, el); return el; };

test("la scheda del tavolo vale in D&D e in Daggerheart", () => {
  assert.equal(haSchedaTavolo(attore("SchedaTavoloDnd")), true);
  assert.equal(haSchedaTavolo(attore("SchedaTavoloDh")), true);
  assert.equal(haSchedaTavolo(attore("AltraScheda")), false);
});

test("le finestre di un PG con la scheda del tavolo prendono il vestito", () => {
  installaTemaWizard();
  const pg = attore("SchedaTavoloDh");
  for (const nome of ["D20RollDialog", "DamageReductionDialog", "DhpDowntime", "DhDeathMove", "RollConfigurationDialog", "ShortRestDialog"]) {
    assert.ok(render(nome, { actor: pg }).classList.contains("fs-tema"), nome);
  }
  // dnd5e: la scelta dell'attivita' conosce solo l'oggetto; i danni di Daggerheart solo l'uuid di chi attacca
  assert.ok(render("ActivityChoiceDialog", { item: { documentName: "Item", actor: pg } }).classList.contains("fs-tema"));
  assert.ok(render("DamageDialog", { config: { source: { actor: "Actor.dh" } } }).classList.contains("fs-tema"));
});

test("le finestre degli altri PG, e degli avversari, restano com'erano", () => {
  installaTemaWizard();
  assert.equal(render("D20RollDialog", { actor: attore(null) }).classList.contains("fs-tema"), false);
  assert.equal(render("D20RollDialog", {}).classList.contains("fs-tema"), false);
});
