// I tiri dalla Scheda del tavolo: cosa si legge da data-fs-tiro, il verbo del bottone, e che il disegno del portale
// abbia ancora gli agganci che tiri.mjs cerca (se il portale li cambia, qui si vede).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { leggiTiro, tira, usoDi } from "../scripts/scheda-tavolo/tiri.mjs";
import { vistaDnd } from "../scripts/scheda-tavolo/portale/schede-dnd.mjs";
import { trova, tutti, testoDi } from "../scripts/scheda-tavolo/portale/schede-vista.mjs";

const esempio = () => JSON.parse(readFileSync(new URL("./fixtures/scheda-dnd5e.json", import.meta.url), "utf8"));
const conClasse = c => n => (n.props?.class ?? "").split(" ").includes(c);

test("data-fs-tiro: prove, salvezza, abilità, iniziativa; il resto no", () => {
  assert.deepEqual(leggiTiro("ability:str"), { tipo: "ability", chiave: "str" });
  assert.deepEqual(leggiTiro("save:wis"), { tipo: "save", chiave: "wis" });
  assert.deepEqual(leggiTiro("skill:ath"), { tipo: "skill", chiave: "ath" });
  assert.deepEqual(leggiTiro("initiative"), { tipo: "initiative", chiave: null });
  for (const x of ["ability:xyz", "save:", "skill:", "skill:a.b", "deathSave", "", undefined, null]) assert.equal(leggiTiro(x), null, String(x));
});

test("il bottone: Lancia per gli incantesimi, Attacca per le armi, Usa per il resto; niente senza attività", () => {
  assert.equal(usoDi({ tipo: "spell", attivita: 1 }), "lancia");
  assert.equal(usoDi({ tipo: "weapon", attivita: 2 }), "attacca");
  assert.equal(usoDi({ tipo: "feat", attivita: 1 }), "usa");
  assert.equal(usoDi({ tipo: "consumable", attivita: 1 }), "usa");
  assert.equal(usoDi({ tipo: "spell", attivita: 0 }), null);
  assert.equal(usoDi({ tipo: "feat", attivita: undefined }), null);
});

test("i tiri passano l'evento a dnd5e, come la sua scheda", () => {
  const chiamate = [];
  const finto = new Proxy({}, { get: (_, nome) => (...args) => chiamate.push([nome, ...args]) });
  const ev = { shiftKey: true };
  tira(finto, { tipo: "ability", chiave: "str" }, ev);
  tira(finto, { tipo: "save", chiave: "dex" }, ev);
  tira(finto, { tipo: "skill", chiave: "ste" }, ev);
  tira(finto, { tipo: "initiative", chiave: null }, ev);
  assert.deepEqual(chiamate, [
    ["rollAbilityCheck", { ability: "str", event: ev }],
    ["rollSavingThrow", { ability: "dex", event: ev }],
    ["rollSkill", { skill: "ste", event: ev }],
    ["rollInitiativeDialog", { event: ev }]
  ]);
});

test("il disegno ha gli agganci dei tiri: medaglioni con data-car e tondo del TS, abilità nell'ordine del ponte, iniziativa per prima", () => {
  const s = esempio();
  const albero = vistaDnd(s, { img: p => p });
  const med = tutti(albero, conClasse("medaglione--car"));
  assert.equal(med.length, 6);
  for (const m of med) {
    assert.match(m.props["data-car"], /^(str|dex|con|int|wis|cha)$/);
    assert.ok(trova(m, conClasse("medaglione-ts")));
  }
  const sez = trova(albero, conClasse("sez--abilita"));
  const voci = tutti(sez, conClasse("abilita-voce"));
  assert.equal(voci.length, s.dnd.abilita.length);
  voci.forEach((v, i) => assert.equal(testoDi(trova(v, conClasse("abilita-nome"))), s.dnd.abilita[i].nome));
  assert.ok(s.dnd.abilita.every(a => /^[a-z]{3}$/.test(a.id)));
  const dati = trova(trova(albero, conClasse("pg-vita")), conClasse("dati"));
  const primo = tutti(dati, conClasse("dato"))[0];
  assert.match(testoDi(primo), /Iniziativa/);
});

test("incantesimi e capacità hanno le icone .ic a cui si attacca il bottone d'uso", () => {
  const albero = vistaDnd(esempio(), { img: p => p });
  for (const sez of ["sez--incantesimi", "sez--capacita", "sez--armi"]) {
    const s = trova(albero, conClasse(sez));
    assert.ok(s, sez);
    assert.ok(tutti(s, conClasse("ic")).length > 0, sez);
  }
});
