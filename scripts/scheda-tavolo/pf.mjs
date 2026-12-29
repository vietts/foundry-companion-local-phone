/**
 * Ferite e cure dalla Scheda del tavolo: un clic sul cuore dei PF apre il pannello laterale con la casella (la cosa
 * che si usa di piu'), «Ferita» e «Cura», −1 / +1 diretti e i PF temporanei.
 * Stessa logica del companion sul telefono: actor.applyDamage di dnd5e (i temporanei si consumano per primi,
 * niente sotto zero ne' sopra il massimo). Le funzioni pure in testa si provano con node.
 */

/** Il numero scritto nella casella: intero positivo, massimo 999; qualsiasi altra cosa vale 0. */
export function numeroDaCasella(testo) {
  const n = Math.trunc(Math.abs(Number(String(testo ?? "").trim())));
  return Number.isFinite(n) ? Math.min(n, 999) : 0;
}

/** PF temporanei in dnd5e: non si sommano, resta il piu' alto. */
export const tempNuovi = (attuali, dati) => Math.max(Number(attuali) || 0, dati);

/** I PF in grande e i temporanei (null se non ce ne sono). */
export const righePf = hp => ({ grande: `${hp.value ?? 0} / ${hp.max ?? 0}`, temp: hp.temp > 0 ? hp.temp : null });

/** PF temporanei scritti nella casella della scheda: vuoto = 0; null se non e' un numero da 0 a 999. */
export function tempScritti(testo) {
  const s = String(testo ?? "").trim();
  return /^\d{0,3}$/.test(s) ? Number(s) : null;
}

/** La casella dei PF temporanei sotto il cuore (fuori dal cuore, che al clic apre il pannello). */
export function casellaTemp(cuore, valore, etichetta) {
  const doc = cuore.ownerDocument;
  const colonna = doc.createElement("div");
  colonna.className = "fs-pf-col";
  const riga = doc.createElement("label");
  riga.className = "fs-temp";
  const input = doc.createElement("input");
  input.type = "text";
  input.inputMode = "numeric";
  input.className = "fs-temp-casella";
  input.name = "fs-pf-temp";
  input.autocomplete = "off";
  input.value = String(Number(valore) || 0);
  input.setAttribute("aria-label", etichetta);
  const nome = doc.createElement("span");
  nome.textContent = etichetta;
  riga.append(nome, input);
  cuore.replaceWith(colonna);
  colonna.append(cuore, riga);
}

/** Scrive il valore esatto (a differenza di «Dai come temporanei», qui si puo' anche abbassare o azzerare). */
export async function salvaTemp(actor, casella) {
  if (!actor?.isOwner) return;
  const nuovo = tempScritti(casella.value);
  if (nuovo === null) {
    casella.value = String(Number(actor.system.attributes.hp.temp) || 0);
    return;
  }
  await actor.update({ "system.attributes.hp.temp": nuovo });
}

/* ---------------- pannello (Foundry) ---------------- */

const t = k => game.i18n.localize(k);

/** Il contenuto del pannello dei PF. I bottoni hanno data-fs-pf, gestiti da applicaPf. */
export function pannelloPf(doc, actor) {
  const el = (tag, attr = {}, ...figli) => {
    const e = doc.createElement(tag);
    for (const [k, v] of Object.entries(attr)) e.setAttribute(k, v);
    e.append(...figli.filter(f => f != null));
    return e;
  };
  const { grande, temp } = righePf(actor.system.attributes.hp);
  const bottone = (azione, testo, classe = "") => el("button", { type: "button", class: `fs-pf-bottone ${classe}`.trim(), "data-fs-pf": azione }, testo);
  const casella = el("input", { type: "text", inputmode: "numeric", class: "fs-pf-casella", name: "fs-pf-quanti", placeholder: "0", "aria-label": t("FCP.PF.Quanti"), autocomplete: "off" });
  return el("div", { class: "info-corpo fs-pf" },
    el("button", { type: "button", class: "info-chiudi", "aria-label": "Chiudi" }, "×"),
    el("h3", { class: "info-titolo" }, t("FCP.PF.Titolo")),
    el("p", { class: "fs-pf-ora" }, el("b", {}, grande), temp ? el("span", {}, game.i18n.format("FCP.PF.ConTemp", { n: temp })) : null),
    el("p", { class: "fs-pf-aiuto" }, t("FCP.PF.Aiuto")),
    casella,
    el("div", { class: "fs-pf-fila" }, bottone("ferita", t("FCP.PF.Ferita"), "fs-pf-ferita"), bottone("cura", t("FCP.PF.Cura"), "fs-pf-cura")),
    el("div", { class: "fs-pf-fila fs-pf-piccoli" },
      bottone("meno", "−1"), bottone("piu", "+1"),
      bottone("temp", t("FCP.PF.DaiTemp"), "fs-pf-temp")));
}

/** Un'azione alla volta: un doppio clic su «Ferita» non toglie i PF due volte. */
let coda = Promise.resolve();
let occupato = false;

/**
 * Applica il bottone premuto. Ritorna true se ha cambiato qualcosa (la casella allora si svuota).
 * `casella` e' una funzione che la trova: dopo la ferita la scheda si ridisegna e la casella e' un'altra.
 */
export async function applicaPf(actor, azione, casella) {
  if (occupato || !actor?.isOwner) return false;
  const quanti = numeroDaCasella(casella()?.value);
  const lavoro = {
    ferita: () => quanti && actor.applyDamage(quanti),
    cura: () => quanti && actor.applyDamage(-quanti),
    meno: () => actor.applyDamage(1),
    piu: () => actor.applyDamage(-1),
    temp: () => {
      if (!quanti) return false;
      const attuali = Number(actor.system.attributes.hp.temp) || 0;
      // Non si sommano: se ne ha gia' di piu' (o uguali) non cambia niente, e lo si dice.
      if (tempNuovi(attuali, quanti) === attuali) {
        ui.notifications.info(game.i18n.format("FCP.PF.TempGiaPiu", { n: attuali }));
        return true;
      }
      return actor.update({ "system.attributes.hp.temp": quanti });
    }
  }[azione];
  if (!lavoro) return false;
  occupato = true;
  try {
    coda = coda.then(lavoro, lavoro);
    const fatto = await coda;
    const ora = casella();
    if (fatto && ora && ["ferita", "cura", "temp"].includes(azione)) ora.value = "";
    return !!fatto;
  } catch (err) {
    console.error("foundry-companion-local-phone | PF dalla scheda", err);
    ui.notifications.error(err.message);
    return false;
  } finally {
    occupato = false;
  }
}
