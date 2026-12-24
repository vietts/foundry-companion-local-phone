import { h } from "./portale/schede-vista.mjs";

/** **grassetto** e _corsivo_ del testo piano del ponte → nodi. */
export function grassetti(riga) {
  return riga.split(/(\*\*[^*]+\*\*|_[^_]+_)/).filter(Boolean).map(t =>
    t.startsWith("**") ? h("strong", {}, t.slice(2, -2)) : t.startsWith("_") && t.endsWith("_") && t.length > 2 ? h("em", {}, t.slice(1, -1)) : t);
}
