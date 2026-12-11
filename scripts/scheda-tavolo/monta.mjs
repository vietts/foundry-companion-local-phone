/**
 * Dall'albero del disegno ({ tag, props, figli, info }, vedi portale/schede-vista.mjs) ai nodi del documento, e il
 * riquadro descrittivo che si apre toccando un'icona. Come schede.js del portale, ma col documento passato
 * (una finestra staccata di Foundry 14 vive in un altro documento: niente `document` globale).
 */
import { h } from "./portale/schede-vista.mjs";

/** Le info di ogni nodo montato che ne ha (l'icona → il riquadro da aprire). */
export const infoDi = new WeakMap();

export function monta(n, doc) {
  if (typeof n === "string" || typeof n === "number") return doc.createTextNode(String(n));
  const e = doc.createElement(n.tag);
  for (const [k, v] of Object.entries(n.props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    e.setAttribute(k, v === true ? "" : String(v));
  }
  if (n.tag === "img") e.addEventListener("error", () => e.closest(".ic, .carta, .ritratto")?.classList.add("senza-img"), { once: true });
  for (const f of n.figli ?? []) e.append(monta(f, doc));
  if (n.info) infoDi.set(e, n.info);
  return e;
}

/** **grassetto** e _corsivo_ del testo piano del ponte → nodi. */
function grassetti(riga) {
  return riga.split(/(\*\*[^*]+\*\*|_[^_]+_)/).filter(Boolean).map(t =>
    t.startsWith("**") ? h("strong", {}, t.slice(2, -2)) : t.startsWith("_") && t.endsWith("_") && t.length > 2 ? h("em", {}, t.slice(1, -1)) : t);
}

/** Il contenuto del riquadro descrittivo (albero puro). */
export function corpoInfo(info) {
  return h("div", { class: "info-corpo" },
    h("button", { type: "button", class: "info-chiudi", "aria-label": "Chiudi" }, "×"),
    info.arte ? h("img", { class: "info-arte", src: info.arte, alt: "" }) : null,
    h("h3", { class: "info-titolo" }, info.titolo),
    info.sotto ? h("p", { class: "info-sotto" }, info.sotto) : null,
    info.righe?.length ? h("dl", { class: "info-righe" }, info.righe.map(([k, v]) => h("div", { class: "info-riga" }, h("dt", {}, k), h("dd", {}, v)))) : null,
    info.testo ? h("div", { class: "info-testo" }, info.testo.split("\n").map(p => h("p", {}, ...grassetti(p)))) : null);
}

export function apriInfo(pannello, info, da) {
  pannello.replaceChildren(monta(corpoInfo(info), pannello.ownerDocument));
  pannello.hidden = false;
  pannello.scrollTop = 0;
  pannello.parentElement?.querySelectorAll("[data-attivo]").forEach(x => x.removeAttribute("data-attivo"));
  da?.setAttribute("data-attivo", "");
}

export function chiudiInfo(pannello) {
  pannello.hidden = true;
  pannello.parentElement?.querySelectorAll("[data-attivo]").forEach(x => x.removeAttribute("data-attivo"));
}

/** Ridisegna il riquadro senza perdere il punto di lettura ne' il fuoco su un bottone Equipaggia/Togli. */
export function rifaiConservando(pannello, rifai) {
  const alto = pannello.scrollTop;
  const attivo = pannello.ownerDocument?.activeElement;
  const azione = attivo && pannello.contains(attivo) ? attivo.dataset?.fsOgg : undefined;
  rifai();
  pannello.scrollTop = alto;
  if (azione) [...pannello.querySelectorAll("[data-fs-ogg]")].find(x => x.dataset.fsOgg === azione)?.focus();
}
