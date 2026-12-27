import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dadoRiserva, poteriDi, statoPreparato } from "../scripts/scheda-tavolo/poteri.mjs";
import { disegnoDnd } from "../scripts/scheda-tavolo/dnd/disegno.mjs";
import { tutti } from "../scripts/scheda-tavolo/portale/schede-vista.mjs";

const inc = system => ({ type: "spell", system });
const psi = [
  { id: "a", name: "Campo protettivo", canUse: true, activation: { type: "reaction", condition: "Quando subisce danni" }, labels: { activation: "Reazione" }, uses: { max: "", value: 0 } },
  { id: "b", name: "Colpo psionico", canUse: true, activation: { type: "action" }, labels: { activation: "Azione" }, uses: { max: "" } },
  { id: "c", name: "Movimento telecinetico", canUse: true, activation: { type: "action" }, uses: { max: 1, value: 1 } },
  { id: "d", name: "Troppo presto", canUse: false }
];

test("preparato, sempre, no; trucchetti e innati non si segnano", () => {
  assert.equal(statoPreparato(inc({ level: 1, prepared: 0, canPrepare: true })), "no");
  assert.equal(statoPreparato(inc({ level: 1, prepared: 1, canPrepare: true })), "preparato");
  assert.equal(statoPreparato(inc({ level: 2, prepared: 2, canPrepare: true })), "sempre");
  assert.equal(statoPreparato(inc({ level: 0, prepared: 1, canPrepare: true })), null);
  assert.equal(statoPreparato(inc({ level: 1, prepared: 0, canPrepare: false, method: "innate" })), null);
  assert.equal(statoPreparato(inc({ level: 1, prepared: 0, method: "pact" })), "no");
  assert.equal(statoPreparato({ ...inc({ level: 3, prepared: 0, canPrepare: true }), flags: { dnd5e: { cachedFor: ".Item.x.Activity.y" } } }), null);
});

test("i poteri di una capacità con più attività, solo quelli usabili", () => {
  const p = poteriDi({ type: "feat", name: "Potere psionico", system: { activities: psi } });
  assert.deepEqual(p.map(x => [x.nome, x.tempo, x.usi]), [["Campo protettivo", "Reazione", null], ["Colpo psionico", null, null], ["Movimento telecinetico", null, "1/1"]]);
  assert.deepEqual(poteriDi({ type: "feat", system: { activities: psi.slice(0, 1) } }), []);
  assert.deepEqual(poteriDi({ type: "weapon", system: { activities: psi } }), []);
  assert.deepEqual(poteriDi({ type: "equipment", system: { activities: psi, identified: false } }), []);
});

test("il dado della riserva viene dalla scala", () => {
  const scale = { "psi-warrior": { die: { number: 4, faces: 6 } } };
  assert.equal(dadoRiserva({ _source: { system: { uses: { max: "@scale.psi-warrior.die.number" } } } }, scale), "d6");
  assert.equal(dadoRiserva({ _source: { system: { uses: { max: "@prof" } } } }, scale), null);
});

test("telefono: l'icona dell'incantesimo dice se è preparato", () => {
  const s = JSON.parse(readFileSync(new URL("./fixtures/scheda-dnd5e.json", import.meta.url), "utf8"));
  const oggetti = { incantesimi: s.dnd.incantesimi.elenco.map((x, i) => ({ id: `i${i}`, name: x.nome, prep: ["no", "preparato", "sempre", null][i % 4] })) };
  const con = c => tutti(disegnoDnd(s, { mio: true, oggetti }), n => (n.props?.class ?? "").split(" ").includes(c)).length;
  const conta = p => oggetti.incantesimi.filter(x => x.prep === p).length;
  assert.equal(con("fs-prep--no"), conta("no"));
  assert.equal(con("fs-prep--sempre"), conta("sempre"));
  assert.equal(con("fs-prep"), conta("no") + conta("sempre") + conta("preparato"));
});
