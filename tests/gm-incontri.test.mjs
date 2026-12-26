// La scheda Incontri del master: il modulo «Calcolo incontri (D&D 5e)» dal telefono. Il companion è montato in
// jsdom con il Foundry finto; il motore e le parole sono copie di quelli del modulo (tests/fixtures).
import { test as testNode } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as E from "./fixtures/encounter-engine.mjs";
import { normalizePlan, pcRow, planView, searchMonsters } from "../scripts/app/encounter-data.mjs";

const { JSDOM } = await import("jsdom").catch(() => ({}));
const Handlebars = (await import("handlebars").catch(() => ({}))).default;
const pronto = JSDOM && Handlebars;
const test = pronto ? testNode : nome => testNode(nome, { skip: "jsdom o handlebars non installati (npm install)" }, () => {});
const REPO = new URL("..", import.meta.url);
const PLANNER = "dnd5e-encounter-planner";

const pg = (id, name, level, hp, ac, classe, dado) => ({
  id, name, type: "character", img: "icons/svg/mystery-man.svg", hasPlayerOwner: true,
  system: { details: { level }, attributes: { hp: { value: hp - 5, max: hp }, ac: { value: ac } }, abilities: { con: { mod: 2 } } },
  classes: { [classe]: { name: classe, system: { identifier: classe, levels: level, hd: { denomination: dado } } } },
  items: []
});

/* ---------- I conti, senza Foundry ---------- */

testNode("un PG diventa una riga del gruppo: stima da livello e classe, o i numeri del master", () => {
  const riga = pcRow(pg("khari", "Khari", 5, 44, 17, "fighter", "d10"), {}, true, E);
  assert.equal(riga.level, 5);
  assert.equal(riga.hp, 44, "a PF pieni");
  assert.deepEqual(riga.hitDice, { n: 5, avg: 7.5 });
  assert.equal(riga.damage, E.estimatePc({ level: 5, classes: { fighter: 5 } }).damage);
  const mia = pcRow(pg("khari", "Khari", 5, 44, 17, "fighter", "d10"), { damage: 30 }, false, E);
  assert.equal(mia.damage, 30);
  assert.equal(mia.hp, 39, "con i PF attuali");
});

testNode("il piano diventa difficoltà, esito e barre; un piano vuoto o rotto non fa cadere niente", () => {
  const pcs = [pg("a", "A", 5, 44, 17, "fighter", "d10"), pg("b", "B", 5, 30, 14, "wizard", "d6")].map(a => pcRow(a, {}, true, E));
  const orco = { uuid: "x", name: "Orco", cr: 0.5, hp: 15, ac: 13, n: 2 };
  const piano = normalizePlan({ encounters: [{ id: "uno", name: "Uno", monsters: [orco] }, { id: "due", name: "Due" }], excluded: ["b"] });
  const vista = planView(piano, pcs, E);
  assert.deepEqual(vista.levels, [5], "l'escluso non conta");
  assert.equal(vista.encounters[0].xp, 200);
  assert.equal(vista.encounters[0].difficulty, "low");
  assert.equal(vista.encounters[0].tone, "green");
  assert.equal(vista.encounters[1].risk, "empty");
  assert.equal(vista.encounters[1].active, true, "senza scelta, i mostri vanno all'ultimo");
  assert.deepEqual(normalizePlan(null).encounters, []);
  assert.deepEqual(normalizePlan("rotto").opts, { efficiency: 1, lethality: 1, fullHp: true });
});

testNode("la ricerca dei mostri: per nome e per GS, chi inizia con il testo viene prima", () => {
  const tutti = [{ name: "Bugbear", cr: 1 }, { name: "Goblin", cr: 0.25 }, { name: "Hobgoblin", cr: 0.5 }, { name: "Lupo", cr: 0.25 }];
  assert.deepEqual(searchMonsters(tutti, "gob").rows.map(m => m.name), ["Goblin", "Hobgoblin"]);
  assert.deepEqual(searchMonsters(tutti, "", 0.25).rows.map(m => m.name), ["Goblin", "Lupo"]);
  assert.equal(searchMonsters(tutti, "", null, 2).total, 4);
});

/* ---------- La scheda montata ---------- */

let app, finto, attori;
if (pronto) {
  const { window } = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true, url: "http://localhost/" });
  for (const k of ["document", "window", "HTMLElement", "Element", "Node", "Event", "MouseEvent", "sessionStorage", "localStorage", "Image", "MutationObserver"]) {
    globalThis[k] = window[k];
  }
  globalThis.CSS = { escape: s => s };
  const { montaFoundry, documento, compendio } = await import("./helpers/foundry-finto.mjs");
  const master = documento("User", { id: "gm", name: "Master", isGM: true, role: 4, active: true, color: { css: "#1d5c63" }, character: null });
  attori = [
    documento("Actor", pg("khari", "Khari", 5, 44, 17, "fighter", "d10")),
    documento("Actor", pg("mira", "Mira", 5, 30, 14, "wizard", "d6"))
  ];
  const mostri = compendio({ id: "dnd5e.actors24", label: "Mostri SRD", documentName: "Actor", docs: [
    { id: "orco", name: "Orco", type: "npc", img: "orco.webp", system: { details: { cr: 0.5 }, attributes: { hp: { max: 15 }, ac: { value: 13 } } }, items: [] },
    { id: "ogre", name: "Ogre", type: "npc", img: "ogre.webp", system: { details: { cr: 2 }, attributes: { hp: { max: 68 }, ac: { value: 11 } } }, items: [] },
    { id: "drago", name: "Drago rosso antico", type: "npc", img: "drago.webp", system: { details: { cr: 24 }, attributes: { hp: { max: 507 }, ac: { value: 22 } } }, items: [] }
  ] });
  // L'indice con il GS, come lo chiede il modulo (getIndex con i campi).
  mostri.title = "Mostri SRD";
  for (const voce of mostri.index) voce.system = { details: { cr: mostri.documenti.get(voce._id).system.details.cr } };
  // Le parole del modulo sono annidate (EP.Party.Summary): il finto le vuole in fila.
  const piatte = {};
  (function stendi(o, prefisso) {
    for (const [k, v] of Object.entries(o)) typeof v === "object" ? stendi(v, `${prefisso}${k}.`) : (piatte[`${prefisso}${k}`] = v);
  })(JSON.parse(readFileSync(new URL("tests/fixtures/encounter-planner-it.json", REPO), "utf8")), "");
  finto = montaFoundry({
    document: window.document,
    Handlebars,
    leggi: async path => readFileSync(new URL(path, REPO), "utf8"),
    lingua: { ...JSON.parse(readFileSync(new URL("lang/it.json", REPO), "utf8")), ...piatte },
    mondo: { sistema: "dnd5e", utenti: [master], attori, compendi: [mostri] }
  });
  // Il modulo attivo: registra il piano come impostazione del mondo e offre il suo motore.
  game.modules.get = id => (id === PLANNER ? { active: true, api: { engine: E } } : { version: "prova", active: false });
  game.settings.register(PLANNER, "plan", { default: { encounters: [], excluded: [], overrides: {}, opts: { efficiency: 1, lethality: 1, fullHp: true }, active: null } });
  game.settings.register(PLANNER, "sources", { default: [] });
  const { registerSettings } = await import("../scripts/settings.mjs");
  registerSettings();
  const { CompanionApp } = await import("../scripts/app/companion-app.mjs");
  const { SystemAdapter } = await import("../scripts/systems/base.mjs");
  class SistemaFinto extends SystemAdapter {
    static id = "finto";
    isPlayable(actor) { return actor.type === "character"; }
  }
  await foundry.applications.handlebars.loadTemplates(["targets", "icon", "doc"].map(p => `modules/foundry-companion-local-phone/templates/parts/${p}.hbs`));
  app = new CompanionApp(new SistemaFinto());
  await app.render({ force: true });
}

const scheda = () => app.element.querySelector(".fcp-tab[data-tab=encounters]");
const quieto = () => finto.quieto(app);
const piano = () => game.settings.get(PLANNER, "plan");
async function tocca(el) {
  assert.ok(el, "l'elemento da toccare c'è");
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  await quieto();
}
async function cambia(el, valore) {
  assert.ok(el, "il campo c'è");
  if (el.type === "checkbox") el.checked = valore;
  else el.value = valore;
  el.dispatchEvent(new Event("change", { bubbles: true }));
  await quieto();
}
const carte = () => Array.from(scheda().querySelectorAll(".fcp-enc-card"));
const fai = (carta, cosa) => carta.querySelector(`[data-action=gmEncounter][data-do=${cosa}]`);

test("Incontri sta nel menu ⋯ e si apre sul gruppo del mondo, con un incontro vuoto pronto", async () => {
  assert.equal(app.element.querySelector(".fcp-nav button[data-tab=encounters]"), null, "non in barra");
  await tocca(app.element.querySelector(".fcp-more-menu [data-tab=encounters]"));
  assert.ok(scheda().classList.contains("active"));
  assert.match(scheda().querySelector(".fcp-enc-party summary b").textContent, /2 PG, livelli 5, 5/);
  // Il punto delle migliaia dipende da come è fatto node: si tolgono i punti prima di confrontare.
  assert.deepEqual(Array.from(scheda().querySelectorAll(".fcp-enc-chips .fcp-enc-chip"), c => c.textContent.replace(".", "")), ["Bassa 1000", "Moderata 1500", "Alta 2200"]);
  assert.equal(carte().length, 1);
  assert.equal(carte()[0].querySelector("[data-enc=name]").value, "Incontro 1");
  assert.equal(carte()[0].querySelector(".fcp-enc-risk").textContent, "nessun mostro");
});

test("si cercano i mostri nei compendi del modulo e un tocco li aggiunge, più volte", async () => {
  await tocca(fai(carte()[0], "add"));
  const campo = scheda().querySelector("input[name=gmEncQuery]");
  assert.match(scheda().querySelector(".fcp-gm-title").textContent, /Incontro 1/);
  // Come sul telefono: il campo ha il cursore, la tastiera è aperta.
  campo.focus();
  campo.value = "or";
  campo.dispatchEvent(new Event("input", { bubbles: true }));
  await quieto();
  const righe = () => Array.from(scheda().querySelectorAll(".fcp-enc-results button"));
  assert.deepEqual(righe().map(b => b.querySelector("b").textContent), ["Orco"]);
  assert.match(righe()[0].querySelector("small").textContent, /GS 1\/2 · Mostri SRD/);
  await tocca(righe()[0]);
  await tocca(righe()[0]);
  assert.equal(scheda().querySelector("input[name=gmEncQuery]"), campo, "la ricerca resta aperta");
  assert.equal(righe()[0].querySelector(".fcp-enc-in").textContent, "×2");
  assert.deepEqual(piano().encounters[0].monsters, [{ uuid: "Compendium.dnd5e.actors24.Actor.orco", name: "Orco", img: "orco.webp", cr: 0.5, hp: 15, ac: 13, n: 2 }]);
  // Per GS, senza scrivere niente.
  campo.value = "";
  campo.dispatchEvent(new Event("input", { bubbles: true }));
  await cambia(scheda().querySelector("select[name=gmEncCr]"), "2");
  assert.deepEqual(righe().map(b => b.querySelector("b").textContent), ["Ogre"]);
  campo.blur();
  await tocca(scheda().querySelector("[data-do=back]"));
});

test("l'incontro mostra difficoltà ed esito; − e + cambiano il numero, a zero il mostro esce", async () => {
  const carta = () => carte()[0];
  assert.equal(carta().querySelector(".fcp-enc-chip").textContent, "Bassa");
  assert.equal(carta().querySelector(".fcp-enc-xp").textContent, "200 XP");
  assert.equal(carta().querySelector(".fcp-enc-risk").textContent, "tranquillo");
  assert.match(carta().querySelector(".fcp-enc-result small").textContent, /round · −\d+ PF · a fine scontro \d+\/74/);
  assert.match(scheda().querySelector(".fcp-enc-verdict").textContent, /Arrivano in fondo con/);
  await tocca(carta().querySelector("[data-do=qty][data-step='1']"));
  assert.equal(carta().querySelector(".fcp-enc-qty b").textContent, "3");
  assert.equal(piano().encounters[0].monsters[0].n, 3);
  await tocca(fai(carta(), "repeat"));
  assert.match(carta().querySelector(".fcp-enc-repeat").textContent, /senza riposi: \d+\+? · con riposo breve dopo ognuno: \d+\+?/);
});

test("un incontro troppo duro: il gruppo cade lì e la giornata lo dice", async () => {
  await tocca(scheda().querySelector(".fcp-enc-foot [data-do=new]"));
  assert.equal(carte().length, 2);
  await tocca(fai(carte()[1], "add"));
  const campo = scheda().querySelector("input[name=gmEncQuery]");
  campo.value = "drago";
  campo.dispatchEvent(new Event("input", { bubbles: true }));
  await quieto();
  await tocca(scheda().querySelector(".fcp-enc-results button"));
  await tocca(scheda().querySelector("[data-do=back]"));
  assert.equal(carte()[1].querySelector(".fcp-enc-chip").textContent, "Oltre Alta");
  assert.equal(carte()[1].querySelector(".fcp-enc-risk").textContent, "cadono qui");
  assert.match(scheda().querySelector(".fcp-enc-verdict").textContent, /Il gruppo cade all'incontro 2 — Incontro 2/);
  assert.deepEqual(Array.from(scheda().querySelectorAll(".fcp-enc-bar"), b => b.className.split(" ").pop()), ["green", "dead"]);
});

test("nome, riposo breve, PG esclusi e numeri del master si scrivono nel piano del modulo", async () => {
  await cambia(carte()[0].querySelector("[data-enc=name]"), "Imboscata");
  await cambia(carte()[0].querySelector("[data-enc=rest]"), true);
  await cambia(scheda().querySelector("[data-enc=include][data-pc=mira]"), false);
  await cambia(scheda().querySelector("[data-enc=override][data-pc=khari][data-key=damage]"), "30");
  const p = piano();
  assert.equal(p.encounters[0].name, "Imboscata");
  assert.equal(p.encounters[0].shortRest, true);
  assert.deepEqual(p.excluded, ["mira"]);
  assert.deepEqual(p.overrides, { khari: { damage: 30 } });
  assert.match(scheda().querySelector(".fcp-enc-party summary b").textContent, /1 PG, livelli 5/);
  assert.ok(scheda().querySelector("[data-enc=override][data-pc=khari][data-key=damage]").classList.contains("own"));
  // Svuotato, torna la stima.
  await cambia(scheda().querySelector("[data-enc=override][data-pc=khari][data-key=damage]"), "");
  await cambia(scheda().querySelector("[data-enc=include][data-pc=mira]"), true);
  assert.deepEqual(piano().overrides, { khari: {} });
  assert.deepEqual(piano().excluded, []);
});

test("un piano salvato dal portatile arriva sul telefono", async () => {
  const p = structuredClone(piano());
  p.encounters[0].name = "Dal portatile";
  await game.settings.set(PLANNER, "plan", p);
  app.gmEncounters.onSetting(`${PLANNER}.plan`);
  await quieto();
  assert.equal(carte()[0].querySelector("[data-enc=name]").value, "Dal portatile");
});

test("«Crea incontro» fa l'attore Incontro di dnd5e con le copie dei mostri nel mondo", async () => {
  const creati = [];
  globalThis.Folder = { create: async dati => { const f = { id: `f${game.folders.size}`, ...dati, folder: dati.folder ? { id: dati.folder } : null, getFlag: (s, k) => dati.flags?.[s]?.[k] }; game.folders.set(f.id, f); return f; } };
  globalThis.Actor = { create: async dati => { const a = { id: "incontro1", uuid: "Actor.incontro1", ...dati }; creati.push(a); game.actors.set(a.id, a); return a; } };
  const chiesti = [];
  globalThis.dnd5e = { documents: { Actor5e: { fetchExisting: async (uuid, opzioni) => {
    chiesti.push([uuid, opzioni.folderId]);
    return { uuid: "Actor.copiaOrco", pack: null, _stats: { compendiumSource: uuid }, getFlag: () => true };
  } } } };
  // Con il Ponte dashboard nel mondo, l'incontro e le sue copie vengono spuntati per l'invio.
  const spuntati = [];
  app.gmSend = { add: async ids => { spuntati.push(...ids); } };
  await tocca(fai(carte()[0], "create"));
  app.gmSend = null;
  assert.deepEqual(spuntati, ["incontro1", "copiaOrco"]);
  assert.deepEqual(game.folders.map(f => [f.name, f.flags[PLANNER].role, f.folder?.id ?? null]), [["Incontri", "encounters", null], ["Mostri", "monsters", "f0"]]);
  assert.deepEqual(chiesti, [["Compendium.dnd5e.actors24.Actor.orco", "f1"]]);
  assert.equal(creati.length, 1);
  assert.equal(creati[0].type, "encounter");
  assert.equal(creati[0].folder, "f0");
  assert.deepEqual(creati[0].system.members, [{ uuid: "Actor.copiaOrco", quantity: { value: 3 } }]);
  assert.equal(piano().encounters[0].actor, "incontro1");
  assert.equal(piano().encounters[0].monsters[0].world, "Actor.copiaOrco");
  assert.equal(fai(carte()[0], "create").textContent.trim(), "Aggiorna incontro");
  assert.ok(finto.notifiche.some(([tipo, testo]) => tipo === "info" && /Incontro «Dal portatile» pronto/.test(testo)));
});

test("eliminare chiede conferma se ci sono mostri; «Ricomincia la giornata» lascia un incontro vuoto", async () => {
  finto.risposte.conferma = false;
  await tocca(fai(carte()[1], "delete"));
  assert.equal(carte().length, 2, "rifiutato: resta");
  finto.risposte.conferma = true;
  await tocca(fai(carte()[1], "delete"));
  assert.equal(carte().length, 1);
  await tocca(scheda().querySelector(".fcp-enc-foot [data-do=reset]"));
  assert.equal(carte().length, 1);
  assert.deepEqual(piano().encounters[0].monsters, []);
});

test("senza il modulo attivo la scheda lo dice, senza errori", async () => {
  const prima = game.modules.get;
  game.modules.get = () => ({ active: false });
  app.markDirty("encounters");
  await quieto();
  assert.match(scheda().querySelector(".fcp-gm-hint").textContent, /non attivo/);
  game.modules.get = prima;
  app.markDirty("encounters");
  await quieto();
  assert.equal(carte().length, 1);
});
