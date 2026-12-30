/**
 * La «scheda del tavolo» per i PG dnd5e: la stessa scheda della pagina Schede del portale, dentro una finestra di
 * Foundry. I dati li costruisce il codice del modulo ponte (ponte/), il disegno e' quello del portale (portale/):
 * entrambi copiati con tools/sincronizza-scheda.mjs. Si sceglie attore per attore (ingranaggio → Scheda), non e'
 * mai la predefinita.
 *
 * Per chi possiede il PG: caselle degli slot, PF, equipaggiamento, riposi, level up e i tiri (tiri.mjs): prove,
 * tiri salvezza, abilita', iniziativa e «Lancia» / «Attacca» / «Usa» nel riquadro di incantesimi, armi e capacita';
 * oggetti trascinati sulla scheda con le regole di dnd5e (trascina.mjs).
 *
 * Trappole (vedi la ricerca dell'11/12/2026):
 * - il nome della classe e' parte dell'id salvato in flags.core.sheetClass: non rinominarla;
 * - tag "div", non "form": niente invio del modulo, e Foundry non disattiva i bottoni a chi non e' proprietario;
 * - ogni modifica all'attore (anche da un altro client) ridisegna: scroll e scheda (tab) aperta si tengono a mano;
 * - il CSS si carica dal JS, fuori dai livelli di Foundry come Carolingian UI, e nel documento della finestra.
 */
import { MODULE_ID } from "../constants.mjs";
import { vistaDi } from "./ponte/vista.mjs";
import { lettore } from "./ponte/comune.mjs";
import { schedaDnd } from "./ponte/scheda-dnd5e.mjs";
import { vistaDndTavolo } from "./portale/schede-dnd-tavolo.mjs";
import { h } from "./portale/schede-vista.mjs";
import { requisitiDi, segnaRequisiti } from "./componenti.mjs";
import { casellaDenaro, salvaDenaro } from "./denaro.mjs";
import { dadiAccesi, daSpendere, usaZitto } from "./dal-vivo.mjs";
import { AZIONI_ELIMINA, applicaElimina, azioniElimina } from "./elimina.mjs";
import { apriInfo, chiudiInfo, infoDi, monta, rifaiConservando } from "./monta.mjs";
import { applicaPf, casellaTemp, pannelloPf, salvaTemp } from "./pf.mjs";
import { abbinaOggetti, applicaAzione, azioniOggetto, contoSintonia, statoOggetto, suBottone, testiFoundry } from "./equip.mjs";

/** Gli oggetti che il ponte mette nell'inventario (le armi stanno a parte): stessi tipi di ponte/scheda-dnd5e.mjs. */
const TIPI_INVENTARIO = new Set(["equipment", "loot", "consumable", "tool", "container", "backpack"]);
/** Chi ha i bottoni Equipaggia / Sintonizza: armi e inventario, non incantesimi ne' capacita'. */
const TIPI_EQUIP = new Set(["weapon", ...TIPI_INVENTARIO]);
import { apriDopoRiposo, ispirazioneDopoRiposo, percorsoSlot, percorsoUso, preparaDopoRiposo, prossimoValoreSlot } from "./regole.mjs";
import { classesToLevel, levelUpClass } from "../app/level-up.mjs";
import { isCaster, openSpellStep } from "../app/spell-step.mjs";
import { CLASSI_PREPARATO, dadoRiserva, ordinaElenco, ordinaIncantesimi, poteriDi, segnaFurtivo, statoPreparato } from "./poteri.mjs";
import { assicuraStile, installaTemaWizard, sfondoUrl, usaSchedaTavolo } from "./tema.mjs";
import { leggiTiro, segnaTiri, testiTiri, tira, usoDi } from "./tiri.mjs";
import { evidenziaRilascio, protoDnd5e, tipiRifiutati } from "./trascina.mjs";


/** Un'immagine di Foundry: i percorsi relativi del mondo passano dal prefisso di Foundry. */
const immagine = p => (!p ? null : /^(https?:|data:|blob:|\/)/.test(p) ? p : foundry.utils.getRoute(p));

/** Il CSS della scheda nel documento `doc` (una volta sola; anche nelle finestre staccate). */

export class SchedaTavoloDnd extends foundry.applications.sheets.ActorSheetV2 {
  static DEFAULT_OPTIONS = {
    tag: "div",
    classes: ["fs-scheda"],
    position: { width: 1180, height: 880 },
    window: { resizable: true }
  };

  #cornice = null;
  #radice = null;
  #pannello = null;
  /** La scheda (tab) aperta quando la finestra e' stretta: resta aperta dopo un ridisegno. */
  #tab = null;
  /** I dati del ponte dell'ultimo disegno (servono gli id delle abilita', che il disegno non porta). */
  #scheda = null;

  /* ---------------- Trascinare oggetti sulla scheda (trascina.mjs) ---------------- */

  /** Letti dalle funzioni di rilascio di dnd5e, che girano con questa scheda come `this`. */
  static get unsupportedItemTypes() { return tipiRifiutati(); }
  get inventorySource() { return this.actor; }

  /**
   * Un oggetto lasciato sulla scheda: come nella scheda PG di dnd5e (avanzamenti, level up della classe, consumabili
   * sommati). Un oggetto del PG stesso non fa niente: qui non c'e' un elenco da riordinare.
   */
  async _onDropItem(event, item) {
    if (!this.isEditable) return null;
    if (this.actor.uuid === item.parent?.uuid) return null;
    const dnd5e = protoDnd5e();
    if (!dnd5e) return super._onDropItem(event, item);
    return dnd5e._onDropCreateItems.call(this, event, [item]);
  }

  _onDropSingleItem(...args) { return protoDnd5e()._onDropSingleItem.apply(this, args); }
  _onDropResetData(...args) { return protoDnd5e()._onDropResetData.apply(this, args); }
  _onDropStackConsumables(...args) { return protoDnd5e()._onDropStackConsumables.apply(this, args); }

  /** Senza la classe "sheet": Carolingian UI attacca le sue regole a `.application.sheet`. */
  _initializeApplicationOptions(options) {
    const o = super._initializeApplicationOptions(options);
    o.classes = o.classes.filter(c => c !== "sheet");
    return o;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    try {
      const vista = await vistaDi(this.actor);
      context.scheda = schedaDnd(vista, lettore(vista, [], this.actor.name));
      const inc = context.scheda.dnd.incantesimi;
      inc.elenco = ordinaElenco(inc.elenco, this.actor.items.filter(i => i.type === "spell"));
    } catch (e) {
      console.error(`${MODULE_ID} | scheda del tavolo: dati non leggibili`, e);
      context.scheda = null;
    }
    return context;
  }

  async _renderHTML(context) {
    const doc = this.element?.ownerDocument ?? document;
    this.#scheda = context.scheda;
    let albero;
    try {
      albero = context.scheda ? vistaDndTavolo(context.scheda, { img: immagine }) : null;
      if (albero) segnaFurtivo(albero, this.actor, "Attacco furtivo");
      if (albero) segnaRequisiti(albero, requisitiDi(this.actor.items), (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k)));
    } catch (e) {
      console.error(`${MODULE_ID} | scheda del tavolo: disegno non riuscito`, e);
    }
    albero ??= h("p", { class: "vuoto" }, "Questa scheda non si riesce a mostrare.");
    return monta(albero, doc);
  }

  _replaceHTML(result, content) {
    if (!this.#cornice || !content.contains(this.#cornice)) this.#costruisci(content);
    const alto = this.#radice.scrollTop;
    // I livelli di incantesimi chiusi restano chiusi: ogni slot speso ridisegna la scheda.
    const chiusi = [...this.#radice.querySelectorAll("details.inc-livello:not([open])")].map(d => d.dataset.livello);
    this.#radice.replaceChildren(result);
    for (const d of this.#radice.querySelectorAll("details.inc-livello")) if (chiusi.includes(d.dataset.livello)) d.open = false;
    this.#applicaTab();
    this.#preparaSlot();
    this.#preparaAzioni();
    this.#preparaPf();
    this.#preparaDenaro();
    this.#preparaTiri();
    this.#preparaOggetti();
    this.#preparaPoteri();
    this.#radice.scrollTop = alto;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    assicuraStile(this.element.ownerDocument);
  }

  /** La cornice fissa: sfondo, parte che scorre, riquadro descrittivo. Fatta una volta, poi cambia solo il contenuto. */
  #costruisci(content) {
    const doc = content.ownerDocument;
    const div = (classe) => Object.assign(doc.createElement("div"), { className: classe });
    this.#cornice = div("fs-cornice");
    this.#cornice.style.setProperty("--sfondo", sfondoUrl(this.actor));
    this.#radice = div("schede-radice");
    this.#pannello = Object.assign(doc.createElement("aside"), { className: "info", hidden: true });
    this.#cornice.append(div("fs-fondo"), this.#radice, this.#pannello);
    content.replaceChildren(this.#cornice);
    this.#cornice.addEventListener("click", ev => this.#clic(ev));
    this.#cornice.addEventListener("keydown", ev => this.#tasto(ev));
    // PF temporanei: si salvano con Invio o uscendo dalla casella.
    this.#cornice.addEventListener("change", ev => {
      if (ev.target.matches(".fs-temp-casella")) this.#gioca(() => salvaTemp(this.actor, ev.target), "PF temporanei dalla scheda");
      if (ev.target.matches(".fs-moneta-casella")) this.#gioca(() => salvaDenaro(this.actor, ev.target), "monete dalla scheda");
    });
    evidenziaRilascio(this.#cornice, () => this.isEditable);
  }

  #clic(ev) {
    const t = ev.target;
    const tab = t.closest("[data-tab]");
    if (tab && this.#radice.contains(tab)) {
      this.#tab = tab.dataset.tab;
      return this.#applicaTab();
    }
    // gli slot stanno nel titolo richiudibile del livello: toccarne uno non deve aprire o chiudere
    if (this.#toccaSlot(t)) return ev.preventDefault();
    const tiro = t.closest("[data-fs-tiro]");
    if (tiro && this.#radice.contains(tiro)) return this.#tira(tiro, ev);
    const pf = t.closest("[data-fs-pf]");
    if (pf && this.#pannello.contains(pf)) return applicaPf(this.actor, pf.dataset.fsPf, () => this.#pannello.querySelector(".fs-pf-casella"));
    if (t.closest(".stemma--cuore.fs-cliccabile")) return this.#apriPf();
    const azione = t.closest("[data-fs-azione]");
    if (azione) return this.#azione(azione);
    if (t.closest(".info-chiudi")) return chiudiInfo(this.#pannello);
    const potere = t.closest("[data-fs-potere]");
    if (potere) return this.#usaPotere(potere, ev);
    const ogg = t.closest("[data-fs-ogg]");
    if (ogg && this.#pannello.contains(ogg)) return this.#azioneOggetto(ogg, ev);
    const conInfo = t.closest("button");
    if (conInfo && infoDi.has(conInfo)) {
      apriInfo(this.#pannello, infoDi.get(conInfo), conInfo);
      return this.#aggiungiAzioniOggetto(conInfo);
    }
    if (!this.#pannello.hidden && !this.#pannello.contains(t)) chiudiInfo(this.#pannello);
  }

  /** Bottone dell'icona → id dell'oggetto di Foundry (vedi equip.mjs, abbinaOggetti). */
  #oggettoDi = new WeakMap();

  /**
   * Abbina le icone di armi e inventario agli oggetti e segna le armi equipaggiate (nel disegno del portale il
   * segno c'e' solo sull'inventario). Se il riquadro di un oggetto era aperto, lo riapre con i dati nuovi.
   */
  #preparaOggetti() {
    this.#oggettoDi = new WeakMap();
    const items = [...this.actor.items];
    const gruppi = [
      [".sez--armi .ic", items.filter(i => i.type === "weapon")],
      [".sez--inventario .ic", items.filter(i => TIPI_INVENTARIO.has(i.type))],
      [".sez--incantesimi .riga--inc", ordinaIncantesimi(items.filter(i => i.type === "spell"))],
      [".sez--capacita .ic", items.filter(i => i.type === "feat")]
    ];
    for (const [sel, candidati] of gruppi) {
      const bottoni = [...this.#radice.querySelectorAll(sel)];
      const ids = abbinaOggetti(bottoni.map(b => b.getAttribute("aria-label")), candidati.map(i => ({ id: i.id, name: i.name })));
      bottoni.forEach((b, n) => {
        if (!ids[n]) return;
        this.#oggettoDi.set(b, ids[n]);
        const prep = candidati[0]?.type === "spell" ? statoPreparato(this.actor.items.get(ids[n])) : null;
        if (prep) {
          b.classList.add(...CLASSI_PREPARATO[prep].split(" "));
          const detto = game.i18n.localize(prep === "no" ? "FCP.Spells.State.Unprepared" : prep === "sempre" ? "FCP.Spells.State.Always" : "FCP.Spells.State.Prepared");
          b.setAttribute("title", detto);
          b.setAttribute("aria-description", detto);
        }
        if (candidati[0]?.type === "weapon") b.classList.toggle("ic--segnata", !!this.actor.items.get(ids[n])?.system.equipped);
      });
    }
    const aperto = this.#pannello.querySelector(".fs-ogg")?.dataset.id;
    if (this.#pannello.hidden || !aperto) return;
    const b = [...this.#radice.querySelectorAll(gruppi.map(([sel]) => sel).join(", "))].find(x => this.#oggettoDi.get(x) === aperto);
    if (!b) return chiudiInfo(this.#pannello);
    rifaiConservando(this.#pannello, () => {
      apriInfo(this.#pannello, infoDi.get(b), b);
      this.#aggiungiAzioniOggetto(b);
    });
  }

  /**
   * Sotto il titolo del riquadro: «Lancia» / «Attacca» / «Usa» se l'oggetto ha attivita' di dnd5e, poi per armi e
   * oggetti Equipaggia / Togli, Sintonizza / Togli la sintonia.
   */
  #aggiungiAzioniOggetto(bottone) {
    const id = this.#oggettoDi.get(bottone);
    const item = id && this.actor.items.get(id);
    if (!item || !this.isEditable) return;
    // Non identificato: si puo' solo indossare o togliere; «Usa» e la sintonia direbbero cosa fa.
    const ignoto = item.system.identified === false;
    const dadi = dadiAccesi();
    const poteri = this.#poteri(item);
    const uso = !ignoto && !poteri.length && (dadi || daSpendere(item)) && usoDi({ tipo: item.type, attivita: item.system.activities?.size ?? 0 });
    const equip = TIPI_EQUIP.has(item.type) ? azioniOggetto(statoOggetto(item), contoSintonia(this.actor), testiFoundry()) : null;
    if (ignoto && equip) Object.assign(equip, { bottoni: equip.bottoni.filter(a => !a.azione.includes("sintonia") && a.azione !== "sintonizza"), nota: null });
    // Armi e inventario hanno sempre almeno «Elimina», anche se non si usano ne' si equipaggiano (un piede di porco).
    if (!uso && !equip && !poteri.length && !TIPI_EQUIP.has(item.type)) return;
    const azioni = { bottoni: [], nota: null, ...equip };
    // Con un uso, e' lui il bottone pieno: equipaggiare passa in secondo piano.
    if (uso) azioni.bottoni = [{ azione: "usa", testo: testiTiri()[!dadi && uso === "attacca" ? "usa" : uso], spento: false, primario: true },
      ...azioni.bottoni.map(a => ({ ...a, primario: false }))];
    if (TIPI_EQUIP.has(item.type)) azioni.bottoni = [...azioni.bottoni, ...azioniElimina(item.system.quantity, this.#testiElimina())];
    const doc = this.#pannello.ownerDocument;
    const box = doc.createElement("div");
    box.className = "fs-ogg";
    box.dataset.id = id;
    for (const p of poteri) box.append(this.#bottonePotere(doc, item, p, "fs-potere"));
    for (const a of azioni.bottoni) {
      const b = doc.createElement("button");
      b.type = "button";
      const primario = a.primario ?? (a.azione === "equipaggia" || a.azione === "sintonizza");
      b.className = `fs-ogg-bottone${primario ? " fs-ogg-primario" : ""}`;
      b.dataset.fsOgg = a.azione;
      b.textContent = a.testo;
      if (a.spento) b.disabled = true;
      box.append(b);
    }
    if (azioni.nota) {
      const p = doc.createElement("p");
      p.className = "fs-ogg-nota";
      p.textContent = azioni.nota;
      box.append(p);
    }
    // Subito sotto il titolo: e' la cosa da fare, la descrizione viene dopo.
    const dopo = [".info-righe", ".info-sotto", ".info-titolo"].map(q => this.#pannello.querySelector(q)).find(Boolean);
    (dopo ?? this.#pannello.querySelector(".info-corpo"))?.[dopo ? "after" : "append"](box);
  }

  #testiElimina() {
    const t = k => game.i18n.localize(`FCP.Ogg.${k}`);
    return { uno: t("TogliUno"), elimina: t("Elimina"), conferma: t("EliminaConferma") };
  }

  /** I poteri di un oggetto; dal vivo solo quelli che consumano qualcosa. */
  #poteri(item) {
    const tutti = poteriDi(item);
    if (dadiAccesi()) return tutti;
    return tutti.filter(p => {
      const a = item.system.activities.get(p.id);
      return a?.consumption?.targets?.length || a?.uses?.max || a?.duration?.concentration;
    });
  }

  /** Un bottone per una sola attivita' dell'oggetto («Campo protettivo»), senza passare dalla scelta di dnd5e. */
  #bottonePotere(doc, item, p, classe) {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = classe;
    b.dataset.fsPotere = `${item.id}.${p.id}`;
    if (p.quando) b.title = p.quando;
    b.textContent = p.nome;
    const nota = [p.tempo, p.usi].filter(Boolean).join(" · ");
    if (nota) {
      const s = doc.createElement("small");
      s.textContent = nota;
      b.append(" ", s);
    }
    return b;
  }

  /** Nel riquadro delle cariche: il dado della riserva, e sotto la riga i poteri che la spendono. */
  #preparaPoteri() {
    const items = [...this.actor.items];
    for (const riga of this.#radice.querySelectorAll(".sez--cariche .carica")) {
      const nome = riga.querySelector(".carica-nome")?.textContent;
      // oltre le sei cariche il disegno non porta l'id: allora si cerca per nome
      const id = percorsoUso(riga.querySelector("[data-risorsa]")?.dataset.risorsa)?.id;
      const item = this.actor.items.get(id) ?? items.find(i => i.type === "feat" && i.name === nome);
      if (!item) continue;
      const dado = dadoRiserva(item, this.actor.system.scale);
      const sotto = riga.querySelector(".carica-testo small");
      if (dado && sotto) sotto.textContent = [dado, sotto.textContent].filter(Boolean).join(" · ");
      const poteri = this.isEditable ? this.#poteri(item) : [];
      if (!poteri.length) continue;
      const box = riga.ownerDocument.createElement("div");
      box.className = "fs-poteri";
      box.append(...poteri.map(p => this.#bottonePotere(riga.ownerDocument, item, p, "fs-potere")));
      riga.after(box);
    }
  }

  #usaPotere(b, ev) {
    const [id, attivita] = b.dataset.fsPotere.split(".");
    const att = this.actor.items.get(id)?.system.activities?.get(attivita);
    if (!att || !this.isEditable) return;
    return this.#gioca(() => (dadiAccesi() ? att.use({ event: ev }) : usaZitto(att, ev)), "potere dalla scheda");
  }

  async #azioneOggetto(b, ev) {
    const item = this.actor.items.get(b.closest(".fs-ogg")?.dataset.id);
    if (!item || b.disabled || !this.isEditable) return;
    if (AZIONI_ELIMINA.has(b.dataset.fsOgg)) return this.#gioca(() => applicaElimina(item, b.dataset.fsOgg, b, this.#testiElimina()), "oggetto tolto dalla scheda");
    // Come la scheda di dnd5e: la sua finestra (livello dello slot, area, consumi), poi il messaggio in chat coi tiri.
    if (b.dataset.fsOgg === "usa") return this.#gioca(() => (dadiAccesi() ? item.use({ event: ev }) : usaZitto(item, ev)), "uso dalla scheda");
    try {
      await suBottone(b, () => applicaAzione(item, b.dataset.fsOgg));
    } catch (err) {
      console.error(`${MODULE_ID} | equipaggiamento dalla scheda`, err);
      ui.notifications.error(err.message);
    }
  }

  /** Prove, tiri salvezza, abilita' e iniziativa: per chi possiede il PG. */
  #preparaTiri() {
    // Dal vivo si tira coi dadi veri: i numeri si leggono e basta.
    if (!this.isEditable || !dadiAccesi()) return;
    segnaTiri(this.#radice, {
      abilita: this.#scheda?.dnd?.abilita ?? [],
      nomeCar: id => game.i18n.localize(CONFIG.DND5E.abilities[id]?.label ?? id),
      testi: testiTiri()
    });
  }

  #tira(el, ev) {
    const tiro = leggiTiro(el.dataset.fsTiro);
    if (!tiro || !this.isEditable) return;
    return this.#gioca(() => tira(this.actor, tiro, ev), "tiro dalla scheda");
  }

  /** Un tiro o un uso: un errore di dnd5e finisce in una notifica, non in silenzio nella console. */
  async #gioca(fn, cosa) {
    try {
      return await fn();
    } catch (err) {
      console.error(`${MODULE_ID} | ${cosa}`, err);
      ui.notifications.error(err.message);
    }
  }

  /** Il cuore dei PF si apre con un clic (o Invio) per chi puo' modificare il PG. */
  #preparaPf() {
    const cuore = this.#radice.querySelector(".stemma--cuore");
    if (!cuore || !this.isEditable) return;
    cuore.classList.add("fs-cliccabile");
    cuore.setAttribute("role", "button");
    cuore.setAttribute("tabindex", "0");
    cuore.setAttribute("aria-label", game.i18n.localize("FCP.PF.Titolo"));
    casellaTemp(cuore, this.actor.system.attributes.hp.temp, game.i18n.localize("FCP.PF.Temporanei"));
    // Il pannello dei PF aperto segue i PF: dopo una ferita si ridisegna, con la casella al suo posto.
    if (!this.#pannello.hidden && this.#pannello.querySelector(".fs-pf")) this.#apriPf({ ridisegna: true });
  }

  /** Le monete diventano caselle per chi puo' modificare il PG. */
  #preparaDenaro() {
    if (!this.isEditable) return;
    casellaDenaro(this.#radice, this.actor.system.currency, {
      titolo: game.i18n.localize("FCP.PF.Denaro"),
      sigle: Object.fromEntries(["pp", "gp", "ep", "sp", "cp"].map(m => [m, game.i18n.localize(CONFIG.DND5E.currencies?.[m]?.abbreviation ?? m)]))
    });
  }

  #apriPf({ ridisegna = false } = {}) {
    const vecchia = this.#pannello.querySelector(".fs-pf-casella");
    const testo = vecchia?.value ?? "";
    const avevaFuoco = vecchia && vecchia === vecchia.ownerDocument.activeElement;
    this.#pannello.replaceChildren(pannelloPf(this.#pannello.ownerDocument, this.actor));
    this.#pannello.hidden = false;
    const casella = this.#pannello.querySelector(".fs-pf-casella");
    casella.value = testo;
    if (!ridisegna || avevaFuoco) casella.focus();
  }

  #tasto(ev) {
    if (ev.key === "Enter" && ev.target.matches?.(".fs-temp-casella, .fs-moneta-casella")) return ev.target.blur();
    if (ev.key === "Escape" && !this.#pannello.hidden) {
      ev.stopPropagation();
      return chiudiInfo(this.#pannello);
    }
    if ((ev.key === "Enter" || ev.key === " ") && this.#toccaSlot(ev.target)) ev.preventDefault();
    const tiro = ev.target.closest?.("[data-fs-tiro]");
    if ((ev.key === "Enter" || ev.key === " ") && tiro && this.#radice.contains(tiro)) {
      ev.preventDefault();
      return this.#tira(tiro, ev);
    }
    if ((ev.key === "Enter" || ev.key === " ") && ev.target.closest?.(".stemma--cuore.fs-cliccabile")) {
      ev.preventDefault();
      this.#apriPf();
    }
  }

  #applicaTab() {
    const tab = this.#tab && this.#radice.querySelector(`.tab-voce[data-tab="${CSS.escape(this.#tab)}"]`);
    if (!tab) return;
    const box = tab.closest(".tab");
    box.querySelectorAll(".tab-voce[data-tab]").forEach(x => x.setAttribute("aria-selected", String(x === tab)));
    box.querySelectorAll("[data-pannello]").forEach(p => p.toggleAttribute("data-nascosto", p.dataset.pannello !== this.#tab));
  }

  /** Le file di slot diventano cliccabili per chi puo' modificare l'attore. */
  #preparaSlot() {
    if (!this.isEditable) return;
    for (const fila of this.#radice.querySelectorAll('.fila[data-risorsa^="slot-"], .fila[data-risorsa^="uso-"], .fila[data-risorsa="ispirazione"]')) {
      const uso = percorsoUso(fila.dataset.risorsa);
      const ispirazione = fila.dataset.risorsa === "ispirazione";
      if (!uso && !ispirazione && !percorsoSlot(fila.dataset.risorsa)) continue;
      fila.classList.add("fs-cliccabile");
      fila.querySelectorAll(".casella").forEach((c, i) => {
        c.setAttribute("role", "button");
        c.setAttribute("tabindex", "0");
        c.setAttribute("aria-label", ispirazione ? fila.querySelector(".fila-nome").textContent : uso ? `${fila.closest(".carica")?.querySelector(".carica-nome")?.textContent} ${i + 1}` : `Slot ${i + 1}`);
      });
    }
  }

  /**
   * Per chi possiede il PG: «Sali al livello N» (il wizard di level up di dnd5e; alla fine il companion apre da solo
   * gli incantesimi di classe) e «Scegli incantesimi» (la finestra degli incantesimi di classe, spell-step.mjs).
   * Non stanno nel disegno del portale, che e' in sola lettura: si aggiungono qui, sopra.
   */
  #preparaAzioni() {
    if (!this.actor.isOwner) return;
    const doc = this.#radice.ownerDocument;
    const bottone = (testo, azione, classe) => {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = "fs-bottone";
      b.dataset.fsAzione = azione;
      b.dataset.classe = classe;
      b.textContent = testo;
      return b;
    };
    const classi = classesToLevel(this.actor);
    const piu = classi.length > 1;
    const azioni = doc.createElement("div");
    azioni.className = "fs-azioni";
    for (const c of classi) {
      azioni.append(bottone(piu ? game.i18n.format("FCP.D5.LevelUpClass", { cls: c.name, n: c.system.levels + 1 })
        : game.i18n.format("FCP.D5.LevelUp", { n: c.system.levels + 1 }), "livello", c.id));
    }
    azioni.append(bottone(game.i18n.localize("FCP.Rest.Short"), "riposo-breve", ""),
      bottone(game.i18n.localize("FCP.Rest.Long"), "riposo-lungo", ""));
    const incantatori = Object.values(this.actor.classes ?? {}).filter(isCaster);
    const incTesta = this.#radice.querySelector(".sez--incantesimi .inc-testa");
    for (const c of incantatori) {
      const b = bottone(incantatori.length > 1 ? game.i18n.format("FCP.D5.AddSpellsClass", { cls: c.name }) : game.i18n.localize("FCP.D5.AddSpells"), "incantesimi", c.id);
      (incTesta ?? azioni).append(b);
    }
    if (azioni.children.length) this.#radice.querySelector(".testata")?.append(azioni);
  }

  #azione(b) {
    if (!this.actor.isOwner) return;
    if (b.dataset.fsAzione === "livello") return levelUpClass(this.actor, b.dataset.classe);
    if (b.dataset.fsAzione === "incantesimi") return openSpellStep(this.actor, b.dataset.classe);
    // I riposi di dnd5e, con la loro finestra (dadi vita, recupero): la scheda si aggiorna da sola dopo.
    const chat = dadiAccesi();
    if (b.dataset.fsAzione === "riposo-breve") return this.actor.shortRest({ chat });
    if (b.dataset.fsAzione === "riposo-lungo") return this.actor.longRest({ chat });
  }

  /** Una casella di slot toccata: scrive sull'attore. True se il tocco era su una casella. */
  #toccaSlot(t) {
    const casella = t.closest?.(".fs-cliccabile .casella");
    if (!casella || !this.isEditable) return false;
    const fila = casella.closest(".fila");
    const n = [...fila.querySelectorAll(".casella")].indexOf(casella) + 1;
    if (fila.dataset.risorsa === "ispirazione") {
      this.actor.update({ "system.attributes.inspiration": !foundry.utils.getProperty(this.actor, "system.attributes.inspiration") });
      return true;
    }
    const uso = percorsoUso(fila.dataset.risorsa);
    if (uso) {
      // dnd5e conta gli usi spesi, le caselle piene sono quelli rimasti
      const piene = fila.querySelectorAll(".casella.piena").length;
      const max = fila.querySelectorAll(".casella").length;
      this.actor.items.get(uso.id)?.update({ [uso.percorso]: max - prossimoValoreSlot(n, piene) });
      return true;
    }
    const percorso = percorsoSlot(fila.dataset.risorsa);
    const attuale = Number(foundry.utils.getProperty(this.actor, percorso)) || 0;
    this.actor.update({ [percorso]: prossimoValoreSlot(n, attuale) });
    return true;
  }
}

/** Da chiamare in `init`: solo nei mondi dnd5e, e mai come scheda predefinita. */
export function registraSchedaTavolo() {
  if (game.system.id !== "dnd5e") return;
  foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, MODULE_ID, SchedaTavoloDnd, {
    types: ["character"],
    makeDefault: false,
    canBeDefault: false,
    label: "FCP.SchedaTavolo.Etichetta"
  });
  installaTemaWizard();
  Hooks.on("dnd5e.preRestCompleted", (actor, result) => { ispirazioneDopoRiposo(actor, result); });
  // Dopo un riposo lungo, chi prepara ogni giorno (mago, paladino, ranger...) trova subito la finestra degli
  // incantesimi: e' il momento in cui si cambiano. Gira solo nel client che ha fatto il riposo (vedi apriDopoRiposo).
  Hooks.on("dnd5e.restCompleted", (actor, result) => {
    if (!(result?.longRest || result?.type === "long") || actor?.type !== "character" || !apriDopoRiposo(actor, game.user, game.users) || !usaSchedaTavolo(actor)) return;
    const classe = Object.values(actor.classes ?? {}).find(c => isCaster(c) && preparaDopoRiposo(c.system.identifier));
    if (classe) setTimeout(() => openSpellStep(actor, classe.id), 300);
  });
}
