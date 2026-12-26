export const MODULE_ID = "foundry-companion-local-phone";
export const SOCKET_NAME = `module.${MODULE_ID}`;
export const CSS_PREFIX = "fcp";

export const SETTINGS = {
  MOBILE_MODE: "mobileMode",
  CANVAS_PROMPTED: "canvasPrompted",
  MINIMAP_TOKENS: "minimapTokens",
  MOVE_RELAY: "moveRelay",
  MAP_FOG: "mapFog",
  MAP_STYLE: "mapStyle",
  CHAT_LIMIT: "chatLimit",
  QUICK_ROLLS: "quickRolls",
  DIGITAL_DICE: "digitalDice",
  DICE_ALL: "diceAll",
  DICE_CHOICE: "diceChoice",
  LAST_ACTOR: "lastActor",
  LAST_TAB: "lastTab",
  RECENT_NOTES: "recentNotes",
  KEEP_AWAKE: "keepAwake",
  LIVE_DAY: "liveDay",
  LIVE_LOGIN_URL: "liveLoginUrl",
  LIVE_DISPLAY: "liveDisplay",
  MAP_COLLAPSED: "mapCollapsed",
  CARD_ART: "cardArt",
  MUSIC_QUIET: "musicQuiet"
};

/* Order of the bottom bar: what a player touches most often first, the map last. */
export const TABS = ["sheet", "actions", "inventory", "chat", "map"];

/**
 * The GM has no character: notes, the sheets and compendia to look things up, the table's music, the encounter
 * planner (dnd5e worlds only), the send to the dashboard (worlds with the ponte module), the accounts, and chat.
 */
export const GM_TABS = ["notes", "actors", "packs", "music", "encounters", "send", "users", "chat"];

/**
 * Tabs opened from the «⋯» menu instead of the bottom bar: five thumbs fit there, accounts are touched rarely,
 * encounters are prepared before the session and the dashboard is sent to after it.
 */
export const MENU_TABS = ["encounters", "send", "users"];

/** The GM looking at a player's sheet: the character's tabs without the map (the GM's own canvas moves tokens). */
export const GM_VIEW_TABS = ["sheet", "actions", "inventory", "chat"];

export function log(...args) {
  console.log(`${MODULE_ID} |`, ...args);
}

export function warn(...args) {
  console.warn(`${MODULE_ID} |`, ...args);
}
