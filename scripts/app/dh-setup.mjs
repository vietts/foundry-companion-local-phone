/**
 * Daggerheart character creation on the phone.
 *
 * The window and the rules stay the system's. Only one thing cannot work on a touch screen: cards are picked by
 * dragging them from the compendium browser. While the companion is open, a tap on a slot opens a list instead,
 * and the chosen card goes through the same drop handler of the window, so every check stays the system's.
 */
import { MODULE_ID, log } from "../constants.mjs";
import { logEvent } from "../error-log.mjs";

const t = key => game.i18n.localize(key);

/** Lowercase without accents, so a search ignores them. */
const fold = s => String(s ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const escape = s => foundry.utils.escapeHTML(String(s ?? ""));

const INDEX_FIELDS = ["system.level", "system.domain", "system.tier", "system.secondary"];

/** Slot class in the system's templates → what can go in it. */
const SLOTS = {
  "class-card": { type: "class" },
  "subclass-card": { type: "subclass" },
  "primary-ancestry-card": { type: "ancestry" },
  "secondary-ancestry-card": { type: "ancestry" },
  "community-card": { type: "community" },
  "domain-card": { type: "domainCard" },
  "armor-card": { type: "armor" },
  "primary-weapon-card": { type: "weapon" },
  "secondary-weapon-card": { type: "weapon" }
};

export function openCharacterSetup(actor) {
  const Setup = game.system.api?.applications?.characterCreation?.CharacterCreation;
  if (!Setup) return false;
  new Setup(actor).render({ force: true });
  return true;
}

export function installCharacterSetup() {
  Hooks.on("renderDhCharacterCreation", (app, element) => {
    if (!document.body.classList.contains("fcp-active")) return;
    element.classList.add("fcp-dh-setup");
    applyPreset(app).catch(fail);
    if (element.dataset.fcpSetup) return;
    element.dataset.fcpSetup = "1";
    // Capture: runs before the window's own click actions (open the compendium browser, view the item).
    element.addEventListener("click", event => onTap(app, event), true);
  });
  log("phone character setup installed");
}

/**
 * Cards already chosen at the table: a GM can put their UUIDs in the actor flag `setupPreset`
 * (`{ class, subclass, ancestry, community, domainCards: [] }`). The window then opens with them in place and
 * the player only does what is left (traits, experiences, gear).
 */
async function applyPreset(app) {
  const preset = app.character?.getFlag(MODULE_ID, "setupPreset");
  if (!preset) return;
  if (app.fcpPreset === "ready") {
    // The window moves forward one step per change; steps already filled would otherwise stay locked.
    if (advance(app)) app.render();
    return;
  }
  if (app.fcpPreset || app.setup.class?.uuid) return;
  app.fcpPreset = "loading";
  const get = async uuid => {
    const doc = await fromUuid(uuid);
    if (!doc) throw new Error(`setupPreset: ${uuid}`);
    return doc;
  };
  app.setup.class = await get(preset.class);
  app.setup.subclass = await get(preset.subclass);
  app.setup.primaryAncestry = await get(preset.ancestry);
  app.setup.ancestryName.primary = app.setup.primaryAncestry.name;
  app.setup.community = await get(preset.community);
  const slots = Object.keys(app.setup.domainCards);
  const cards = await Promise.all((preset.domainCards ?? []).map(get));
  cards.slice(0, slots.length).forEach((card, i) => { app.setup.domainCards[slots[i]] = card; });
  app.fcpPreset = "ready";
  advance(app);
  app.tabGroups.setup = "traits";
  app.render();
}

function advance(app) {
  const before = app.setup.visibility;
  let next;
  while ((next = app.getUpdateVisibility()) > app.setup.visibility) app.setup.visibility = next;
  return app.setup.visibility !== before;
}

function onTap(app, event) {
  // The suggested gear opens its sheet on a click and is taken by dragging: on the phone a tap takes it.
  const suggestion = event.target.closest(".suggestion-inner-container[data-uuid]");
  if (suggestion) {
    const slot = suggestion.closest(".equipment-wrapper, .equipment-selection")?.querySelector(".selections-container");
    if (!slot) return;
    stop(event);
    return choose(app, slot, suggestion.dataset.uuid);
  }

  const card = event.target.closest('[data-action="viewCompendium"]');
  const slot = card?.closest(".selections-container");
  const kind = slot && Object.keys(SLOTS).find(c => slot.classList.contains(c));
  if (!kind) return;
  stop(event);
  if (document.getElementById("fcp-picker")) return;
  pick(app, slot, kind).then(uuid => uuid && choose(app, slot, uuid)).catch(err => fail(err));
}

function stop(event) {
  event.preventDefault();
  event.stopPropagation();
}

function fail(err) {
  console.error(`${MODULE_ID} | character setup`, err);
  logEvent("error", "dh-setup", err);
  ui.notifications.error(String(err.message ?? err));
}

/** Same as dropping the card on the slot. */
async function choose(app, slot, uuid) {
  const data = JSON.stringify({ type: "Item", uuid });
  try {
    await app._onDrop({ target: slot, dataTransfer: { getData: () => data }, preventDefault() {}, stopPropagation() {} });
  } catch (err) {
    fail(err);
  }
}

/** Every item of a type the player can see: compendiums first, then the world's own items. */
async function itemsOfType(type) {
  const found = new Map();
  for (const pack of game.packs) {
    if (pack.documentName !== "Item" || !pack.visible) continue;
    try {
      const index = await pack.getIndex({ fields: INDEX_FIELDS });
      for (const e of index) if (e.type === type) found.set(e.uuid, e);
    } catch (err) {
      logEvent("warn", "dh-setup", err);
    }
  }
  for (const item of game.items) if (item.type === type && item.visible) found.set(item.uuid, item);
  return [...found.values()];
}

async function candidates(app, slot, kind) {
  const setup = app.setup;
  if (kind === "subclass-card") return (await setup.class.system.fetchSubclasses()).filter(Boolean);
  let list = await itemsOfType(SLOTS[kind].type);
  if (kind === "domain-card") {
    const domains = setup.class?.system?.domains ?? [];
    const taken = new Set(Object.entries(setup.domainCards)
      .filter(([id]) => id !== slot.dataset.card).map(([, c]) => c?.uuid));
    list = list.filter(e => e.system?.level === 1 && domains.includes(e.system?.domain) && !taken.has(e.uuid));
  }
  if (["armor-card", "primary-weapon-card", "secondary-weapon-card"].includes(kind)) {
    list = list.filter(e => Number(e.system?.tier ?? 1) <= 1);
  }
  if (kind === "primary-weapon-card") list = list.filter(e => !e.system?.secondary);
  if (kind === "secondary-weapon-card") list = list.filter(e => !!e.system?.secondary);
  return list;
}

function subtitle(entry) {
  if (entry.type !== "domainCard") return "";
  const label = CONFIG.DH?.DOMAIN?.allDomains?.()?.[entry.system?.domain]?.label;
  return label ? t(label) : "";
}

/** The list over the creation window, one choice. Resolves to a UUID or null. Looks like the dnd5e picker. */
function pick(app, slot, kind) {
  return new Promise((resolve, reject) => {
    let done = false;
    const root = document.createElement("section");
    root.id = "fcp-picker";
    root.innerHTML = `<p class="fcp-picker-loading">${escape(t("FCP.Picker.Loading"))}</p>`;
    document.body.append(root);
    const finish = value => {
      if (done) return;
      done = true;
      root.remove();
      resolve(value);
    };

    candidates(app, slot, kind).then(entries => {
      entries.sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
      let selected = null;
      let query = "";

      const rowHtml = e => `<li class="fcp-pk-row${e.uuid === selected ? " on" : ""}" data-uuid="${escape(e.uuid)}">
        <button type="button" class="fcp-pk-choose" data-pick aria-pressed="${e.uuid === selected}">
          <img src="${escape(e.img)}" alt="">
          <span class="fcp-pk-text">
            <span class="fcp-pk-name">${escape(e.name)}</span>
            ${subtitle(e) ? `<span class="fcp-pk-sub">${escape(subtitle(e))}</span>` : ""}
          </span>
          <span class="fcp-pk-check" aria-hidden="true">${e.uuid === selected ? "✓" : ""}</span>
        </button>
        <button type="button" class="fcp-pk-info" data-info aria-label="${escape(t("FCP.Picker.Details"))}">i</button>
        <div class="fcp-pk-desc" hidden></div>
      </li>`;

      const renderList = () => {
        const q = fold(query);
        const shown = q ? entries.filter(e => fold(e.name).includes(q)) : entries;
        root.querySelector(".fcp-pk-list").innerHTML = shown.length
          ? `<ul>${shown.map(rowHtml).join("")}</ul>`
          : `<p class="fcp-pk-empty">${escape(t("FCP.Picker.Empty"))}</p>`;
      };

      root.innerHTML = `
        <header class="fcp-pk-head">
          <div class="fcp-pk-title">
            <span class="fcp-pk-kicker">${escape(t("FCP.Picker.Kicker"))}</span>
            <h2>${escape(t(`TYPES.Item.${SLOTS[kind].type}`))}</h2>
          </div>
          <input type="search" class="fcp-pk-search" placeholder="${escape(t("FCP.Picker.Search"))}" autocomplete="off">
        </header>
        <div class="fcp-pk-list"></div>
        <footer class="fcp-pk-foot">
          <span class="fcp-pk-count">${escape(t("FCP.Picker.ChooseOne"))}</span>
          <button type="button" data-cancel>${escape(t("FCP.Picker.Cancel"))}</button>
          <button type="button" class="fcp-primary" data-confirm disabled>${escape(t("FCP.Picker.Confirm"))}</button>
        </footer>`;
      renderList();

      root.querySelector(".fcp-pk-search").addEventListener("input", event => {
        query = event.target.value;
        renderList();
      });
      root.querySelector("[data-cancel]").addEventListener("click", () => finish(null));
      root.querySelector("[data-confirm]").addEventListener("click", () => selected && finish(selected));
      root.querySelector(".fcp-pk-list").addEventListener("click", event => {
        const li = event.target.closest("[data-uuid]");
        if (!li) return;
        if (event.target.closest("[data-info]")) return toggleDescription(li, li.dataset.uuid).catch(fail);
        if (!event.target.closest("[data-pick]")) return;
        selected = li.dataset.uuid;
        // Only the rows' state changes: re-rendering the list would jump the scroll.
        for (const row of root.querySelectorAll(".fcp-pk-row")) {
          const on = row.dataset.uuid === selected;
          row.classList.toggle("on", on);
          row.querySelector("[data-pick]").setAttribute("aria-pressed", on);
          row.querySelector(".fcp-pk-check").textContent = on ? "✓" : "";
        }
        root.querySelector(".fcp-pk-count").textContent = t("FCP.Picker.OneChosen");
        root.querySelector("[data-confirm]").disabled = false;
      });
    }).catch(err => {
      done = true;
      root.remove();
      reject(err);
    });
  });
}

/** Description of the card and of the features it gives (an ancestry or a class says little without them). */
async function toggleDescription(li, uuid) {
  const box = li.querySelector(".fcp-pk-desc");
  if (!box.hidden) { box.hidden = true; return; }
  box.hidden = false;
  if (box.dataset.loaded) return;
  box.textContent = t("FCP.Picker.Loading");
  const doc = await fromUuid(uuid);
  const features = [];
  for (const f of Array.from(doc?.system?.features ?? [])) {
    const ref = f?.item ?? f;
    const item = typeof ref === "string" ? await fromUuid(ref) : ref;
    if (item?.name) features.push(`<p><strong>${escape(item.name)}</strong></p>${item.system?.description ?? ""}`);
  }
  const TE = foundry.applications.ux.TextEditor.implementation;
  const html = `${doc?.system?.description ?? ""}${features.join("")}`;
  box.innerHTML = doc ? await TE.enrichHTML(html, { relativeTo: doc }) : "";
  box.dataset.loaded = "1";
}
