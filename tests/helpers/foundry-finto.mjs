// Un Foundry finto, quanto basta per montare davvero il companion: ApplicationV2 con le parti di Handlebars,
// collezioni, impostazioni, i18n dal vero lang/it.json. Gira in node con jsdom (tests/gm-banco.test.mjs) e in un
// browser vero (per guardare le schermate): per questo non importa niente e prende da fuori Handlebars, il
// documento e il modo di leggere un file del modulo.
// Se il companion inizia a usare altro di Foundry e qui esce un `undefined`, si allarga il finto.

const MODULE_ID = "foundry-companion-local-phone";

/** Come la Collection di Foundry: una Map che si scorre per valori e si filtra come un array. */
export class Collezione extends Map {
  constructor(docs = []) {
    super(docs.map(d => [d.id ?? d._id, d]));
  }
  get contents() { return [...this.values()]; }
  [Symbol.iterator]() { return this.values(); }
  filter(fn) { return this.contents.filter(fn); }
  map(fn) { return this.contents.map(fn); }
  find(fn) { return this.contents.find(fn); }
  some(fn) { return this.contents.some(fn); }
  flatMap(fn) { return this.contents.flatMap(fn); }
}

/** Un documento finto: i dati dati, più quello che il companion chiede a ogni documento. */
export function documento(documentName, data) {
  const doc = {
    documentName,
    pack: null,
    ownership: { default: 0 },
    sort: 0,
    folder: null,
    flags: {},
    isOwner: true,
    visible: true,
    testUserPermission: () => true,
    canUserModify: () => true,
    getFlag: (scope, key) => doc.flags?.[scope]?.[key],
    getRollData: () => ({}),
    ...data
  };
  doc.uuid ??= `${doc.pack ? `Compendium.${doc.pack}.` : ""}${documentName}.${doc.id}`;
  doc.aggiornamenti = [];
  doc.update ??= async changes => {
    doc.aggiornamenti.push(changes);
    Object.assign(doc, changes);
    return doc;
  };
  if (Array.isArray(doc.items)) {
    doc.items = new Collezione(doc.items.map(i => documento("Item", { ...i, parent: doc, uuid: `${doc.uuid}.Item.${i.id}` })));
  }
  if (Array.isArray(doc.sounds)) {
    doc.sounds = new Collezione(doc.sounds.map(s => documento("PlaylistSound", { playing: false, pausedTime: null, volume: 0.5, ...s, parent: doc, uuid: `${doc.uuid}.PlaylistSound.${s.id}` })));
    // Come Foundry: la playlist suona se suona almeno una sua traccia; ogni comando resta scritto in `comandi`.
    doc.comandi = [];
    const segna = () => { doc.playing = doc.sounds.some(s => s.playing); };
    doc.playSound = async s => { doc.comandi.push(["playSound", s.id]); s.playing = true; s.pausedTime = null; segna(); };
    doc.stopSound = async s => { doc.comandi.push(["stopSound", s.id]); s.playing = false; s.pausedTime = null; segna(); };
    doc.playAll = async () => { doc.comandi.push(["playAll"]); const prima = doc.sounds.contents[0]; if (prima) prima.playing = true; segna(); };
    doc.stopAll = async () => { doc.comandi.push(["stopAll"]); for (const s of doc.sounds) { s.playing = false; s.pausedTime = null; } segna(); };
    doc.playNext = async (id, { direction = 1 } = {}) => {
      doc.comandi.push(["playNext", id, direction]);
      const tutte = doc.sounds.contents;
      const i = tutte.findIndex(s => s.id === id);
      for (const s of tutte) s.playing = false;
      tutte[(i + direction + tutte.length) % tutte.length].playing = true;
      segna();
    };
    segna();
  }
  if (Array.isArray(doc.pages)) {
    doc.pages = new Collezione(doc.pages.map(p => documento("JournalEntryPage", { ...p, parent: doc, uuid: `${doc.uuid}.JournalEntryPage.${p.id}` })));
  }
  return doc;
}

/** Un compendio finto: l'indice come lo tiene Foundry (nome, immagine, tipo, uuid) e i documenti dietro. */
export function compendio({ id, label, documentName, docs }) {
  const interi = new Collezione(docs.map(d => documento(documentName, { ...d, pack: id })));
  return {
    collection: id,
    documentName,
    visible: true,
    metadata: { label, id },
    index: new Collezione(interi.map(d => ({ _id: d.id, name: d.name, img: d.img, type: d.type, uuid: d.uuid }))),
    documenti: interi,
    getIndex: async function () { return this.index; },
    getUuid: docId => `Compendium.${id}.${documentName}.${docId}`,
    getDocument: async docId => interi.get(docId) ?? null
  };
}

/**
 * @param {object} cose
 * @param {Document} cose.document     il documento (jsdom o il browser)
 * @param {object} cose.Handlebars
 * @param {(path: string) => Promise<string>} cose.leggi   legge un file del modulo ("templates/parts/nav.hbs")
 * @param {object} cose.lingua         lang/it.json
 * @param {object} [cose.mondo]        utenti, attori, cartelle, note, compendi, sistema, utente
 */
export function montaFoundry({ document, Handlebars, leggi, lingua, mondo = {} }) {
  const window = document.defaultView;
  const g = globalThis;
  const agganci = new Map();
  const notifiche = [];
  const impostazioni = new Map();
  const registrate = new Map();

  if (!String.prototype.capitalize) {
    Object.defineProperty(String.prototype, "capitalize", { value() { return this.charAt(0).toUpperCase() + this.slice(1); } });
  }
  Math.clamp ??= (n, min, max) => Math.min(Math.max(n, min), max);

  // Le traduzioni che in Foundry vengono dal core e dal sistema: quelle che il banco legge.
  lingua = {
    "TYPES.Actor.character": "Personaggio", "TYPES.Actor.npc": "PNG", "TYPES.Actor.adversary": "Avversario", "TYPES.Actor.environment": "Ambiente",
    "TYPES.Item.spell": "Incantesimo", "TYPES.Item.weapon": "Arma", "TYPES.Item.feat": "Privilegio", "TYPES.Item.feature": "Privilegio",
    "TYPES.Item.equipment": "Equipaggiamento",
    "DOCUMENT.Actor": "Attore", "DOCUMENT.Item": "Oggetto", "DOCUMENT.JournalEntry": "Voce del diario", "DOCUMENT.RollTable": "Tabella",
    "DND5E.AC": "CA", "DND5E.Initiative": "Iniziativa", "DND5E.HP": "PF", "DND5E.Speed": "Velocità", "DND5E.Skills": "Abilità",
    "DND5E.Gear.Label": "Equipaggiamento", "DND5E.Senses": "Sensi", "DND5E.Languages": "Linguaggi", "DND5E.AbbreviationCR": "GS",
    ...lingua
  };

  /* ---------- Handlebars: gli helper di Foundry che i template usano ---------- */
  const localize = k => lingua[k] ?? k;
  const format = (k, d = {}) => localize(k).replace(/\{(\w+)\}/g, (_, x) => d[x] ?? "");
  Handlebars.registerHelper("localize", (k, opt) => (Object.keys(opt?.hash ?? {}).length ? format(k, opt.hash) : localize(k)));
  Handlebars.registerHelper("eq", (a, b) => a === b);
  Handlebars.registerHelper("gt", (a, b) => a > b);
  Handlebars.registerHelper("or", (...args) => args.slice(0, -1).some(Boolean));
  Handlebars.registerHelper("and", (...args) => args.slice(0, -1).every(Boolean));
  Handlebars.registerHelper("not", a => !a);
  const compilati = new Map();
  const relativo = path => path.replace(`modules/${MODULE_ID}/`, "");
  async function template(path) {
    if (!compilati.has(path)) {
      const sorgente = await leggi(relativo(path));
      compilati.set(path, Handlebars.compile(sorgente));
      Handlebars.registerPartial(path, sorgente);
    }
    return compilati.get(path);
  }
  const renderTemplate = async (path, context) => (await template(path))(context, { allowProtoPropertiesByDefault: true, allowProtoMethodsByDefault: true });

  /* ---------- ApplicationV2 ---------- */
  class ApplicationV2 {
    static RENDER_STATES = { ERROR: -3, CLOSING: -2, CLOSED: -1, NONE: 0, RENDERING: 1, RENDERED: 2 };
    static DEFAULT_OPTIONS = {};
    constructor(options = {}) {
      const eredita = [];
      for (let c = this.constructor; c && c !== Object; c = Object.getPrototypeOf(c)) {
        if (Object.hasOwn(c, "DEFAULT_OPTIONS")) eredita.unshift(c.DEFAULT_OPTIONS);
      }
      this.options = Object.assign({}, ...eredita, options);
      this.options.actions = Object.assign({}, ...eredita.map(o => o.actions ?? {}));
      this.state = ApplicationV2.RENDER_STATES.NONE;
      this.element = null;
      this.coda = Promise.resolve();
    }
    get id() { return this.options.id; }
    get rendered() { return this.state === ApplicationV2.RENDER_STATES.RENDERED; }
    render(options = {}) {
      const giro = this.coda.then(() => this.#render(options));
      this.coda = giro.catch(() => {});
      return giro;
    }
    async #render(options) {
      const S = ApplicationV2.RENDER_STATES;
      options = { ...options, isFirstRender: !this.element };
      this._configureRenderOptions(options);
      const prima = this.state;
      this.state = S.RENDERING;
      try {
        const context = await this._prepareContext(options);
        await this._preRender(context, options);
        const result = await this._renderHTML(context, options);
        if (options.isFirstRender) {
          this.element = document.createElement(this.options.tag ?? "div");
          this.element.id = this.id;
          this.element.className = ["application", ...(this.options.classes ?? [])].join(" ");
          this.element.addEventListener("click", event => {
            const target = event.target.closest("[data-action]");
            if (!target || !this.element.contains(target)) return;
            const handler = this.options.actions[target.dataset.action];
            if (handler) this.ultimaAzione = Promise.resolve(handler.call(this, event, target));
          });
        }
        this._replaceHTML(result, this.element, options);
        if (options.isFirstRender) document.body.append(this.element);
        this.state = S.RENDERED;
        await this._onRender(context, options);
      } catch (err) {
        this.state = prima === S.RENDERED ? S.RENDERED : S.ERROR;
        throw err;
      }
      return this;
    }
    _configureRenderOptions() {}
    async _prepareContext() { return {}; }
    async _preRender() {}
    async _onRender() {}
    _onClose() {}
    async close() {
      this._onClose({});
      this.element?.remove();
      this.element = null;
      this.state = ApplicationV2.RENDER_STATES.CLOSED;
    }
  }

  const HandlebarsApplicationMixin = Base => class extends Base {
    static PARTS = {};
    _configureRenderParts() {
      return { ...this.constructor.PARTS };
    }
    _configureRenderOptions(options) {
      super._configureRenderOptions(options);
      const parts = this._configureRenderParts(options);
      options.parts = (options.parts ?? Object.keys(parts)).filter(p => p in parts);
    }
    async _preparePartContext(partId, context) {
      context.partId = `${this.id}-${partId}`;
      return context;
    }
    async _renderHTML(context, options) {
      const rendered = {};
      for (const partId of options.parts) {
        const part = this.constructor.PARTS[partId];
        const partContext = await this._preparePartContext(partId, context, options);
        const holder = document.createElement("template");
        holder.innerHTML = await renderTemplate(part.template, partContext);
        if (holder.content.children.length !== 1) throw new Error(`la parte ${partId} non ha una sola radice`);
        const el = holder.content.firstElementChild;
        el.dataset.applicationPart = partId;
        rendered[partId] = el;
      }
      return rendered;
    }
    _replaceHTML(result, content) {
      for (const [partId, el] of Object.entries(result)) {
        const prior = content.querySelector(`[data-application-part="${partId}"]`);
        if (prior) prior.replaceWith(el);
        else content.appendChild(el);
      }
    }
  };

  /* ---------- foundry, game, CONFIG ---------- */
  const risposte = { conferma: true };
  const TextEditor = {
    // Come Foundry: @UUID[x]{nome} diventa un collegamento con data-uuid.
    enrichHTML: async html => String(html ?? "").replace(/@UUID\[([^\]]+)\]\{([^}]*)\}/g,
      (_, uuid, nome) => `<a class="content-link" data-link data-uuid="${uuid}"><i class="fa-solid fa-suitcase"></i>${nome}</a>`)
  };
  g.foundry = {
    applications: {
      api: {
        ApplicationV2, HandlebarsApplicationMixin,
        DialogV2: { confirm: async conf => { risposte.ultima = conf; return risposte.conferma; } }
      },
      ux: { TextEditor: { implementation: TextEditor } },
      handlebars: { renderTemplate, loadTemplates: paths => Promise.all(paths.map(template)) },
      sheets: {}, apps: {}
    },
    utils: {
      debounce: (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; },
      escapeHTML: s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" }[c])),
      getProperty: (o, p) => p.split(".").reduce((x, k) => x?.[k], o),
      randomID: () => Math.random().toString(36).slice(2, 18),
      getRoute: p => `/${p}`,
      deepClone: o => structuredClone(o)
    }
  };

  const utenti = new Collezione(mondo.utenti ?? []);
  const attori = new Collezione(mondo.attori ?? []);
  const cartelle = new Collezione(mondo.cartelle ?? []);
  const note = new Collezione(mondo.note ?? []);
  const compendi = new Collezione((mondo.compendi ?? []).map(c => ({ id: c.collection, ...c })));
  for (const c of compendi) c.id = c.collection;

  g.game = {
    system: { id: mondo.sistema ?? "dnd5e" },
    world: { id: "prova" },
    modules: { get: () => ({ version: "prova", active: false }) },
    i18n: { lang: "it", localize, format, has: k => k in lingua },
    user: mondo.utente ?? utenti.find(u => u.isGM),
    users: utenti,
    actors: attori,
    folders: cartelle,
    journal: note,
    packs: compendi,
    playlists: new Collezione(mondo.playlist ?? []),
    messages: new Collezione(),
    combats: new Collezione(),
    scenes: Object.assign(new Collezione(), { active: null, current: null }),
    settings: {
      register: (scope, key, conf) => registrate.set(`${scope}.${key}`, conf),
      registerMenu() {},
      get: (scope, key) => (impostazioni.has(`${scope}.${key}`) ? impostazioni.get(`${scope}.${key}`) : mondo.impostazioni?.[key] ?? registrate.get(`${scope}.${key}`)?.default ?? ""),
      set: async (scope, key, value) => { impostazioni.set(`${scope}.${key}`, value); return value; }
    },
    socket: { on() {}, emit() {} },
    logOut() {}
  };
  g.Hooks = {
    on: (nome, fn) => { agganci.set(nome, [...(agganci.get(nome) ?? []), fn]); return agganci.size; },
    once: (nome, fn) => g.Hooks.on(nome, fn),
    off() {},
    call: (nome, ...args) => { for (const fn of agganci.get(nome) ?? []) fn(...args); return true; },
    callAll: (nome, ...args) => g.Hooks.call(nome, ...args)
  };
  g.ui = {
    notifications: Object.fromEntries(["info", "warn", "error"].map(tipo => [tipo, m => { notifiche.push([tipo, String(m)]); return { remove() {} }; }])),
    chat: {}
  };
  g.CONFIG = {
    statusEffects: [],
    // Come in Foundry: i nomi dei tipi sono chiavi di traduzione (TYPES.Actor.npc), messe qui sotto in `lingua`.
    Actor: { typeLabels: Object.fromEntries(["character", "npc", "adversary", "environment"].map(k => [k, `TYPES.Actor.${k}`])) },
    Item: { typeLabels: Object.fromEntries(["spell", "weapon", "feat", "feature", "equipment"].map(k => [k, `TYPES.Item.${k}`])), documentClass: {} },
    JournalEntry: { typeLabels: {} },
    RollTable: { typeLabels: {} },
    DND5E: { spellLevels: { 0: "Trucchetto", 1: "1° livello", 2: "2° livello", 3: "3° livello" }, abilities: {} },
    ...(mondo.CONFIG ?? {})
  };
  g.CONST = {
    USER_ROLES: { NONE: 0, PLAYER: 1, TRUSTED: 2, ASSISTANT: 3, GAMEMASTER: 4 },
    JOURNAL_ENTRY_PAGE_FORMATS: { HTML: 1, MARKDOWN: 2 },
    PLAYLIST_MODES: { DISABLED: -1, SEQUENTIAL: 0, SHUFFLE: 1, SIMULTANEOUS: 2 },
    TOKEN_DISPOSITIONS: { HOSTILE: -1, NEUTRAL: 0, FRIENDLY: 1 },
    DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 }
  };
  g.Handlebars = Handlebars;

  /** Tutto ciò che ha un uuid: mondo, compendi, e quello che sta dentro (oggetti di un attore, pagine di una nota). */
  const trova = uuid => {
    const dentro = doc => [doc, ...(doc.items?.contents ?? []), ...(doc.pages?.contents ?? [])];
    const tutti = [...attori, ...note, ...compendi.flatMap(c => c.documenti.contents), ...(mondo.altri ?? [])].flatMap(dentro);
    return tutti.find(d => d.uuid === uuid) ?? null;
  };
  g.fromUuid = async uuid => trova(uuid);
  g.fromUuidSync = uuid => trova(uuid);

  // Il browser le ha già; jsdom non tutte.
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

  return {
    notifiche, risposte, agganci, impostazioni,
    /** Lascia finire i rinvii (debounce di 80 ms) e i render in coda. */
    async quieto(app, ms = 140) {
      await new Promise(r => setTimeout(r, ms));
      await app.ultimaAzione?.catch(() => {});
      await app.coda;
      await new Promise(r => setTimeout(r, ms));
      await app.coda;
    }
  };
}
