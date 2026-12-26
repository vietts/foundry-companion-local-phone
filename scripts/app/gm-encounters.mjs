import { warn } from "../constants.mjs";
import { activeEncounter, normalizePlan, pcRow, planView, repeats, searchMonsters } from "./encounter-data.mjs";
import { pickEncounterModule } from "./encounter-modules.mjs";

/**
 * The GM's Encounters tab: the «Calcolo incontri» module (calcolo-incontri), or its public edition «Encounter
 * Planner (D&D 5e)» (dnd5e-encounter-planner), from the phone. Which one, and how the Italian plan and engine of
 * the first are read, is in encounter-modules.mjs; here everything has the planner's English names.
 *
 * It is the same plan as the planner's window on the laptop: read from that module's world setting at every draw,
 * written back at every change, and counted with that module's own engine. So an encounter prepared on the sofa
 * is there at the table. What does not come along is «In scena»: placing tokens needs the canvas.
 *
 * The planner keeps its window's glue private (it offers `api.engine` only), so the party, the monster sources
 * and «Create encounter» are repeated here exactly as its window does them.
 */

/** The public module's id: kept for who imports it. Which module is in use is `GmEncounters#kind`. */
export const PLANNER_ID = "dnd5e-encounter-planner";
const ICON = "icons/svg/mystery-man.svg";
const CR_CHOICES = ["0", "1/8", "1/4", "1/2", ...Array.from({ length: 30 }, (_, k) => String(k + 1))];
const { DialogV2 } = foundry.applications.api;

const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const fmt = n => Math.round(n).toLocaleString(game.i18n.lang);
/** First image usable in an <img>: no empty values, no wildcard (random) token paths. */
const image = (...src) => src.find(x => typeof x === "string" && x && !x.includes("*")) ?? ICON;

export class GmEncounters {
  constructor(app) {
    this.app = app;
    /** Id of the encounter monsters are being added to: the search is on screen. */
    this.adding = null;
    this.query = "";
    this.cr = "";
    this.partyOpen = false;
    /** «How many times in a row», by encounter id: asked on purpose, forgotten at the next change. */
    this.repeats = {};
  }

  #index = null;
  #indexing = null;
  #writes = Promise.resolve();

  /** The tab exists where the planner can: a dnd5e world. */
  static get offered() {
    return game.system.id === "dnd5e";
  }

  /** Which of the two modules this world has: «Calcolo incontri» or its public edition (see encounter-modules.mjs). */
  get kind() {
    return pickEncounterModule(id => game.modules.get(id));
  }

  get module() {
    const kind = this.kind;
    return kind ? game.modules.get(kind.id) ?? null : null;
  }

  /** The module's own engine, with the planner's names whichever module it is. Built once per module api. */
  get engine() {
    const module = this.module;
    if (!module?.active || !module.api) return null;
    if (this.#engineOf !== module.api) {
      this.#engineOf = module.api;
      this.#engine = this.kind.engine(module.api);
    }
    return this.#engine;
  }

  #engineOf = null;
  #engine = null;

  /* -------------------------------------------- */
  /*  The plan                                     */
  /* -------------------------------------------- */

  #newEncounter(n, id = foundry.utils.randomID()) {
    return { id, name: t("FCP.EP.Encounter.Default", { n }), monsters: [], shortRest: false };
  }

  /** An empty plan shows one empty encounter, not saved until it is touched: its id must not change at every draw. */
  #firstId = foundry.utils.randomID();

  /** A copy of the plan as it is saved now: the laptop may have changed it since the last draw. */
  #plan() {
    let raw = null;
    try {
      const kind = this.kind;
      raw = kind.read(foundry.utils.deepClone(game.settings.get(kind.id, kind.plan)));
    } catch (err) {
      warn("could not read the encounter plan", err);
    }
    const plan = normalizePlan(raw && typeof raw === "object" ? raw : null);
    if (!plan.encounters.length) plan.encounters.push(this.#newEncounter(1, this.#firstId));
    return plan;
  }

  /** Read, change, write: one change at a time, each on the plan the one before left. */
  #change(fn) {
    const run = this.#writes.then(async () => {
      const plan = this.#plan();
      if ((await fn(plan)) === false) return;
      const kind = this.kind;
      await game.settings.set(kind.id, kind.plan, kind.write(plan));
    });
    this.#writes = run.catch(err => {
      warn("could not save the encounter plan", err);
      ui.notifications.error(t("FCP.Gm.Enc.Failed", { message: String(err?.message ?? err) }));
    });
    return this.#writes.then(() => this.app.markDirty("encounters"));
  }

  /* -------------------------------------------- */
  /*  Party and monsters                           */
  /* -------------------------------------------- */

  /** dnd5e's primary party, else the first group with members, else the characters players own. */
  #party() {
    const party = game.actors.party
      ?? game.actors.find(a => a.type === "group" && (a.system?.members?.length ?? a.system?.members?.size));
    let actors = [];
    if (party) actors = [...(party.system?.members ?? [])].map(m => m.actor ?? m).filter(a => a?.type === "character");
    if (!actors.length) actors = game.actors.filter(a => a.type === "character" && a.hasPlayerOwner);
    return { party: party ?? null, actors };
  }

  #pcs(plan) {
    const E = this.engine;
    const { party, actors } = this.#party();
    return { party, pcs: actors.map(a => pcRow(a, plan.overrides[a.id], plan.opts.fullHp, E)) };
  }

  #defaultSource() {
    let legacy = false;
    try {
      legacy = game.settings.get("dnd5e", "rulesVersion") === "legacy";
    } catch (err) { /* older dnd5e: no such setting */ }
    return legacy ? "dnd5e.monsters" : "dnd5e.actors24";
  }

  /** The compendia chosen in the planner's settings, else the SRD monsters of the world's rules. */
  #sources() {
    let chosen = [];
    try {
      const kind = this.kind;
      chosen = kind.sourceIds(game.settings.get(kind.id, kind.sources)).filter(id => game.packs.get(id));
    } catch (err) { /* setting not registered yet */ }
    const ids = chosen.length ? chosen : [this.#defaultSource()];
    return ids.map(id => game.packs.get(id)).filter(Boolean);
  }

  /** Monsters of the chosen compendia, then the world's own NPCs (the ones that are not copies of those). */
  async #monsters() {
    if (this.#index) return this.#index;
    this.#indexing ??= (async () => {
      const E = this.engine;
      const entries = [];
      const packs = this.#sources();
      const fromSources = uuid => packs.some(p => String(uuid ?? "").startsWith(`Compendium.${p.collection}.`));
      for (const pack of packs) {
        try {
          const index = await pack.getIndex({ fields: ["type", "system.details.cr"] });
          for (const e of index) {
            if (e.type !== "npc") continue;
            entries.push({
              uuid: e.uuid ?? pack.getUuid(e._id), name: e.name, cr: E.crNumber(foundry.utils.getProperty(e, "system.details.cr")),
              source: pack.title ?? pack.metadata?.label ?? "", img: image(e.img)
            });
          }
        } catch (err) {
          warn("could not read a monster compendium", pack.collection, err);
        }
      }
      for (const a of game.actors.filter(a => a.type === "npc" && !fromSources(a._stats?.compendiumSource))) {
        entries.push({
          uuid: a.uuid, name: a.name, cr: E.crNumber(a.system?.details?.cr), source: t("FCP.EP.Search.World"), world: true,
          img: image(a.img, a.prototypeToken?.texture?.src)
        });
      }
      entries.sort((a, b) => (!!a.world - !!b.world) || a.name.localeCompare(b.name, game.i18n.lang));
      this.#index = entries;
      this.#indexing = null;
      return entries;
    })();
    return this.#indexing;
  }

  async #monsterData(uuid) {
    const doc = await fromUuid(uuid);
    if (!doc || doc.documentName !== "Actor") return null;
    const s = doc.system ?? {};
    return {
      uuid, name: doc.name, img: image(doc.prototypeToken?.texture?.src, doc.img),
      cr: this.engine.crNumber(s.details?.cr) ?? 0,
      hp: Math.max(1, num(s.attributes?.hp?.max, 1)),
      ac: num(s.attributes?.ac?.value ?? s.attributes?.ac?.flat, 12),
      n: 1
    };
  }

  /* -------------------------------------------- */
  /*  Drawing                                      */
  /* -------------------------------------------- */

  prepare() {
    const E = this.engine;
    if (!E) return { missing: true, installed: !!this.module };
    const plan = this.#plan();
    const { party, pcs } = this.#pcs(plan);
    const adding = this.adding ? plan.encounters.find(e => e.id === this.adding) ?? null : null;
    if (!adding) this.adding = null;
    if (adding) {
      return {
        adding: { id: adding.id, name: adding.name },
        query: this.query,
        crChoices: CR_CHOICES.map(value => ({ value, selected: value === this.cr }))
      };
    }
    const view = planView(plan, pcs, E);
    const many = plan.encounters.length > 1;
    const fallen = view.fallenAt !== null && view.fallenAt !== undefined ? view.encounters[view.fallenAt] : null;
    return {
      party: {
        open: this.partyOpen,
        summary: t("FCP.EP.Party.Summary", { name: party?.name ?? t("FCP.EP.Party.PlayerCharacters"), count: view.playing.length, levels: view.levels.join(", ") || "—" }),
        thresholds: ["low", "moderate", "high"].map((key, i) => ({ key, label: t(`FCP.EP.Difficulty.${key}`), xp: fmt(view.thresholds[i]) })),
        empty: !pcs.length,
        pcs: pcs.map(p => {
          const own = plan.overrides[p.id] ?? {};
          const field = (key, step) => ({
            key, step, value: p[key], own: own[key] !== undefined && own[key] !== null,
            label: t(`FCP.EP.Party.${key.capitalize()}`), hint: t("FCP.EP.Party.EstimateHint", { value: p.estimate[key] })
          });
          return {
            id: p.id, name: p.name, img: image(p.img), out: plan.excluded.includes(p.id),
            line: t("FCP.Gm.Enc.PcLine", { level: p.level, hp: p.hpMax, ac: p.ac, hd: `${p.hitDice.n}×${p.hitDice.avg.toFixed(1)}` }),
            fields: [field("damage", 0.5), field("attack", 1), field("healing", 1)]
          };
        }),
        efficiency: plan.opts.efficiency, efficiencyPct: Math.round(plan.opts.efficiency * 100),
        lethality: plan.opts.lethality, lethalityPct: Math.round(plan.opts.lethality * 100),
        fullHp: !!plan.opts.fullHp
      },
      day: {
        bars: view.encounters.map(e => ({ n: e.index + 1, name: e.name, tone: e.tone, pct: e.share === null ? 0 : Math.round(e.share * 100) })),
        verdict: !view.playing.length ? t("FCP.EP.Party.None")
          : fallen ? t("FCP.EP.Verdict.Fall", { n: view.fallenAt + 1, name: foundry.utils.escapeHTML(fallen.name) })
          : t("FCP.EP.Verdict.Survive", {
            hp: fmt(view.hpFinal), max: fmt(view.hpMaxTotal), pct: Math.round(view.hpFinal / Math.max(1, view.hpMaxTotal) * 100),
            healing: fmt(view.healingLeft), hd: view.hitDiceLeft
          }),
        xp: t("FCP.EP.Verdict.Xp", { xp: fmt(view.xpDay), budget: fmt(view.budget2014) })
      },
      encounters: view.encounters.map(e => {
        const r = e.result;
        const extra = r ? [r.hitDiceUsed ? t("FCP.EP.HitDiceUsed", { n: r.hitDiceUsed }) : "", r.healingUsed ? t("FCP.EP.HealingUsed", { n: fmt(r.healingUsed) }) : ""].filter(Boolean) : [];
        const rep = this.repeats[e.id];
        const hasActor = !!(e.actor && game.actors.get(e.actor));
        return {
          id: e.id, name: e.name, active: e.active, shortRest: e.shortRest,
          difficulty: e.difficulty, difficultyLabel: t(`FCP.EP.Difficulty.${e.difficulty}`),
          xp: fmt(e.xp),
          tone: e.tone, riskLabel: t(`FCP.EP.Risk.${e.risk}`),
          detail: r ? [t("FCP.EP.Result", { rounds: r.rounds, damage: fmt(r.damage), hp: fmt(r.hpEnd), max: fmt(view.hpMaxTotal) }), ...extra].join(" · ") : "",
          down: r?.down?.length ? t("FCP.Gm.Enc.Down", { names: r.down.join(", ") }) : "",
          monsters: e.monsters.map(m => ({
            index: m.index, name: m.name, n: m.n,
            // The world copy when there is one: that is the sheet with the portrait the GM chose.
            uuid: (m.world && fromUuidSync(m.world)) ? m.world : m.uuid,
            img: image(m.img),
            line: `${t("FCP.EP.Short.CR")} ${m.crLabel} · ${t("FCP.EP.Short.HP")} ${m.hp} · ${t("FCP.EP.Short.AC")} ${m.ac}`
          })),
          empty: !e.monsters.length,
          repeat: rep ? t("FCP.EP.Encounter.RepeatResult", rep) : "",
          createLabel: t(hasActor ? "FCP.EP.Encounter.Update" : "FCP.EP.Encounter.Create"),
          actorUuid: hasActor ? game.actors.get(e.actor).uuid : null,
          canSend: hasActor && !!this.app.gmSend,
          canUp: many && e.index > 0, canDown: many && e.index < view.encounters.length - 1
        };
      })
    };
  }

  onRender(root) {
    const tab = root.querySelector(".fcp-tab[data-tab=encounters]");
    if (!tab) return;
    if (!tab.dataset.bound) {
      tab.dataset.bound = "1";
      // Fields of the plan: written when the finger leaves them, not at every letter.
      tab.addEventListener("change", event => this.#onField(event.target));
      tab.addEventListener("toggle", event => {
        if (event.target.matches?.("details.fcp-enc-party")) this.partyOpen = event.target.open;
      }, true);
    }
    const search = tab.querySelector("input[name=gmEncQuery]");
    if (!search) return;
    if (!search.dataset.bound) {
      search.dataset.bound = "1";
      const run = foundry.utils.debounce(() => this.#fill(tab), 120);
      search.addEventListener("input", () => {
        this.query = search.value;
        run();
      });
    }
    this.#fill(tab);
  }

  /** The monsters found, built in place: the list follows the typing without closing the keyboard. */
  async #fill(tab) {
    const list = tab.querySelector(".fcp-enc-results");
    if (!list || !this.engine) return;
    const entries = await this.#monsters();
    if (!list.isConnected) return;
    const cr = this.cr ? this.engine.crNumber(this.cr) : null;
    const asked = this.query.trim() || cr !== null;
    const { rows, total } = asked ? searchMonsters(entries, this.query, cr) : { rows: [], total: 0 };
    const inside = new Map((this.#plan().encounters.find(e => e.id === this.adding)?.monsters ?? []).map(m => [m.uuid, m.n]));
    const items = rows.map(row => {
      const li = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.action = "gmEncounter";
      button.dataset.do = "pick";
      button.dataset.uuid = row.uuid;
      const img = document.createElement("img");
      img.src = row.img;
      img.alt = "";
      img.loading = "lazy";
      const text = document.createElement("span");
      const name = document.createElement("b");
      name.textContent = row.name;
      const sub = document.createElement("small");
      sub.textContent = `${t("FCP.EP.Short.CR")} ${this.engine.crLabel(row.cr)} · ${row.source}`;
      text.append(name, sub);
      button.append(img, text);
      const n = inside.get(row.uuid);
      if (n) {
        const count = document.createElement("small");
        count.className = "fcp-gm-count fcp-enc-in";
        count.textContent = `×${n}`;
        button.append(count);
      }
      li.append(button);
      return li;
    });
    if (!rows.length || total > rows.length) {
      const note = document.createElement("li");
      note.className = "fcp-empty fcp-gm-more";
      note.textContent = rows.length ? t("FCP.Gm.More", { n: total - rows.length }) : t(asked ? "FCP.EP.Search.NoResults" : "FCP.EP.Search.Hint");
      items.push(note);
    }
    list.replaceChildren(...items);
  }

  /* -------------------------------------------- */
  /*  Changes                                      */
  /* -------------------------------------------- */

  #onField(field) {
    const d = field.dataset ?? {};
    if (field.name === "gmEncCr") {
      this.cr = field.value;
      const tab = field.closest(".fcp-tab");
      return tab ? this.#fill(tab) : undefined;
    }
    if (!d.enc) return undefined;
    this.repeats = {};
    return this.#change(plan => {
      const enc = d.id ? plan.encounters.find(e => e.id === d.id) : null;
      switch (d.enc) {
        case "name":
          if (!enc) return false;
          enc.name = field.value.trim() || enc.name;
          break;
        case "rest":
          if (!enc) return false;
          enc.shortRest = field.checked;
          break;
        case "include": {
          const out = new Set(plan.excluded);
          if (field.checked) out.delete(d.pc);
          else out.add(d.pc);
          plan.excluded = [...out];
          break;
        }
        case "override": {
          const own = (plan.overrides[d.pc] ??= {});
          // Emptied: back to the estimate.
          if (field.value === "") delete own[d.key];
          else own[d.key] = num(field.value);
          break;
        }
        case "opt":
          plan.opts[d.key] = field.type === "checkbox" ? field.checked : num(field.value, 1);
          break;
        default:
          return false;
      }
      return true;
    });
  }

  /** A button of the tab: `data-do` says what, `data-id` which encounter, `data-i` which monster. */
  async act(d) {
    if (!this.engine) return;
    const id = d.id;
    const at = plan => plan.encounters.findIndex(e => e.id === id);
    switch (d.do) {
      case "add":
        this.adding = id;
        this.query = "";
        this.cr = "";
        this.app.markDirty("encounters");
        return this.#change(plan => { if (plan.active === id) return false; plan.active = id; return true; });
      case "back":
        this.adding = null;
        return this.app.markDirty("encounters");
      case "pick":
        return this.#add(d.uuid);
      case "qty":
        delete this.repeats[id];
        return this.#change(plan => {
          const enc = plan.encounters[at(plan)];
          const m = enc?.monsters[num(d.i, -1)];
          if (!m) return false;
          m.n = Math.max(0, num(m.n, 0) + (num(d.step) < 0 ? -1 : 1));
          if (!m.n) enc.monsters.splice(num(d.i), 1);
          return true;
        });
      case "move":
        return this.#change(plan => {
          const i = at(plan);
          const j = i + (num(d.step) < 0 ? -1 : 1);
          if (i < 0 || j < 0 || j >= plan.encounters.length) return false;
          [plan.encounters[i], plan.encounters[j]] = [plan.encounters[j], plan.encounters[i]];
          return true;
        });
      case "duplicate":
        return this.#change(plan => {
          const i = at(plan);
          if (i < 0) return false;
          const copy = foundry.utils.deepClone(plan.encounters[i]);
          copy.id = foundry.utils.randomID();
          copy.name = t("FCP.EP.Encounter.Copy", { name: copy.name });
          delete copy.actor;
          plan.encounters.splice(i + 1, 0, copy);
          plan.active = copy.id;
          return true;
        });
      case "delete": {
        const enc = this.#plan().encounters.find(e => e.id === id);
        if (!enc) return;
        if (enc.monsters.length && !(await this.#confirm(t("FCP.Gm.Enc.ConfirmDelete", { name: foundry.utils.escapeHTML(enc.name) })))) return;
        delete this.repeats[id];
        return this.#change(plan => {
          const i = at(plan);
          if (i < 0) return false;
          plan.encounters.splice(i, 1);
          if (!plan.encounters.length) plan.encounters.push(this.#newEncounter(1, (this.#firstId = foundry.utils.randomID())));
          return true;
        });
      }
      case "new":
        return this.#change(plan => {
          const enc = this.#newEncounter(plan.encounters.length + 1);
          plan.encounters.push(enc);
          plan.active = enc.id;
          return true;
        });
      case "reset":
        if (!(await this.#confirm(t("FCP.Gm.Enc.ConfirmReset")))) return;
        this.repeats = {};
        return this.#change(plan => {
          plan.encounters = [this.#newEncounter(1, (this.#firstId = foundry.utils.randomID()))];
          plan.active = null;
          return true;
        });
      case "repeat": {
        const plan = this.#plan();
        const enc = plan.encounters.find(e => e.id === id);
        if (!enc?.monsters.length) return;
        this.repeats[id] = repeats(plan, this.#pcs(plan).pcs, enc, this.engine);
        return this.app.markDirty("encounters");
      }
      case "create":
        return this.#create(id);
      default:
        return undefined;
    }
  }

  #confirm(text) {
    return DialogV2.confirm({ window: { title: t("FCP.Tabs.Encounters") }, content: `<p>${text}</p>`, rejectClose: false });
  }

  /** One more of a monster in the encounter being filled. The search stays: an encounter is rarely one creature. */
  async #add(uuid) {
    if (!uuid) return;
    let fresh = null;
    const known = this.#plan().encounters.find(e => e.id === this.adding)?.monsters.some(m => m.uuid === uuid);
    if (!known) {
      try {
        fresh = await this.#monsterData(uuid);
      } catch (err) {
        warn("could not read a monster", uuid, err);
      }
      if (!fresh) return ui.notifications.warn(t("FCP.EP.Encounter.OnlyActors"));
    }
    let added = null;
    delete this.repeats[this.adding];
    await this.#change(plan => {
      const enc = plan.encounters.find(e => e.id === this.adding) ?? activeEncounter(plan);
      if (!enc) return false;
      const existing = enc.monsters.find(m => m.uuid === uuid);
      if (existing) existing.n = num(existing.n, 0) + 1;
      else if (fresh) enc.monsters.push(fresh);
      else return false;
      plan.active = enc.id;
      added = { name: (existing ?? fresh).name, n: (existing ?? fresh).n, encounter: enc.name };
      return true;
    });
    if (!added) return;
    ui.notifications.info(t("FCP.Gm.Enc.Added", added));
    // With the keyboard open the tab is not redrawn: the count next to the monster is brought up to date in place.
    const tab = this.app.element?.querySelector(".fcp-tab[data-tab=encounters]");
    if (tab) await this.#fill(tab);
  }

  /** «Encounters» and «Encounters › Monsters», found by the planner's flag (so renaming them is fine). */
  async #folders() {
    const { id, folders } = this.kind;
    const names = folders.names ?? { encounters: t("FCP.EP.Folders.Encounters"), monsters: t("FCP.EP.Folders.Monsters") };
    // The public module flags its folders; «Calcolo incontri» finds them by name, at the root and inside it.
    const is = (f, role) => (folders.flag ? f.getFlag?.(id, "role") === role : f.name === names[role]);
    const find = (role, parent) => game.folders.find(f => f.type === "Actor" && is(f, role) && (parent ? f.folder?.id === parent.id : folders.flag || !f.folder));
    const flags = role => (folders.flag ? { flags: { [id]: { role } } } : {});
    const encounters = find("encounters")
      ?? await Folder.create({ name: names.encounters, type: "Actor", color: "#8b1e1e", sorting: "m", ...flags("encounters") });
    const monsters = find("monsters", encounters)
      ?? await Folder.create({ name: names.monsters, type: "Actor", folder: encounters.id, sorting: "a", ...flags("monsters") });
    return { encounters, monsters };
  }

  /**
   * Create or update the dnd5e Encounter actor, as the planner's «Create encounter»: its members are copies in the
   * world (one per monster, shared by every encounter), ready to be placed from the laptop.
   */
  async #create(id) {
    const enc = this.#plan().encounters.find(e => e.id === id);
    if (!enc?.monsters.length) return;
    try {
      const { encounters: folder, monsters: copies } = await this.#folders();
      const members = [];
      const worlds = {};
      for (const m of enc.monsters.filter(m => m.n > 0)) {
        const a = await dnd5e.documents.Actor5e.fetchExisting(m.uuid, { folderId: copies.id });
        if (a.pack == null && !a.getFlag("dnd5e", "isAutoImported") && a._stats?.compendiumSource === m.uuid) await a.setFlag("dnd5e", "isAutoImported", true);
        worlds[m.uuid] = a.uuid;
        members.push({ uuid: a.uuid, quantity: { value: m.n } });
      }
      let actor = enc.actor ? game.actors.get(enc.actor) : null;
      if (actor) await actor.update({ name: enc.name, "system.members": members });
      else actor = await Actor.create({ name: enc.name, type: "encounter", folder: folder.id, img: image(enc.monsters[0]?.img), system: { members } });
      await this.#change(plan => {
        const now = plan.encounters.find(e => e.id === id);
        if (!now) return false;
        now.actor = actor.id;
        for (const m of now.monsters) if (worlds[m.uuid]) m.world = worlds[m.uuid];
        return true;
      });
      // With the ponte module the encounter and its monsters are ticked for the dashboard: the send stays a tap of the GM's.
      const ponte = this.app.gmSend;
      if (ponte) await ponte.add([actor.id, ...members.map(m => String(m.uuid).split(".").pop())]);
      ui.notifications.info(t(ponte ? "FCP.Gm.Enc.ReadySend" : "FCP.Gm.Enc.Ready", { name: actor.name }));
    } catch (err) {
      warn("could not create the encounter", err);
      ui.notifications.error(t("FCP.Gm.Enc.Failed", { message: String(err?.message ?? err) }));
    }
  }

  /* -------------------------------------------- */
  /*  What changes elsewhere                       */
  /* -------------------------------------------- */

  /** A world setting changed: the plan (saved from the laptop) or the monster compendia. */
  onSetting(key) {
    const kind = this.kind;
    if (!kind) return;
    if (key === `${kind.id}.${kind.sources}`) this.#index = null;
    if (key === `${kind.id}.${kind.plan}` || key === `${kind.id}.${kind.sources}`) this.app.markDirty("encounters");
  }

  /** An actor was created, deleted or updated: the party's numbers, or the world's own monsters. */
  onActorChange(actor, changes = null) {
    if (!changes) this.#index = null;
    else if (actor?.type === "npc" && ("name" in changes || "img" in changes || changes.system?.details)) this.#index = null;
    if (actor?.type === "character" || actor?.type === "group" || !changes) this.app.markDirty("encounters");
  }
}
