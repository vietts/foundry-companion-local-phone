// La scheda Daggerheart sul telefono: il ritratto coi tratti attorno e il vestito scuro («notte»).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.foundry = { applications: { api: { HandlebarsApplicationMixin: x => x, ApplicationV2: class {}, DialogV2: {} } }, utils: {} };
globalThis.game = {
  i18n: { has: () => false, localize: k => k, format: k => k },
  settings: { get: () => null }
};
globalThis.CONFIG = { DH: { ACTOR: { abilities: {} } } };

const { DaggerheartAdapter } = await import("../scripts/systems/daggerheart.mjs");
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const pg = (extra = {}) => ({
  name: "Kaelin", img: "ritratto.webp", effects: [], items: [],
  system: { evasion: 12, proficiency: 2, traits: { agility: { value: 2 }, presence: { value: -1 } }, experiences: {}, damageThresholds: { major: 8, severe: 16 } },
  ...extra
});
const halo = async actor => (await new DaggerheartAdapter().prepareSheet(actor)).sections.find(s => s.layout === "halo");

test("i sei tratti tirano dal ritratto, ognuno al suo posto", async () => {
  const s = await halo(pg());
  assert.deepEqual(s.tiles.map(t => t.data.key), ["agility", "strength", "finesse", "instinct", "presence", "knowledge"]);
  assert.ok(s.tiles.every(t => t.action === "roll" && t.data.kind === "trait"));
  assert.equal(s.tiles[0].value, "+2");
  assert.equal(s.tiles[4].value, "-1");
  assert.equal(new Set(s.tiles.map(t => `${t.pos.x},${t.pos.y}`)).size, 6);
});

test("evasione e competenza negli stemmi, solo se ci sono", async () => {
  assert.deepEqual((await halo(pg())).emblems.map(e => e.value), [12, 2]);
  assert.deepEqual((await halo(pg({ system: { traits: {}, evasion: 9 } }))).emblems.map(e => e.value), [9]);
});

test("senza ritratto: l'iniziale", async () => {
  const s = await halo(pg({ img: "icons/svg/mystery-man.svg" }));
  assert.equal(s.img, null);
  assert.equal(s.initial, "K");
});

test("il vestito scuro vale solo per Daggerheart e sta tutto sotto la sua classe", () => {
  assert.equal(new DaggerheartAdapter().night, true);
  assert.ok(!/night\s*=/.test(read("scripts/systems/dnd5e.mjs")));
  const css = read("styles/companion-notte.css").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@font-face\s*\{[^}]*\}/g, "");
  const fuori = [...css.matchAll(/(?:^|[}{;])\s*([^@{};]+)\{/g)].map(m => m[1].trim())
    .filter(sel => !/fcp-notte|fcp-halo|fcp-medal|fcp-emblem/.test(sel));
  assert.deepEqual(fuori, []);
});
