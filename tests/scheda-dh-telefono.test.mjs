// La scheda Daggerheart giocabile: il disegno del portale coi comandi attaccati e le carte sotto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { comandiDaRighe, conArmatura, conElimina, disegnoDh, fileCarta, fileDaOrigine, idsDi } from "../scripts/scheda-tavolo/dh/disegno.mjs";
import { vistaDh } from "../scripts/scheda-tavolo/portale/schede-dh.mjs";
import { testoDi, trova, tutti } from "../scripts/scheda-tavolo/portale/schede-vista.mjs";

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const esempio = () => JSON.parse(read("tests/fixtures/scheda-daggerheart.json"));
const conClasse = c => n => (n.props?.class ?? "").split(" ").includes(c);
const azione = a => n => n.props?.["data-action"] === a;
const IDS = { armi: ["a1", "a2"], loadout: ["c1", "c2"], inventario: ["o1"], capacita: ["f1"] };
const gioco = (extra = {}) => ({ mio: true, ids: IDS, arte: f => `/carte/${f}`, esperienze: [{ id: "e1" }, { id: "e2" }], ...extra });

test("chi non possiede il PG vede il disegno del portale, senza comandi", () => {
  const d = disegnoDh(esempio(), { comandi: { a1: [{ testo: "Attacca", dati: { "data-action": "useItem" } }] } });
  assert.equal(tutti(d, n => !!n.props?.["data-action"]).length, 0);
  for (const c of ["testata", "stemmi", "aureola", "soglie"]) {
    assert.deepEqual(trova(d, conClasse(c)), trova(vistaDh(esempio(), {}), conClasse(c)), c);
  }
});

test("i sei tratti tirano; senza dadi mostrano cosa tirare", () => {
  const tratti = o => tutti(disegnoDh(esempio(), gioco(o)), conClasse("medaglione"));
  assert.deepEqual(tratti().map(n => n.props["data-key"]), ["agility", "strength", "finesse", "instinct", "presence", "knowledge"]);
  assert.ok(tratti().every(n => n.props["data-action"] === "roll" && n.props["data-kind"] === "trait"));
  const fermi = tratti({ dadi: false, fissato: "finesse" });
  assert.ok(fermi.every(n => n.props["data-action"] === "pin"));
  assert.deepEqual(fermi.filter(conClasse("fs-fissato")).map(n => n.props["data-key"]), ["finesse"]);
});

test("PF, Stress, Speranza e armatura: ogni casella dice quale e'", () => {
  const d = disegnoDh(esempio(), gioco());
  for (const [risorsa, key] of [["pf", "hp"], ["stress", "stress"], ["speranza", "hope"]]) {
    const caselle = tutti(trova(d, n => n.props?.["data-risorsa"] === risorsa), conClasse("casella"));
    assert.deepEqual(caselle.map(c => [c.props["data-key"], c.props["data-box"]]), Array.from({ length: 6 }, (_, i) => [key, String(i + 1)]));
  }
  const risorse = trova(d, n => n.props?.["data-sezione"] === "risorse");
  assert.equal(tutti(risorse, n => n.props?.["data-key"] === "armor").length, 3);
});

test("le condizioni stanno chiuse, con le attive nel titolo", () => {
  const d = disegnoDh(esempio(), gioco({ condizioni: [{ id: "v", name: "Vulnerabile", active: true }, { id: "n", name: "Nascosto", active: false }], effetti: ["Benedizione"] }));
  const p = trova(d, n => n.tag === "details");
  assert.ok(!("open" in p.props));
  assert.deepEqual(trova(p, conClasse("fs-attive")).figli, ["Vulnerabile · Benedizione"]);
  assert.equal(tutti(p, n => n.props?.["data-action"] === "toggleStatus").length, 2);
});

test("le carte stanno sotto a tutto, fuori dalle tab, coi loro bottoni e il testo di riserva", () => {
  const d = disegnoDh(esempio(), gioco({ comandi: { c2: [{ testo: "Usa", dati: { "data-action": "useItem", "data-item-id": "c2" } }] } }));
  assert.ok(conClasse("pg-carte")(d.figli.at(-1)));
  assert.equal(trova(trova(d, conClasse("tab")), n => /carte/.test(n.props?.["data-tab"] ?? n.props?.["data-pannello"] ?? "")), null);
  const posti = tutti(d, conClasse("carta-posto"));
  assert.equal(posti.length, 2);
  assert.equal(trova(posti[0], azione("useItem")), null);
  assert.equal(trova(posti[1], azione("useItem")).props["data-item-id"], "c2");
  assert.equal(trova(posti[0], n => n.tag === "img").props.src, "/carte/core_domain_card_gifted_tracker.webp");
  assert.match(testoDi(trova(posti[0], conClasse("carta-testo"))), /tracking a specific creature/);
  const senza = disegnoDh(esempio(), gioco({ arte: () => null }));
  assert.equal(tutti(senza, conClasse("carta--testo")).length, 2);
  assert.doesNotMatch(testoDi(senza), /undefined|null|NaN|\[object/);
});

test("un PG con le sole carte: niente tab vuote", () => {
  const s = esempio();
  s.inventario = s.capacita = s.denaro = s.dh.armi = [];
  const d = disegnoDh(s, gioco());
  assert.equal(trova(d, conClasse("tab")), null);
  assert.equal(tutti(d, conClasse("carta")).length, 2);
  s.capacita = esempio().capacita;
  assert.equal(trova(disegnoDh(s, gioco()), conClasse("tab-pannello")).props["data-nascosto"], undefined);
});

test("le esperienze scelte si vedono, il danno passa da hpApply", () => {
  const d = disegnoDh(esempio(), gioco({ scelte: new Set(["e2"]) }));
  assert.deepEqual(tutti(d, conClasse("esperienza")).map(conClasse("fs-scelta")), [false, true]);
  const danno = trova(d, n => n.props?.["data-fs-chiave"] === "pf");
  assert.deepEqual(danno.info.dentro.flatMap(n => tutti(n, azione("hpApply"))).map(n => n.props["data-sign"]), ["-1", "1"]);
});

test("gli id seguono l'ordine del disegno, il vault a parte", () => {
  const i = (_id, type, system = {}) => ({ _id, type, system });
  assert.deepEqual(idsDi([i("1", "weapon"), i("2", "domainCard", { inVault: true }), i("3", "loot"), i("4", "domainCard"), i("5", "armor"), i("6", "class")]),
    { armi: ["1"], inventario: ["3", "5"], capacita: [], loadout: ["4"], vault: ["2"] });
});

test("i comandi di un oggetto dalle righe di Azioni e Oggetti", () => {
  const righe = [{ groups: [{ items: [
    { id: "c1.x", name: "Rovi: Stringi", action: "useItem", actionLabel: "Usa", cost: "1 Speranza", data: { "action-id": "x" }, toggle: { action: "toggleItem", label: "Nel vault" } },
    { id: "c1.y", name: "Rovi: Libera", action: "useItem", actionLabel: "Usa", data: { "action-id": "y" } },
    { id: "a1", name: "Arco", action: "useItem", actionLabel: "Attacca", data: { "action-id": "attack" }, damage: { messageId: "m1", label: "Danni" } },
    { id: "", name: "Disarmato", action: "useItem" }
  ] }] }];
  const c = comandiDaRighe(righe);
  assert.deepEqual(c.c1.map(b => b.testo), ["Stringi · 1 Speranza", "Nel vault", "Libera"]);
  assert.deepEqual(c.c1[0].dati, { "data-action": "useItem", "data-item-id": "c1.x", "data-action-id": "x" });
  assert.deepEqual(c.a1.map(b => [b.testo, b.primario]), [["Danni", true], ["Attacca", false]]);
  assert.deepEqual(comandiDaRighe(righe, { dadi: false }).c1.map(b => b.testo), ["Nel vault"]);
});

test("il file della carta: come sul portale, col dominio Dread a parte", () => {
  assert.equal(fileCarta("A Soldier's Bond", "blade"), "core_domain_card_a_soldiers_bond.webp");
  assert.equal(fileCarta("Umbral Veil", "dread"), "the_void_domain_card_umbral_veil.webp");
  assert.equal(fileCarta("", "sage"), null);
});

test("una carta col nome tradotto trova la sua illustrazione dalla provenienza", () => {
  const file = "core_domain_card_vicious_entangle.webp";
  assert.equal(fileDaOrigine("Compendium.daggerheart.domains.Item.qvpvTnkAoRn9vYO4"), file);
  assert.equal(fileDaOrigine("Compendium.world.domains-it.Item.qvpvTnkAoRn9vYO4"), file);
  assert.equal(fileDaOrigine(null), null);
  assert.equal(fileDaOrigine("Compendium.mio.carte.Item.constructor"), null);
});

test("il vestito scuro del resto dell'app sta tutto sotto la sua classe, e solo per Daggerheart", () => {
  assert.match(read("scripts/systems/daggerheart.mjs"), /night = true/);
  assert.ok(!/night\s*=/.test(read("scripts/systems/dnd5e.mjs")));
  const css = read("styles/companion-notte.css").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@font-face\s*\{[^}]*\}/g, "");
  const fuori = [...css.matchAll(/(?:^|[}{;])\s*([^@{};]+)\{/g)].map(m => m[1].trim()).filter(sel => !/fcp-notte/.test(sel));
  assert.deepEqual(fuori, []);
});

test("le carte vive: dritte al centro, mai oltre i gradi previsti, col riflesso dalla parte del mouse", async () => {
  const { nelloScorrere, sottoIlMouse } = await import("../scripts/scheda-tavolo/dh/carte-vive.mjs");
  for (const d of [0, 0.1, -0.15]) assert.equal(Math.abs(nelloScorrere(d).rx), 0);
  assert.equal(nelloScorrere(5).rx, nelloScorrere(1).rx);
  assert.ok(nelloScorrere(-1).rx > 0 && nelloScorrere(1).rx < 0);
  assert.deepEqual(sottoIlMouse(0.5, 0.5), { rx: 0, ry: 0, gx: 50, gy: 50 });
  assert.ok(sottoIlMouse(1, 0).rx > 0 && sottoIlMouse(1, 0).ry > 0 && sottoIlMouse(1, 0).gx === 100);
});

test("lo scudo dice l'armatura totale, non le caselle segnate", () => {
  const d = disegnoDh(conArmatura(esempio(), { value: 1, max: 4 }), gioco());
  const scudo = tutti(d, conClasse("stemma--scudo"))[1];
  const testi = n => (typeof n === "object" ? (n?.figli ?? []).flatMap(testi) : [String(n)]);
  assert.ok(testi(scudo).includes("4") && !testi(scudo).includes("1"), testi(scudo).join("|"));
  assert.equal(tutti(d, n => n.props?.["data-key"] === "armor").length, 4);
  const senza = esempio();
  assert.equal(conArmatura(senza, undefined), senza);
});

test("toccare una soglia segna i suoi PF: 1, 2, 3", () => {
  const soglie = g => tutti(disegnoDh(esempio(), g), conClasse("soglia")).map(n => [n.props["data-action"], n.props["data-key"], n.props["data-delta"]]);
  assert.deepEqual(soglie(gioco()), [["counter", "hp", "1"], ["counter", "hp", "2"], ["counter", "hp", "3"]]);
  assert.ok(soglie({}).every(([azione]) => azione === undefined));
});

test("Elimina su armi e inventario, non su carte e capacità; Togline 1 se ce n'è più d'uno", () => {
  const items = [
    { _id: "w", type: "weapon", system: {} }, { _id: "l", type: "loot", system: { quantity: 1 } },
    { _id: "c", type: "consumable", system: { quantity: 3 } }, { _id: "f", type: "feature", system: {} }, { _id: "d", type: "domainCard", system: {} }
  ];
  const comandi = conElimina({ w: [{ testo: "Equipaggia" }] }, items, { uno: "Togline 1", elimina: "Elimina" });
  assert.deepEqual(comandi.w.map(c => c.testo), ["Equipaggia", "Elimina"]);
  assert.deepEqual(comandi.l.map(c => c.testo), ["Elimina"]);
  assert.deepEqual(comandi.c.map(c => c.testo), ["Togline 1", "Elimina"]);
  assert.deepEqual(comandi.c[0].dati, { "data-action": "eliminaOggetto", "data-passo": "togli-uno", "data-item-id": "c" });
  assert.equal(comandi.f, undefined);
  assert.equal(comandi.d, undefined);
});
