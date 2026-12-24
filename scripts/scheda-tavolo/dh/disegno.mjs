/**
 * La scheda Daggerheart del portale, giocabile. Il disegno e' `vistaDh` del portale, com'e'; qui, sull'albero gia'
 * disegnato e senza toccare il DOM:
 * - si attaccano i comandi (`data-action` e i suoi dati): li esegue chi ospita la scheda, la finestra di Foundry
 *   (scheda-dh.mjs) o la tab Scheda del telefono (companion-app.mjs), con lo stesso DaggerheartAdapter;
 * - le carte di dominio escono dalle schede (tab) e vanno sotto a tutto, grandi, col loro testo se manca l'illustrazione;
 * - si aggiunge quello che al portale non serve e al tavolo si': danno e cura, armatura, condizioni, riposi.
 */
import { CARTE } from "./carte-id.mjs";
import { vistaDh } from "../portale/schede-dh.mjs";
import { caselle, h, maiusc, trova, tutti } from "../portale/schede-vista.mjs";
import { grassetti } from "../testo.mjs";

const conClasse = c => n => (n.props?.class ?? "").split(" ").includes(c);
const aggiungi = (n, classe) => { n.props.class = `${n.props.class ?? ""} ${classe}`.trim(); };

/** Il file dell'illustrazione, dal nome inglese della carta: come sul portale, piu' il dominio Dread di Hope & Fear. */
export function fileCarta(nome, dominio) {
  const slug = String(nome ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  return slug ? `${dominio === "dread" ? "the_void" : "core"}_domain_card_${slug}.webp` : null;
}

/** Lo stesso file, dalla provenienza della carta (`_stats.compendiumSource`): vale anche coi nomi tradotti. */
export function fileDaOrigine(origine) {
  const id = String(origine ?? "").split(".").pop();
  const nome = Object.hasOwn(CARTE, id) ? CARTE[id] : null;
  return nome ? `${nome}.webp` : null;
}

/**
 * L'armatura come la conta Foundry: `armorScore.max` e' il punteggio (armatura, scudi ed effetti), `value` le caselle gia'
 * segnate. Il lettore del ponte prende `value` per il punteggio, e i massimi dal solo oggetto indossato.
 */
export function conArmatura(scheda, punteggio) {
  if (!scheda.dh || !Number.isFinite(punteggio?.max)) return scheda;
  const { max, value } = punteggio;
  return { ...scheda, dh: { ...scheda.dh, armatura: { punteggio: max, segnati: value ?? 0, max } } };
}

/** Gli id degli oggetti nell'ordine in cui il disegno li mette (stessi filtri di ponte/scheda-daggerheart.mjs). */
export function idsDi(items) {
  const di = f => items.filter(f).map(i => i._id);
  return {
    armi: di(i => i.type === "weapon"),
    inventario: di(i => ["loot", "consumable", "armor"].includes(i.type)),
    capacita: di(i => i.type === "feature"),
    loadout: di(i => i.type === "domainCard" && !i.system?.inVault),
    vault: di(i => i.type === "domainCard" && i.system?.inVault)
  };
}

/**
 * I bottoni di ogni oggetto, dalle righe che l'adattatore prepara per Azioni e Oggetti.
 * @param {{groups:{items:object[]}[]}[]} elenchi
 */
export function comandiDaRighe(elenchi, { dadi = true } = {}) {
  const out = {};
  const righe = elenchi.flatMap(e => e.groups.flatMap(g => g.items)).filter(r => r.id);
  const quante = {};
  const oggetto = r => String(r.id).split(".")[0];
  for (const r of righe) if (r.action) quante[oggetto(r)] = (quante[oggetto(r)] ?? 0) + 1;
  for (const r of righe) {
    const id = oggetto(r);
    const suoi = out[id] ??= [];
    const dati = extra => ({ "data-item-id": r.id, ...Object.fromEntries(Object.entries(extra ?? {}).map(([k, v]) => [`data-${k}`, v])) });
    if (r.damage && dadi) suoi.push({ testo: r.damage.label, primario: true, dati: { "data-action": "rollDamage", "data-message-id": r.damage.messageId } });
    if (r.action && (dadi || r.action !== "useItem")) {
      const nome = quante[id] > 1 && r.name.includes(": ") ? r.name.slice(r.name.indexOf(": ") + 2) : r.actionLabel;
      const usi = r.uses ? `${r.uses.value}/${r.uses.max}` : null;
      suoi.push({ testo: [nome, r.cost, usi].filter(Boolean).join(" · "), primario: !r.damage, dati: { "data-action": r.action, ...dati(r.data) } });
    }
    for (const altro of [r.toggle, ...(r.extra ?? [])].filter(Boolean)) {
      suoi.push({ testo: altro.label, primario: false, dati: { "data-action": altro.action, ...dati(altro.data) } });
    }
  }
  return out;
}

/** Rende toccabile un nodo che nel disegno e' solo da leggere. */
function tocca(n, dati, etichetta) {
  Object.assign(n.props, dati, { role: "button", tabindex: "0" });
  if (etichetta) n.props["aria-label"] = etichetta;
  aggiungi(n, "fs-tocca");
}

/** I bottoni di un oggetto: `{ testo, primario, dati }` → nodi. */
const bottoni = comandi => comandi.map(c => h("button", {
  type: "button", class: `fs-ogg-bottone${c.primario ? " fs-ogg-primario" : ""}`, ...c.dati
}, c.testo));

const bottone = (testo, dati) => h("button", { type: "button", class: "fs-bottone", ...dati }, testo);

function toccaCaselle(fila, chiave, nome) {
  tutti(fila, conClasse("casella")).forEach((c, i) =>
    tocca(c, { "data-action": "counter", "data-key": chiave, "data-box": String(i + 1) }, `${nome} ${i + 1}`));
}

/**
 * @param {object} scheda  la scheda del ponte (schedaDaggerheart)
 * @param {object} o
 * @param {object} o.ids        gli id degli oggetti (idsDi)
 * @param {Function} o.img      percorso di Foundry → URL
 * @param {Function} o.arte     file dell'illustrazione → URL, o null
 * @param {Record<string,string>} o.origini  nome della carta → compendiumSource
 * @param {boolean} o.mio       chi guarda puo' giocare il PG? Se no il disegno resta da leggere
 * @param {boolean} o.dadi      si tira dalla scheda (altrimenti un tratto mostra cosa tirare al tavolo)
 * @param {string} o.fissato    il tratto mostrato, senza dadi
 * @param {{id:string,nome:string}[]} o.esperienze  nell'ordine del disegno
 * @param {Set<string>} o.scelte  esperienze aggiunte al prossimo tiro
 * @param {Record<string,object[]>} o.comandi  id dell'oggetto → i suoi bottoni
 * @param {{id:string,name:string,active:boolean}[]} o.condizioni
 * @param {string[]} o.effetti
 * @param {{testo:string,dati:object,sopra?:boolean}[]} o.azioni  riposi, livello…; con `sopra` va sotto il nome
 * @param {Function} o.t        chiave → testo
 */
export function disegnoDh(scheda, {
  ids = {}, img = p => p || null, arte = () => null, origini = {}, mio = false, dadi = true, fissato = null, esperienze = [],
  scelte = new Set(), comandi = {}, condizioni = [], effetti = [], azioni = [], t = k => k
} = {}) {
  const domini = new Map((scheda.dh?.carte ?? []).map(c => [c.nome, c.dominio]));
  const albero = vistaDh(scheda, { img, artCarta: nome => { const f = fileDaOrigine(origini[nome]) ?? fileCarta(nome, domini.get(nome)); return f && arte(f); } });

  // Ogni riquadro sa di quale oggetto parla: dopo un ridisegno si riapre lo stesso, coi numeri nuovi.
  const lega = (id, sel) => tutti(trova(albero, n => n.props?.["data-sezione"] === id), sel).forEach((n, i) => {
    const oggetto = ids[id]?.[i];
    if (!oggetto) return;
    n.props["data-fs-chiave"] = oggetto;
    const suoi = mio ? comandi[oggetto] ?? [] : [];
    if (n.info && suoi.length) n.info = { ...n.info, dentro: [h("div", { class: "fs-ogg" }, bottoni(suoi))] };
  });
  for (const id of ["armi", "inventario", "capacita"]) lega(id, conClasse("ic"));
  for (const id of ["loadout", "vault"]) lega(id, conClasse("carta"));

  carteSotto(albero, scheda, mio ? comandi : {});
  if (!mio) return albero;

  for (const m of tutti(albero, n => !!n.props?.["data-tratto"])) {
    const key = m.props["data-tratto"];
    tocca(m, dadi ? { "data-action": "roll", "data-kind": "trait", "data-key": key } : { "data-action": "pin", "data-key": key });
    if (!dadi && fissato === key) aggiungi(m, "fs-fissato");
  }
  for (const [risorsa, chiave] of [["pf", "hp"], ["stress", "stress"], ["speranza", "hope"]]) {
    const fila = trova(albero, n => n.props?.["data-risorsa"] === risorsa);
    if (fila) toccaCaselle(fila, chiave, t(`FCP.DH.${{ hp: "HPShort", stress: "Stress", hope: "Hope" }[chiave]}`));
  }
  if (dadi) tutti(albero, conClasse("esperienza")).forEach((n, i) => {
    const e = esperienze[i];
    if (!e) return;
    tocca(n, { "data-action": "roll", "data-kind": "experience", "data-key": e.id, "aria-pressed": String(scelte.has(e.id)) });
    if (scelte.has(e.id)) aggiungi(n, "fs-scelta");
  });

  // Minore, Maggiore, Grave: un tocco segna i PF scritti sotto. L'armatura si segna a parte, o con «Danno o cura».
  tutti(albero, conClasse("soglia")).forEach((n, i) =>
    tocca(n, { "data-action": "counter", "data-key": "hp", "data-delta": String(i + 1) }, `${t("FCP.DH.MarkHP")}: ${i + 1}`));
  armatura(albero, scheda, t);
  dannoECura(albero, scheda, t);
  const vita = trova(albero, conClasse("pg-vita"));
  if (condizioni.length || effetti.length) vita.figli.push(condizioniChiuse(condizioni, effetti, t));
  // La testa resta quella del portale: riposi e livello in fondo alla colonna. Sopra solo «crea il personaggio».
  for (const [dove, sue] of [["testata", azioni.filter(a => a.sopra)], ["pg-vita", azioni.filter(a => !a.sopra)]]) {
    if (sue.length) trova(albero, conClasse(dove)).figli.push(h("div", { class: "fs-azioni" }, sue.map(a => bottone(a.testo, a.dati))));
  }
  return albero;
}

/** Le due sezioni di carte, fuori dalle tab: una colonna sul telefono, colonne uguali sul computer (scheda-tavolo.css). */
function carteSotto(albero, scheda, comandi) {
  const tab = trova(albero, conClasse("tab"));
  const pannello = trova(tab, n => n.props?.["data-pannello"] === "carte");
  if (!pannello) return;
  const primo = tab.figli.indexOf(pannello) === 1;
  tab.figli = tab.figli.filter(n => n !== pannello);
  const barra = trova(tab, conClasse("tab-barra"));
  barra.figli = barra.figli.filter(n => n.props["data-tab"] !== "carte");
  // Un PG senza equipaggiamento: le carte erano la tab aperta, adesso lo e' la prima rimasta.
  if (primo && barra.figli.length) {
    barra.figli[0].props["aria-selected"] = "true";
    delete tab.figli[1].props["data-nascosto"];
  }
  if (!barra.figli.length) trova(albero, conClasse("pg-schede")).figli = [];

  const carte = scheda.dh?.carte ?? [];
  for (const [sezione, sue] of [["loadout", carte.filter(c => !c.nelVault)], ["vault", carte.filter(c => c.nelVault)]]) {
    const mazzo = trova(trova(pannello, n => n.props?.["data-sezione"] === sezione), conClasse("mazzo"));
    if (!mazzo) continue;
    mazzo.figli = mazzo.figli.map((n, i) => {
      const c = sue[i];
      n.figli = n.figli.filter(f => !conClasse("carta-cornice")(f));
      if (!n.figli.some(f => f.tag === "img")) aggiungi(n, "carta--testo");
      n.figli.push(h("span", { class: "carta-testo" }, h("b", {}, c.nome),
        h("small", {}, [maiusc(c.dominio), c.livello != null ? `livello ${c.livello}` : null, c.richiamo != null ? `richiamo ${c.richiamo}` : null].filter(Boolean).join(" · ")),
        String(c.testo ?? "").split("\n").filter(Boolean).map(r => h("p", {}, ...grassetti(r)))));
      const suoi = comandi[n.props["data-fs-chiave"]] ?? [];
      return h("div", { class: "carta-posto" }, n, suoi.length ? h("div", { class: "carta-comandi" }, bottoni(suoi)) : null);
    });
  }
  const colonne = Math.min(5, Math.max(3, carte.filter(c => !c.nelVault).length));
  albero.figli.push(h("div", { class: "pg-carte", style: `--colonne:${colonne}` }, pannello.figli));
}

/** Le caselle dell'armatura fra le Risorse, da segnare come le altre: sul portale lo scudo dice solo il conto. */
function armatura(albero, scheda, t) {
  const a = scheda.dh?.armatura;
  const risorse = trova(albero, n => n.props?.["data-sezione"] === "risorse");
  if (!risorse || !(a?.max > 0)) return;
  const nome = t("FCP.DH.ArmorLabel");
  const fila = caselle("armatura", { valore: a.segnati, max: a.max }, { titolo: nome });
  toccaCaselle(fila, "armor", nome);
  risorse.figli.push(fila);
}

/** Condizioni ed effetti: chiusi, col nome di quelli attivi nel titolo. Resta aperto se lo si apre (cornice.mjs). */
function condizioniChiuse(condizioni, effetti, t) {
  const attive = [...condizioni.filter(c => c.active).map(c => c.name), ...effetti];
  return h("details", { class: "sez sez--condizioni", "data-fs-piega": "condizioni" },
    h("summary", { class: "sez-titolo" }, h("span", {}, t("FCP.Conditions")),
      attive.length ? h("span", { class: "fs-attive" }, attive.join(" · ")) : null),
    condizioni.length ? h("div", { class: "fs-chips" }, condizioni.map(c => h("button", {
      type: "button", class: "fs-chip", "data-action": "toggleStatus", "data-status-id": c.id, "aria-pressed": String(!!c.active)
    }, c.name))) : null,
    effetti.map(e => h("p", { class: "fs-effetto" }, e)));
}

/** «Danno o cura», accanto al titolo delle soglie: il numero passa da soglie e armatura come dalla chat. */
function dannoECura(albero, scheda, t) {
  const titolo = trova(trova(albero, n => n.props?.["data-sezione"] === "soglie"), conClasse("sez-titolo"));
  if (!titolo) return;
  const { valore, max } = scheda.dh?.pf ?? {};
  const b = bottone(t("FCP.DH.DamageOrHeal"), { "data-fs-chiave": "pf" });
  b.info = {
    titolo: t("FCP.DH.DamageOrHeal"),
    sotto: `${t("FCP.DH.HPMarked")}: ${valore ?? 0}/${max ?? 0}`,
    dentro: [
      h("p", { class: "fs-pf-aiuto" }, t("FCP.DH.DamageHint")),
      h("input", { type: "text", inputmode: "numeric", class: "fs-pf-casella", name: "hpAmount", placeholder: "0", autocomplete: "off", "aria-label": t("FCP.PF.Quanti") }),
      h("div", { class: "fs-pf-fila" },
        h("button", { type: "button", class: "fs-pf-bottone fs-pf-ferita", "data-action": "hpApply", "data-sign": "-1" }, t("FCP.PF.Ferita")),
        h("button", { type: "button", class: "fs-pf-bottone fs-pf-cura", "data-action": "hpApply", "data-sign": "1" }, t("FCP.PF.Cura")))
    ]
  };
  aggiungi(titolo, "fs-con-bottone");
  titolo.figli.push(b);
}
