// Trascinare oggetti sulla Scheda del tavolo: quando si usano le funzioni di dnd5e e quando si torna a Foundry.
import { test } from "node:test";
import assert from "node:assert/strict";
import { METODI_DND5E, portaDati, protoDnd5e, tipiRifiutati } from "../scripts/scheda-tavolo/trascina.mjs";

const sistemaCon = (metodi, statici = {}) => {
  class CharacterActorSheet {}
  for (const m of metodi) CharacterActorSheet.prototype[m] = () => {};
  Object.assign(CharacterActorSheet, statici);
  return { applications: { actor: { CharacterActorSheet } } };
};

test("le funzioni di dnd5e si usano solo se ci sono tutte", () => {
  assert.ok(protoDnd5e(sistemaCon(METODI_DND5E)));
  for (const manca of METODI_DND5E) assert.equal(protoDnd5e(sistemaCon(METODI_DND5E.filter(m => m !== manca))), null, manca);
  assert.equal(protoDnd5e(undefined), null);
  assert.equal(protoDnd5e({}), null);
});

test("i tipi rifiutati sono quelli della scheda PG di dnd5e, o nessuno", () => {
  assert.deepEqual([...tipiRifiutati(sistemaCon([], { unsupportedItemTypes: new Set(["facility"]) }))], ["facility"]);
  assert.equal(tipiRifiutati(undefined).size, 0);
});

test("si illumina solo per i dati di Foundry, non per un file dal desktop", () => {
  assert.equal(portaDati({ dataTransfer: { types: ["text/plain"] } }), true);
  assert.equal(portaDati({ dataTransfer: { types: ["Files"] } }), false);
  assert.equal(portaDati({}), false);
});
