import { test } from "node:test";
import assert from "node:assert/strict";
import { segnaFurtivo } from "../scripts/scheda-tavolo/poteri.mjs";
import { h, testoDi, tutti } from "../scripts/scheda-tavolo/portale/schede-vista.mjs";

const albero = () => h("div", {}, h("div", { class: "dati" }, h("div", { class: "dato" }, "Iniziativa")));
const dadi = n => tutti(n, x => x.props?.class === "dato dato--furtivo");

test("il ladro vede il dado di attacco furtivo accanto agli altri numeri", () => {
  const actor = { system: { scale: { rogue: { "sneak-attack": { formula: "3d6" } } } }, items: [{ name: "Attacco furtivo", system: { identifier: "sneak-attack" } }] };
  const a = segnaFurtivo(albero(), actor, "Furtivo");
  assert.equal(testoDi(dadi(a)[0]).replace(/\s+/g, " ").trim(), "Attacco furtivo 3d6");
});

test("chi non è un ladro non ha il riquadro", () => {
  assert.equal(dadi(segnaFurtivo(albero(), { system: { scale: {} }, items: [] }, "Furtivo")).length, 0);
});
