/**
 * I mattoni che rendono giocabile un disegno del portale, uguali per Daggerheart (dh/disegno.mjs) e D&D 5e
 * (dnd/disegno.mjs): lavorano sull'albero gia' disegnato, senza toccare il DOM. I comandi (`data-action` e i suoi
 * dati) li esegue chi ospita la scheda.
 */
import { h } from "./portale/schede-vista.mjs";

export const conClasse = c => n => (n.props?.class ?? "").split(" ").includes(c);
export const aggiungi = (n, classe) => { n.props.class = `${n.props.class ?? ""} ${classe}`.trim(); };

/** Rende toccabile un nodo che nel disegno e' solo da leggere. */
export function tocca(n, dati, etichetta) {
  Object.assign(n.props, dati, { role: "button", tabindex: "0" });
  if (etichetta) n.props["aria-label"] = etichetta;
  aggiungi(n, "fs-tocca");
}

/** I bottoni di un oggetto: `{ testo, primario, dati }` → nodi. */
export const bottoni = comandi => comandi.map(c => h("button", {
  type: "button", class: `fs-ogg-bottone${c.primario ? " fs-ogg-primario" : ""}`, ...c.dati
}, c.testo));

export const bottone = (testo, dati) => h("button", { type: "button", class: "fs-bottone", ...dati }, testo);

/** Le caselle di una fila, da segnare una per una: `counter` con la chiave della risorsa e il numero della casella. */
export function toccaCaselle(fila, chiave, nome) {
  let i = 0;
  const giro = n => {
    if (!n || typeof n !== "object") return;
    if (conClasse("casella")(n)) tocca(n, { "data-action": "counter", "data-key": chiave, "data-box": String(++i) }, `${nome} ${i}`);
    for (const f of n.figli ?? []) giro(f);
  };
  giro(fila);
}

/** Condizioni ed effetti: chiusi, col nome di quelli attivi nel titolo. Resta aperto se lo si apre (cornice.mjs). */
export function condizioniChiuse(condizioni, effetti, t) {
  const attive = [...condizioni.filter(c => c.active).map(c => c.name), ...effetti];
  return h("details", { class: "sez sez--condizioni", "data-fs-piega": "condizioni" },
    h("summary", { class: "sez-titolo" }, h("span", {}, t("FCP.Conditions")),
      attive.length ? h("span", { class: "fs-attive" }, attive.join(" · ")) : null),
    condizioni.length ? h("div", { class: "fs-chips" }, condizioni.map(c => h("button", {
      type: "button", class: "fs-chip", "data-action": "toggleStatus", "data-status-id": c.id, "aria-pressed": String(!!c.active)
    }, c.name))) : null,
    effetti.map(e => h("p", { class: "fs-effetto" }, e)));
}

/**
 * Dentro il riquadro dei PF: la casella col numero, «Ferita» e «Cura» (`hpApply`, col numero letto da chi ospita) e,
 * dove il sistema li ha, «Dai come temporanei» (`hpTemp`).
 */
export function pfDentro(t, aiuto, { temporanei = false } = {}) {
  return [
    aiuto ? h("p", { class: "fs-pf-aiuto" }, aiuto) : null,
    h("input", { type: "text", inputmode: "numeric", class: "fs-pf-casella", name: "hpAmount", placeholder: "0", autocomplete: "off", "aria-label": t("FCP.PF.Quanti") }),
    h("div", { class: "fs-pf-fila" },
      h("button", { type: "button", class: "fs-pf-bottone fs-pf-ferita", "data-action": "hpApply", "data-sign": "-1" }, t("FCP.PF.Ferita")),
      h("button", { type: "button", class: "fs-pf-bottone fs-pf-cura", "data-action": "hpApply", "data-sign": "1" }, t("FCP.PF.Cura"))),
    temporanei ? h("div", { class: "fs-pf-fila fs-pf-piccoli" },
      h("button", { type: "button", class: "fs-pf-bottone fs-pf-temp", "data-action": "hpTemp" }, t("FCP.PF.DaiTemp"))) : null
  ].filter(Boolean);
}
