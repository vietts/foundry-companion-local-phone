/**
 * Il vestito della Scheda del tavolo fuori dalla scheda: il wizard di level up di dnd5e e la finestra degli
 * incantesimi di classe lo prendono quando il PG usa la Scheda del tavolo e non siamo sul telefono.
 * Sul telefono le finestre di Foundry che il giocatore apre davvero (level up, riposi, configurazione del tiro,
 * domanda dell'armatura di Daggerheart) prendono lo stesso vestito: scuro dove il companion e' scuro (i PG di
 * Daggerheart e di D&D 5e, che sul telefono hanno la scheda del portale), chiaro («Tavolo») altrove: `vestiTelefono`.
 */
import { MODULE_ID } from "../constants.mjs";
import { sfondoPer } from "./regole.mjs";

const FOGLI = [
  ["fcp-scheda-tavolo-stile", "styles/scheda-tavolo.css"],
  ["fcp-scheda-segni-stile", "styles/scheda-dnd-segni.css"],
  ["fcp-tema-tavolo-stile", "styles/tema-tavolo.css"],
  ["fcp-level-up-guidato-stile", "styles/level-up-guidato.css"],
  ["fcp-livello-dh-stile", "styles/livello-dh.css"]
];

/** I due fogli di stile, una volta per documento (le finestre staccate di v14 hanno il loro). */
export function assicuraStile(doc = document) {
  const v = game.modules.get(MODULE_ID)?.version ?? "0";
  for (const [id, file] of FOGLI) {
    if (doc.getElementById(id)) continue;
    const link = doc.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = foundry.utils.getRoute(`modules/${MODULE_ID}/${file}?v=${v}`);
    doc.head.append(link);
  }
}

/** L'url del quadro di sfondo del PG, come lo usa la scheda. */
export function sfondoUrl(actor) {
  return `url("${foundry.utils.getRoute(`modules/${MODULE_ID}/assets/sfondi-schede/${sfondoPer(actor.id)}.webp`)}")`;
}

/** Il PG ha la Scheda del tavolo? Solo la classe registrata, senza costruire la scheda; vale anche sul telefono. */
export function haSchedaTavolo(actor) {
  if (!actor) return false;
  const id = actor.getFlag?.("core", "sheetClass")
    || game.settings.get("core", "sheetClasses")?.Actor?.[actor.type];
  return id === `${MODULE_ID}.SchedaTavoloDnd` || id === `${MODULE_ID}.SchedaTavoloDh`;
}

/** Il PG si vede con la Scheda del tavolo su questo schermo? Sul telefono (companion aperto) no. */
export function usaSchedaTavolo(actor) {
  return !document.body.classList.contains("fcp-active") && haSchedaTavolo(actor);
}

/**
 * Mette il vestito su un elemento (la finestra degli incantesimi, il wizard, i riposi).
 * Con `ovunque` vale anche sul telefono (il level up guidato).
 */
export function vesti(el, actor, { ovunque = false } = {}) {
  if (!el || !(ovunque ? haSchedaTavolo(actor) : usaSchedaTavolo(actor))) return false;
  assicuraStile(el.ownerDocument);
  el.classList.add("fs-tema");
  el.style.setProperty("--sfondo", sfondoUrl(actor));
  return true;
}

/** Siamo sul telefono (companion aperto in questo documento)? */
const sulTelefono = doc => !!doc?.body?.classList.contains("fcp-active");

/**
 * Sul telefono: il vestito scuro se il PG ha la Scheda del tavolo, altrimenti quello chiaro del companion
 * (classe `fs-chiaro`, che in tema-tavolo.css rimappa i colori). Fuori dal telefono non fa niente.
 */
export function vestiTelefono(el, actor) {
  if (!el || !sulTelefono(el.ownerDocument)) return false;
  if (vesti(el, actor, { ovunque: true })) return true;
  assicuraStile(el.ownerDocument);
  // Il companion scuro (i PG di Daggerheart e di D&D 5e): stesso vestito scuro, col quadro del PG.
  if (el.ownerDocument.body.classList.contains("fcp-notte")) {
    el.classList.add("fs-tema");
    if (actor) el.style.setProperty("--sfondo", sfondoUrl(actor));
    return true;
  }
  el.classList.add("fs-tema", "fs-chiaro");
  el.classList.remove("theme-dark");
  return true;
}

/**
 * Le finestre che un giocatore apre giocando dalla scheda (nomi delle classi: quelle dell'altro sistema non fanno
 * niente). Il level up di dnd5e ha il suo gancio, quelli guidati (D&D e Daggerheart) si vestono da se'.
 */
const FINESTRE_TAVOLO = [
  // dnd5e: riposi, configurazione di tiri e danni, uso di un incantesimo o di un potere
  "ShortRestDialog", "LongRestDialog", "RollConfigurationDialog", "ActivityUsageDialog", "ActivityChoiceDialog",
  // Daggerheart
  "D20RollDialog", "DamageDialog", "DamageReductionDialog", "DhpDowntime", "DhDeathMove", "ActionSelectionDialog",
  "MultiActionSelectionDialog", "BeastformDialog", "ResourceDiceDialog", "RiskItAllDialog"
];

let installato = false;

/** Il wizard di dnd5e e le finestre del gioco: a ogni render, se il PG usa la Scheda del tavolo, su il nostro vestito. */
export function installaTemaWizard() {
  if (installato) return;
  installato = true;
  Hooks.on("renderAdvancementManager", (app, element) => {
    // Il level up guidato si veste da se' (guida.mjs), anche sul telefono.
    if (!app.fsGuidato) vesti(element, app.actor ?? app.clone?.parent ?? null);
  });
  // Sul telefono non fanno niente: li' ci pensa installaFinestreTelefono.
  for (const nome of FINESTRE_TAVOLO) {
    Hooks.on(`render${nome}`, (app, element) => vesti(element, attoreDi(app)));
  }
}

let installateTelefono = false;

/** L'attore dietro una finestra di Foundry, dove c'e': il primo fra i posti in cui le finestre lo tengono. */
function attoreDi(app) {
  const daUuid = typeof app.config?.source?.actor === "string" ? globalThis.fromUuidSync?.(app.config.source.actor) : null;
  return [app.actor, app.document, app.document?.actor, app.item?.actor, app.activity?.actor,
    app.config?.subject?.actor, app.config?.subject, daUuid].find(a => a?.documentName === "Actor") ?? null;
}

/**
 * Sul telefono, le altre finestre di Foundry che il giocatore apre davvero, nel vestito del companion:
 * riposi e configurazione del tiro di dnd5e, domanda dell'armatura (riduzione del danno) di Daggerheart.
 * I nomi delle classi che non esistono nel sistema attivo non fanno niente.
 */
export function installaFinestreTelefono() {
  if (installateTelefono) return;
  installateTelefono = true;
  for (const nome of ["ShortRestDialog", "LongRestDialog", "RollConfigurationDialog", "DamageReductionDialog"]) {
    Hooks.on(`render${nome}`, (app, element) => vestiTelefono(element, attoreDi(app)));
  }
}
