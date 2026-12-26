// Il banco del master montato davvero: il companion in jsdom con un Foundry finto (tests/helpers) e un piccolo
// mondo dnd5e. Si tocca come sul telefono: schede, stat block, compendi, utenti e password, scheda di un PG.
// Servono jsdom e handlebars (`npm install`): senza, i test si saltano da soli.
import { test as testNode } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { JSDOM } = await import("jsdom").catch(() => ({}));
const Handlebars = (await import("handlebars").catch(() => ({}))).default;
const pronto = JSDOM && Handlebars;
const test = pronto ? testNode : nome => testNode(nome, { skip: "jsdom o handlebars non installati (npm install)" }, () => {});
const REPO = new URL("..", import.meta.url);

let app, finto, mondo;
if (pronto) {
  const { window } = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true, url: "http://localhost/" });
  for (const k of ["document", "window", "HTMLElement", "Element", "Node", "Event", "MouseEvent", "sessionStorage", "localStorage", "Image", "MutationObserver"]) {
    globalThis[k] = window[k];
  }
  globalThis.CSS = { escape: s => s };
  const { montaFoundry } = await import("./helpers/foundry-finto.mjs");
  const { mondoDnd } = await import("./helpers/mondo-finto.mjs");
  mondo = mondoDnd();
  finto = montaFoundry({
    document: window.document,
    Handlebars,
    leggi: async path => readFileSync(new URL(path, REPO), "utf8"),
    lingua: JSON.parse(readFileSync(new URL("lang/it.json", REPO), "utf8")),
    mondo
  });
  const { registerSettings } = await import("../scripts/settings.mjs");
  registerSettings();
  const { CompanionApp } = await import("../scripts/app/companion-app.mjs");
  const { SystemAdapter } = await import("../scripts/systems/base.mjs");
  // Un sistema con la scheda del giocatore, ma senza tirarsi dietro tutto dnd5e: qui si prova il banco.
  class SistemaFinto extends SystemAdapter {
    static id = "finto";
    isPlayable(actor) { return actor.type === "character"; }
  }
  await foundry.applications.handlebars.loadTemplates(["targets", "icon", "doc"].map(p => `modules/foundry-companion-local-phone/templates/parts/${p}.hbs`));
  app = new CompanionApp(new SistemaFinto());
  await app.render({ force: true });
}

const parti = () => Array.from(app.element.children, el => el.dataset.applicationPart);
const scheda = nome => app.element.querySelector(`.fcp-tab[data-tab=${nome}]`);
const quieto = () => finto.quieto(app);
async function tocca(el) {
  assert.ok(el, "l'elemento da toccare c'è");
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  await quieto();
}
const riga = (dove, nome) => Array.from(dove.querySelectorAll("button")).find(b => b.querySelector("b")?.textContent.trim() === nome);
async function scrivi(input, testo) {
  input.value = testo;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await quieto();
}
const vaiA = nome => tocca(app.element.querySelector(`.fcp-nav button[data-tab=${nome}]`));

test("il master ha note, schede, compendi, musica e chat in barra; gli utenti stanno nel menu", async () => {
  assert.deepEqual(parti(), ["header", "notes", "actors", "packs", "music", "encounters", "users", "chat", "nav"]);
  const voci = Array.from(app.element.querySelectorAll(".fcp-nav button"), b => b.dataset.tab);
  assert.deepEqual(voci, ["notes", "actors", "packs", "music", "chat"]);
  const nelMenu = () => app.element.querySelector(".fcp-more-menu [data-action=switchTab][data-tab=users]");
  assert.equal(nelMenu().textContent.trim(), "Utenti");
  await tocca(nelMenu());
  assert.ok(scheda("users").classList.contains("active"));
  assert.equal(nelMenu(), null, "la voce non si ripropone mentre gli utenti sono aperti");
  await vaiA("notes");
  assert.ok(nelMenu());
});

test("Schede: i PG del tavolo con chi li gioca, poi tutto il mondo per cartelle", async () => {
  await vaiA("actors");
  const tab = scheda("actors");
  assert.ok(tab.classList.contains("active"));
  const tavolo = tab.querySelector(".fcp-gm-browse .fcp-gm-list");
  assert.deepEqual(Array.from(tavolo.querySelectorAll("b"), b => b.textContent), ["Khari", "Mira"]);
  assert.equal(riga(tavolo, "Khari").querySelector("small").textContent, "Anna");
  // Il lupo sta nella cartella «Bestie», chiusa.
  assert.ok(riga(tab, "Bestie"));
  assert.equal(riga(tab, "Lupo"), undefined);
  await tocca(riga(tab, "Bestie"));
  assert.match(riga(scheda("actors"), "Lupo").querySelector("small").textContent, /GS 1\/4/);
});

test("Schede: la ricerca filtra sul posto, senza ridisegnare la scheda", async () => {
  const tab = scheda("actors");
  const campo = tab.querySelector("input[name=gmActorQuery]");
  await scrivi(campo, "gob");
  assert.equal(scheda("actors").querySelector("input[name=gmActorQuery]"), campo, "il campo è lo stesso: la tastiera resta aperta");
  const trovati = tab.querySelector(".fcp-gm-results");
  assert.equal(trovati.hidden, false);
  assert.equal(tab.querySelector(".fcp-gm-browse").hidden, true);
  assert.deepEqual(Array.from(trovati.querySelectorAll("b"), b => b.textContent), ["Goblin"]);
  await scrivi(campo, "zzz");
  assert.equal(trovati.querySelector(".fcp-gm-more").textContent, "Niente con questo nome.");
  await scrivi(campo, "");
  assert.equal(trovati.hidden, true);
});

test("un PNG si apre come stat block: numeri, caratteristiche, azioni, incantesimi", async () => {
  await tocca(riga(scheda("actors"), "Goblin"));
  const doc = scheda("actors").querySelector(".fcp-doc");
  assert.equal(doc.querySelector("h2").textContent, "Goblin");
  assert.match(doc.querySelector(".fcp-sb-tag").textContent, /Folletto Piccolo/);
  assert.match(doc.querySelector(".fcp-sb-state").textContent, /7 \/ 10/, "i PF di adesso, per un attore del mondo");
  assert.equal(doc.querySelectorAll(".fcp-sb-facts > div").length, 4);
  assert.deepEqual(Array.from(doc.querySelectorAll(".fcp-sb-abilities small"), s => s.textContent), ["For", "Int", "Des", "Sag", "Cos", "Car"]);
  assert.equal(doc.querySelector(".fcp-sb-abilities span").textContent, "-1");
  const titoli = Array.from(doc.querySelectorAll(".fcp-sb-section > .fcp-label"), h => h.textContent);
  assert.deepEqual(titoli, ["Azioni", "Azioni bonus", "Incantesimi"]);
  assert.match(doc.querySelector(".fcp-sb-section .fcp-sb-text").innerHTML, /<p><strong class="fcp-sb-name">Scimitarra\.<\/strong> <em>Attacco in mischia/);
  // Solo l'equipaggiamento è HTML fidato del sistema: il resto è testo.
  assert.ok(doc.querySelector(".fcp-sb-lines a[data-uuid]"));
  assert.equal(doc.querySelector("[data-action=gmPlay]"), null, "un PNG non ha la scheda del giocatore");
});

test("dallo stat block un incantesimo si apre e «Indietro» torna alla creatura", async () => {
  await tocca(riga(scheda("actors"), "Dardo incantato"));
  let doc = scheda("actors").querySelector(".fcp-doc");
  assert.equal(doc.querySelector("h2").textContent, "Dardo incantato");
  assert.ok(doc.classList.contains("fcp-doc-item"));
  assert.match(doc.textContent, /Tre dardi di forza/);
  await tocca(scheda("actors").querySelector("[data-action=gmBack]"));
  doc = scheda("actors").querySelector(".fcp-doc");
  assert.equal(doc.querySelector("h2").textContent, "Goblin");
  await tocca(scheda("actors").querySelector("[data-action=gmBack]"));
  assert.equal(scheda("actors").querySelector(".fcp-doc"), null);
  assert.ok(scheda("actors").querySelector("input[name=gmActorQuery]"));
});

test("un collegamento dentro una descrizione si apre qui, non nella finestra di Foundry", async () => {
  await tocca(riga(scheda("actors"), "Goblin"));
  await tocca(scheda("actors").querySelector(".fcp-sb-notes a[data-uuid]"));
  const doc = scheda("actors").querySelector(".fcp-doc");
  assert.equal(doc.querySelector("h2").textContent, "Dardo incantato");
  assert.match(doc.querySelector(".fcp-doc-head small").textContent, /Incantesimi/, "quello del compendio");
  assert.deepEqual(Array.from(doc.querySelectorAll(".fcp-doc-chips span"), s => s.textContent), ["1° livello", "Invocazione", "V, S"]);
  assert.match(doc.querySelector(".fcp-sb-lines").textContent, /Gittata\s*36 m/);
  await tocca(scheda("actors").querySelector("[data-action=gmBack]"));
  await tocca(scheda("actors").querySelector("[data-action=gmBack]"));
});

test("Compendi: elenco per tipo, e una ricerca sola in tutti", async () => {
  await vaiA("packs");
  const tab = scheda("packs");
  assert.deepEqual(Array.from(tab.querySelectorAll(".fcp-gm-browse .fcp-label"), h => h.textContent),
    ["Creature e personaggi", "Oggetti, incantesimi, privilegi", "Regole e diari"]);
  assert.equal(riga(tab, "Incantesimi").querySelector(".fcp-gm-count").textContent, "2");
  const campo = tab.querySelector("input[name=gmPackQuery]");
  await scrivi(campo, "o");
  assert.equal(tab.querySelector(".fcp-gm-results").hidden, true, "una lettera sola non cerca");
  await scrivi(campo, "or");
  const trovati = Array.from(tab.querySelectorAll(".fcp-gm-results button"), b => [b.querySelector("b").textContent, b.querySelector("small").textContent]);
  assert.deepEqual(trovati, [["Orco", "Mostri"]]);
  await tocca(tab.querySelector(".fcp-gm-results button"));
  assert.equal(scheda("packs").querySelector(".fcp-doc h2").textContent, "Orco");
  assert.equal(scheda("packs").querySelector(".fcp-sb-state"), null, "una creatura del compendio non ha PF «di adesso»");
  await tocca(scheda("packs").querySelector("[data-action=gmBack]"));
  await scrivi(scheda("packs").querySelector("input[name=gmPackQuery]"), "");
});

test("Compendi: dentro un compendio, le voci e le pagine di una voce del diario", async () => {
  await tocca(riga(scheda("packs"), "Incantesimi"));
  let tab = scheda("packs");
  assert.equal(tab.querySelector(".fcp-gm-title").textContent, "Incantesimi");
  assert.deepEqual(Array.from(tab.querySelectorAll(".fcp-gm-results b"), b => b.textContent), ["Dardo incantato", "Palla di fuoco"]);
  await scrivi(tab.querySelector("input[name=gmPackQuery]"), "palla");
  assert.deepEqual(Array.from(tab.querySelectorAll(".fcp-gm-results b"), b => b.textContent), ["Palla di fuoco"]);
  await tocca(tab.querySelector("[data-action=gmClosePack]"));
  await tocca(riga(scheda("packs"), "Regole"));
  await tocca(riga(scheda("packs"), "Condizioni"));
  tab = scheda("packs");
  assert.match(tab.querySelector(".fcp-doc-prose").textContent, /vista/);
  await tocca(Array.from(tab.querySelectorAll("[data-action=gmPage]")).find(b => b.textContent === "Prono"));
  assert.match(scheda("packs").querySelector(".fcp-doc-prose").textContent, /strisciare/);
  await tocca(scheda("packs").querySelector("[data-action=gmBack]"));
  await tocca(scheda("packs").querySelector("[data-action=gmClosePack]"));
});

test("Utenti: chi è collegato, il personaggio, le schede a suo nome", async () => {
  await app.setTab("users"); await quieto();
  const tab = scheda("users");
  assert.deepEqual(Array.from(tab.querySelectorAll(".fcp-gm-list b"), b => b.textContent.trim()), ["Anna", "Master (tu)", "Luca"]);
  assert.match(riga(tab, "Anna").textContent, /Giocatore · Khari/);
  await tocca(riga(tab, "Luca"));
  const utente = scheda("users");
  assert.equal(utente.querySelector("h2").textContent, "Luca");
  assert.match(utente.querySelector(".fcp-doc-head small").textContent, /non collegato/);
  assert.equal(utente.querySelector("select[name=gmCharacter]").value, "mira");
  assert.deepEqual(Array.from(utente.querySelectorAll(".fcp-gm-list b"), b => b.textContent), ["Mira"]);
});

test("Utenti: la password si propone, si conferma, si imposta e resta in vista una volta sola", async () => {
  const luca = mondo.utenti.find(u => u.id === "luca");
  // Senza niente scritto non succede niente.
  await tocca(scheda("users").querySelector("[data-action=gmSetPassword]"));
  assert.deepEqual(luca.aggiornamenti, []);
  await tocca(scheda("users").querySelector("[data-action=gmSuggestPassword]"));
  const proposta = scheda("users").querySelector("input[name=gmPassword]").value;
  assert.match(proposta, /^[a-zA-Z2-9]{8}$/);
  assert.deepEqual(luca.aggiornamenti, [], "proporre non cambia ancora niente");
  // Il master ci ripensa alla conferma.
  finto.risposte.conferma = false;
  await tocca(scheda("users").querySelector("[data-action=gmSetPassword]"));
  assert.deepEqual(luca.aggiornamenti, []);
  finto.risposte.conferma = true;
  await tocca(scheda("users").querySelector("[data-action=gmSetPassword]"));
  assert.deepEqual(luca.aggiornamenti, [{ password: proposta }]);
  assert.equal(scheda("users").querySelector(".fcp-gm-issued b").textContent, proposta);
  assert.equal(scheda("users").querySelector("input[name=gmPassword]").value, "");
  // Uscendo dall'utente la password non si rivede più.
  await tocca(scheda("users").querySelector("[data-action=gmCloseUser]"));
  await tocca(riga(scheda("users"), "Luca"));
  assert.equal(scheda("users").querySelector(".fcp-gm-issued"), null);
});

test("Utenti: togliere la password chiede conferma e avvisa se l'utente è al tavolo", async () => {
  await tocca(scheda("users").querySelector("[data-action=gmCloseUser]"));
  await tocca(riga(scheda("users"), "Anna"));
  const anna = mondo.utenti.find(u => u.id === "anna");
  await tocca(scheda("users").querySelector("[data-action=gmClearPassword]"));
  assert.match(finto.risposte.ultima.content, /Togliere la password a Anna/);
  assert.match(finto.risposte.ultima.content, /è al tavolo adesso/);
  assert.deepEqual(anna.aggiornamenti, [{ password: "" }]);
});

test("Utenti: assegnare un personaggio", async () => {
  const anna = mondo.utenti.find(u => u.id === "anna");
  const select = scheda("users").querySelector("select[name=gmCharacter]");
  select.value = "";
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await quieto();
  assert.deepEqual(anna.aggiornamenti.at(-1), { character: null });
  await tocca(scheda("users").querySelector("[data-action=gmCloseUser]"));
});

test("un PG si apre come lo vede il giocatore, e «Master» riporta al banco", async () => {
  await vaiA("actors");
  await tocca(riga(scheda("actors"), "Khari"));
  assert.equal(app.viewing, true);
  assert.equal(app.actor.id, "khari");
  assert.deepEqual(parti(), ["header", "sheet", "actions", "inventory", "chat", "modes", "nav"], "le parti del giocatore, nel loro ordine, senza quelle del banco");
  assert.ok(scheda("sheet").classList.contains("active"));
  assert.equal(app.element.querySelector(".fcp-header .fcp-name b").textContent, "Khari");
  const voci = Array.from(app.element.querySelectorAll(".fcp-nav button"), b => b.dataset.tab ?? b.dataset.action);
  assert.deepEqual(voci, ["sheet", "actions", "inventory", "chat", "gmLeave"]);
  // Dentro la scheda di un PG il master non vede il selettore degli altri: sono al banco.
  assert.equal(app.element.querySelector(".fcp-actorpicker"), null);
  await tocca(app.element.querySelector(".fcp-nav [data-action=gmLeave]"));
  assert.equal(app.viewing, false);
  assert.deepEqual(parti(), ["header", "notes", "actors", "packs", "music", "encounters", "users", "chat", "nav"]);
  assert.ok(scheda("actors").classList.contains("active"), "si torna sulla scheda del banco da cui si era partiti");
});

test("se il PG aperto viene cancellato, il master torna al banco", async () => {
  await tocca(riga(scheda("actors"), "Mira"));
  assert.equal(app.viewing, true);
  app.onActorDeleted({ id: "mira" });
  await quieto();
  assert.equal(app.viewing, false);
  assert.deepEqual(parti(), ["header", "notes", "actors", "packs", "music", "encounters", "users", "chat", "nav"]);
});

test("da una nota: il collegamento a un PNG apre il suo stat block in Schede", async () => {
  await vaiA("notes");
  await tocca(Array.from(scheda("notes").querySelectorAll("[data-action=openNote]")).find(b => b.textContent === "Imboscata sulla strada"));
  const link = scheda("notes").querySelector("a[data-uuid='Actor.goblin']");
  let arrivatoAFoundry = false;
  document.body.addEventListener("click", () => { arrivatoAFoundry = true; }, { once: true });
  await tocca(link);
  assert.equal(arrivatoAFoundry, false, "il tocco non arriva al gestore di Foundry, che aprirebbe la sua finestra");
  assert.ok(scheda("actors").classList.contains("active"));
  assert.equal(scheda("actors").querySelector(".fcp-doc h2").textContent, "Goblin");
});

test("Daggerheart: un avversario come stat block, anche con i danni scritti alla vecchia maniera", async () => {
  const { buildStatblock } = await import("../scripts/app/statblock.mjs");
  const { documento } = await import("./helpers/foundry-finto.mjs");
  const sistema = game.system.id;
  game.system.id = "daggerheart";
  CONFIG.DH = {
    ACTOR: { allAdversaryTypes: () => ({ bruiser: { label: "Picchiatore" } }) },
    GENERAL: { range: { melee: { label: "Mischia" } }, damageTypes: { physical: { abbreviation: "fis" } } },
    ITEM: { featureForm: { passive: "Passivo", action: "Azione" } }
  };
  try {
    const orso = documento("Actor", {
      id: "orso", name: "Orso", type: "adversary",
      system: {
        tier: 1, type: "bruiser", difficulty: 14, damageThresholds: { major: 9, severe: 17 },
        resources: { hitPoints: { value: 2, max: 7 }, stress: { value: 0, max: 2 } },
        // Sistema 2.10: il danno è una lista di parti, senza getDamageFormula.
        attack: { name: "Artigli", range: "melee", roll: { bonus: 1 }, damage: { parts: [{ type: new Set(["physical"]), value: { getFormula: () => "1d8+3" } }] } },
        experiences: { a: { name: "Agguato", value: 3 } },
        motivesAndTactics: "Difendere il territorio",
        description: "<p>Un orso affamato.</p>", notes: ""
      },
      items: [
        { id: "f1", name: "Travolgente", type: "feature", sort: 1, system: { featureForm: "passive", description: "<p>Butta a terra.</p>" } },
        { id: "f2", name: "Morso", type: "feature", sort: 2, system: { featureForm: "action", description: "Senza paragrafo." } }
      ]
    });
    const blocco = await buildStatblock(orso);
    assert.equal(blocco.tag, "Rango 1 · Picchiatore");
    assert.deepEqual(blocco.facts.map(f => [f.label, String(f.value)]), [["Difficulty", "14"], ["Soglie", "9 / 17"], ["PF", "7"], ["Stress", "2"]]);
    assert.deepEqual(blocco.state.map(s => s.value), ["2 / 7", "0 / 2"]);
    assert.deepEqual(blocco.lines.map(l => l.value), ["+1 · Artigli · Mischia · 1d8+3 fis", "Agguato +3", "Difendere il territorio"]);
    assert.equal(blocco.sections[0].entries[0].html, '<p><strong class="fcp-sb-name">Travolgente — Passivo.</strong> Butta a terra.</p>');
    assert.equal(blocco.sections[0].entries[1].html, '<p><strong class="fcp-sb-name">Morso — Azione.</strong> </p>Senza paragrafo.');
    assert.deepEqual(blocco.notes.map(n => n.title), ["Descrizione"]);

    // Un tipo di attore che nessuno sa leggere: i PF dove di solito stanno, e gli oggetti da aprire.
    const carro = documento("Actor", { id: "carro", name: "Carro", type: "veicolo", system: { hp: { value: 3, max: 8 } },
      items: [{ id: "r", name: "Ruota", type: "weapon" }] });
    const semplice = await buildStatblock(carro);
    assert.deepEqual(semplice.facts, [{ label: "PF", value: "3 / 8" }]);
    assert.deepEqual(semplice.sections[0].entries.map(e => [e.name, e.uuid]), [["Ruota", "Actor.carro.Item.r"]]);
  } finally {
    game.system.id = sistema;
    delete CONFIG.DH;
  }
});

test("dnd5e: se lo stat block del sistema fallisce, resta quello semplice invece di una scheda rotta", async () => {
  const { buildStatblock } = await import("../scripts/app/statblock.mjs");
  const { documento } = await import("./helpers/foundry-finto.mjs");
  const rotto = documento("Actor", { id: "rotto", name: "Rotto", type: "npc",
    system: { attributes: { hp: { value: 4, max: 9 } }, _prepareEmbedContext: async () => { throw new Error("versione diversa"); } }, items: [] });
  const blocco = await buildStatblock(rotto);
  assert.deepEqual(blocco.facts, [{ label: "PF", value: "4 / 9" }]);
  assert.equal(blocco.tag, "PNG");
});

test("Musica: un tocco fa partire una traccia, che sale in cima con i suoi tasti", async () => {
  await vaiA("music");
  const taverna = game.playlists.get("taverna");
  assert.ok(scheda("music").classList.contains("active"));
  assert.equal(scheda("music").querySelector(".fcp-music-now"), null, "niente suona");
  // La playlist è chiusa: le tracce ci sono ma non si vedono.
  const traccia = nome => scheda("music").querySelector(`.fcp-music-track[data-name="${nome}"]`);
  assert.equal(traccia("Liuto allegro").hidden, true);
  await tocca(scheda("music").querySelector("[data-action=gmMusicList][data-playlist-id=taverna]"));
  assert.equal(traccia("Liuto allegro").hidden, false);
  await tocca(traccia("Liuto allegro").querySelector("button"));
  assert.deepEqual(taverna.comandi.at(-1), ["playSound", "liuto"]);
  const viva = () => scheda("music").querySelector(".fcp-music-live");
  assert.equal(viva().querySelector("b").textContent, "Liuto allegro");
  assert.equal(viva().querySelector("small").textContent, "Taverna");
  assert.ok(traccia("Liuto allegro").classList.contains("on"));

  await tocca(viva().querySelector("[data-action=gmMusicStep][data-direction='1']"));
  assert.deepEqual(taverna.comandi.at(-1), ["playNext", "liuto", 1]);
  assert.equal(viva().querySelector("b").textContent, "Brusio di sala");

  // Il volume si manda al rilascio del cursore, e vale per tutti i dispositivi.
  const cursore = viva().querySelector("input[name=gmMusicVolume]");
  cursore.value = "0.8";
  cursore.dispatchEvent(new Event("change", { bubbles: true }));
  await quieto();
  assert.deepEqual(taverna.sounds.get("brusio").aggiornamenti.at(-1), { volume: 0.8 });

  // Pausa: la traccia ricorda dov'era (qui 42 secondi) e la carta resta, per riprenderla.
  taverna.sounds.get("brusio").sound = { currentTime: 42 };
  await tocca(viva().querySelector("[data-action=gmMusicPause]"));
  assert.deepEqual(taverna.sounds.get("brusio").aggiornamenti.at(-1), { playing: false, pausedTime: 42 });
  assert.ok(viva().classList.contains("paused"));
  await tocca(viva().querySelector("[data-action=gmMusicPause]"));
  assert.deepEqual(taverna.sounds.get("brusio").aggiornamenti.at(-1), { playing: true });

  await tocca(viva().querySelector("[data-action=gmMusicStop]"));
  assert.deepEqual(taverna.comandi.at(-1), ["stopSound", "brusio"]);
  assert.equal(viva(), null);
});

test("Musica: gli effetti sono tasti, la playlist intera parte e si ferma, «Ferma tutto» spegne", async () => {
  await vaiA("music");
  const effetti = game.playlists.get("effetti");
  const taverna = game.playlists.get("taverna");
  const tasto = nome => Array.from(scheda("music").querySelectorAll(".fcp-music-pad")).find(b => b.textContent.trim() === nome);
  await tocca(tasto("Tuono"));
  assert.deepEqual(effetti.comandi.at(-1), ["playSound", "tuono"]);
  assert.ok(tasto("Tuono").classList.contains("on"));
  assert.equal(scheda("music").querySelector(".fcp-music-live"), null, "un effetto non occupa una carta in cima");
  // Lo stesso tasto lo ferma, se è un effetto lungo.
  await tocca(tasto("Tuono"));
  assert.deepEqual(effetti.comandi.at(-1), ["stopSound", "tuono"]);

  assert.equal(scheda("music").querySelector("[data-action=gmMusicStopAll]"), null);
  await tocca(scheda("music").querySelector("[data-action=gmMusicPlaylist][data-playlist-id=taverna]"));
  assert.deepEqual(taverna.comandi.at(-1), ["playAll"]);
  await tocca(tasto("Tuono"));
  await tocca(scheda("music").querySelector("[data-action=gmMusicStopAll]"));
  assert.deepEqual(taverna.comandi.at(-1), ["stopAll"]);
  assert.deepEqual(effetti.comandi.at(-1), ["stopAll"]);
  assert.ok(!game.playlists.some(p => p.playing));
});

test("Musica: la ricerca trova tracce ed effetti in tutte le playlist senza ridisegnare", async () => {
  await vaiA("music");
  const campo = scheda("music").querySelector("input[name=gmMusicQuery]");
  await scrivi(campo, "por");
  assert.equal(scheda("music").querySelector("input[name=gmMusicQuery]"), campo, "il campo è lo stesso: la tastiera resta aperta");
  const visibili = () => Array.from(scheda("music").querySelectorAll("[data-name]")).filter(el => !el.hidden).map(el => el.dataset.name);
  assert.deepEqual(visibili(), ["Porta che cigola"]);
  await scrivi(campo, "zzz");
  assert.deepEqual(visibili(), []);
  assert.equal(scheda("music").querySelector(".fcp-music-none").hidden, false);
  await scrivi(campo, "");
  assert.equal(scheda("music").querySelector(".fcp-music-none").hidden, true);
  assert.ok(visibili().includes("Tuono"));
});

test("Musica: il telefono del master è un telecomando muto, e i volumi tornano quando lo si riaccende", async () => {
  const { applyQuiet, releaseQuiet, isQuiet } = await import("../scripts/app/gm-music.mjs");
  const volume = chiave => game.settings.get("core", chiave);
  await game.settings.set("core", "globalPlaylistVolume", 0.7);
  await game.settings.set("core", "globalAmbientVolume", 0.4);
  await game.settings.set("core", "globalInterfaceVolume", 0.5);
  // Mai scelto e non è un telefono (qui jsdom): un portatile aperto con ?companion=1 è la cassa del tavolo.
  assert.equal(isQuiet(), false);
  await applyQuiet();
  assert.equal(volume("globalPlaylistVolume"), 0.7);

  await vaiA("music");
  const spunta = () => scheda("music").querySelector("input[name=gmMusicQuiet]");
  assert.equal(spunta().checked, false);
  spunta().checked = true;
  spunta().dispatchEvent(new Event("change", { bubbles: true }));
  await quieto();
  assert.deepEqual(["globalPlaylistVolume", "globalAmbientVolume", "globalInterfaceVolume"].map(volume), [0, 0, 0]);
  assert.equal(spunta().checked, true);
  // Uscendo verso l'interfaccia di Foundry i volumi tornano; al rientro nel companion il telefono è di nuovo muto.
  await releaseQuiet();
  assert.deepEqual(["globalPlaylistVolume", "globalAmbientVolume", "globalInterfaceVolume"].map(volume), [0.7, 0.4, 0.5]);
  await applyQuiet();
  assert.equal(volume("globalPlaylistVolume"), 0);

  spunta().checked = false;
  spunta().dispatchEvent(new Event("change", { bubbles: true }));
  await quieto();
  assert.deepEqual(["globalPlaylistVolume", "globalAmbientVolume", "globalInterfaceVolume"].map(volume), [0.7, 0.4, 0.5]);
  assert.equal(isQuiet(), false);
});

test("un giocatore non ha niente del banco", async () => {
  const { CompanionApp } = await import("../scripts/app/companion-app.mjs");
  const { SystemAdapter } = await import("../scripts/systems/base.mjs");
  const master = game.user;
  game.user = mondo.utenti.find(u => u.id === "luca");
  try {
    const giocatore = new CompanionApp(new SystemAdapter());
    assert.equal(giocatore.notes, null);
    assert.equal(giocatore.gmActors, null);
    assert.deepEqual(giocatore.hiddenParts, ["notes", "actors", "packs", "music", "encounters", "send", "users"]);
    assert.equal(giocatore.gmMusic, null);
    assert.ok(!giocatore.tabs.some(t => ["notes", "actors", "packs", "music", "encounters", "send", "users"].includes(t)));
    await giocatore.viewActor("khari");
    assert.equal(giocatore.viewing, false);
  } finally {
    game.user = master;
  }
});
