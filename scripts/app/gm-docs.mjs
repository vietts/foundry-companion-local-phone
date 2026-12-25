import { warn } from "../constants.mjs";
import { buildStatblock } from "./statblock.mjs";

/**
 * What the GM reads when a document is opened on the phone, from the world or from a compendium:
 * a creature as a stat block, an item as its card, a journal entry page by page, a table row by row.
 * Read only: changes are made on the player's sheet (for a character) or at the computer.
 */

const escape = text => foundry.utils.escapeHTML(String(text ?? ""));

function t(key, fallback) {
  if (!key) return fallback ?? "";
  return game.i18n.has(key) ? game.i18n.localize(key) : (fallback ?? key);
}

async function enrich(html, doc, rollData) {
  if (!html || typeof html !== "string") return "";
  const TextEditor = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
  try {
    return await TextEditor.enrichHTML(html, { relativeTo: doc, secrets: true, rollData });
  } catch (err) {
    warn("could not enrich a description", err);
    return html;
  }
}

/** Where a document lives: the compendium's name, or the world. */
function sourceOf(doc) {
  const pack = doc.pack ? game.packs.get(doc.pack) : null;
  if (pack) return pack.metadata?.label ?? pack.title ?? doc.pack;
  return doc.parent?.name ?? t("FCP.Gm.World");
}

function typeLabel(doc) {
  const labels = CONFIG[doc.documentName]?.typeLabels ?? {};
  const own = doc.type && doc.type !== "base" ? t(labels[doc.type], "") : "";
  return own || t(`DOCUMENT.${doc.documentName}`, doc.documentName);
}

/* -------------------------------------------- */
/*  Items                                        */
/* -------------------------------------------- */

/** dnd5e keeps what a card says in `labels`: casting time, range, damage... Only what is there is shown. */
function dnd5eFacts(item) {
  const l = item.labels ?? {};
  const text = v => (typeof v === "string" || typeof v === "number" ? String(v) : "");
  const damages = (l.damages ?? []).map(d => [d.formula, d.damageType ?? d.label].filter(Boolean).join(" ")).join(", ");
  const properties = Array.isArray(l.properties) ? l.properties.map(p => p?.label ?? "").filter(Boolean).join(", ") : "";
  return {
    chips: [text(l.level), text(l.school), text(l.components?.vsm)].filter(Boolean),
    facts: [
      ["FCP.Gm.Item.Activation", text(l.activation)],
      ["FCP.Gm.Item.Range", text(l.range)],
      ["FCP.Gm.Item.Target", text(l.target)],
      ["FCP.Gm.Item.Duration", text(l.concentrationDuration) || text(l.duration)],
      ["FCP.Gm.Item.Materials", text(l.materials)],
      ["FCP.Gm.Item.ToHit", text(l.toHit)],
      ["FCP.Gm.Item.Damage", damages],
      ["FCP.Gm.Item.Save", text(l.save)],
      ["FCP.Gm.Item.Armor", text(l.armor)],
      ["FCP.Gm.Item.Properties", properties]
    ].filter(([, value]) => value).map(([key, value]) => ({ label: t(key), value }))
  };
}

/** Daggerheart writes tags (tier, trait, burden) and labels (damage, range) on each item. */
function daggerheartFacts(item) {
  const call = name => {
    try {
      return item[name]?.() ?? item.system?.[name]?.() ?? [];
    } catch (err) {
      return [];
    }
  };
  const label = l => (typeof l === "string" ? l : l?.value ?? "");
  const chips = call("_getTags").map(tag => (typeof tag === "string" ? tag : tag?.label ?? "")).filter(Boolean);
  const labels = call("_getLabels").map(label).filter(Boolean);
  return { chips, facts: labels.length ? [{ label: t("FCP.Gm.Item.Details"), value: labels.join(" · ") }] : [] };
}

async function itemView(item) {
  let extra = { chips: [], facts: [] };
  try {
    if (game.system.id === "dnd5e") extra = dnd5eFacts(item);
    else if (game.system.id === "daggerheart") extra = daggerheartFacts(item);
  } catch (err) {
    warn("could not read the details of an item", err);
  }
  const raw = item.system?.description?.value ?? item.system?.description ?? "";
  const html = await enrich(typeof raw === "string" ? raw : "", item, item.getRollData?.());
  // Daggerheart: a card may carry more than one action, each with its own text.
  const actions = [];
  for (const action of Array.from(item.system?.actionsList ?? [])) {
    if (!action?.description || action.description === raw) continue;
    actions.push({ html: `<p><strong class="fcp-sb-name">${escape(action.name)}.</strong></p>${await enrich(action.description, item)}` });
  }
  return { chips: extra.chips, facts: extra.facts, html, actions };
}

/* -------------------------------------------- */
/*  Journal and tables                           */
/* -------------------------------------------- */

async function pageView(page) {
  if (page.type === "text") return { html: await enrich(page.text?.content ?? "", page) };
  if (page.type === "image" && page.src) return { html: `<img src="${escape(page.src)}" alt="">` };
  return { html: `<p class="fcp-empty">${escape(t("FCP.Notes.Unsupported"))}</p>` };
}

async function journalView(entry, pageId) {
  const pages = entry.pages.contents
    .filter(p => p.testUserPermission?.(game.user, "OBSERVER") ?? true)
    .sort((a, b) => a.sort - b.sort);
  const page = pages.find(p => p.id === pageId) ?? pages[0] ?? null;
  return {
    pages: pages.map(p => ({ id: p.id, name: p.name, active: p.id === page?.id })),
    multiple: pages.length > 1,
    page: page ? await pageView(page) : null
  };
}

async function tableView(table) {
  const rows = [];
  for (const r of table.results.contents.sort((a, b) => (a.range?.[0] ?? 0) - (b.range?.[0] ?? 0))) {
    const [low, high] = r.range ?? [];
    const text = [r.name, r.description ?? r.text].filter(Boolean).join(r.name && (r.description ?? r.text) ? ": " : "");
    rows.push({
      range: low === high || high === undefined ? String(low ?? "") : `${low}–${high}`,
      html: await enrich(text, table)
    });
  }
  return { formula: table.formula ?? "", description: await enrich(table.description ?? "", table), rows };
}

/* -------------------------------------------- */

/**
 * @param {foundry.abstract.Document} doc
 * @param {{pageId?: string|null, playable?: (actor: Actor) => boolean}} [options]
 *   `playable` says whether an actor of the world has a player's sheet the GM can open instead.
 */
export async function prepareDocView(doc, { pageId = null, playable = null } = {}) {
  // A page opened by its own link shows inside its entry, on that page.
  if (doc.documentName === "JournalEntryPage" && doc.parent) {
    pageId ??= doc.id;
    doc = doc.parent;
  }
  const view = {
    uuid: doc.uuid,
    name: doc.name,
    img: doc.img ?? null,
    type: typeLabel(doc),
    source: sourceOf(doc),
    kind: "other"
  };
  switch (doc.documentName) {
    case "Actor":
      view.kind = "statblock";
      view.block = await buildStatblock(doc);
      view.playableId = !doc.pack && playable?.(doc) ? doc.id : null;
      break;
    case "Item":
      view.kind = "item";
      view.item = await itemView(doc);
      break;
    case "JournalEntry":
      view.kind = "journal";
      view.journal = await journalView(doc, pageId);
      view.img = null;
      break;
    case "RollTable":
      view.kind = "table";
      view.table = await tableView(doc);
      break;
  }
  return view;
}

/**
 * The documents opened one after the other inside a tab: a link in a stat block opens the spell, «back» returns
 * to the creature. Each tab that shows documents keeps its own.
 */
export class DocStack {
  constructor(app, part) {
    this.app = app;
    this.part = part;
    /** @type {{uuid: string, pageId: string|null}[]} */
    this.stack = [];
  }

  get current() {
    return this.stack.at(-1) ?? null;
  }

  open(uuid) {
    if (!uuid || this.current?.uuid === uuid) return;
    // Leaving the list for a document: «back» puts the list where it was, not at its top.
    if (!this.stack.length) this.listTop = this.app.element?.querySelector(`.fcp-tab[data-tab=${this.part}]`)?.scrollTop ?? 0;
    this.stack.push({ uuid, pageId: null });
    this.#changed();
  }

  back() {
    this.stack.pop();
    this.#changed();
  }

  clear() {
    this.stack = [];
  }

  showPage(pageId) {
    if (this.current) this.current.pageId = pageId;
    this.#changed();
  }

  /** A new document starts from its top, not from where the previous one was scrolled to. */
  #changed() {
    this.moved = true;
    this.app.markDirty(this.part);
  }

  /** After a redraw: a document just opened starts from its top, the list comes back where it was left. */
  placeScroll(tab) {
    if (!this.moved) return;
    this.moved = false;
    tab.scrollTop = this.current ? 0 : this.listTop ?? 0;
  }

  /** The view of the document on top, or null when there is none (or it is gone: then the one before it). */
  async prepare(options) {
    while (this.current) {
      let doc = null;
      try {
        doc = await fromUuid(this.current.uuid);
      } catch (err) {
        warn("could not open a document", this.current.uuid, err);
      }
      if (doc) return { ...(await prepareDocView(doc, { ...options, pageId: this.current.pageId })), nested: this.stack.length > 1 };
      this.stack.pop();
    }
    return null;
  }

  /** Whether a change to `doc` (or to something inside it) touches what is on screen. */
  shows(doc) {
    const uuid = this.current?.uuid;
    return !!uuid && !!doc?.uuid && (uuid === doc.uuid || uuid.startsWith(`${doc.uuid}.`) || doc.uuid.startsWith(`${uuid}.`));
  }
}
