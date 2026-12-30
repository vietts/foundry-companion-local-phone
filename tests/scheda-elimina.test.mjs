import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { applicaElimina, azioniElimina } from "../scripts/scheda-tavolo/elimina.mjs";

const testi = { uno: "Togline 1", elimina: "Elimina", conferma: "Tocca ancora per eliminare" };
const bottone = () => new JSDOM("<button>Elimina</button>").window.document.querySelector("button");
const oggetto = quantita => {
  const fatto = [];
  return { fatto, system: { quantity: quantita }, update: async d => fatto.push(d), delete: async () => fatto.push("delete") };
};

test("una pila si può scalare di uno o eliminare tutta; un pezzo solo si elimina", () => {
  assert.deepEqual(azioniElimina(3, testi).map(a => a.azione), ["togli-uno", "elimina"]);
  assert.deepEqual(azioniElimina(1, testi).map(a => a.azione), ["elimina"]);
});

test("eliminare chiede un secondo tocco sullo stesso bottone", async () => {
  const item = oggetto(1), b = bottone();
  await applicaElimina(item, "elimina", b, testi);
  assert.deepEqual(item.fatto, []);
  assert.equal(b.textContent, "Tocca ancora per eliminare");
  await applicaElimina(item, "elimina", b, testi);
  assert.deepEqual(item.fatto, ["delete"]);
});

test("togline uno scala la quantità senza eliminare", async () => {
  const item = oggetto(3);
  await applicaElimina(item, "togli-uno", bottone(), testi);
  assert.deepEqual(item.fatto, [{ "system.quantity": 2 }]);
});
