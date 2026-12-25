/** Pure helpers for the GM's Sheets, Compendia and Users tabs (no Foundry globals: they run under `node --test`). */
import { matchesQuery } from "./notes-data.mjs";

const OWNER = 3;

/** Ownership level a user has on a document, the way Foundry reads it: their own entry, else the default. */
export function ownershipOf(ownership, userId) {
  return ownership?.[userId] ?? ownership?.default ?? 0;
}

/**
 * Non-GM users who own the actor (level 3). The `default` entry counts for everyone, as in Foundry.
 * @param {Record<string, number>|undefined} ownership
 * @param {{id: string, name: string, isGM: boolean}[]} users
 */
export function ownersOf(ownership, users) {
  return users.filter(u => !u.isGM && ownershipOf(ownership, u.id) >= OWNER);
}

/**
 * The actors a user owns by name (level 3 written for them): what «their» sheets are, for the Users tab.
 * A sheet everybody owns through `default` is not listed: it says nothing about this user.
 */
export function ownedBy(actors, userId) {
  return actors.filter(a => (a.ownership?.[userId] ?? 0) >= OWNER);
}

/**
 * Entries whose name holds every word of the query, names starting with the query first, then by name.
 * `total` counts all the matches, `rows` holds at most `cap` of them: a phone list of 2000 spells is no list.
 * @template {{name: string}} T
 * @param {T[]} entries
 * @param {string} query
 * @returns {{rows: T[], total: number}}
 */
export function searchEntries(entries, query, cap = 100) {
  const q = String(query ?? "").trim();
  const found = q ? entries.filter(e => matchesQuery(e.name, q)) : [...entries];
  const first = q.toLowerCase();
  const starts = e => (first && String(e.name ?? "").toLowerCase().startsWith(first) ? 0 : 1);
  found.sort((a, b) => (starts(a) - starts(b)) || String(a.name ?? "").localeCompare(String(b.name ?? "")));
  return { rows: found.slice(0, cap), total: found.length };
}

/**
 * Compendia grouped by what they hold, in a fixed order: what a GM looks up at the table first.
 * @param {{id: string, label: string, type: string, count: number, source?: string}[]} packs
 * @param {(type: string) => string} label  name of a group, e.g. "Actor" -> "Creature"
 */
export function groupPacks(packs, label) {
  const order = ["Actor", "Item", "JournalEntry", "RollTable"];
  const rank = t => (order.includes(t) ? order.indexOf(t) : order.length);
  const types = [...new Set(packs.map(p => p.type))].sort((a, b) => (rank(a) - rank(b)) || a.localeCompare(b));
  return types.map(type => ({
    type,
    title: label(type),
    packs: packs.filter(p => p.type === type).sort((a, b) => a.label.localeCompare(b.label))
  }));
}

/** Role name from Foundry's role number (CONST.USER_ROLES), as the key of a translation. */
export function roleKey(role) {
  return { 0: "None", 1: "Player", 2: "Trusted", 3: "Assistant", 4: "Gamemaster" }[role] ?? "Player";
}

/** What may stay on screen of a mode: parts of another mode are removed, the rest goes back in `order`. */
export function tidyOrder(present, order, hidden) {
  const keep = present.filter(id => !hidden.includes(id));
  const sorted = [...keep].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return { remove: present.filter(id => hidden.includes(id)), sorted, moved: sorted.some((id, i) => id !== keep[i]) };
}
