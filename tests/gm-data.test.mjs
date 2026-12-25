import { test } from "node:test";
import assert from "node:assert/strict";
import { groupPacks, ownedBy, ownersOf, ownershipOf, roleKey, searchEntries, tidyOrder } from "../scripts/app/gm-data.mjs";

const utenti = [
  { id: "gm", name: "Master", isGM: true },
  { id: "anna", name: "Anna", isGM: false },
  { id: "luca", name: "Luca", isGM: false }
];

test("ownershipOf: la voce dell'utente, altrimenti quella di tutti", () => {
  assert.equal(ownershipOf({ default: 2, anna: 3 }, "anna"), 3);
  assert.equal(ownershipOf({ default: 2, anna: 3 }, "luca"), 2);
  assert.equal(ownershipOf({ default: 3, anna: 0 }, "anna"), 0, "uno 0 scritto per l'utente vince sul default");
  assert.equal(ownershipOf(undefined, "anna"), 0);
});

test("ownersOf: i giocatori proprietari, mai il master", () => {
  assert.deepEqual(ownersOf({ default: 0, anna: 3, gm: 3 }, utenti).map(u => u.name), ["Anna"]);
  assert.deepEqual(ownersOf({ default: 0, anna: 2 }, utenti), []);
  assert.deepEqual(ownersOf({ default: 3 }, utenti).map(u => u.name), ["Anna", "Luca"], "una scheda di tutti è di ogni giocatore");
});

test("ownedBy: solo le schede a nome dell'utente, non quelle di tutti", () => {
  const attori = [
    { name: "Khari", ownership: { default: 0, anna: 3 } },
    { name: "Mulo", ownership: { default: 3 } },
    { name: "Mira", ownership: { default: 0, anna: 2 } }
  ];
  assert.deepEqual(ownedBy(attori, "anna").map(a => a.name), ["Khari"]);
});

test("searchEntries: tutte le parole, in ogni ordine, senza accenti; prima chi inizia così", () => {
  const voci = ["Palla di fuoco", "Muro di fuoco", "Fuoco fatuo", "Città sommersa"].map(name => ({ name }));
  assert.deepEqual(searchEntries(voci, "fuoco").rows.map(v => v.name), ["Fuoco fatuo", "Muro di fuoco", "Palla di fuoco"]);
  assert.deepEqual(searchEntries(voci, "fuoco palla").rows.map(v => v.name), ["Palla di fuoco"]);
  assert.deepEqual(searchEntries(voci, "citta").rows.map(v => v.name), ["Città sommersa"]);
  assert.deepEqual(searchEntries(voci, "  ").rows.length, 4, "senza niente da cercare, tutte, per nome");
});

test("searchEntries: al massimo `cap` righe, ma il conto è di tutte", () => {
  const voci = Array.from({ length: 250 }, (_, i) => ({ name: `Goblin ${String(i).padStart(3, "0")}` }));
  const trovate = searchEntries(voci, "goblin", 100);
  assert.equal(trovate.rows.length, 100);
  assert.equal(trovate.total, 250);
  assert.equal(trovate.rows[0].name, "Goblin 000");
  assert.equal(voci[0].name, "Goblin 000", "l'elenco dato non viene riordinato");
});

test("groupPacks: creature, oggetti, diari, tabelle; poi il resto per nome", () => {
  const compendi = [
    { id: "a", label: "Scene", type: "Scene", count: 2 },
    { id: "b", label: "Incantesimi", type: "Item", count: 300 },
    { id: "c", label: "Mostri", type: "Actor", count: 200 },
    { id: "d", label: "Armi", type: "Item", count: 40 },
    { id: "e", label: "Macro", type: "Macro", count: 1 }
  ];
  const gruppi = groupPacks(compendi, type => `[${type}]`);
  assert.deepEqual(gruppi.map(g => g.title), ["[Actor]", "[Item]", "[Macro]", "[Scene]"]);
  assert.deepEqual(gruppi[1].packs.map(p => p.label), ["Armi", "Incantesimi"]);
});

test("roleKey: i ruoli di Foundry per nome", () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(roleKey), ["None", "Player", "Trusted", "Assistant", "Gamemaster"]);
  assert.equal(roleKey(undefined), "Player");
});

test("tidyOrder: dal banco alla scheda di un PG, via le parti del banco e le altre in ordine", () => {
  const ordine = ["header", "notes", "actors", "packs", "users", "sheet", "actions", "inventory", "chat", "map", "modes", "nav", "pad"];
  const nascoste = ["notes", "actors", "packs", "users", "map", "pad"];
  // Foundry ha sostituito header, chat e nav al loro posto e accodato le parti nuove.
  const presenti = ["header", "notes", "actors", "packs", "users", "chat", "nav", "sheet", "actions", "inventory", "modes"];
  const esito = tidyOrder(presenti, ordine, nascoste);
  assert.deepEqual(esito.remove, ["notes", "actors", "packs", "users"]);
  assert.deepEqual(esito.sorted, ["header", "sheet", "actions", "inventory", "chat", "modes", "nav"]);
  assert.equal(esito.moved, true);
});

test("tidyOrder: un render qualunque non sposta niente", () => {
  const ordine = ["header", "notes", "actors", "chat", "nav"];
  const esito = tidyOrder(["header", "notes", "actors", "chat", "nav"], ordine, ["sheet"]);
  assert.deepEqual(esito.remove, []);
  assert.equal(esito.moved, false);
});
