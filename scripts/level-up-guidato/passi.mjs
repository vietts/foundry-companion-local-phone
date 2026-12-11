/**
 * Il riassunto di un passo del wizard di dnd5e, per l'apertura «Cosa ottieni», la barra e i salti.
 * Riceve dati semplici (vedi guida.mjs), non oggetti di Foundry: cosi' si prova con node.
 * PassoGrezzo = { type, title, level, pfMedia?, scelte?, ora?, dopo?, oggetti?, opzionale? }
 */
import { titoloItaliano } from "./testi.mjs";

export function riassumiPasso(p) {
  const titolo = titoloItaliano(p.title ?? "");
  const r = (pagina, voce, daScegliere = false) => ({ tipo: p.type, titolo, pagina, voce, daScegliere });
  switch (p.type) {
    case "HitPoints": return r(true, `+${p.pfMedia ?? 0} punti ferita (media)`);
    case "ItemChoice": return r(true, `${p.scelte ?? 1} da scegliere: ${titolo}`, true);
    case "AbilityScoreImprovement": return r(true, "Talento o aumento dei punteggi", true);
    case "Subclass": return r(true, "La sottoclasse", true);
    case "Trait": return r(true, titolo, true);
    case "ScaleValue": return r(false, `${titolo}: ${p.ora ?? "—"} → ${p.dopo ?? "—"}`);
    case "ItemGrant": return r(!!p.opzionale, (p.oggetti ?? []).length ? `${titolo}: ${p.oggetti.join(", ")}` : titolo);
    default: return r(true, titolo);
  }
}

/** I passi del wizard che dnd5e mostra: con un avanzamento e non automatici (come il suo conteggio). */
export const passiVisibili = steps => steps.filter(s => s.flow?.advancement && !s.automatic);

/** La barra: «Cosa ottieni», una voce per ogni passo che e' una pagina, «Fine». */
export function barra(riassunti, indiceCorrente, { apertura = false } = {}) {
  if (apertura) return [{ etichetta: "Cosa ottieni", stato: "ora" }, ...riassunti.filter(r => r.pagina).map(r => ({ etichetta: r.titolo, stato: "dopo" })), { etichetta: "Fine", stato: "dopo" }];
  const voci = [{ etichetta: "Cosa ottieni", stato: "fatto" }];
  riassunti.forEach((r, i) => {
    if (!r.pagina) return;
    voci.push({ etichetta: r.titolo, stato: i < indiceCorrente ? "fatto" : i === indiceCorrente ? "ora" : "dopo" });
  });
  voci.push({ etichetta: "Fine", stato: indiceCorrente >= riassunti.length ? "ora" : "dopo" });
  return voci;
}

/**
 * Un passo senza pagina si fa avanzare da solo, ma una volta sola: se torna (errore di dnd5e) si mostra.
 * La chiave e' il passo stesso: dopo «Indietro» dnd5e puo' togliere e rimettere passi e le posizioni cambiano.
 */
export const deveSaltare = (r, passo, giaSaltati) => !r.pagina && !giaSaltati.has(passo);
