import { MODULE_ID, SETTINGS, TABS, GM_TABS, GM_VIEW_TABS, MENU_TABS, warn } from "../constants.mjs";
import { getSetting, setSetting } from "../settings.mjs";
import { activeScene, actorTokens, ownedTokens, visibleMinimapTokens, shiftedPosition, positionAtCenter } from "../movement.mjs";
import { requestMove, requestPlay, noticeOnce } from "../socket.mjs";
import { vfxApi, hasEffect, resolveActionId } from "../vfx.mjs";
import { filterCandidates, orderCandidates, isExplored, pruneTargets, failureKey } from "./targets-data.mjs";
import { FOG_FLAG } from "../fog.mjs";
import { GmNotes } from "./gm-notes.mjs";
import { GmActors, GmPacks, GmUsers } from "./gm-desk.mjs";
import { GmMusic, releaseQuiet } from "./gm-music.mjs";
import { GmEncounters } from "./gm-encounters.mjs";
import { GmSend } from "./gm-send.mjs";
import { tidyOrder } from "./gm-data.mjs";
import { setDesktopForSession, isLivePlayer } from "../device.mjs";
import { reportError, errorPart } from "../errors.mjs";
import { assicuraStile, sfondoUrl } from "../scheda-tavolo/tema.mjs";
import { CorniceDh } from "../scheda-tavolo/dh/cornice.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const T = `modules/${MODULE_ID}/templates/parts`;
const VIDEO_RE = /\.(webm|mp4|m4v|ogv|ogg)(\?.*)?$/i;
/** Tablet layout: the sheet stays on the left, the other tabs open on the right. Phones in landscape stay single-column. */
const WIDE_QUERY = "(min-width: 740px) and (min-height: 500px)";
/** Same query as the CSS that shows the sideways pad. */
// min-aspect-ratio: an on-screen keyboard in portrait can make the page "landscape" and short; it is never that wide.
const PAD_QUERY = "(orientation: landscape) and (max-height: 500px) and (min-aspect-ratio: 4/3)";
/** Parts that are tabs: a hidden one is redrawn when it is opened, not while it is out of sight. */
const TAB_PARTS = new Set(["notes", "actors", "packs", "music", "encounters", "send", "users", "sheet", "actions", "inventory", "chat", "map"]);
/** After a finger leaves the screen the click still has to arrive on the same button. */
const TOUCH_GRACE_MS = 350;
const MOVE_LIMIT_MS = 20000;

/** Parts that do not exist in each mode: the GM has no character, players have no notes and no desk. */
const GM_PARTS = ["notes", "actors", "packs", "music", "encounters", "send", "users"];
const GM_HIDDEN_PARTS = ["sheet", "actions", "inventory", "map", "modes", "pad"];
const PLAYER_HIDDEN_PARTS = GM_PARTS;
/** The GM on a player's sheet: that character's tabs, no desk and no map. */
const GM_VIEW_HIDDEN_PARTS = [...GM_PARTS, "map", "pad"];

const TAB_ICONS = {
  sheet: "ph-duotone ph-scroll",
  actions: "ph-duotone ph-sword",
  inventory: "ph-duotone ph-backpack",
  chat: "ph-duotone ph-chat-teardrop-text",
  map: "ph-duotone ph-compass",
  notes: "ph-duotone ph-scroll",
  actors: "ph-duotone ph-identification-card",
  packs: "ph-duotone ph-books",
  music: "ph-duotone ph-music-notes",
  // The icon font is a subset: crossed swords are already in it, and the GM's desk has no Actions tab to confuse them with.
  encounters: "ph-duotone ph-sword",
  send: "ph-duotone ph-arrow-up-right",
  users: "ph-duotone ph-users"
};

/** Actions that roll dice with the phone's roll mode. */
const ROLLING_ACTIONS = new Set(["roll", "useItem", "useActivity"]);

export class CompanionApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(adapter, options = {}) {
    super(options);
    this.adapter = adapter;
    this.notes = game.user.isGM ? new GmNotes(this) : null;
    // The GM's desk: sheets and stat blocks, compendia, accounts. Only for a GM, like the notes.
    this.gmActors = this.notes ? new GmActors(this) : null;
    this.gmPacks = this.notes ? new GmPacks(this) : null;
    this.gmUsers = this.notes ? new GmUsers(this) : null;
    this.gmMusic = this.notes ? new GmMusic(this) : null;
    // The encounter planner: only where its module can exist, a dnd5e world.
    this.gmEncounters = this.notes && GmEncounters.offered ? new GmEncounters(this) : null;
    // The send to the dashboard: only with the ponte module active.
    this.gmSend = this.notes && GmSend.offered ? new GmSend(this) : null;
    /** The character whose sheet the GM has open as its player sees it; null at the desk. */
    this.gmActorId = null;
    /** The desk tab to go back to. */
    this.gmDeskTab = "actors";
    this.live = !this.notes && isLivePlayer();
    // Live day: the paper sheet is on the table, so the phone always opens on the map; the rest is one tap away.
    const lastTab = this.live ? "map" : getSetting(SETTINGS.LAST_TAB);
    this.activeTab = this.tabs.includes(lastTab) ? lastTab : this.tabs[0];
    this.step = 1;
    this.tokenId = null;
    this.mapTarget = null;
    this.unreadChat = 0;
    this._chatCache = new Map();
    this._actorId = getSetting(SETTINGS.LAST_ACTOR) || null;
    this.expandedItems = new Set();
    this.pin = null;
    this.sheetPane = "stats";
    this.condPicker = false;
    this.spellQuery = "";
    this.spellFilter = "all";
    /** Tokens targeted from the phone. Without a canvas `game.user.targets` stays empty, so the ids live here. */
    this.targetIds = new Set();
    this.wideQuery = window.matchMedia?.(WIDE_QUERY) ?? null;
    this.padQuery = window.matchMedia?.(PAD_QUERY) ?? null;
    this.#onWideChange = () => this.render();
    this.#onFullscreenChange = () => this.markDirty("pad");
    this.#restoreView();
  }

  /*
   * Foundry reloads the page when the socket comes back after 5 s or more (a phone locked between turns).
   * The view is kept in this tab's sessionStorage, so the reload puts the player back where they were.
   */
  static VIEW_KEY = "fcp-view";

  #restoreView() {
    let view;
    try { view = JSON.parse(sessionStorage.getItem(CompanionApp.VIEW_KEY) ?? "null"); } catch (err) { view = null; }
    if (!view || view.userId !== game.user.id || Date.now() - (view.at ?? 0) > 6 * 3600_000) return;
    // The GM was on a player's sheet: back there, if that character still exists.
    if (this.notes && view.gmActor && game.actors.get(view.gmActor)) this.gmActorId = view.gmActor;
    if (this.tabs.includes(view.tab)) this.activeTab = view.tab;
    else if (this.viewing) this.activeTab = "sheet";
    // A character assigned by the GM in the meantime wins over the one the phone had open.
    if (view.actorId && (view.assigned ?? null) === (game.user.character?.id ?? null)) this._actorId = view.actorId;
    if (this.viewing) this._actorId = this.gmActorId;
    if ([1, 2, 3].includes(view.step)) this.step = view.step;
    if (typeof view.pane === "string") this.sheetPane = view.pane;
    this.expandedItems = new Set(Array.isArray(view.expanded) ? view.expanded : []);
    this.targetIds = new Set(Array.isArray(view.targets) ? view.targets : []);
  }

  saveView() {
    const view = {
      userId: game.user.id, at: Date.now(), tab: this.activeTab, actorId: this._actorId, step: this.step,
      assigned: game.user.character?.id ?? null,
      gmActor: this.gmActorId,
      pane: this.sheetPane, expanded: [...this.expandedItems], targets: [...this.targetIds]
    };
    try { sessionStorage.setItem(CompanionApp.VIEW_KEY, JSON.stringify(view)); } catch (err) { /* private mode */ }
  }

  #onWideChange;
  #onFullscreenChange;

  /** Two columns (tablet): the sheet is always shown, so the active tab is one of the others. */
  get wide() {
    return !!this.wideQuery?.matches;
  }

  /** The GM at the desk: notes, sheets, compendia, accounts and chat instead of a character. */
  get gmMode() {
    return !!this.notes && !this.gmActorId;
  }

  /** The GM on a player's sheet, exactly as that player has it on the phone. */
  get viewing() {
    return !!this.notes && !!this.gmActorId;
  }

  get tabs() {
    if (this.gmMode) return GM_TABS.filter(id => !this.#missingDesks.includes(id));
    return this.viewing ? GM_VIEW_TABS : TABS;
  }

  /** Desk tabs that belong to another module, when that module is not in this world. */
  get #missingDesks() {
    return [this.gmEncounters ? null : "encounters", this.gmSend ? null : "send"].filter(Boolean);
  }

  /** The bottom bar: the tabs of this mode, without the ones that live in the «⋯» menu. */
  get navTabs() {
    return this.tabs.filter(id => !MENU_TABS.includes(id));
  }

  get hiddenParts() {
    if (this.gmMode) return [...GM_HIDDEN_PARTS, ...this.#missingDesks];
    return this.viewing ? GM_VIEW_HIDDEN_PARTS : PLAYER_HIDDEN_PARTS;
  }

  /**
   * A character with a player's sheet in this system: the GM opens it as the player does. Anything else
   * (NPCs, adversaries, summons, every actor of a system without an adapter) is read as a stat block.
   */
  isPlayable(actor) {
    return !!actor && actor.type === "character" && this.adapter.constructor.id !== "generic" && this.adapter.isPlayable(actor);
  }

  /** The tab pinned to the left column in two columns: the sheet, or the GM's notes. */
  get primaryTab() {
    return this.gmMode ? "notes" : "sheet";
  }

  /** The tab the header describes: in two columns it heads the sheet column. */
  get headerTab() {
    return this.wide ? this.primaryTab : this.activeTab;
  }

  /** Minimap folded away: on a live day the map is on the big screen, the phone keeps the pad and the targets. */
  get mapCollapsed() {
    const choice = getSetting(SETTINGS.MAP_COLLAPSED);
    return choice ? choice === "closed" : this.live;
  }

  /** Digital dice off = reference mode: nothing rolls, items open their text. */
  /** This phone's choice from the menu, else the device setting or the GM's choice for every phone. */
  get diceEnabled() {
    const choice = getSetting(SETTINGS.DICE_CHOICE);
    if (choice === "on" || choice === "off") return choice === "on";
    return !!getSetting(SETTINGS.DIGITAL_DICE) || !!getSetting(SETTINGS.DICE_ALL);
  }

  static DEFAULT_OPTIONS = {
    id: "fcp-app",
    tag: "section",
    classes: ["fcp"],
    window: { frame: false, positioned: false },
    actions: {
      // "tab" is reserved: ApplicationV2 handles data-action="tab" itself and throws without a tab group.
      switchTab: CompanionApp.#onTab,
      selectActor: CompanionApp.#onSelectActor,
      refresh: CompanionApp.#onRefresh,
      toggleDice: CompanionApp.#onToggleDice,
      exitCompanion: CompanionApp.#onExit,
      logOut: CompanionApp.#onLogOut,
      hpDelta: CompanionApp.#onHpDelta,
      hpApply: CompanionApp.#onHpApply,
      hpTemp: CompanionApp.#onHpTemp,
      counter: CompanionApp.#onAdapterAction,
      pin: CompanionApp.#onPin,
      setMode: CompanionApp.#onSetMode,
      roll: CompanionApp.#onAdapterAction,
      useItem: CompanionApp.#onAdapterAction,
      useActivity: CompanionApp.#onAdapterAction,
      rollDamage: CompanionApp.#onAdapterAction,
      toggleItem: CompanionApp.#onAdapterAction,
      rest: CompanionApp.#onAdapterAction,
      levelUp: CompanionApp.#onAdapterAction,
      charSetup: CompanionApp.#onAdapterAction,
      addSpells: CompanionApp.#onAdapterAction,
      spendUse: CompanionApp.#onAdapterAction,
      endConcentration: CompanionApp.#onAdapterAction,
      switchPane: CompanionApp.#onSwitchPane,
      togglePicker: CompanionApp.#onTogglePicker,
      spellFilter: CompanionApp.#onSpellFilter,
      expandItem: CompanionApp.#onExpandItem,
      toggleStatus: CompanionApp.#onToggleStatus,
      quickRoll: CompanionApp.#onQuickRoll,
      customRoll: CompanionApp.#onCustomRoll,
      sendChat: CompanionApp.#onSendChat,
      // Roll cards carry core's data-action="expandRoll": inside this window it is ours to handle.
      expandRoll: (event, target) => { event.preventDefault(); target.classList.toggle("expanded"); },
      move: CompanionApp.#onMove,
      mapTap: CompanionApp.#onMapTap,
      stepToggle: CompanionApp.#onStepToggle,
      selectToken: CompanionApp.#onSelectToken,
      toggleTarget: CompanionApp.#onToggleTarget,
      clearTargets: CompanionApp.#onClearTargets,
      playVfx: CompanionApp.#onPlayVfx,
      gmOpen: CompanionApp.#onGmOpen,
      gmBack: CompanionApp.#onGmBack,
      gmPage: CompanionApp.#onGmPage,
      gmFolder: CompanionApp.#onGmFolder,
      gmPlay: CompanionApp.#onGmPlay,
      gmLeave: CompanionApp.#onGmLeave,
      gmOpenPack: CompanionApp.#onGmOpenPack,
      gmClosePack: CompanionApp.#onGmClosePack,
      gmOpenUser: CompanionApp.#onGmOpenUser,
      gmCloseUser: CompanionApp.#onGmCloseUser,
      gmSuggestPassword: CompanionApp.#onGmSuggestPassword,
      gmSetPassword: CompanionApp.#onGmSetPassword,
      gmClearPassword: CompanionApp.#onGmClearPassword,
      gmMusicSound: CompanionApp.#onGmMusicSound,
      gmMusicStop: CompanionApp.#onGmMusicStop,
      gmMusicPause: CompanionApp.#onGmMusicPause,
      gmMusicStep: CompanionApp.#onGmMusicStep,
      gmMusicList: CompanionApp.#onGmMusicList,
      gmMusicPlaylist: CompanionApp.#onGmMusicPlaylist,
      gmMusicStopAll: CompanionApp.#onGmMusicStopAll,
      gmEncounter: CompanionApp.#onGmEncounter,
      gmSend: CompanionApp.#onGmSend,
      openNote: CompanionApp.#onOpenNote,
      closeNote: CompanionApp.#onCloseNote,
      notePage: CompanionApp.#onNotePage,
      toggleFolder: CompanionApp.#onToggleFolder,
      quickNote: CompanionApp.#onQuickNote,
      noteHeading: CompanionApp.#onNoteHeading,
      toggleMap: CompanionApp.#onToggleMap,
      dismissWelcome: CompanionApp.#onDismissWelcome,
      fullscreen: CompanionApp.#onFullscreen,
      noop: () => {}
    }
  };

  static PARTS = {
    header: { template: `${T}/header.hbs` },
    notes: { template: `${T}/notes.hbs`, scrollable: [""] },
    actors: { template: `${T}/actors.hbs`, scrollable: [""] },
    packs: { template: `${T}/packs.hbs`, scrollable: [""] },
    music: { template: `${T}/music.hbs`, scrollable: [""] },
    encounters: { template: `${T}/encounters.hbs`, scrollable: [""] },
    send: { template: `${T}/send.hbs`, scrollable: [""] },
    users: { template: `${T}/users.hbs`, scrollable: [""] },
    sheet: { template: `${T}/sheet.hbs`, scrollable: [""] },
    actions: { template: `${T}/items.hbs`, scrollable: [""] },
    inventory: { template: `${T}/items.hbs`, scrollable: [""] },
    chat: { template: `${T}/chat.hbs`, scrollable: [""] },
    map: { template: `${T}/map.hbs`, scrollable: [""] },
    // Roll mode bar: its own part so it sits above the nav, where the thumb is.
    modes: { template: `${T}/modes.hbs` },
    nav: { template: `${T}/nav.hbs` },
    // Phone turned sideways: a controller with a big pad over everything else (shown by CSS only).
    pad: { template: `${T}/pad.hbs` }
  };

  /* -------------------------------------------- */
  /*  State                                        */
  /* -------------------------------------------- */

  get actors() {
    // The GM on a player's sheet sees that character only: every sheet of the world is one tap away at the desk.
    if (this.viewing) return [game.actors.get(this.gmActorId)].filter(Boolean);
    const actors = this.adapter.playableActors();
    // Live day: the account belongs to one pregen, even if the player can see the others.
    return this.live ? actors.filter(a => a.id === game.user.character?.id) : actors;
  }

  get actor() {
    if (this.gmMode) return null;
    const actors = this.actors;
    let actor = actors.find(a => a.id === this._actorId);
    actor ??= actors.find(a => a.id === game.user.character?.id) ?? actors[0] ?? null;
    if (actor && actor.id !== this._actorId) {
      this._actorId = actor.id;
      setSetting(SETTINGS.LAST_ACTOR, actor.id);
    }
    return actor;
  }

  get token() {
    if (this.gmMode) return null;
    const scene = activeScene();
    if (!scene) return null;
    const mine = actorTokens(this.actor, scene);
    // Another owned token (a companion, an NPC lent by the GM) only when picked on purpose, never by default:
    // the pad moved it when the character itself was not on the scene.
    return mine.find(t => t.id === this.tokenId) ?? ownedTokens(scene).find(t => t.id === this.tokenId) ?? mine[0] ?? null;
  }

  /** Re-render only some parts, coalescing bursts of updates. */
  refreshParts = foundry.utils.debounce(() => {
    if (!this._dirty.size) return;
    // A button replaced between finger down and up loses the tap: redraw once the finger is off the screen.
    if (this.#touching) return;
    // A failed render throws the window away: build it again from scratch instead of waiting forever.
    if (this.state === CompanionApp.RENDER_STATES.ERROR) {
      this._dirty.clear();
      this.render({ force: true }).catch(err => reportError("render", err, this.actor));
      return;
    }
    if (!this.rendered) {
      // Mid-render (or not rendered yet): try again shortly instead of dropping the update.
      if (this.state === CompanionApp.RENDER_STATES.RENDERING) setTimeout(() => this.refreshParts(), 120);
      return;
    }
    // The part holding the field being typed in waits until the field is left: redrawn under the keyboard, it lost
    // the cursor, and iOS does not reopen the keyboard outside a tap.
    const typing = this.#typingPart();
    const parts = Array.from(this._dirty).filter(p => p !== typing);
    this._dirty = new Set(typing && this._dirty.has(typing) ? [typing] : []);
    if (this._dirty.size) this.element.addEventListener("focusout", () => setTimeout(() => this.refreshParts(), 0), { once: true });
    if (parts.length) this.render({ parts });
  }, 80);

  /** The part with the focused text field, if any. */
  #typingPart() {
    const el = document.activeElement;
    if (!el || !this.element?.contains(el)) return null;
    const typing = el.matches?.("input:not([type=checkbox]):not([type=radio]):not([type=button]), textarea, select, [contenteditable=true], [contenteditable='']");
    return typing ? el.closest("[data-application-part]")?.dataset.applicationPart ?? null : null;
  }

  _dirty = new Set();
  /** Parts changed while out of sight: drawn when they show up again (tab opened, phone turned). */
  _stale = new Set();
  #touching = false;
  #touchTimer = null;

  markDirty(...parts) {
    // The sideways pad shows the same token as the map: whatever moves the map refreshes it too.
    if (parts.includes("map")) parts.push("pad");
    const hidden = this.hiddenParts;
    for (const p of parts) {
      if (hidden.includes(p)) continue;
      if (this.#inSight(p)) this._dirty.add(p);
      else this._stale.add(p);
    }
    this.refreshParts();
  }

  /** Whether a part is on screen now. Before the first render everything counts as visible. */
  #inSight(part) {
    if (!this.rendered) return true;
    if (part === "pad") return !!this.padQuery?.matches;
    if (!TAB_PARTS.has(part)) return true;
    return part === this.activeTab || (this.wide && part === this.primaryTab);
  }

  /** Draw what changed while hidden and is now in sight. */
  #flushStale() {
    const due = [...this._stale].filter(p => this.#inSight(p));
    for (const p of due) this._stale.delete(p);
    if (due.length) this.markDirty(...due);
  }

  #onPointerDown = () => {
    this.#touching = true;
    clearTimeout(this.#touchTimer);
    // A lost pointerup (finger dragged off the page) must not freeze the screen.
    this.#touchTimer = setTimeout(this.#onPointerUp, 4000);
  };

  #onPointerUp = () => {
    clearTimeout(this.#touchTimer);
    this.#touchTimer = setTimeout(() => {
      this.#touching = false;
      if (this._dirty.size) this.refreshParts();
    }, TOUCH_GRACE_MS);
  };

  #onPadChange = () => this.#flushStale();

  /** The click the grace period waits for has arrived (bubbling, after the action ran): redraw now, not 350 ms later. */
  #onClickDone = () => {
    clearTimeout(this.#touchTimer);
    this.#touching = false;
    if (this._dirty.size) this.refreshParts();
  };

  /** The header's «⋯» is a <details>: closed by a tap anywhere else, or once one of its items has been chosen. */
  #closeMenus = event => {
    for (const menu of this.element?.querySelectorAll("details.fcp-more[open]") ?? []) {
      if (!menu.contains(event.target) || event.target.closest(".fcp-more-menu button")) menu.open = false;
    }
  };

  /** Locking the phone hides the page first: that is the moment to keep the view for the reload that may follow. */
  #onHide = () => this.saveView();

  /** @override */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    for (const id of this.hiddenParts) delete parts[id];
    return parts;
  }

  /* -------------------------------------------- */
  /*  Rendering                                    */
  /* -------------------------------------------- */

  async _prepareContext(options) {
    try {
      return await this.#prepareSharedContext(options);
    } catch (err) {
      // The shared context feeds every part: without a fallback the window would freeze on the old screen.
      reportError("context", err, this.actor);
      return {
        panes: null, actor: null, actors: [], header: { hp: null, stats: [] },
        headerInfo: { left: game.i18n.localize("FCP.Title"), right: "", summary: "", pin: "", menu: false, exits: !this.live },
        dice: false, conditions: [], conditionsActive: false, activeTab: this.activeTab, headerTab: this.headerTab, wide: this.wide,
        gmViewing: this.viewing,
        menuTabs: [],
        tabs: this.navTabs.map(id => ({ id, label: game.i18n.localize(`FCP.Tabs.${id.capitalize()}`), icon: TAB_ICONS[id], active: id === this.activeTab }))
      };
    }
  }

  /**
   * One part at a time: in Foundry an error in any part removes the whole window. Here the broken part shows an
   * error card with a reload button, the other tabs keep working, and the GM is told.
   * @override
   */
  async _renderHTML(context, options) {
    const rendered = {};
    for (const partId of options.parts) {
      try {
        Object.assign(rendered, await super._renderHTML(context, { ...options, parts: [partId] }));
      } catch (err) {
        const message = reportError(partId, err, this.actor);
        rendered[partId] = errorPart(partId, message, partId === this.activeTab);
      }
    }
    return rendered;
  }

  async #prepareSharedContext(options) {
    // Two columns: the primary tab is always shown on the left, so the right column opens on
    // Actions for players (as before GM notes) and on Chat for the GM.
    if (this.wide && this.activeTab === this.primaryTab) this.activeTab = this.gmMode ? "chat" : "actions";
    const actor = this.actor;
    const actors = this.actors.map(a => ({ id: a.id, name: a.name, img: a.img, active: a.id === actor?.id }));
    const header = actor ? await this.adapter.prepareHeader(actor) : { hp: null, stats: [] };
    const panes = actor ? (this.adapter.sheetPanes?.(actor) ?? null) : null;
    const conditions = actor ? this.adapter.conditions(actor) : [];
    if (panes && !panes.some(p => p.key === this.sheetPane)) this.sheetPane = panes[0]?.key;
    return {
      panes: panes?.map(p => ({ ...p, active: p.key === this.sheetPane })) ?? null,
      actor: actor ? { id: actor.id, name: actor.name, img: actor.img, subtitle: this.adapter.subtitle(actor) } : null,
      actors,
      header,
      headerInfo: this.#headerInfo(actor, header),
      dice: this.diceEnabled,
      conditions,
      conditionsActive: conditions.some(c => c.active),
      activeTab: this.activeTab,
      headerTab: this.headerTab,
      wide: this.wide,
      gmViewing: this.viewing,
      // Tabs that live in the «⋯» menu: the one open now is not offered again.
      menuTabs: this.tabs.filter(id => MENU_TABS.includes(id) && id !== this.activeTab)
        .map(id => ({ id, label: game.i18n.localize(`FCP.Tabs.${id.capitalize()}`), icon: TAB_ICONS[id] })),
      tabs: this.navTabs.map(id => ({
        id,
        label: game.i18n.localize(`FCP.Tabs.${id.capitalize()}`),
        icon: TAB_ICONS[id],
        active: id === this.activeTab,
        badge: id === "chat" && this.activeTab !== "chat" && this.unreadChat ? this.unreadChat : null
      }))
    };
  }

  /** Pinned hint, derived from the live actor so it never goes stale. */
  #pinText(actor) {
    if (!this.pin || !actor || this.pin.actorId !== actor.id) return "";
    return this.adapter.pinText?.(actor, this.pin.key) ?? "";
  }

  /** Kicker, one-line summary and pinned hint shown by the header of each tab. */
  #headerInfo(actor, header) {
    const loc = key => game.i18n.localize(key);
    const tab = this.headerTab;
    const right = {
      sheet: actor ? this.adapter.kicker(actor) : "",
      actions: loc(this.diceEnabled ? "FCP.Hint.ActionsDice" : "FCP.Hint.Actions"),
      inventory: loc("FCP.Hint.Inventory"),
      chat: game.i18n.format("FCP.Hint.Chat", { n: getSetting(SETTINGS.CHAT_LIMIT) }),
      map: "",
      notes: ""
    }[tab] ?? "";
    return {
      left: tab === "sheet" ? loc("FCP.Title") : loc(`FCP.Tabs.${tab.capitalize()}`),
      right,
      // The map has no summary of its own: hit points and the rest, as in Actions.
      summary: header?.summary?.[tab === "map" ? "actions" : tab] ?? "",
      // Actions show the pin only where opening an item sets it (dnd5e); elsewhere it belongs to the sheet.
      pin: tab === "sheet" || (tab === "actions" && this.adapter.pinOnExpand) ? this.#pinText(actor) : "",
      // The «⋯» menu is on every tab: one small target instead of three buttons next to the name.
      menu: true,
      // Live day: no way out of the companion or of the account by mistake, only reload.
      exits: !this.live
    };
  }

  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    const actor = this.actor;
    switch (partId) {
      case "header":
        context.chat = this.#diceBar();
        break;
      case "sheet":
        context.sheet = actor ? await this.adapter.prepareSheet(actor, {
          dice: this.diceEnabled, pinned: this.pin?.actorId === actor.id ? this.pin.key : null
        }) : { sections: [], rests: [] };
        this.#disegno = context.sheet.disegno ?? null;
        context.hpDraft = this.#draft("hpAmount");
        if (!this.diceEnabled) this.#stripRolls(context.sheet);
        if (context.panes) {
          // Sections tagged with a pane show only under their sub-tab; untagged ones always.
          context.sheet.sections = (context.sheet.sections ?? []).filter(s => !s.pane || s.pane === this.sheetPane);
          if (context.sheet.restsPane && context.sheet.restsPane !== this.sheetPane) context.sheet.rests = context.sheet.levelUps = [];
        }
        for (const section of context.sheet.sections ?? []) {
          for (const tile of section.tiles ?? []) {
            // Zero and below read lighter, as dnd5e already marks its abilities: one rule for every number.
            tile.zero ??= /^([+−-]?0|[−-]\d+)$/.test(String(tile.value).trim());
            tile.pinned = tile.action === "pin" && this.pin?.actorId === actor?.id && this.pin?.key === tile.data?.key;
            // «Tap to roll»: only what really rolls is green. Experiences are picked for the next roll, not rolled.
            tile.rolls = tile.action === "roll" && tile.data?.kind !== "experience";
          }
          section.rolls = (section.tiles ?? []).some(t => t.rolls);
        }
        context.statTiles = this.#statTiles(context.header?.stats, actor);
        context.condPicker = this.condPicker;
        break;
      case "actions":
        context.tabId = "actions";
        // One use button per row, for every system: the old `useInBody` (dnd5e: open the row, then Use) is gone.
        context.groups = actor ? (await this.adapter.prepareActions(actor)).groups : [];
        await this.#decorateItems(actor, context.groups);
        context.targets = actor && this.#decorateVfx(actor, context.groups) ? this.#prepareTargets() : null;
        this.showsTargets = !!context.targets;
        break;
      case "inventory":
        context.tabId = "inventory";
        context.targets = null;
        context.groups = actor ? (await this.adapter.prepareInventory(actor)).groups : [];
        context.spellQuery = this.spellQuery;
        context.spellFilter = this.spellFilter;
        await this.#decorateItems(actor, context.groups);
        break;
      case "notes":
        context.notes = await this.notes.prepare();
        break;
      case "actors":
        context.gm = await this.gmActors.prepare();
        break;
      case "packs":
        context.gm = await this.gmPacks.prepare();
        break;
      case "music":
        context.gm = this.gmMusic.prepare();
        break;
      case "encounters":
        context.gm = this.gmEncounters?.prepare() ?? { missing: true };
        break;
      case "send":
        context.gm = this.gmSend?.prepare() ?? {};
        break;
      case "users":
        context.gm = this.gmUsers.prepare();
        break;
      case "chat":
        // In two columns the header belongs to the sheet, so the chat carries its own dice bar.
        context.chat = { ...this.#diceBar(), messageDraft: this.#draft("message") };
        break;
      case "pad":
        context.pad = this.#preparePad();
        break;
      case "map":
        context.map = this.#prepareMap();
        context.mapCollapsed = this.mapCollapsed;
        // Who is attacking whom: the GM sees these targets on the canvas. Only with the map folded:
        // under an open map the strip would push the pad off a phone screen.
        context.targets = actor && context.map.hasToken && context.mapCollapsed ? this.#prepareTargets() : null;
        this.mapShowsTargets = !!context.targets;
        break;
    }
    return context;
  }

  #diceBar() {
    return { quickDice: ["d4", "d6", "d8", "d10", "d12", "d20", "d100"], formulaDraft: this.#draft("formula") };
  }

  /** Current value of a text input, so a re-render does not wipe what the player is typing. */
  #draft(name) {
    // Not gated on `rendered`: during a re-render the state is already RENDERING but the old DOM is still there.
    return this.element?.querySelector(`input[name=${name}]`)?.value ?? "";
  }

  /** Reference mode: tiles stay informative but do not roll; no advantage/reaction bar. */
  #stripRolls(sheet) {
    sheet.modes = null;
    for (const section of sheet.sections ?? []) {
      for (const tile of section.tiles ?? []) {
        if (tile.action !== "roll") continue;
        if (tile.data?.pin && this.adapter.pinText) {
          // Reference mode: tapping pins what to roll at the table in the header.
          tile.action = "pin";
          tile.data = { key: tile.data.pin };
          continue;
        }
        if (tile.data?.kind === "trait" && this.adapter.pinText) {
          // Reference mode: tapping a trait pins its dice recipe in the header instead of rolling.
          tile.action = "pin";
          continue;
        }
        tile.action = "noop";
        if (tile.data?.kind === "experience") { tile.sub = null; tile.prof = false; }
      }
    }
  }

  /** The numbers under the hit points: the ones that roll (initiative) roll, or pin their recipe in reference mode. */
  #statTiles(stats, actor) {
    return (stats ?? []).map(s => {
      if (s.action !== "roll") return { ...s, action: null };
      if (this.diceEnabled) return { ...s, rolls: true };
      const key = s.data?.pin;
      if (!key || !this.adapter.pinText) return { ...s, action: null };
      return { ...s, action: "pin", data: { key }, pinned: this.pin?.actorId === actor?.id && this.pin?.key === key };
    });
  }

  /** Hide "use" buttons in reference mode and inline the enriched text of expanded items. */
  async #decorateItems(actor, groups) {
    const dice = this.diceEnabled;
    const TextEditor = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
    for (const group of groups) {
      for (const row of group.items) {
        if (!dice && (row.action === "useItem" || row.action === "useActivity")) row.action = null;
        if (!row.id || !this.expandedItems.has(row.id)) continue;
        const item = actor?.items.get(row.itemId ?? row.id);
        if (!item) continue;
        // Non identificato (dnd5e): il giocatore vede solo la descrizione «da ignoto», mai quella vera.
        const raw = item.system?.identified === false ? item.system.unidentified?.description ?? ""
          : item.system?.description?.value ?? item.system?.description ?? "";
        try {
          row.description = await TextEditor.enrichHTML(typeof raw === "string" ? raw : "", { relativeTo: item, secrets: false });
        } catch (err) {
          row.description = "";
        }
        row.expanded = true;
        if (!row.description) row.description = `<p>${game.i18n.localize("FCP.Empty")}</p>`;
      }
    }
  }

  /** Mark the rows whose item has an effect; true when at least one does. */
  #decorateVfx(actor, groups) {
    if (!vfxApi()) return false;
    let any = false;
    for (const group of groups) {
      for (const row of group.items ?? []) {
        const item = row.id ? actor.items.get(row.itemId ?? row.id) : null;
        const actionId = resolveActionId(item, row.data?.["action-id"]);
        if (item && hasEffect(item, actionId)) {
          row.vfx = { actionId: actionId ?? "" };
          any = true;
        }
      }
    }
    return any;
  }

  /** Candidates of the targets strip: visible tokens of the active scene, nearest first, mine last. */
  #prepareTargets() {
    const scene = activeScene();
    const origin = this.token;
    if (!scene || !origin) return { noToken: true };
    const grid = scene.grid;
    const center = t => ({ x: t.x + (t.width * grid.sizeX) / 2, y: t.y + (t.height * grid.sizeY) / 2 });
    const o = center(origin);
    const distance = t => {
      const c = center(t);
      return Math.max(Math.abs(c.x - o.x) / grid.sizeX, Math.abs(c.y - o.y) / grid.sizeY);
    };
    const combat = game.combats?.find(c => c.scene?.id === scene.id && c.started) ?? null;
    const combatants = combat ? combat.turns.map(c => c.tokenId).filter(Boolean) : [];
    const fog = this.#fogTest(scene, center);
    const list = orderCandidates(
      filterCandidates(scene.tokens.contents, { explored: fog?.test ?? null }),
      { originId: origin.id, combatants, distance }
    );
    // Targets that left the strip (deleted, hidden, fogged, other scene) are dropped, so they are never sent.
    // Not while the first fog mask is still decoding: everything but the user's own tokens would look unexplored.
    if (!fog?.pending && pruneTargets(this.targetIds, new Set(list.map(t => t.id)))) this.#syncTargets();
    return {
      list: list.map(t => ({
        id: t.id,
        name: t.name,
        short: (t.name ?? "").trim().split(/\s+/)[0].slice(0, 10),
        img: this.#tokenImage(t),
        cls: t.id === origin.id ? "mine"
          : (t.isOwner || t.disposition === CONST.TOKEN_DISPOSITIONS.FRIENDLY) ? "friendly"
          : t.disposition === CONST.TOKEN_DISPOSITIONS.HOSTILE ? "hostile" : "other",
        selected: this.targetIds.has(t.id),
        mine: t.id === origin.id
      })),
      count: this.targetIds.size,
      countLabel: game.i18n.format(this.targetIds.size === 1 ? "FCP.Vfx.ChosenOne" : "FCP.Vfx.ChosenMany", { n: this.targetIds.size }),
      color: game.user.color?.css ?? String(game.user.color ?? "")
    };
  }

  #fog = { src: null, sceneId: null, data: null };

  /**
   * New explored area on the active scene: update the minimap's mask where it is drawn. Only the targets strips
   * (`parts`) need a redraw, since fog decides which tokens can be targeted; a missing minimap falls back to a redraw.
   */
  onFogChanged(scene, parts = []) {
    const src = getSetting(SETTINGS.MAP_FOG) ? scene.getFlag(MODULE_ID, FOG_FLAG) ?? null : null;
    const layer = this.element?.querySelector(".fcp-minimap .fcp-mm-layer");
    // Folded minimap (the live day default): nothing to repaint but the targets strips.
    if (!layer && this.mapCollapsed) return parts.length ? this.markDirty(...parts) : undefined;
    if (!layer) return this.markDirty("map", ...parts);
    if (src) layer.style.setProperty("--fcp-fog", `url('${src}')`);
    else layer.style.removeProperty("--fcp-fog");
    layer.classList.toggle("unexplored", !!getSetting(SETTINGS.MAP_FOG) && !src);
    if (parts.length) this.markDirty(...parts);
  }

  /**
   * With fog on, `{ test, pending }`: `test(token)` says whether the token's center is explored, `pending` that
   * no mask of this scene is decoded yet. Null when fog is off.
   */
  #fogTest(scene, center) {
    if (!getSetting(SETTINGS.MAP_FOG)) return null;
    const src = scene.getFlag(MODULE_ID, FOG_FLAG);
    if (!src) return { test: () => false, pending: false }; // nothing explored yet: only the user's own tokens
    if (this.#fog.src !== src) this.#loadFog(src, scene.id);
    // The explored area only grows: until the new image is decoded the previous mask of this scene still holds.
    const mask = this.#fog.sceneId === scene.id ? this.#fog.data : null;
    if (!mask) return { test: () => false, pending: true }; // re-rendered once decoded
    const d = scene.dimensions;
    return {
      pending: false,
      test: t => {
        const c = center(t);
        return isExplored(mask, ((c.x - d.sceneX) * mask.width) / d.sceneWidth, ((c.y - d.sceneY) * mask.height) / d.sceneHeight);
      }
    };
  }

  /** Decode the explored-area image once per change and re-render the actions. */
  #loadFog(src, sceneId) {
    const previous = this.#fog.sceneId === sceneId ? this.#fog.data : null;
    this.#fog = { src, sceneId, data: previous };
    const img = new Image();
    img.onload = () => {
      if (this.#fog.src !== src) return;
      const el = document.createElement("canvas");
      el.width = img.naturalWidth;
      el.height = img.naturalHeight;
      const ctx = el.getContext("2d");
      ctx.drawImage(img, 0, 0);
      this.#fog.data = ctx.getImageData(0, 0, el.width, el.height);
      // Only the targets strips read the mask: redraw where one is shown.
      const parts = [...(this.showsTargets ? ["actions"] : []), ...(this.mapShowsTargets ? ["map"] : [])];
      if (parts.length) this.markDirty(...parts);
    };
    img.onerror = () => warn("could not read the explored area for the targets strip");
    img.src = src;
  }

  /**
   * Share the targets: Foundry draws the user's crosshair on every client with a canvas. Other clients apply
   * targets only for users viewing their scene, and a phone without a canvas views none, so the scene goes along.
   */
  #syncTargets() {
    const sceneId = activeScene()?.id;
    if (!sceneId) return;
    try {
      game.user.broadcastActivity({ sceneId, targets: Array.from(this.targetIds) });
    } catch (err) {
      warn("could not share the targets", err);
    }
  }

  /** Token art, falling back to the actor portrait when it is a video (webm/mp4 cannot be a CSS background). */
  #tokenImage(token) {
    const src = token.texture?.src;
    if (src && !VIDEO_RE.test(src)) return src;
    const portrait = token.actor?.img;
    return portrait && !VIDEO_RE.test(portrait) ? portrait : "icons/svg/mystery-man.svg";
  }

  /** Only what the sideways pad shows: whose token it moves and where. */
  #preparePad() {
    const scene = activeScene();
    const token = this.token;
    return {
      hasToken: !!token,
      name: token?.name ?? this.actor?.name ?? "",
      img: token ? this.#tokenImage(token) : this.actor?.img ?? "",
      initial: (token?.name ?? "").trim().charAt(0).toUpperCase(),
      sceneName: scene ? scene.navName || scene.name : "",
      step: this.step,
      // iPhone Safari has no fullscreen for pages: the button would do nothing there.
      fullscreen: !!document.fullscreenEnabled,
      // Locked sideways in full screen, the sheet was out of reach: the same button gets you out.
      fullscreenOn: !!document.fullscreenElement
    };
  }

  #prepareMap() {
    const scene = activeScene();
    if (!scene) return { hasScene: false };
    const actor = this.actor;
    const mine = actorTokens(actor, scene);
    const choices = mine.length ? mine : ownedTokens(scene);
    const token = this.token;
    // Character not on the scene: its other tokens are offered, none moved until one is picked.
    const pickOne = !token && choices.length ? [{ id: "", name: game.i18n.localize("FCP.Map.PickToken"), selected: true }] : [];
    const d = scene.dimensions;
    const grid = scene.grid;
    const src = scene.background?.src;
    // "schematic": white ground with the scene grid and the walls; "image": the scene background.
    const schematic = getSetting(SETTINGS.MAP_STYLE) !== "image";
    const background = (!schematic && this.activeTab === "map" && src && !VIDEO_RE.test(src)) ? src : null;
    const cells = grid.isSquare ? { w: (grid.sizeX / d.sceneWidth * 100).toFixed(4), h: (grid.sizeY / d.sceneHeight * 100).toFixed(4) } : null;

    const myIds = choices.map(t => t.id);
    const tokens = visibleMinimapTokens(scene, myIds).map(t => {
      const w = t.width * grid.sizeX;
      const h = t.height * grid.sizeY;
      const cx = t.x + w / 2;
      const cy = t.y + h / 2;
      let cls = "other";
      if (t.id === token?.id) cls = "mine";
      else if (t.isOwner || t.disposition === CONST.TOKEN_DISPOSITIONS.FRIENDLY) cls = "friendly";
      else if (t.disposition === CONST.TOKEN_DISPOSITIONS.HOSTILE) cls = "hostile";
      return {
        id: t.id,
        name: t.name,
        img: this.#tokenImage(t),
        left: ((cx - d.sceneX) / d.sceneWidth * 100).toFixed(2),
        top: ((cy - d.sceneY) / d.sceneHeight * 100).toFixed(2),
        size: Math.max(2.5, w / d.sceneWidth * 100).toFixed(2),
        cls,
        mine: cls === "mine"
      };
    });

    // Fog of war: the explored area recorded by the GM's client masks background, walls and other tokens.
    const fogOn = !!getSetting(SETTINGS.MAP_FOG);
    const fogMask = fogOn ? scene.getFlag(MODULE_ID, FOG_FLAG) ?? null : null;

    return {
      hasScene: true,
      sceneName: scene.navName || scene.name,
      hasToken: !!token,
      // The character's portrait in the middle of the pad: whose token the arrows move.
      img: [actor?.img, token ? this.#tokenImage(token) : null].find(src => src && !VIDEO_RE.test(src) && !src.includes("mystery-man")) ?? null,
      welcome: this.live && !this.#welcomeSeen(),
      ratio: (d.sceneWidth / d.sceneHeight).toFixed(4),
      initial: (token?.name ?? "").trim().charAt(0).toUpperCase(),
      background,
      tokens,
      fog: { on: fogOn, mask: fogMask },
      schematic,
      cells,
      walls: this.#mapWalls(scene),
      viewBox: `0 0 ${d.sceneWidth} ${d.sceneHeight}`,
      tokenChoices: [...pickOne, ...choices.map(t => ({ id: t.id, name: t.name, selected: t.id === token?.id }))],
      step: this.step,
      target: this.mapTarget
    };
  }

  /** Walls as layout lines: only the ones that block sight normally ("building") or partially ("terrain"). */
  #mapWalls(scene) {
    const S = CONST.EDGE_SENSE_TYPES ?? { NONE: 0, LIMITED: 10, NORMAL: 20 };
    const d = scene.dimensions;
    return scene.walls
      .filter(w => (w.sight === S.LIMITED || w.sight === S.NORMAL) && w.move !== S.NONE)
      .map(w => {
        const [x1, y1, x2, y2] = w.c;
        return {
          x1: Math.round(x1 - d.sceneX), y1: Math.round(y1 - d.sceneY),
          x2: Math.round(x2 - d.sceneX), y2: Math.round(y2 - d.sceneY),
          // Secret doors are drawn as plain walls, the way a player sees them.
          door: w.door === CONST.WALL_DOOR_TYPES.DOOR,
          terrain: w.sight === S.LIMITED
        };
      });
  }

  async _preRender(context, options) {
    await super._preRender(context, options);
    // The targets strips (Actions, Map) scroll sideways and are rebuilt when tokens move: keep each one's position.
    this._stripScroll = {};
    for (const strip of this.element?.querySelectorAll(".fcp-targets-strip") ?? []) {
      const part = strip.closest("[data-application-part]")?.dataset.applicationPart;
      if (part) this._stripScroll[part] = strip.scrollLeft;
    }
  }

  /** The tree of the portal's sheet for systems that draw it (Daggerheart, D&D 5e characters), and the frame that keeps it on screen. */
  #disegno = null;
  #cornice = null;

  /** The part is replaced at every render, the frame is not: scroll, open tab and open card stay where they were. */
  #mountSheet() {
    const place = this.element.querySelector("[data-fs-disegno]");
    if (!place || !this.#disegno) return;
    assicuraStile(document);
    this.#cornice ??= new CorniceDh(document, { telefono: true });
    place.append(this.#cornice.el);
    this.#cornice.aggiorna(this.#disegno, { attore: this.actor?.id });
    this.#disegno = null;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    const el = this.element;
    this.#tidyParts();
    this.#mountSheet();
    for (const strip of el.querySelectorAll(".fcp-targets-strip")) {
      const left = this._stripScroll?.[strip.closest("[data-application-part]")?.dataset.applicationPart];
      if (left) strip.scrollLeft = left;
    }
    el.classList.toggle("fcp-wide", this.wide);
    el.classList.toggle("fcp-live", this.live);
    // On the body: the pickers open next to the companion, not inside it.
    const night = !!(this.adapter.nightFor?.(this.actor) ?? this.adapter.night) && !this.gmMode;
    document.body.classList.toggle("fcp-notte", night);
    // The GM's desk wears the look of the GM's dashboard («Mondo»): charcoal, white ink, no accent colour.
    document.body.classList.toggle("fcp-mondo", this.gmMode);
    if (night && this.actor) document.body.style.setProperty("--fcp-sfondo", sfondoUrl(this.actor));
    if (options.isFirstRender) {
      this.wideQuery?.addEventListener("change", this.#onWideChange);
      this.padQuery?.addEventListener("change", this.#onPadChange);
      document.addEventListener("fullscreenchange", this.#onFullscreenChange);
      el.addEventListener("pointerdown", this.#onPointerDown, { capture: true });
      el.addEventListener("click", this.#closeMenus);
      if (this.notes) el.addEventListener("click", this.#onContentLink);
      window.addEventListener("pagehide", this.#onHide);
      document.addEventListener("visibilitychange", this.#onHide);
      for (const type of ["pointerup", "pointercancel"]) el.addEventListener(type, this.#onPointerUp, { capture: true });
      el.addEventListener("click", this.#onClickDone);
    }
    if (this.moving) this.#setPadEnabled(false);

    // Enter key on text inputs triggers the paired action.
    for (const input of el.querySelectorAll("input[data-enter]")) {
      if (input.dataset.bound) continue;
      input.dataset.bound = "1";
      input.addEventListener("keydown", ev => {
        if (ev.key !== "Enter") return;
        ev.preventDefault();
        const handler = CompanionApp.DEFAULT_OPTIONS.actions[input.dataset.enter];
        handler?.call(this, ev, input);
      });
    }

    // Token picker on the map tab is a <select>: react to change, not click.
    const select = el.querySelector("select[name=tokenId]");
    if (select && !select.dataset.bound) {
      select.dataset.bound = "1";
      select.addEventListener("change", () => {
        this.tokenId = select.value;
        this.mapTarget = null;
        this.markDirty("map");
      });
    }

    const search = el.querySelector("input[name=spellQuery]");
    if (search && !search.dataset.bound) {
      search.dataset.bound = "1";
      search.addEventListener("input", () => {
        this.spellQuery = search.value;
        this.#applySpellFilter();
      });
    }
    this.#applySpellFilter();
    this.notes?.onRender(el);
    if (this.gmMode) for (const desk of [this.gmActors, this.gmPacks, this.gmMusic, this.gmEncounters, this.gmSend, this.gmUsers]) desk?.onRender(el);

    const log = el.querySelector(".fcp-chat-log");
    if (log && !log.dataset.bound) {
      log.dataset.bound = "1";
      // dnd5e wires its cards (description toggle, context menu) on the sidebar's log only.
      const cards = CONFIG.Item.documentClass?.chatListeners;
      if (game.system.id === "dnd5e" && typeof cards === "function") cards.call(CONFIG.Item.documentClass, log);
    }
    if (log && (options.isFirstRender || options.parts?.includes("chat") || !options.parts)) {
      // Not awaited: rendering every message could hold the render queue (and every other update) for seconds.
      this.#fillChat(log).catch(err => warn("chat fill failed", err));
    }

    if (options.isFirstRender && this._dirty.size) this.refreshParts();
    // Targets kept across a reload: core cleared them on the other clients when this one disconnected.
    if (options.isFirstRender && this.targetIds.size) this.#syncTargets();
  }

  _onClose(options) {
    // Saves, then disposes the editor: its update hook and autosave timer must not outlive the app.
    this.notes?.dispose();
    this.wideQuery?.removeEventListener("change", this.#onWideChange);
    this.padQuery?.removeEventListener("change", this.#onPadChange);
    document.removeEventListener("fullscreenchange", this.#onFullscreenChange);
    window.removeEventListener("pagehide", this.#onHide);
    document.removeEventListener("visibilitychange", this.#onHide);
    clearTimeout(this.#touchTimer);
    super._onClose(options);
  }

  /** Spellbook search and "prepared only" filter, applied in place so typing never re-renders. */
  #applySpellFilter() {
    const book = this.element?.querySelector(".fcp-spellbook");
    if (!book) return;
    const q = this.spellQuery.trim().toLowerCase();
    const onlyPrepared = this.spellFilter === "prepared";
    let shown = 0;
    for (const level of book.querySelectorAll(".fcp-spell-level")) {
      let visible = 0;
      for (const row of level.querySelectorAll(".fcp-spell")) {
        const hide = (q && !row.dataset.name.includes(q)) || (onlyPrepared && row.dataset.prepared !== "1");
        row.hidden = !!hide;
        if (!hide) visible++;
      }
      level.hidden = !visible;
      shown += visible;
    }
    const empty = book.querySelector(".fcp-spell-empty");
    if (empty) empty.hidden = !!shown;
    for (const btn of book.querySelectorAll("[data-action=spellFilter]")) btn.classList.toggle("active", btn.dataset.filter === this.spellFilter);
  }

  #chatGeneration = 0;

  /**
   * Rebuild the log off screen and swap it in at the end. Two fills could run at once (a full render and a roll
   * arriving) and both appended after their awaits: messages came out twice or out of order. Only the latest wins.
   */
  async #fillChat(log) {
    const generation = ++this.#chatGeneration;
    const limit = getSetting(SETTINGS.CHAT_LIMIT);
    const messages = game.messages.contents.filter(m => m.visible).slice(-limit);
    const fragment = document.createDocumentFragment();
    for (const m of messages) {
      let html = this._chatCache.get(m.id);
      if (!html) {
        try {
          html = await m.renderHTML();
          this._chatCache.set(m.id, html);
        } catch (err) {
          warn("could not render chat message", m.id, err);
          continue;
        }
      }
      if (generation !== this.#chatGeneration) return;
      fragment.appendChild(html);
    }
    if (generation !== this.#chatGeneration) return;
    // Someone reading an older roll stays there; at the bottom (or on the first fill) the log follows new messages.
    const atBottom = !log.childElementCount || log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    const from = log.scrollTop;
    log.replaceChildren(fragment);
    // Keep only what is on screen: a long session would otherwise hold every message ever rendered.
    const ids = new Set(messages.map(m => m.id));
    for (const id of this._chatCache.keys()) if (!ids.has(id)) this._chatCache.delete(id);
    log.scrollTop = atBottom ? log.scrollHeight : from;
  }

  /** Called by hooks when a chat message changes. */
  onChatChanged(message, { deleted = false, created = false } = {}) {
    this._chatCache.delete(message.id);
    // Rows that show a chat card's buttons (Daggerheart's «Damage» after an attack).
    if (this.adapter.actionsFollowChat && message.system?.source?.actor === this.actor?.uuid) this.markDirty("actions", "sheet");
    if (!deleted && !message.visible) return;
    // Only new messages are unread: an edit (a roll resolving, a card updating) is not news.
    if (this.activeTab !== "chat" && created) {
      this.unreadChat++;
      this.#updateChatBadge();
    }
    this.refreshChatLog();
  }

  /** The unread count on the Chat button, changed in place: redrawing the nav on every roll ate taps on it. */
  #updateChatBadge() {
    const btn = this.element?.querySelector(".fcp-nav button[data-tab=chat]");
    if (!btn) return;
    const n = this.activeTab !== "chat" ? this.unreadChat : 0;
    let badge = btn.querySelector(".fcp-badge");
    if (!n) return badge?.remove();
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "fcp-badge";
      btn.append(badge);
    }
    badge.textContent = String(n);
  }

  /** Refill the chat log without re-templating the part (keeps the inputs and their drafts). */
  refreshChatLog = foundry.utils.debounce(() => {
    const log = this.element?.querySelector(".fcp-chat-log");
    if (log) this.#fillChat(log);
  }, 80);

  /* -------------------------------------------- */
  /*  Tabs / actor                                 */
  /* -------------------------------------------- */

  setTab(tab) {
    if (!this.tabs.includes(tab) || (this.wide && tab === this.primaryTab)) return;
    if (this.activeTab === "notes" && tab !== "notes") this.notes?.flush();
    this.activeTab = tab;
    setSetting(SETTINGS.LAST_TAB, tab);
    for (const section of this.element.querySelectorAll(".fcp-tab")) {
      section.classList.toggle("active", section.dataset.tab === tab);
    }
    for (const btn of this.element.querySelectorAll(".fcp-nav button")) {
      btn.classList.toggle("active", btn.dataset.tab === tab);
    }
    if (tab === "chat") {
      this.unreadChat = 0;
      this.#updateChatBadge();
      this.refreshChatLog();
    }
    if (tab === "map") this.markDirty("map");
    // The plan may have been saved from the laptop, and the planner module may have finished loading after the first draw.
    if (tab === "encounters" || tab === "send") this.markDirty(tab);
    this.#flushStale();
    // The roll mode bar shows only under Sheet and Actions.
    this.markDirty("header", "modes");
  }

  static #onPin(event, target) {
    const key = target.dataset.key;
    const same = this.pin?.key === key && this.pin?.actorId === this.actor?.id;
    this.pin = same ? null : { actorId: this.actor?.id, key };
    this.markDirty("header", "sheet");
  }

  static #onSwitchPane(event, target) {
    this.sheetPane = target.dataset.pane;
    this.markDirty("header", "sheet");
  }

  static #onTogglePicker() {
    this.condPicker = !this.condPicker;
    this.markDirty("sheet");
  }

  static #onSpellFilter(event, target) {
    this.spellFilter = target.dataset.filter;
    this.#applySpellFilter();
  }

  static #onTab(event, target) {
    this.setTab(target.dataset.tab);
  }

  static #onSelectActor(event, target) {
    this._actorId = target.dataset.actorId;
    this.pin = null;
    setSetting(SETTINGS.LAST_ACTOR, this._actorId);
    this.tokenId = null;
    this.mapTarget = null;
    // Targets belong to the character that chose them: the new one starts clean.
    this.targetIds.clear();
    this.expandedItems.clear();
    this.render({ force: true });
  }

  static async #onToggleDice() {
    await setSetting(SETTINGS.DICE_CHOICE, this.diceEnabled ? "off" : "on");
    this.render({ force: true });
  }

  static #onRefresh() {
    this._chatCache.clear();
    this.render({ force: true });
  }

  /** Log out of Foundry (back to the join page), with a confirm: the button sits next to others on a small screen. */
  static async #onLogOut() {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("FCP.LogOut") },
      content: `<p>${game.i18n.localize("FCP.LogOutConfirm")}</p>`,
      rejectClose: false
    });
    if (ok) { setDesktopForSession(false); game.logOut(); }
  }

  /** Desktop UI for this tab only: the next login (or a new tab) is back on the companion. */
  static async #onExit() {
    setDesktopForSession(true);
    // The GM's phone was muted as a remote control: Foundry's own interface gets its volumes back.
    if (this.gmMusic) await releaseQuiet().catch(err => warn("could not restore the volumes", err));
    // The phone switched the canvas off for the companion: the desktop interface needs its map back.
    try { await game.settings.set("core", "noCanvas", false); } catch (err) { /* setting missing: nothing to undo */ }
    const url = new URL(window.location.href);
    url.searchParams.delete("companion");
    window.location.replace(url.toString());
  }

  /* -------------------------------------------- */
  /*  Sheet actions                                */
  /* -------------------------------------------- */

  /**
   * Hit point changes run one after the other: the adapters read the current value and write value ± n,
   * so two quick taps started from the same value and the second one overwrote the first.
   */
  #hpQueue = Promise.resolve();
  #hpBusy = false;
  #queueHp(fn) {
    const run = this.#hpQueue.then(fn);
    this.#hpQueue = run.catch(() => {});
    return run;
  }

  static async #onHpDelta(event, target) {
    const actor = this.actor;
    if (!actor) return;
    const delta = Number(target.dataset.delta);
    try {
      await this.#queueHp(() => this.adapter.modifyHP(actor, delta));
    } catch (err) {
      ui.notifications.error(game.i18n.format("FCP.Error.Action", { message: reportError("hp", err, actor) }));
    }
  }

  static async #onHpApply(event, target) {
    const actor = this.actor;
    if (!actor || this.#hpBusy) return;
    const input = this.element.querySelector("input[name=hpAmount]");
    const amount = Math.abs(Number(input?.value) || 0);
    if (!amount) return;
    // A double tap on Damage applied it twice (or opened two armor questions in Daggerheart).
    this.#hpBusy = true;
    for (const btn of this.element.querySelectorAll("[data-action=hpApply]")) btn.disabled = true;
    try {
      await this.#queueHp(() => this.#applyHp(actor, input, amount, Number(target.dataset.sign)));
    } finally {
      this.#hpBusy = false;
      for (const btn of this.element.querySelectorAll("[data-action=hpApply]")) btn.disabled = false;
    }
  }

  /** The number in the hit point field, given as temporary hit points (systems that have them). */
  static async #onHpTemp(event, target) {
    const actor = this.actor;
    if (!actor || this.#hpBusy || !this.adapter.giveTempHP) return;
    const input = this.element.querySelector("input[name=hpAmount]");
    const amount = Math.min(Math.trunc(Math.abs(Number(input?.value) || 0)), 999);
    if (!amount) return;
    this.#hpBusy = true;
    target.disabled = true;
    try {
      const done = await this.#queueHp(() => this.adapter.giveTempHP(actor, amount));
      if (done) for (const field of [input, ...this.element.querySelectorAll("input[name=hpAmount]")]) field.value = "";
    } catch (err) {
      ui.notifications.error(game.i18n.format("FCP.Error.Action", { message: reportError("hp", err, actor) }));
    } finally {
      this.#hpBusy = false;
      target.disabled = false;
    }
  }

  async #applyHp(actor, input, amount, sign) {
    try {
      const result = sign < 0
        ? await this.adapter.applyDamage(actor, amount)
        : await this.adapter.applyHealing(actor, amount);
      // Daggerheart answers null or [] when nothing was applied (armor question unanswered or closed):
      // keep the number so the player can try again.
      if ((result === null) || (Array.isArray(result) && !result.length)) {
        ui.notifications.warn(game.i18n.localize("FCP.HpNotApplied"));
        return;
      }
      // The redraw that follows may have replaced the field already.
      for (const field of [input, ...this.element.querySelectorAll("input[name=hpAmount]")]) field.value = "";
    } catch (err) {
      ui.notifications.error(game.i18n.format("FCP.Error.Action", { message: reportError("hp", err, actor) }));
    }
  }

  static #onSetMode(event, target) {
    this.#showMode(target.dataset.mode);
  }

  #showMode(mode) {
    this.adapter.mode = mode;
    for (const btn of this.element.querySelectorAll(".fcp-modebar button")) {
      btn.classList.toggle("active", btn.dataset.mode === mode);
    }
    // A redraw already under way (the roll just changed the character) was built with the old mode and would put
    // it back on screen when it lands: one more redraw after it shows the real one.
    this.markDirty("modes");
  }

  /** After a roll the mode goes back to normal: left on Reaction, every Daggerheart attack gave no Hope or Fear. */
  #resetMode() {
    if (this.adapter.mode !== this.adapter.defaultMode) this.#showMode(this.adapter.defaultMode);
  }

  static async #onAdapterAction(event, target) {
    const actor = this.actor;
    if (!actor) return;
    const action = target.dataset.action;
    target.disabled = true;
    try {
      const result = await this.adapter.handle(actor, action, { ...target.dataset }, event);
      if (result?.rerender?.length) this.markDirty(...result.rerender);
      if (result && ROLLING_ACTIONS.has(action) && target.dataset.kind !== "experience") this.#resetMode();
    } catch (err) {
      warn(`action ${action} failed`, err);
      ui.notifications.error(String(err.message ?? err));
    } finally {
      target.disabled = false;
    }
  }

  static #onExpandItem(event, target) {
    const id = target.dataset.itemId;
    if (!id) return;
    const opening = !this.expandedItems.has(id);
    if (opening) this.expandedItems.add(id);
    else this.expandedItems.delete(id);
    const part = target.closest("[data-application-part]")?.dataset.applicationPart;
    // Reference mode: opening an action pins its to-hit and damage in the header, like a trait.
    if (opening && part === "actions" && !this.diceEnabled && this.adapter.pinOnExpand) {
      this.pin = { actorId: this.actor?.id, key: `item:${id}` };
      this.markDirty("header", "sheet");
    }
    this.markDirty(part ?? "actions");
  }

  static async #onToggleStatus(event, target) {
    const actor = this.actor;
    if (!actor) return;
    await this.adapter.toggleStatus(actor, target.dataset.statusId);
  }

  /* -------------------------------------------- */
  /*  Chat                                         */
  /* -------------------------------------------- */

  async rollFormula(formula, flavor) {
    const actor = this.actor;
    const roll = new Roll(formula, actor?.getRollData() ?? {});
    await roll.evaluate();
    const speaker = ChatMessage.implementation.getSpeaker({ actor, token: this.token });
    await roll.toMessage({ speaker, flavor });
  }

  static async #onQuickRoll(event, target) {
    await this.rollFormula(`1${target.dataset.formula}`);
  }

  static async #onCustomRoll() {
    const input = this.element.querySelector("input[name=formula]");
    const formula = input?.value.trim();
    if (!formula) return;
    try {
      Roll.validate(formula);
      await this.rollFormula(formula);
      input.value = "";
    } catch (err) {
      ui.notifications.warn(String(err.message ?? err));
    }
  }

  static async #onSendChat() {
    const input = this.element.querySelector("input[name=message]");
    const text = input?.value.trim();
    if (!text) return;
    input.value = "";
    try {
      // As the character open on the phone, not the user's assigned one.
      const speaker = ChatMessage.implementation.getSpeaker({ actor: this.actor, token: this.token });
      if (typeof ui.chat?.processMessage === "function") {
        await ui.chat.processMessage(text, { speaker });
      } else {
        await ChatMessage.implementation.create({ content: text, speaker });
      }
    } catch (err) {
      // Give the text back: it is gone from the field and was never sent.
      if (input.isConnected && !input.value) input.value = text;
      ui.notifications.error(game.i18n.format("FCP.Error.Action", { message: reportError("chat", err, this.actor) }));
    }
  }

  /* -------------------------------------------- */
  /*  Map                                          */
  /* -------------------------------------------- */

  _moveChain = Promise.resolve();

  /**
   * Queue a move. `computePosition(token)` runs when the move actually starts, so taps queued
   * while a relay round-trip is pending build on the token's updated position.
   */
  #pendingMoves = 0;
  moving = false;

  #moveTo(computePosition) {
    // One move running and one waiting: more taps on a slow relay only made the token walk on after the player stopped.
    if (this.#pendingMoves >= 2) return this._moveChain;
    this.#pendingMoves++;
    const run = async () => {
      const token = this.token;
      if (!token) return;
      const position = computePosition(token);
      if (!position) return;
      this.moving = true;
      this.#setPadEnabled(false);
      try {
        // A move that never settles (an update lost on flaky wifi) must not hold every later tap behind it.
        let stuck;
        const limit = new Promise(resolve => { stuck = setTimeout(() => resolve({ ok: false, reason: "stuck" }), MOVE_LIMIT_MS); });
        const result = await Promise.race([requestMove(token, position), limit]);
        clearTimeout(stuck);
        if (result?.reason === "timeout") noticeOnce("FCP.MoveNoAnswer", "warn");
        else if (result?.reason === "stuck") noticeOnce("FCP.MoveStuck", "warn");
        else if (result?.constrained) ui.notifications.warn(game.i18n.localize("FCP.MoveBlocked"));
        else if (result?.validated === false) noticeOnce("FCP.MoveUnchecked");
      } catch (err) {
        warn("move failed", err);
      } finally {
        this.mapTarget = null;
        this.moving = false;
        this.#setPadEnabled(true);
        this.markDirty("map");
      }
    };
    const done = () => { this.#pendingMoves--; };
    this._moveChain = this._moveChain.then(run, run).finally(done);
    return this._moveChain;
  }

  #setPadEnabled(enabled) {
    for (const btn of this.element?.querySelectorAll(".fcp-dpad button[data-action=move]") ?? []) btn.disabled = !enabled;
  }

  static async #onMove(event, target) {
    const dx = Number(target.dataset.dx);
    const dy = Number(target.dataset.dy);
    const steps = this.step;
    await this.#moveTo(token => shiftedPosition(token, dx, dy, steps));
  }

  static async #onMapTap(event, target) {
    const token = this.token;
    const scene = activeScene();
    if (!token || !scene) return;
    const rect = target.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    if (px < 0 || px > 1 || py < 0 || py > 1) return;
    const d = scene.dimensions;
    const center = { x: d.sceneX + px * d.sceneWidth, y: d.sceneY + py * d.sceneHeight };
    // A tap the queue will drop must not leave a destination marker behind.
    if (this.#pendingMoves >= 2) return;
    this.mapTarget = { left: (px * 100).toFixed(2), top: (py * 100).toFixed(2) };
    await this.#moveTo(t => positionAtCenter(t, center));
  }

  /** Parts that show the targets strip right now. */
  #targetParts() {
    return [...(this.showsTargets ? ["actions"] : []), ...(this.mapShowsTargets ? ["map"] : [])];
  }

  static WELCOME_KEY = "fcp-map-welcome";

  /** The live-day welcome on the map is shown once per device. */
  #welcomeSeen() {
    try { return localStorage.getItem(CompanionApp.WELCOME_KEY) === "1"; } catch (err) { return false; }
  }

  static #onDismissWelcome() {
    try { localStorage.setItem(CompanionApp.WELCOME_KEY, "1"); } catch (err) { /* private mode: shown again next time */ }
    this.markDirty("map");
  }

  static async #onToggleMap() {
    await setSetting(SETTINGS.MAP_COLLAPSED, this.mapCollapsed ? "open" : "closed");
    this.markDirty("map");
  }

  /** Android: full screen hides the browser bars, then the screen can stay sideways. Tapped again, it lets go. */
  static async #onFullscreen() {
    if (document.fullscreenElement) {
      try { screen.orientation?.unlock?.(); } catch (err) { /* not locked */ }
      await document.exitFullscreen().catch(() => {});
      return this.markDirty("pad");
    }
    try {
      await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      await screen.orientation?.lock?.("landscape").catch(() => {});
    } catch (err) {
      warn("fullscreen refused", err);
    }
    this.markDirty("pad");
  }

  static #onStepToggle() {
    this.step = this.step >= 3 ? 1 : this.step + 1;
    this.markDirty("map");
  }

  static #onToggleTarget(event, target) {
    const id = target.dataset.tokenId;
    if (!id) return;
    if (this.targetIds.has(id)) this.targetIds.delete(id);
    else this.targetIds.add(id);
    this.#syncTargets();
    this.markDirty(...this.#targetParts());
  }

  static #onClearTargets() {
    this.targetIds.clear();
    this.#syncTargets();
    this.markDirty(...this.#targetParts());
  }

  static async #onPlayVfx(event, target) {
    const tokenDoc = this.token;
    // Rows of a multi-action item are keyed "itemId.actionId".
    const item = this.actor?.items.get(String(target.dataset.itemId ?? "").split(".")[0]);
    if (!tokenDoc || !item || target.disabled) return;
    target.disabled = true;
    target.classList.add("playing");
    try {
      const targetIds = Array.from(this.targetIds).filter(id => tokenDoc.parent.tokens.has(id));
      const result = await requestPlay({ tokenDoc, item, actionId: target.dataset.vfxAction || null, targetIds });
      if (!result.ok) ui.notifications.warn(game.i18n.localize(`FCP.Vfx.Fail.${failureKey(result.reason, targetIds.length)}`));
    } catch (err) {
      warn("effect request failed", err);
      ui.notifications.warn(game.i18n.localize("FCP.Vfx.Fail.error"));
    } finally {
      target.disabled = false;
      target.classList.remove("playing");
    }
  }

  static #onSelectToken() {
    // handled by the change listener bound in _onRender
  }

  /* -------------------------------------------- */
  /*  GM desk                                      */
  /* -------------------------------------------- */

  /**
   * Going from the desk to a player's sheet and back changes which parts exist. Foundry replaces the parts it
   * renders and appends the new ones at the end, so after a change of mode the ones of the other mode are taken
   * away and the rest goes back in its order (the nav under the tabs, not above them).
   */
  #tidyParts() {
    if (!this.notes) return;
    const parts = new Map(Array.from(this.element.querySelectorAll(":scope > [data-application-part]"), el => [el.dataset.applicationPart, el]));
    const { remove, sorted, moved } = tidyOrder([...parts.keys()], Object.keys(CompanionApp.PARTS), this.hiddenParts);
    for (const id of remove) parts.get(id).remove();
    if (moved) for (const id of sorted) this.element.append(parts.get(id));
  }

  /** The documents of the desk tab on screen (Sheets or Compendia); null on the others. */
  #docsOf(target) {
    const part = target?.closest?.("[data-application-part]")?.dataset.applicationPart;
    return part === "actors" ? this.gmActors.docs : part === "packs" ? this.gmPacks.docs : null;
  }

  /**
   * Open a document from the desk. A character opens as its player's sheet; a note of the world in the notes;
   * anything else as a page to read, in the tab the tap came from (Compendia when it came from elsewhere).
   */
  async openReference(uuid, target = null) {
    if (!this.gmMode || !uuid) return;
    let doc = null;
    try {
      doc = await fromUuid(uuid);
    } catch (err) {
      warn("could not open a link", uuid, err);
    }
    if (!doc) return ui.notifications.warn(game.i18n.localize("FCP.Gm.Missing"));
    const world = !doc.pack;
    if (world && doc.documentName === "Actor" && this.isPlayable(doc) && !target?.closest?.(".fcp-doc")) return this.viewActor(doc.id);
    if (world && ["JournalEntry", "JournalEntryPage"].includes(doc.documentName) && !this.#docsOf(target)) {
      const entry = doc.documentName === "JournalEntryPage" ? doc.parent : doc;
      await this.notes.open(entry.id);
      if (doc.documentName === "JournalEntryPage") await this.notes.showPage(doc.id);
      return this.setTab("notes");
    }
    const docs = this.#docsOf(target) ?? (world && doc.documentName === "Actor" ? this.gmActors.docs : this.gmPacks.docs);
    docs.open(doc.uuid);
    this.setTab(docs.part);
  }

  /**
   * A link inside a note, a stat block or a description (@UUID[...]): Foundry would open the document's own
   * window, made for a monitor. At the desk it opens here instead.
   */
  #onContentLink = event => {
    const link = event.target.closest?.("a[data-uuid]");
    if (!link || !this.gmMode || !this.element.contains(link)) return;
    event.preventDefault();
    event.stopPropagation();
    this.openReference(link.dataset.uuid, link);
  };

  /** The GM opens a character as its player has it on the phone: sheet, actions, items, with every button working. */
  async viewActor(actorId) {
    if (!this.notes || !game.actors.get(actorId)) return;
    // Saves the note being written and drops its editor: the notes tab is about to go.
    await this.notes.dispose();
    if (this.gmMode) this.gmDeskTab = this.activeTab;
    this.gmActorId = this._actorId = actorId;
    this.#resetCharacterView();
    this.activeTab = "sheet";
    this.saveView();
    await this.render({ force: true });
  }

  /** Back to the desk, on the tab the GM left it from. */
  async leaveActor() {
    if (!this.viewing) return;
    this.gmActorId = null;
    this.#resetCharacterView();
    this.activeTab = GM_TABS.includes(this.gmDeskTab) ? this.gmDeskTab : "actors";
    this.saveView();
    await this.render({ force: true });
  }

  #resetCharacterView() {
    this.pin = null;
    this.tokenId = null;
    this.mapTarget = null;
    this.condPicker = false;
    this.targetIds.clear();
    this.expandedItems.clear();
    this._dirty.clear();
    this._stale.clear();
  }

  /** The character on screen was deleted: nothing left to show but the desk. */
  onActorDeleted(actor) {
    if (this.viewing && actor.id === this.gmActorId) this.leaveActor();
  }

  static async #onGmOpen(event, target) {
    // A row of the Users tab opens in Sheets: that tab has no documents of its own.
    await this.openReference(target.dataset.uuid, target);
  }

  static #onGmBack(event, target) {
    this.#docsOf(target)?.back();
  }

  static #onGmPage(event, target) {
    this.#docsOf(target)?.showPage(target.dataset.pageId);
  }

  static #onGmFolder(event, target) {
    this.gmActors?.toggleFolder(target.dataset.folderId);
  }

  static async #onGmPlay(event, target) {
    await this.viewActor(target.dataset.actorId);
  }

  static async #onGmLeave() {
    await this.leaveActor();
  }

  static #onGmOpenPack(event, target) {
    this.gmPacks?.openPack(target.dataset.pack);
  }

  static #onGmClosePack() {
    this.gmPacks?.closePack();
  }

  static #onGmOpenUser(event, target) {
    this.gmUsers?.open(target.dataset.userId);
  }

  static #onGmCloseUser() {
    this.gmUsers?.close();
  }

  static #onGmSuggestPassword() {
    this.gmUsers?.suggest();
  }

  static async #onGmSetPassword() {
    const password = this.element.querySelector("input[name=gmPassword]")?.value.trim();
    if (!password) return ui.notifications.warn(game.i18n.localize("FCP.Gm.User.EmptyPassword"));
    await this.gmUsers?.setPassword(password);
  }

  static #onGmMusicSound(event, target) {
    return this.gmMusic?.toggleSound(target.dataset.playlistId, target.dataset.soundId);
  }

  static #onGmMusicStop(event, target) {
    return this.gmMusic?.stopSound(target.dataset.playlistId, target.dataset.soundId);
  }

  static #onGmMusicPause(event, target) {
    return this.gmMusic?.pauseSound(target.dataset.playlistId, target.dataset.soundId);
  }

  static #onGmMusicStep(event, target) {
    return this.gmMusic?.step(target.dataset.playlistId, target.dataset.soundId, Number(target.dataset.direction) < 0 ? -1 : 1);
  }

  static #onGmMusicList(event, target) {
    this.gmMusic?.toggleList(target.dataset.playlistId);
  }

  static #onGmMusicPlaylist(event, target) {
    return this.gmMusic?.togglePlaylist(target.dataset.playlistId);
  }

  static #onGmMusicStopAll() {
    return this.gmMusic?.stopAll();
  }

  static #onGmEncounter(event, target) {
    return this.gmEncounters?.act(target.dataset);
  }

  static #onGmSend(event, target) {
    return this.gmSend?.act(target.dataset, this.element);
  }

  static async #onGmClearPassword() {
    await this.gmUsers?.setPassword("");
  }

  /* -------------------------------------------- */
  /*  GM notes                                     */
  /* -------------------------------------------- */

  static async #onOpenNote(event, target) {
    await this.notes?.open(target.dataset.entryId);
  }

  static async #onCloseNote() {
    await this.notes?.close();
  }

  static async #onNotePage(event, target) {
    await this.notes?.showPage(target.dataset.pageId);
  }

  static #onToggleFolder(event, target) {
    this.notes?.toggleFolder(target.dataset.folderId);
  }

  static async #onQuickNote(event, target) {
    target.disabled = true;
    try {
      await this.notes?.quickNote();
    } catch (err) {
      warn("quick note failed", err);
      ui.notifications.error(String(err.message ?? err));
    } finally {
      target.disabled = false;
    }
  }

  static #onNoteHeading(event, target) {
    this.notes?.scrollToHeading(Number(target.dataset.index));
  }
}
