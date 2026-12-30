/**
 * La «Scheda del tavolo» per i PG Daggerheart, sul computer: la pagina Schede del portale dentro una finestra di
 * Foundry, giocabile. Si sceglie attore per attore (ingranaggio → Scheda) o come predefinita del mondo dalle
 * impostazioni di Foundry. Il nome della classe e' parte dell'id salvato in flags.core.sheetClass: non rinominarla.
 */
import { MODULE_ID } from "../../constants.mjs";
import { DaggerheartAdapter } from "../../systems/daggerheart.mjs";
import { assicuraStile, installaTemaWizard, sfondoUrl } from "../tema.mjs";
import { CorniceDh } from "./cornice.mjs";
import { preparaDisegno } from "./dati.mjs";
import { casellaDenaro, salvaDenaro } from "../denaro.mjs";
import { dadiAccesi } from "../dal-vivo.mjs";
import { applicaElimina } from "../elimina.mjs";

/** Le monete di Daggerheart, nell'ordine della sua scheda. */
const MONETE_DH = ["coins", "handfuls", "bags", "chests"];

/** Quelle accese nel mondo (impostazioni Homebrew); se non si leggono, tutte. */
function moneteAccese() {
  try {
    const { currency } = game.settings.get(CONFIG.DH.id, CONFIG.DH.SETTINGS.gameSettings.Homebrew);
    return MONETE_DH.filter(k => currency[k]?.enabled);
  } catch {
    return MONETE_DH;
  }
}

const testiElimina = () => ({
  uno: game.i18n.localize("FCP.Ogg.TogliUno"),
  elimina: game.i18n.localize("FCP.Ogg.Elimina"),
  conferma: game.i18n.localize("FCP.Ogg.EliminaConferma")
});

/** Quello che si trascina qui senza regole proprie. Classi, stirpi e trasformazioni: la scheda di Daggerheart. */
const TIPI_LASCIATI = new Set(["weapon", "armor", "consumable", "loot", "domainCard", "feature"]);

async function esegui(event, target) {
  return this.gioca(target, () => this.adapter.handle(this.actor, target.dataset.action, { ...target.dataset }, event));
}

export class SchedaTavoloDh extends foundry.applications.sheets.ActorSheetV2 {
  static DEFAULT_OPTIONS = {
    tag: "div",
    classes: ["fs-scheda"],
    position: { width: 1180, height: 880 },
    window: { resizable: true },
    actions: {
      roll: esegui, useItem: esegui, rollDamage: esegui, toggleItem: esegui, rest: esegui, counter: esegui, charSetup: esegui, levelUp: esegui,
      hpApply: SchedaTavoloDh.#pf,
      eliminaOggetto(event, target) {
        const item = this.actor.items.get(target.dataset.itemId);
        if (item) return this.gioca(target, () => applicaElimina(item, target.dataset.passo, target, testiElimina()));
      },
      toggleStatus(event, target) { return this.gioca(target, () => this.adapter.toggleStatus(this.actor, target.dataset.statusId)); }
    }
  };

  /** Uno per finestra: tiene le esperienze scelte per il prossimo tiro. */
  adapter = new DaggerheartAdapter();
  #cornice = null;

  /** Senza la classe "sheet": Carolingian UI attacca le sue regole a `.application.sheet`. */
  _initializeApplicationOptions(options) {
    const o = super._initializeApplicationOptions(options);
    o.classes = o.classes.filter(c => c !== "sheet");
    return o;
  }

  async _renderHTML() {
    try {
      const dadi = dadiAccesi();
      this.adapter.zitto = !dadi;
      return await preparaDisegno(this.actor, this.adapter, { mio: this.isEditable, dadi, testiElimina: testiElimina() });
    } catch (err) {
      console.error(`${MODULE_ID} | scheda del tavolo Daggerheart`, err);
      return null;
    }
  }

  _replaceHTML(albero, content) {
    if (!this.#cornice || !content.contains(this.#cornice.el)) {
      this.#cornice = new CorniceDh(content.ownerDocument);
      content.replaceChildren(this.#cornice.el);
      // Le monete si salvano con Invio o uscendo dalla casella.
      this.#cornice.el.addEventListener("change", ev => {
        if (ev.target.matches(".fs-moneta-casella")) salvaDenaro(this.actor, ev.target, { monete: moneteAccese(), campo: "gold" })
          .catch(err => { console.error(`${MODULE_ID} | monete dalla scheda`, err); ui.notifications.error(err.message); });
      });
      this.#cornice.el.addEventListener("keydown", ev => {
        if (ev.key === "Enter" && ev.target.matches(".fs-moneta-casella")) ev.target.blur();
      });
    }
    this.#cornice.aggiorna(albero, { attore: this.actor.id, sfondo: sfondoUrl(this.actor) });
    // Dal vivo i tratti si leggono e basta: niente «fissa il tiro», che e' una cosa del telefono.
    for (const n of this.#cornice.el.querySelectorAll('[data-action="pin"]')) n.removeAttribute("data-action");
    if (albero && this.isEditable) {
      const monete = moneteAccese();
      // Il nome al plurale («manciate») fa da intestazione della casella.
      const sigle = Object.fromEntries(monete.map(k => [k, game.i18n.localize(`FCP.DH.Currency.${k}`).split("|")[1] ?? k]));
      casellaDenaro(this.#cornice.el, this.actor.system.gold, { titolo: game.i18n.localize("FCP.PF.Denaro"), sigle, monete });
    }
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    assicuraStile(this.element.ownerDocument);
  }

  /** Un comando alla volta per bottone; un errore di Daggerheart finisce in una notifica, non in silenzio. */
  async gioca(target, fn) {
    if (!this.isEditable || target.dataset.occupato) return;
    target.dataset.occupato = "1";
    try {
      const esito = await fn();
      if (esito?.rerender?.length) this.render();
      return esito;
    } catch (err) {
      console.error(`${MODULE_ID} | ${target.dataset.action} dalla scheda`, err);
      ui.notifications.error(err.message);
    } finally {
      delete target.dataset.occupato;
    }
  }

  #ferita = false;

  static async #pf(event, target) {
    const casella = () => this.element.querySelector("input[name=hpAmount]");
    const quanti = Math.min(Math.trunc(Math.abs(Number(casella()?.value))) || 0, 999);
    if (!quanti || this.#ferita) return;
    this.#ferita = true;
    try {
      await this.gioca(target, async () => {
        const esito = await (target.dataset.sign === "-1" ? this.adapter.applyDamage(this.actor, quanti) : this.adapter.applyHealing(this.actor, quanti));
        // null o []: la domanda sull'armatura e' stata chiusa, il numero resta li' per riprovare.
        if (esito === null || (Array.isArray(esito) && !esito.length)) return void ui.notifications.warn(game.i18n.localize("FCP.HpNotApplied"));
        if (casella()) casella().value = "";
      });
    } finally {
      this.#ferita = false;
    }
  }

  async _onDropItem(event, item) {
    if (!this.isEditable || this.actor.uuid === item.parent?.uuid) return null;
    if (!TIPI_LASCIATI.has(item.type)) {
      ui.notifications.warn(game.i18n.localize("FCP.DH.DropElsewhere"));
      return null;
    }
    return super._onDropItem(event, item);
  }
}

/** Da chiamare in `init`: solo nei mondi Daggerheart, mai predefinita da sola. */
export function registraSchedaTavoloDh() {
  if (game.system.id !== "daggerheart") return;
  foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, MODULE_ID, SchedaTavoloDh, {
    types: ["character"], makeDefault: false, canBeDefault: true, label: "FCP.SchedaTavolo.Etichetta"
  });
  installaTemaWizard();
  // Dopo un attacco, il bottone dei danni nasce dal messaggio in chat: le schede aperte lo devono sapere.
  for (const hook of ["createChatMessage", "updateChatMessage"]) Hooks.on(hook, message => {
    const uuid = message.system?.source?.actor;
    if (uuid) for (const app of foundry.applications.instances.values()) if (app instanceof SchedaTavoloDh && app.actor.uuid === uuid) app.render();
  });
}
