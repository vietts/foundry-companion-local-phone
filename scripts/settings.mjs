import { MODULE_ID, SETTINGS } from "./constants.mjs";
import { LiveAccessApp } from "./app/live-access.mjs";

export function registerSettings() {
  game.settings.register(MODULE_ID, SETTINGS.MOBILE_MODE, {
    name: "FCP.Settings.MobileMode.Name",
    hint: "FCP.Settings.MobileMode.Hint",
    scope: "client",
    config: true,
    type: String,
    choices: {
      auto: "FCP.Settings.MobileMode.Auto",
      on: "FCP.Settings.MobileMode.On",
      off: "FCP.Settings.MobileMode.Off"
    },
    default: "auto",
    requiresReload: true
  });

  game.settings.register(MODULE_ID, SETTINGS.KEEP_AWAKE, {
    name: "FCP.Settings.KeepAwake.Name",
    hint: "FCP.Settings.KeepAwake.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => import("./wake-lock.mjs").then(m => m.syncWakeLock())
  });

  game.settings.register(MODULE_ID, SETTINGS.LIVE_DAY, {
    name: "FCP.Settings.LiveDay.Name",
    hint: "FCP.Settings.LiveDay.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    requiresReload: true
  });

  game.settings.register(MODULE_ID, SETTINGS.LIVE_LOGIN_URL, {
    name: "FCP.Settings.LiveLoginUrl.Name",
    hint: "FCP.Settings.LiveLoginUrl.Hint",
    scope: "world",
    config: true,
    type: String,
    default: ""
  });

  // The table display chosen in the live day window: never guessed, so a QR cannot land on a player's phone.
  game.settings.register(MODULE_ID, SETTINGS.LIVE_DISPLAY, {
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  // Daggerheart: the module ships no card art (it belongs to its publisher); the GM points at a folder of their own.
  game.settings.register(MODULE_ID, SETTINGS.CARD_ART, {
    name: "FCP.Settings.CardArt.Name",
    hint: "FCP.Settings.CardArt.Hint",
    scope: "world",
    config: game.system.id === "daggerheart",
    type: String,
    default: "assets/carte-daggerheart",
    requiresReload: true
  });

  game.settings.registerMenu(MODULE_ID, "liveAccess", {
    name: "FCP.Live.Menu.Name",
    label: "FCP.Live.Menu.Label",
    hint: "FCP.Live.Menu.Hint",
    icon: "fa-solid fa-qrcode",
    type: LiveAccessApp,
    restricted: true
  });

  game.settings.register(MODULE_ID, SETTINGS.CANVAS_PROMPTED, {
    name: "FCP.Settings.CanvasPrompted.Name",
    scope: "client",
    config: false,
    type: Boolean,
    default: false
  });

  game.settings.register(MODULE_ID, SETTINGS.MINIMAP_TOKENS, {
    name: "FCP.Settings.MinimapTokens.Name",
    hint: "FCP.Settings.MinimapTokens.Hint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      owned: "FCP.Settings.MinimapTokens.Owned",
      friendly: "FCP.Settings.MinimapTokens.Friendly",
      all: "FCP.Settings.MinimapTokens.All"
    },
    default: "friendly"
  });

  game.settings.register(MODULE_ID, SETTINGS.MOVE_RELAY, {
    name: "FCP.Settings.MoveRelay.Name",
    hint: "FCP.Settings.MoveRelay.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(MODULE_ID, SETTINGS.MAP_FOG, {
    name: "FCP.Settings.MapFog.Name",
    hint: "FCP.Settings.MapFog.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(MODULE_ID, SETTINGS.MAP_STYLE, {
    name: "FCP.Settings.MapStyle.Name",
    hint: "FCP.Settings.MapStyle.Hint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      schematic: "FCP.Settings.MapStyle.Schematic",
      image: "FCP.Settings.MapStyle.Image"
    },
    default: "schematic"
  });

  game.settings.register(MODULE_ID, SETTINGS.CHAT_LIMIT, {
    name: "FCP.Settings.ChatLimit.Name",
    hint: "FCP.Settings.ChatLimit.Hint",
    scope: "client",
    config: true,
    type: Number,
    range: { min: 10, max: 200, step: 10 },
    default: 40
  });

  // The GM turns digital dice on for every phone: a client setting alone could not be reached from a phone,
  // where Foundry's settings window is hidden behind the companion.
  game.settings.register(MODULE_ID, SETTINGS.DICE_ALL, {
    name: "FCP.Settings.DiceAll.Name",
    hint: "FCP.Settings.DiceAll.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: () => game.modules.get(MODULE_ID)?.api?.getApp()?.render({ force: true })
  });

  // This phone's own choice from the companion's «⋯» menu: "" follows the GM, "on"/"off" overrides.
  game.settings.register(MODULE_ID, SETTINGS.DICE_CHOICE, {
    scope: "client",
    config: false,
    type: String,
    default: ""
  });

  game.settings.register(MODULE_ID, SETTINGS.DIGITAL_DICE, {
    name: "FCP.Settings.DigitalDice.Name",
    hint: "FCP.Settings.DigitalDice.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: () => game.modules.get(MODULE_ID)?.api?.getApp()?.render({ force: true })
  });

  game.settings.register(MODULE_ID, SETTINGS.QUICK_ROLLS, {
    name: "FCP.Settings.QuickRolls.Name",
    hint: "FCP.Settings.QuickRolls.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(MODULE_ID, SETTINGS.LAST_ACTOR, {
    scope: "client",
    config: false,
    type: String,
    default: ""
  });

  game.settings.register(MODULE_ID, SETTINGS.LAST_TAB, {
    scope: "client",
    config: false,
    type: String,
    default: "sheet"
  });

  /* "" = the mode's default (collapsed on a live day, open otherwise), then whatever the player chose on this device. */
  game.settings.register(MODULE_ID, SETTINGS.MAP_COLLAPSED, {
    scope: "client",
    config: false,
    type: String,
    default: ""
  });

  /* The GM's phone as the music's remote control: { on, saved } with the volumes this device had before muting. */
  game.settings.register(MODULE_ID, SETTINGS.MUSIC_QUIET, {
    scope: "client",
    config: false,
    type: Object,
    default: {}
  });

  game.settings.register(MODULE_ID, SETTINGS.RECENT_NOTES, {
    scope: "client",
    config: false,
    type: Array,
    default: []
  });
}

export function getSetting(key) {
  return game.settings.get(MODULE_ID, key);
}

export async function setSetting(key, value) {
  return game.settings.set(MODULE_ID, key, value);
}
