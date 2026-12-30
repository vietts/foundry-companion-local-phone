import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { casellaTemp, salvaTemp, tempScritti } from "../scripts/scheda-tavolo/pf.mjs";

test("PF temporanei scritti: un numero vale com'è, vuoto azzera, il resto non si scrive", () => {
  assert.equal(tempScritti("7"), 7);
  assert.equal(tempScritti(" 0 "), 0);
  assert.equal(tempScritti(""), 0);
  assert.equal(tempScritti("-3"), null);
  assert.equal(tempScritti("abc"), null);
  assert.equal(tempScritti("1000"), null);
});

test("la casella sta sotto il cuore, non dentro, e mostra il valore anche quando è zero", () => {
  const doc = new JSDOM(`<div class="riga"><div class="stemma stemma--cuore"></div></div>`).window.document;
  const cuore = doc.querySelector(".stemma--cuore");
  casellaTemp(cuore, 0, "Temporanei");
  const input = doc.querySelector(".fs-pf-col input.fs-temp-casella");
  assert.equal(input.value, "0");
  assert.equal(input.getAttribute("aria-label"), "Temporanei");
  assert.equal(cuore.contains(input), false);
  assert.equal(cuore.parentElement.parentElement.className, "riga");
});

test("salvare: si può anche abbassare e azzerare; un testo sbagliato rimette il valore di prima", async () => {
  const scritti = [];
  const actor = { isOwner: true, system: { attributes: { hp: { temp: 10 } } }, update: async d => scritti.push(d) };
  await salvaTemp(actor, { value: "4" });
  await salvaTemp(actor, { value: "" });
  const sbagliata = { value: "boh" };
  await salvaTemp(actor, sbagliata);
  assert.equal(sbagliata.value, "10");
  assert.deepEqual(scritti, [{ "system.attributes.hp.temp": 4 }, { "system.attributes.hp.temp": 0 }]);
  await salvaTemp({ ...actor, isOwner: false }, { value: "2" });
  assert.equal(scritti.length, 2);
});
