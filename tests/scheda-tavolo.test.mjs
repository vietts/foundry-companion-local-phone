// La scheda del tavolo (dnd5e): regole degli slot, disegno dal PG d'esempio del ponte, CSS trasformato, copie allineate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { percorsoSlot, prossimoValoreSlot, sfondoPer } from "../scripts/scheda-tavolo/regole.mjs";
import { vistaDnd } from "../scripts/scheda-tavolo/portale/schede-dnd.mjs";
import { trova, tutti, testoDi } from "../scripts/scheda-tavolo/portale/schede-vista.mjs";
import { corpoInfo } from "../scripts/scheda-tavolo/monta.mjs";
import { estraiAt, fontiPresenti, sincronizza, trasformaCss } from "../tools/sincronizza-scheda.mjs";

const esempio = () => JSON.parse(readFileSync(new URL("./fixtures/scheda-dnd5e.json", import.meta.url), "utf8"));
const conClasse = c => n => (n.props?.class ?? "").split(" ").includes(c);

test("slot: toccare l'ultima piena la svuota, un'altra riempie fino a lei (come dnd5e)", () => {
  assert.equal(prossimoValoreSlot(3, 3), 2);
  assert.equal(prossimoValoreSlot(1, 3), 1);
  assert.equal(prossimoValoreSlot(4, 2), 4);
  assert.equal(prossimoValoreSlot(1, 1), 0);
});

test("slot: la fila dice dove scrivere, il patto compreso", () => {
  assert.equal(percorsoSlot("slot-3"), "system.spells.spell3.value");
  assert.equal(percorsoSlot("slot-pact"), "system.spells.pact.value");
  assert.equal(percorsoSlot("pf"), null);
  assert.equal(percorsoSlot("slot-10"), null);
  assert.equal(percorsoSlot(undefined), null);
});

test("lo sfondo resta lo stesso per lo stesso attore, fra 1 e 4", () => {
  assert.equal(sfondoPer("abc"), sfondoPer("abc"));
  for (const id of ["a", "b", "Niffer123", "", null]) assert.ok(sfondoPer(id) >= 1 && sfondoPer(id) <= 4);
});

test("il disegno del PG d'esempio: incantesimi con file di slot e, col patto, la fila del patto", () => {
  const s = esempio();
  s.dnd.incantesimi.patto = { livello: 2, valore: 2, max: 2 };
  const albero = vistaDnd(s, { img: p => p });
  const slot = tutti(albero, n => /^slot-/.test(n.props?.["data-risorsa"] ?? ""));
  assert.ok(slot.length >= 2);
  for (const f of slot) assert.ok(percorsoSlot(f.props["data-risorsa"]), f.props["data-risorsa"]);
  assert.ok(trova(albero, n => n.props?.["data-risorsa"] === "slot-pact"));
  assert.doesNotMatch(testoDi(albero), /undefined|null|NaN|\[object/);
});

test("il riquadro descrittivo: titolo, righe e testo con grassetto", () => {
  const c = corpoInfo({ titolo: "Sonno", sotto: "Ammaliamento", righe: [["Tempo", "1 azione"]], testo: "Uno **forte** sonno" });
  assert.match(testoDi(c), /Sonno/);
  assert.ok(trova(c, n => n.tag === "strong"));
  assert.ok(trova(c, conClasse("info-righe")));
});

test("CSS: @font-face e @keyframes fuori, misure della finestra, tutto sotto la cornice", () => {
  const src = '@font-face{font-family:"Fell";src:url("/portale/assets/fonts/x.woff2")}\n:root{--a:1}\nhtml{background:red}\n'
    + "body.schede{margin:0}\nbody.schede::before{content:\"\"}\n@keyframes sale{from{opacity:0}to{opacity:1}}\n"
    + "@media (min-width:1000px){.pg{display:grid}}\n.ic{color:red}";
  const out = trasformaCss(src);
  assert.match(out, /^@font-face\{[^}]*url\("vendor\/x\.woff2"\)/m);
  assert.match(out, /^@keyframes sale\{from\{opacity:0\}to\{opacity:1\}\}/m);
  assert.match(out, /@container fs \(min-width:1000px\)/);
  assert.doesNotMatch(out, /@media \(min-width/);
  assert.doesNotMatch(out, /html\{|:root|body\.schede/);
  assert.match(out, /\.fs-fondo::before\{/);
  const corpo = out.slice(out.indexOf(".fs-cornice:not(#fs-mai){"));
  assert.equal(estraiAt(corpo, "font-face").presi.length, 0);
  assert.equal((out.match(/\{/g) ?? []).length, (out.match(/\}/g) ?? []).length);
});

test("le copie del ponte e del portale sono allineate agli originali", { skip: !fontiPresenti() && "repo del ponte o del portale assenti" }, () => {
  assert.deepEqual(sincronizza({ controlla: true }), [], "rifai `node tools/sincronizza-scheda.mjs`");
});

for (const foglio of ["tema-tavolo.css", "level-up-guidato.css", "livello-dh.css"]) test(`${foglio}: ogni regola resta sotto fs-tema`, () => {
  const css = readFileSync(new URL(`../styles/${foglio}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  // Le virgole dentro :is(...) non separano selettori.
  const dividi = t => { const out = [""]; let p = 0; for (const c of t) { if (c === "(") p++; if (c === ")") p--; if (c === "," && !p) out.push(""); else out[out.length - 1] += c; } return out; };
  const selettori = [...css.matchAll(/([^{}]+)\{/g)].flatMap(m => dividi(m[1])).map(s => s.trim()).filter(Boolean);
  assert.ok(selettori.length > 20);
  for (const s of selettori) assert.match(s, /^(\.application\.fs-tema|#fcp-picker\.fs-tema)/, s);
});

test("dopo il riposo lungo preparano mago, paladino, ranger; bardo e warlock no", async () => {
  const { preparaDopoRiposo } = await import("../scripts/scheda-tavolo/regole.mjs");
  for (const c of ["wizard", "paladin", "ranger", "cleric", "druid"]) assert.equal(preparaDopoRiposo(c), true, c);
  for (const c of ["bard", "warlock", "sorcerer", "fighter", "", undefined]) assert.equal(preparaDopoRiposo(c), false, String(c));
});

test("doppioni: una seconda copia dello stesso incantesimo per la stessa attività si riconosce", async () => {
  const { copiaGiaPresente } = await import("../scripts/app/doppioni.mjs");
  const per = ".Item.libro.Activity.lancia";
  const items = [{ type: "spell", name: "Parlare con i morti", flags: { dnd5e: { cachedFor: per } } }, { type: "spell", name: "Scudo", flags: {} }];
  assert.equal(copiaGiaPresente(items, { type: "spell", name: "Speak with Dead", flags: { dnd5e: { cachedFor: per } } })?.name, "Parlare con i morti");
  assert.equal(copiaGiaPresente(items, { type: "spell", name: "Raggio rovente", flags: { dnd5e: { cachedFor: ".Item.diadema.Activity.x" } } }), null);
  assert.equal(copiaGiaPresente(items, { type: "spell", name: "Scudo", flags: {} }), null, "un incantesimo normale passa sempre");
  assert.equal(copiaGiaPresente(items, { type: "feat", name: "X", flags: { dnd5e: { cachedFor: per } } }), null);
});
