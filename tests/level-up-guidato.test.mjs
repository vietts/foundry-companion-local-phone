// Level up guidato: le parti pure (titoli, confronto prima/dopo, riassunto dei passi).
import { test } from "node:test";
import assert from "node:assert/strict";

test("titoli: dizionario esatto, sconosciuti invariati", async () => {
  const { titoloItaliano } = await import("../scripts/level-up-guidato/testi.mjs");
  assert.equal(titoloItaliano("Eldritch Invocations"), "Suppliche occulte");
  assert.equal(titoloItaliano("Class Features"), "Privilegi di classe");
  assert.equal(titoloItaliano("Punti Ferita"), "Punti Ferita");
  assert.equal(titoloItaliano(""), "");
});

test("confronto: livello, PF, slot del patto, oggetti nuovi", async () => {
  const { confronta } = await import("../scripts/level-up-guidato/confronto.mjs");
  const prima = { livello: 4, pfMax: 33, slot: { pact: { max: 2, livello: 2 } }, oggetti: [{ id: "a", name: "Falcetto", type: "weapon" }] };
  const dopo = { livello: 5, pfMax: 40, slot: { pact: { max: 2, livello: 3 } }, oggetti: [{ id: "a", name: "Falcetto", type: "weapon" }, { id: "b", name: "Intermittenza", type: "spell" }] };
  const r = confronta(prima, dopo);
  assert.deepEqual(r.righe.map(x => x.etichetta), ["Livello", "Punti ferita massimi", "Slot del patto"]);
  assert.deepEqual(r.righe[2], { etichetta: "Slot del patto", prima: "2 di 2°", dopo: "2 di 3°" });
  assert.deepEqual(r.nuovi, ["Intermittenza"]);
});

test("confronto: solo PF, niente righe vuote", async () => {
  const { confronta } = await import("../scripts/level-up-guidato/confronto.mjs");
  const f = (l, pf) => ({ livello: l, pfMax: pf, slot: { spell1: { max: 4 } }, oggetti: [] });
  const r = confronta(f(4, 24), f(5, 28));
  assert.deepEqual(r.righe.map(x => x.etichetta), ["Livello", "Punti ferita massimi"]);
  assert.deepEqual(r.nuovi, []);
});
