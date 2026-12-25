// La scheda D&D 5e sul telefono: il disegno del portale (lo stesso della Scheda del tavolo) coi comandi attaccati.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { comandiDnd, disegnoDnd } from "../scripts/scheda-tavolo/dnd/disegno.mjs";
import { vistaDnd } from "../scripts/scheda-tavolo/portale/schede-dnd.mjs";
import { testoDi, trova, tutti } from "../scripts/scheda-tavolo/portale/schede-vista.mjs";

const esempio = () => JSON.parse(readFileSync(new URL("./fixtures/scheda-dnd5e.json", import.meta.url), "utf8"));
const conClasse = c => n => (n.props?.class ?? "").split(" ").includes(c);
const azione = a => n => n.props?.["data-action"] === a;
const risorsa = r => n => n.props?.["data-risorsa"] === r;
const gioco = (extra = {}) => ({ mio: true, ...extra });

test("chi non possiede il PG vede il disegno del portale, senza comandi", () => {
  const d = disegnoDnd(esempio(), { comandi: { x: [{ testo: "Attacca", dati: { "data-action": "useItem" } }] } });
  assert.equal(tutti(d, n => !!n.props?.["data-action"]).length, 0);
  assert.deepEqual(trova(d, conClasse("pg-cuore")), trova(vistaDnd(esempio(), {}), conClasse("pg-cuore")));
});

test("caratteristiche, tiri salvezza, abilita' e iniziativa tirano; senza dadi mostrano cosa tirare", () => {
  const d = disegnoDnd(esempio(), gioco());
  const med = tutti(d, n => !!n.props?.["data-car"]);
  assert.deepEqual(med.map(n => [n.props["data-action"], n.props["data-kind"], n.props["data-key"]]),
    ["str", "dex", "con", "int", "wis", "cha"].map(k => ["roll", "ability", k]));
  assert.deepEqual(med.map(n => trova(n, conClasse("medaglione-ts")).props).map(p => [p["data-kind"], p["data-key"]]),
    ["str", "dex", "con", "int", "wis", "cha"].map(k => ["save", k]));
  const voci = tutti(d, conClasse("abilita-voce"));
  assert.equal(voci.length, 18);
  assert.ok(voci.every(n => n.props["data-action"] === "roll" && n.props["data-kind"] === "skill" && /^[a-z]{3}$/.test(n.props["data-key"])));
  assert.equal(tutti(d, n => n.props?.["data-kind"] === "initiative").length, 1);

  const fermo = disegnoDnd(esempio(), gioco({ dadi: false, fissato: "save:wis" }));
  assert.equal(tutti(fermo, azione("roll")).length, 0);
  assert.deepEqual(tutti(fermo, conClasse("fs-fissato")).map(n => n.props["data-key"]), ["save:wis"]);
  assert.ok(trova(fermo, n => n.props?.["data-key"] === "init" && n.props["data-action"] === "pin"));
  assert.ok(trova(fermo, n => n.props?.["data-key"] === "skill:prc"));
});

test("gli slot si segnano casella per casella, con la chiave dell'adattatore", () => {
  const s = esempio();
  s.dnd.incantesimi.patto = { livello: 2, valore: 1, max: 2 };
  const d = disegnoDnd(s, gioco());
  const primo = s.dnd.incantesimi.slot[0];
  const caselle = tutti(trova(d, risorsa(`slot-${primo.livello}`)), conClasse("casella"));
  assert.deepEqual(caselle.map(c => [c.props["data-action"], c.props["data-key"], c.props["data-box"]]),
    Array.from({ length: primo.max }, (_, i) => ["counter", `slot:spell${primo.livello}`, String(i + 1)]));
  assert.deepEqual(tutti(trova(d, risorsa("slot-pact")), conClasse("casella")).map(c => c.props["data-key"]), ["slot:pact", "slot:pact"]);
});

test("il cuore apre danno e cura; i dadi vita le loro caselle e il tiro", () => {
  const d = disegnoDnd(esempio(), gioco({ dadiVita: { valore: 2, max: 5, dadi: "d8" } }));
  const cuore = trova(d, conClasse("stemma--cuore"));
  assert.equal(cuore.props["data-fs-chiave"], "pf");
  const dentro = { tag: "div", props: {}, figli: cuore.info.dentro };
  assert.equal(trova(dentro, n => n.tag === "input").props.name, "hpAmount");
  assert.deepEqual(tutti(dentro, azione("hpApply")).map(n => n.props["data-sign"]), ["-1", "1"]);
  assert.equal(tutti(dentro, azione("hpTemp")).length, 1);

  const dv = trova(d, n => n.props?.["data-fs-chiave"] === "dadi-vita");
  const suo = { tag: "div", props: {}, figli: dv.info.dentro };
  assert.deepEqual(tutti(suo, conClasse("casella")).map(c => [c.props["data-key"], c.props["data-box"]]), [1, 2, 3, 4, 5].map(n => ["hd", String(n)]));
  assert.equal(trova(suo, n => n.props?.["data-kind"] === "hitDie").props["data-action"], "roll");
  const finiti = disegnoDnd(esempio(), gioco({ dadiVita: { valore: 0, max: 5, dadi: "d8" } }));
  assert.equal(trova({ tag: "div", props: {}, figli: trova(finiti, n => n.props?.["data-fs-chiave"] === "dadi-vita").info.dentro }, n => n.props?.["data-kind"] === "hitDie"), null);
});

test("a 0 PF compaiono i tiri contro la morte; la concentrazione ha il suo tiro e si interrompe", () => {
  const vivo = disegnoDnd(esempio(), gioco());
  assert.equal(trova(vivo, n => n.props?.["data-sezione"] === "morte"), null);
  assert.equal(trova(vivo, n => n.props?.["data-sezione"] === "concentrazione"), null);

  const d = disegnoDnd(esempio(), gioco({ morte: { successi: 1, fallimenti: 2 }, concentrazione: "Raggio di luna" }));
  const vita = trova(d, conClasse("pg-vita"));
  assert.deepEqual(vita.figli.slice(0, 2).map(n => n.props["data-sezione"]), ["morte", "concentrazione"]);
  const morte = vita.figli[0];
  assert.deepEqual(tutti(morte, conClasse("casella")).map(c => `${c.props["data-key"]}:${c.props["data-box"]}:${conClasse("piena")(c)}`),
    ["death.success:1:true", "death.success:2:false", "death.success:3:false", "death.failure:1:true", "death.failure:2:true", "death.failure:3:false"]);
  assert.ok(trova(morte, n => n.props?.["data-kind"] === "deathSave"));
  assert.match(testoDi(vita.figli[1]), /Raggio di luna/);
  assert.ok(trova(vita.figli[1], azione("endConcentration")));
  assert.ok(trova(vita.figli[1], n => n.props?.["data-kind"] === "concentration"));

  const fermo = disegnoDnd(esempio(), gioco({ dadi: false, morte: { successi: 0, fallimenti: 0 }, concentrazione: "X" }));
  assert.equal(tutti(fermo, azione("roll")).length, 0);
  assert.ok(trova(fermo, azione("endConcentration")));
});

test("ogni icona trova il suo oggetto per nome e porta i suoi bottoni", () => {
  const s = esempio();
  const arma = s.dnd.armi[0].nome;
  const inc = s.dnd.incantesimi.elenco[0].nome;
  const d = disegnoDnd(s, gioco({
    oggetti: { armi: [{ id: "altro", name: "Non c'entra" }, { id: "a1", name: arma }], incantesimi: [{ id: "i1", name: inc }] },
    comandi: { a1: [{ testo: "Attacca · +4", primario: true, dati: { "data-action": "useItem", "data-item-id": "a1" } }] }
  }));
  const icona = trova(d, n => n.props?.["data-fs-chiave"] === "a1");
  assert.equal(icona.props["aria-label"], arma);
  assert.equal(trova({ tag: "div", props: {}, figli: icona.info.dentro }, azione("useItem")).props["data-item-id"], "a1");
  assert.equal(trova(d, n => n.props?.["data-fs-chiave"] === "i1").props["aria-label"], inc);
  assert.doesNotMatch(testoDi(d), /undefined|NaN|\[object/);
});

test("riposi e livello in fondo alla colonna, «scegli incantesimi» accanto a CD e attacco, le condizioni chiuse", () => {
  const azioni = [
    { testo: "Sali al livello 6", dati: { "data-action": "levelUp", "data-class-id": "c" } },
    { testo: "Riposo breve", dati: { "data-action": "rest", "data-kind": "short" } },
    { dove: "incantesimi", testo: "Scegli incantesimi", dati: { "data-action": "addSpells", "data-class-id": "c" } }
  ];
  const d = disegnoDnd(esempio(), gioco({ azioni, condizioni: [{ id: "prone", name: "Prono", active: true }], effetti: ["Benedizione"] }));
  const vita = trova(d, conClasse("pg-vita"));
  assert.deepEqual(vita.figli.at(-1).figli.map(n => n.props["data-action"]), ["levelUp", "rest"]);
  assert.ok(trova(trova(d, conClasse("inc-testa")), azione("addSpells")));
  const pieghe = trova(d, n => n.tag === "details");
  assert.deepEqual(trova(pieghe, conClasse("fs-attive")).figli, ["Prono · Benedizione"]);

  const s = esempio();
  s.dnd.incantesimi.elenco = [];
  const senza = disegnoDnd(s, gioco({ azioni }));
  assert.deepEqual(trova(senza, conClasse("pg-vita")).figli.at(-1).figli.map(n => n.props["data-action"]), ["levelUp", "rest", "addSpells"]);
});

test("i bottoni dalle righe dell'adattatore: un'attivita' un bottone, niente doppioni, senza dadi solo equipaggia", () => {
  const elenchi = [{ groups: [
    { items: [{ id: "onda", name: "Onda tonante", action: "useItem", actionLabel: "Lancia", badge: { text: "CD 14 Des" }, data: {}, reaction: true }] },
    { items: [{ id: "bastone", name: "Bastone", action: "useItem", actionLabel: "Attacca", badge: { text: "+4" }, data: {} }] },
    { items: [{ id: "onda", name: "Onda tonante", action: "useItem", actionLabel: "Lancia", badge: { text: "CD 14 Des" }, data: {} }] },
    { items: [
      { id: "forma.a1", itemId: "forma", name: "Forma animale", action: "useActivity", actionLabel: "Usa", uses: { value: 1, max: 2 }, data: { activity: "a1" } },
      { id: "forma.a2", itemId: "forma", name: "Guarigione lunare", action: "useActivity", actionLabel: "Usa", uses: { value: 1, max: 2 }, data: { activity: "a2" } },
      { id: "pozione", name: "Pozione", action: "useItem", actionLabel: "Usa", uses: { value: 1, max: 1 }, data: {} }
    ] }
  ] }, { groups: [
    { items: [{ id: "bastone", name: "Bastone", toggle: { action: "toggleItem", label: "Togli" } }] },
    { spellbook: true, items: [], levels: [] }
  ] }];
  const c = comandiDnd(elenchi);
  assert.deepEqual(c.onda.map(b => b.testo), ["Lancia · CD 14 Des"]);
  assert.deepEqual(c.bastone.map(b => [b.testo, b.primario, b.dati["data-action"]]), [["Attacca · +4", true, "useItem"], ["Togli", false, "toggleItem"]]);
  assert.deepEqual(c.forma.map(b => [b.testo, b.dati["data-item-id"], b.dati["data-activity"]]),
    [["Forma animale", "forma.a1", "a1"], ["Guarigione lunare", "forma.a2", "a2"]]);
  assert.deepEqual(c.pozione.map(b => b.testo), ["Usa · 1/1"]);
  const fermi = comandiDnd(elenchi, { dadi: false });
  assert.deepEqual(Object.entries(fermi).filter(([, v]) => v.length).map(([k, v]) => [k, v.map(b => b.dati["data-action"])]), [["bastone", ["toggleItem"]]]);
});
