/**
 * Pure helpers for the GM's «Invio» tab (no Foundry globals: they run under `node --test`).
 *
 * The tab is the phone's face of the private «Ponte dashboard» module (ponte-dashboard), which sends the ticked
 * actors to the GM's dashboard and to the table's portal. The tick and the record of what was sent are that
 * module's own world settings; the rules below are the ones of its `selezione.mjs`, which it does not offer outside.
 */

/** The actor types the ponte carries, by system (its translators' TIPI_ATTORI). Any other type is never sent. */
export const SEND_TYPES = {
  dnd5e: ["character", "npc", "encounter", "group"],
  daggerheart: ["character", "adversary", "environment", "party"]
};

const time = iso => (typeof iso === "string" ? Date.parse(iso) : NaN);

/**
 * Where an actor stands: "none" (no tick, never sent), "toSend" (ticked, never sent), "sent", "changed" (edited
 * after the last send) or "leaving" (no tick but still on the dashboard until the next send).
 */
export function sendState({ ticked, sentAt = null, modifiedAt = null }) {
  const sent = time(sentAt);
  const wasSent = !Number.isNaN(sent);
  if (!ticked) return wasSent ? "leaving" : "none";
  if (!wasSent) return "toSend";
  return typeof modifiedAt === "number" && modifiedAt > sent ? "changed" : "sent";
}

/** The ticks that count: no doubles, only actors that exist and that the ponte carries. Order kept. */
export function validTicks(ticks, ids) {
  if (!Array.isArray(ticks)) return [];
  const allowed = new Set(ids ?? []);
  const seen = new Set();
  return ticks.filter(id => allowed.has(id) && !seen.has(id) && seen.add(id));
}

/** Tick or untick some actors, leaving the others as they are. */
export function setTicks(ticks, ids, on) {
  const base = ticks ?? [];
  if (!on) {
    const out = new Set(ids);
    return base.filter(id => !out.has(id));
  }
  const have = new Set(base);
  return [...base, ...ids.filter(id => !have.has(id) && have.add(id))];
}

/** Sent before and no longer ticked: the next send takes them off the dashboard. */
export function leaving(ticks, sent) {
  const kept = new Set(ticks ?? []);
  return Object.keys(sent ?? {}).filter(id => !kept.has(id));
}

/**
 * The rows of the list, by folder (actors without one last) and then by name, each with its state.
 * @param {{id: string, name: string, type: string, folder: string|null, modifiedAt: number|null}[]} actors
 */
export function sendRows(actors, ticks, sent) {
  const on = new Set(ticks);
  const cmp = (a, b) => String(a ?? "").localeCompare(String(b ?? ""), "it", { sensitivity: "base", numeric: true });
  return actors
    .map(a => ({ ...a, ticked: on.has(a.id), sentAt: sent?.[a.id] ?? null }))
    .map(a => ({ ...a, state: sendState({ ticked: a.ticked, sentAt: a.sentAt, modifiedAt: a.modifiedAt }) }))
    .sort((a, b) => (!a.folder !== !b.folder ? (a.folder ? -1 : 1) : cmp(a.folder, b.folder) || cmp(a.name, b.name)));
}
