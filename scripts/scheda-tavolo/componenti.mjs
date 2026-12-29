/**
 * Gli oggetti che un incantesimo richiede: i componenti materiali con un prezzo, o che si consumano. Gli altri li copre
 * il focus (o la borsa dei componenti) e non si mostrano. La scheda e' quella del portale (copiata): qui si aggiunge
 * sull'albero gia' disegnato, computer e telefono.
 */
import { h, trova, tutti } from "./portale/schede-vista.mjs";
import { abbinaOggetti } from "./equip.mjs";

const elenco = v => Array.from(v?.values?.() ?? v ?? []);

/** Il prezzo scritto nel testo del componente («100 mo», «1.000 gp»): nei contenuti tradotti `cost` e' spesso 0. */
function prezzoNelTesto(testo) {
  const m = /(\d{1,3}(?:[.,]\d{3})+|\d+)\s*\+?\s*(?:mo|gp)\b/i.exec(testo);
  return m ? Number(m[1].replace(/[.,]/g, "")) : 0;
}

/** Dagli oggetti dell'attore: un requisito per ogni incantesimo che ne ha uno. */
export function requisitiDi(items) {
  const tutte = elenco(items);
  return tutte.filter(i => i.type === "spell").flatMap(sp => {
    const m = sp.system.materials ?? {};
    const testo = String(m.value ?? "").trim();
    const dichiarato = Number(m.cost) || 0;
    const costo = dichiarato || prezzoNelTesto(testo);
    if (!(costo > 0 || m.consumed) || (sp.system.properties && !sp.system.properties.has("material"))) return [];
    // nello zaino: si sa solo quando un'attivita' dell'incantesimo e' collegata all'oggetto da consumare
    const id = elenco(sp.system.activities).flatMap(a => a.consumption?.targets ?? []).find(c => c.type === "material")?.target;
    const oggetto = id ? tutte.find(i => i.id === id) : null;
    return [{
      id: sp.id, name: sp.name, testo, costo, daTesto: !dichiarato && costo > 0, consumato: !!m.consumed,
      nelloZaino: oggetto ? Number(oggetto.system.quantity ?? 0) : null
    }];
  });
}

/** Aggiunge a ogni incantesimo disegnato la sua riga «serve…» e le voci del riquadro. */
export function segnaRequisiti(albero, requisiti, t) {
  const sezione = trova(albero, n => n.props?.["data-sezione"] === "incantesimi");
  if (!sezione || !requisiti.length) return albero;
  const icone = tutti(sezione, n => /(^| )(ic|riga--inc)( |$)/.test(n.props?.class ?? "") && !!n.props["aria-label"]);
  for (const n of icone) {
    const [id] = abbinaOggetti([n.props["aria-label"]], requisiti);
    const r = requisiti.find(x => x.id === id);
    if (!r) continue;
    const prezzo = r.costo && !r.daTesto ? t("FCP.D5.ReqCost", { n: r.costo }) : null;
    if (n.info) n.info = { ...n.info, righe: [...n.info.righe,
      [t("FCP.D5.ReqNeeds"), [r.testo, prezzo && !r.testo.includes(String(r.costo)) ? `(${prezzo})` : null].filter(Boolean).join(" ") || prezzo || "—"],
      ...(r.consumato ? [[t("FCP.D5.ReqConsumedLabel"), t("FCP.D5.ReqConsumed")]] : []),
      ...(r.nelloZaino !== null ? [[t("FCP.D5.ReqOwned"), `×${r.nelloZaino}`]] : [])] };
    const testo = trova(n, x => x.props?.class === "riga-testo");
    testo?.figli.push(h("span", { class: "riga-dettagli riga-requisito" },
      [`${t("FCP.D5.ReqNeeds")}: ${r.testo || prezzo}`, r.testo && prezzo && !r.testo.includes(String(r.costo)) ? prezzo : null,
        r.consumato ? t("FCP.D5.ReqConsumedShort") : null, r.nelloZaino !== null ? `×${r.nelloZaino}` : null].filter(Boolean).join(" · ")));
  }
  return albero;
}
