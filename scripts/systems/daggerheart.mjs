import { SystemAdapter, loc, signed, equipToggle, plainText } from "./base.mjs";
import { SETTINGS } from "../constants.mjs";
import { getSetting } from "../settings.mjs";
import { openCharacterSetup } from "../app/dh-setup.mjs";
import { arco } from "../scheda-tavolo/portale/schede-vista.mjs";

const TRAITS = ["agility", "strength", "finesse", "instinct", "presence", "knowledge"];
/** Where each trait sits around the portrait, in % of the square: same arc as the portal, a little wider for thumbs. */
const HALO = arco(TRAITS.length, { cx: 50, cy: 50, r: 39, da: 189, a: -9 });

/** Text for one system label; icon-only information (recall cost, damage type) is rendered as text. */
/** Number of entries of an Array or a Foundry Collection/Set (which has .size, not .length). */
function count(list) {
  return list?.size ?? list?.length ?? 0;
}

function labelToText(label) {
  if (typeof label === "string") return label;
  if (!label?.value) return "";
  const icons = label.icons ?? [];
  if (icons.includes("fa-bolt")) return `⚡\uFE0E${label.value}`;
  const types = Object.values(CONFIG.DH?.GENERAL?.damageTypes ?? {}).filter(t => icons.includes(t.icon));
  const abbr = types.map(t => game.i18n.localize(t.abbreviation ?? t.label)).join("/");
  return abbr ? `${label.value} ${abbr}` : label.value;
}

function labelsToText(item) {
  try {
    return (item._getLabels?.() ?? []).map(labelToText).filter(Boolean).join(" · ");
  } catch (err) {
    return "";
  }
}

/**
 * Daggerheart (Foundryborne system, 2.x).
 * HP and Stress are "reversed" resources: value = boxes marked. The companion shows marked boxes, like the desktop sheet.
 */
export class DaggerheartAdapter extends SystemAdapter {
  static id = "daggerheart";

  night = true;
  mode = "action"; // action | reaction | advantage | disadvantage
  defaultMode = "action";
  selectedExperiences = new Set();

  isPlayable(actor) {
    return actor.type === "character";
  }

  subtitle(actor) {
    const s = actor.system;
    const cls = s.class?.value?.name;
    const sub = s.class?.subclass?.name;
    const parts = [];
    if (cls) parts.push(sub ? `${cls}, ${sub}` : cls);
    if (s.ancestry?.name) parts.push(s.ancestry.name);
    if (s.community?.name) parts.push(s.community.name);
    return parts.join(" · ");
  }

  kicker(actor) {
    const lvl = actor.system.levelData?.level?.current;
    return ["Daggerheart", lvl ? `${game.i18n.localize("FCP.LevelShort")} ${lvl}` : null].filter(Boolean).join(" · ");
  }

  /* ---------------- Header ---------------- */

  async prepareHeader(actor) {
    const r = actor.system.resources;
    const t = key => game.i18n.localize(key);
    const defs = [
      { key: "hp", label: t("FCP.DH.HPMarked"), tone: "hp", res: r.hitPoints },
      { key: "stress", label: t("FCP.DH.Stress"), tone: "stress", res: r.stress },
      { key: "hope", label: t("FCP.DH.Hope"), tone: "hope", res: r.hope },
      { key: "armor", label: t("FCP.DH.ArmorLabel"), tone: "armor", res: r.armor }
    ].filter(d => d.res && d.res.max > 0);

    // Tap box n: fill up to n, or clear down to n-1 when it is already filled (see setBox).
    const meters = defs.map(({ key, label, tone, res }) => {
      const value = res.value ?? 0;
      const max = res.max ?? 0;
      return {
        key, label, tone, value, max,
        boxes: Array.from({ length: max }, (_, i) => ({ on: i < value, n: i + 1 }))
      };
    });
    const by = key => meters.find(m => m.key === key);
    const fmt = key => (by(key) ? `${by(key).value}/${by(key).max}` : "—");

    return {
      meters,
      // Typed damage / healing goes through takeDamage / takeHealing (thresholds and armor slots).
      hpEditor: true,
      stats: [],
      modes: this.#modes(),
      summary: {
        actions: `${t("FCP.DH.HPShort")} ${fmt("hp")} · ${t("FCP.DH.Hope")} ${fmt("hope")} · ${t("FCP.DH.Stress")} ${fmt("stress")}`,
        inventory: [`${t("FCP.DH.ArmorLabel")} ${fmt("armor")}`, this.#goldText(actor)].filter(Boolean).join(" · ")
      }
    };
  }

  /** Enabled currencies as "1 bag, 7 coins" (empty ones left out). */
  #goldText(actor) {
    const g = actor.system.gold;
    if (!g) return "";
    return this.#currencies(actor)
      .filter(c => c.value > 0)
      .map(c => `${c.value} ${c.name}`)
      .join(", ");
  }

  /** Currencies the world has enabled, in the order of the desktop sheet. */
  #currencies(actor) {
    const g = actor.system.gold ?? {};
    let enabled = null;
    try {
      const { title, ...rest } = game.settings.get(CONFIG.DH.id, CONFIG.DH.SETTINGS.gameSettings.Homebrew).currency;
      enabled = Object.entries(rest).filter(([, c]) => c?.enabled).map(([k]) => k);
    } catch (err) { /* fall back to all four */ }
    return ["chests", "bags", "handfuls", "coins"]
      .filter(k => !enabled || enabled.includes(k))
      .map(k => {
        const value = Number(g[k] ?? 0);
        const [one, many] = game.i18n.localize(`FCP.DH.Currency.${k}`).split("|");
        return { key: k, value, name: value === 1 ? one : many };
      });
  }

  /* ---------------- Sheet ---------------- */

  async prepareSheet(actor) {
    const s = actor.system;
    const t = key => game.i18n.localize(key);
    const traitLabel = key => {
      const cfg = CONFIG.DH?.ACTOR?.abilities?.[key];
      return cfg?.label ? game.i18n.localize(cfg.label) : key;
    };

    const sections = [
      {
        // The portrait with the traits around it, as on the portal: the template draws it before the tracks.
        title: loc("DAGGERHEART.GENERAL.Trait.plural", "Traits"),
        layout: "halo",
        name: actor.name,
        initial: (actor.name ?? "").trim().charAt(0).toUpperCase() || "?",
        img: /mystery-man/.test(actor.img ?? "") ? null : actor.img,
        emblems: [
          { shape: "shield", label: loc("DAGGERHEART.GENERAL.evasion", t("FCP.DH.Evasion")), value: s.evasion },
          { shape: "banner", label: loc("DAGGERHEART.GENERAL.proficiency", t("FCP.DH.Proficiency")), value: s.proficiency }
        ].filter(e => e.value !== undefined && e.value !== null),
        tiles: TRAITS.map((key, i) => {
          const label = traitLabel(key);
          const mod = signed(s.traits?.[key]?.value);
          return {
            label,
            value: mod,
            pos: HALO[i],
            action: "roll",
            data: { kind: "trait", key }
          };
        })
      }
    ];

    const th = s.damageThresholds;
    if (th?.major && th?.severe) {
      const hp = t("FCP.DH.HPShort");
      sections.push({
        title: loc("DAGGERHEART.GENERAL.DamageThresholds.plural", t("FCP.DH.Thresholds")),
        layout: "thresholds",
        bands: [
          { range: `1 – ${th.major - 1}`, sub: `1 ${hp}` },
          { cut: th.major, range: `${th.major} – ${th.severe - 1}`, sub: `2 ${hp}` },
          { cut: th.severe, range: `${th.severe} +`, sub: `3 ${hp}` }
        ]
      });
    }

    const experiences = Object.entries(s.experiences ?? {}).map(([id, e]) => ({
      label: e.name || "—",
      value: signed(e.value),
      sub: this.selectedExperiences.has(id) ? t("FCP.DH.ExperienceSelected") : null,
      prof: this.selectedExperiences.has(id),
      action: "roll",
      data: { kind: "experience", key: id }
    }));
    if (experiences.length) {
      sections.push({ title: loc("DAGGERHEART.GENERAL.Experience.plural", "Experiences"), layout: "list", tiles: experiences });
    }

    // Conditions are rendered here by the template, between experiences and effects.
    sections.push({ title: t("FCP.Conditions"), layout: "conditions" });

    const effects = actor.effects
      .filter(e => e.name && !e.disabled && !e.isSuppressed && !e.statuses?.size)
      .map(e => ({ label: e.name, note: e.duration?.label ?? "" }));
    if (effects.length) sections.push({ title: t("FCP.DH.ActiveEffects"), layout: "notes", lines: effects });

    const passives = actor.items
      .filter(i => i.type === "feature" && !count(i.system.actionsList) && this.#isAvailable(actor, i))
      .map(i => ({ name: i.name, text: plainText(i.system.description, 200) }));
    if (passives.length) sections.push({ title: t("FCP.DH.Passives"), layout: "passives", entries: passives });

    const community = s.community?.name;
    const bio = plainText(s.biography?.background, 420);
    if (community || bio) {
      sections.push({ title: t("FCP.DH.AboutTitle"), layout: "about", headline: community ?? "", note: community ? t("FCP.DH.Community") : "", text: bio });
    }

    const rests = [
      { kind: "short", label: t("FCP.Rest.Short") },
      { kind: "long", label: t("FCP.Rest.Long") }
    ];
    if (s.deathMoveViable) rests.push({ kind: "deathMove", label: t("FCP.DH.DeathMove") });

    return {
      modes: null,
      // An empty character starts from the system's own creation window (dh-setup.mjs makes it tappable).
      setup: s.needsCharacterSetup ? { action: "charSetup", label: t("FCP.DH.Setup") } : null,
      sections,
      rests,
      conditionsInline: true
    };
  }

  /** Whether a feature applies to the character (e.g. subclass features not yet unlocked are hidden). */
  #isAvailable(actor, item) {
    try {
      return actor.system.isItemAvailable ? !!actor.system.isItemAvailable(item) : true;
    } catch (err) {
      return true;
    }
  }

  /* ---------------- Actions ---------------- */

  #actionRows(item, { actionLabel } = {}) {
    const list = Array.from(item.system.actionsList ?? []);
    const rows = [];
    for (const action of list) {
      const isAttack = action === item.system.attack;
      const base = isAttack ? labelsToText(item) : (action.name && list.length <= 1 ? "" : action.name ?? "");
      rows.push({
        // One row per action: their own key, or opening one card action opened them all.
        id: list.length > 1 ? `${item.id}.${action.id}` : item.id,
        itemId: item.id,
        name: list.length > 1 && action.name && action.name !== item.name ? `${item.name}: ${action.name}` : item.name,
        img: action.img || item.img,
        meta: [base, this.#costText(action)].filter(Boolean).join(" · "),
        uses: this.#actionUses(action, item),
        action: "useItem",
        actionLabel: actionLabel ?? game.i18n.localize("FCP.Use"),
        data: { "action-id": isAttack ? "attack" : action.id }
      });
    }
    return rows;
  }

  /** Same substitution rules as the system's itemAbleRollParse ("item.@x" reads the item, "@x" the actor). */
  #evalFormula(value, actor, item) {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value === "number") return value;
    const str = String(value);
    const onItem = /item\.@/i.test(str);
    const source = onItem ? item : actor;
    try {
      const data = source?.getRollData?.() ?? {};
      const n = Roll.safeEval(Roll.replaceFormulaData(onItem ? str.replaceAll(/item\.@/gi, "@") : str, data));
      return Number.isFinite(n) ? n : null;
    } catch (err) {
      return null;
    }
  }

  /** Remaining/max uses. action.remainingUses is NaN for formula maxima, so it is computed here. */
  #actionUses(action, item) {
    const uses = action.uses;
    if (!uses?.max) return null;
    const max = this.#evalFormula(uses.max, action.actor ?? item.actor, item);
    if (max === null) return { value: "?", max: String(uses.max) };
    return { value: Math.max(max - (uses.value ?? 0), 0), max };
  }

  /** "2 Stress · 1 Hope" for the action's costs. */
  #costText(action) {
    const costs = action.cost ?? [];
    return costs.filter(c => c?.value).map(c => {
      const cfg = CONFIG.DH?.GENERAL?.abilityCosts?.[c.key];
      const fromItem = c.key === "resource" ? action.actor?.items.get(c.itemId)?.name : null;
      const label = fromItem ?? (cfg?.label ? game.i18n.localize(cfg.label) : c.key);
      return `${c.value}${c.scalable ? "+" : ""} ${label}`;
    }).join(" · ");
  }

  async prepareActions(actor) {
    const s = actor.system;
    const groups = [];

    // Attacks: equipped weapons, unarmed fallback.
    const attacks = [];
    const weapons = actor.items.filter(i => i.type === "weapon" && i.system.equipped);
    for (const w of weapons) attacks.push(...this.#actionRows(w, { actionLabel: game.i18n.localize("FCP.DH.Attack") }));
    if (!weapons.length && s.attack) {
      attacks.push({
        id: "",
        name: s.attack.name || game.i18n.localize("FCP.DH.Unarmed"),
        img: s.attack.img || actor.img,
        meta: "",
        action: "useItem",
        actionLabel: game.i18n.localize("FCP.DH.Attack"),
        data: { "action-id": "unarmed" }
      });
    }
    if (attacks.length) groups.push({ title: game.i18n.localize("FCP.DH.Attacks"), items: attacks });

    // Domain cards in loadout.
    const loadout = s.domainCards?.loadout ?? actor.items.filter(i => i.type === "domainCard" && !i.system.inVault);
    const toVault = { action: "toggleItem", label: game.i18n.localize("FCP.DH.ToVault"), icon: "ph-duotone ph-archive" };
    const cards = [];
    for (const c of loadout) {
      const rows = this.#actionRows(c);
      if (rows.length) {
        rows.forEach((r, i) => cards.push({ ...r, meta: [labelsToText(c), r.meta].filter(Boolean).join(" · "), uses: r.uses ?? this.#itemResource(c), toggle: i === 0 ? toVault : null }));
      } else {
        cards.push({ id: c.id, name: c.name, img: c.img, meta: labelsToText(c), uses: this.#itemResource(c), toggle: toVault });
      }
    }
    if (cards.length) groups.push({ title: `${game.i18n.localize("FCP.DH.Loadout")} ${loadout.length}${this.#loadoutMax(actor)}`, items: cards });

    // Features with actions (class, subclass, ancestry, community, beastform...).
    const featureRows = [];
    for (const f of actor.items.filter(i => i.type === "feature" && this.#isAvailable(actor, i))) {
      featureRows.push(...this.#actionRows(f).map(r => ({ ...r, uses: r.uses ?? this.#itemResource(f) })));
    }
    if (featureRows.length) groups.push({ title: game.i18n.localize("FCP.DH.Features"), items: featureRows });

    for (const g of groups) for (const row of g.items) this.#markPendingDamage(actor, row);
    return { groups };
  }

  /** The chat changes these rows: after an attack, its «Damage» button appears on the row that rolled it. */
  actionsFollowChat = true;

  /**
   * An attack whose damage is still to roll: the system puts «Roll Damage» on its chat card, and the player had to go
   * to the Chat tab to find it. The row of that action gets the same button, for the latest such roll of this
   * character in the last 10 minutes.
   */
  #markPendingDamage(actor, row) {
    const actionId = row.data?.["action-id"];
    if (!actionId) return;
    const itemId = row.itemId ?? row.id;
    const item = itemId ? actor.items.get(itemId) : null;
    const realAction = actionId === "attack" ? item?.system.attack?._id ?? item?.system.attack?.id
      : actionId === "unarmed" ? actor.system.attack?._id ?? actor.system.attack?.id : actionId;
    const since = Date.now() - 10 * 60_000;
    const messages = game.messages.contents;
    for (let i = messages.length - 1, seen = 0; i >= 0 && seen < 30; i--, seen++) {
      const m = messages[i];
      if ((m.timestamp ?? 0) < since) break;
      const sys = m.system;
      if (!sys?.source || sys.source.actor !== actor.uuid || sys.source.action !== realAction) continue;
      if (item && sys.source.item !== item.id) continue;
      if (!sys.hasDamage && !sys.hasHealing) return;
      // Already rolled: the card now offers "apply", which belongs to the GM.
      if (sys.damage && Object.keys(sys.damage).length) return;
      row.damage = { messageId: m.id, label: game.i18n.localize(sys.hasHealing && !sys.hasDamage ? "FCP.DH.RollHealing" : "FCP.DH.RollDamage") };
      return;
    }
  }

  /** Same as the card's «Roll Damage» button. */
  async #rollDamage({ messageId }) {
    const message = game.messages.get(messageId);
    if (!message?.onRollDamage) return false;
    await message.onRollDamage({ stopPropagation() {}, preventDefault() {}, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false });
    return { rerender: ["actions"] };
  }

  /** " / max" suffix for the loadout title, empty when the limit cannot be read. */
  #loadoutMax(actor) {
    try {
      const base = game.settings.get(CONFIG.DH.id, CONFIG.DH.SETTINGS.gameSettings.Homebrew).maxLoadout;
      const max = (base ?? 0) + (actor.system.bonuses?.maxLoadout ?? 0);
      return Number.isFinite(max) && max > 0 ? ` / ${max}` : "";
    } catch (err) {
      return "";
    }
  }

  #itemResource(item) {
    const res = item.system.resource;
    if (!res || (!res.max && !res.value)) return null;
    const max = this.#evalFormula(res.max, item.actor, item);
    return { value: res.value ?? 0, max: max ?? (res.max ? "?" : "∞") };
  }

  /* ---------------- Inventory ---------------- */

  async prepareInventory(actor) {
    const groups = [];
    const weapons = actor.items.filter(i => i.type === "weapon").map(i => ({
      id: i.id, name: i.name, img: i.img, meta: labelsToText(i), inactive: !i.system.equipped, toggle: equipToggle(i)
    }));
    if (weapons.length) groups.push({ title: game.i18n.localize("FCP.DH.Weapons"), items: weapons });

    const armor = actor.items.filter(i => i.type === "armor").map(i => ({
      id: i.id, name: i.name, img: i.img, meta: labelsToText(i), inactive: !i.system.equipped, toggle: equipToggle(i),
      uses: i.system.equipped ? { value: i.system.armor?.current ?? 0, max: i.system.armor?.max ?? 0 } : null
    }));
    if (armor.length) groups.push({ title: game.i18n.localize("FCP.DH.Armor"), items: armor });

    const withQty = i => [labelsToText(i) || game.i18n.localize(`FCP.DH.Kind.${i.type}`), i.system.quantity > 1 ? `×${i.system.quantity}` : ""].filter(Boolean).join(" · ");
    const consumables = actor.items.filter(i => i.type === "consumable").map(i => ({
      id: i.id, name: i.name, img: i.img, meta: withQty(i), uses: this.#itemResource(i),
      action: count(i.system.actionsList) ? "useItem" : null, actionLabel: game.i18n.localize("FCP.Use"), data: {}
    }));
    if (consumables.length) groups.push({ title: game.i18n.localize("FCP.DH.Consumables"), items: consumables });

    const loot = actor.items.filter(i => i.type === "loot").map(i => ({ id: i.id, name: i.name, img: i.img, meta: withQty(i) }));
    if (loot.length) groups.push({ title: game.i18n.localize("FCP.DH.Loot"), items: loot });

    const vault = (actor.system.domainCards?.vault ?? actor.items.filter(i => i.type === "domainCard" && i.system.inVault)).map(c => ({
      id: c.id, name: c.name, img: c.img, meta: labelsToText(c), inactive: true,
      // Two distinct moves, like the desktop sheet: a free move (downtime) and a recall that costs Stress.
      toggle: { action: "toggleItem", label: game.i18n.localize("FCP.DH.ToLoadout"), icon: "ph-duotone ph-arrow-up-right" },
      extra: [{ action: "toggleItem", label: game.i18n.localize("FCP.DH.Recall"), icon: "ph-duotone ph-lightning", data: { mode: "recall" } }]
    }));
    if (vault.length) groups.push({ title: game.i18n.localize("FCP.DH.Vault"), items: vault });

    if (actor.system.gold) {
      const line = this.#currencies(actor).map(c => `${c.value} ${c.name}`).join(" · ");
      if (line) groups.push({ title: game.i18n.localize("FCP.DH.Gold"), items: [{ id: "", name: line, img: "icons/commodities/currency/coins-plain-stack-gold.webp" }] });
    }
    return { groups };
  }

  /* ---------------- HP / resources ---------------- */

  hpPath() {
    return "system.resources.hitPoints.value";
  }

  async modifyHP(actor, delta) {
    // The header shows marked boxes: "+" marks one (damage), "−" clears one (healing).
    return actor.modifyResource([{ key: "hitPoints", value: delta }]);
  }

  async applyDamage(actor, amount) {
    // Goes through thresholds, armor slots and resistances exactly like the chat button.
    return actor.takeDamage({ total: amount });
  }

  async applyHealing(actor, amount) {
    return actor.takeHealing({ hitPoints: amount });
  }

  async counter(actor, key, delta) {
    if (key === "hp") return this.modifyHP(actor, delta);
    if (key === "armor") return actor.system.updateArmorValue({ value: delta });
    return actor.modifyResource([{ key, value: delta }]);
  }

  /** Taps are applied one after the other, each reading the value the previous one left behind. */
  #queue = Promise.resolve();

  #enqueue(fn) {
    const run = this.#queue.then(fn, fn);
    this.#queue = run.catch(() => {});
    return run;
  }

  /**
   * Tap box `n` of a resource, exactly like the desktop sheet: when the box is already filled the value
   * drops to n-1, otherwise it becomes n. Absolute values, so two quick taps cannot add up wrongly.
   */
  setBox(actor, key, n) {
    return this.#enqueue(async () => {
      if (key === "armor") {
        const { value, max } = actor.system.armorScore;
        const next = value >= n ? n - 1 : n;
        return actor.system.updateArmorValue({ value: Math.min(next - value, max - value) });
      }
      const path = key === "hp" ? "hitPoints" : key;
      const res = actor.system.resources[path];
      if (!res) return false;
      const next = (res.value ?? 0) >= n ? n - 1 : n;
      return actor.update({ [`system.resources.${path}.value`]: Math.clamp(next, 0, res.max ?? next) });
    });
  }

  /** What to roll at the table for a trait: "Agility +2 · d12 Hope + d12 Fear +2". */
  pinText(actor, key) {
    const cfg = CONFIG.DH?.ACTOR?.abilities?.[key];
    const label = cfg?.label ? game.i18n.localize(cfg.label) : key;
    return game.i18n.format("FCP.DH.DiceRecipe", { trait: label, mod: signed(actor.system.traits?.[key]?.value) });
  }

  /** Roll modes, in the header bar above Sheet and Actions (like dnd5e), so they show where the attacks are. */
  #modes() {
    const t = key => game.i18n.localize(key);
    return [
      { key: "action", label: t("FCP.DH.Action"), active: this.mode === "action" },
      { key: "reaction", label: t("FCP.DH.Reaction"), active: this.mode === "reaction" },
      { key: "advantage", label: t("FCP.Advantage"), active: this.mode === "advantage" },
      { key: "disadvantage", label: t("FCP.D5.DisadvantageShort"), active: this.mode === "disadvantage" }
    ];
  }

  /* ---------------- Handlers ---------------- */

  #rollOptions() {
    const quick = getSetting(SETTINGS.QUICK_ROLLS);
    const advMode = CONFIG.Dice?.daggerheart?.D20Roll?.ADV_MODE ?? { NORMAL: 0, ADVANTAGE: 1, DISADVANTAGE: -1 };
    const roll = {};
    if (this.mode === "advantage") roll.advantage = advMode.ADVANTAGE;
    if (this.mode === "disadvantage") roll.advantage = advMode.DISADVANTAGE;
    return {
      event: {},
      dialog: { configure: !quick },
      roll,
      actionType: this.mode === "reaction" ? "reaction" : "action"
    };
  }

  async handle(actor, action, data) {
    switch (action) {
      case "roll": return this.#roll(actor, data);
      case "useItem": return this.#useItem(actor, data);
      case "toggleItem": return this.#toggleItem(actor, data);
      case "rollDamage": return this.#rollDamage(data);
      case "rest": return this.rest(actor, data.kind);
      case "charSetup": return openCharacterSetup(actor);
      case "counter":
        if (data.box !== undefined) return this.setBox(actor, data.key, Number(data.box));
        return this.counter(actor, data.key, Number(data.delta));
    }
    return false;
  }

  async #roll(actor, { kind, key }) {
    if (kind === "experience") {
      if (this.selectedExperiences.has(key)) this.selectedExperiences.delete(key);
      else this.selectedExperiences.add(key);
      return { rerender: ["sheet"] };
    }
    if (kind !== "trait") return false;

    const opts = this.#rollOptions();
    const experiences = Array.from(this.selectedExperiences).filter(id => actor.system.experiences?.[id]);
    // Each experience costs 1 Hope: without the roll window nobody else checks it.
    const hope = actor.system.resources?.hope?.value ?? 0;
    if (experiences.length && !opts.dialog.configure && hope < experiences.length) {
      ui.notifications.warn(game.i18n.format("FCP.DH.NotEnoughHope", { n: experiences.length }));
      return false;
    }
    const config = { ...opts, roll: { ...opts.roll, trait: key, type: "trait" } };
    if (experiences.length) config.experiences = experiences;

    // The roll window empties config.experiences when it is built: tick the phone's ones in it, as a tap would.
    const hook = experiences.length && opts.dialog.configure ? Hooks.on("renderD20RollDialog", app => {
      Hooks.off("renderD20RollDialog", hook);
      app.config.experiences = [...experiences];
      app.config.costs = [...(app.config.costs ?? []), ...experiences.map(id => ({
        extKey: id, key: "hope", value: 1, name: actor.system.experiences?.[id]?.name
      }))];
      app.render();
    }) : null;
    let result;
    try {
      result = await actor.rollTrait(key, config);
    } finally {
      if (hook !== null) Hooks.off("renderD20RollDialog", hook);
    }
    if (!result) return false;

    // Mirror what the system sheet does after a roll: apply queued hope/fear/stress changes and costs.
    if (result.resourceUpdates) {
      const costs = (result.costs ?? []).filter(c => c.enabled).map(c => ({ ...c, value: -c.value }));
      if (costs.length) result.resourceUpdates.addResources(costs);
      // Experiences used outside the dialog cost 1 Hope each.
      if (experiences.length && opts.dialog.configure === false) {
        result.resourceUpdates.addResources([{ key: "hope", value: -experiences.length }]);
      }
      await result.resourceUpdates.updateResources();
    }
    this.selectedExperiences.clear();
    return { rerender: ["sheet"] };
  }

  async #useItem(actor, { itemId: rowId, actionId }) {
    const itemId = String(rowId ?? "").split(".")[0];
    const opts = this.#rollOptions();
    const useOpts = { dialog: opts.dialog, event: {}, ...(opts.actionType === "reaction" ? { actionType: "reaction" } : {}) };
    if (actionId === "unarmed") return this.#useAction(actor.system.attack, useOpts, opts.roll.advantage);
    const item = actor.items.get(itemId);
    if (!item) return false;
    if (actionId === "attack") return this.#useAction(item.system.attack, useOpts, opts.roll.advantage);
    if (item.type === "domainCard" && item.system.isDomainTouchedSuppressed) {
      // Same check as Item#use on the desktop, which we skip by calling the action directly.
      const domain = game.i18n.localize(CONFIG.DH.DOMAIN.allDomains()[item.system.domain]?.label ?? "");
      ui.notifications.warn(game.i18n.format("DAGGERHEART.UI.Notifications.domainTouchRequirement", { nr: item.system.domainTouched, domain }));
      return false;
    }
    if (actionId) {
      const action = item.system.actions?.get(actionId);
      if (action) return this.#useAction(action, useOpts, opts.roll.advantage);
    }
    // A consumable with a single action goes through the same path as the cards: quick rolls and the roll mode apply.
    const only = Array.from(item.system.actionsList ?? []);
    if (only.length === 1 && only[0] !== item.system.attack) return this.#useAction(only[0], useOpts, opts.roll.advantage);
    return item.use({});
  }

  /**
   * Use an action with the phone's advantage/disadvantage. The system rebuilds `config.roll` from the
   * action itself, so options cannot carry it: it is set in preUseAction, only for this action.
   */
  async #useAction(action, useOpts, advantage) {
    let hook = null;
    if (advantage) {
      hook = Hooks.on(`${CONFIG.DH.id}.preUseAction`, (a, config) => {
        if (a === action && config.roll) config.roll.advantage = advantage;
      });
    }
    try {
      return await action.use({}, useOpts);
    } finally {
      if (hook !== null) Hooks.off(`${CONFIG.DH.id}.preUseAction`, hook);
    }
  }

  async #toggleItem(actor, { itemId, mode }) {
    const item = actor.items.get(String(itemId ?? "").split(".")[0]);
    if (!item) return false;
    // Vault -> loadout is free unless the player asked for a recall (which pays the Stress cost).
    if (item.type === "domainCard") return item.system.toggleVault({}, !item.system.inVault, mode === "recall");
    if (item.type === "weapon" || item.type === "armor") {
      if (item.system.equipped) return item.update({ "system.equipped": false });
      // Same rules as the desktop sheet's equip button (#toggleEquipItem).
      if (item.type === "armor") {
        await actor.system.armor?.update({ "system.equipped": false });
      } else {
        if (actor.effects.find(e => !e.disabled && e.type === "beastform")) {
          return ui.notifications.warn(game.i18n.localize("DAGGERHEART.UI.Notifications.beastformEquipWeapon"));
        }
        // unequipBeforeEquip is a static method that expects the system as `this`.
        await actor.system.constructor.unequipBeforeEquip.call(actor.system, item);
      }
      return item.update({ "system.equipped": true });
    }
    return false;
  }

  async rest(actor, kind) {
    const dialogs = game.system.api?.applications?.dialogs;
    if (!dialogs) return false;
    if (kind === "deathMove") return new dialogs.DeathMove(actor).render({ force: true });
    return new dialogs.Downtime(actor, kind === "short").render({ force: true });
  }
}
