// COPIA di foundry-ponte-dashboard/scripts/scheda-comune.mjs (HEAD): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
/**
 * La scheda completa di un PG (blocco `scheda` dentro i dati del pg), per la pagina Schede del portale.
 * Quello che è uguale nei due sistemi. Puro.
 *
 * Le immagini restano percorsi di Foundry così come sono (es. `assets/paca.webp`): il portale le serve
 * passando da sé. Le letture sono tutte facoltative: i campi senza cui un PG non ha senso li controlla
 * già il traduttore (`personaggio()`), qui non si ripetono gli avvisi.
 */
import { testoPiano } from "./comune.mjs";

export const VERSIONE_SCHEDA = 1;

/** Un oggetto magico che il PG non ha ancora identificato (dnd5e): di suo si sa solo quello che il master lascia vedere. */
export const ignoto = (o) => o?.system?.identified === false;

/** I blocchi «segreto» di Foundry non ancora rivelati: li vede solo il master, nella scheda del PG non entrano. */
const SEGRETO = /<section\b(?![^>]*\brevealed\b)[^>]*\bclass="[^"]*\bsecret\b[^"]*"[^>]*>[\s\S]*?<\/section>/gi;

/** Testo piano su più righe dalla descrizione di un oggetto (stringa o `{ value }`). */
export function testoDi(oggetto, nome = "", arricchisci = null) {
  const d = ignoto(oggetto) ? oggetto.system.unidentified?.description : oggetto?.system?.description;
  const html = String((typeof d === "string" ? d : d?.value) ?? "").replace(SEGRETO, "");
  return testoPiano(html, { nome, arricchisci }) || (ignoto(oggetto) ? "Da identificare." : "");
}

/** Il pezzo comune. `chi` porta i campi che ogni sistema legge a modo suo. */
export function schedaComune(vista, sistema, { livello = null, classe = null, sottoclasse = null, stirpe = null, origine = null, denaro = [], inventario = [], capacita = [] } = {}) {
  return {
    versione: VERSIONE_SCHEDA,
    sistema,
    nome: vista.name ?? "",
    ritratto: vista.img || null,
    livello,
    classe,
    sottoclasse,
    stirpe,
    origine,
    denaro,
    inventario,
    capacita,
  };
}

/** Le monete con valore diverso da zero, nell'ordine dato: [{ nome, valore }]. */
export function monete(contenitore, ordine) {
  return ordine.map((k) => ({ nome: k, valore: Number(contenitore?.[k] ?? 0) })).filter((m) => m.valore > 0);
}

/** Una voce d'inventario. */
export function voceInventario(o, nomePg, arricchisci = null) {
  return {
    nome: o.name,
    icona: o.img || null,
    tipo: o.type,
    quantita: Number(o.system?.quantity ?? 1),
    equipaggiato: Boolean(o.system?.equipped),
    testo: testoDi(o, nomePg, arricchisci),
    ...(cariche(o) ? { usi: cariche(o) } : {}),
  };
}

/**
 * Le cariche di un oggetto, se ne ha: { valore, max, recupero, id, attivita } oppure null. `recupero` è il codice di
 * Foundry (sr, lr, dawn…). Se l'oggetto non ne ha di sue si guardano le attività; `id` e `attivita` dicono dove
 * scrivere quando se ne spende una.
 */
export function usiDi(o) {
  if (ignoto(o)) return null; // le cariche direbbero cosa fa
  const attivita = Object.entries(o.system?.activities ?? {});
  for (const [chiave, u] of [[null, o.system?.uses ?? o.system?.resource], ...attivita.map(([k, a]) => [a?._id ?? k, a?.uses])]) {
    const max = Number(u?.max);
    if (!u || !Number.isFinite(max) || max <= 0) continue;
    const valore = u.value != null ? Number(u.value) : u.spent != null ? max - Number(u.spent) : max;
    const periodi = Object.values(u.recovery ?? {}).map((r) => r?.period);
    const recupero = ["sr", "lr", "day", "dawn", "dusk"].find((p) => periodi.includes(p)) ?? null;
    return { valore, max, recupero, id: o._id ?? null, attivita: chiave };
  }
  return null;
}

/** Le cariche di armi e oggetti contano solo se si ricaricano: un «1/1» di una corda non è una carica. */
export function cariche(o) {
  const u = usiDi(o);
  return u?.recupero ? u : null;
}
