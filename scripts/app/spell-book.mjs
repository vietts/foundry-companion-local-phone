/**
 * What counts among a class's own spells, and how big a wizard's book is (dnd5e 2024).
 * Plain functions on actor-like objects: no Foundry globals, so node can test them.
 */
import { HAND_ADDED, spellFeatures } from "./spell-rules.mjs";

/** Item types and feat categories an advancement can start from without the spell being a class spell. */
const OUTSIDE_TYPES = new Set(["race", "background"]);
const OUTSIDE_FEATS = new Set(["feat", "race", "background"]);

/**
 * The feat, species, background or magic item a spell comes from, or null for a class spell.
 * `sourceItem` alone is not enough: sheets edited by hand carry spells granted by a feat but tagged with the class,
 * or with no tag at all, and those ate the class's cantrips and filled the wizard's book.
 * Returns the granting item when it is known, else `true`.
 */
export function outsideSource(actor, spell) {
  const flags = spell.flags?.dnd5e ?? {};
  if (flags.cachedFor) return actor.items.get(flags.cachedFor.split(".")[2]) ?? true;
  const [originId] = String(flags.advancementOrigin ?? "").split(".");
  const origin = originId ? actor.items.get(originId) : null;
  if (origin) {
    if (OUTSIDE_TYPES.has(origin.type)) return origin;
    if (origin.type === "feat" && OUTSIDE_FEATS.has(origin.system?.type?.value)) return origin;
  }
  const [type] = String(spell.system?.sourceItem ?? "").split(":");
  if (type && !["class", "subclass"].includes(type)) return origin ?? true;
  return handAdded(actor, spell);
}

/** The feat a spell was added by hand for. Only one copy is the feat's: a second one is a class pick. */
function handAdded(actor, spell) {
  const [feat] = Object.entries(HAND_ADDED).find(([, id]) => id === spell.system?.identifier) ?? [];
  const giver = feat && [...actor.items].find(i => i.type === "feat" && i.system?.identifier === feat);
  if (!giver) return null;
  const copies = [...actor.items].filter(i => i.type === "spell" && i.system?.identifier === spell.system.identifier
    && !i.flags?.dnd5e?.advancementOrigin && !i.flags?.dnd5e?.cachedFor);
  const its = copies.find(i => i.system.sourceItem === `feat:${feat}`) ?? copies[0];
  return its === spell ? giver : null;
}

/**
 * The feat that granted a spell, when the character has another one with the same identifier (Magic Initiate taken
 * twice), and the names of those others: dnd5e looks the source up by identifier and always shows the first.
 */
export function twinSource(actor, spell) {
  const [originId] = String(spell.flags?.dnd5e?.advancementOrigin ?? "").split(".");
  const origin = originId ? actor.items.get(originId) : null;
  if (!origin || spell.system?.sourceItem !== `${origin.type}:${origin.system?.identifier}`) return null;
  const others = actor.items.filter(i => i !== origin && i.type === origin.type && i.system?.identifier === origin.system.identifier)
    .map(i => i.name).filter(name => name !== origin.name);
  return others.length ? { name: origin.name, others } : null;
}

/** A school's level 3 feature ("Divination Savant" and the like) adds free spells to the book. */
export const hasSavant = actor => spellFeatures(actor, "wizard").some(f => f.rule.savant);

/**
 * Spells a wizard's book holds from levels alone: six at level 1, two more each level; a savant adds two at level 3
 * and one more every time a new slot level opens, which is one for each slot level.
 */
export function bookSize(level, savant = false) {
  return 4 + 2 * level + (savant && level >= 3 ? Math.min(9, Math.ceil(level / 2)) : 0);
}

/**
 * How many spells the book should hold now. Spells copied from scrolls or other books go over the level's number and
 * must not eat the picks of the next level: at a level up `saved` records what was there plus what the level gives.
 */
export function bookTarget(level, savant, saved) {
  const rule = bookSize(level, savant);
  return saved?.level === level ? Math.max(rule, saved.total) : rule;
}

/**
 * What to record at a level up, from the spells in the book and the level the class started from. Spells still in the
 * book from a level that was taken back (`ahead`, see bookAfterLevelDown) are picks already made: not given again.
 * Picks not made yet are carried over.
 */
export function bookAfterLevelUp(count, from, to, savant, saved) {
  const gain = bookSize(to, savant) - bookSize(from, savant);
  const ahead = saved?.level === from ? Math.min(saved.ahead ?? 0, Math.max(0, count - saved.total)) : 0;
  return { level: to, total: Math.max(count, bookTarget(from, savant, saved)) + Math.max(0, gain - ahead), ahead: Math.max(0, ahead - gain) };
}

/**
 * What to record when levels are taken back. dnd5e leaves the spells in the book, so `ahead` says how many of them
 * belong to the lost levels. `savant` is as it was before: going under level 3 removes the feature.
 */
export function bookAfterLevelDown(count, from, to, savant, saved) {
  const lost = bookSize(from, savant) - bookSize(to, savant);
  const total = bookTarget(from, savant, saved) - lost;
  const before = saved?.level === from ? saved.ahead ?? 0 : 0;
  return { level: to, total, ahead: Math.min(Math.max(0, count - total), lost + before) };
}

/**
 * "Cantrips known" in a class's scale values. Its identifier is not always set, so it is looked for by name. In a
 * translated class the name differs from the one effects write to: Thaumaturge's +1 lands on its own `cantrips-known`,
 * next to `trucchetti-conosciuti`. They are parts of one number, so they add up.
 */
export function cantripsInScale(scale) {
  const values = Object.entries(scale ?? {})
    .filter(([key, v]) => /cantrip|trucchett/i.test(key) && v != null)
    .map(([, v]) => Number(v?.value ?? v))
    .filter(Number.isFinite);
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}
