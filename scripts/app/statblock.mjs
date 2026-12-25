import { warn } from "../constants.mjs";
import { signed } from "../systems/base.mjs";

/**
 * A creature as a stat block the GM reads on the phone: world NPCs, adversaries, anything in an Actor compendium.
 * One shape for every system, so one template draws them all:
 *
 *  block: {
 *    tag,                                   // "Medium humanoid, neutral" / "Tier 2 · Bruiser"
 *    state:    [{label, value}],            // what changes at the table (current HP), only for actors of the world
 *    facts:    [{label, value}],            // AC, HP, speed... / difficulty, thresholds...
 *    abilities:[{label, score, mod, save}],
 *    lines:    [{label, value, html?}],     // skills, senses, languages... `html` when value is trusted markup
 *    sections: [{title, intro?, entries: [{name?, html?, uuid?, meta?}]}],
 *    notes:    [{title, html}]              // description, biography, GM notes: folded away
 *  }
 *
 * An entry with `uuid` is a row that opens that document (an item of a creature without a system reader).
 */

const escape = text => foundry.utils.escapeHTML(String(text ?? ""));
const has = value => value !== undefined && value !== null && value !== "";

function t(key, fallback) {
  if (!key) return fallback ?? "";
  return game.i18n.has(key) ? game.i18n.localize(key) : (fallback ?? key);
}

/** A label out of a system's config: a translation key, or already text (a homebrew adversary type). */
function loc(label, fallback = "") {
  return label ? game.i18n.localize(label) : fallback;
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

/** "<p>text" with the name in front, the way a printed stat block runs name and text together. */
function named(name, html) {
  const label = `<strong class="fcp-sb-name">${escape(name)}.</strong> `;
  const open = html.match(/^\s*<p(?:\s[^>]*)?>/i)?.[0];
  return open ? `${open}${label}${html.slice(open.length)}` : `<p>${label}</p>${html}`;
}

/** First readable text among the usual places a system keeps an actor's description. */
function firstText(actor, paths) {
  for (const path of paths) {
    const value = foundry.utils.getProperty(actor, path);
    if (typeof value === "string" && value.trim()) return value;
  }
  return "";
}

/* -------------------------------------------- */
/*  D&D 5e                                       */
/* -------------------------------------------- */

/**
 * The NPC stat block as dnd5e itself prepares it for a journal embed (`@Embed[... statblock]`): every label,
 * formula and translation is the system's, so a dragon reads here as it does in the Monster Manual.
 */
async function dnd5eNpc(actor) {
  const sys = actor.system;
  if (typeof sys._prepareEmbedContext !== "function") return null;
  const rules = sys.source?.rules || (globalThis.dnd5e?.settings?.rulesVersion === "modern" ? "2024" : "2014");
  const ctx = await sys._prepareEmbedContext(rules);
  const defs = list => (list ?? []).filter(Boolean).map(d => ({
    label: t(d.label),
    value: (d.definitions ?? []).filter(has).join(" "),
    html: !!d.allowHTML
  })).filter(d => has(d.value));

  const abilityRow = (label, a) => {
    const save = typeof a.save === "object" ? a.save?.value : a.save;
    return {
      label,
      score: a.valid === false ? "—" : a.value,
      mod: a.valid === false ? "—" : signed(a.mod),
      save: a.valid === false || !has(save) ? "" : signed(save)
    };
  };
  const abilities = ctx.hideAbilities ? []
    : ctx.abilityTables ? ctx.abilityTables.flatMap(table => table.abilities.map(a => abilityRow(a.label, a)))
    : Object.entries(sys.abilities ?? {}).map(([key, a]) => abilityRow(String(CONFIG.DND5E?.abilities?.[key]?.abbreviation ?? key).toUpperCase(), a));

  const sections = Object.values(ctx.actionSections ?? {}).map(section => ({
    title: section.hideLabel ? "" : section.label,
    intro: section.description ?? "",
    entries: section.actions.map(a => ({ html: named(a.name, `${a.openingTag ?? ""}${a.description ?? ""}`) }))
  }));

  // The embed leaves the spell list to the text of «Spellcasting»: here each spell is one tap away.
  const spells = actor.items.filter(i => i.type === "spell")
    .sort((a, b) => (a.system.level - b.system.level) || a.name.localeCompare(b.name));
  if (spells.length) {
    sections.push({
      title: t("FCP.Gm.Spells"),
      entries: spells.map(i => ({ name: i.name, uuid: i.uuid, meta: CONFIG.DND5E?.spellLevels?.[i.system.level] ?? "" }))
    });
  }

  const hp = sys.attributes?.hp;
  return {
    tag: ctx.summary?.tag ?? "",
    state: !actor.pack && hp ? [{ label: t("FCP.Gm.HpNow"), value: `${hp.value ?? 0} / ${hp.max ?? 0}${hp.temp ? ` (+${hp.temp})` : ""}` }] : [],
    facts: defs(ctx.definitions?.upper),
    abilities,
    lines: defs(ctx.definitions?.lower),
    sections,
    notes: await notesOf(actor, [["FCP.Gm.Description", ["system.details.biography.value"]]])
  };
}

/* -------------------------------------------- */
/*  Daggerheart                                  */
/* -------------------------------------------- */

function dhFeatureForm(feature) {
  const form = CONFIG.DH?.ITEM?.featureForm?.[feature.system?.featureForm];
  return loc(typeof form === "string" ? form : form?.label);
}

async function dhFeatures(actor) {
  const features = actor.items.filter(i => i.type === "feature").sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const entries = [];
  for (const f of features) {
    const raw = typeof f.system.description === "string" ? f.system.description : f.system.description?.value ?? "";
    const form = dhFeatureForm(f);
    entries.push({ html: named(form ? `${f.name} — ${form}` : f.name, await enrich(raw, f, f.getRollData?.())) });
  }
  return entries.length ? [{ title: t("FCP.Gm.Features"), entries }] : [];
}

/** The attack's damage as text, across system versions (2.14 has getDamageFormula, older ones a list of parts). */
function dhAttackDamage(attack, actor) {
  try {
    if (typeof attack.getDamageFormula === "function") return attack.getDamageFormula() ?? "";
    const part = attack.damage?.main ?? attack.damage?.parts?.[0] ?? Object.values(attack.damage?.parts ?? {})[0];
    return part?.value?.getFormula?.(actor) ?? "";
  } catch (err) {
    return "";
  }
}

async function dhAdversary(actor) {
  const s = actor.system;
  const DH = CONFIG.DH ?? {};
  const types = (typeof DH.ACTOR?.allAdversaryTypes === "function" ? DH.ACTOR.allAdversaryTypes() : DH.ACTOR?.adversaryTypes) ?? {};
  const res = s.resources ?? {};
  const facts = [
    { label: t("DAGGERHEART.GENERAL.difficulty", "Difficulty"), value: s.difficulty },
    { label: t("FCP.Gm.Thresholds"), value: `${s.damageThresholds?.major ?? "—"} / ${s.damageThresholds?.severe ?? "—"}` },
    { label: t("FCP.Gm.Hp"), value: res.hitPoints?.max },
    { label: t("DAGGERHEART.GENERAL.stress", "Stress"), value: res.stress?.max }
  ].filter(f => has(f.value));

  const lines = [];
  if (s.attack) {
    const range = loc(DH.GENERAL?.range?.[s.attack.range]?.label, s.attack.range ?? "");
    const damage = dhAttackDamage(s.attack, actor);
    const type = Array.from(s.attack.damage?.main?.type ?? s.attack.damage?.parts?.[0]?.type ?? [])
      .map(k => loc(DH.GENERAL?.damageTypes?.[k]?.abbreviation ?? DH.GENERAL?.damageTypes?.[k]?.label, k)).join("/");
    lines.push({
      label: t("FCP.Gm.Attack"),
      value: [has(s.attack.roll?.bonus) ? signed(s.attack.roll.bonus) : null, s.attack.name, range, [damage, type].filter(Boolean).join(" ")]
        .filter(Boolean).join(" · ")
    });
  }
  const experiences = Object.values(s.experiences ?? {}).filter(e => e?.name).map(e => `${e.name} ${signed(e.value)}`);
  if (experiences.length) lines.push({ label: t("FCP.Gm.Experiences"), value: experiences.join(", ") });
  if (s.motivesAndTactics) lines.push({ label: t("FCP.Gm.Motives"), value: s.motivesAndTactics });

  // Marked boxes, as on the desktop sheet: only for a creature of the world, a compendium one is always fresh.
  const state = actor.pack ? [] : [
    res.hitPoints ? { label: t("FCP.Gm.HpMarked"), value: `${res.hitPoints.value ?? 0} / ${res.hitPoints.max ?? 0}` } : null,
    res.stress ? { label: t("FCP.Gm.StressMarked"), value: `${res.stress.value ?? 0} / ${res.stress.max ?? 0}` } : null
  ].filter(Boolean);

  return {
    tag: [has(s.tier) ? `${t("FCP.Gm.Tier")} ${s.tier}` : null, loc(types[s.type]?.label, s.type ?? "")].filter(Boolean).join(" · "),
    state,
    facts,
    abilities: [],
    lines,
    sections: await dhFeatures(actor),
    notes: await notesOf(actor, [["FCP.Gm.Description", ["system.description"]], ["FCP.Gm.GmNotes", ["system.notes"]]])
  };
}

async function dhEnvironment(actor) {
  const s = actor.system;
  const types = CONFIG.DH?.ACTOR?.environmentTypes ?? {};
  const lines = [];
  if (s.impulses) lines.push({ label: t("FCP.Gm.Impulses"), value: s.impulses });
  for (const group of Object.values(s.potentialAdversaries ?? {})) {
    const names = Array.from(group.adversaries ?? []).map(a => (typeof a === "string" ? fromUuidSync(a)?.name : a?.name)).filter(Boolean);
    if (group.label || names.length) lines.push({ label: group.label || t("FCP.Gm.Adversaries"), value: names.join(", ") });
  }
  return {
    tag: [has(s.tier) ? `${t("FCP.Gm.Tier")} ${s.tier}` : null, loc(types[s.type]?.label, s.type ?? "")].filter(Boolean).join(" · "),
    state: [],
    facts: has(s.difficulty) ? [{ label: t("DAGGERHEART.GENERAL.difficulty", "Difficulty"), value: s.difficulty }] : [],
    abilities: [],
    lines,
    sections: await dhFeatures(actor),
    notes: await notesOf(actor, [["FCP.Gm.Description", ["system.description"]], ["FCP.Gm.GmNotes", ["system.notes"]]])
  };
}

/* -------------------------------------------- */
/*  Any other creature                           */
/* -------------------------------------------- */

const HP_PATHS = ["system.attributes.hp", "system.hp", "system.health", "system.resources.hitPoints"];
const TEXT_PATHS = ["system.details.biography.value", "system.biography.value", "system.biography", "system.description.value", "system.description", "system.notes"];

async function notesOf(actor, groups) {
  const notes = [];
  for (const [key, paths] of groups) {
    const html = await enrich(firstText(actor, paths), actor);
    if (html) notes.push({ title: t(key), html });
  }
  return notes;
}

/** No reader for this kind of actor: its hit points if they are where most systems keep them, and its items to open. */
async function generic(actor) {
  const hp = HP_PATHS.map(p => foundry.utils.getProperty(actor, p)).find(v => v && typeof v === "object" && has(v.max));
  const byType = new Map();
  for (const item of actor.items ?? []) {
    if (!byType.has(item.type)) byType.set(item.type, []);
    byType.get(item.type).push(item);
  }
  const sections = [...byType].map(([type, items]) => ({
    title: t(CONFIG.Item?.typeLabels?.[type], type),
    entries: items.sort((a, b) => a.name.localeCompare(b.name)).map(i => ({ name: i.name, uuid: i.uuid, img: i.img }))
  })).sort((a, b) => a.title.localeCompare(b.title));
  return {
    tag: t(CONFIG.Actor?.typeLabels?.[actor.type], actor.type ?? ""),
    state: [],
    facts: hp ? [{ label: t("FCP.Gm.Hp"), value: `${hp.value ?? 0} / ${hp.max}` }] : [],
    abilities: [],
    lines: [],
    sections,
    notes: await notesOf(actor, [["FCP.Gm.Description", TEXT_PATHS]])
  };
}

const READERS = {
  "dnd5e:npc": dnd5eNpc,
  "daggerheart:adversary": dhAdversary,
  "daggerheart:environment": dhEnvironment
};

/** The stat block of any actor: the system's reader when there is one, the plain one when it is missing or fails. */
export async function buildStatblock(actor) {
  const reader = READERS[`${game.system.id}:${actor.type}`];
  if (reader) {
    try {
      const block = await reader(actor);
      if (block) return block;
    } catch (err) {
      warn(`stat block of ${actor.name} fell back to the plain one`, err);
    }
  }
  return generic(actor);
}
