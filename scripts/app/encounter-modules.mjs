/**
 * The two modules the «Incontri» tab can work with (no Foundry globals: they run under `node --test`).
 *
 * «Calcolo incontri» (calcolo-incontri) is the GM's own module, in Italian: its plan, its settings and its engine
 * have Italian names. «Encounter Planner (D&D 5e)» (dnd5e-encounter-planner) is its public edition, in English.
 * The tab speaks the English shape; for the Italian module the plan and the engine are translated at the door,
 * both ways, so what is saved is exactly what that module's own window reads and writes.
 */

/* ---------------- Plan: Italian ⇄ English ---------------- */

const PLAN = { incontri: "encounters", esclusi: "excluded", ritocchi: "overrides", opz: "opts", attivo: "active" };
const ENCOUNTER = { nome: "name", mostri: "monsters", riposoBreve: "shortRest", attore: "actor" };
const MONSTER = { nome: "name", gs: "cr", pf: "hp", ca: "ac", mondo: "world", danni: "damage", attacco: "attack" };
const OVERRIDE = { danni: "damage", attacco: "attack", cure: "healing" };
const OPTS = { efficacia: "efficiency", letalita: "lethality", pfPieni: "fullHp" };

const flip = map => Object.fromEntries(Object.entries(map).map(([a, b]) => [b, a]));
const isObject = v => !!v && typeof v === "object" && !Array.isArray(v);

/** Rename the keys a map knows, keep every other key as it is: nothing the module saved is dropped on the way. */
function rename(object, map, values = {}) {
  if (!isObject(object)) return object;
  const out = {};
  for (const [key, value] of Object.entries(object)) {
    const to = map[key] ?? key;
    out[to] = values[to] ? values[to](value) : value;
  }
  return out;
}

const each = fn => list => (Array.isArray(list) ? list.map(fn) : list);
const eachValue = fn => object => (isObject(object) ? Object.fromEntries(Object.entries(object).map(([k, v]) => [k, fn(v)])) : object);

function translatePlan(raw, forward) {
  const dir = map => (forward ? map : flip(map));
  const key = english => (forward ? english : flip({ ...PLAN, ...ENCOUNTER })[english]);
  const monster = m => rename(m, dir(MONSTER));
  const encounter = e => rename(e, dir(ENCOUNTER), { [key("monsters")]: each(monster) });
  return rename(raw, dir(PLAN), {
    [key("encounters")]: each(encounter),
    [key("overrides")]: eachValue(o => rename(o, dir(OVERRIDE))),
    [key("opts")]: o => rename(o, dir(OPTS))
  });
}

/* ---------------- Engine: the Italian one behind the English names ---------------- */

const DIFFICULTY = { nessuna: "none", bassa: "low", moderata: "moderate", alta: "high", oltre: "beyond" };
const RISK = { morte: "dead", rosso: "red", giallo: "yellow", verde: "green" };

/** «Calcolo incontri»'s `api.calcolo`, offered with the names and shapes of the planner's `api.engine`. */
export function engineFromCalcolo(C) {
  if (!C) return null;
  const pc = p => ({
    id: p.id, nome: p.name, pfMax: p.hpMax, pf: p.hp, ca: p.ac, danni: p.damage, attacco: p.attack, cure: p.healing,
    dadiVita: { n: p.hitDice?.n ?? 0, media: p.hitDice?.avg ?? 0 }
  });
  const monster = m => ({ nome: m.name, pf: m.hp, ca: m.ac, danni: m.damage, attacco: m.attack });
  const opts = o => ({ efficacia: o?.efficiency ?? 1, letalita: o?.lethality ?? 1 });
  const result = e => (e.vuoto ? { empty: true } : {
    rounds: e.round, won: e.vinto, stalemate: e.stallo, damage: e.danni,
    hpBefore: e.pfPrima, hpEnd: e.pfFine, hpAfter: e.pfDopo, share: e.quotaFine, down: e.aTerra,
    healingUsed: e.cureUsate, hitDiceUsed: e.dvUsati, risk: RISK[e.rischio] ?? e.rischio
  });
  return {
    XP_BUDGET_2024: C.BUDGET_2024,
    ADVENTURING_DAY_2014: C.GIORNATA_2014,
    crNumber: C.gsNumero,
    crLabel: C.gsTesto,
    xpForCr: C.xpPerGs,
    monsterStatsForCr(cr) {
      const s = C.statMostroPerGs(cr);
      return { damage: s.danni, attack: s.attacco };
    },
    estimatePc({ level, classes = {} }) {
      const s = C.stimaPg({ livello: level, classi: classes });
      return { damage: s.danni, attack: s.attacco, healing: s.cure };
    },
    difficulty(xp, levels) {
      const d = C.difficolta(xp, levels);
      return { key: DIFFICULTY[d.chiave] ?? "none", thresholds: d.soglie };
    },
    adventuringDay(party, encounters, o = {}) {
      const day = C.giornata(
        party.map(pc),
        encounters.map(e => ({ nome: e.name, mostri: e.monsters.map(monster), riposoBreve: !!e.shortRest })),
        opts(o)
      );
      return {
        results: day.esiti.map(result), fallenAt: day.caduti, hpMaxTotal: day.pfMaxTot,
        healingLeft: day.cureRimaste, hitDiceLeft: day.dvRimasti, hpFinal: day.pfFinali
      };
    },
    howManyInARow(party, monsters, { shortRest = false, ...o } = {}, max = 15) {
      const q = C.quantiNeReggono(party.map(pc), monsters.map(monster), { ...opts(o), riposoBreve: shortRest }, max);
      return { n: q.n, max: q.max };
    }
  };
}

/* ---------------- The two modules ---------------- */

/**
 * id: the module; plan / sources: its world settings; engine(api): the English engine; read / write: the plan
 * from and to what is saved; sourceIds(value): compendium ids from the sources setting; folders: how the
 * «Incontri» and «Incontri › Mostri» folders are told apart (the public module flags them, the Italian one goes
 * by name) and what they are called when created (null: the companion's own words).
 */
export const ENCOUNTER_MODULES = [
  {
    id: "calcolo-incontri",
    title: "Calcolo incontri",
    plan: "piano",
    sources: "fonte",
    engine: api => engineFromCalcolo(api?.calcolo),
    read: raw => translatePlan(raw, true),
    write: plan => translatePlan(plan, false),
    sourceIds: value => (typeof value === "string" && value ? [value] : []),
    folders: { flag: false, names: { encounters: "Incontri", monsters: "Mostri" } }
  },
  {
    id: "dnd5e-encounter-planner",
    title: "Encounter Planner (D&D 5e)",
    plan: "plan",
    sources: "sources",
    engine: api => api?.engine ?? null,
    read: raw => raw,
    write: plan => plan,
    sourceIds: value => (Array.isArray(value) ? value : []),
    folders: { flag: true, names: null }
  }
];

/**
 * The module to work with: the first active one, in the order above (the GM's own before its public edition);
 * with none active, the first installed, to say «turn it on»; else null.
 * @param {(id: string) => ({active?: boolean}|null|undefined)} get  game.modules.get
 */
export function pickEncounterModule(get) {
  const found = ENCOUNTER_MODULES.map(m => ({ m, module: get(m.id) })).filter(x => x.module);
  return (found.find(x => x.module.active) ?? found[0])?.m ?? null;
}
