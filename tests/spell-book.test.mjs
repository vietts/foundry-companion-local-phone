import test from "node:test";
import assert from "node:assert/strict";
import { bookAfterLevelUp, bookSize, bookTarget, cantripsInScale, hasSavant, outsideSource } from "../scripts/app/spell-book.mjs";

const actor = (...items) => { const m = new Map(items.map(i => [i.id, i])); return { items: { get: id => m.get(id), [Symbol.iterator]: () => m.values() } }; };
const feat = { id: "talento", type: "feat", name: "Iniziato alla magia", system: { type: { value: "feat" } } };
const feature = { id: "priv", type: "feat", name: "Privilegio", system: { type: { value: "class" } } };
const sub = { id: "sotto", type: "subclass", name: "Signore Fatato", system: {} };
const race = { id: "specie", type: "race", name: "Elfo", system: {} };
const spell = (sourceItem, dnd5e = {}) => ({ type: "spell", system: { sourceItem }, flags: { dnd5e } });
const pg = actor(feat, feature, sub, race);

test("gli incantesimi di talenti e specie non sono della classe, anche con la fonte sbagliata o vuota", () => {
  assert.equal(outsideSource(pg, spell("feat:magic-initiate")), true);
  assert.equal(outsideSource(pg, spell("class:wizard", { advancementOrigin: "talento.x" })), feat);
  assert.equal(outsideSource(pg, spell("", { advancementOrigin: "talento.x" })), feat);
  assert.equal(outsideSource(pg, spell("class:wizard", { advancementOrigin: "specie.x" })), race);
  assert.equal(outsideSource(pg, spell("equipment:pietre", { cachedFor: ".Item.priv.Activity.y" })), feature);
});

test("gli incantesimi di classe, sottoclasse e privilegi restano della classe", () => {
  assert.equal(outsideSource(pg, spell("class:wizard")), null);
  assert.equal(outsideSource(pg, spell("")), null);
  assert.equal(outsideSource(pg, spell("class:warlock", { advancementOrigin: "sotto.x" })), null);
  assert.equal(outsideSource(pg, spell("class:wizard", { advancementOrigin: "priv.x" })), null);
  assert.equal(outsideSource(pg, spell("class:wizard", { advancementOrigin: "cancellato.x" })), null);
});

test("il libro del mago: sei, poi due a livello; il sapiente aggiunge i suoi", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(l => bookSize(l)), [6, 8, 10, 12, 14]);
  assert.deepEqual([1, 2, 3, 4, 5, 7, 17, 20].map(l => bookSize(l, true)), [6, 8, 12, 14, 17, 22, 47, 53]);
  assert.equal(hasSavant(actor({ id: "d", type: "feat", system: { identifier: "divination-savant" } })), true);
  assert.equal(hasSavant(pg), false);
});

test("un incantesimo copiato in più non mangia le scelte del livello dopo", () => {
  const saved = bookAfterLevelUp(15, 4, 5, true);
  assert.deepEqual(saved, { level: 5, total: 18 });
  assert.equal(bookTarget(5, true, saved), 18);
  assert.equal(bookTarget(5, true, undefined), 17);
  assert.equal(bookTarget(6, true, saved), 19); // vale solo per quel livello
  assert.equal(bookTarget(5, true, bookAfterLevelUp(10, 4, 5, true)), 17); // libro incompleto: si recupera
});

test("trucchetti: il +1 del Taumaturgo si somma anche se la classe tradotta usa un altro nome", () => {
  assert.equal(cantripsInScale({ "trucchetti-conosciuti": { value: 3 }, "cantrips-known": { value: 1 }, "max-prepared": { value: 4 } }), 4);
  assert.equal(cantripsInScale({ "cantrips-known": 1, "trucchetti-conosciuti": { value: 2 } }), 3);
  assert.equal(cantripsInScale({ "cantrips-known": { value: 4 } }), 4);
  assert.equal(cantripsInScale({ "max-prepared": { value: 4 }, "cantrips-known": null }), null);
  assert.equal(cantripsInScale(undefined), null);
});
