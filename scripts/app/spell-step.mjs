/**
 * Class spells, Baldur's Gate 3 style (dnd5e 2024).
 *
 * The 2024 classes in dnd5e have no "choose spells" step in their advancement, so after a level up a caster is left
 * with the whole compendium and no idea how many spells they get. This window shows one class's own list, grouped by
 * level up to the highest slot the character can cast, with counters that come from the class itself: cantrips known
 * (scale value) and prepared spells (the class's preparation max). Tapping a spell learns or prepares it; nothing
 * changes on the actor until "Confirm".
 *
 * Wizards keep a spellbook: a spell is first copied into the book, then prepared from it (tap cycles new → book →
 * prepared). Everyone else prepares straight from the class list. Always-prepared spells (subclass, feats) are shown
 * but locked and do not count, as on the sheet.
 *
 * Features with picks of their own (Pact of the Tome, Mystic Arcanum…) get a tab each: see spell-rules.mjs.
 *
 * It opens by itself when a level up of a caster class ends (any client: phone or desktop), from the companion's
 * spellbook, and from the desktop character sheet's header menu.
 */
import { MODULE_ID, log } from "../constants.mjs";
import { vesti } from "../scheda-tavolo/tema.mjs";
import { bookAfterLevelDown, bookAfterLevelUp, bookSize, bookTarget, cantripsInScale, hasSavant, outsideSource, twinSource } from "./spell-book.mjs";
import { asPoolSpell, needsFix, newlyOver, poolOf, slotFor, spellFeatures, spellPools } from "./spell-rules.mjs";

const t = key => game.i18n.localize(key);
const f = (key, data) => game.i18n.format(key, data);
const escape = s => foundry.utils.escapeHTML(String(s ?? ""));
const fold = s => String(s ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/* ---------------- Rules data ---------------- */

/**
 * Third casters (2024) cast from another class's list and have no list of their own.
 * Their cantrips are a scale value only on some versions of the class data: these are the book's numbers.
 */
const THIRD_CASTERS = {
  "eldritch-knight": { list: "wizard", cantrips: { 3: 2, 10: 3 } },
  // The 2024 Player's Handbook calls it "trickster"; the long form covers compendiums that spell it out.
  trickster: { list: "wizard", cantrips: { 3: 2, 10: 3 } },
  "arcane-trickster": { list: "wizard", cantrips: { 3: 2, 10: 3 } }
};

/** Highest spell level a class reaches on its own (2024 tables), for multiclass characters. */
const OWN_MAX_LEVEL = {
  full: level => Math.min(9, Math.ceil(level / 2)),
  half: level => Math.min(5, Math.ceil(level / 4)),
  artificer: level => Math.min(5, Math.ceil(level / 4)),
  third: level => byLevel({ 3: 1, 7: 2, 13: 3, 19: 4 }, level) ?? 0
};

/** A class casts when it or its subclass has a spellcasting progression. */
export function isCaster(cls) {
  return [cls, cls?.subclass].some(i => i && (i.system.spellcasting?.progression ?? "none") !== "none");
}

/**
 * Spellcasting classes of an actor, each with the list it draws from and its counters.
 * The class's own list comes first: a subclass list (domain, oath, patron) is a bonus list of always-prepared spells,
 * not the one to choose from.
 */
export function spellSources(actor) {
  const lists = globalThis.dnd5e?.registry?.spellLists;
  if (!lists || actor?.type !== "character") return [];
  const out = [];
  const multiclass = Object.values(actor.classes ?? {}).filter(isCaster).length > 1;
  for (const cls of Object.values(actor.classes ?? {})) {
    const sub = cls.subclass;
    const caster = [sub, cls].find(i => i && (i.system.spellcasting?.progression ?? "none") !== "none");
    if (!caster) continue;
    const third = THIRD_CASTERS[sub?.identifier];
    const found = lists.forType("class", cls.identifier) ?? (third && lists.forType("class", third.list));
    if (!found) continue;
    const pact = caster.system.spellcasting?.type === "pact";
    // The slot table is the whole character's: a Wizard 1 / Cleric 5 has 3rd-level slots but learns 1st-level wizard spells.
    let maxLevel = maxSpellLevel(actor, pact);
    const own = OWN_MAX_LEVEL[caster.system.spellcasting?.progression];
    if (multiclass && !pact && own) maxLevel = Math.min(maxLevel, own(cls.system.levels));
    out.push({
      cls, sub, caster, list: found, pact,
      book: cls.identifier === "wizard",
      // Spells are tied to their class by sourceItem; third casters' spells may point at the subclass.
      tags: new Set([`class:${cls.identifier}`, sub && `subclass:${sub.identifier}`].filter(Boolean)),
      cantrips: cantripsKnown(actor, cls, sub) ?? byLevel(third?.cantrips, cls.system.levels),
      // 0 means the class has no preparation formula (a translated class may have lost it): no limit, not "none".
      prepared: (caster.system.spellcasting?.preparation?.max ?? 0) > 0 ? caster.system.spellcasting.preparation.max : null,
      maxLevel
    });
  }
  return out;
}

/** "Cantrips known" from the first of the two scales that has it. */
function cantripsKnown(actor, cls, sub) {
  for (const id of [sub?.identifier, cls.identifier]) {
    const value = cantripsInScale(id && actor.system.scale?.[id]);
    if (value != null) return value;
  }
  return null;
}

/** Value of a { level: value } table at a class level, as a scale value reads (last step at or below it). */
function byLevel(table, level) {
  if (!table) return null;
  const steps = Object.keys(table).map(Number).filter(l => l <= level);
  return steps.length ? table[Math.max(...steps)] : null;
}

/** Highest spell level the actor can cast right now from this kind of slots (pact or leveled). */
function maxSpellLevel(actor, pact) {
  const spells = actor.system.spells ?? {};
  if (pact) return spells.pact?.max ? (spells.pact.level ?? 1) : 0;
  for (let lvl = 9; lvl >= 1; lvl--) if (spells[`spell${lvl}`]?.max) return lvl;
  return 0;
}

/** Same spell, whether it came from the Italian or the English compendium: the identifier is shared. */
const spellKey = doc => doc.system?.identifier || fold(doc.name);

/**
 * Not an always-prepared spell by its own data: Spell Mastery and Signature Spells mark a book spell as always prepared
 * with an enchantment, and it stays in the book.
 */
const isBookSpell = item => (item._source?.system?.prepared ?? item.system.prepared) !== 2 && !item.flags?.[MODULE_ID]?.pool;

/** Spells in the wizard's book, counted as the window does: a double or another class's untagged spell is not one. */
async function inBook(actor, source) {
  const step = new SpellStep(actor, source);
  await step.load();
  return step.counts().book;
}

/* ---------------- Window ---------------- */

let current = null;

/** Open the class spells window for one class of the actor (the first caster class when omitted). */
export async function openSpellStep(actor, classId) {
  if (!hasAllSources(actor, classId)) ui.notifications.info(t("FCP.Spells.Waiting"));
  const sources = await waitForSources(actor, classId);
  const source = sources.find(s => s.cls.id === classId) ?? (classId ? null : sources[0]);
  if (!source) {
    ui.notifications.info(t("FCP.Spells.NoCaster"));
    return null;
  }
  current?.close();
  current = new SpellStep(actor, source);
  return current.open();
}

/** Classes already waited for in vain (homebrew without a list): do not poll again on every sheet render. */
const missing = new Set();

/** Whether the lists of the wanted class (or of every casting class) are already there. */
function hasAllSources(actor, classId = null) {
  const found = new Set(spellSources(actor).map(s => s.cls.id));
  const wanted = classId ? [classId] : Object.values(actor?.classes ?? {}).filter(isCaster).map(c => c.id);
  return wanted.every(id => found.has(id) || missing.has(`${actor.id}.${id}`));
}

/**
 * dnd5e fills the spell list registry after "ready", page by page, and on this world it never reports itself ready
 * (`dnd5e.registry.ready` stays pending), so wait for the lists themselves: a few seconds at most after a page load.
 * A multiclass caster waits for every class's list (or the one asked for), not just the first that shows up.
 */
async function waitForSources(actor, classId = null) {
  for (let i = 0; !hasAllSources(actor, classId) && i < 40; i++) {
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  const sources = spellSources(actor);
  const found = new Set(sources.map(s => s.cls.id));
  for (const cls of Object.values(actor?.classes ?? {})) {
    if (isCaster(cls) && !found.has(cls.id)) missing.add(`${actor.id}.${cls.id}`);
  }
  return sources;
}

class SpellStep {
  constructor(actor, source) {
    this.actor = actor;
    this.source = source;
    this.root = null;
    this.rows = [];
    this.query = "";
    this.pools = spellPools(actor, source.cls.identifier, source.cls.system.levels, source.maxLevel);
    this.features = spellFeatures(actor, source.cls.identifier);
    /** The tab on screen: null for the class, or a pool. */
    this.tab = null;
    /** How many spells the book should hold, when the player says some were copied in addition. */
    this.bookGoal = null;
  }

  /* ----- Data ----- */

  /** The spells of some class lists, each once: { uuid, name, img, system, list }. The first list wins. */
  async #entries(ids) {
    const registry = globalThis.dnd5e.registry.spellLists;
    const own = this.source.list;
    const find = id => id === null ? own : registry.forType(...(id.includes(":") ? id.split(":") : ["class", id]));
    // Right after a page load the other classes' lists may still be on their way.
    for (let i = 0; ids.some(id => !find(id)) && i < 20; i++) await new Promise(resolve => setTimeout(resolve, 500));
    const out = new Map();
    const indexes = new Map();
    for (const id of ids) {
      const list = find(id);
      if (!list) continue;
      for (const e of list.indexes) {
        // Level and school are not in the list's index: read them from each pack's index.
        const pack = game.packs.get(e.pack);
        if (!pack) continue;
        if (!indexes.has(pack)) indexes.set(pack, await pack.getIndex({ fields: ["system.level", "system.school", "system.identifier", "system.properties"] }));
        const index = indexes.get(pack);
        const full = index.get(e._id);
        const key = full && spellKey(full);
        if (full && !out.has(key)) out.set(key, { ...full, uuid: e.uuid, list });
      }
    }
    return [...out.values()];
  }

  async load() {
    const { maxLevel } = this.source;
    const extra = this.features.filter(f => f.rule.extend).flatMap(f => f.rule.lists);
    const entries = await this.#entries([null, ...extra]);

    const owned = new Map();
    // Spells from before sourceItem (old or imported sheets) are matched by name/identifier or compendium source,
    // so a spell the character has is never offered again (choosing it made a second copy).
    const loose = new Map();
    // Granted by an advancement: kept apart, or the subclass's copy of a spell would hide the one the player picked.
    const given = new Map();
    // Picks of a feature the character no longer has (an invocation swapped, a level taken back): dnd5e leaves them.
    const orphans = [];
    const bySource = new Map();
    // Always ready thanks to a feat or the species: not counted, but said on the row, so nobody spends a pick on it.
    const elsewhere = new Map();
    const pooled = new Map(this.pools.map(p => [p, new Map()]));
    const poolEntries = new Map();
    for (const p of this.pools) poolEntries.set(p, await this.#entries(p.lists));
    // A land's spells added by hand before this window knew them: always prepared, or not on the class's own list.
    const ownKeys = new Set(entries.filter(e => e.list === this.source.list).map(spellKey));
    const handPicked = item => item.flags?.[MODULE_ID]?.pool || item.flags?.dnd5e?.advancementOrigin || item.flags?.dnd5e?.cachedFor
      || !this.source.tags.has(item.system.sourceItem) || (item.system.prepared !== 2 && ownKeys.has(spellKey(item))) ? null
      : this.pools.find(p => p.sets && poolEntries.get(p).some(e => spellKey(e) === spellKey(item)));
    for (const item of this.actor.items) {
      if (item.type !== "spell") continue;
      const pool = poolOf(this.pools, item, MODULE_ID) ?? handPicked(item);
      if (pool) {
        pooled.get(pool).set(spellKey(item), item);
        continue;
      }
      const outside = outsideSource(this.actor, item);
      if (outside) {
        if ((item.system.prepared === 2 || item.system.level === 0) && !item.flags?.dnd5e?.cachedFor) elsewhere.set(spellKey(item), outside.name ?? "");
        continue;
      }
      const tagged = this.source.tags.has(item.system.sourceItem);
      if (item.flags?.[MODULE_ID]?.pool) {
        if (tagged) orphans.push(item);
        continue;
      }
      if (item.flags?.dnd5e?.advancementOrigin) {
        if (tagged || !item.system.sourceItem) given.set(spellKey(item), item);
      } else if (tagged) owned.set(spellKey(item), item);
      else if (!item.system.sourceItem) {
        loose.set(spellKey(item), item);
        const from = item._stats?.compendiumSource;
        if (from) bySource.set(from, item);
      }
    }

    const seen = new Set();
    this.rows = [];
    for (const e of entries) {
      const key = spellKey(e);
      const level = e.system?.level ?? 0;
      if (seen.has(key)) continue;
      const item = owned.get(key) ?? bySource.get(e.uuid) ?? loose.get(key) ?? given.get(key);
      // Spells above the castable level stay hidden, unless the character already has them.
      if (level > maxLevel && !item) continue;
      // Magical Secrets opens the other lists to prepared spells, not to cantrips.
      if (e.list !== this.source.list && level === 0 && !item) continue;
      seen.add(key);
      this.rows.push(this.#row(e.uuid, e.name, e.img, level, e.system?.school, item, e.system?.identifier));
      const row = this.rows.at(-1);
      if (!item && elsewhere.has(key)) row.elsewhere = elsewhere.get(key);
      if (e.list !== this.source.list) row.list = e.list.name;
    }
    // Class spells on the sheet that are not on the list (another book, a homebrew): shown, never touched.
    const shown = new Set(this.rows.map(r => r.item));
    const sheetRow = item => this.#row(item.uuid, item.name, item.img, item.system.level ?? 0, item.system.school, item, item.system.identifier);
    for (const [key, item] of owned) if (!seen.has(key)) this.rows.push({ ...sheetRow(item), locked: true });
    // A granted copy next to the player's own gets its row too, locked and outside the numbers.
    for (const [key, item] of given) {
      if (shown.has(item) || (!seen.has(key) && !item.system.sourceItem)) continue;
      this.rows.push({ ...sheetRow(item), locked: true });
    }
    for (const item of orphans) this.rows.push({ ...sheetRow(item), from: "chosen", state: "chosen", locked: false, inBook: false, orphan: true });
    for (const [pool, had] of pooled) this.rows.push(...this.#poolRows(pool, poolEntries.get(pool), had, elsewhere));
    this.rows.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, game.i18n.lang));
  }

  /** Rows of a feature's own picks: chosen or not, nothing in between. */
  #poolRows(pool, entries, had, elsewhere) {
    const rows = [];
    const add = (e, item) => {
      const level = e.system?.level ?? 0;
      const row = this.#row(e.uuid, e.name, e.img, level, e.system?.school, item, e.system?.identifier);
      const slot = slotFor(pool, level, [...(e.system?.properties ?? [])].includes("ritual"));
      const state = item ? "chosen" : "none";
      rows.push(Object.assign(row, { pool, slot, from: state, state, locked: false, list: pool.lists.length > 1 ? e.list?.name : null, orphan: !!item && slot < 0,
        fix: !!item && slot >= 0 && needsFix(pool, item) }));
      if (!item && elsewhere.has(row.key)) row.elsewhere = elsewhere.get(row.key);
    };
    const seen = new Set();
    for (const e of entries) {
      const key = spellKey(e);
      const item = had.get(key);
      if (!item && slotFor(pool, e.system?.level ?? 0, [...(e.system?.properties ?? [])].includes("ritual")) < 0) continue;
      seen.add(key);
      add(e, item);
    }
    for (const [key, item] of had) if (!seen.has(key)) add(item, item);
    return rows;
  }

  #row(uuid, name, img, level, school, item, identifier) {
    const prepared = item?.system.prepared ?? 0;
    // Granted by an advancement (level up): forgetting it would delete an item the advancement still points at.
    const granted = !!item?.flags?.dnd5e?.advancementOrigin;
    // Always prepared first: a cantrip granted by the subclass is locked and does not count, like a leveled spell.
    // dnd5e grants some of them without marking them prepared (the illusionist's Minor Illusion).
    const state = !item ? "none" : prepared === 2 || (level === 0 && granted) ? "always" : level === 0 ? "known" : prepared ? "prepared" : "book";
    // The search also knows the English name, from the identifier ("faerie-fire" finds Luminescenza).
    const search = fold(`${name} ${String(identifier ?? "").replaceAll("-", " ")}`);
    const inBook = state === "always" && level > 0 && !granted && isBookSpell(item);
    return { key: identifier || fold(name), pool: null, inBook, uuid, name, img, level, school, item, search, from: state, state, locked: state === "always" || granted };
  }

  /* ----- Counters ----- */

  counts() {
    return this.#count("state");
  }

  /** The class's numbers, now ("state") or as they were on opening ("from"). */
  #count(when) {
    const rows = this.rows.filter(r => !r.pool);
    const cantrips = rows.filter(r => r.level === 0 && r[when] === "known").length;
    const prepared = rows.filter(r => r.level > 0 && r[when] === "prepared").length;
    const book = rows.filter(r => r.level > 0 && (r.inBook || ["book", "prepared"].includes(r[when]))).length;
    return { cantrips, prepared, book };
  }

  /** A pool's picks, slot by slot: [{ slot, n, before }]. */
  poolCounts(pool) {
    const n = (i, when) => this.rows.filter(r => r.pool === pool && r.slot === i && r[when] === "chosen").length;
    return pool.slots.map((slot, i) => ({ slot, n: n(i, "state"), before: n(i, "from") }));
  }

  slotLabel(slot) {
    if (slot.max === 0) return t("FCP.Spells.Cantrips");
    if (slot.ritual) return f("FCP.Spells.Slot.Rituals", { n: slot.max });
    return slot.min === slot.max ? f("FCP.Spells.Slot.Level", { n: slot.max }) : t("FCP.Spells.Slot.Any");
  }

  tooMany() {
    const c = this.counts();
    const b = this.#count("from");
    const l = this.limits();
    return newlyOver(c.cantrips, l.cantrips, b.cantrips) || newlyOver(c.prepared, l.prepared, b.prepared)
      || this.pools.some(p => this.poolCounts(p).some(({ slot, n, before }) => newlyOver(n, slot.count, before)));
  }

  limits() {
    const { cantrips, prepared, book, cls } = this.source;
    return { cantrips, prepared, book: book ? this.bookGoal ?? bookTarget(cls.system.levels, hasSavant(this.actor), this.#saved()) : null };
  }

  #saved() {
    return this.actor.getFlag(MODULE_ID, "spellbook")?.[this.source.cls.id];
  }

  /**
   * Spells copied on top of the level's (scrolls, other books). While picks are open nothing tells a copied spell from
   * a pick, so the player says it: each one more raises the number the book should reach, giving the pick back.
   */
  extras() {
    const rule = bookSize(this.source.cls.system.levels, hasSavant(this.actor));
    const { book } = this.limits();
    const n = this.counts().book;
    return { n: Math.max(book, n) - rule, less: book > Math.max(rule, n) };
  }

  setExtras(delta) {
    if (delta < 0 && !this.extras().less) return;
    this.bookGoal = delta > 0 ? Math.max(this.limits().book, this.counts().book) + 1 : this.limits().book - 1;
  }

  /** Choosing one of a set's spells takes its whole list and drops the others; dropping one drops them all. */
  pick(row, state) {
    row.state = state;
    if (!row.pool?.sets || row.orphan) return;
    for (const r of this.rows) {
      if (r.pool === row.pool && !r.orphan) r.state = state === "chosen" && r.list === row.list ? "chosen" : "none";
    }
  }

  /** Which way a tap moves a spell, or a reason it cannot. */
  next(row) {
    if (row.locked) return null;
    if (row.orphan) return { state: row.state === "chosen" ? "none" : "chosen" };
    // The same spell picked in two tabs would be a wasted pick. In the book it is only written down, not ready.
    if (["none", "book"].includes(row.state) && !row.pool?.sets) {
      const twin = this.rows.find(r => r !== row && r.pool !== row.pool && r.key === row.key && !["none", "book"].includes(r.state));
      if (twin) return { warn: f("FCP.Spells.Twin", { name: row.name, where: twin.pool?.name ?? this.source.cls.name }) };
    }
    if (row.pool) {
      if (row.state === "chosen") return { state: "none" };
      const c = this.poolCounts(row.pool)[row.slot];
      if (!c) return null;
      if (row.pool.sets) return { state: "chosen" };
      return c.n >= c.slot.count ? { warn: f("FCP.Spells.FullPool", { max: c.slot.count, what: this.slotLabel(c.slot) }) } : { state: "chosen" };
    }
    const c = this.counts();
    const l = this.limits();
    if (row.level === 0) {
      if (row.state === "known") return { state: "none" };
      if (l.cantrips != null && c.cantrips >= l.cantrips) return { warn: f("FCP.Spells.FullCantrips", { max: l.cantrips }) };
      return { state: "known" };
    }
    const fullPrepared = l.prepared != null && c.prepared >= l.prepared;
    if (!this.source.book) {
      // Unpreparing keeps a spell that was on the sheet (prepared 0, as the sheet does); a new one just goes away.
      if (row.state === "prepared") return { state: row.from === "none" ? "none" : "book" };
      if (fullPrepared) return { warn: f("FCP.Spells.FullPrepared", { max: l.prepared }) };
      return { state: "prepared" };
    }
    // Wizard: new → book → prepared → (back to the book, or out if it was copied just now).
    if (row.state === "none") return { state: "book" };
    if (row.state === "book") {
      if (fullPrepared) return row.from === "none" ? { state: "none" } : { warn: f("FCP.Spells.FullPrepared", { max: l.prepared }) };
      return { state: "prepared" };
    }
    return { state: row.from === "none" ? "none" : "book" };
  }

  changes() {
    return this.rows.filter(r => r.state !== r.from || (r.fix && r.state === "chosen"));
  }

  /* ----- Render ----- */

  async open() {
    const root = this.root = document.createElement("section");
    root.id = "fcp-picker";
    root.className = "fcp-ss";
    vesti(root, this.actor);
    root.innerHTML = `<p class="fcp-picker-loading">${escape(t("FCP.Picker.Loading"))}</p>`;
    document.body.append(root);
    try {
      await this.load();
    } catch (err) {
      console.error(`${MODULE_ID} | class spells failed to load`, err);
      if (this.root) ui.notifications.error(t("FCP.Spells.LoadError"));
      this.close();
      return null;
    }
    // Closed while loading (a second tap opened another one): nothing to draw.
    if (!this.root) return null;
    this.render();
    return this;
  }

  close() {
    this.root?.remove();
    this.root = null;
    if (current === this) current = null;
  }

  render() {
    const { cls, sub } = this.source;
    const clsName = sub && this.source.caster === sub ? `${cls.name} · ${sub.name}` : cls.name;
    this.root.innerHTML = `
      <header class="fcp-pk-head">
        <div class="fcp-pk-title">
          <span class="fcp-pk-kicker">${escape(f("FCP.Spells.Kicker", { cls: clsName, n: cls.system.levels }))}</span>
          <h2>${escape(this.actor.name)}</h2>
        </div>
        <nav class="fcp-ss-tabs"></nav>
        <div class="fcp-ss-counters"></div>
        <p class="fcp-ss-help"></p>
        <input type="search" class="fcp-pk-search" placeholder="${escape(t("FCP.Picker.Search"))}" autocomplete="off">
      </header>
      <div class="fcp-pk-list"></div>
      <footer class="fcp-pk-foot">
        <span class="fcp-pk-count"></span>
        <button type="button" data-cancel>${escape(t("FCP.Picker.Cancel"))}</button>
        <button type="button" class="fcp-primary" data-confirm>${escape(t("FCP.Picker.Confirm"))}</button>
      </footer>`;
    this.renderList();
    this.renderCounters();

    const root = this.root;
    root.querySelector(".fcp-pk-search").addEventListener("input", event => {
      this.query = event.target.value;
      this.renderList();
    });
    root.querySelector(".fcp-ss-tabs").addEventListener("click", event => {
      const i = event.target.closest("[data-tab]")?.dataset.tab;
      if (i === undefined) return;
      this.tab = this.pools[i] ?? null;
      this.renderList();
      this.renderCounters();
      this.root.querySelector(".fcp-pk-list").scrollTop = 0;
    });
    root.querySelector(".fcp-ss-counters").addEventListener("click", event => {
      const delta = Number(event.target.closest("[data-extra]")?.dataset.extra);
      if (!delta) return;
      this.setExtras(delta);
      this.renderCounters();
    });
    root.querySelector("[data-cancel]").addEventListener("click", () => this.close());
    root.querySelector("[data-confirm]").addEventListener("click", () => this.apply());
    root.querySelector(".fcp-pk-list").addEventListener("click", event => this.#onClick(event));
  }

  /** Tabs only when a feature has picks of its own, with how many are left; and the line of help of the open tab. */
  #renderTabs() {
    const tab = (i, pool, name, left) => `<button type="button" class="fcp-ss-tab${this.tab === pool ? " active" : ""}" data-tab="${i}"
      aria-pressed="${this.tab === pool}">${escape(name)}${left ? ` <b>${left}</b>` : ""}</button>`;
    const left = p => this.poolCounts(p).reduce((sum, { slot, n }) => sum + Math.max(0, slot.count - n), 0);
    this.root.querySelector(".fcp-ss-tabs").innerHTML = !this.pools.length ? ""
      : tab(-1, null, this.source.cls.name, 0) + this.pools.map((p, i) => tab(i, p, p.name, left(p))).join("");
    const savant = this.features.find(x => x.rule.savant);
    const help = this.tab ? [f(this.tab.sets ? "FCP.Spells.HelpSet" : this.tab.free ? "FCP.Spells.HelpFree" : "FCP.Spells.HelpPool", { name: this.tab.name })] : [
      t(this.source.book ? "FCP.Spells.HelpBook" : "FCP.Spells.Help"),
      savant && f("FCP.Spells.HelpSavant", { name: savant.item.name, school: CONFIG.DND5E.spellSchools?.[savant.rule.savant]?.label ?? "" }),
      ...this.features.filter(x => x.rule.extend).map(x => f("FCP.Spells.HelpExtend", { name: x.item.name }))
    ];
    this.root.querySelector(".fcp-ss-help").textContent = help.filter(Boolean).join(" ");
  }

  renderCounters() {
    this.#renderTabs();
    const c = this.counts();
    const l = this.limits();
    const chip = (label, n, max) => {
      const over = max != null && n > max;
      const left = max != null && n < max;
      const cls = over ? "over" : left ? "open" : "full";
      return `<span class="fcp-ss-chip ${cls}"><b>${n}${max != null ? `/${max}` : ""}</b> ${escape(label)}</span>`;
    };
    const chips = [];
    if (this.tab) for (const { slot, n } of this.poolCounts(this.tab)) chips.push(chip(this.slotLabel(slot), n, slot.count));
    else {
      if (l.cantrips != null || c.cantrips) chips.push(chip(t("FCP.Spells.Cantrips"), c.cantrips, l.cantrips));
      // More than the levels give is fine (copied from a scroll or another book): just the number, no limit to exceed.
      if (l.book != null) chips.push(chip(t("FCP.Spells.Book"), c.book, c.book > l.book ? null : l.book));
      if (l.prepared != null || c.prepared) chips.push(chip(t("FCP.Spells.Prepared"), c.prepared, l.prepared));
      if (l.book != null) {
        const extra = this.extras();
        chips.push(`<span class="fcp-ss-extra">${escape(f("FCP.Spells.Extra", { n: extra.n }))}
          <button type="button" data-extra="-1" aria-label="${escape(t("FCP.Spells.ExtraLess"))}" ${extra.less ? "" : "disabled"}>−</button>
          <button type="button" data-extra="1" aria-label="${escape(t("FCP.Spells.ExtraMore"))}">+</button></span>`);
      }
    }
    this.root.querySelector(".fcp-ss-counters").innerHTML = chips.join("");

    // Footer: what is still to choose, as in BG3 ("2 spells left to learn").
    const todo = [];
    if (l.cantrips != null && c.cantrips < l.cantrips) todo.push(l.cantrips - c.cantrips === 1 ? t("FCP.Spells.LeftCantrip") : f("FCP.Spells.LeftCantrips", { n: l.cantrips - c.cantrips }));
    if (l.book != null && c.book < l.book) todo.push(f("FCP.Spells.LeftBook", { n: l.book - c.book }));
    if (l.prepared != null && c.prepared < l.prepared) todo.push(f("FCP.Spells.LeftPrepared", { n: l.prepared - c.prepared }));
    for (const p of this.pools) {
      const left = this.poolCounts(p).reduce((sum, { slot, n }) => sum + Math.max(0, slot.count - n), 0);
      if (left) todo.push(f("FCP.Spells.LeftPool", { n: left, name: p.name }));
    }
    const n = this.changes().length;
    const text = todo.length ? todo.join(" · ") : t("FCP.Spells.AllChosen");
    this.root.querySelector(".fcp-pk-count").textContent = n ? `${text} — ${f("FCP.Spells.Changes", { n })}` : text;
    this.root.querySelector("[data-confirm]").disabled = (!n && this.bookGoal == null) || this.tooMany();
  }

  /**
   * Two blocks, as BG3 keeps known spells apart from the list: the character's spells first (what they had plus
   * what they just picked, and what they are about to drop, crossed out), then everything still to choose.
   */
  renderList() {
    const q = fold(this.query);
    const rows = this.rows.filter(r => r.pool === this.tab && (!q || r.search.includes(q)));
    const mine = rows.filter(r => this.isMine(r));
    const rest = rows.filter(r => !this.isMine(r));
    const byLevel = list => {
      const groups = new Map();
      for (const r of list) {
        if (!groups.has(r.level)) groups.set(r.level, []);
        groups.get(r.level).push(r);
      }
      return [...groups].map(([lvl, g]) =>
        `<h4 class="fcp-pk-group">${escape(CONFIG.DND5E.spellLevels?.[lvl] ?? lvl)}</h4><ul>${g.map(r => this.rowHtml(r)).join("")}</ul>`
      ).join("");
    };
    const section = (key, list, empty) => `<section class="fcp-ss-section fcp-ss-${key}">
      <h3 class="fcp-ss-title">${escape(t(`FCP.Spells.Section.${key}`))}</h3>
      ${list.length ? byLevel(list) : `<p class="fcp-pk-empty">${escape(t(empty))}</p>`}
    </section>`;
    const el = this.root.querySelector(".fcp-pk-list");
    const scroll = el.scrollTop;
    el.innerHTML = section("Mine", mine, "FCP.Spells.NoneMine") + section("Choose", rest, "FCP.Picker.Empty");
    el.scrollTop = scroll;
  }

  isMine(r) {
    return r.from !== "none" || r.state !== "none";
  }

  rowHtml(r) {
    const school = CONFIG.DND5E.spellSchools?.[r.school]?.label;
    const changed = r.state !== r.from;
    const have = r.elsewhere == null ? null : r.elsewhere ? f("FCP.Spells.Elsewhere", { name: r.elsewhere }) : t("FCP.Spells.ElsewhereUnknown");
    const sub = [school, r.list, have, r.orphan && t("FCP.Spells.Orphan"),
      r.fix && r.state === "chosen" && t(r.pool.free ? "FCP.Spells.FixFree" : "FCP.Spells.FixPrepared")].filter(Boolean).join(" · ");
    return `<li class="fcp-pk-row fcp-ss-row is-${r.state}${changed ? " changed" : ""}${r.locked ? " locked" : ""}" data-uuid="${escape(r.uuid)}">
      <button type="button" class="fcp-pk-choose" data-pick ${r.locked ? "disabled" : ""}>
        <img src="${escape(r.img)}" alt="">
        <span class="fcp-pk-text">
          <span class="fcp-pk-name">${escape(r.name)}</span>
          ${sub ? `<span class="fcp-pk-sub">${escape(sub)}</span>` : ""}
        </span>
        <span class="fcp-ss-state">${escape(this.stateLabel(r))}</span>
      </button>
      <button type="button" class="fcp-pk-info" data-info aria-label="${escape(t("FCP.Picker.Details"))}">i</button>
      <div class="fcp-pk-desc" hidden></div>
    </li>`;
  }

  stateLabel(r) {
    const isNew = r.from === "none" && r.state !== "none";
    switch (r.state) {
      case "known": return t(isNew ? "FCP.Spells.State.NewKnown" : "FCP.Spells.State.Known");
      case "chosen": return t(isNew ? "FCP.Spells.State.NewKnown" : "FCP.Spells.State.Chosen");
      case "always": return t("FCP.Spells.State.Always");
      case "prepared": return t(isNew ? "FCP.Spells.State.NewPrepared" : "FCP.Spells.State.Prepared");
      case "book": return t(this.source.book ? (isNew ? "FCP.Spells.State.NewBook" : "FCP.Spells.State.Book") : "FCP.Spells.State.Unprepared");
      default: return r.from !== "none" ? t("FCP.Spells.State.Forget") : "";
    }
  }

  async #onClick(event) {
    const li = event.target.closest("[data-uuid]");
    if (!li) return;
    const row = this.rows.find(r => r.pool === this.tab && r.uuid === li.dataset.uuid);
    if (!row) return;
    if (event.target.closest("[data-info]")) return toggleDescription(li, row.item?.uuid ?? row.uuid);
    if (!event.target.closest("[data-pick]")) return;
    const step = this.next(row);
    if (!step) return;
    if (step.warn) return ui.notifications.warn(step.warn);
    const moved = this.isMine(row) !== this.isMine({ ...row, state: step.state });
    this.pick(row, step.state);
    // A spell picked or dropped changes block: redraw the list. Otherwise only the touched row changes,
    // so an open description stays open.
    if (moved || row.pool?.sets) {
      this.renderList();
      this.renderCounters();
      return;
    }
    // Only the touched row changes: re-rendering the whole list would jump the scroll.
    const desc = li.querySelector(".fcp-pk-desc");
    const tmp = document.createElement("template");
    tmp.innerHTML = this.rowHtml(row).trim();
    const fresh = tmp.content.firstElementChild;
    fresh.querySelector(".fcp-pk-desc").replaceWith(desc);
    li.replaceWith(fresh);
    this.renderCounters();
  }

  /* ----- Apply ----- */

  /**
   * Turn the choices into document changes, all at once: new spells created as the sheet would (tied to the class,
   * prepared or not), prepared switched in place, forgotten cantrips and spells removed.
   */
  async apply() {
    const button = this.root.querySelector("[data-confirm]");
    button.disabled = true;
    const update = [];
    const remove = [];
    const added = [];
    const method = this.source.pact ? "pact" : "spell";
    for (const r of this.changes()) {
      if (r.state === "none") {
        if (r.item) remove.push(r.item.id);
        continue;
      }
      if (r.fix) {
        const { system, flags } = asPoolSpell(r.item.toObject(), r.pool, { cls: this.source.cls.identifier, method, moduleId: MODULE_ID });
        const keys = ["method", "prepared", "sourceItem", ...(r.pool.free ? ["uses", "activities"] : [])];
        update.push({ _id: r.item.id, system: Object.fromEntries(keys.map(k => [k, system[k]])), flags: { [MODULE_ID]: flags[MODULE_ID] } });
        continue;
      }
      const prepared = r.state === "prepared" ? 1 : 0;
      if (r.item) update.push({ _id: r.item.id, "system.prepared": prepared });
      else added.push({ r, prepared });
    }
    try {
      const docs = await Promise.all(added.map(({ r }) => fromUuid(r.uuid)));
      const create = [];
      added.forEach(({ r, prepared }, i) => {
        if (!docs[i]) return;
        const item = game.items.fromCompendium(docs[i]);
        if (r.pool) {
          create.push(asPoolSpell(item, r.pool, { cls: this.source.cls.identifier, method, moduleId: MODULE_ID }));
          return;
        }
        // dnd5e 6: method and prepared drive the "prepared" counter; sourceItem ties the spell to its class.
        if (r.level > 0) {
          item.system.method = method;
          item.system.prepared = prepared;
        } else {
          // The compendium copy carries prepared 0, so dnd5e does not mark it: the desktop then listed it as unprepared.
          item.system.prepared = 1;
        }
        item.system.sourceItem = `class:${this.source.cls.identifier}`;
        create.push(item);
      });
      // New spells first, removals last: if a step fails the character may have one spell too many, never one too few.
      if (create.length) await this.actor.createEmbeddedDocuments("Item", create);
      if (update.length) await this.actor.updateEmbeddedDocuments("Item", update);
      if (remove.length) await this.actor.deleteEmbeddedDocuments("Item", remove);
      if (this.bookGoal != null) {
        const level = this.source.cls.system.levels;
        const saved = this.#saved();
        await this.actor.setFlag(MODULE_ID, "spellbook", { [this.source.cls.id]: { level, total: this.bookGoal, ahead: saved?.level === level ? saved.ahead ?? 0 : 0 } });
      }
    } catch (err) {
      console.error(`${MODULE_ID} | class spells failed to apply`, err);
      ui.notifications.error(t("FCP.Spells.ApplyError"));
      // Part of it may have gone through: show the sheet as it is now, so a retry starts from the truth.
      if (this.root) {
        await this.load().catch(() => null);
        if (this.root) this.render();
      }
      return;
    }
    ui.notifications.info(f("FCP.Spells.Done", { name: this.actor.name }));
    this.close();
  }
}

async function toggleDescription(li, uuid) {
  const box = li.querySelector(".fcp-pk-desc");
  if (!box.hidden) { box.hidden = true; return; }
  box.hidden = false;
  if (box.dataset.loaded) return;
  box.textContent = t("FCP.Picker.Loading");
  const doc = await fromUuid(uuid);
  const TE = foundry.applications.ux.TextEditor.implementation;
  box.innerHTML = doc ? await TE.enrichHTML(doc.system?.description?.value ?? "", { relativeTo: doc }) : "";
  box.dataset.loaded = "1";
}

/** The sheet's Spells tab writes "source • components" under each name: put the right feat there (see twinSource). */
function fixSources(actor, element) {
  for (const row of element.querySelectorAll('.tab[data-tab="spells"] [data-item-id]')) {
    const spell = actor.items.get(row.dataset.itemId);
    const source = spell?.type === "spell" && twinSource(actor, spell);
    const label = source && row.querySelector(".subtitle");
    if (!label) continue;
    const [shown, ...rest] = label.textContent.trim().split(" • ");
    if (source.others.includes(shown)) label.textContent = [source.name, ...rest].join(" • ");
  }
}

/* ---------------- Entry points ---------------- */

let installed = false;

/**
 * Opens by itself at the end of a level up of a caster class, and adds "Class spells" to the character sheet's
 * header menu. Every client: the level up may run on a desktop as well as on a phone.
 */
export function installSpellStep() {
  if (installed || game.system.id !== "dnd5e") return;
  installed = true;

  // Taking a level back under 3 removes the savant feature: remember whether it was there.
  const savantBefore = new WeakMap();
  Hooks.on("dnd5e.preAdvancementManagerComplete", manager => {
    if (manager.actor?.type === "character") savantBefore.set(manager, hasSavant(manager.actor));
  });

  Hooks.on("dnd5e.advancementManagerComplete", manager => {
    const actor = manager.actor;
    if (!actor?.isOwner || actor.type !== "character") return;
    // Only a class going up: its forward steps carry it (`step.class.item`, on the clone). Feats, backgrounds,
    // species, level downs and deleted classes have no such step and must not pop the window up.
    const clsId = manager.steps?.find(s => (s.type === "forward") && s.class?.item)?.class.item.id;
    const id = clsId && actor.items.get(clsId)?.type === "class" ? clsId : null;
    if (!id) return;
    // A level taken back ends with a forward step too (dnd5e sets the final level with it): only the book is noted.
    const lost = manager.steps.filter(s => s.type === "reverse" && s.class?.item?.id === id).map(s => s.class.level);
    if (lost.length) {
      const savant = savantBefore.get(manager) ?? hasSavant(actor);
      setTimeout(async () => {
        const source = spellSources(actor).find(s => s.cls.id === id);
        if (!source?.book) return;
        const saved = actor.getFlag(MODULE_ID, "spellbook")?.[id];
        const noted = bookAfterLevelDown(await inBook(actor, source), Math.max(...lost), source.cls.system.levels, savant, saved);
        await actor.setFlag(MODULE_ID, "spellbook", { [id]: noted });
      }, 250);
      return;
    }
    // Let the sheet settle on the new level (slots, scale values) before reading the counters.
    const from = Math.min(...manager.steps.filter(s => s.type === "forward" && s.class?.item?.id === id).map(s => s.class.level)) - 1;
    setTimeout(async () => {
      const source = spellSources(actor).find(s => s.cls.id === id);
      if (!source) return;
      if (source.book) {
        // Kept on the actor: closing the window and coming back later must not lose the picks of this level.
        const saved = bookAfterLevelUp(await inBook(actor, source), from, source.cls.system.levels, hasSavant(actor),
          actor.getFlag(MODULE_ID, "spellbook")?.[id]);
        await actor.setFlag(MODULE_ID, "spellbook", { [id]: saved });
      }
      openSpellStep(actor, id);
    }, 250);
  });

  // In the sheet's Spells tab, under each class's spellcasting card (the one showing "prepared 4/7"): where players
  // look for it. The lists may still be loading right after a page load, hence the wait.
  Hooks.on("renderCharacterActorSheet", async (sheet, element) => {
    const actor = sheet.actor;
    if (actor) fixSources(actor, element);
    if (!actor?.isOwner) return;
    const sources = await waitForSources(actor);
    const cards = [...element.querySelectorAll('.tab[data-tab="spells"] .spellcasting.card')];
    for (const s of sources) {
      const card = cards.length === 1 && sources.length === 1 ? cards[0]
        : cards.find(c => c.querySelector(".header h3")?.textContent.includes(s.cls.name));
      if (!card || card.querySelector(".fcp-ss-open")) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "fcp-ss-open";
      button.innerHTML = `<i class="fa-solid fa-book-sparkles"></i> ${escape(t("FCP.D5.AddSpells"))}`;
      button.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        openSpellStep(actor, s.cls.id);
      });
      card.append(button);
    }
  });

  Hooks.on("getHeaderControlsCharacterActorSheet", (sheet, controls) => {
    const actor = sheet.actor;
    if (!actor?.isOwner) return;
    const sources = spellSources(actor);
    for (const s of sources) {
      controls.push({
        icon: "fa-solid fa-book-sparkles",
        label: sources.length > 1 ? f("FCP.Spells.OpenClass", { cls: s.cls.name }) : t("FCP.Spells.Open"),
        action: `fcpClassSpells-${s.cls.id}`,
        onClick: () => openSpellStep(actor, s.cls.id)
      });
    }
  });
  log("class spells step installed");
}
