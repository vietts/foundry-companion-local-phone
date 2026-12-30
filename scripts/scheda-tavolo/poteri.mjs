/**
 * Quello che la Scheda del tavolo aggiunge al disegno per giocare senza cercare: quali incantesimi sono preparati, e i
 * poteri di una capacità che ne ha più d'uno (Potere psionico: Campo protettivo, Colpo psionico, ...), ognuno col suo
 * bottone. Le funzioni sono pure e si provano con node; lo stile sta in styles/scheda-dnd-segni.css.
 */
import { h, trova } from "./portale/schede-vista.mjs";

/** Il dado di attacco furtivo («3d6») fra i numeri in alto: non ha cariche, altrimenti sulla scheda non si vedrebbe. */
export function segnaFurtivo(albero, actor, etichetta) {
  const scala = actor?.system?.scale?.rogue?.["sneak-attack"];
  const dati = scala && trova(albero, n => n.props?.class === "dati");
  if (!dati) return albero;
  const nome = Array.from(actor.items ?? []).find(i => i.system?.identifier === "sneak-attack")?.name ?? etichetta;
  dati.figli.push(h("div", { class: "dato dato--furtivo" }, h("small", {}, nome), " ", h("b", {}, String(scala.formula ?? scala))));
  return albero;
}

/**
 * Lo stato di un incantesimo che si prepara: "sempre", "preparato", "no". Null dove preparare non vuol dire niente
 * (trucchetti, incantesimi innati o di un oggetto).
 */
export function statoPreparato(incantesimo) {
  const s = incantesimo?.system ?? {};
  if (!(Number(s.level) > 0)) return null;
  if (!(s.canPrepare ?? (!s.method || s.method === "spell" || s.method === "pact"))) return null;
  const p = Number(s.prepared ?? 0);
  // la copia che dnd5e tiene per un oggetto che lancia (pergamena, bacchetta) si usa con l'oggetto: non e' «da preparare»
  if (!p && incantesimo.flags?.dnd5e?.cachedFor) return null;
  return p === 2 ? "sempre" : p > 0 ? "preparato" : "no";
}

export const CLASSI_PREPARATO = { sempre: "fs-prep fs-prep--sempre", preparato: "fs-prep", no: "fs-prep fs-prep--no" };

/**
 * L'ordine degli incantesimi nella scheda: per livello, prima quelli pronti (preparati, innati, da un oggetto), poi
 * quelli da preparare; dentro ogni gruppo in ordine alfabetico.
 */
export function ordinaIncantesimi(items) {
  const gruppo = i => Number(statoPreparato(i) === "no");
  return [...items].sort((a, b) => Number(a.system?.level ?? 0) - Number(b.system?.level ?? 0)
    || gruppo(a) - gruppo(b) || a.name.localeCompare(b.name, "it"));
}

/**
 * Lo stesso ordine sull'elenco del ponte, che non porta l'id: ogni voce prende l'oggetto con lo stesso nome e livello.
 * Cosi' le righe disegnate e gli oggetti restano nello stesso ordine, e i doppioni si abbinano giusti.
 */
export function ordinaElenco(elenco, items) {
  const resto = [...elenco];
  const ordinati = [];
  for (const i of ordinaIncantesimi(items)) {
    const n = resto.findIndex(x => x.nome === i.name && x.livello === Number(i.system?.level ?? 0)
      && Boolean(x.preparato) === Boolean(i.system?.prepared));
    if (n < 0) continue;
    const [voce] = resto.splice(n, 1);
    // Il disegno del portale mette in grigio quello che si prepara e non lo e', ma dal ponte non sa se e' la copia di
    // un oggetto: dove qui preparare non vuol dire niente, glielo dice il modo.
    const nonSiPrepara = voce.livello > 0 && statoPreparato(i) === null;
    ordinati.push(nonSiPrepara && (!voce.modo || voce.modo === "pact") ? { ...voce, modo: "oggetto" } : voce);
  }
  // una voce senza oggetto non deve sparire: in fondo al suo livello
  return [...ordinati, ...resto].sort((a, b) => a.livello - b.livello);
}

/**
 * I poteri di un oggetto con più attività di dnd5e, o [] se ne ha una sola (basta «Usa»). Armi e incantesimi no: lì
 * la scelta la fa la finestra di dnd5e.
 * @returns {{id:string, nome:string, tempo:string|null, quando:string|null, usi:string|null}[]}
 */
export function poteriDi(item) {
  const acts = item?.system?.activities;
  if (!acts?.[Symbol.iterator] || item.type === "weapon" || item.type === "spell" || item.system.identified === false) return [];
  const usabili = Array.from(acts).filter(a => a.canUse !== false);
  if (usabili.length < 2) return [];
  return usabili.map(a => ({
    id: a.id,
    nome: a.name || item.name,
    // «Azione» e' il caso normale e non si scrive
    tempo: ["reaction", "bonus"].includes(a.activation?.type) ? a.labels?.activation || null : null,
    quando: a.activation?.condition || null,
    usi: Number(a.uses?.max) > 0 ? `${a.uses.value ?? 0}/${a.uses.max}` : null
  }));
}

/**
 * Il testo di un solo potere dentro la descrizione della capacita' (testo del ponte, coi titoli in grassetto): dal suo
 * titolo («**Campo protettivo.** Ogni volta che...») al titolo dopo, o quello del potere di cui e' una variante
 * («Movimento telecinetico con Energia Psionica»). Se non c'e', la descrizione intera.
 */
export function testoPotere(nome, testo) {
  const n = String(nome ?? "").toLowerCase();
  const parti = String(testo ?? "").split(/\n+(?=\*\*)/).map(p => ({ p, titolo: /^\*\*([^*]+?)[.:]?\*\*/.exec(p)?.[1].trim().toLowerCase() }));
  return (parti.find(x => x.titolo === n) ?? parti.find(x => x.titolo && n.startsWith(`${x.titolo} `)))?.p ?? String(testo ?? "");
}

/** Il dado di una riserva («d6»), se gli usi dell'oggetto sono i dadi di una scala: @scale.psi-warrior.die.number. */
export function dadoRiserva(item, scale) {
  const m = /^@scale\.([\w-]+)\.([\w-]+)\.number$/.exec(String(item?._source?.system?.uses?.max ?? "").trim());
  const facce = m && Number(scale?.[m[1]]?.[m[2]]?.faces);
  return facce ? `d${facce}` : null;
}
