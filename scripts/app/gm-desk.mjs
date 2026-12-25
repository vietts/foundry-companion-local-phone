import { warn } from "../constants.mjs";
import { buildTree } from "./notes-data.mjs";
import { newPassword } from "./live-data.mjs";
import { groupPacks, ownedBy, ownersOf, roleKey, searchEntries } from "./gm-data.mjs";
import { DocStack } from "./gm-docs.mjs";

/**
 * The GM's desk on the phone, next to the notes: every sheet of the world (characters open as their player sees
 * them, everything else as a stat block), the compendia with one search across all of them, and the accounts.
 */

const { DialogV2 } = foundry.applications.api;
/** A search starts at two letters: one letter of 5000 spells is noise. */
const MIN_QUERY = 2;

function t(key, fallback) {
  if (!key) return fallback ?? "";
  return game.i18n.has(key) ? game.i18n.localize(key) : (fallback ?? key);
}

function typeLabel(documentName, type) {
  return t(CONFIG[documentName]?.typeLabels?.[type], type && type !== "base" ? type : "");
}

/** 0.125 -> "1/8": challenge ratings below 1 are written as fractions. */
function crText(cr) {
  return { 0.125: "1/8", 0.25: "1/4", 0.5: "1/2" }[cr] ?? String(cr);
}

/** One short line under a creature's name: what kind it is and how dangerous. */
function actorHint(actor) {
  const s = actor.system ?? {};
  const type = typeLabel("Actor", actor.type);
  if (game.system.id === "dnd5e" && actor.type === "npc" && s.details?.cr !== undefined && s.details?.cr !== null) {
    return `${type} · ${t("FCP.Gm.Cr")} ${crText(s.details.cr)}`;
  }
  if (game.system.id === "daggerheart" && s.tier !== undefined && s.tier !== null && actor.type !== "character") {
    return `${type} · ${t("FCP.Gm.Tier")} ${s.tier}`;
  }
  return type;
}

/**
 * Rows built in place, not by the template: the list follows the search field letter by letter, and redrawing
 * the tab under the keyboard would close it.
 * @param {HTMLElement} list
 * @param {{rows: {uuid: string, name: string, img?: string, sub?: string}[], total: number}} found
 */
function fillRows(list, { rows, total }, emptyKey) {
  const items = rows.map(row => {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.action = "gmOpen";
    button.dataset.uuid = row.uuid;
    if (row.img) {
      const img = document.createElement("img");
      img.src = row.img;
      img.alt = "";
      img.loading = "lazy";
      button.append(img);
    }
    const text = document.createElement("span");
    const name = document.createElement("b");
    name.textContent = row.name;
    text.append(name);
    if (row.sub) {
      const sub = document.createElement("small");
      sub.textContent = row.sub;
      text.append(sub);
    }
    button.append(text);
    li.append(button);
    return li;
  });
  if (!rows.length || total > rows.length) {
    const note = document.createElement("li");
    note.className = "fcp-empty fcp-gm-more";
    note.textContent = rows.length ? game.i18n.format("FCP.Gm.More", { n: total - rows.length }) : t(emptyKey);
    items.push(note);
  }
  list.replaceChildren(...items);
}

/* -------------------------------------------- */
/*  Sheets                                       */
/* -------------------------------------------- */

export class GmActors {
  constructor(app) {
    this.app = app;
    this.docs = new DocStack(app, "actors");
    this.query = "";
    this.openFolders = new Set();
    this.all = [];
  }

  async prepare() {
    const doc = await this.docs.prepare({ playable: a => this.app.isPlayable(a) });
    if (doc) return { doc };
    const users = game.users.map(u => ({ id: u.id, name: u.name, isGM: u.isGM }));
    const actors = game.actors.contents;
    const row = a => ({ id: a.id, uuid: a.uuid, name: a.name, img: a.img, sub: actorHint(a) });
    // The table first: the characters somebody plays, with the name of who plays them.
    const party = actors
      .map(a => ({ actor: a, owners: this.app.isPlayable(a) ? ownersOf(a.ownership, users) : [] }))
      .filter(p => p.owners.length)
      .sort((a, b) => a.actor.name.localeCompare(b.actor.name))
      .map(p => ({ ...row(p.actor), sub: p.owners.map(u => u.name).join(", ") }));
    const folders = game.folders.contents
      .filter(f => f.type === "Actor")
      .map(f => ({ id: f.id, name: f.name, parentId: f.folder?.id ?? null, sort: f.sort }));
    const entries = actors.map(a => ({ id: a.id, name: a.name, folderId: a.folder?.id ?? null, sort: a.sort }));
    const byId = new Map(actors.map(a => [a.id, row(a)]));
    this.all = [...byId.values()];
    return {
      query: this.query,
      party,
      rows: buildTree(folders, entries, this.openFolders).map(r => (r.kind === "entry" ? { ...r, ...byId.get(r.id) } : r)),
      empty: !actors.length
    };
  }

  onRender(root) {
    const tab = root.querySelector(".fcp-tab[data-tab=actors]");
    if (!tab) return;
    this.docs.placeScroll(tab);
    const search = tab.querySelector("input[name=gmActorQuery]");
    if (!search) return;
    if (!search.dataset.bound) {
      search.dataset.bound = "1";
      search.addEventListener("input", () => {
        this.query = search.value;
        this.#filter(tab);
      });
    }
    this.#filter(tab);
  }

  #filter(tab) {
    const results = tab.querySelector(".fcp-gm-results");
    const browse = tab.querySelector(".fcp-gm-browse");
    if (!results || !browse) return;
    const query = this.query.trim();
    results.hidden = !query;
    browse.hidden = !!query;
    if (query) fillRows(results, searchEntries(this.all, query, 100), "FCP.Gm.NoResults");
  }

  toggleFolder(folderId) {
    if (this.openFolders.has(folderId)) this.openFolders.delete(folderId);
    else this.openFolders.add(folderId);
    this.app.markDirty("actors");
  }

  /**
   * An actor (or an item of one, or a folder of actors) was created, deleted or, with `changes`, updated.
   * The list shows names, portraits, folders and who plays whom: hit points going down in a fight do not redraw it.
   */
  onDocumentChange(doc, changes = null) {
    if (doc.documentName === "Folder" && doc.type !== "Actor") return;
    if (this.docs.current) {
      if (this.docs.shows(doc)) this.app.markDirty("actors");
      return;
    }
    if (doc.documentName !== "Actor" && doc.documentName !== "Folder") return;
    if (changes && !["name", "img", "folder", "sort", "ownership", "type"].some(key => key in changes)) return;
    this.app.markDirty("actors");
  }
}

/* -------------------------------------------- */
/*  Compendia                                    */
/* -------------------------------------------- */

export class GmPacks {
  constructor(app) {
    this.app = app;
    this.docs = new DocStack(app, "packs");
    this.packId = null;
    /** Search across every compendium, from the list of compendia. */
    this.query = "";
    /** Search inside the open compendium. */
    this.packQuery = "";
    /** Entries of the open compendium. */
    this.entries = [];
    /** Entries of every compendium, built at the first search. */
    this.#everything = null;
  }

  #everything;

  #packs() {
    return game.packs.filter(p => p.visible);
  }

  #row(pack, entry, sub) {
    return {
      uuid: entry.uuid ?? pack.getUuid(entry._id),
      name: entry.name,
      img: entry.img ?? entry.thumb ?? null,
      sub
    };
  }

  async prepare() {
    const doc = await this.docs.prepare({ playable: a => this.app.isPlayable(a) });
    if (doc) return { doc };
    const pack = this.packId ? game.packs.get(this.packId) : null;
    if (pack?.visible) {
      let index = pack.index;
      try {
        if (!index?.size) index = await pack.getIndex();
      } catch (err) {
        warn("could not read a compendium", this.packId, err);
      }
      this.entries = Array.from(index ?? []).map(e => this.#row(pack, e, typeLabel(pack.documentName, e.type)));
      return { pack: { id: pack.collection, label: pack.metadata.label, count: this.entries.length }, query: this.packQuery };
    }
    this.packId = null;
    const packs = this.#packs().map(p => ({
      id: p.collection,
      label: p.metadata.label,
      type: p.documentName,
      count: p.index?.size ?? 0
    }));
    return {
      query: this.query,
      groups: groupPacks(packs, type => t(`FCP.Gm.PackType.${type}`, t(`DOCUMENT.${type}s`, type))),
      empty: !packs.length
    };
  }

  /** Every entry of every compendium the GM can see, from the indexes Foundry already holds. */
  #all() {
    this.#everything ??= this.#packs().flatMap(pack => Array.from(pack.index ?? []).map(e => this.#row(pack, e, pack.metadata.label)));
    return this.#everything;
  }

  onRender(root) {
    const tab = root.querySelector(".fcp-tab[data-tab=packs]");
    if (!tab) return;
    this.docs.placeScroll(tab);
    const search = tab.querySelector("input[name=gmPackQuery]");
    if (!search) return;
    const inPack = !!search.dataset.pack;
    if (!search.dataset.bound) {
      search.dataset.bound = "1";
      const run = foundry.utils.debounce(() => this.#filter(tab, inPack), 120);
      search.addEventListener("input", () => {
        if (inPack) this.packQuery = search.value;
        else this.query = search.value;
        run();
      });
    }
    this.#filter(tab, inPack);
  }

  #filter(tab, inPack) {
    const results = tab.querySelector(".fcp-gm-results");
    if (!results) return;
    if (inPack) return fillRows(results, searchEntries(this.entries, this.packQuery, 200), "FCP.Gm.NoResults");
    const browse = tab.querySelector(".fcp-gm-browse");
    const query = this.query.trim();
    const searching = query.length >= MIN_QUERY;
    results.hidden = !searching;
    if (browse) browse.hidden = searching;
    if (searching) fillRows(results, searchEntries(this.#all(), query, 100), "FCP.Gm.NoResults");
  }

  openPack(packId) {
    this.packId = packId;
    this.packQuery = "";
    this.#toTop();
  }

  closePack() {
    this.packId = null;
    this.#toTop();
  }

  /** The list of compendia and the entries of one are two lists: each starts from its top. */
  #toTop() {
    this.docs.listTop = 0;
    this.docs.moved = true;
    this.app.markDirty("packs");
  }

  /** Something in a compendium changed: the search list is rebuilt at the next search. */
  onPackChange() {
    this.#everything = null;
  }
}

/* -------------------------------------------- */
/*  Users                                        */
/* -------------------------------------------- */

export class GmUsers {
  constructor(app) {
    this.app = app;
    this.userId = null;
    /** What is typed in the password field, kept across redraws. */
    this.draft = "";
    /** The password just set, shown until the GM leaves the user: Foundry never shows it again. */
    this.issued = null;
  }

  get user() {
    return this.userId ? game.users.get(this.userId) ?? null : null;
  }

  #role(user) {
    return t(`FCP.Gm.Role.${roleKey(user.role)}`);
  }

  #color(user) {
    return user.color?.css ?? String(user.color ?? "");
  }

  prepare() {
    const user = this.user;
    if (!user) {
      this.userId = null;
      return {
        list: game.users.contents
          .sort((a, b) => (Number(b.active) - Number(a.active)) || a.name.localeCompare(b.name))
          .map(u => ({
            id: u.id,
            name: u.name,
            color: this.#color(u),
            role: this.#role(u),
            active: u.active,
            self: u.id === game.user.id,
            character: u.character?.name ?? ""
          }))
      };
    }
    const characters = game.actors.filter(a => a.type === "character").sort((a, b) => a.name.localeCompare(b.name));
    return {
      user: {
        id: user.id,
        name: user.name,
        color: this.#color(user),
        role: this.#role(user),
        active: user.active,
        self: user.id === game.user.id,
        // An assistant cannot touch a Gamemaster's account: say so instead of failing at the tap.
        canEdit: user.canUserModify?.(game.user, "update", { password: "" }) ?? game.user.isGM,
        characters: characters.map(a => ({ id: a.id, name: a.name, selected: a.id === user.character?.id })),
        owned: ownedBy(game.actors.contents, user.id)
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(a => ({ uuid: a.uuid, name: a.name, img: a.img })),
        draft: this.draft,
        issued: this.issued?.userId === user.id ? this.issued.password : null
      }
    };
  }

  onRender(root) {
    const tab = root.querySelector(".fcp-tab[data-tab=users]");
    if (!tab) return;
    const field = tab.querySelector("input[name=gmPassword]");
    if (field && !field.dataset.bound) {
      field.dataset.bound = "1";
      field.addEventListener("input", () => { this.draft = field.value; });
    }
    const select = tab.querySelector("select[name=gmCharacter]");
    if (select && !select.dataset.bound) {
      select.dataset.bound = "1";
      select.addEventListener("change", () => this.#setCharacter(select.value || null));
    }
  }

  open(userId) {
    this.userId = userId;
    this.draft = "";
    this.issued = null;
    this.app.markDirty("users");
  }

  close() {
    this.open(null);
  }

  /** A password easy to read out loud across the table, put in the field: nothing changes until «Set». */
  suggest() {
    this.draft = newPassword(8);
    const field = this.app.element?.querySelector("input[name=gmPassword]");
    if (field) field.value = this.draft;
  }

  async #setCharacter(actorId) {
    const user = this.user;
    if (!user) return;
    try {
      await user.update({ character: actorId });
      ui.notifications.info(game.i18n.format(actorId ? "FCP.Gm.User.CharacterSet" : "FCP.Gm.User.CharacterCleared", {
        user: user.name, name: game.actors.get(actorId)?.name ?? ""
      }));
    } catch (err) {
      warn("could not assign the character", err);
      ui.notifications.error(String(err.message ?? err));
    }
    this.app.markDirty("users");
  }

  /**
   * Foundry keeps passwords hashed: nobody can read one, the GM included. A forgotten password is replaced.
   * An empty one takes the password away (the account opens with the name alone).
   */
  async setPassword(password) {
    const user = this.user;
    if (!user) return;
    password = String(password ?? "").trim();
    const name = foundry.utils.escapeHTML(user.name);
    const lines = [game.i18n.format(password ? "FCP.Gm.User.ConfirmSet" : "FCP.Gm.User.ConfirmClear", { name })];
    if (user.active) lines.push(`<strong>${game.i18n.format(user.id === game.user.id ? "FCP.Gm.User.ConfirmSelf" : "FCP.Gm.User.ConfirmActive", { name })}</strong>`);
    const ok = await DialogV2.confirm({
      window: { title: t("FCP.Gm.User.Password") },
      content: lines.map(l => `<p>${l}</p>`).join(""),
      rejectClose: false
    });
    if (!ok) return;
    try {
      // A hook can refuse the update without an error: then the password shown would not be the real one.
      if (!(await user.update({ password }))) throw new Error(t("FCP.Gm.User.Refused"));
    } catch (err) {
      warn("could not change the password", err);
      ui.notifications.error(game.i18n.format("FCP.Gm.User.Failed", { name: user.name, message: String(err.message ?? err) }));
      return;
    }
    this.draft = "";
    this.issued = password ? { userId: user.id, password } : null;
    ui.notifications.info(game.i18n.format(password ? "FCP.Gm.User.Changed" : "FCP.Gm.User.Cleared", { name: user.name }));
    this.app.markDirty("users");
  }

  /** Someone logged in or out, an account was created, renamed, given a character. */
  onUserChange() {
    this.app.markDirty("users");
  }
}
