import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { NOTHING_TO_CHOOSE, SPELL_FEATURES, asPoolSpell, newlyOver, poolOf, slotFor, spellFeatures, spellPools } from "../scripts/app/spell-rules.mjs";
import { CARTELLA, daClassificare } from "../tools/controlla-incantesimi.mjs";

const MOD = "foundry-companion-local-phone";
const feat = id => ({ type: "feat", name: id, system: { identifier: id } });
const spell = (system, flags = {}) => ({ type: "spell", system, flags });
const pg = (...items) => ({ items });

test("Patto del tomo: tre trucchetti e due rituali di 1°, solo nella finestra del warlock", () => {
  const [tomo] = spellPools(pg(feat("pact-of-the-tome")), "warlock", 4, 2);
  assert.deepEqual(tomo.slots.map(s => s.count), [3, 2]);
  assert.equal(slotFor(tomo, 0, false), 0);
  assert.equal(slotFor(tomo, 1, true), 1);
  assert.equal(slotFor(tomo, 1, false), -1);
  assert.equal(slotFor(tomo, 2, true), -1);
  assert.deepEqual(spellPools(pg(feat("pact-of-the-tome")), "bard", 4, 2), []);
});

test("Arcanum mistico: uno per livello dal 6° al 9°, man mano che il warlock sale", () => {
  const livelli = l => spellPools(pg(feat("mystic-arcanum")), "warlock", l, 5)[0].slots.map(s => s.min);
  assert.deepEqual([11, 12, 13, 15, 17, 20].map(livelli), [[6], [6], [6, 7], [6, 7, 8], [6, 7, 8, 9], [6, 7, 8, 9]]);
});

test("Scoperte magiche arriva al livello di slot del bardo; Segreti magici allarga la lista", () => {
  const [s] = spellPools(pg(feat("magical-discoveries")), "bard", 6, 3);
  assert.deepEqual([slotFor(s, 0), slotFor(s, 3), slotFor(s, 4)], [0, 0, -1]);
  assert.deepEqual(spellFeatures(pg(feat("magical-secrets")), "bard").map(f => f.rule.extend), [true]);
  assert.deepEqual(spellPools(pg(feat("magical-secrets")), "bard", 10, 5), []);
});

test("Illusioni migliorate: il trucchetto in più solo se illusione minore c'era già", () => {
  const sotto = { id: "a", type: "subclass", system: {} };
  const specie = { id: "s", type: "race", system: {} };
  const dato = spell({ identifier: "minor-illusion" }, { dnd5e: { advancementOrigin: "a.b" } });
  const diSpecie = spell({ identifier: "minor-illusion" }, { dnd5e: { advancementOrigin: "s.b" } });
  const suo = spell({ identifier: "minor-illusion" });
  assert.equal(spellPools(pg(feat("improved-illusions"), sotto, dato), "wizard", 3, 2).length, 0);
  assert.equal(spellPools(pg(feat("improved-illusions"), sotto, specie, dato, diSpecie), "wizard", 3, 2).length, 1);
  assert.equal(spellPools(pg(feat("improved-illusions"), dato, suo), "wizard", 3, 2).length, 1);
});

test("un incantesimo della scheda ritrova il suo privilegio", () => {
  const pools = spellPools(pg(feat("pact-of-the-tome"), feat("mystic-arcanum")), "warlock", 11, 5);
  const di = s => poolOf(pools, s, MOD)?.id ?? null;
  assert.equal(di(spell({ level: 0, sourceItem: "class:warlock" }, { [MOD]: { pool: "pact-of-the-tome" } })), "pact-of-the-tome");
  assert.equal(di(spell({ level: 1, sourceItem: "feat:pact-of-the-tome" })), "pact-of-the-tome");
  assert.equal(di(spell({ level: 6, sourceItem: "class:warlock" })), "mystic-arcanum");
  assert.equal(di(spell({ level: 6, sourceItem: "class:wizard" })), null);
  assert.equal(di(spell({ level: 6, sourceItem: "" }, { dnd5e: { cachedFor: ".Item.x.Activity.y" } })), null);
  assert.equal(di(spell({ level: 1, sourceItem: "class:warlock" })), null);
});

test("come si scrivono sulla scheda: sempre preparati, e l'arcanum con il suo uso", () => {
  const nuovo = () => ({ system: { activities: { a: { consumption: { spellSlot: true, targets: [] } } } } });
  const opzioni = { cls: "warlock", method: "pact", moduleId: MOD };
  const tomo = asPoolSpell(nuovo(), { id: "pact-of-the-tome", free: false }, opzioni);
  assert.deepEqual([tomo.system.method, tomo.system.prepared, tomo.system.sourceItem], ["pact", 2, "class:warlock"]);
  assert.equal(tomo.flags[MOD].pool, "pact-of-the-tome");
  assert.equal(tomo.system.uses, undefined);
  const arcanum = asPoolSpell(nuovo(), { id: "mystic-arcanum", free: true }, opzioni);
  assert.equal(arcanum.system.method, "innate");
  assert.equal(arcanum.system.uses.max, "1");
  assert.deepEqual(arcanum.system.activities.a.consumption.targets, [{ type: "itemUses", target: "", value: "1" }]);
});

test("una scheda già oltre il numero non blocca la finestra; una scelta in più sì", () => {
  assert.equal(newlyOver(8, 7, 8), false);
  assert.equal(newlyOver(7, 7, 8), false);
  assert.equal(newlyOver(8, 7, 7), true);
  assert.equal(newlyOver(8, null, 0), false);
});

test("nessun privilegio sta in tutte e due le tabelle", () => {
  const letti = Object.values(NOTHING_TO_CHOOSE).flat();
  assert.equal(new Set(letti).size, letti.length);
  assert.deepEqual(letti.filter(id => id in SPELL_FEATURES), []);
});

test("ogni privilegio del manuale che parla di incantesimi è classificato", { skip: !existsSync(CARTELLA) && "pacchetti del manuale assenti" }, () => {
  const { letti, mancano } = daClassificare();
  assert.ok(letti > 200);
  assert.deepEqual([...mancano], []);
});
