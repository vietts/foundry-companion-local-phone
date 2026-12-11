/**
 * Il vestito della Scheda del tavolo fuori dalla scheda: il wizard di level up di dnd5e e la finestra degli
 * incantesimi di classe lo prendono quando il PG usa la Scheda del tavolo e non siamo sul telefono
 * (sul telefono quelle finestre hanno il tema chiaro del companion).
 */
import { MODULE_ID } from "../constants.mjs";
import { sfondoPer } from "./regole.mjs";

const FOGLI = [
  ["fcp-scheda-tavolo-stile", "styles/scheda-tavolo.css"],
  ["fcp-tema-tavolo-stile", "styles/tema-tavolo.css"],
  ["fcp-level-up-guidato-stile", "styles/level-up-guidato.css"]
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
  return id === `${MODULE_ID}.SchedaTavoloDnd`;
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

let installato = false;

/** Il wizard di dnd5e e le finestre di riposo: a ogni render, se il PG usa la Scheda del tavolo, su il nostro vestito. */
export function installaTemaWizard() {
  if (installato) return;
  installato = true;
  Hooks.on("renderAdvancementManager", (app, element) => {
    // Il level up guidato si veste da se' (guida.mjs), anche sul telefono.
    if (!app.fsGuidato) vesti(element, app.actor ?? app.clone?.parent ?? null);
  });
  // Le finestre di riposo di dnd5e (dai bottoni della scheda o dalla richiesta del GM).
  for (const nome of ["ShortRestDialog", "LongRestDialog"]) {
    Hooks.on(`render${nome}`, (app, element) => vesti(element, app.actor ?? app.document ?? null));
  }
}
