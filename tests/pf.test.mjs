import test from "node:test";
import assert from "node:assert/strict";

test("casella dei PF: solo numeri interi positivi, il resto vale zero", async () => {
  const { numeroDaCasella } = await import("../scripts/scheda-tavolo/pf.mjs");
  assert.equal(numeroDaCasella("7"), 7);
  assert.equal(numeroDaCasella(" 12 "), 12);
  assert.equal(numeroDaCasella("-5"), 5);
  assert.equal(numeroDaCasella("7.6"), 7);
  assert.equal(numeroDaCasella(""), 0);
  assert.equal(numeroDaCasella("abc"), 0);
  assert.equal(numeroDaCasella("99999"), 999);
});

test("PF temporanei: non si sommano, vale il più alto", async () => {
  const { tempNuovi } = await import("../scripts/scheda-tavolo/pf.mjs");
  assert.equal(tempNuovi(0, 5), 5);
  assert.equal(tempNuovi(8, 5), 8);
  assert.equal(tempNuovi(3, 5), 5);
  assert.equal(tempNuovi(null, 4), 4);
});

test("PF in grande: valore su massimo, temporanei a parte", async () => {
  const { righePf } = await import("../scripts/scheda-tavolo/pf.mjs");
  assert.deepEqual(righePf({ value: 24, max: 33, temp: 0 }), { grande: "24 / 33", temp: null });
  assert.deepEqual(righePf({ value: 24, max: 33, temp: 5 }), { grande: "24 / 33", temp: 5 });
});
