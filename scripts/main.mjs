import { MODULE_ID, log, warn } from "./constants.mjs";
import { registerSettings } from "./settings.mjs";
import { shouldUseCompanion, migrateStuckMobileMode, likelyCompanion, muteResolutionWarning, preferBrowserLanguage } from "./device.mjs";
import { showBoot, hideBoot } from "./boot.mjs";
import { installPhoneGuard, keepNoticesReadable } from "./phone-guard.mjs";
import { registerSocket } from "./socket.mjs";
import { registerDisplayHooks } from "./live-display.mjs";
import { CompanionApp } from "./app/companion-app.mjs";
import { applyQuiet } from "./app/gm-music.mjs";
import { getAdapter, registerAdapter } from "./systems/index.mjs";
import { Dnd5eAdapter } from "./systems/dnd5e.mjs";
import { DaggerheartAdapter } from "./systems/daggerheart.mjs";
import { activeScene } from "./movement.mjs";
import { fogRecorder, registerFogHooks, FOG_FLAG } from "./fog.mjs";
import { registerDocSheet } from "./journal/doc-sheet.mjs";
import { registraSchedaTavolo } from "./scheda-tavolo/scheda.mjs";
import { registraSchedaTavoloDh } from "./scheda-tavolo/dh/scheda-dh.mjs";
import { installaControlloDoppioni } from "./app/doppioni.mjs";
import { installaLevelUpGuidato } from "./level-up-guidato/guida.mjs";
import { registerRemoteRefresh } from "./journal/doc-editor.mjs";
import { startWakeLock } from "./wake-lock.mjs";
import { installPicker } from "./app/picker.mjs";
import { installAdvancementTheme } from "./app/advancement.mjs";
import { installaFinestreTelefono } from "./scheda-tavolo/tema.mjs";
import { installCharacterSetup } from "./app/dh-setup.mjs";
import { installSpellStep, openSpellStep } from "./app/spell-step.mjs";
import { installRecovery, reportError } from "./errors.mjs";
import { logEvent, setLogContext, flushLogQueue, readLog } from "./error-log.mjs";

let app = null;

Hooks.once("init", () => {
  // A phone gets the waiting screen and no "resolution too low" error: the companion is made for that screen.
  if (likelyCompanion()) {
    preferBrowserLanguage(Array.from(game.modules.get(MODULE_ID)?.languages ?? [], l => l.lang));
    showBoot();
    muteResolutionWarning();
    // Other modules' questions (Carolingian's Fear tracker) come early, before the companion is up.
    installPhoneGuard();
  }
  registerSettings();
  registerAdapter(Dnd5eAdapter);
  registerAdapter(DaggerheartAdapter);
  registerSocket();
  registerDisplayHooks();
  registerRemoteRefresh();
  // dnd5e: la scheda del portale come scheda di Foundry, da scegliere attore per attore
  registraSchedaTavolo();
  registraSchedaTavoloDh();
  installaControlloDoppioni();
  installaLevelUpGuidato();
  // Runs on every client but only records on the active GM's (the one with a canvas).
  registerFogHooks();
  game.modules.get(MODULE_ID).api = {
    getApp: () => app, getAdapter, registerAdapter, CompanionApp,
    /** Class spells window, e.g. from a macro: `api.openSpellStep(actor)` (first caster class) or `(actor, classId)`. */
    openSpellStep: (actor, classId) => openSpellStep(actor, classId),
    /** Forget what the party explored on a scene, e.g. from a macro: `game.modules.get("foundry-companion-local-phone").api.resetFog()` */
    resetFog: scene => fogRecorder.reset(scene),
    /** What went wrong on a day (default today): `await game.modules.get("foundry-companion-local-phone").api.errorLog()` */
    errorLog: day => readLog(day)
  };
  // GM side: keep module errors of this client in the log too (players' come through the socket).
  window.addEventListener("unhandledrejection", event => {
    if (game.user?.isGM && String(event.reason?.stack ?? "").includes(MODULE_ID)) logEvent("error", "gm", event.reason);
  });
});

Hooks.once("setup", () => {
  // Partials are registered by path: the targets strip is shared by Actions and Map, the inline icons by all parts.
  foundry.applications.handlebars.loadTemplates(["targets", "icon", "doc"].map(p => `modules/${MODULE_ID}/templates/parts/${p}.hbs`));
});

Hooks.once("ready", async () => {
  // La lista delle scelte serve anche sul computer, dentro il level up guidato; fuori da li' passa a dnd5e.
  if (game.system.id === "dnd5e") installPicker();
  // Entries kept while no GM was connected; and when a GM arrives later.
  flushLogQueue();
  Hooks.on("userConnected", (user, connected) => { if (connected && user.isGM) setTimeout(flushLogQueue, 2000); });
  // Journal entries open as a document. The system's sheet stays available under "Configure Sheet".
  const base = registerDocSheet();
  log(`journal document sheet built over ${base.name}`);
  // Class spells after a level up: on every client, the level up can run on a desktop as well as on a phone.
  if (game.system.id === "dnd5e") installSpellStep();
  await migrateStuckMobileMode();
  if (!shouldUseCompanion()) return hideBoot();
  await maybePromptCanvas();
  activateCompanion();
});

/**
 * The companion never shows Foundry's map, so a phone does not load it: no question asked (it was the one window a
 * player met before their sheet, in Carolingian's style, and nobody knew what to answer). The desktop button turns
 * the canvas back on before leaving, since the desktop needs it.
 */
async function maybePromptCanvas() {
  let noCanvas = false;
  try { noCanvas = game.settings.get("core", "noCanvas"); } catch (err) { return; }
  // Not for a GM: the active GM's canvas checks the players' moves against walls and plays their effects.
  if (noCanvas || game.user.isGM) return;
  await game.settings.set("core", "noCanvas", true);
  window.location.reload();
  await new Promise(() => {}); // never resolve: page is reloading
}

/**
 * Core gives up after 10 tries 0.5 s apart and sends the browser to the exit page: a phone waking up often needs
 * longer than that to get its wifi back, and the player had to log in again (scan the QR again on a live day).
 * The phone keeps trying, a little slower, for as long as it takes.
 */
function keepReconnecting() {
  const manager = game.socket?.io;
  if (!manager?.reconnectionAttempts) return;
  manager.reconnectionAttempts(Infinity);
  manager.reconnectionDelayMax(3000);
}

function activateCompanion() {
  const adapter = getAdapter();
  log(`companion mode on (system adapter: ${adapter.constructor.id})`);
  document.body.classList.add("fcp-active");
  // dnd5e choices (spells and feats while leveling up, subclass) open as a phone list, not the compendium browser.
  if (game.system.id === "dnd5e") {
    installPicker();
    installAdvancementTheme();
  }
  // Riposi, configurazione del tiro, armatura di Daggerheart: nel vestito del companion (#21).
  installaFinestreTelefono();
  if (game.system.id === "daggerheart") installCharacterSetup();
  keepNoticesReadable();
  setLogContext(() => ({ tab: app?.activeTab ?? null, live: !!app?.live, companion: true, character: app?.actor?.name ?? null }));
  installRecovery();
  keepReconnecting();
  app = new CompanionApp(adapter);
  // The GM's phone is the music's remote control: silent, or it would echo the table's speakers.
  if (app.gmMusic) applyQuiet().catch(err => warn("could not mute this device", err));
  app.render({ force: true }).then(hideBoot, err => {
    hideBoot();
    reportError("render", err);
  });
  registerRefreshHooks();
  startWakeLock();
}

function isCurrentActor(doc) {
  return doc && app?.actor && doc.id === app.actor.id;
}

/** True when a scene update carries nothing but the module's explored-area flag. */
function onlyFogChanged(changes) {
  const keys = Object.keys(changes).filter(k => k !== "_id");
  if (keys.length !== 1 || keys[0] !== "flags") return false;
  const flags = Object.keys(changes.flags ?? {});
  if (flags.length !== 1 || flags[0] !== MODULE_ID) return false;
  return Object.keys(changes.flags[MODULE_ID] ?? {}).every(k => k === FOG_FLAG || k === `-=${FOG_FLAG}`);
}

function registerRefreshHooks() {
  const actorParts = ["header", "sheet", "actions", "inventory"];

  Hooks.on("updateActor", (actor, changes) => {
    if (isCurrentActor(actor)) app.markDirty(...actorParts);
    // A character just given to (or taken from) this player: the character picker has to know.
    else if ("ownership" in changes) app.markDirty(...actorParts);
  });
  for (const hook of ["createItem", "updateItem", "deleteItem"]) {
    Hooks.on(hook, item => { if (isCurrentActor(item.parent)) app.markDirty(...actorParts); });
  }
  for (const hook of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
    Hooks.on(hook, effect => {
      const actor = effect.parent?.documentName === "Actor" ? effect.parent : effect.parent?.parent;
      if (isCurrentActor(actor)) app.markDirty(...actorParts);
    });
  }

  Hooks.on("createChatMessage", message => app.onChatChanged(message, { created: true }));
  Hooks.on("updateChatMessage", message => app.onChatChanged(message));
  Hooks.on("deleteChatMessage", message => app.onChatChanged(message, { deleted: true }));

  // The targets strip lists the scene's tokens: refresh it too, but only when the last render showed it.
  const sceneParts = () => (app.showsTargets ? ["map", "actions"] : ["map"]);
  const targetParts = () => [...(app.showsTargets ? ["actions"] : []), ...(app.mapShowsTargets ? ["map"] : [])];
  for (const hook of ["createToken", "updateToken", "deleteToken"]) {
    Hooks.on(hook, token => { if (token.parent?.id === activeScene()?.id) app.markDirty(...sceneParts()); });
  }
  Hooks.on("updateScene", (scene, changes) => {
    // The GM saves the explored area every few seconds while the party moves: swap the mask in place instead of
    // redrawing map and actions on every phone (heat and battery on cheap phones, taps lost mid-redraw).
    if (scene.id === activeScene()?.id && onlyFogChanged(changes)) return app.onFogChanged(scene, targetParts());
    if ("active" in changes || scene.id === activeScene()?.id) app.markDirty(...sceneParts());
  });
  for (const hook of ["createCombat", "updateCombat", "deleteCombat", "createCombatant", "updateCombatant", "deleteCombatant"]) {
    Hooks.on(hook, () => { const parts = targetParts(); if (parts.length) app.markDirty(...parts); });
  }
  Hooks.on("canvasReady", () => app.markDirty("map"));
  // Walls drawn on the minimap, and the GM's map options, were stale until something else redrew the map.
  for (const hook of ["createWall", "updateWall", "deleteWall"]) {
    Hooks.on(hook, wall => { if (wall.parent?.id === activeScene()?.id) app.markDirty("map"); });
  }
  Hooks.on("updateSetting", setting => {
    if (setting.key?.startsWith(`${MODULE_ID}.`) && !setting.key.endsWith(".liveDisplay")) app.markDirty("map", "actions", "sheet");
  });
  Hooks.on("updateUser", (user, changes) => {
    if (user.id === game.user.id && "character" in changes) app.render({ force: true });
  });

  if (app.notes) {
    // The GM's desk: lists of sheets and accounts, and the document open in Sheets or Compendia.
    for (const name of ["Actor", "Item", "Folder"]) {
      for (const verb of ["create", "update", "delete"]) {
        Hooks.on(`${verb}${name}`, (doc, changes) => app.gmActors.onDocumentChange(doc, verb === "update" ? changes : null));
      }
    }
    Hooks.on("deleteActor", actor => app.onActorDeleted(actor));
    for (const hook of ["createUser", "updateUser", "deleteUser", "userConnected"]) Hooks.on(hook, () => app.gmUsers.onUserChange());
    Hooks.on("updateCompendium", () => app.gmPacks.onPackChange());
    // The ticks for the dashboard are the ponte module's world settings: changed on the laptop, they show here too.
    if (app.gmSend) {
      for (const verb of ["create", "update"]) Hooks.on(`${verb}Setting`, setting => app.gmSend.onSetting(setting.key));
      for (const verb of ["create", "update", "delete"]) Hooks.on(`${verb}Actor`, () => app.gmSend.onActorChange());
    }
    // The encounter plan is the planner module's world setting: saved from the laptop, it shows here too.
    if (app.gmEncounters) {
      for (const verb of ["create", "update"]) Hooks.on(`${verb}Setting`, setting => app.gmEncounters.onSetting(setting.key));
      for (const verb of ["create", "update", "delete"]) {
        Hooks.on(`${verb}Actor`, (actor, changes) => app.gmEncounters.onActorChange(actor, verb === "update" ? changes : null));
      }
    }
    // Music is shared: a track started at the laptop, or one that just ended, shows on the phone too.
    for (const name of ["Playlist", "PlaylistSound"]) {
      for (const verb of ["create", "update", "delete"]) Hooks.on(`${verb}${name}`, () => app.gmMusic.onChange());
    }
    for (const name of ["JournalEntry", "JournalEntryPage", "Folder"]) {
      Hooks.on(`create${name}`, doc => app.notes.onDocumentChange(doc));
      Hooks.on(`delete${name}`, doc => app.notes.onDocumentChange(doc, { deleted: true }));
    }
    Hooks.on("updateJournalEntry", doc => app.notes.onDocumentChange(doc));
    Hooks.on("updateFolder", doc => app.notes.onDocumentChange(doc));
  }
}
