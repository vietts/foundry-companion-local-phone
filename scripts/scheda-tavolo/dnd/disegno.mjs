/**
 * La scheda D&D 5e del portale, giocabile dal telefono. Il disegno e' `vistaDnd` del portale, com'e'; qui, sull'albero
 * gia' disegnato e senza toccare il DOM:
 * - si attaccano i comandi (`data-action` e i suoi dati): li esegue la tab Scheda del companion, col Dnd5eAdapter
 *   (le stesse chiamate a dnd5e delle tab Azioni e Oggetti);
 * - si aggiunge quello che al portale non serve e al tavolo si': danno e cura, tiri contro la morte, dadi vita,
 *   concentrazione, condizioni, riposi e livello.
 * Sul computer la Scheda del tavolo D&D resta quella di scheda.mjs, che parla a dnd5e per conto suo.
 */
import { vistaDnd } from "../portale/schede-dnd.mjs";
import { vistaDndTavolo } from "../portale/schede-dnd-tavolo.mjs";
import { caselle, h, sezione, testoDi, trova, tutti } from "../portale/schede-vista.mjs";
import { abbinaOggetti } from "../equip.mjs";
import { CLASSI_PREPARATO, testoPotere } from "../poteri.mjs";
import { percorsoUso } from "../regole.mjs";
import { aggiungi, bottone, bottoni, conClasse, condizioniChiuse, pfDentro, tocca, toccaCaselle } from "../gioco.mjs";

const sez = (albero, id) => trova(albero, n => n.props?.["data-sezione"] === id);

/**
 * I bottoni di ogni oggetto, dalle righe che l'adattatore prepara per Azioni e Oggetti. Una riga per attivita'
 * (id «oggetto.attivita'») diventa un bottone col nome dell'attivita'; la stessa riga in due gruppi (un incantesimo
 * di reazione) conta una volta. Senza dadi restano solo i comandi che non tirano (equipaggia).
 */
export function comandiDnd(elenchi, { dadi = true } = {}) {
  const out = {};
  const visti = new Set();
  for (const r of elenchi.flatMap(e => e.groups.flatMap(g => g.items ?? [])).filter(r => r.id)) {
    const id = String(r.id).split(".")[0];
    const suoi = out[id] ??= [];
    const dati = extra => ({ "data-item-id": r.id, ...Object.fromEntries(Object.entries(extra ?? {}).map(([k, v]) => [`data-${k}`, v])) });
    const metti = (chiave, comando) => { if (!visti.has(chiave)) { visti.add(chiave); suoi.push(comando); } };
    if (r.action && dadi) {
      // Piu' attivita': ognuna col suo nome, e gli usi (dell'oggetto) si leggono una volta sola, nel riquadro.
      const nome = r.action === "useActivity" ? r.name : r.actionLabel;
      const usi = r.uses && r.action !== "useActivity" ? `${r.uses.value}/${r.uses.max}` : null;
      metti(`${r.action}:${r.id}`, { testo: [nome, r.badge?.text, usi].filter(Boolean).join(" · "), primario: true, dati: { "data-action": r.action, ...dati(r.data) } });
    }
    for (const altro of [r.toggle, ...(r.extra ?? [])].filter(Boolean)) {
      metti(`${altro.action}:${r.id}`, { testo: altro.label, primario: false, dati: { "data-action": altro.action, ...dati(altro.data) } });
    }
  }
  return out;
}

/**
 * @param {object} scheda  la scheda del ponte (schedaDnd)
 * @param {object} o
 * @param {Function} o.img       percorso di Foundry → URL
 * @param {boolean} o.mio        chi guarda puo' giocare il PG? Se no il disegno resta da leggere
 * @param {boolean} o.dadi       si tira dalla scheda (altrimenti un tocco mostra cosa tirare al tavolo)
 * @param {string} o.fissato     la voce mostrata, senza dadi («ability:str», «save:dex», «skill:ath», «init»)
 * @param {Record<string,{id:string,name:string}[]>} o.oggetti  armi, inventario, incantesimi, capacita: gli oggetti
 *   dell'attore fra cui cercare, per nome, quello di ogni icona
 * @param {Record<string,object[]>} o.comandi  id dell'oggetto → i suoi bottoni
 * @param {{id:string,name:string,active:boolean}[]} o.condizioni
 * @param {string[]} o.effetti
 * @param {{testo:string,dati:object,dove?:string}[]} o.azioni  riposi, livello; con `dove: "incantesimi"` accanto a CD e attacco
 * @param {{successi:number,fallimenti:number}|null} o.morte  a 0 PF: i tiri contro la morte
 * @param {{valore:number,max:number,dadi:string}|null} o.dadiVita
 * @param {Record<string,{dado:string|null,poteri:object[]}>} o.riserve  id della capacita' → dado della riserva e poteri (poteri.mjs)
 * @param {string|null} o.concentrazione  su cosa si e' concentrati
 * @param {Function} o.nomeCar   «str» → «Forza»
 * @param {Function} o.t         chiave → testo; con un secondo argomento, i dati da metterci
 */
export function disegnoDnd(scheda, {
  img = p => p || null, mio = false, dadi = true, fissato = null, oggetti = {}, comandi = {}, condizioni = [], effetti = [],
  azioni = [], morte = null, dadiVita = null, concentrazione = null, riserve = {}, nomeCar = id => id, t = k => k
} = {}) {
  const albero = vistaDnd(scheda, { img });
  const d = scheda.dnd ?? {};

  // Ogni riquadro sa di quale oggetto parla: dopo un ridisegno si riapre lo stesso, coi numeri nuovi.
  for (const id of ["armi", "inventario", "incantesimi", "capacita"]) {
    const icone = tutti(sez(albero, id), conClasse("ic"));
    const ids = abbinaOggetti(icone.map(n => n.props["aria-label"]), oggetti[id] ?? []);
    icone.forEach((n, i) => {
      if (!ids[i]) return;
      n.props["data-fs-chiave"] = ids[i];
      const prep = oggetti[id].find(x => x.id === ids[i])?.prep;
      if (prep) aggiungi(n, CLASSI_PREPARATO[prep]);
      const suoi = mio ? comandi[ids[i]] ?? [] : [];
      if (n.info && suoi.length) n.info = { ...n.info, dentro: [h("div", { class: "fs-ogg" }, bottoni(suoi))] };
    });
  }
  if (!mio) return albero;

  // Un tocco tira; senza dadi mostra in alto cosa tirare al tavolo.
  const tira = (n, kind, key, pin, etichetta) => {
    tocca(n, dadi ? { "data-action": "roll", "data-kind": kind, ...(key ? { "data-key": key } : {}) } : { "data-action": "pin", "data-key": pin }, etichetta);
    if (!dadi && fissato === pin) aggiungi(n, "fs-fissato");
  };
  for (const m of tutti(albero, n => !!n.props?.["data-car"])) {
    const id = m.props["data-car"];
    tira(m, "ability", id, `ability:${id}`, t("FCP.Tiro.Prova", { nome: nomeCar(id) }));
    const ts = trova(m, conClasse("medaglione-ts"));
    if (ts) tira(ts, "save", id, `save:${id}`, t("FCP.Tiro.Salvezza", { nome: nomeCar(id) }));
  }
  tutti(sez(albero, "abilita"), conClasse("abilita-voce")).forEach((n, i) => {
    const a = d.abilita?.[i];
    if (a?.id) tira(n, "skill", a.id, `skill:${a.id}`, t("FCP.Tiro.Abilita", { nome: a.nome }));
  });
  const dato = tutti(trova(albero, conClasse("dati")), conClasse("dato"));
  if (dato[0]) tira(dato[0], "initiative", null, "init", t("FCP.Tiro.Iniziativa"));

  // Gli slot: piena = ancora da spendere, come sulla scheda di dnd5e.
  for (const fila of tutti(albero, n => /^slot-(pact|\d)$/.test(n.props?.["data-risorsa"] ?? ""))) {
    const quale = fila.props["data-risorsa"].slice(5);
    toccaCaselle(fila, `slot:${quale === "pact" ? "pact" : `spell${quale}`}`, t("FCP.D5.Slot"));
  }

  const cuore = trova(albero, conClasse("stemma--cuore"));
  if (cuore) {
    const pf = d.pf ?? {};
    tocca(cuore, { "data-fs-chiave": "pf" }, t("FCP.PF.Titolo"));
    cuore.info = {
      titolo: t("FCP.PF.Titolo"),
      sotto: [`${pf.valore ?? 0} / ${pf.max ?? 0}`, pf.temp ? t("FCP.PF.ConTemp", { n: pf.temp }) : null].filter(Boolean).join(" · "),
      dentro: pfDentro(t, t("FCP.PF.Aiuto"), { temporanei: true })
    };
  }

  // Ispirazione eroica e cariche: le stesse del computer, prese dal suo disegno.
  const tavolo = vistaDndTavolo(scheda, { img });
  const ispirazione = trova(tavolo, conClasse("ispirazione"));
  if (ispirazione) {
    toccaCaselle(ispirazione, "ispirazione", testoDi(trova(ispirazione, conClasse("fila-nome"))));
    trova(albero, conClasse("pg-cuore")).figli.splice(1, 0, ispirazione);
  }
  const vita = trova(albero, conClasse("pg-vita"));
  const cariche = sez(tavolo, "cariche");
  if (cariche) {
    vita.figli.splice(1, 0, cariche);
    // il contenuto di una sezione e' annidato: si lavora sulla lista piatta
    cariche.figli = cariche.figli.flat(Infinity).flatMap(riga => {
      if (!conClasse("carica")(riga)) return [riga];
      const fila = trova(riga, n => /^uso-/.test(n.props?.["data-risorsa"] ?? ""));
      const nome = testoDi(trova(riga, conClasse("carica-nome")));
      if (fila) toccaCaselle(fila, fila.props["data-risorsa"], nome);
      const id = percorsoUso(fila?.props["data-risorsa"])?.id ?? (oggetti.capacita ?? []).find(x => x.name === nome)?.id;
      const { dado, poteri = [] } = riserve[id] ?? {};
      const sotto = trova(riga, n => n.tag === "small");
      if (dado && sotto) sotto.figli = [[dado, testoDi(sotto)].filter(Boolean).join(" · ")];
      if (!poteri.length) return [riga];
      return [riga, h("div", { class: "fs-poteri" }, poteri.map(p => {
        const nota = [p.tempo, p.usi].filter(Boolean).join(" · ");
        // senza dadi (si tira al tavolo) il bottone apre il testo del potere
        const testo = [p.quando, testoPotere(p.nome, scheda.capacita?.find(c => c.nome === nome)?.testo)].filter(Boolean).join("\n\n");
        const comando = dadi ? { "data-action": "useActivity", "data-item-id": `${id}.${p.id}`, "data-activity": p.id }
          : { "data-fs-chiave": `${id}.${p.id}`, info: { titolo: p.nome, sotto: [nome, nota].filter(Boolean).join(" · "), righe: [], testo } };
        return h("button", { type: "button", class: "fs-potere", ...comando },
          p.nome, nota ? h("small", {}, nota) : null);
      }))];
    });
  }

  const cima = [];
  if (morte) {
    const fila = (chiave, nome, quanti) => {
      const f = caselle(`morte-${chiave}`, { valore: quanti, max: 3 }, { titolo: nome });
      toccaCaselle(f, `death.${chiave}`, nome);
      return f;
    };
    cima.push(sezione("morte", t("FCP.D5.Down"),
      h("p", { class: "fs-nota" }, t("FCP.D5.DeathHint")),
      fila("success", t("FCP.D5.Successes"), morte.successi), fila("failure", t("FCP.D5.Failures"), morte.fallimenti),
      dadi ? h("div", { class: "fs-azioni" }, bottone(t("FCP.D5.DeathSave"), { "data-action": "roll", "data-kind": "deathSave" })) : null));
  }
  if (concentrazione) {
    cima.push(sezione("concentrazione", t("FCP.D5.Concentration"),
      h("p", { class: "fs-concentrato" }, concentrazione),
      h("div", { class: "fs-azioni" },
        dadi ? bottone(t("FCP.D5.ConcSaveLong"), { "data-action": "roll", "data-kind": "concentration" }) : null,
        bottone(t("FCP.D5.EndConc"), { "data-action": "endConcentration" }))));
  }
  vita.figli.unshift(...cima);

  // I dadi vita: il riquadro si apre con le caselle da segnare e il tiro.
  if (dadiVita?.max && dato[3]) {
    const fila = caselle("dadi-vita", { valore: dadiVita.valore, max: dadiVita.max });
    toccaCaselle(fila, "hd", t("FCP.D5.HitDice"));
    tocca(dato[3], { "data-fs-chiave": "dadi-vita" }, t("FCP.D5.HitDice"));
    dato[3].info = {
      titolo: t("FCP.D5.HitDice"),
      sotto: [`${dadiVita.valore} / ${dadiVita.max}`, dadiVita.dadi].filter(Boolean).join(" · "),
      dentro: [fila, dadi && dadiVita.valore > 0 ? h("div", { class: "fs-ogg" },
        bottoni([{ testo: t("FCP.D5.RollHitDie"), primario: true, dati: { "data-action": "roll", "data-kind": "hitDie" } }])) : null].filter(Boolean)
    };
  }

  if (condizioni.length || effetti.length) vita.figli.push(condizioniChiuse(condizioni, effetti, t));
  const inTesta = trova(sez(albero, "incantesimi"), conClasse("inc-testa"));
  const sotto = azioni.filter(a => a.dove !== "incantesimi" || !inTesta);
  if (inTesta) inTesta.figli.push(...azioni.filter(a => a.dove === "incantesimi").map(a => bottone(a.testo, a.dati)));
  if (sotto.length) vita.figli.push(h("div", { class: "fs-azioni" }, sotto.map(a => bottone(a.testo, a.dati))));
  return albero;
}
