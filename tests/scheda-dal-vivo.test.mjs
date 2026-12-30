// Ai tavoli dal vivo la scheda del tavolo non tira e non scrive in chat: spende soltanto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dadiAccesi, daSpendere, segnaCosto, soloCosto, spendeSenzaTiri, usaZitto } from "../scripts/scheda-tavolo/dal-vivo.mjs";
import { comandiDaRighe } from "../scripts/scheda-tavolo/dh/disegno.mjs";

const leggi = v => k => v[k];

test("dadi: la scelta del dispositivo vince, poi l'impostazione del master; di partenza spenti", () => {
  assert.equal(dadiAccesi(leggi({})), false);
  assert.equal(dadiAccesi(leggi({ diceAll: true })), true);
  assert.equal(dadiAccesi(leggi({ digitalDice: true })), true);
  assert.equal(dadiAccesi(leggi({ diceAll: true, diceChoice: "off" })), false);
  assert.equal(dadiAccesi(leggi({ diceChoice: "on" })), true);
});

test("c'è da spendere solo se parte uno slot, un uso o una concentrazione: un'arma normale no", () => {
  const att = (extra = {}) => ({ consumption: { targets: [] }, uses: {}, duration: {}, ...extra });
  const item = (type, system, attivita) => ({ type, system: { uses: {}, ...system, activities: new Map(attivita.map((a, i) => [String(i), a])) } });
  assert.equal(daSpendere(item("weapon", {}, [att()])), false);
  assert.equal(daSpendere(item("spell", { level: 0 }, [att()])), false);
  assert.equal(daSpendere(item("spell", { level: 2 }, [att()])), true);
  assert.equal(daSpendere(item("spell", { level: 0 }, [att({ duration: { concentration: true } })])), true);
  assert.equal(daSpendere(item("consumable", { uses: { max: "1" } }, [att()])), true);
  assert.equal(daSpendere(item("feat", {}, [att({ consumption: { targets: [{}] } })])), true);
  assert.equal(daSpendere(item("loot", {}, [])), false);
});

test("usare in silenzio: niente chat, niente tiri a seguire, niente area sulla mappa", async () => {
  const chiamate = [];
  await usaZitto({ use: async (...a) => chiamate.push(a) }, { tipo: "click" });
  const [usage, dialog, message] = chiamate[0];
  assert.equal(usage.subsequentActions, false);
  assert.equal(usage.create.measuredTemplate, false);
  assert.deepEqual(dialog, {});
  assert.equal(message.create, false);
});

test("Daggerheart dal vivo: restano le capacità che spendono o trasformano; chi tira si segna solo il costo", () => {
  const azione = (extra = {}) => ({ cost: [], uses: {}, ...extra });
  const forma = azione({ type: "beastform", cost: [{ value: 1 }] });
  const actor = {
    system: { attack: { roll: { type: "attack" } } },
    items: new Map([["druido", { system: { actions: new Map([["f", forma]]), actionsList: [forma] } }],
      ["spada", { system: { attack: azione({ roll: { type: "attack" } }), actionsList: [] } }],
      ["carta", { system: { actions: new Map([["t", azione({ roll: { type: "spellcast" }, cost: [{}] })]]), actionsList: [] } }],
      ["pozione", { system: { actionsList: [azione({ uses: { max: "1" } })] } }]])
  };
  const riga = (itemId, actionId) => ({ id: itemId, action: "useItem", data: actionId ? { "action-id": actionId } : {} });
  assert.equal(spendeSenzaTiri(actor, riga("druido", "f")), true);
  assert.equal(spendeSenzaTiri(actor, riga("pozione")), true);
  assert.equal(spendeSenzaTiri(actor, riga("spada", "attack")), false);
  assert.equal(spendeSenzaTiri(actor, riga("carta", "t")), true, "tira ma costa Speranza: il costo va segnato");
  assert.equal(spendeSenzaTiri(actor, riga("x", "unarmed")), false);
  const out = comandiDaRighe([{ groups: [{ items: [{ id: "druido.f", action: "useItem", actionLabel: "Usa", name: "Forma", spende: true },
    { id: "spada", action: "useItem", actionLabel: "Attacca", name: "Spada" }] }] }], { dadi: false });
  assert.deepEqual([out.druido.map(c => c.testo), out.spada], [["Usa"], []]);
});

test("chi tira, ferisce o cura si segna solo il costo; le altre passano dal sistema", () => {
  assert.equal(soloCosto({ roll: { type: "attack" } }), true);
  assert.equal(soloCosto({ damage: { main: {} } }), true);
  assert.equal(soloCosto({ damage: { resources: { hitPoints: {} } } }), true);
  assert.equal(soloCosto({ type: "beastform", roll: {}, damage: { resources: {} } }), false);
});

test("segnare il costo: spende Speranza e usi senza tirare; se non basta, non spende", async () => {
  const speso = [];
  const azione = basta => ({ prepareConfig: async () => ({
    uses: { max: "1" }, testSufficientResources: () => basta, testSufficientUses: () => true,
    spendResources: async function (o) { speso.push([o.alwaysConsume, this.uses.enabled]); }
  }) });
  assert.equal(await segnaCosto(azione(true)), true);
  assert.equal(await segnaCosto(azione(false)), false);
  assert.deepEqual(speso, [[true, true]]);
});
