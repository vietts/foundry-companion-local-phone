// La Scheda del tavolo montata davvero in jsdom, con un Foundry finto (ActorSheetV2, game.i18n dal vero
// lang/it.json, CONFIG.DND5E) e il PG d'esempio di tests/fixtures/scheda-dnd5e.json. Clicca come al tavolo.
// Serve jsdom (`npm install`): senza, i test si saltano da soli.
// Se la scheda inizia a usare altro di Foundry e qui esce un `undefined`, si allarga il finto, non si toglie il test.
import { test as testNode } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { JSDOM } = await import("jsdom").catch(() => ({}));
const test = JSDOM ? testNode : nome => testNode(nome, { skip: "jsdom non installato (npm install)" }, () => {});
const REPO = new URL("..", import.meta.url);
const delRepo = p => new URL(p, REPO);

const notifiche = [];
let SchedaTavoloDnd, scheda, window;
if (JSDOM) {
  ({ window } = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true }));
  globalThis.document = window.document;
  globalThis.CSS = { escape: s => String(s).replace(/"/g, '\\"') };
  for (const k of ["HTMLElement", "Element", "Node", "MouseEvent", "KeyboardEvent"]) globalThis[k] = window[k];

  const it = JSON.parse(readFileSync(delRepo("lang/it.json"), "utf8"));
  globalThis.game = {
    system: { id: "dnd5e" },
    modules: { get: () => ({ version: "prova" }) },
    i18n: {
      localize: k => it[k] ?? k,
      format: (k, d) => (it[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => d[x])
    },
    user: { id: "u1", isGM: false },
    // Le prove qui sotto sono di un tavolo online (si tira dalla scheda); il dal vivo le spegne.
    settings: { get: (m, k) => (k === "diceAll" ? globalThis.__online : k === "diceChoice" ? "" : false) },
    users: []
  };
  globalThis.__online = true;
  globalThis.ui = { notifications: { error: m => notifiche.push(m), warn: m => notifiche.push(m) } };
  globalThis.Hooks = { on: () => 1, off: () => {} };
  globalThis.CONFIG = { DND5E: { maxLevel: 20, abilities: Object.fromEntries(
    [["str", "Forza"], ["dex", "Destrezza"], ["con", "Costituzione"], ["int", "Intelligenza"], ["wis", "Saggezza"], ["cha", "Carisma"]]
      .map(([id, label]) => [id, { label }])) } };
  class ActorSheetV2 {
    static DEFAULT_OPTIONS = {};
    constructor(actor) { this.document = actor; }
    get actor() { return this.document; }
    get isEditable() { return this.actor.isOwner; }
    _initializeApplicationOptions(o) { return o; }
    async _prepareContext() { return {}; }
    async _onRender() {}
    async _onDropItem(event, item) { this.__copiaSemplice = item; return "copia-semplice"; }
  }
  globalThis.foundry = {
    applications: { sheets: { ActorSheetV2 }, apps: { DocumentSheetConfig: { registerSheet() {} } } },
    utils: { getRoute: p => `/${p}`, getProperty: (o, p) => p.split(".").reduce((x, k) => x?.[k], o) }
  };

  ({ SchedaTavoloDnd } = await import(delRepo("scripts/scheda-tavolo/scheda.mjs")));
  scheda = JSON.parse(readFileSync(delRepo("tests/fixtures/scheda-dnd5e.json"), "utf8"));
}

/** Un PG finto con gli oggetti del PG d'esempio; ogni tiro e ogni uso finisce in `chiamate`. */
function pgFinto({ proprietario = true } = {}) {
  const chiamate = [];
  const registra = nome => (...args) => { chiamate.push([nome, ...args]); return Promise.resolve({}); };
  let n = 0;
  const oggetto = (type, name, { attivita = 0, equip = false, sistema = {} } = {}) => {
    const id = `o${++n}`;
    const system = { activities: { size: attivita }, ...sistema };
    if (equip) system.equipped = false;
    return { id, name, type, system, use: (...args) => { chiamate.push(["use", id, ...args]); return Promise.resolve({}); } };
  };
  const items = [
    ...scheda.dnd.armi.map(a => oggetto("weapon", a.nome, { attivita: 1, equip: true })),
    ...scheda.dnd.incantesimi.elenco.map(s => oggetto("spell", s.nome, { attivita: s.nome === "Artificio druidico" ? 0 : 1 })),
    ...scheda.capacita.map(c => oggetto("feat", c.nome, { attivita: c.nome === "Forma selvatica" ? 2 : 0 })),
    ...scheda.inventario.map(x => oggetto(x.nome === "Olio" ? "consumable" : "equipment", x.nome,
      { attivita: x.nome === "Olio" ? 1 : 0, equip: x.nome === "Scudo" }))
  ];
  const coll = Object.assign([...items], { get: id => items.find(i => i.id === id) });
  return {
    chiamate,
    id: "pg1", uuid: "Actor.pg1", type: "character", name: scheda.nome, isOwner: proprietario, classes: {},
    system: { details: { level: 5 }, attributes: { attunement: { value: 0, max: 3 }, hp: { value: 30, max: 38, temp: 0 } } },
    items: coll,
    rollAbilityCheck: registra("rollAbilityCheck"), rollSavingThrow: registra("rollSavingThrow"),
    rollSkill: registra("rollSkill"), rollInitiativeDialog: registra("rollInitiativeDialog"),
    update: registra("update"), shortRest: registra("shortRest"), longRest: registra("longRest")
  };
}

async function apri(opz) {
  const actor = pgFinto(opz);
  const sheet = new SchedaTavoloDnd(actor);
  const content = document.createElement("div");
  document.body.append(content);
  const ridisegna = async () => sheet._replaceHTML(await sheet._renderHTML({ scheda }), content);
  await ridisegna();
  return { actor, sheet, content, ridisegna };
}

const clic = (el, mod = {}) => el.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true, ...mod }));
const tasto = (el, key) => el.dispatchEvent(new window.KeyboardEvent("keydown", { bubbles: true, key }));
const attesa = () => new Promise(r => setTimeout(r, 0));
// gli incantesimi sono righe (il bottone e' la riga), il resto quadratini
const icona = (content, sez, nome, n = 0) => [...content.querySelectorAll(`.sez--${sez} ${sez === "incantesimi" ? ".riga--inc" : ".ic"}`)].filter(b => b.getAttribute("aria-label") === nome)[n];
const pannello = content => content.querySelector(".info");

test("medaglione = prova di caratteristica, con l'evento del clic (Alt arriva a dnd5e)", async () => {
  const { actor, content } = await apri();
  const m = content.querySelector('.medaglione--car[data-car="str"]');
  assert.equal(m.getAttribute("aria-label"), "Prova di Forza");
  clic(m.querySelector(".medaglione-valore"), { altKey: true });
  assert.equal(actor.chiamate.length, 1);
  const [nome, cfg] = actor.chiamate[0];
  assert.equal(nome, "rollAbilityCheck");
  assert.equal(cfg.ability, "str");
  assert.equal(cfg.event.altKey, true);
});

test("tondo piccolo = tiro salvezza, e non anche la prova", async () => {
  const { actor, content } = await apri();
  const ts = content.querySelector('.medaglione--car[data-car="dex"] .medaglione-ts');
  assert.equal(ts.getAttribute("aria-label"), "Tiro salvezza su Destrezza");
  clic(ts);
  assert.deepEqual(actor.chiamate.map(c => [c[0], c[1].ability]), [["rollSavingThrow", "dex"]]);
});

test("ogni riga delle abilità tira la sua abilità", async () => {
  const { actor, content } = await apri();
  const voci = [...content.querySelectorAll(".sez--abilita .abilita-voce")];
  assert.equal(voci.length, scheda.dnd.abilita.length);
  voci.forEach(v => clic(v.querySelector(".abilita-tot")));
  assert.deepEqual(actor.chiamate.map(c => c[1].skill), scheda.dnd.abilita.map(a => a.id));
  assert.ok(actor.chiamate.every(c => c[0] === "rollSkill"));
});

test("iniziativa", async () => {
  const { actor, content } = await apri();
  const d = content.querySelector('[data-fs-tiro="initiative"]');
  assert.match(d.textContent, /Iniziativa/);
  clic(d);
  assert.equal(actor.chiamate[0][0], "rollInitiativeDialog");
});

test("tastiera: Invio sul medaglione tira", async () => {
  const { actor, content } = await apri();
  tasto(content.querySelector('.medaglione--car[data-car="wis"]'), "Enter");
  assert.deepEqual(actor.chiamate.map(c => [c[0], c[1].ability]), [["rollAbilityCheck", "wis"]]);
});

test("incantesimo: il riquadro ha «Lancia» pieno, che chiama item.use con l'evento", async () => {
  const { actor, content } = await apri();
  const ic = icona(content, "incantesimi", "Parola guaritrice");
  clic(ic);
  const b = pannello(content).querySelector('[data-fs-ogg="usa"]');
  assert.equal(b.textContent, "Lancia");
  assert.ok(b.classList.contains("fs-ogg-primario"));
  assert.equal(pannello(content).querySelectorAll("[data-fs-ogg]").length, 1, "niente Equipaggia sugli incantesimi");
  clic(b, { shiftKey: true });
  await attesa();
  const uso = actor.chiamate.find(c => c[0] === "use");
  assert.equal(actor.items.get(uso[1]).name, "Parola guaritrice");
  assert.equal(uso[2].event.shiftKey, true);
});

test("due incantesimi con lo stesso nome vanno a due oggetti diversi", async () => {
  const { actor, content } = await apri();
  const ids = [];
  for (const n of [0, 1]) {
    clic(icona(content, "incantesimi", "Parlare con gli animali", n));
    clic(pannello(content).querySelector('[data-fs-ogg="usa"]'));
    await attesa();
    ids.push(actor.chiamate.filter(c => c[0] === "use").at(-1)[1]);
  }
  assert.notEqual(ids[0], ids[1]);
});

test("incantesimo senza attività: nessun bottone", async () => {
  const { content } = await apri();
  clic(icona(content, "incantesimi", "Artificio druidico"));
  assert.equal(pannello(content).hidden, false);
  assert.equal(pannello(content).querySelector(".fs-ogg"), null);
});

test("arma: «Attacca» pieno, poi Equipaggia", async () => {
  const { actor, content } = await apri();
  clic(icona(content, "armi", "Falcetto"));
  const bottoni = [...pannello(content).querySelectorAll("[data-fs-ogg]")];
  assert.deepEqual(bottoni.map(b => b.textContent), ["Attacca", "Equipaggia", "Elimina"]);
  assert.deepEqual(bottoni.map(b => b.classList.contains("fs-ogg-primario")), [true, false, false]);
  clic(bottoni[0]);
  await attesa();
  assert.equal(actor.items.get(actor.chiamate.find(c => c[0] === "use")[1]).name, "Falcetto");
});

test("capacità con attività: «Usa»; senza: niente", async () => {
  const { content } = await apri();
  clic(icona(content, "capacita", "Forma selvatica"));
  assert.equal(pannello(content).querySelector('[data-fs-ogg="usa"]')?.textContent, "Usa");
  clic(icona(content, "capacita", "Druidico"));
  assert.equal(pannello(content).querySelector(".fs-ogg"), null);
});

test("inventario: l'Olio si usa, lo Scudo si equipaggia soltanto (e resta il bottone pieno)", async () => {
  const { content } = await apri();
  clic(icona(content, "inventario", "Olio"));
  assert.deepEqual([...pannello(content).querySelectorAll("[data-fs-ogg]")].map(b => b.textContent), ["Usa", "Elimina"]);
  clic(icona(content, "inventario", "Scudo"));
  const b = [...pannello(content).querySelectorAll("[data-fs-ogg]")];
  assert.deepEqual(b.map(x => x.textContent), ["Equipaggia", "Elimina"]);
  assert.ok(b[0].classList.contains("fs-ogg-primario"));
});

test("un oggetto che non si equipaggia (piede di porco) si può comunque eliminare", async () => {
  const { actor, content } = await apri();
  const loot = actor.items.find(i => i.type === "equipment" && i.system.activities.size === 0 && !("equipped" in i.system));
  loot.type = "loot";
  clic(content.querySelector(`.sez--inventario .ic[aria-label="${loot.name}"]`));
  assert.deepEqual([...pannello(content).querySelectorAll("[data-fs-ogg]")].map(b => b.textContent), ["Elimina"]);
});

test("dopo l'uso il PG cambia e la scheda si ridisegna: il riquadro resta aperto col bottone", async () => {
  const { content, ridisegna } = await apri();
  clic(icona(content, "incantesimi", "Cura ferite"));
  await ridisegna();
  assert.equal(pannello(content).hidden, false);
  assert.equal(pannello(content).querySelector(".info-titolo").textContent, "Cura ferite");
  assert.equal(pannello(content).querySelector('[data-fs-ogg="usa"]').textContent, "Lancia");
});

test("chi non possiede il PG: niente tiri, niente bottoni", async () => {
  const { actor, content } = await apri({ proprietario: false });
  assert.equal(content.querySelectorAll("[data-fs-tiro]").length, 0);
  clic(content.querySelector('.medaglione--car[data-car="str"]'));
  clic(icona(content, "incantesimi", "Cura ferite"));
  assert.equal(pannello(content).querySelector(".fs-ogg"), null);
  assert.equal(actor.chiamate.length, 0);
});

test("un errore di dnd5e diventa una notifica", async () => {
  const { actor, content } = await apri();
  actor.rollSkill = () => Promise.reject(new Error("dnd5e si lamenta"));
  clic(content.querySelector(".sez--abilita .abilita-voce"));
  await attesa();
  assert.ok(notifiche.includes("dnd5e si lamenta"));
});

test("le cose di prima funzionano ancora: slot, tab, cuore dei PF", async () => {
  const { actor, content } = await apri();
  const casella = content.querySelector('.fs-cliccabile[data-risorsa="slot-1"] .casella');
  clic(casella);
  assert.equal(actor.chiamate.at(-1)[0], "update");
  assert.ok(Object.keys(actor.chiamate.at(-1)[1])[0].startsWith("system.spells.spell1"));
  clic(content.querySelector(".stemma--cuore"));
  assert.ok(pannello(content).querySelector(".fs-pf"));
});

test("livelli di incantesimi: toccare uno slot non richiude, e un livello chiuso resta chiuso al ridisegno", async () => {
  const { actor, content, ridisegna } = await apri();
  const fila = () => content.querySelector('summary .fs-cliccabile[data-risorsa="slot-1"]');
  const livello = fila().closest("details");
  clic(fila().querySelector(".casella"));
  assert.equal(actor.chiamate.at(-1)[0], "update");
  assert.equal(livello.open, true);
  livello.open = false;
  await ridisegna();
  assert.equal(fila().closest("details").open, false);
  assert.ok([...content.querySelectorAll("details.inc-livello")].some(d => d.open), "gli altri restano aperti");
});

test("cariche: toccare una casella scrive gli usi spesi sull'oggetto o sulla sua attività", async () => {
  const prima = scheda.capacita[0].usi;
  const primaSeconda = scheda.capacita[1].usi;
  const { actor } = await apri();
  scheda.capacita[0].usi = { valore: 2, max: 3, recupero: "lr", id: actor.items.find(i => i.name === scheda.capacita[0].nome).id, attivita: null };
  scheda.capacita[1].usi = { valore: 1, max: 1, recupero: "sr", id: actor.items.find(i => i.name === scheda.capacita[1].nome).id, attivita: "att1" };
  const scritte = [];
  const sheet = new SchedaTavoloDnd(actor);
  for (const i of actor.items) i.update = dati => scritte.push([i.name, dati]);
  const content = document.createElement("div");
  document.body.append(content);
  sheet._replaceHTML(await sheet._renderHTML({ scheda }), content);
  const [a, b] = content.querySelectorAll(".sez--cariche .fila");
  clic(a.querySelectorAll(".casella")[1]);
  clic(b.querySelectorAll(".casella")[0]);
  assert.deepEqual(scritte, [
    [scheda.capacita[0].nome, { "system.uses.spent": 2 }],
    [scheda.capacita[1].nome, { "system.activities.att1.uses.spent": 1 }]
  ]);
  scheda.capacita[0].usi = prima;
  scheda.capacita[1].usi = primaSeconda;
});

test("ispirazione eroica: toccare il pallino la mette e la toglie sul PG", async () => {
  scheda.dnd.ispirazione = false;
  const { actor, content } = await apri();
  clic(content.querySelector('.fila[data-risorsa="ispirazione"] .casella'));
  assert.deepEqual(actor.chiamate.at(-1), ["update", { "system.attributes.inspiration": true }]);
  delete scheda.dnd.ispirazione;
});

/* ---------------- trascinare oggetti ---------------- */
function dnd5eFinto() {
  const visti = [];
  class CharacterActorSheet {
    static unsupportedItemTypes = new Set(["facility"]);
    async _onDropCreateItems(event, items) {
      visti.push(["create", this.inventorySource?.id, items.map(i => i.name), this.constructor.unsupportedItemTypes.has("facility"), this.tabGroups?.primary]);
      // come dnd5e: passa ogni oggetto da _onDropSingleItem, che chiama le altre due
      for (const i of items) { const d = { ...i, system: { ...i.system } }; this._onDropResetData(event, d); this._onDropStackConsumables(event, d, {}); await this._onDropSingleItem(event, d, {}); }
      return ["creato"];
    }
    async _onDropSingleItem(event, d) { visti.push(["single", d.name, this.inventorySource?.id]); return d; }
    _onDropResetData(event, d) { visti.push(["reset", d.name]); }
    _onDropStackConsumables(event, d) { visti.push(["stack", d.name]); return null; }
  }
  return { visti, sistema: { applications: { actor: { CharacterActorSheet } } } };
}

test("trascinare: un oggetto da un compendio passa dalle funzioni di dnd5e, con la nostra scheda come this", async () => {
  const f = dnd5eFinto(); globalThis.dnd5e = f.sistema;
  const { sheet, actor } = await apri();
  const r = await sheet._onDropItem({}, { name: "Pozione di guarigione", type: "consumable", system: {}, parent: null });
  assert.deepEqual(r, ["creato"]);
  assert.deepEqual(f.visti, [
    ["create", actor.id, ["Pozione di guarigione"], true, undefined],
    ["reset", "Pozione di guarigione"], ["stack", "Pozione di guarigione"], ["single", "Pozione di guarigione", actor.id]
  ]);
  delete globalThis.dnd5e;
});

test("trascinare: un oggetto del PG stesso non fa niente", async () => {
  const f = dnd5eFinto(); globalThis.dnd5e = f.sistema;
  const { sheet, actor } = await apri();
  assert.equal(await sheet._onDropItem({}, { name: "Pugnale", parent: { uuid: actor.uuid } }), null);
  assert.equal(f.visti.length, 0);
  delete globalThis.dnd5e;
});

test("trascinare: senza le funzioni di dnd5e si torna alla copia semplice di Foundry", async () => {
  globalThis.dnd5e = { applications: { actor: { CharacterActorSheet: class { async _onDropCreateItems() {} } } } };
  const { sheet } = await apri();
  assert.equal(await sheet._onDropItem({}, { name: "Corda", parent: null }), "copia-semplice");
  delete globalThis.dnd5e;
  assert.equal(await sheet._onDropItem({}, { name: "Corda", parent: null }), "copia-semplice");
});

test("trascinare: chi non possiede il PG non lascia niente", async () => {
  const f = dnd5eFinto(); globalThis.dnd5e = f.sistema;
  const { sheet } = await apri({ proprietario: false });
  assert.equal(await sheet._onDropItem({}, { name: "Corda", parent: null }), null);
  assert.equal(f.visti.length, 0);
  delete globalThis.dnd5e;
});

test("trascinare: la cornice si illumina sopra la scheda e si spegne uscendo o lasciando", async () => {
  const { content } = await apri();
  const cornice = content.querySelector(".fs-cornice");
  const ev = (tipo, su) => { const e = new window.Event(tipo, { bubbles: true }); e.dataTransfer = { types: ["text/plain"] }; su.dispatchEvent(e); };
  const figlio = cornice.querySelector(".medaglione--car");
  ev("dragenter", cornice); ev("dragenter", figlio);
  assert.ok(cornice.classList.contains("fs-rilascio"));
  ev("dragleave", figlio);
  assert.ok(cornice.classList.contains("fs-rilascio"), "uscire da un figlio non spegne");
  ev("dragleave", cornice);
  assert.ok(!cornice.classList.contains("fs-rilascio"));
  ev("dragenter", cornice); ev("drop", cornice);
  assert.ok(!cornice.classList.contains("fs-rilascio"));
  const vuoto = new window.Event("dragenter", { bubbles: true }); vuoto.dataTransfer = { types: ["Files"] }; cornice.dispatchEvent(vuoto);
  assert.ok(!cornice.classList.contains("fs-rilascio"), "un file dal desktop non illumina");
});

test("incantesimi: preparati e non preparati si distinguono sulla riga", async () => {
  const { actor, content, ridisegna } = await apri();
  const [uno, due] = [...actor.items].filter(i => i.type === "spell" && i.name !== "Parlare con gli animali");
  Object.assign(uno.system, { level: 1, prepared: 1, canPrepare: true });
  Object.assign(due.system, { level: 1, prepared: 0, canPrepare: true });
  await ridisegna();
  assert.equal(icona(content, "incantesimi", uno.name).className, "riga riga--inc fs-prep");
  assert.equal(icona(content, "incantesimi", due.name).className, "riga riga--inc fs-prep fs-prep--no");
  assert.equal(icona(content, "incantesimi", due.name).title, "Non preparato");
});

test("capacità con più poteri: un bottone per potere nelle cariche e nel riquadro, che usa quella attività", async () => {
  const { actor, content, ridisegna } = await apri();
  const item = [...actor.items].find(i => i.name === "Rinascita selvatica");
  const usate = [];
  const att = (id, name, type) => ({ id, name, canUse: true, activation: { type }, labels: { activation: "Reazione" }, uses: { max: "" }, use: async u => { usate.push([id, u.event.type]); } });
  const acts = [att("a1", "Campo protettivo", "reaction"), att("a2", "Colpo psionico", "action")];
  item.system.activities = Object.assign(acts, { size: 2, get: id => acts.find(a => a.id === id) });
  await ridisegna();
  const inCariche = [...content.querySelectorAll(".sez--cariche .fs-potere")];
  assert.deepEqual(inCariche.map(b => b.textContent), ["Campo protettivo Reazione", "Colpo psionico"]);
  clic(inCariche[0].querySelector("small"));
  clic(icona(content, "capacita", "Rinascita selvatica"));
  const nel = [...pannello(content).querySelectorAll("[data-fs-potere]")];
  assert.equal(nel.length, 2);
  assert.equal(pannello(content).querySelector('[data-fs-ogg="usa"]'), null, "niente «Usa» generico");
  clic(nel[1]);
  await attesa();
  assert.deepEqual(usate, [["a1", "click"], ["a2", "click"]]);
});

test("tavolo dal vivo: i medaglioni non tirano, l'arma non ha «Attacca», «Lancia» spende senza chat né tiri", async () => {
  globalThis.__online = false;
  try {
    const { actor, content } = await apri();
    assert.equal(content.querySelector("[data-fs-tiro]"), null);
    clic(icona(content, "armi", "Falcetto"));
    assert.deepEqual([...pannello(content).querySelectorAll("[data-fs-ogg]")].map(b => b.textContent), ["Equipaggia", "Elimina"]);
    const item = [...actor.items].find(i => i.name === "Parola guaritrice");
    Object.assign(item.system, { level: 1, activities: new Map([["a", { consumption: { targets: [] } }]]) });
    let argomenti;
    item.use = async (...a) => { argomenti = a; };
    clic(icona(content, "incantesimi", "Parola guaritrice"));
    clic(pannello(content).querySelector('[data-fs-ogg="usa"]'));
    await attesa();
    assert.equal(argomenti[0].subsequentActions, false);
    assert.equal(argomenti[2].create, false);
  } finally {
    globalThis.__online = true;
  }
});
