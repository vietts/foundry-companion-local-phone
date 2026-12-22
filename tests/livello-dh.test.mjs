// Le regole del passaggio di livello di Daggerheart (level-up-dh/scelte.mjs), sui ranghi del sistema.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../scripts/level-up-dh/scelte.mjs";

const TRATTI = ["agility", "strength", "finesse", "instinct", "presence", "knowledge"];
const PG = { tratti: TRATTI, esperienze: 3 };
const opz = (type, checkboxSelections, extra = {}) => ({ label: type, type, checkboxSelections, minCost: 1, subType: null, ...extra });
const comuni = () => ({
  trait: opz("trait", 3, { amount: 2 }), hitPoint: opz("hitPoint", 2, { value: 1 }), stress: opz("stress", 2, { value: 1 }),
  experience: opz("experience", 1, { value: 1, amount: 2 }), domainCard: opz("domainCard", 1, { amount: 1 }), evasion: opz("evasion", 1, { value: 1 })
});
const alti = () => ({ ...comuni(), subclass: opz("subclass", 1), proficiency: opz("proficiency", 2, { minCost: 2, value: 1 }), multiclass: opz("multiclass", 2, { minCost: 2 }) });

/** Come esce da DhLevelup.toObject(): i livelli gia' fatti piu' quello nuovo. */
function dati(livello, passate = {}) {
  const levels = {};
  for (let n = 2; n <= livello; n++) {
    const primo = [2, 5, 8].includes(n);
    levels[n] = {
      maxSelections: 2,
      achievements: { experiences: primo ? { [`exp${n}`]: { name: n < livello ? "Fatta" : "", modifier: 2 } } : {}, domainCards: { [`c${n}`]: { uuid: n < livello ? `x.${n}` : null, itemUuid: null, level: n } }, proficiency: primo ? 1 : null },
      choices: passate[n] ?? {}
    };
  }
  return {
    tiers: {
      2: { name: "2", belongingLevels: [2, 3, 4].filter(n => n <= livello), options: comuni() },
      3: { name: "3", belongingLevels: [5, 6, 7].filter(n => n <= livello), options: alti() },
      4: { name: "4", belongingLevels: [8, 9, 10].filter(n => n <= livello), options: alti() }
    }, levels, startLevel: livello, currentLevel: livello, endLevel: livello
  };
}
const voce = (d, rango, chiave) => R.opzioni(d, PG).find(g => g.rango === rango).voci.find(v => v.chiave === chiave);
const tratto = (tier, data) => ({ tier, minCost: 1, amount: 2, data, secondaryData: {}, type: "trait" });

test("livello 2: pagine, scelte e completamento", () => {
  let d = dati(2);
  assert.deepEqual(R.pagine(d).map(p => p.id), ["apertura", "nuovaEsperienza", "avanzamenti", "carta:0", "fine"]);
  assert.deepEqual(R.opzioni(d, PG).map(g => g.rango), [2]);
  d = R.nominaEsperienza(d, "exp2", "   ");
  assert.equal(R.pagine(d)[1].fatta, false, "solo spazi non e' un nome");
  d = R.nominaEsperienza(d, "exp2", "Guida");
  d = R.prendi(R.prendi(d, 2, "trait", PG), 2, "domainCard", PG);
  assert.equal(R.puntiLiberi(d), 0);
  assert.equal(R.prendi(d, 2, "stress", PG), d, "senza punti non si prende altro");
  assert.deepEqual(R.pagine(d).map(p => p.id), ["apertura", "nuovaEsperienza", "avanzamenti", "tratti", "carta:0", "carta:1", "fine"]);
  d = R.alterna(R.alterna(d, "trait", "agility"), "trait", "strength");
  assert.equal(R.alterna(d, "trait", "finesse"), d, "non piu' di due");
  const [a, b] = R.carteDaScegliere(d);
  d = R.scegliCarta(R.scegliCarta(d, a, "Compendium.p.a.Item.1"), b, "Compendium.p.a.Item.2");
  assert.ok(R.completo(d));
  assert.deepEqual(d.levels[2].choices.trait, { 1: { ...tratto(2, ["agility", "strength"]), value: undefined, subType: null } });
  assert.deepEqual(d.levels[2].choices.domainCard[1].data, ["Compendium.p.a.Item.2"]);
});

test("i dati di partenza non cambiano mai", () => {
  const d = dati(2), copia = structuredClone(d);
  R.prendi(d, 2, "trait", PG); R.nominaEsperienza(d, "exp2", "x"); R.scegliCarta(d, R.carteDaScegliere(d)[0], "u");
  assert.deepEqual(d, copia);
});

test("due volte Tratti nello stesso livello: quattro tratti diversi in due caselle; lasciandone una restano i suoi", () => {
  let d = R.prendi(R.prendi(dati(3), 2, "trait", PG), 2, "trait", PG);
  for (const k of TRATTI) d = R.alterna(d, "trait", k);
  assert.deepEqual(Object.values(d.levels[3].choices.trait).map(s => s.data), [["agility", "strength"], ["finesse", "instinct"]]);
  d = R.alterna(d, "trait", "agility");
  assert.deepEqual(R.posti(d, "trait"), { max: 4, scelti: ["strength", "finesse", "instinct"] });
  d = R.lascia(d, 2, "trait");
  assert.deepEqual(R.posti(d, "trait"), { max: 2, scelti: ["strength", "finesse"] });
  assert.deepEqual(R.lascia(d, 2, "trait").levels[3].choices, {});
});

test("i tratti segnati restano fermi nel rango e si liberano in quello dopo", () => {
  const passate = { 2: { trait: { 1: tratto(2, ["agility", "strength"]) } } };
  assert.deepEqual(R.trattiLiberi(dati(3, passate), TRATTI), ["finesse", "instinct", "presence", "knowledge"]);
  assert.deepEqual(R.trattiLiberi(dati(5, passate), TRATTI), TRATTI);
  const finiti = { 2: { trait: { 1: tratto(2, ["agility", "strength"]), 2: tratto(2, ["finesse", "instinct"]) } }, 3: { trait: { 3: tratto(2, ["presence", "knowledge"]) } } };
  assert.equal(voce(dati(4, finiti), 2, "trait").blocco, "finita");
});

test("le caselle gia' usate si contano, e una scelta di un altro livello non si toglie", () => {
  const d = dati(3, { 2: { evasion: { 1: { tier: 2, minCost: 1, value: "1", data: [], type: "evasion" } } } });
  assert.deepEqual([voce(d, 2, "evasion").usate, voce(d, 2, "evasion").blocco], [1, "finita"]);
  assert.equal(R.lascia(d, 2, "evasion"), d);
});

test("livello 5: la stessa opzione da due ranghi non si sovrascrive", () => {
  let d = R.prendi(dati(5), 2, "evasion", PG);
  assert.equal(voce(d, 3, "evasion").blocco, "stessoLivello");
  assert.equal(R.prendi(d, 3, "evasion", PG), d);
  d = R.prendi(R.prendi(dati(5), 2, "hitPoint", PG), 3, "hitPoint", PG);
  assert.deepEqual(Object.entries(d.levels[5].choices.hitPoint).map(([nr, s]) => [nr, s.tier]), [["1", 2], ["2", 3]]);
});

test("Competenza costa due avanzamenti e si prende una volta per rango", () => {
  let d = R.prendi(dati(5), 3, "stress", PG);
  assert.equal(voce(d, 3, "proficiency").blocco, "costa");
  d = R.prendi(R.lascia(d, 3, "stress"), 3, "proficiency", PG);
  assert.equal(R.puntiLiberi(d), 0);
  assert.deepEqual(Object.keys(d.levels[5].choices.proficiency), ["1"]);
  assert.equal(voce(dati(6, { 5: d.levels[5].choices }), 3, "proficiency").blocco, "finita");
});

test("sottoclasse: prima Specializzazione, poi Maestria; la multiclasse resta alla finestra originale", () => {
  let d = R.prendi(dati(5), 3, "subclass", PG);
  assert.equal(R.pagine(d).find(p => p.id === "sottoclasse").fatta, false);
  d = R.scegliSottoclasse(d, "Actor.a.Item.s");
  assert.deepEqual(d.levels[5].choices.subclass[1].secondaryData, { featureState: "2", isMulticlass: "false" });
  let e = R.scegliSottoclasse(R.prendi(dati(8, { 5: d.levels[5].choices }), 4, "subclass", PG), "Actor.a.Item.s");
  assert.equal(e.levels[8].choices.subclass[1].secondaryData.featureState, "3");
  assert.equal(voce(dati(5), 3, "multiclass").blocco, "multiclasse");
});

test("la carta in piu' di un rango vecchio si ferma al livello di quel rango", () => {
  const d = R.prendi(R.prendi(dati(6), 2, "domainCard", PG), 3, "evasion", PG);
  // nei dati veri i livelli del rango 2 sono 2-4
  assert.deepEqual(R.carteDaScegliere(d).map(c => c.limite), [6, 4]);
});

test("carte: dominio, livello, doppioni inglese/italiano e carte che il PG ha gia'", () => {
  const c = (uuid, name, domain, level) => ({ uuid, name, system: { domain, level } });
  const tutte = [
    c("Compendium.daggerheart.domains.Item.aaa", "Whirlwind", "blade", 1), c("Compendium.world.domains-it.Item.aaa", "Turbine", "blade", 1),
    c("Compendium.world.domains-it.Item.bbb", "Mia", "blade", 1), c("Compendium.world.domains-it.Item.ccc", "Alta", "blade", 3),
    c("Compendium.world.domains-it.Item.ddd", "Altrui", "sage", 1), c("Compendium.world.domains-it.Item.eee", "Meta", "bone", 2),
    c("Compendium.world.domains-it.Item.fff", "Già presa", "blade", 2), c("Compendium.world.domains-it.Item.ggg", "Còlpo", "blade", 2)
  ];
  const o = { domini: [{ id: "blade" }, { id: "bone", meta: true }], sue: [{ name: "My own", origine: "Compendium.daggerheart.domains.Item.bbb" }, { name: "colpo" }], prese: ["Compendium.world.domains-it.Item.fff"], limite: 2, livello: 2 };
  assert.deepEqual(R.carteAdatte(tutte, o).map(x => x.name), ["Turbine"]);
  assert.deepEqual(R.carteAdatte([...tutte].reverse(), { ...o, limite: 4, livello: 4 }).map(x => x.name), ["Alta", "Meta", "Turbine"]);
});

test("prima → dopo: soglie, competenza, tratti, Esperienza nuova gia' aumentata", () => {
  let d = R.nominaEsperienza(dati(2), "exp2", " Guida ");
  d = R.prendi(R.prendi(d, 2, "experience", PG), 2, "hitPoint", PG);
  d = R.alterna(R.alterna(d, "experience", "exp2"), "experience", "e1");
  const pg = { competenza: 1, soglie: { maggiore: 6, grave: 13 }, armatura: true, pf: 6, stress: 6, evasione: 10, tratti: {}, esperienze: { e1: { name: "Ladro", value: 2 } } };
  const { righe, esperienze } = R.primaDopo(d, pg);
  assert.deepEqual(righe.map(r => [r.chiave ?? r.esperienza, r.prima, r.dopo]), [["livello", 1, 2], ["competenza", 1, 2], ["sogliaMaggiore", 6, 7], ["sogliaGrave", 13, 14], ["pf", 6, 7], ["Ladro", 2, 3]]);
  assert.deepEqual(esperienze, [{ nome: "Guida", valore: 3 }]);
  assert.equal(R.primaDopo(d, { ...pg, armatura: false }).righe.find(r => r.chiave === "sogliaGrave").dopo, 15);
});
