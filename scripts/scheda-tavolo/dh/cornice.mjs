/**
 * La cornice viva della scheda Daggerheart: la parte che scorre, le schede (tab), il riquadro descrittivo. Resta la
 * stessa fra un ridisegno e l'altro, cosi' scroll, tab aperta e riquadro non si perdono a ogni punto ferita segnato.
 * I comandi (`data-action`) non li tocca: il clic prosegue fino all'applicazione che la ospita.
 */
import { h } from "../portale/schede-vista.mjs";
import { apriInfo, chiudiInfo, infoDi, monta } from "../monta.mjs";
import { carteVive } from "./carte-vive.mjs";

export class CorniceDh {
  #radice;
  #pannello;
  #tab = null;
  #alto = 0;
  /** L'oggetto del riquadro aperto (data-fs-chiave), per riaprirlo dopo un ridisegno. */
  #aperto = null;
  #attore = null;
  #carte;

  constructor(doc, { telefono = false } = {}) {
    const div = classe => Object.assign(doc.createElement("div"), { className: classe });
    this.el = div(`fs-cornice${telefono ? " fs-telefono" : ""}`);
    this.#radice = div("schede-radice");
    this.#pannello = Object.assign(doc.createElement("aside"), { className: "info", hidden: true });
    this.el.append(div("fs-fondo"), this.#radice, this.#pannello);
    this.#radice.addEventListener("scroll", () => { if (this.el.isConnected) this.#alto = this.#radice.scrollTop; }, { passive: true });
    this.#carte = carteVive(this.#radice);
    this.el.addEventListener("click", ev => this.#clic(ev));
    this.el.addEventListener("keydown", ev => this.#tasto(ev));
  }

  /** Mette l'albero nuovo. Da chiamare con la cornice gia' nel documento: staccata, lo scroll non si puo' ridare. */
  aggiorna(albero, { attore = null, sfondo = null } = {}) {
    const altro = attore !== this.#attore;
    if (altro) { this.#attore = attore; this.#alto = 0; this.#aperto = null; }
    if (sfondo) this.el.style.setProperty("--sfondo", sfondo);
    const alto = this.#alto;
    const primo = !this.#radice.childElementCount;
    // Le sezioni a scomparsa aperte restano aperte: si guardano qui, un evento "toggle" arriverebbe tardi.
    const aperte = altro ? [] : [...this.#radice.querySelectorAll("details[data-fs-piega][open]")].map(d => d.dataset.fsPiega);
    this.#radice.replaceChildren(monta(albero ?? h("p", { class: "vuoto" }, "Questa scheda non si riesce a mostrare."), this.el.ownerDocument));
    this.el.classList.toggle("fs-fermo", !primo && !altro);
    this.#radice.querySelectorAll("details[data-fs-piega]").forEach(d => { d.open = aperte.includes(d.dataset.fsPiega); });
    this.#applicaTab();
    this.#riapri();
    this.#radice.scrollTop = this.#alto = alto;
    this.#carte();
  }

  #clic(ev) {
    const t = ev.target;
    const tab = t.closest(".tab-voce[data-tab]");
    if (tab) {
      this.#tab = tab.dataset.tab;
      return this.#applicaTab();
    }
    if (t.closest(".info-chiudi")) return this.#chiudi();
    if (this.#pannello.contains(t)) return;
    if (t.closest("[data-action]")) return this.#chiudi();
    // In una riga (armi, capacita') si tocca anche il nome, non solo l'icona.
    const nodo = t.closest("[data-fs-chiave]") ?? t.closest("button") ?? t.closest(".riga")?.querySelector(".ic");
    if (nodo && infoDi.has(nodo)) return this.#apri(nodo);
    this.#chiudi();
  }

  #apri(nodo) {
    this.#aperto = nodo.dataset.fsChiave ?? null;
    apriInfo(this.#pannello, infoDi.get(nodo), nodo);
  }

  #chiudi() {
    this.#aperto = null;
    if (!this.#pannello.hidden) chiudiInfo(this.#pannello);
  }

  /** Il riquadro aperto segue l'attore: stesso oggetto, dati nuovi, il numero che si stava scrivendo resta. */
  #riapri() {
    if (this.#pannello.hidden) return;
    const nodo = this.#aperto && [...this.#radice.querySelectorAll("[data-fs-chiave]")].find(x => x.dataset.fsChiave === this.#aperto);
    if (!nodo || !infoDi.has(nodo)) return this.#chiudi();
    const { scrollTop } = this.#pannello;
    const casella = this.#pannello.querySelector("input");
    const scritto = casella?.value;
    const fuoco = casella && casella === casella.ownerDocument.activeElement;
    this.#apri(nodo);
    const nuova = this.#pannello.querySelector("input");
    if (nuova && scritto) nuova.value = scritto;
    if (nuova && fuoco) nuova.focus();
    this.#pannello.scrollTop = scrollTop;
  }

  #tasto(ev) {
    if (ev.key === "Escape" && !this.#pannello.hidden) {
      ev.stopPropagation();
      return this.#chiudi();
    }
    const finto = ev.target.closest?.(".fs-tocca[role=button]");
    if ((ev.key === "Enter" || ev.key === " ") && finto) {
      ev.preventDefault();
      finto.click();
    }
  }

  #applicaTab() {
    const voce = this.#tab && this.#radice.querySelector(`.tab-voce[data-tab="${CSS.escape(this.#tab)}"]`);
    if (!voce) return;
    const box = voce.closest(".tab");
    box.querySelectorAll(".tab-voce[data-tab]").forEach(x => x.setAttribute("aria-selected", String(x === voce)));
    box.querySelectorAll("[data-pannello]").forEach(p => p.toggleAttribute("data-nascosto", p.dataset.pannello !== this.#tab));
  }
}
