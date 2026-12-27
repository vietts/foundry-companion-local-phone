/**
 * What counts among a class's own spells, and how big a wizard's book is (dnd5e 2024).
 * Plain functions on actor-like objects: no Foundry globals, so node can test them.
 */
import { spellFeatures } from "./spell-rules.mjs";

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
  return null;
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

/** What to record at a level up, from the spells in the book and the level the class started from. */
export function bookAfterLevelUp(count, from, to, savant) {
  return { level: to, total: count + bookSize(to, savant) - bookSize(from, savant) };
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
