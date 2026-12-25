import { SETTINGS, warn } from "../constants.mjs";
import { getSetting, setSetting } from "../settings.mjs";
import { looksLikeMobile } from "../device.mjs";

/**
 * The table's music from the GM's phone. Foundry's playlists are shared: starting a track here starts it on every
 * connected client, the screen at the table included. The phone is a remote control, so it keeps its own volume
 * at zero (every client plays the audio by itself, and a phone in the pocket would be an echo).
 */

/** Foundry's three volumes, each a client setting: music, environment, interface. A playlist can be on any channel. */
const VOLUMES = ["globalPlaylistVolume", "globalAmbientVolume", "globalInterfaceVolume"];
/** What Foundry starts a client with: used when a volume was at zero before the phone ever muted it. */
const DEFAULT_VOLUME = 0.5;
const MIN_QUERY = 2;

function coreVolume(key) {
  try {
    const value = Number(game.settings.get("core", key));
    return Number.isFinite(value) ? value : null;
  } catch (err) {
    return null;
  }
}

async function setCoreVolume(key, value) {
  try {
    await game.settings.set("core", key, value);
  } catch (err) {
    warn(`could not set ${key}`, err);
  }
}

function quietState() {
  const state = getSetting(SETTINGS.MUSIC_QUIET);
  return state && typeof state === "object" ? state : {};
}

/** Never chosen on this device: a phone is a remote control, a laptop opened with ?companion=1 is the table's speaker. */
export function isQuiet() {
  return quietState().on ?? looksLikeMobile();
}

/** Volumes to zero, remembering what they were. */
async function hush() {
  const saved = { ...(quietState().saved ?? {}) };
  for (const key of VOLUMES) {
    const now = coreVolume(key);
    if (!(now > 0)) continue;
    saved[key] = now;
    await setCoreVolume(key, 0);
  }
  return saved;
}

/** Volumes back where they were. One the GM moved by hand in the meantime is left alone. */
async function unhush() {
  const saved = quietState().saved ?? {};
  for (const key of VOLUMES) {
    if (coreVolume(key) !== 0) continue;
    await setCoreVolume(key, saved[key] > 0 ? saved[key] : DEFAULT_VOLUME);
  }
}

/** At start, for a GM in the companion: a muted phone stays muted after a reload. */
export async function applyQuiet() {
  if (!isQuiet()) return;
  const saved = await hush();
  await setSetting(SETTINGS.MUSIC_QUIET, { on: true, saved });
}

/** Leaving the companion for Foundry's own interface on this device: the volumes come back, the choice stays. */
export async function releaseQuiet() {
  if (!isQuiet()) return;
  await unhush();
  await setSetting(SETTINGS.MUSIC_QUIET, { on: true, saved: {} });
}

/** Foundry's sliders are not linear (a quiet track needs room at the bottom): use its own curve when it is there. */
function toSlider(volume) {
  const helper = foundry.audio?.AudioHelper;
  const value = helper?.volumeToInput ? helper.volumeToInput(volume) : volume;
  return Math.round(Math.min(1, Math.max(0, Number(value) || 0)) * 100) / 100;
}

function fromSlider(input) {
  const helper = foundry.audio?.AudioHelper;
  const value = helper?.inputToVolume ? helper.inputToVolume(input) : input;
  return Math.min(1, Math.max(0, Number(value) || 0));
}

function byName(a, b) {
  return String(a.name).localeCompare(String(b.name), undefined, { numeric: true });
}

export class GmMusic {
  constructor(app) {
    this.app = app;
    this.query = "";
    /** Playlists whose tracks are listed. */
    this.open = new Set();
  }

  #modes() {
    return CONST.PLAYLIST_MODES ?? { DISABLED: -1, SEQUENTIAL: 0, SHUFFLE: 1, SIMULTANEOUS: 2 };
  }

  #sounds(playlist) {
    const sounds = [...(playlist.sounds?.contents ?? [])];
    // "m" is the order the GM dragged the tracks into; anything else is alphabetical, as in Foundry's sidebar.
    return playlist.sorting === "m" ? sounds.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || byName(a, b)) : sounds.sort(byName);
  }

  prepare() {
    const modes = this.#modes();
    const playlists = (game.playlists?.contents ?? []).filter(p => p.visible !== false).sort(byName);
    const modeKey = { [modes.SEQUENTIAL]: "Sequential", [modes.SHUFFLE]: "Shuffle", [modes.SIMULTANEOUS]: "Simultaneous" };
    const now = [];
    const boards = [];
    const lists = [];
    for (const playlist of playlists) {
      const board = playlist.mode === modes.DISABLED;
      const steps = playlist.mode === modes.SEQUENTIAL || playlist.mode === modes.SHUFFLE;
      const sounds = this.#sounds(playlist).map(sound => {
        const paused = !sound.playing && sound.pausedTime > 0;
        // An effect of a second or two is over before a card could be touched: only tracks get one.
        if ((sound.playing || paused) && !board) {
          now.push({
            playlistId: playlist.id, soundId: sound.id, name: sound.name, playlist: playlist.name,
            paused, steps, volume: toSlider(sound.volume ?? DEFAULT_VOLUME)
          });
        }
        return { id: sound.id, name: sound.name, playing: !!sound.playing, paused };
      });
      const entry = { id: playlist.id, name: playlist.name, playing: !!playlist.playing, sounds };
      if (board) boards.push(entry);
      else {
        lists.push({
          ...entry,
          open: this.open.has(playlist.id),
          sub: [game.i18n.localize(`FCP.Gm.Music.Mode.${modeKey[playlist.mode] ?? "Sequential"}`),
            game.i18n.format("FCP.Gm.Music.Tracks", { n: sounds.length })].join(" · ")
        });
      }
    }
    return {
      empty: !playlists.length,
      query: this.query,
      now,
      anyPlaying: playlists.some(p => p.playing),
      boards,
      lists,
      quiet: isQuiet()
    };
  }

  onRender(root) {
    const tab = root.querySelector(".fcp-tab[data-tab=music]");
    if (!tab) return;
    const search = tab.querySelector("input[name=gmMusicQuery]");
    if (search && !search.dataset.bound) {
      search.dataset.bound = "1";
      search.addEventListener("input", () => {
        this.query = search.value;
        this.#filter(tab);
      });
    }
    for (const slider of tab.querySelectorAll("input[name=gmMusicVolume]")) {
      if (slider.dataset.bound) continue;
      slider.dataset.bound = "1";
      // On release, not while dragging: every step would be an update sent to all the clients.
      slider.addEventListener("change", () => this.#setVolume(slider.dataset.playlistId, slider.dataset.soundId, slider.value));
    }
    const quiet = tab.querySelector("input[name=gmMusicQuiet]");
    if (quiet && !quiet.dataset.bound) {
      quiet.dataset.bound = "1";
      quiet.addEventListener("change", () => this.setQuiet(quiet.checked));
    }
    this.#filter(tab);
  }

  /** Typing never redraws: every track is already in the page, the search shows the ones that match. */
  #filter(tab) {
    const query = this.query.trim().toLowerCase();
    const searching = query.length >= MIN_QUERY;
    tab.classList.toggle("searching", searching);
    let found = 0;
    for (const el of tab.querySelectorAll("[data-name]")) {
      const match = searching && el.dataset.name.toLowerCase().includes(query);
      if (match) found++;
      // A track outside a search shows with its playlist open; an effect is always on its board.
      el.hidden = searching ? !match : el.dataset.open === "0";
    }
    const none = tab.querySelector(".fcp-music-none");
    if (none) none.hidden = !searching || found > 0;
  }

  #find(playlistId, soundId) {
    const playlist = game.playlists?.get(playlistId) ?? null;
    return { playlist, sound: soundId ? playlist?.sounds?.get(soundId) ?? null : null };
  }

  async #run(what, fn) {
    try {
      await fn();
    } catch (err) {
      warn(`music: ${what}`, err);
      ui.notifications.error(game.i18n.format("FCP.Gm.Music.Failed", { message: String(err.message ?? err) }));
    }
    this.app.markDirty("music");
  }

  toggleList(playlistId) {
    if (!this.open.delete(playlistId)) this.open.add(playlistId);
    this.app.markDirty("music");
  }

  /** One tap on a track or on an effect: it starts, or it stops if it was playing. */
  toggleSound(playlistId, soundId) {
    const { playlist, sound } = this.#find(playlistId, soundId);
    if (!sound) return;
    return this.#run("sound", () => (sound.playing ? playlist.stopSound(sound) : playlist.playSound(sound)));
  }

  stopSound(playlistId, soundId) {
    const { playlist, sound } = this.#find(playlistId, soundId);
    if (!sound) return;
    return this.#run("stop", () => playlist.stopSound(sound));
  }

  /** As Foundry's own pause: the track remembers where it was and starts again from there. */
  pauseSound(playlistId, soundId) {
    const { sound } = this.#find(playlistId, soundId);
    if (!sound) return;
    if (!sound.playing) return this.#run("resume", () => sound.update({ playing: true }));
    const at = Number(sound.sound?.currentTime);
    return this.#run("pause", () => sound.update({ playing: false, pausedTime: Number.isFinite(at) && at > 0 ? at : null }));
  }

  step(playlistId, soundId, direction) {
    const { playlist, sound } = this.#find(playlistId, soundId);
    if (!sound) return;
    return this.#run("next", () => playlist.playNext(sound.id, { direction }));
  }

  togglePlaylist(playlistId) {
    const { playlist } = this.#find(playlistId);
    if (!playlist) return;
    return this.#run("playlist", () => (playlist.playing ? playlist.stopAll() : playlist.playAll()));
  }

  stopAll() {
    return this.#run("stop all", async () => {
      for (const playlist of game.playlists?.contents ?? []) if (playlist.playing) await playlist.stopAll();
    });
  }

  #setVolume(playlistId, soundId, input) {
    const { sound } = this.#find(playlistId, soundId);
    if (!sound) return;
    return this.#run("volume", () => sound.update({ volume: fromSlider(Number(input)) }));
  }

  async setQuiet(on) {
    if (on) await setSetting(SETTINGS.MUSIC_QUIET, { on: true, saved: await hush() });
    else {
      await unhush();
      await setSetting(SETTINGS.MUSIC_QUIET, { on: false, saved: {} });
    }
    this.app.markDirty("music");
  }

  /** A track started, ended, was added or renamed, here or on another client. */
  onChange() {
    this.app.markDirty("music");
  }
}
