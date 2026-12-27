// COPIA di foundry-ponte-dashboard/scripts/daggerheart-base.mjs (origin/main): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
/** Daggerheart: costanti e letture condivise fra il traduttore e la scheda completa. Puro. */
import { elenco, segno } from "./comune.mjs";

export const GITTATA = { melee: "Melee", veryClose: "Very Close", close: "Close", far: "Far", veryFar: "Very Far", self: "Self" };
export const DANNO = { physical: "phy", magical: "mag" };
export const TRATTI_PG = ["agility", "strength", "finesse", "instinct", "presence", "knowledge"];
export const NOMI_TRATTI = { agility: "Agilità", strength: "Forza", finesse: "Astuzia", instinct: "Istinto", presence: "Presenza", knowledge: "Conoscenza" };

/** Le esperienze: «Comando +3, Intrusione +3». */
export const esperienze = (x) => elenco(x).filter((e) => e?.name).map((e) => `${e.name} ${segno(Number(e.value ?? 0))}`).join(", ");

/**
 * Il danno di un'azione. Le versioni del sistema lo hanno tenuto in posti diversi (`damage.parts[]`
 * fino alla 2.9, `damage.main` dalla 2.12): si provano tutti, e se nessuno c'è è un avviso.
 */
export function danno(azione, l, chi) {
  const d = azione?.damage;
  const parte = d?.main ?? elenco(d?.parts)[0] ?? null;
  const v = parte?.value;
  if (!v) {
    l.avvisa(`${chi}: danno non trovato (né damage.main né damage.parts)`);
    return "";
  }
  let formula = "";
  if (v.custom?.enabled && v.custom.formula) formula = v.custom.formula;
  else if (v.dice) {
    const quanti = v.multiplier === "flat" ? v.flatMultiplier ?? 1 : v.multiplier === "prof" ? "prof×" : "";
    formula = `${quanti === 1 ? "1" : quanti}${v.dice}${v.bonus ? (v.bonus > 0 ? `+${v.bonus}` : v.bonus) : ""}`;
  } else if (v.flatMultiplier != null) formula = String(v.flatMultiplier);
  const tipi = [].concat(parte.type ?? []).map((t) => DANNO[t] ?? t).join("/");
  return [formula, tipi].filter(Boolean).join(" ");
}

