import { warn } from "../constants.mjs";
import { matchesQuery } from "./notes-data.mjs";
import { SEND_TYPES, leaving, sendRows, setTicks, validTicks } from "./send-data.mjs";

/**
 * The GM's «Invio» tab: the «Ponte dashboard» module (ponte-dashboard) from the phone. It ticks which actors go to
 * the GM's dashboard and to the table's portal, and starts the send. The send itself is the module's own
 * (`api.invia`): its translators, its confirmation, its messages. The ticks are its world setting, so the window
 * on the laptop and this tab show the same thing.
 *
 * The ponte keeps its key in a client setting: each browser has its own, and a phone starts without one. The tab
 * has a field to store it on this device; it is never shown again and never leaves Foundry's client settings.
 */

export const PONTE_ID = "ponte-dashboard";
const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const shortDate = iso => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(game.i18n.lang, { dateStyle: "short", timeStyle: "short" });
};

export class GmSend {
  constructor(app) {
    this.app = app;
    this.query = "";
    this.sending = false;
  }

  #writes = Promise.resolve();

  /** The tab exists where the ponte does: the module active, in a system it translates. */
  static get offered() {
    return !!game.modules.get(PONTE_ID)?.active && game.system.id in SEND_TYPES;
  }

  get api() {
    return game.modules.get(PONTE_ID)?.api ?? null;
  }

  #setting(key, fallback) {
    try {
      return game.settings.get(PONTE_ID, key) ?? fallback;
    } catch (err) {
      // The key is registered at «ready», the others at «init»: before that there is nothing to read.
      return fallback;
    }
  }

  #actors() {
    const types = new Set(SEND_TYPES[game.system.id] ?? []);
    return game.actors.contents.filter(a => types.has(a.type));
  }

  #ticks() {
    return validTicks(this.#setting("selezione", []), this.#actors().map(a => a.id));
  }

  #typeLabel(type) {
    const key = CONFIG.Actor?.typeLabels?.[type] ?? `TYPES.Actor.${type}`;
    return game.i18n.has(key) ? game.i18n.localize(key) : type;
  }

  prepare() {
    const ticks = this.#ticks();
    const sent = this.#setting("inviati", {});
    const rows = sendRows(this.#actors().map(a => ({
      id: a.id, name: a.name ?? "", img: a.img, type: this.#typeLabel(a.type), folder: a.folder?.name ?? null,
      modifiedAt: a._stats?.modifiedTime ?? null
    })), ticks, sent);
    const last = this.#setting("ultimoInvio", {});
    const hasKey = !!this.#setting("chiave", "");
    const hasCampaign = !!this.#setting("campagna", "");
    const toSend = rows.filter(r => r.state === "toSend" || r.state === "changed").length;
    return {
      ready: !!this.api,
      hasKey,
      hasCampaign,
      sending: this.sending,
      query: this.query,
      count: ticks.length,
      canSend: !!this.api && hasKey && hasCampaign && ticks.length > 0 && !this.sending,
      summary: t("PONTE.Riepilogo", { n: ticks.length, m: leaving(ticks, sent).length }),
      pending: toSend ? t("FCP.Gm.Send.Pending", { n: toSend }) : "",
      last: last?.quando ? t(`FCP.Gm.Send.Last.${["ok", "avvisi"].includes(last.esito) ? last.esito : "errore"}`, { date: shortDate(last.quando) }) : t("FCP.Gm.Send.Never"),
      lastTone: !last?.quando ? "grey" : last.esito === "ok" ? "ok" : last.esito === "avvisi" ? "warn" : "bad",
      empty: !rows.length,
      rows: rows.map(r => ({
        id: r.id, name: r.name, img: r.img, ticked: r.ticked, state: r.state,
        sub: [r.type, r.folder].filter(Boolean).join(" · "),
        note: r.state === "toSend" ? t("PONTE.StatoDaInviare")
          : r.state === "sent" ? t("PONTE.StatoInviato", { data: shortDate(r.sentAt) })
          : r.state === "changed" ? t("PONTE.StatoModificato")
          : r.state === "leaving" ? t("PONTE.StatoAncora") : ""
      }))
    };
  }

  onRender(root) {
    const tab = root.querySelector(".fcp-tab[data-tab=send]");
    if (!tab) return;
    if (!tab.dataset.bound) {
      tab.dataset.bound = "1";
      tab.addEventListener("change", event => {
        const box = event.target;
        if (box.matches?.("input[type=checkbox][data-send]")) this.#tick([box.dataset.send], box.checked);
      });
    }
    const search = tab.querySelector("input[name=gmSendQuery]");
    if (search && !search.dataset.bound) {
      search.dataset.bound = "1";
      search.addEventListener("input", () => {
        this.query = search.value;
        this.#filter(tab);
      });
    }
    this.#filter(tab);
  }

  /** Typing never redraws: every actor is already in the page, the search shows the ones that match. */
  #filter(tab) {
    const query = this.query.trim();
    let shown = 0;
    for (const row of tab.querySelectorAll("li[data-name]")) {
      row.hidden = !!query && !matchesQuery(row.dataset.name, query);
      if (!row.hidden) shown++;
    }
    const none = tab.querySelector(".fcp-send-none");
    if (none) none.hidden = shown > 0 || !query;
  }

  /** Ticks are written one after the other, each on what the one before left; the ponte follows its setting. */
  #tick(ids, on) {
    this.#writes = this.#writes.then(async () => {
      const next = validTicks(setTicks(this.#ticks(), ids, on), this.#actors().map(a => a.id));
      await game.settings.set(PONTE_ID, "selezione", next);
    }).catch(err => {
      warn("could not save the ticks for the dashboard", err);
      ui.notifications.error(t("PONTE.SelezioneNonSalvata", { errore: String(err?.message ?? err) }));
    });
    return this.#writes.then(() => this.app.markDirty("send"));
  }

  /** Actors ticked from elsewhere in the companion (an encounter just created, with its monsters). */
  add(ids) {
    return this.#tick(ids.filter(Boolean), true);
  }

  async act(d, root) {
    switch (d.do) {
      case "all":
      case "none": {
        // Only the rows on screen, as in the ponte's window: the search decides what «all» means.
        const ids = Array.from(root?.querySelectorAll(".fcp-tab[data-tab=send] li[data-name]:not([hidden]) input[data-send]") ?? [], box => box.dataset.send);
        return this.#tick(ids, d.do === "all");
      }
      case "key": {
        const field = root?.querySelector("input[name=gmSendKey]");
        const key = field?.value.trim();
        if (!key) return ui.notifications.warn(t("FCP.Gm.Send.KeyEmpty"));
        try {
          await game.settings.set(PONTE_ID, "chiave", key);
          field.value = "";
          ui.notifications.info(t("FCP.Gm.Send.KeySaved"));
        } catch (err) {
          warn("could not store the ponte key", err);
          ui.notifications.error(t("FCP.Gm.Send.Failed", { message: String(err?.message ?? err) }));
        }
        return this.app.markDirty("send");
      }
      case "send":
        return this.#send();
      default:
        return undefined;
    }
  }

  async #send() {
    if (this.sending || !this.api?.invia) return;
    await this.#writes;
    this.sending = true;
    this.app.markDirty("send");
    try {
      // The ponte asks for confirmation, sends in pieces and says how it went, with its own messages.
      await this.api.invia();
    } catch (err) {
      warn("the send to the dashboard failed", err);
      ui.notifications.error(t("FCP.Gm.Send.Failed", { message: String(err?.message ?? err) }));
    } finally {
      this.sending = false;
      this.app.markDirty("send");
    }
  }

  /** The ticks, the record of what was sent or the last send changed (here or on the laptop). */
  onSetting(key) {
    if (String(key ?? "").startsWith(`${PONTE_ID}.`)) this.app.markDirty("send");
  }

  /** An actor was created, deleted, renamed or edited: the list and the «changed after the send» notes. */
  onActorChange() {
    this.app.markDirty("send");
  }
}
