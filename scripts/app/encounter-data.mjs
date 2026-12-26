/**
 * Pure helpers for the GM's Encounters tab (no Foundry globals: they run under `node --test`).
 *
 * The tab is the phone's face of the «Encounter Planner (D&D 5e)» module (dnd5e-encounter-planner): the plan is
 * that module's own world setting, read and written here in the same shape, and every number comes from that
 * module's engine (`api.engine`, passed in as `E`). What is here is only the glue its window keeps private:
 * how a character becomes a row of the party, and how a plan becomes what is drawn.
 */

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** A plan as the planner stores it, with every field in place. */
export function normalizePlan(raw) {
  const plan = raw && typeof raw === "object" ? raw : {};
  return {
    ...plan,
    encounters: (Array.isArray(plan.encounters) ? plan.encounters : []).map(e => ({
      ...e,
      monsters: Array.isArray(e.monsters) ? e.monsters : [],
      shortRest: !!e.shortRest
    })),
    excluded: Array.isArray(plan.excluded) ? plan.excluded : [],
    overrides: plan.overrides && typeof plan.overrides === "object" ? plan.overrides : {},
    opts: { efficiency: 1, lethality: 1, fullHp: true, ...(plan.opts ?? {}) },
    active: plan.active ?? null
  };
}

/** The encounter new monsters go to: the chosen one, else the last. */
export function activeEncounter(plan) {
  return plan.encounters.find(e => e.id === plan.active) ?? plan.encounters.at(-1) ?? null;
}

/**
 * A character as the planner counts it: level, hit points, armor class, the estimate of what it deals and heals
 * (or the GM's own numbers), the hit dice for a short rest. Same reading as the planner's window.
 * @param {object} actor  a dnd5e character
 * @param {{damage?: number, attack?: number, healing?: number}} [override]
 */
export function pcRow(actor, override = {}, fullHp = true, E) {
  const sys = actor.system ?? {};
  const level = num(sys.details?.level, 1) || 1;
  const classes = {};
  let hdN = 0;
  let hdSum = 0;
  for (const c of Object.values(actor.classes ?? {})) {
    const lvl = num(c.system?.levels, 0);
    classes[c.system?.identifier ?? c.identifier ?? c.name] = lvl;
    const die = num(String(c.system?.hd?.denomination ?? c.system?.hitDice ?? "d8").replace("d", ""), 8);
    hdN += lvl;
    hdSum += (die / 2 + 0.5) * lvl;
  }
  const con = num(sys.abilities?.con?.mod, 0);
  const estimate = E.estimatePc({ level, classes });
  const hpMax = Math.max(1, num(sys.attributes?.hp?.max, 1));
  override ??= {};
  return {
    id: actor.id, name: actor.name, img: actor.img, level, classes, estimate,
    hpMax,
    hp: fullHp ? hpMax : Math.max(0, num(sys.attributes?.hp?.value, hpMax)),
    ac: num(sys.attributes?.ac?.value, 12),
    damage: override.damage ?? estimate.damage,
    attack: override.attack ?? estimate.attack,
    healing: override.healing ?? estimate.healing,
    hitDice: { n: hdN, avg: Math.max(1, (hdN ? hdSum / hdN : 4.5) + con) }
  };
}

/** One entry per creature, with the typical damage and attack bonus of its challenge rating. */
export function expand(monsters, E) {
  return monsters.flatMap(m => {
    const base = E.monsterStatsForCr(m.cr);
    return Array.from({ length: Math.max(0, num(m.n, 0)) }, () => ({ name: m.name, hp: m.hp, ac: m.ac, damage: m.damage ?? base.damage, attack: m.attack ?? base.attack }));
  });
}

export function encounterXp(encounter, E) {
  return encounter.monsters.reduce((sum, m) => sum + E.xpForCr(m.cr) * num(m.n, 0), 0);
}

/**
 * Everything the tab shows, in numbers and keys (the words are put on by who draws).
 * @param {ReturnType<typeof normalizePlan>} plan
 * @param {ReturnType<typeof pcRow>[]} pcs  every character of the party, excluded ones too
 */
export function planView(plan, pcs, E) {
  const playing = pcs.filter(p => !plan.excluded.includes(p.id));
  const levels = playing.map(p => p.level);
  const day = E.adventuringDay(playing, plan.encounters.map(e => ({ ...e, monsters: expand(e.monsters, E) })), plan.opts);
  const hpMaxTotal = day.hpMaxTotal;
  const active = activeEncounter(plan);
  const encounters = plan.encounters.map((enc, i) => {
    const xp = encounterXp(enc, E);
    const r = day.results[i] ?? null;
    // «dead» with monsters and characters both still up is a fight nobody wins in twenty rounds.
    const risk = !r ? "notReached" : r.empty ? "empty" : r.risk === "dead" && r.stalemate ? "stalemate" : r.risk;
    return {
      id: enc.id, index: i, name: enc.name, shortRest: !!enc.shortRest, actor: enc.actor ?? null,
      active: enc.id === active?.id,
      xp,
      difficulty: E.difficulty(xp, levels).key,
      risk,
      tone: !r || r.empty ? "grey" : r.risk,
      result: r && !r.empty ? { rounds: r.rounds, damage: r.damage, hpEnd: r.hpEnd, hitDiceUsed: r.hitDiceUsed, healingUsed: r.healingUsed, down: r.down } : null,
      share: r && !r.empty && hpMaxTotal ? Math.max(0, Math.min(1, r.hpEnd / hpMaxTotal)) : null,
      monsters: enc.monsters.map((m, j) => ({ ...m, index: j, crLabel: E.crLabel(m.cr) }))
    };
  });
  return {
    playing,
    levels,
    thresholds: E.difficulty(0, levels).thresholds,
    encounters,
    fallenAt: day.fallenAt,
    hpFinal: day.hpFinal,
    hpMaxTotal,
    healingLeft: day.healingLeft,
    hitDiceLeft: day.hitDiceLeft,
    xpDay: encounters.reduce((sum, e) => sum + e.xp, 0),
    budget2014: levels.reduce((sum, l) => sum + (E.ADVENTURING_DAY_2014[l] ?? 0), 0)
  };
}

/** How many times in a row the party takes the same encounter, without rests and with a short rest after each. */
export function repeats(plan, pcs, encounter, E) {
  const playing = pcs.filter(p => !plan.excluded.includes(p.id));
  const monsters = expand(encounter.monsters, E);
  const say = q => (q.n >= q.max ? `${q.max}+` : `${q.n}`);
  return {
    // `a` and `b` are the names the planner's own sentence uses (FCP.EP.Encounter.RepeatResult).
    a: say(E.howManyInARow(playing, monsters, { ...plan.opts, shortRest: false })),
    b: say(E.howManyInARow(playing, monsters, { ...plan.opts, shortRest: true }))
  };
}

/**
 * Monsters by name and challenge rating. Names that start with the query first, as in the other lists of the desk.
 * @param {{name: string, cr: number|null}[]} entries
 * @param {number|null} cr
 */
export function searchMonsters(entries, query, cr = null, cap = 60) {
  const q = String(query ?? "").trim().toLowerCase();
  const found = entries.filter(e => (!q || String(e.name ?? "").toLowerCase().includes(q)) && (cr === null || e.cr === cr));
  if (q) {
    const starts = e => (String(e.name ?? "").toLowerCase().startsWith(q) ? 0 : 1);
    found.sort((a, b) => starts(a) - starts(b));
  }
  return { rows: found.slice(0, cap), total: found.length };
}
