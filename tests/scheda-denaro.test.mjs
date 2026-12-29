import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { casellaDenaro, salvaDenaro, scrittoDenaro } from "../scripts/scheda-tavolo/denaro.mjs";

test("monete scritte: un numero sostituisce, +N aggiunge, -N toglie, mai sotto zero", () => {
  assert.equal(scrittoDenaro("30", 512), 30);
  assert.equal(scrittoDenaro("+10", 512), 522);
  assert.equal(scrittoDenaro("-12", 512), 500);
  assert.equal(scrittoDenaro("", 512), 0);
  assert.equal(scrittoDenaro("-600", 512), null);
  assert.equal(scrittoDenaro("dieci", 512), null);
});

test("cinque caselle al posto del testo, anche per chi non ha monete", () => {
  const doc = new JSDOM(`<div><section data-sezione="inventario"></section></div>`).window.document;
  casellaDenaro(doc.body, { gp: 8 }, { titolo: "Denaro", sigle: { pp: "mp", gp: "mo", ep: "me", sp: "ma", cp: "mr" } });
  const caselle = [...doc.querySelectorAll('[data-sezione="denaro"] input')];
  assert.deepEqual(caselle.map(i => [i.dataset.moneta, i.value]), [["pp", "0"], ["gp", "8"], ["ep", "0"], ["sp", "0"], ["cp", "0"]]);
});

test("salva solo la moneta toccata, e solo per chi possiede il PG", async () => {
  const scritti = [];
  const actor = { isOwner: true, system: { currency: { gp: 8 } }, update: async d => scritti.push(d) };
  await salvaDenaro(actor, { value: "+5", dataset: { moneta: "gp" } });
  const male = { value: "-99", dataset: { moneta: "gp" } };
  await salvaDenaro(actor, male);
  assert.equal(male.value, "8");
  await salvaDenaro({ ...actor, isOwner: false }, { value: "1", dataset: { moneta: "gp" } });
  assert.deepEqual(scritti, [{ "system.currency.gp": 13 }]);
});
