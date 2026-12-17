/**
 * Il level up guidato: per i PG con la Scheda del tavolo il wizard di dnd5e (AdvancementManager) prende la nostra
 * cornice. Il wizard resta lui (tiene lo stato e alla fine salva con il suo performBulkUpdate); noi ci mettiamo
 * sopra, a ogni render:
 *  - la pagina d'apertura «Cosa ottieni» (sovrapposta, fino a «Cominciamo»);
 *  - la barra dei passi e una riga che dice cosa fare, con i titoli in italiano;
 *  - i passi senza scelta (valori di scala, privilegi non opzionali) avanzati da soli, una volta sola;
 *  - il riepilogo «prima → dopo» al posto del salvataggio diretto: «Completa» lo apre, «Conferma» salva.
 * Uguale su computer e telefono (sul telefono a tutto schermo). Progetto: docs/superpowers/specs/2026-12-11-level-up-guidato-design.md
 * Sul telefono vale per tutti i PG: chi non ha la Scheda del tavolo lo vede nel vestito chiaro del companion (#21).
 */
import { haSchedaTavolo, vestiTelefono, vesti } from "../scheda-tavolo/tema.mjs";
import { barra, deveSaltare, passiVisibili, riassumiPasso } from "./passi.mjs";
import { confronta } from "./confronto.mjs";
import { attoreGuidaAttiva, dopoRender, fotoDelClone, fotografa, livelloNuovo, statoNuovo } from "./stato.mjs";

const t = k => game.i18n.localize(k);
const f = (k, d) => game.i18n.format(k, d);
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

/** Il level up di questo PG va guidato? Scheda del tavolo su qualsiasi schermo; sul telefono sempre. */
export const usaGuidato = actor => actor?.type === "character"
  && (haSchedaTavolo(actor) || document.body.classList.contains("fcp-active"));

/** I wizard guidati aperti: la lista delle scelte (picker.mjs) li usa per sapere se e per chi vestirsi. */
const aperti = new Set();

/** L'attore del level up guidato aperto, o null. */
export const guidaAttiva = () => attoreGuidaAttiva(aperti, ui.activeWindow);

/** Stato della guida per ogni wizard: apertura ancora su, passi gia' saltati, riepilogo confermato. */
const stati = new WeakMap();
const statoDi = app => {
  if (!stati.has(app)) stati.set(app, statoNuovo());
  return stati.get(app);
};

/** Un passo del wizard in dati semplici per passi.mjs. */
function grezzo(step, actor) {
  const adv = step.flow?.advancement;
  const level = step.flow?.level;
  const p = { type: adv.type, title: adv.title, level };
  if (adv.type === "HitPoints") p.pfMedia = (Number(adv.average) || 0) + (actor.system.abilities?.con?.mod ?? 0);
  if (adv.type === "ItemChoice") p.scelte = adv.configuration?.choices?.[level]?.count ?? 1;
  if (adv.type === "ScaleValue") {
    const v = l => { const x = adv.valueForLevel?.(l); return x == null ? "—" : String(x.display ?? x); };
    p.ora = v(level - 1);
    p.dopo = v(level);
  }
  if (adv.type === "ItemGrant") {
    p.oggetti = (adv.configuration?.items ?? []).map(i => fromUuidSync(i.uuid)?.name).filter(Boolean);
    p.opzionale = !!adv.configuration?.optional;
  }
  return p;
}

const bottoneAvanti = el => el.querySelector('[data-application-part="manager"] nav [data-action="next"], [data-application-part="manager"] nav [data-action="complete"]');

/**
 * Apertura e riepilogo prendono il posto del passo (il resto si nasconde col CSS, classe fs-lu-coperto):
 * cosi' la finestra si misura su di loro e i bottoni restano visibili.
 */
function sovrapponi(contenuto, classe, html) {
  contenuto.querySelector(`.${classe}`)?.remove();
  contenuto.closest(".application")?.classList.add("fs-lu-coperto");
  const doc = contenuto.ownerDocument;
  const div = doc.createElement("div");
  div.className = `fs-lu-sopra ${classe}`;
  div.innerHTML = html;
  contenuto.append(div);
  return div;
}

function togli(div) {
  div.closest(".application")?.classList.remove("fs-lu-coperto");
  div.remove();
}

function mostraApertura(app, el, contenuto, riass, livello, st) {
  const voci = riass.map(r => `<li class="${r.daScegliere ? "da-scegliere" : ""}">${esc(r.voce)}${r.daScegliere ? ` <em>${esc(t("FCP.LU.DaScegliere"))}</em>` : ""}</li>`);
  const incantatore = Object.values(app.actor.classes ?? {}).some(c => [c, c.subclass].some(i => (i?.system.spellcasting?.progression ?? "none") !== "none"));
  if (incantatore) voci.push(`<li class="da-scegliere">${esc(t("FCP.LU.AllaFine"))}</li>`);
  const div = sovrapponi(contenuto, "fs-lu-apertura", `
    <h2>${esc(f("FCP.LU.Apertura", { n: livello, nome: app.actor.name }))}</h2>
    <ul>${voci.join("")}</ul>
    <div class="fs-lu-bottoni"><button type="button" class="fs-lu-primario" data-fs-lu="comincia">${esc(t("FCP.LU.Comincia"))}</button></div>`);
  div.querySelector('[data-fs-lu="comincia"]').addEventListener("click", () => {
    st.apertura = false;
    togli(div);
    cornice(app, el);
  });
}

function mostraRiepilogo(app, el, st) {
  const contenuto = el.querySelector(".window-content");
  const { righe, nuovi } = confronta(fotografa(app.actor), fotoDelClone(app));
  const livello = livelloNuovo(app.actor);
  const div = sovrapponi(contenuto, "fs-lu-riepilogo", `
    <h2>${esc(t("FCP.LU.Riepilogo"))}</h2>
    <dl>${righe.map(r => `<dt>${esc(r.etichetta)}</dt><dd>${esc(r.prima)} <span>→</span> <b>${esc(r.dopo)}</b></dd>`).join("")}</dl>
    ${nuovi.length ? `<h3>${esc(t("FCP.LU.Nuovo"))}</h3><p>${nuovi.map(esc).join(", ")}</p>` : ""}
    <div class="fs-lu-bottoni">
      <button type="button" data-fs-lu="indietro">${esc(t("FCP.LU.Indietro"))}</button>
      <button type="button" class="fs-lu-primario" data-fs-lu="conferma">${esc(f("FCP.LU.Conferma", { n: livello }))}</button>
    </div>`);
  div.querySelector('[data-fs-lu="indietro"]').addEventListener("click", () => togli(div));
  div.querySelector('[data-fs-lu="conferma"]').addEventListener("click", () => {
    st.confermato = true;
    togli(div);
    el.querySelector('[data-application-part="manager"] nav [data-action="complete"]')?.click();
  });
}

/** Il passo attuale: se non e' una pagina lo si fa avanzare (una volta), altrimenti resta da compilare. */
function passoCorrente(app, el) {
  const st = statoDi(app);
  if (st.apertura) return;
  const passi = passiVisibili(app.steps);
  const i = passi.indexOf(app.step);
  if (i < 0) return;
  const r = riassumiPasso(grezzo(passi[i], app.actor));
  if (!deveSaltare(r, app.step, st.saltati)) return;
  st.saltati.add(app.step);
  setTimeout(() => bottoneAvanti(el)?.click(), 0);
}

function cornice(app, el) {
  const st = statoDi(app);
  dopoRender(st);
  const contenuto = el.querySelector(".window-content");
  if (!contenuto) return;
  const passi = passiVisibili(app.steps);
  const riass = passi.map(s => riassumiPasso(grezzo(s, app.actor)));
  const corrente = passi.indexOf(app.step);
  const indice = corrente < 0 ? passi.length : corrente;
  const livello = livelloNuovo(app.actor);
  const doc = el.ownerDocument;

  const titolo = el.querySelector(".window-title");
  if (titolo) titolo.textContent = f("FCP.LU.Titolo", { nome: app.actor.name, n: livello });

  contenuto.querySelector(".fs-lu-barra")?.remove();
  const nav = doc.createElement("nav");
  nav.className = "fs-lu-barra";
  nav.innerHTML = barra(riass, indice, { apertura: st.apertura }).map(b => `<span class="fs-lu-tappa ${b.stato}">${esc(b.etichetta)}</span>`).join("");
  contenuto.prepend(nav);

  const r = riass[indice];
  const testa = contenuto.querySelector('[data-application-part="header"]');
  const h3 = testa?.querySelector("h3");
  if (h3 && r) h3.textContent = r.titolo;
  if (testa && r && !testa.querySelector(".fs-lu-guida")) {
    const p = doc.createElement("p");
    p.className = "fs-lu-guida";
    const chiave = ["HitPoints", "ItemChoice", "AbilityScoreImprovement", "Subclass", "Trait"].includes(r.tipo) ? r.tipo : "Altro";
    p.textContent = f(`FCP.LU.Guida.${chiave}`, { n: grezzo(passi[indice], app.actor).scelte ?? 1 });
    h3 ? h3.after(p) : testa.prepend(p);
  }

  // «Completa» apre il riepilogo; solo «Conferma» lascia passare il clic a dnd5e. In cattura sull'elemento, che
  // ApplicationV2 conserva tra un render e l'altro, cosi' arriva prima del gestore delle azioni.
  if (!el.dataset.fsLu) {
    el.dataset.fsLu = "1";
    el.addEventListener("click", ev => {
      if (!ev.target.closest?.('[data-application-part="manager"] nav [data-action="complete"]') || st.confermato) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      mostraRiepilogo(app, el, st);
    }, { capture: true });
  }

  if (st.apertura) mostraApertura(app, el, contenuto, riass, livello, st);
  else passoCorrente(app, el);
}

/** I wizard guidati per chiave, perche' la loro conferma di chiusura sappia di chi e'. */
const conferme = new Map();
let chiaviConferma = 0;

/** Una volta per wizard: la conferma che apre (_confirmDialog di dnd5e) porta con se' la chiave del wizard. */
function marcaConferma(app) {
  if (app.fsLuChiave || typeof app._confirmDialog !== "function") return;
  app.fsLuChiave = `fs-lu-${++chiaviConferma}`;
  conferme.set(app.fsLuChiave, app);
  const originale = app._confirmDialog.bind(app);
  app._confirmDialog = config => originale({ ...config, fsLuConferma: app.fsLuChiave });
}

let installato = false;

export function installaLevelUpGuidato() {
  if (installato || game.system.id !== "dnd5e") return;
  installato = true;
  Hooks.on("renderAdvancementManager", (app, element) => {
    if (!app.fsGuidato) return;
    aperti.add(app);
    marcaConferma(app);
    vesti(element, app.actor, { ovunque: true }) || vestiTelefono(element, app.actor);
    element.classList.add("fs-lu");
    element.classList.toggle("fs-lu-telefono", element.ownerDocument.body.classList.contains("fcp-active"));
    element.classList.remove("theme-dark", "theme-light", "themed");
    // Sul computer: finestra alta fissa e centrata, il passo scorre dentro e i bottoni restano in fondo.
    if (!element.classList.contains("fs-lu-telefono") && !app.fsLuMisurata) {
      app.fsLuMisurata = true;
      const height = Math.min(window.innerHeight - 60, 820);
      app.setPosition({ width: 600, height, top: Math.max(20, (window.innerHeight - height) / 2) });
    }
    try {
      cornice(app, element);
    } catch (err) {
      // La cornice e' un di piu': se si rompe, il wizard di dnd5e resta usabile sotto.
      console.error("foundry-companion-local-phone | level up guidato: cornice non riuscita", err);
    }
  });
  Hooks.on("closeAdvancementManager", app => {
    aperti.delete(app);
    // Dopo un attimo: la conferma si chiude insieme al wizard.
    setTimeout(() => conferme.delete(app.fsLuChiave), 1000);
  });
  // La conferma «Ferma l'Avanzamento» (DialogV2 figlia del wizard): stesso vestito del level up guidato.
  Hooks.on("renderDialogV2", (dialog, element) => {
    const app = conferme.get(dialog.options?.fsLuConferma);
    if (!app) return;
    vesti(element, app.actor, { ovunque: true }) || vestiTelefono(element, app.actor);
    element.classList.add("fs-lu-conferma");
  });
}
