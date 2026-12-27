// COPIA di foundry-ponte-dashboard/scripts/dnd5e-base.mjs (origin/main): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
/** dnd5e: costanti e letture condivise fra il traduttore e la scheda completa. Puro. */

export const CARATTERISTICHE = ["str", "dex", "con", "int", "wis", "cha"];
export const NOMI_CAR = { str: "For", dex: "Des", con: "Cos", int: "Int", wis: "Sag", cha: "Car" };
export const VELOCITA = { walk: "", fly: "volo", swim: "nuoto", climb: "scalare", burrow: "scavare" };

export function velocita(movimento) {
  if (!movimento) return null;
  const unita = movimento.units ?? "m";
  const voci = Object.keys(VELOCITA)
    .map((k) => [k, movimento[k] ?? movimento.speeds?.[k]])
    .filter(([, v]) => typeof v === "number" && v > 0)
    .map(([k, v]) => `${VELOCITA[k] ? VELOCITA[k] + " " : ""}${v} ${unita}`);
  return voci.length ? voci.join(", ") : null;
}

