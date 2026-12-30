/**
 * Le monete segnate dalla Scheda del tavolo: una casella per tipo al posto della riga «Denaro» del portale.
 * Si scrive il totale («30») oppure quanto entra o esce («+10», «-12»).
 */
export const MONETE = ["pp", "gp", "ep", "sp", "cp"];

/** Il nuovo totale; null se non e' un numero o si andrebbe sotto zero. */
export function scrittoDenaro(testo, attuale) {
  const s = String(testo ?? "").trim();
  if (!/^([+-]?\d{1,7})?$/.test(s)) return null;
  const nuovo = /^[+-]/.test(s) ? (Number(attuale) || 0) + Number(s) : Number(s);
  return nuovo >= 0 ? nuovo : null;
}

/** Ridisegna la sezione «Denaro» dentro `radice` (la crea sotto l'inventario se il PG non ha monete). */
export function casellaDenaro(radice, currency, { titolo, sigle, monete = MONETE }) {
  const doc = radice.ownerDocument;
  const el = (tag, classe, testo) => Object.assign(doc.createElement(tag), { className: classe, ...(testo ? { textContent: testo } : {}) });
  let sezione = radice.querySelector('[data-sezione="denaro"]');
  if (!sezione) {
    const dopo = radice.querySelector('[data-sezione="inventario"]');
    if (!dopo) return;
    sezione = el("section", "sez sez--denaro");
    sezione.dataset.sezione = "denaro";
    dopo.after(sezione);
  }
  const fila = el("div", "fs-monete");
  for (const m of monete) {
    const input = el("input", "fs-moneta-casella");
    input.type = "text";
    input.autocomplete = "off";
    input.name = `fs-moneta-${m}`;
    input.dataset.moneta = m;
    input.value = String(Number(currency?.[m]) || 0);
    input.setAttribute("aria-label", sigle[m]);
    const voce = el("label", `fs-moneta moneta--${m}`);
    voce.append(input, el("span", "", sigle[m]));
    fila.append(voce);
  }
  sezione.replaceChildren(el("h2", "sez-titolo", titolo), fila);
}

/** `monete` e `campo` cambiano col sistema: D&D le tiene in system.currency, Daggerheart in system.gold. */
export async function salvaDenaro(actor, casella, { monete = MONETE, campo = "currency" } = {}) {
  if (!actor?.isOwner) return;
  const m = casella.dataset.moneta;
  if (!monete.includes(m)) return;
  const attuale = Number(actor.system[campo]?.[m]) || 0;
  const nuovo = scrittoDenaro(casella.value, attuale);
  casella.value = String(nuovo ?? attuale);
  if (nuovo !== null && nuovo !== attuale) await actor.update({ [`system.${campo}.${m}`]: nuovo });
}
