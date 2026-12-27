import test from "node:test";
import assert from "node:assert/strict";
import { bookAfterLevelDown, bookAfterLevelUp, bookSize, bookTarget, cantripsInScale, hasSavant, outsideSource } from "../scripts/app/spell-book.mjs";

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

test("Telecinesi: Mano magica aggiunta a mano è del talento, una seconda copia è della classe", () => {
  const telecinesi = { id: "tele", type: "feat", system: { identifier: "telekinetic", type: { value: "feat" } } };
  const mano = id => ({ id, type: "spell", system: { identifier: "mage-hand", sourceItem: "class:wizard" } });
  const [a, b] = [mano("a"), mano("b")];
  assert.equal(outsideSource(actor(telecinesi, a, b), a), telecinesi);
  assert.equal(outsideSource(actor(telecinesi, a, b), b), null);
  assert.equal(outsideSource(actor(a), a), null);
});

test("il libro del mago: sei, poi due a livello; il sapiente aggiunge i suoi", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(l => bookSize(l)), [6, 8, 10, 12, 14]);
  assert.deepEqual([1, 2, 3, 4, 5, 7, 17, 20].map(l => bookSize(l, true)), [6, 8, 12, 14, 17, 22, 47, 53]);
  assert.equal(hasSavant(actor({ id: "d", type: "feat", system: { identifier: "divination-savant" } })), true);
  assert.equal(hasSavant(pg), false);
});

test("un incantesimo copiato in più non mangia le scelte del livello dopo", () => {
  const saved = bookAfterLevelUp(15, 4, 5, true);
  assert.deepEqual(saved, { level: 5, total: 18, ahead: 0 });
  assert.equal(bookTarget(5, true, saved), 18);
  assert.equal(bookTarget(5, true, undefined), 17);
  assert.equal(bookTarget(6, true, saved), 19); // vale solo per quel livello
  assert.equal(bookTarget(5, true, bookAfterLevelUp(10, 4, 5, true)), 17); // libro incompleto: si recupera
});

test("scendere di livello e risalire non regala incantesimi al libro", () => {
  const giu = bookAfterLevelDown(17, 5, 4, true);
  assert.deepEqual(giu, { level: 4, total: 14, ahead: 3 });
  const su = (count, from, to, saved) => bookTarget(to, true, bookAfterLevelUp(count, from, to, true, saved));
  assert.equal(su(17, 4, 5, giu), 17);
  // due livelli giù, uno alla volta, e su insieme
  assert.equal(su(17, 3, 5, bookAfterLevelDown(17, 4, 3, true, giu)), 17);
  // sotto il 3° il sapiente sparisce e poi torna
  assert.equal(su(12, 2, 3, bookAfterLevelDown(12, 3, 2, true)), 12);
  // scelte non finite, o incantesimi tolti dopo la discesa: si recuperano
  assert.equal(su(15, 4, 5, bookAfterLevelDown(15, 5, 4, true)), 17);
  assert.equal(su(14, 4, 5, giu), 17);
  // scelte lasciate a metà con uno copiato in più: al livello dopo ci sono ancora
  assert.equal(bookTarget(6, false, bookAfterLevelUp(13, 5, 6, false, { level: 5, total: 15 })), 17);
  // un incantesimo copiato in più resta in più
  assert.equal(su(18, 4, 5, bookAfterLevelDown(18, 5, 4, true, { level: 5, total: 18 })), 18);
});

test("trucchetti: il +1 del Taumaturgo si somma anche se la classe tradotta usa un altro nome", () => {
  assert.equal(cantripsInScale({ "trucchetti-conosciuti": { value: 3 }, "cantrips-known": { value: 1 }, "max-prepared": { value: 4 } }), 4);
  assert.equal(cantripsInScale({ "cantrips-known": 1, "trucchetti-conosciuti": { value: 2 } }), 3);
  assert.equal(cantripsInScale({ "cantrips-known": { value: 4 } }), 4);
  assert.equal(cantripsInScale({ "max-prepared": { value: 4 }, "cantrips-known": null }), null);
  assert.equal(cantripsInScale(undefined), null);
});
