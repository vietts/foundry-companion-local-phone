/**
 * Il passaggio di livello guidato di Daggerheart: una pagina alla volta, uguale su telefono e computer, nel vestito
 * della Scheda del tavolo. Le regole in scelte.mjs, il salvataggio (del sistema) in salva.mjs.
 * Progetto: docs/superpowers/specs/2026-12-23-livello-dh-design.md
 */
import { MODULE_ID } from "../constants.mjs";
import { logEvent } from "../error-log.mjs";
import { assicuraStile, sfondoUrl } from "../scheda-tavolo/tema.mjs";
import { carteVive } from "../scheda-tavolo/dh/carte-vive.mjs";
import { arte } from "../scheda-tavolo/dh/dati.mjs";
import { fileDellaCarta } from "./figure.mjs";
import { dalMazzo } from "./mazzo.mjs";
import * as R from "./scelte.mjs";
import { impedimento, prepara, salva } from "./salva.mjs";

const t = k => game.i18n.localize(`FCP.DHLU.${k}`);
const f = (k, d) => game.i18n.format(`FCP.DHLU.${k}`, d);
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const TRATTI = ["agility", "strength", "finesse", "instinct", "presence", "knowledge"];
const segno = n => (n >= 0 ? `+${n}` : `−${-n}`);

const arricchisci = (html, doc) => foundry.applications.ux.TextEditor.implementation.enrichHTML(html ?? "", { relativeTo: doc });

/** Le carte dominio che questo giocatore puo' vedere, coi compendi spenti dal master lasciati fuori. */
async function tutteLeCarte() {
  let filtro = null;
  try { filtro = game.settings.get("daggerheart", "CompendiumBrowserSettings"); } catch { /* sistema senza l'impostazione */ }
  const trovate = [];
  for (const pack of game.packs) {
    if (pack.documentName !== "Item" || !pack.visible) continue;
    try {
      const indice = await pack.getIndex({ fields: ["system.level", "system.domain", "system.type", "system.attribution"] });
      for (const e of indice) if (e.type === "domainCard" && !filtro?.isEntryExcluded?.({ ...e, pack: pack.collection })) trovate.push(e);
    } catch (err) {
      logEvent("warn", "livello-dh", err);
    }
  }
  for (const i of game.items) if (i.type === "domainCard" && i.visible) trovate.push({ uuid: i.uuid, name: i.name, img: i.img, system: { level: i.system.level, domain: i.system.domain, type: i.system.type } });
  return trovate;
}

export class LivelloDh extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "fcp-livello-dh-{id}",
    classes: ["fs-tema", "fs-lu", "fs-lu-dh"],
    position: { width: 640, height: 820 },
    window: { resizable: true, minimizable: false },
    actions: {
      avanti() { return this.#vai(1); },
      indietro() { return this.#vai(-1); },
      prendi(_, b) { return this.#cambia(R.prendi(this.dati, b.dataset.rango, b.dataset.opzione, this.#pg)); },
      lascia(_, b) { return this.#cambia(R.lascia(this.dati, b.dataset.rango, b.dataset.opzione)); },
      alterna(_, b) { return this.#cambia(R.alterna(this.dati, b.dataset.tipo, b.dataset.valore)); },
      sottoclasse(_, b) { return this.#cambia(R.scegliSottoclasse(this.dati, b.dataset.uuid)); },
      carta(_, b) { return this.#scegliCarta(b.dataset.uuid); },
      dominio(_, b) { this.#dominio = b.dataset.dominio || null; return this.render(); },
      originale() { return this.#originale(); },
      conferma: LivelloDh.#conferma
    }
  };

  #pagina = "apertura";
  #dominio = null;
  #carte = null;
  #testi = new Map();
  #figure = new Map();
  #mazziUsciti = new Set();
  #salvando = false;
  #paginaVista = null;

  constructor(actor, options = {}) {
    super({ ...options, id: `fcp-livello-dh-${actor.id}` });
    this.actor = actor;
    Object.assign(this, prepara(actor)); // dati, Modello
  }

  get title() {
    return game.i18n.format("FCP.LU.Titolo", { nome: this.actor.name, n: this.dati.currentLevel });
  }

  get #pg() {
    return { tratti: TRATTI, esperienze: this.#esperienze().length };
  }

  /** Le Esperienze del PG con la nuova di questo livello: si puo' aumentare anche lei. */
  #esperienze() {
    const sue = Object.entries(this.actor.system.experiences ?? {}).filter(([, e]) => e?.name).map(([id, e]) => ({ id, nome: e.name, valore: e.value }));
    return [...sue, ...R.esperienzeNuove(this.dati).filter(e => e.name?.trim()).map(e => ({ id: e.id, nome: e.name.trim(), valore: e.modifier }))];
  }

  #cambia(dati) {
    if (dati === this.dati) return;
    this.dati = dati;
    return this.render();
  }

  #vai(passo) {
    const p = R.pagine(this.dati);
    const i = p.findIndex(x => x.id === this.#pagina);
    if (passo > 0 && !p[i]?.fatta) return;
    this.#pagina = p[Math.min(Math.max(i + passo, 0), p.length - 1)].id;
    this.#dominio = null;
    return this.render();
  }

  #scegliCarta(uuid) {
    const posto = R.carteDaScegliere(this.dati)[Number(this.#pagina.split(":")[1])];
    return this.#cambia(R.scegliCarta(this.dati, posto, posto.uuid === uuid ? null : uuid));
  }

  /** Multiclasse e regole di casa: la finestra di Daggerheart, come prima. */
  async #originale() {
    await this.close();
    return apriOriginale(this.actor);
  }

  static async #conferma() {
    if (this.#salvando || !R.completo(this.dati)) return;
    this.#salvando = true;
    await this.render();
    try {
      await salva(this.actor, this.dati, this.Modello);
      ui.notifications.info(f("Fatto", { nome: this.actor.name, n: this.dati.currentLevel }));
      this.close();
    } catch (err) {
      console.error(`${MODULE_ID} | livello Daggerheart`, err);
      if (!err.previsto) logEvent("error", "livello-dh", err);
      ui.notifications.error(err.previsto ? err.message : f("Errore", { errore: err.message }), { permanent: true });
      this.#salvando = false;
      this.render();
    }
  }

  /* ───────────── pagine ───────────── */

  async _renderHTML() {
    const pagine = R.pagine(this.dati);
    if (!pagine.some(p => p.id === this.#pagina)) this.#pagina = "avanzamenti";
    const i = pagine.findIndex(p => p.id === this.#pagina);
    const [nome] = this.#pagina.split(":");
    const corpo = await this[`_${nome}`]();
    const ultima = this.#pagina === "fine";
    const fermo = this.#salvando ? "disabled" : "";
    return `<nav class="fs-lu-barra">${pagine.map((p, j) => `<span class="fs-lu-tappa ${j < i ? "fatto" : j === i ? "ora" : ""}">${esc(this.#nomePagina(p.id))}</span>`).join("")}</nav>
      <div class="fs-lu-pagina">${corpo}</div>
      <div class="fs-lu-bottoni">
        ${i ? `<button type="button" data-action="indietro" ${fermo}>${esc(game.i18n.localize("FCP.LU.Indietro"))}</button>` : ""}
        ${ultima
    ? `<button type="button" class="fs-lu-primario" data-action="conferma" ${fermo}>${esc(this.#salvando ? t("Salvo") : game.i18n.format("FCP.LU.Conferma", { n: this.dati.currentLevel }))}</button>`
    : `<button type="button" class="fs-lu-primario" data-action="avanti" ${pagine[i].fatta ? "" : "disabled"}>${esc(i ? t("Avanti") : game.i18n.localize("FCP.LU.Comincia"))}</button>`}
      </div>`;
  }

  _replaceHTML(html, content) {
    const stessa = this.#paginaVista === this.#pagina;
    const scorri = stessa ? content.querySelector(".fs-lu-pagina")?.scrollTop ?? 0 : 0;
    const fuoco = stessa ? content.ownerDocument.activeElement?.dataset?.fuoco : null;
    content.innerHTML = html;
    this.#paginaVista = this.#pagina;
    const pagina = content.querySelector(".fs-lu-pagina");
    pagina.scrollTop = scorri;
    if (fuoco) content.querySelector(`[data-fuoco="${CSS.escape(fuoco)}"]`)?.focus({ preventScroll: true });
    content.querySelector(".fs-lu-tappa.ora")?.scrollIntoView({ block: "nearest", inline: "center" });
    const mazzo = content.querySelector(".fs-lu-mazzo");
    if (mazzo) {
      carteVive(pagina)();
      // Un'illustrazione che manca: la carta torna a essere il suo testo.
      for (const img of mazzo.querySelectorAll("img")) img.addEventListener("error", () => {
        for (const [uuid, src] of this.#figure) if (src === img.getAttribute("src")) this.#figure.set(uuid, null);
        this.render();
      }, { once: true });
    }
    // Mentre si scrive non si ridisegna: la tastiera del telefono si chiuderebbe a ogni lettera.
    for (const campo of content.querySelectorAll("input[data-esperienza]")) campo.addEventListener("input", () => {
      this.dati = R.nominaEsperienza(this.dati, campo.dataset.esperienza, campo.value);
      content.querySelector('[data-action="avanti"]').disabled = !R.pagine(this.dati).find(p => p.id === this.#pagina).fatta;
    });
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    const el = this.element;
    assicuraStile(el.ownerDocument);
    el.style.setProperty("--sfondo", sfondoUrl(this.actor));
    el.classList.toggle("fs-lu-telefono", el.ownerDocument.body.classList.contains("fcp-active"));
    el.classList.remove("theme-dark", "theme-light", "themed");
    if (options.isFirstRender && !el.classList.contains("fs-lu-telefono")) {
      const height = Math.min(window.innerHeight - 60, 820);
      this.setPosition({ height, top: Math.max(20, (window.innerHeight - height) / 2) });
    }
    this.#misura(el);
    this.#esci(el);
  }

  /** La pagina delle carte e' larga: il testo si legge sull'illustrazione. */
  #largo = false;

  #misura(el) {
    const carte = this.#pagina.startsWith("carta:");
    if (el.classList.contains("fs-lu-telefono") || carte === this.#largo) return;
    this.#largo = carte;
    const view = el.ownerDocument.defaultView;
    const width = carte ? Math.min(view.innerWidth - 60, 1060) : 640;
    const height = Math.min(view.innerHeight - 40, carte ? 900 : 820);
    this.setPosition({ width, height, left: (view.innerWidth - width) / 2, top: Math.max(10, (view.innerHeight - height) / 2) });
  }

  /** La prima volta che si apre una pagina di carte, le carte escono dal mazzo. */
  #esci(el) {
    const mazzo = el.querySelector(".fs-lu-mazzo");
    if (!mazzo || this.#mazziUsciti.has(this.#pagina)) return;
    this.#mazziUsciti.add(this.#pagina);
    dalMazzo(mazzo, el.querySelector(".fs-lu-pagina"));
  }

  #nomePagina(id) {
    const [nome, n] = id.split(":");
    if (nome === "carta") return R.carteDaScegliere(this.dati).length > 1 ? f("Pagina.CartaN", { n: Number(n) + 1 }) : t("Pagina.Carta");
    return t(`Pagina.${nome[0].toUpperCase()}${nome.slice(1)}`);
  }

  #testa(titolo, guida) {
    return `<h2>${esc(titolo)}</h2>${guida ? `<p class="fs-lu-guida">${esc(guida)}</p>` : ""}`;
  }

  _apertura() {
    const l = R.livelloDi(this.dati);
    const voce = (testo, scegli) => `<li class="${scegli ? "da-scegliere" : ""}">${esc(testo)}${scegli ? ` <em>${esc(game.i18n.localize("FCP.LU.DaScegliere"))}</em>` : ""}</li>`;
    const rango = R.rangoOra(this.dati);
    const nuovoRango = this.dati.tiers[rango]?.belongingLevels[0] === this.dati.currentLevel;
    return this.#testa(game.i18n.format("FCP.LU.Apertura", { n: this.dati.currentLevel, nome: this.actor.name })) + `<ul>${[
      nuovoRango ? voce(f("Ottieni.Rango", { n: rango })) : "",
      voce(t("Ottieni.Soglie")),
      l.achievements.proficiency ? voce(f("Ottieni.Competenza", { n: l.achievements.proficiency })) : "",
      ...R.esperienzeNuove(this.dati).map(e => voce(f("Ottieni.Esperienza", { n: e.modifier }), true)),
      l.maxSelections ? voce(f("Ottieni.Avanzamenti", { n: l.maxSelections }), true) : "",
      R.carteDaScegliere(this.dati).some(c => c.dove === "sempre") ? voce(t("Ottieni.Carta"), true) : ""
    ].join("")}</ul><p class="fs-lu-nota">${esc(t("NienteFinoAllaFine"))}</p>`;
  }

  _nuovaEsperienza() {
    return this.#testa(t("Pagina.NuovaEsperienza"), t("Guida.NuovaEsperienza")) + R.esperienzeNuove(this.dati).map(e =>
      `<label class="fs-lu-campo"><input type="text" maxlength="80" autocomplete="off" data-esperienza="${esc(e.id)}" data-fuoco="${esc(e.id)}" value="${esc(e.name)}" placeholder="${esc(t("EsempioEsperienza"))}"><b>${segno(e.modifier)}</b></label>`).join("");
  }

  _avanzamenti() {
    const liberi = R.puntiLiberi(this.dati);
    const gruppi = R.opzioni(this.dati, this.#pg).reverse();
    return this.#testa(t("Pagina.Avanzamenti"), liberi ? f(liberi === 1 ? "Guida.AvanzamentoUno" : "Guida.Avanzamenti", { n: liberi }) : t("Guida.AvanzamentiFatti")) + gruppi.map(g =>
      `${gruppi.length > 1 ? `<h3>${esc(f("Rango", { n: g.rango }))}</h3>` : ""}<div class="fs-lu-opzioni">${g.voci.map(o => this.#opzione(o)).join("")}</div>`).join("");
  }

  #opzione(o) {
    const chiave = `FCP.DHLU.Opzione.${o.type}`;
    const noto = game.i18n.has(`${chiave}.Nome`);
    const nome = noto ? game.i18n.localize(`${chiave}.Nome`) : game.i18n.format(o.label, { maxLevel: "" });
    const testo = noto ? game.i18n.format(`${chiave}.Testo`, { livello: Math.max(...this.dati.tiers[o.rango].belongingLevels) }) : "";
    const caselle = Array.from({ length: o.volte }, (_, i) => `<i class="${i < o.usate - o.adesso ? "prima" : i < o.usate ? "ora" : ""}"></i>`).join("");
    const dati = `data-rango="${o.rango}" data-opzione="${esc(o.chiave)}"`;
    const puo = !o.blocco && o.usate < o.volte;
    const perche = o.blocco && o.blocco !== "punti" ? t(`Blocco.${o.blocco}`) : "";
    return `<div class="fs-lu-opzione ${o.adesso ? "presa" : ""} ${!puo && !o.adesso ? "ferma" : ""}">
      <div><strong>${esc(nome)}</strong><span class="fs-lu-caselle" aria-label="${esc(f("Usate", { n: o.usate, max: o.volte }))}">${caselle}</span></div>
      <p>${esc(testo)}${o.costo > 1 ? ` <b>${esc(f("Costa", { n: o.costo }))}</b>` : ""}</p>
      ${perche ? `<p class="fs-lu-perche">${esc(perche)}</p>` : ""}
      <div class="fs-lu-azioni">
        ${o.blocco === "multiclasse" ? `<button type="button" data-action="originale">${esc(t("ApriOriginale"))}</button>` : ""}
        ${o.adesso ? `<button type="button" data-action="lascia" ${dati} data-fuoco="l${o.rango}${esc(o.chiave)}">${esc(t("Togli"))}</button>` : ""}
        ${puo ? `<button type="button" data-action="prendi" ${dati} data-fuoco="p${o.rango}${esc(o.chiave)}">${esc(t(o.adesso ? "Ancora" : "Scegli"))}</button>` : ""}
      </div></div>`;
  }

  #scelta({ tipo, valore, nome, ora, fermo }) {
    const { scelti, max } = R.posti(this.dati, tipo);
    const si = scelti.includes(valore);
    return `<button type="button" class="fs-lu-scelta ${si ? "presa" : ""}" data-action="alterna" data-tipo="${tipo}" data-valore="${esc(valore)}" data-fuoco="${esc(valore)}"
      aria-pressed="${si}" ${fermo || (!si && scelti.length >= max) ? "disabled" : ""}><span>${esc(nome)}${fermo ? `<small>${esc(fermo)}</small>` : ""}</span><b>${segno(ora)}${si ? ` → ${segno(ora + 1)}` : ""}</b></button>`;
  }

  _tratti() {
    const { max, scelti } = R.posti(this.dati, "trait");
    const liberi = R.trattiLiberi(this.dati, TRATTI);
    return this.#testa(t("Pagina.Tratti"), f("Guida.Tratti", { n: max, fatti: scelti.length })) + `<div class="fs-lu-scelte">${TRATTI.map(k => this.#scelta({
      tipo: "trait", valore: k, nome: t(`Tratto.${k}`), ora: this.actor.system.traits[k].value, fermo: liberi.includes(k) ? "" : t("TrattoSegnato")
    })).join("")}</div>`;
  }

  _esperienze() {
    const { max, scelti } = R.posti(this.dati, "experience");
    return this.#testa(t("Pagina.Esperienze"), f("Guida.Esperienze", { n: max, fatti: scelti.length }))
      + `<div class="fs-lu-scelte">${this.#esperienze().map(e => this.#scelta({ tipo: "experience", valore: e.id, nome: e.nome, ora: e.valore })).join("")}</div>`;
  }

  async _sottoclasse() {
    const sua = this.actor.system.class.subclass;
    const grado = 1 + R.tutteLeScelte(this.dati).filter(s => s.type === "subclass").length;
    const tipo = grado >= 3 ? "mastery" : "specialization";
    const presa = R.scelteOra(this.dati).find(s => s.type === "subclass")?.data?.[0] === sua.uuid;
    const testi = [];
    for (const c of sua.system.features ?? []) {
      if (c.type !== tipo) continue;
      const doc = typeof c.item === "string" ? await fromUuid(c.item) : c.item;
      if (doc) testi.push(`<h4>${esc(doc.name)}</h4>${await arricchisci(doc.system.description, doc)}`);
    }
    return this.#testa(sua.name, t("Guida.Sottoclasse")) + this.#carta({
      uuid: sua.uuid, azione: "sottoclasse", nome: `${sua.name} · ${t(`Grado.${tipo}`)}`, sotto: "", html: testi.join(""), presa
    });
  }

  #carta({ uuid, azione, nome, sotto, html, presa }) {
    return `<article class="fs-lu-carta ${presa ? "presa" : ""}"><header><div><strong>${esc(nome)}</strong>${sotto ? `<small>${esc(sotto)}</small>` : ""}</div>
      <button type="button" data-action="${azione}" data-uuid="${esc(uuid)}" data-fuoco="${esc(uuid)}" aria-pressed="${!!presa}">${esc(t(presa ? "Scelta" : "Scegli"))}</button></header>
      <div class="fs-lu-testo">${html}</div></article>`;
  }

  async _carta() {
    this.#carte ??= await tutteLeCarte();
    const posti = R.carteDaScegliere(this.dati);
    const i = Number(this.#pagina.split(":")[1]);
    const posto = posti[i];
    const s = this.actor.system;
    const domini = [
      ...(s.class.value?.system.domains ?? []).map(id => ({ id })),
      ...(s.multiclass?.value?.system.domains ?? []).map(id => ({ id, meta: true }))
    ];
    const carte = R.carteAdatte(this.#carte, {
      domini, limite: posto.limite, livello: this.dati.currentLevel, prese: posti.filter((_, j) => j !== i).map(p => p.uuid).filter(Boolean),
      sue: this.actor.items.filter(x => x.type === "domainCard").map(x => ({ name: x.name, origine: x._stats?.compendiumSource }))
    });
    const etichetta = id => game.i18n.localize(CONFIG.DH?.DOMAIN?.allDomains?.()?.[id]?.label ?? id);
    const nomeDominio = id => (game.i18n.has(`FCP.DHLU.Dominio.${id}`) ? t(`Dominio.${id}`) : etichetta(id));
    const viste = carte.filter(c => !this.#dominio || c.system.domain === this.#dominio);
    await Promise.all(viste.filter(c => !this.#testi.has(c.uuid)).map(async c => {
      const doc = await fromUuid(c.uuid);
      this.#testi.set(c.uuid, await arricchisci(doc?.system.description, doc));
      const file = fileDellaCarta({ uuid: c.uuid, origine: doc?._stats?.compendiumSource, name: c.name, system: c.system });
      if (!this.#figure.has(c.uuid)) this.#figure.set(c.uuid, file ? arte(file) : null);
    }));
    const filtro = (id, testo) => `<button type="button" class="${this.#dominio === id ? "ora" : ""}" data-action="dominio" data-dominio="${esc(id ?? "")}">${esc(testo)}</button>`;
    return this.#testa(this.#nomePagina(this.#pagina), f(posto.dove === "sempre" ? "Guida.Carta" : "Guida.CartaInPiu", { n: posto.limite }))
      + `<div class="fs-lu-filtri">${filtro(null, t("Tutti"))}${domini.map(d => filtro(d.id, nomeDominio(d.id))).join("")}</div>`
      + (viste.length ? this.#mazzo(viste.map(c => ({
        uuid: c.uuid, azione: "carta", nome: c.name, sotto: [nomeDominio(c.system.domain), f("LivelloCarta", { n: c.system.level })].join(" · "), html: this.#testi.get(c.uuid), presa: c.uuid === posto.uuid
      }))) : `<p>${esc(t("NessunaCarta"))}</p>`);
  }

  /** Le carte con l'illustrazione si toccano e basta: il testo e' scritto sopra. Le altre restano a parole. */
  #mazzo(carte) {
    const figure = carte.filter(c => this.#figure.get(c.uuid));
    const parole = carte.filter(c => !this.#figure.get(c.uuid));
    return `<div class="fs-lu-mazzo">${figure.map(c => `<div class="carta-posto ${c.presa ? "presa" : ""}">
      <button type="button" class="carta" data-action="carta" data-uuid="${esc(c.uuid)}" data-fuoco="${esc(c.uuid)}" aria-pressed="${c.presa}" aria-label="${esc(`${c.nome}, ${c.sotto}`)}">
        <img src="${esc(this.#figure.get(c.uuid))}" alt=""></button>
      <span class="fs-lu-presa">${esc(t(c.presa ? "Scelta" : "Scegli"))}</span></div>`).join("")}</div>${parole.map(c => this.#carta(c)).join("")}`;
  }

  async _fine() {
    const s = this.actor.system;
    const { righe, esperienze } = R.primaDopo(this.dati, {
      competenza: s.proficiency, soglie: { maggiore: s.damageThresholds.major, grave: s.damageThresholds.severe }, armatura: !!s.armor,
      pf: s.resources.hitPoints.max, stress: s.resources.stress.max, evasione: s.evasion,
      tratti: Object.fromEntries(TRATTI.map(k => [k, s.traits[k].value])), esperienze: s.experiences ?? {}
    });
    const nome = r => (r.tratto ? t(`Tratto.${r.tratto}`) : r.esperienza ?? t(`Riga.${r.chiave}`));
    const val = (r, v) => (r.tratto || r.esperienza ? segno(v) : v);
    const carte = (await Promise.all(R.carteDaScegliere(this.dati).map(c => fromUuid(c.uuid)))).map(c => c?.name).filter(Boolean);
    const sub = R.scelteOra(this.dati).find(x => x.type === "subclass");
    const nuovi = [
      ...esperienze.map(e => `${e.nome} ${segno(e.valore)}`), ...carte,
      ...(sub ? [`${s.class.subclass.name} · ${t(`Grado.${sub.secondaryData.featureState === "3" ? "mastery" : "specialization"}`)}`] : [])
    ];
    return this.#testa(game.i18n.localize("FCP.LU.Riepilogo")) + `<dl>${righe.map(r => `<dt>${esc(nome(r))}</dt><dd>${esc(val(r, r.prima))} <span>→</span> <b>${esc(val(r, r.dopo))}</b></dd>`).join("")}</dl>
      ${nuovi.length ? `<h3>${esc(game.i18n.localize("FCP.LU.Nuovo"))}</h3><p>${nuovi.map(esc).join(", ")}</p>` : ""}
      ${carte.length ? `<p class="fs-lu-nota">${esc(t("CarteInRiserva"))}</p>` : ""}`;
  }
}

/** La finestra di Daggerheart, com'era: alza il livello e fa il resto lei. */
export async function apriOriginale(actor) {
  const LevelUp = game.system.api?.applications?.levelup?.CharacterLevelup;
  if (!LevelUp) return false;
  const { level } = actor.system.levelData;
  if (level.changed <= level.current) await actor.updateLevel(level.current + 1);
  if (actor.system.levelData.canLevelUp) new LevelUp(actor).render({ force: true });
  return true;
}

/** Dal bottone «Sali al livello» della scheda, su telefono e computer. */
export function apriLivello(actor) {
  if (!actor?.isOwner || actor.type !== "character") return false;
  const no = impedimento(actor);
  if (no) {
    ui.notifications.warn(t(`No.${no}`));
    return false;
  }
  const aperta = foundry.applications.instances.get(`fcp-livello-dh-${actor.id}`);
  if (aperta) return void aperta.bringToFront();
  Promise.resolve().then(() => new LivelloDh(actor).render({ force: true })).catch(err => {
    console.error(`${MODULE_ID} | livello Daggerheart`, err);
    logEvent("error", "livello-dh", err);
    ui.notifications.error(err.message);
  });
  return true;
}
