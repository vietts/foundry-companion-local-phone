// La scheda Invio del master: il modulo «Ponte dashboard» dal telefono. Il companion è montato in jsdom con il
// Foundry finto; il ponte è finto anche lui (le sue impostazioni e la sua `api.invia`).
import { test as testNode } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { leaving, sendRows, sendState, setTicks, validTicks } from "../scripts/app/send-data.mjs";

const { JSDOM } = await import("jsdom").catch(() => ({}));
const Handlebars = (await import("handlebars").catch(() => ({}))).default;
const pronto = JSDOM && Handlebars;
const test = pronto ? testNode : nome => testNode(nome, { skip: "jsdom o handlebars non installati (npm install)" }, () => {});
const REPO = new URL("..", import.meta.url);
const PONTE = "ponte-dashboard";

testNode("lo stato di un attore: da inviare, inviato, modificato dopo, ancora sulla dashboard", () => {
  const ieri = "2026-12-20T10:00:00.000Z";
  assert.equal(sendState({ ticked: false }), "none");
  assert.equal(sendState({ ticked: true }), "toSend");
  assert.equal(sendState({ ticked: true, sentAt: ieri, modifiedAt: Date.parse(ieri) - 1000 }), "sent");
  assert.equal(sendState({ ticked: true, sentAt: ieri, modifiedAt: Date.parse(ieri) + 1000 }), "changed");
  assert.equal(sendState({ ticked: false, sentAt: ieri }), "leaving");
  assert.equal(sendState({ ticked: true, sentAt: "non una data" }), "toSend");
});

testNode("le spunte: solo attori che esistono, niente doppioni; chi perde la spunta esce dalla dashboard", () => {
  assert.deepEqual(validTicks(["a", "x", "a", "b"], ["a", "b", "c"]), ["a", "b"]);
  assert.deepEqual(validTicks("rotto", ["a"]), []);
  assert.deepEqual(setTicks(["a"], ["b", "a", "c"], true), ["a", "b", "c"]);
  assert.deepEqual(setTicks(["a", "b", "c"], ["b"], false), ["a", "c"]);
  assert.deepEqual(leaving(["a"], { a: "x", b: "y" }), ["b"]);
  const righe = sendRows([
    { id: "z", name: "Zeta", folder: null, modifiedAt: null },
    { id: "b", name: "Beta", folder: "Mostri", modifiedAt: null },
    { id: "a", name: "Alfa", folder: "Mostri", modifiedAt: null }
  ], ["a"], {});
  assert.deepEqual(righe.map(r => [r.id, r.state]), [["a", "toSend"], ["b", "none"], ["z", "none"]], "per cartella, poi per nome; senza cartella in fondo");
});

let app, finto, inviati = 0;
if (pronto) {
  const { window } = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true, url: "http://localhost/" });
  for (const k of ["document", "window", "HTMLElement", "Element", "Node", "Event", "MouseEvent", "sessionStorage", "localStorage", "Image", "MutationObserver"]) {
    globalThis[k] = window[k];
  }
  globalThis.CSS = { escape: s => s };
  const { montaFoundry } = await import("./helpers/foundry-finto.mjs");
  const { mondoDnd } = await import("./helpers/mondo-finto.mjs");
  const parole = Object.fromEntries(Object.entries({
    Riepilogo: "Spuntati: {n} · Verranno tolti dalla dashboard: {m}", InviaN: "Invia ({n})", Cerca: "Cerca per nome", Tutti: "Tutti", Nessuno: "Nessuno",
    StatoDaInviare: "da inviare", StatoInviato: "inviato il {data}", StatoModificato: "modificato dopo l'invio: da rinviare",
    StatoAncora: "ancora sulla dashboard fino al prossimo invio", ConfermaTolti: "Sulla dashboard resteranno solo questi.",
    NessunAttore: "Nessun attore.", NessunaCorrispondenza: "Nessun attore con questo nome."
  }).map(([k, v]) => [`PONTE.${k}`, v]));
  finto = montaFoundry({
    document: window.document,
    Handlebars,
    leggi: async path => readFileSync(new URL(path, REPO), "utf8"),
    lingua: { ...JSON.parse(readFileSync(new URL("lang/it.json", REPO), "utf8")), ...parole },
    mondo: mondoDnd()
  });
  // Il ponte attivo: le sue impostazioni (la chiave è del dispositivo, e qui manca) e il suo invio.
  game.modules.get = id => (id === PONTE ? { active: true, api: { invia: async () => { inviati++; } } } : { version: "prova", active: false });
  game.settings.register(PONTE, "selezione", { default: [] });
  game.settings.register(PONTE, "inviati", { default: {} });
  game.settings.register(PONTE, "ultimoInvio", { default: {} });
  game.settings.register(PONTE, "campagna", { default: "campagna-1" });
  game.settings.register(PONTE, "chiave", { default: "" });
  await game.settings.set(PONTE, "inviati", { lupo: "2026-12-20T10:00:00.000Z" });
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

const scheda = () => app.element.querySelector(".fcp-tab[data-tab=send]");
const quieto = () => finto.quieto(app);
async function tocca(el) {
  assert.ok(el, "l'elemento da toccare c'è");
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  await quieto();
}
const riga = nome => scheda().querySelector(`li[data-name="${nome}"]`);
const spuntati = () => game.settings.get(PONTE, "selezione");

test("Invio sta nel menu ⋯ ed elenca gli attori che il ponte porta, con lo stato di ognuno", async () => {
  await tocca(app.element.querySelector(".fcp-more-menu [data-tab=send]"));
  assert.ok(scheda().classList.contains("active"));
  assert.deepEqual(Array.from(scheda().querySelectorAll("li[data-name]"), li => li.dataset.name), ["Lupo", "Goblin", "Khari", "Mira"]);
  assert.equal(riga("Lupo").dataset.state, "leaving", "inviato prima, ora senza spunta");
  assert.match(riga("Lupo").querySelector(".fcp-send-note").textContent, /ancora sulla dashboard/);
  assert.match(scheda().querySelector(".fcp-gm-hint").textContent, /Spuntati: 0 · Verranno tolti dalla dashboard: 1/);
  assert.equal(scheda().querySelector(".fcp-send-last span").textContent, "Mai inviato da questo mondo.");
});

test("senza chiave su questo dispositivo «Invia» è spento; scritta una volta, resta nelle impostazioni del dispositivo", async () => {
  const invia = () => scheda().querySelector("[data-do=send]");
  assert.equal(invia().disabled, true);
  await tocca(scheda().querySelector("[data-do=key]"));
  assert.ok(finto.notifiche.some(([tipo, testo]) => tipo === "warn" && /Scrivi la chiave/.test(testo)));
  scheda().querySelector("input[name=gmSendKey]").value = "  segreta  ";
  await tocca(scheda().querySelector("[data-do=key]"));
  assert.equal(game.settings.get(PONTE, "chiave"), "segreta");
  assert.equal(scheda().querySelector("input[name=gmSendKey]"), null, "il campo sparisce: la chiave non si rilegge");
  assert.equal(invia().disabled, true, "ancora spento: niente è spuntato");
});

test("le spunte si scrivono nell'impostazione del ponte; Tutti e Nessuno seguono la ricerca", async () => {
  const casella = riga("Goblin").querySelector("input[data-send]");
  casella.checked = true;
  casella.dispatchEvent(new Event("change", { bubbles: true }));
  await quieto();
  assert.deepEqual(spuntati(), ["goblin"]);
  assert.equal(riga("Goblin").dataset.state, "toSend");
  const campo = scheda().querySelector("input[name=gmSendQuery]");
  campo.value = "i";
  campo.dispatchEvent(new Event("input", { bubbles: true }));
  await quieto();
  assert.deepEqual(Array.from(scheda().querySelectorAll("li[data-name]:not([hidden])"), li => li.dataset.name), ["Goblin", "Khari", "Mira"]);
  await tocca(scheda().querySelector("[data-do=all]"));
  assert.deepEqual(spuntati(), ["goblin", "khari", "mira"]);
  await tocca(scheda().querySelector("[data-do=none]"));
  assert.deepEqual(spuntati(), []);
});

test("«Invia» chiama l'invio del ponte, una volta sola", async () => {
  await app.gmSend.add(["goblin", "lupo", "non-esiste"]);
  await quieto();
  assert.deepEqual(spuntati(), ["goblin", "lupo"]);
  const invia = scheda().querySelector("[data-do=send]");
  assert.equal(invia.disabled, false);
  assert.equal(invia.textContent.trim(), "Invia (2)");
  await tocca(invia);
  assert.equal(inviati, 1);
});

test("un invio fatto dal portatile aggiorna stato e ultima data", async () => {
  await game.settings.set(PONTE, "ultimoInvio", { quando: "2026-12-24T21:30:00.000Z", esito: "avvisi" });
  await game.settings.set(PONTE, "inviati", { goblin: "2026-12-24T21:30:00.000Z", lupo: "2026-12-24T21:30:00.000Z" });
  app.gmSend.onSetting(`${PONTE}.inviati`);
  await quieto();
  assert.equal(riga("Goblin").dataset.state, "sent");
  assert.match(scheda().querySelector(".fcp-send-last span").textContent, /Ultimo invio: .* con avvisi\./);
  assert.ok(scheda().querySelector(".fcp-send-last").classList.contains("warn"));
});
