// La scheda Incontri con «Calcolo incontri» (calcolo-incontri), il modulo vero del master: piano e motore hanno
// nomi italiani, e il companion li legge e li scrive così come li vuole la finestra di quel modulo.
import { test as testNode } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as C from "./fixtures/calcolo-incontri-engine.mjs";
import * as E from "./fixtures/encounter-engine.mjs";
import { ENCOUNTER_MODULES, engineFromCalcolo, pickEncounterModule } from "../scripts/app/encounter-modules.mjs";

const { JSDOM } = await import("jsdom").catch(() => ({}));
const Handlebars = (await import("handlebars").catch(() => ({}))).default;
const pronto = JSDOM && Handlebars;
const test = pronto ? testNode : nome => testNode(nome, { skip: "jsdom o handlebars non installati (npm install)" }, () => {});
const REPO = new URL("..", import.meta.url);
const CALCOLO = "calcolo-incontri";
const calcolo = ENCOUNTER_MODULES.find(m => m.id === CALCOLO);

const PIANO = {
  incontri: [{
    id: "a", nome: "Imboscata", riposoBreve: true, attore: "att1", nota: "resta",
    mostri: [{ uuid: "Compendium.faglia-it.mostri.Actor.orco", nome: "Orco", img: "orco.webp", gs: 0.5, pf: 15, ca: 13, n: 3, mondo: "Actor.copia", danni: 9 }]
  }],
  esclusi: ["mira"], ritocchi: { khari: { danni: 20, cure: 4 } }, opz: { efficacia: 0.9, letalita: 1.1, pfPieni: false }, attivo: "a"
};

testNode("il piano italiano si legge con i nomi inglesi e si riscrive identico, senza perdere niente", () => {
  const plan = calcolo.read(structuredClone(PIANO));
  assert.deepEqual(plan, {
    encounters: [{
      id: "a", name: "Imboscata", shortRest: true, actor: "att1", nota: "resta",
      monsters: [{ uuid: "Compendium.faglia-it.mostri.Actor.orco", name: "Orco", img: "orco.webp", cr: 0.5, hp: 15, ac: 13, n: 3, world: "Actor.copia", damage: 9 }]
    }],
    excluded: ["mira"], overrides: { khari: { damage: 20, healing: 4 } }, opts: { efficiency: 0.9, lethality: 1.1, fullHp: false }, active: "a"
  });
  assert.deepEqual(calcolo.write(plan), PIANO);
  assert.equal(calcolo.read(null), null);
});

testNode("tra i due moduli vince quello attivo, e a parità «Calcolo incontri»", () => {
  const mondo = stato => id => stato[id];
  assert.equal(pickEncounterModule(mondo({ "calcolo-incontri": { active: true }, "dnd5e-encounter-planner": { active: true } })).id, CALCOLO);
  assert.equal(pickEncounterModule(mondo({ "calcolo-incontri": { active: false }, "dnd5e-encounter-planner": { active: true } })).id, "dnd5e-encounter-planner");
  assert.equal(pickEncounterModule(mondo({ "dnd5e-encounter-planner": { active: false } })).id, "dnd5e-encounter-planner");
  assert.equal(pickEncounterModule(mondo({})), null);
});

testNode("il motore italiano si usa con i nomi inglesi: stessi numeri che dà chiamato a modo suo", () => {
  const I = engineFromCalcolo(C);
  const gruppo = [
    { id: "k", name: "Khari", hpMax: 44, hp: 44, ac: 17, damage: 14, attack: 7, healing: 0, hitDice: { n: 5, avg: 7.5 } },
    { id: "m", name: "Mira", hpMax: 30, hp: 30, ac: 14, damage: 12, attack: 7, healing: 12, hitDice: { n: 5, avg: 4.5 } }
  ];
  const suo = gruppo.map(p => ({ id: p.id, nome: p.name, pfMax: p.hpMax, pf: p.hp, ca: p.ac, danni: p.damage, attacco: p.attack, cure: p.healing, dadiVita: { n: p.hitDice.n, media: p.hitDice.avg } }));
  const mostri = (gs, pf, ca, n) => Array.from({ length: n }, () => ({ name: "x", hp: pf, ac: ca, ...I.monsterStatsForCr(gs) }));
  const suoi = lista => lista.map(m => ({ nome: m.name, pf: m.hp, ca: m.ac, danni: m.damage, attacco: m.attack }));
  const incontri = [
    { name: "uno", monsters: mostri(0.5, 15, 13, 4), shortRest: true },
    { name: "vuoto", monsters: [], shortRest: false },
    { name: "due", monsters: mostri(2, 68, 11, 2), shortRest: false },
    { name: "tre", monsters: mostri(24, 507, 22, 1), shortRest: false }
  ];
  const giorno = I.adventuringDay(gruppo, incontri, { efficiency: 0.9, lethality: 1.2, fullHp: true });
  const g = C.giornata(suo, incontri.map(i => ({ nome: i.name, mostri: suoi(i.monsters), riposoBreve: i.shortRest })), { efficacia: 0.9, letalita: 1.2 });
  assert.deepEqual(giorno.results.map(r => r.empty ? "vuoto" : [r.rounds, r.won, r.damage, r.hpEnd, r.hpAfter, r.share, r.healingUsed, r.hitDiceUsed, r.down]),
    g.esiti.map(e => e.vuoto ? "vuoto" : [e.round, e.vinto, e.danni, e.pfFine, e.pfDopo, e.quotaFine, e.cureUsate, e.dvUsati, e.aTerra]));
  const inglese = { morte: "dead", rosso: "red", giallo: "yellow", verde: "green" };
  assert.deepEqual(giorno.results.map(r => r.risk ?? null), g.esiti.map(e => inglese[e.rischio] ?? null), "i rischi con i nomi inglesi");
  assert.equal(giorno.results.at(-1).risk, "dead", "il drago antico non si regge");
  assert.deepEqual([giorno.fallenAt, giorno.hpMaxTotal, giorno.healingLeft, giorno.hitDiceLeft, giorno.hpFinal], [g.caduti, g.pfMaxTot, g.cureRimaste, g.dvRimasti, g.pfFinali]);
  assert.equal(typeof giorno.fallenAt, "number");
  const q = C.quantiNeReggono(suo, suoi(incontri[0].monsters), { efficacia: 1, letalita: 1, riposoBreve: true });
  assert.deepEqual(I.howManyInARow(gruppo, incontri[0].monsters, { efficiency: 1, lethality: 1, shortRest: true }), { n: q.n, max: q.max });
  // Tabelle e stime sono le stesse dell'edizione pubblica.
  for (const gs of [0, "1/4", 0.5, 3, 24]) {
    assert.deepEqual(I.monsterStatsForCr(gs), E.monsterStatsForCr(gs));
    assert.equal(I.xpForCr(gs), E.xpForCr(gs));
    assert.equal(I.crLabel(gs), E.crLabel(gs));
  }
  assert.deepEqual(I.estimatePc({ level: 5, classes: { paladin: 3, wizard: 2 } }), E.estimatePc({ level: 5, classes: { paladin: 3, wizard: 2 } }));
  for (const xp of [0, 400, 1200, 1800, 9000]) assert.deepEqual(I.difficulty(xp, [5, 5]), E.difficulty(xp, [5, 5]));
  assert.deepEqual(I.ADVENTURING_DAY_2014, E.ADVENTURING_DAY_2014);
});

const pg = (id, name, level, hp, ac, classe, dado) => ({
  id, name, type: "character", img: `${id}.webp`, hasPlayerOwner: true,
  system: { details: { level }, attributes: { hp: { value: hp, max: hp }, ac: { value: ac } }, abilities: { con: { mod: 2 } } },
  classes: { [classe]: { name: classe, system: { identifier: classe, levels: level, hd: { denomination: dado } } } },
  items: []
});

let app, finto;
if (pronto) {
  const { window } = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true, url: "http://localhost/" });
  for (const k of ["document", "window", "HTMLElement", "Element", "Node", "Event", "MouseEvent", "sessionStorage", "localStorage", "Image", "MutationObserver"]) {
    globalThis[k] = window[k];
  }
  globalThis.CSS = { escape: s => s };
  const { montaFoundry, documento, compendio } = await import("./helpers/foundry-finto.mjs");
  const master = documento("User", { id: "gm", name: "Master", isGM: true, role: 4, active: true, color: { css: "#1d5c63" }, character: null });
  const attori = [documento("Actor", pg("khari", "Khari", 5, 44, 17, "fighter", "d10")), documento("Actor", pg("mira", "Mira", 5, 30, 14, "wizard", "d6"))];
  const mostri = compendio({ id: "faglia-it.mostri", label: "Mostri", documentName: "Actor", docs: [
    { id: "orco", name: "Orco", type: "npc", img: "orco.webp", system: { details: { cr: 0.5 }, attributes: { hp: { max: 15 }, ac: { value: 13 } } }, items: [] }
  ] });
  mostri.title = "Mostri";
  for (const voce of mostri.index) voce.system = { details: { cr: mostri.documenti.get(voce._id).system.details.cr } };
  finto = montaFoundry({
    document: window.document,
    Handlebars,
    leggi: async path => readFileSync(new URL(path, REPO), "utf8"),
    lingua: JSON.parse(readFileSync(new URL("lang/it.json", REPO), "utf8")),
    mondo: { sistema: "dnd5e", utenti: [master], attori, compendi: [mostri] }
  });
  // «Calcolo incontri» attivo, l'edizione pubblica installata ma spenta: il piano è `piano`, il motore `api.calcolo`.
  game.modules.get = id => (id === CALCOLO ? { active: true, api: { calcolo: C } } : id === "dnd5e-encounter-planner" ? { active: false } : { version: "prova", active: false });
  game.settings.register(CALCOLO, "piano", { default: structuredClone(PIANO) });
  game.settings.register(CALCOLO, "fonte", { default: "faglia-it.mostri" });
  await game.settings.set(CALCOLO, "piano", { ...structuredClone(PIANO), esclusi: [], ritocchi: {}, opz: { efficacia: 1, letalita: 1, pfPieni: true } });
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
async function tocca(el) {
  assert.ok(el, "l'elemento da toccare c'è");
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  await finto.quieto(app);
}
const piano = () => game.settings.get(CALCOLO, "piano");

test("con «Calcolo incontri» la scheda mostra il piano salvato da quel modulo, con i suoi conti", async () => {
  await tocca(app.element.querySelector(".fcp-more-menu [data-tab=encounters]"));
  const carta = scheda().querySelector(".fcp-enc-card");
  assert.equal(carta.querySelector("[data-enc=name]").value, "Imboscata");
  assert.match(carta.querySelector(".fcp-enc-monster b").textContent, /Orco/);
  assert.equal(carta.querySelector(".fcp-enc-qty b").textContent.trim(), "3");
  assert.equal(carta.querySelector(".fcp-enc-chip").textContent.trim(), "Bassa", "3 orchi (300 XP) per due PG di 5°");
  assert.equal(scheda().querySelector(".fcp-gm-hint")?.textContent.includes("non è installato"), false);
});

test("una modifica dal telefono si salva con i nomi italiani, pronta per la finestra del portatile", async () => {
  await tocca(scheda().querySelector(".fcp-enc-card [data-action=gmEncounter][data-do=qty][data-step='1']"));
  const p = piano();
  assert.deepEqual(Object.keys(p).sort(), ["attivo", "esclusi", "incontri", "opz", "ritocchi"]);
  assert.equal(p.incontri[0].mostri[0].n, 4);
  assert.deepEqual(p.incontri[0].mostri[0], { ...PIANO.incontri[0].mostri[0], n: 4 });
  assert.equal(p.incontri[0].riposoBreve, true);
  assert.equal(p.incontri[0].nota, "resta", "quello che il companion non conosce resta com'era");
  assert.deepEqual(p.opz, { efficacia: 1, letalita: 1, pfPieni: true });
});

test("cambiato dal portatile, il piano italiano si ridisegna sul telefono", async () => {
  const p = structuredClone(piano());
  p.incontri[0].nome = "Dal portatile";
  await game.settings.set(CALCOLO, "piano", p);
  app.gmEncounters.onSetting(`${CALCOLO}.piano`);
  await finto.quieto(app);
  assert.equal(scheda().querySelector(".fcp-enc-card [data-enc=name]").value, "Dal portatile");
});
