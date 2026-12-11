import test from "node:test";
import assert from "node:assert/strict";

test("abbina: ogni icona al suo oggetto per nome, nell'ordine; doppioni uno a uno", async () => {
  const { abbinaOggetti } = await import("../scripts/scheda-tavolo/equip.mjs");
  const oggetti = [{ id: "a", name: "Pugnale" }, { id: "b", name: "Corda" }, { id: "c", name: "Pugnale" }];
  assert.deepEqual(abbinaOggetti(["Pugnale", "Pugnale", "Corda"], oggetti), ["a", "c", "b"]);
  assert.deepEqual(abbinaOggetti(["Pugnale", "Spada"], oggetti), ["a", null]);
  assert.deepEqual(abbinaOggetti(["Pugnale", "Pugnale", "Pugnale"], oggetti), ["a", "c", null]);
});

test("azioni: equipaggia o togli, sintonia solo se serve", async () => {
  const { azioniOggetto } = await import("../scripts/scheda-tavolo/equip.mjs");
  const sint = { usate: 1, max: 3 };
  assert.deepEqual(azioniOggetto({ equipaggiabile: true, equipaggiato: false, sintonia: "", sintonizzato: false }, sint).bottoni.map(b => b.azione), ["equipaggia"]);
  assert.deepEqual(azioniOggetto({ equipaggiabile: true, equipaggiato: true, sintonia: "", sintonizzato: false }, sint).bottoni.map(b => b.azione), ["togli"]);
  const anello = azioniOggetto({ equipaggiabile: true, equipaggiato: true, sintonia: "required", sintonizzato: false }, sint);
  assert.deepEqual(anello.bottoni.map(b => b.azione), ["togli", "sintonizza"]);
  assert.equal(anello.nota, "1 su 3 oggetti sintonizzati");
  assert.deepEqual(azioniOggetto({ equipaggiabile: true, equipaggiato: true, sintonia: "optional", sintonizzato: true }, sint).bottoni.map(b => b.azione), ["togli", "togli-sintonia"]);
  assert.equal(azioniOggetto({ equipaggiabile: false, equipaggiato: false, sintonia: "", sintonizzato: false }, sint), null);
});

test("sintonia piena: il bottone c'è ma spento, e si dice perché", async () => {
  const { azioniOggetto } = await import("../scripts/scheda-tavolo/equip.mjs");
  const a = azioniOggetto({ equipaggiabile: true, equipaggiato: false, sintonia: "required", sintonizzato: false }, { usate: 3, max: 3 });
  const s = a.bottoni.find(b => b.azione === "sintonizza");
  assert.equal(s.spento, true);
  assert.equal(a.nota, "3 su 3 oggetti sintonizzati: per questo devi toglierne uno");
  const gia = azioniOggetto({ equipaggiabile: true, equipaggiato: false, sintonia: "required", sintonizzato: true }, { usate: 3, max: 3 });
  assert.equal(gia.bottoni.find(b => b.azione === "togli-sintonia").spento, false);
});

test("traduzioni: nessuna chiave è l'inizio di un'altra (Foundry scarterebbe tutto il file)", async () => {
  const { readFileSync } = await import("node:fs");
  for (const f of ["it", "en"]) {
    const ks = Object.keys(JSON.parse(readFileSync(new URL(`../lang/${f}.json`, import.meta.url), "utf8")));
    assert.deepEqual(ks.filter(k => ks.some(o => o.startsWith(k + "."))), [], f);
  }
});
