// COPIA di foundry-ponte-dashboard/scripts/comune.mjs (origin/main): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
/**
 * Ponte dashboard: i pezzi comuni ai traduttori. Puro: niente Foundry, niente rete.
 *
 * Un traduttore riceve la «vista» di un attore (oggetto semplice con i valori GIÀ calcolati dal
 * sistema, vedi vista.mjs) e la porta nella forma di Mondo. Ogni lettura passa da un lettore che
 * annota cosa manca: così un aggiornamento del sistema che sposta un campo diventa un avviso con
 * nome e percorso, non uno statblock vuoto che sembra buono.
 */

/** Versione del contratto con la dashboard. Si alza solo se cambia la forma di ciò che si manda. */
export const FORMATO = 2; // 2: i PG portano `scheda` e `proprietari` (Mondo accetta 1 e 2)

export function prendi(oggetto, percorso) {
  let v = oggetto;
  for (const k of percorso.split(".")) {
    if (v == null) return undefined;
    v = v[k];
  }
  return v;
}

const vuoto = (v) => v == null || v === "" || (typeof v === "number" && Number.isNaN(v));

/**
 * Un lettore per un attore. `serve` legge un campo obbligatorio (anche fra più percorsi, il primo
 * pieno vince); `forse` legge un campo facoltativo.
 *
 * L'avviso scatta solo se il CAMPO NON ESISTE in nessuno dei percorsi: è il segno che un aggiornamento
 * del sistema l'ha spostato o rinominato. Un campo che c'è ma è vuoto (un PNG senza GS, che nessuno ha
 * mai riempito) non è un guasto del ponte: avvisarlo terrebbe lo stato sempre giallo e lo renderebbe inutile.
 */
export function lettore(vista, avvisi, chi) {
  const primo = (percorsi) => {
    for (const p of [].concat(percorsi)) {
      const v = prendi(vista, p);
      if (!vuoto(v)) return v;
    }
    return null;
  };
  const esiste = (p) => prendi(vista, p) !== undefined;
  return {
    serve(percorsi) {
      const v = primo(percorsi);
      if (v == null && ![].concat(percorsi).some(esiste)) avvisi.push(`${chi}: manca ${[].concat(percorsi).join(" o ")}`);
      return v;
    },
    forse: primo,
    /** Un avviso che non è un campo mancante (es. una forma che non si riconosce). */
    avvisa(testo) {
      avvisi.push(`${chi}: ${testo}`);
    },
  };
}

const ENTITA = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " ", "&rsquo;": "’", "&lsquo;": "‘" };

/**
 * Da HTML di Foundry a testo con **grassetto** e _corsivo_. I riferimenti di Foundry diventano la loro
 * etichetta: @UUID[…]{etichetta} → etichetta, &Reference[cosa …] → cosa, [[/r 1d4]] → 1d4,
 * @Lookup[@name] → il nome dell'attore. `righe: false` mette tutto su una riga.
 */
export function testoPiano(html, { nome = "", righe = true, arricchisci = null } = {}) {
  if (typeof html !== "string" || !html.trim()) return "";
  // i codici propri di un sistema (prove, danni, formule) prima delle regole generiche
  let t = arricchisci ? arricchisci(html) : html;
  t = t
    .replace(/@UUID\[[^\]]*\]\{([^}]*)\}/g, "$1")
    .replace(/@UUID\[[^\]]*\]/g, "")
    .replace(/@Embed\[[^\]]*\](\{[^}]*\})?/g, "")
    .replace(/&(?:amp;)?Reference\[([^\s\]]+)[^\]]*\](\{([^}]*)\})?/g, (_, cosa, __, etichetta) => etichetta ?? cosa)
    // [[lookup @name lowercase]]{mostro}: il nome dell'attore (l'etichetta è solo il ripiego di Foundry)
    .replace(/\[\[lookup\s+@name([^\]]*)\]\](\{[^}]*\})?/gi, (_, opz) => (/lowercase/i.test(opz) ? (nome || "creatura").toLowerCase() : nome || "creatura"))
    .replace(/\[\[lookup[^\]]*\]\](\{([^}]*)\})?/gi, (_, __, etichetta) => etichetta ?? "")
    .replace(/\[\[\/\w+\s+([^\]]*?)\]\](\{([^}]*)\})?/g, (_, dentro, __, etichetta) => etichetta ?? dentro.replace(/\s*#.*$/, "").trim())
    .replace(/@Lookup\[@name\]/gi, nome || "creatura")
    .replace(/@Lookup\[[^\]]*\]/g, "")
    .replace(/<\s*(strong|b)\b[^>]*>/gi, "**").replace(/<\s*\/\s*(strong|b)\s*>/gi, "**")
    .replace(/<\s*(em|i)\b[^>]*>/gi, "_").replace(/<\s*\/\s*(em|i)\s*>/gi, "_")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*li\b[^>]*>/gi, "\n- ")
    .replace(/<\s*\/\s*(p|div|h\d|li|ul|ol|tr|table|section)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z#0-9]+;/gi, (e) => ENTITA[e] ?? e);
  t = t.replace(/\*\*\s*\*\*/g, "").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{2,}/g, "\n").trim();
  return righe ? t : t.replace(/\n+/g, " ");
}

/** Prima lettera maiuscola: «leader» → «Leader», «very close» → «Very close». */
export const maiuscola = (s) => (typeof s === "string" && s ? s[0].toUpperCase() + s.slice(1) : s ?? "");

/** Un numero col segno: 3 → «+3», -1 → «−1». */
export const segno = (n) => (typeof n !== "number" || Number.isNaN(n) ? "" : n < 0 ? `−${Math.abs(n)}` : `+${n}`);

/** Gli elementi di una raccolta di Foundry, che nella vista può essere un array o un oggetto per id. */
export const elenco = (x) => {
  if (Array.isArray(x)) return x;
  if (x instanceof Set) return [...x];
  if (x instanceof Map) return [...x.values()];
  return x && typeof x === "object" ? Object.values(x) : [];
};
