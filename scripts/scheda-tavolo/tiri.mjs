/**
 * Giocare dalla Scheda del tavolo: tiri al clic (prova di caratteristica, tiro salvezza, abilità, iniziativa) e il
 * bottone «Lancia» / «Attacca» / «Usa» nel riquadro di un incantesimo, di un'arma, di una capacità o di un oggetto.
 *
 * Tutta la meccanica e' di dnd5e, con le stesse chiamate della sua scheda: l'evento del clic passa a dnd5e, quindi
 * valgono i suoi tasti (Maiusc = tiro normale senza finestra, Alt = vantaggio, Ctrl = svantaggio) e, per gli
 * incantesimi, la sua finestra (livello dello slot, area da piazzare, consumi). I bersagli sono quelli scelti sulla
 * mappa (T sul token): li legge dnd5e quando tira per colpire. Le funzioni pure in testa si provano con node.
 */

/** Le caratteristiche come le scrive il disegno del portale (data-car). */
const CARATTERISTICHE = new Set(["str", "dex", "con", "int", "wis", "cha"]);

/**
 * Il tiro scritto in data-fs-tiro («ability:str», «save:dex», «skill:ath», «initiative»), o null.
 * @returns {{tipo:"ability"|"save"|"skill"|"initiative", chiave:string|null}|null}
 */
export function leggiTiro(testo) {
  const [tipo, chiave = null] = String(testo ?? "").split(":");
  if (tipo === "initiative") return { tipo, chiave: null };
  if ((tipo === "ability" || tipo === "save") && CARATTERISTICHE.has(chiave)) return { tipo, chiave };
  if (tipo === "skill" && /^[a-z]{3}$/.test(chiave ?? "")) return { tipo, chiave };
  return null;
}

/**
 * Il verbo del bottone per un oggetto, o null se non ha niente da usare.
 * @param {{tipo:string, attivita:number}} o  tipo dell'oggetto dnd5e e numero delle sue attività
 * @returns {"lancia"|"attacca"|"usa"|null}
 */
export function usoDi({ tipo, attivita }) {
  if (!(attivita > 0)) return null;
  if (tipo === "spell") return "lancia";
  if (tipo === "weapon") return "attacca";
  return "usa";
}

/** Fa il tiro con le chiamate della scheda di dnd5e. */
export function tira(actor, { tipo, chiave }, event) {
  switch (tipo) {
    case "ability": return actor.rollAbilityCheck({ ability: chiave, event });
    case "save": return actor.rollSavingThrow({ ability: chiave, event });
    case "skill": return actor.rollSkill({ skill: chiave, event });
    case "initiative": return actor.rollInitiativeDialog({ event });
  }
  return null;
}

/**
 * Segna sul disegno gli elementi che tirano: medaglioni (prova e, nel piccolo tondo, tiro salvezza), le righe delle
 * abilità e il riquadro dell'iniziativa. `abilita` e' l'elenco del ponte (stesso ordine delle righe disegnate).
 */
export function segnaTiri(radice, { abilita = [], nomeCar = id => id, testi }) {
  const segna = (el, tiro, etichetta) => {
    el.dataset.fsTiro = tiro;
    el.classList.add("fs-tiro");
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");
    el.setAttribute("aria-label", etichetta);
    el.setAttribute("title", etichetta);
  };
  for (const m of radice.querySelectorAll(".medaglione--car[data-car]")) {
    const id = m.dataset.car;
    if (!CARATTERISTICHE.has(id)) continue;
    segna(m, `ability:${id}`, testi.prova(nomeCar(id)));
    const ts = m.querySelector(".medaglione-ts");
    if (ts) segna(ts, `save:${id}`, testi.salvezza(nomeCar(id)));
  }
  radice.querySelectorAll(".sez--abilita .abilita-voce").forEach((li, i) => {
    const a = abilita[i];
    if (a?.id && li.querySelector(".abilita-nome")?.textContent === a.nome) segna(li, `skill:${a.id}`, testi.abilita(a.nome));
  });
  const iniziativa = radice.querySelector(".pg-vita .dati .dato");
  if (iniziativa) segna(iniziativa, "initiative", testi.iniziativa);
}

/** Le voci di testo nella lingua di Foundry. */
export function testiTiri() {
  const f = (k, d) => game.i18n.format(k, d);
  return {
    prova: nome => f("FCP.Tiro.Prova", { nome }),
    salvezza: nome => f("FCP.Tiro.Salvezza", { nome }),
    abilita: nome => f("FCP.Tiro.Abilita", { nome }),
    iniziativa: game.i18n.localize("FCP.Tiro.Iniziativa"),
    lancia: game.i18n.localize("FCP.Tiro.Lancia"),
    attacca: game.i18n.localize("FCP.Tiro.Attacca"),
    usa: game.i18n.localize("FCP.Tiro.Usa")
  };
}
