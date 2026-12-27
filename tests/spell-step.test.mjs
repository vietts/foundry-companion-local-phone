// La finestra degli incantesimi vera, montata in jsdom su un personaggio finto: conti, righe e passaggi di livello.
import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const MOD = "foundry-companion-local-phone";
const LIVELLI = { "minor-illusion": 0, light: 0, "fire-bolt": 0, guidance: 0, alarm: 1, "detect-magic": 1, eyebite: 6, forcecage: 7 };
for (let i = 1; i <= 20; i++) LIVELLI[`libro-${i}`] = 1;
const indice = new Map(Object.entries(LIVELLI).map(([id, level]) => [id, { _id: id, name: id, img: "", type: "spell", system: { identifier: id, level, properties: level === 1 ? ["ritual"] : [] } }]));
const lista = { name: "lista", indexes: [...indice.keys()].map(id => ({ uuid: `C.${id}`, _id: id, pack: "p" })) };

const ganci = {};
globalThis.document = new JSDOM("<body></body>").window.document;
globalThis.Hooks = { on: (nome, fn) => { ganci[nome] = fn; } };
globalThis.foundry = { utils: { escapeHTML: s => s } };
globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } };
globalThis.CONFIG = { DND5E: {} };
globalThis.dnd5e = { registry: { spellLists: { forType: () => lista } } };
globalThis.game = {
  system: { id: "dnd5e" }, i18n: { lang: "it", localize: k => k, format: k => k }, settings: { get: () => ({}) },
  packs: { get: () => ({ getIndex: async () => indice }) }
};
const { installSpellStep, openSpellStep } = await import("../scripts/app/spell-step.mjs");
installSpellStep();

const incantesimo = (id, system = {}, flags = {}) => ({ id: `i-${id}-${Math.random()}`, uuid: `A.${id}.${Math.random()}`, type: "spell", name: id, img: "", system: { identifier: id, level: LIVELLI[id], prepared: 0, ...system }, flags });
const feat = id => ({ id, type: "feat", name: id, system: { identifier: id, type: { value: "class" } } });

function pg(cls, levels, items) {
  const classe = { id: "cls", type: "class", name: cls, identifier: cls, system: { levels, spellcasting: { progression: cls === "warlock" ? "pact" : "full", type: cls === "warlock" ? "pact" : "spell", preparation: { max: 9 } } } };
  const sub = { id: "sub", type: "subclass", name: "sub", identifier: "sub", system: { spellcasting: { progression: "none" } } };
  classe.subclass = sub;
  const m = new Map([classe, sub, ...items].map(i => [i.id, i]));
  const flags = {};
  return {
    id: "pg", type: "character", name: "Prova", isOwner: true, classes: { [cls]: classe }, m, flags,
    items: { get: id => m.get(id), filter: fn => [...m.values()].filter(fn), [Symbol.iterator]: () => m.values() },
    system: { scale: { [cls]: { "cantrips-known": { value: 3 } } }, spells: { spell1: { max: 4 }, pact: { max: 2, level: 5 } } },
    getFlag: (s, k) => flags[k],
    setFlag: async (s, k, v) => { flags[k] = { ...flags[k], ...v }; },
    deleteEmbeddedDocuments: async (t, ids) => ids.forEach(id => m.delete(id))
  };
}

/** Un passaggio di livello con i passi di dnd5e: in discesa quelli all'indietro, e alla fine sempre uno in avanti. */
async function livello(actor, delta) {
  const item = actor.m.get("cls");
  const da = item.system.levels;
  const steps = [];
  for (let l = 1; l <= delta; l++) steps.push({ type: "forward", class: { item, level: da + l } });
  for (let l = 0; l > delta; l--) steps.push({ type: "reverse", class: { item, level: da + l } });
  steps.push({ type: "forward", automatic: true, class: { item, level: da + delta } });
  const manager = { actor, steps };
  ganci["dnd5e.preAdvancementManagerComplete"](manager);
  item.system.levels += delta;
  ganci["dnd5e.advancementManagerComplete"](manager);
  await new Promise(r => setTimeout(r, 350));
}

const daMago = { sourceItem: "class:wizard" };
const scelto = (id, pool) => incantesimo(id, { sourceItem: "class:warlock", prepared: 2 }, { [MOD]: { pool } });

test("mago: scendere di livello non apre la finestra e risalire non regala scelte", async () => {
  const a = pg("wizard", 5, [feat("divination-savant"), ...Array.from({ length: 17 }, (_, i) => incantesimo(`libro-${i + 1}`, daMago))]);
  await livello(a, -1);
  assert.equal(document.querySelector("#fcp-picker"), null);
  assert.deepEqual(a.flags.spellbook.cls, { level: 4, total: 14, ahead: 3 });
  await livello(a, 1);
  assert.ok(document.querySelector("#fcp-picker"));
  assert.equal(a.flags.spellbook.cls.total, 17);
  document.querySelector("#fcp-picker").remove();
});

test("supplica cambiata: gli incantesimi del Tomo si possono togliere, e non contano", async () => {
  const a = pg("warlock", 5, [scelto("light", "pact-of-the-tome"), scelto("alarm", "pact-of-the-tome")]);
  const w = await openSpellStep(a);
  assert.deepEqual(w.counts(), { cantrips: 0, prepared: 0, book: 0 });
  const righe = w.rows.filter(r => r.orphan);
  assert.equal(righe.length, 2);
  assert.match(w.rowHtml(righe[0]), /FCP\.Spells\.Orphan/);
  for (const r of righe) r.state = w.next(r).state;
  assert.equal(w.next(righe[0]).state, "chosen"); // ci si può ripensare
  await w.apply();
  assert.deepEqual([...a.m.values()].filter(i => i.type === "spell"), []);
});

test("Arcanum di un livello perso: resta visibile e si può togliere", async () => {
  const a = pg("warlock", 12, [feat("mystic-arcanum"), scelto("eyebite", "mystic-arcanum"), scelto("forcecage", "mystic-arcanum")]);
  const w = await openSpellStep(a);
  const riga = id => w.rows.find(r => r.pool && r.item && r.key === id);
  assert.equal(riga("eyebite").orphan, false);
  assert.equal(riga("forcecage").orphan, true);
  assert.equal(w.next(riga("forcecage")).state, "none");
  w.close();
});

test("illusionista: la copia della sottoclasse non nasconde il trucchetto già scelto", async () => {
  for (const sourceItem of ["class:wizard", ""]) {
    const a = pg("wizard", 3, [feat("improved-illusions"), ...["minor-illusion", "light", "fire-bolt"].map(id => incantesimo(id, { ...daMago, prepared: 1 })),
      incantesimo("minor-illusion", { sourceItem }, { dnd5e: { advancementOrigin: "sub.x" } })]);
    const w = await openSpellStep(a);
    assert.equal(w.counts().cantrips, 3);
    assert.deepEqual(w.pools.map(p => p.id), ["improved-illusions"]);
    const copie = w.rows.filter(r => !r.pool && r.key === "minor-illusion").map(r => [r.state, r.locked]);
    assert.deepEqual(copie.sort(), [["always", true], ["known", false]]);
    w.close();
  }
});

test("illusionista che ha Illusione minore dalla specie: riceve un altro trucchetto", async () => {
  const a = pg("wizard", 3, [feat("improved-illusions"), { id: "razza", type: "race", name: "Gnomo", system: {} },
    incantesimo("minor-illusion", { sourceItem: "race:gnome" }, { dnd5e: { advancementOrigin: "razza.x" } }),
    incantesimo("minor-illusion", daMago, { dnd5e: { advancementOrigin: "sub.x" } })]);
  const w = await openSpellStep(a);
  assert.deepEqual(w.pools.map(p => p.id), ["improved-illusions"]);
  assert.equal(w.counts().cantrips, 0);
  // Illusione minore non si riprende: c'è già
  assert.ok(w.next(w.rows.find(r => r.pool && r.key === "minor-illusion")).warn);
  w.close();
});
