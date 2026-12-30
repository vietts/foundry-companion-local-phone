// La scelta delle carte: l'illustrazione di ogni carta, e la carta nuova nel loadout se c'è posto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileDellaCarta } from "../scripts/level-up-dh/figure.mjs";
import { nelLoadout } from "../scripts/level-up-dh/loadout.mjs";

test("l'illustrazione: dall'id del compendio, poi dalla provenienza, poi dal nome", () => {
  assert.equal(fileDellaCarta({ uuid: "Compendium.daggerheart.domains.Item.Y08dLFuPXsgeRrHi", name: "Legame" }), "core_domain_card_a_soldiers_bond.webp");
  assert.equal(fileDellaCarta({ uuid: "Item.abc", origine: "Compendium.x.y.Item.Zp2S2EnLS5Iv3XuT" }), "core_domain_card_adjust_reality.webp");
  assert.equal(fileDellaCarta({ uuid: "Item.abc", name: "Rune Ward", system: { domain: "arcana" } }), "core_domain_card_rune_ward.webp");
});

const carta = (id, inVault, extra = {}) => ({ id, type: "domainCard", system: { inVault, ...extra } });

test("le carte nuove vanno nel loadout finché c'è posto; quelle di prima non si toccano", async () => {
  const scritti = [];
  let posti = 1;
  const actor = {
    items: [carta("vecchia", true), carta("n1", true), carta("n2", true), { id: "x", type: "feature", system: {} }],
    system: { get loadoutSlot() { return { available: posti > 0 }; } },
    updateEmbeddedDocuments: async (tipo, dati) => { scritti.push(...dati); posti -= dati.length; }
  };
  await nelLoadout(actor, new Set(["vecchia"]));
  assert.deepEqual(scritti, [{ _id: "n1", "system.inVault": false }]);
});
