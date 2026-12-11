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

test("riassunto: Niffer 4→5", async () => {
  const { riassumiPasso } = await import("../scripts/level-up-guidato/passi.mjs");
  const passi = [
    { type: "HitPoints", title: "Punti Ferita", level: 5, pfMedia: 7 },
    { type: "ItemChoice", title: "Eldritch Invocations", level: 5, scelte: 2 },
    { type: "ScaleValue", title: "Eldritch Invocations Known", level: 5, ora: "3", dopo: "5" },
    { type: "ItemGrant", title: "Archfey Spells", level: 5, oggetti: ["Intermittenza", "Crescita vegetale"] }
  ].map(riassumiPasso);
  assert.deepEqual(passi.map(p => p.pagina), [true, true, false, false]);
  assert.equal(passi[0].voce, "+7 punti ferita (media)");
  assert.equal(passi[1].voce, "2 da scegliere: Suppliche occulte");
  assert.equal(passi[1].daScegliere, true);
  assert.equal(passi[2].voce, "Suppliche conosciute: 3 → 5");
  assert.equal(passi[3].voce, "Incantesimi del Signore Fatato: Intermittenza, Crescita vegetale");
});

test("riassunto: talento, sottoclasse, tipo sconosciuto, privilegi opzionali", async () => {
  const { riassumiPasso } = await import("../scripts/level-up-guidato/passi.mjs");
  const asi = riassumiPasso({ type: "AbilityScoreImprovement", title: "Ability Score Improvement", level: 8 });
  assert.deepEqual([asi.pagina, asi.daScegliere, asi.voce], [true, true, "Talento o aumento dei punteggi"]);
  assert.equal(riassumiPasso({ type: "Subclass", title: "Subclass", level: 3 }).voce, "La sottoclasse");
  const strano = riassumiPasso({ type: "Size", title: "Taglia", level: 1 });
  assert.deepEqual([strano.pagina, strano.voce], [true, "Taglia"]);
  assert.equal(riassumiPasso({ type: "ItemGrant", title: "Class Features", level: 5, oggetti: ["X"], opzionale: true }).pagina, true);
});

test("barra: i passi senza pagina non compaiono, passi aggiunti a metà sì", async () => {
  const { riassumiPasso, barra } = await import("../scripts/level-up-guidato/passi.mjs");
  const r = [{ type: "HitPoints", title: "Punti Ferita", level: 5, pfMedia: 7 }, { type: "ScaleValue", title: "Sneak Attack", level: 5, ora: "2d6", dopo: "3d6" }].map(riassumiPasso);
  assert.deepEqual(barra(r, 0).map(b => [b.etichetta, b.stato]), [["Cosa ottieni", "fatto"], ["Punti Ferita", "ora"], ["Fine", "dopo"]]);
  const r2 = [...r, riassumiPasso({ type: "ItemChoice", title: "Fighting Style", level: 5, scelte: 1 })];
  assert.equal(barra(r2, 2).at(-2).etichetta, "Stile di combattimento");
  assert.deepEqual(barra(r2, 2).map(b => b.stato), ["fatto", "fatto", "ora", "dopo"]);
});

test("deveSaltare: una volta sola per passo", async () => {
  const { riassumiPasso, deveSaltare } = await import("../scripts/level-up-guidato/passi.mjs");
  const s = riassumiPasso({ type: "ScaleValue", title: "Aura Distance", level: 6, ora: "3", dopo: "3" });
  assert.equal(deveSaltare(s, 2, new Set()), true);
  assert.equal(deveSaltare(s, 2, new Set([2])), false);
  assert.equal(deveSaltare(riassumiPasso({ type: "HitPoints", title: "Punti Ferita", level: 5, pfMedia: 5 }), 0, new Set()), false);
});

test("riepilogo: il clone si ricalcola prima della foto (PF dell'ultimo passo)", async () => {
  const { fotoDelClone } = await import("../scripts/level-up-guidato/stato.mjs");
  const clone = {
    system: { details: { level: 5 }, attributes: { hp: { max: 33 } }, spells: {} },
    items: [{ id: "a", name: "Falcetto", type: "weapon" }],
    reset() { this.system.attributes.hp.max = 40; }
  };
  assert.equal(fotoDelClone({ clone }).pfMax, 40);
});

test("riepilogo: dopo un render la conferma va richiesta di nuovo", async () => {
  const { statoNuovo, dopoRender } = await import("../scripts/level-up-guidato/stato.mjs");
  const st = statoNuovo();
  assert.deepEqual([st.apertura, st.confermato, st.saltati.size], [true, false, 0]);
  st.confermato = true;
  dopoRender(st);
  assert.equal(st.confermato, false);
});

test("difetto 1: la barra conta solo i passi che dnd5e mostra", async () => {
  const { passiVisibili } = await import("../scripts/level-up-guidato/passi.mjs");
  const hp = { flow: { advancement: { type: "HitPoints" } } };
  const ripristino = { automatic: true, flow: { advancement: { type: "ItemGrant" } } };
  const fine = { automatic: true };
  assert.deepEqual(passiVisibili([hp, ripristino, fine]), [hp]);
});

test("difetto 2: i passi saltati si riconoscono dal passo, non dalla posizione", async () => {
  const { riassumiPasso, deveSaltare } = await import("../scripts/level-up-guidato/passi.mjs");
  const r = riassumiPasso({ type: "ScaleValue", title: "Rages", level: 5, ora: "3", dopo: "3" });
  const a = {}, b = {};
  const saltati = new Set([a]);
  assert.equal(deveSaltare(r, a, saltati), false);
  assert.equal(deveSaltare(r, b, saltati), true);
});

test("difetto 3: il livello è quello del personaggio, anche multiclasse", async () => {
  const { livelloNuovo } = await import("../scripts/level-up-guidato/stato.mjs");
  assert.equal(livelloNuovo({ system: { details: { level: 6 } } }), 7);
  assert.equal(livelloNuovo({ system: {} }), 1);
});

test("difetto 4: la lista si veste solo se il wizard guidato è la finestra attiva", async () => {
  const { attoreGuidaAttiva } = await import("../scripts/level-up-guidato/stato.mjs");
  const niffer = { name: "Niffer" };
  const wizard = { actor: niffer }, schedaAltra = { actor: { name: "Orco" } };
  assert.equal(attoreGuidaAttiva(new Set([wizard]), wizard), niffer);
  assert.equal(attoreGuidaAttiva(new Set([wizard]), schedaAltra), null);
  assert.equal(attoreGuidaAttiva(new Set(), wizard), null);
});

test("difetto 5: con l'apertura su, «Cosa ottieni» è il passo di adesso", async () => {
  const { riassumiPasso, barra } = await import("../scripts/level-up-guidato/passi.mjs");
  const r = [riassumiPasso({ type: "HitPoints", title: "Punti Ferita", level: 5, pfMedia: 7 })];
  assert.deepEqual(barra(r, 0, { apertura: true }).map(b => b.stato), ["ora", "dopo", "dopo"]);
  assert.deepEqual(barra(r, 0).map(b => b.stato), ["fatto", "ora", "dopo"]);
});
