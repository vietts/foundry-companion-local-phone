// COPIA di foundry-ponte-dashboard/scripts/vista.mjs (HEAD): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
/**
 * La «vista» di un attore: un oggetto semplice con i valori CALCOLATI dal sistema (CA, PF massimi,
 * CD…), quelli che nel database non ci sono. Non si usa toObject()/JSON: tornerebbero i dati salvati,
 * senza i calcolati. Si copia invece campo per campo il modello preparato.
 *
 * Qui dentro c'è Foundry (fromUuid, CONFIG): i traduttori restano puri.
 */

import { elenco } from "./comune.mjs";
import { proprietariDi } from "./proprietari.mjs";

const SALTA = new Set(["parent", "_source", "document", "actor", "item", "apps", "_sheet", "collection"]);

/** Copia profonda di un modello preparato: campi dello schema + proprietà aggiunte nei calcoli. */
export function copia(x, profondita = 0, visti = new WeakSet()) {
  if (x == null || typeof x !== "object") return typeof x === "function" ? undefined : x;
  if (profondita > 10 || visti.has(x)) return undefined;
  if (globalThis.foundry?.abstract?.Document && x instanceof foundry.abstract.Document) return undefined;
  visti.add(x);
  if (x instanceof Set) return [...x].map((v) => copia(v, profondita + 1, visti));
  if (x instanceof Map) return Object.fromEntries([...Map.prototype.entries.call(x)].map(([k, v]) => [String(k), copia(v, profondita + 1, visti)]));
  if (Array.isArray(x)) return x.map((v) => copia(v, profondita + 1, visti));
  const chiavi = new Set(Object.keys(x));
  const campi = x.schema?.fields;
  if (campi && typeof campi === "object") for (const k of Object.keys(campi)) chiavi.add(k);
  const out = {};
  for (const k of chiavi) {
    if (SALTA.has(k) || k.startsWith("#")) continue;
    let v;
    try { v = x[k]; } catch { continue; }
    const c = copia(v, profondita + 1, visti);
    if (c !== undefined) out[k] = c;
  }
  return out;
}

const assoluto = (percorso) => {
  if (!percorso) return null;
  try { return new URL(percorso, window.location.origin).href; } catch { return null; }
};

async function nomeDa(uuid) {
  if (typeof uuid !== "string") return uuid?.name ?? null;
  try { return (await fromUuid(uuid))?.name ?? null; } catch { return null; }
}

/** La vista di un attore del mondo, pronta per il traduttore del sistema. */
export async function vistaDi(actor) {
  const vista = {
    _id: actor.id,
    name: actor.name,
    type: actor.type,
    system: copia(actor.system),
    img: actor.img,
    items: actor.items.contents.map((i) => ({ _id: i.id, name: i.name, type: i.type, img: i.img, system: copia(i.system), labels: copia(i.labels),
      // l'oggetto che l'ha concesso (avanzamento di dnd5e): «idOggetto.idAvanzamento»
      origine: i.flags?.dnd5e?.advancementOrigin?.split(".")[0] ?? null })),
  };
  if (game.system.id === "dnd5e" && actor.type === "character") vista.competenze = await competenzeDi(actor);
  // i PG portano chi li possiede: il portale mostra a ogni giocatrice solo i suoi
  if (actor.type === "character") {
    const utenti = game.users.contents.map((u) => ({ id: u.id, nome: u.name, isGM: u.isGM }));
    vista.proprietari = proprietariDi(actor.ownership, utenti);
  }
  // incontri di dnd5e: i membri con nome, GS e PE (copie nel mondo o voci di compendio)
  if (game.system.id === "dnd5e" && actor.type === "encounter") {
    vista.membri = [];
    for (const m of elenco(actor.system.members)) {
      let doc = null;
      try { doc = await fromUuid(m.uuid); } catch { /* resta senza nome: il traduttore avvisa */ }
      const cr = doc?.system?.details?.cr ?? null;
      vista.membri.push({
        uuid: m.uuid,
        foundryId: doc?.id ?? null,
        nome: doc?.name ?? null,
        quantita: Number(m.quantity?.value ?? 1) || 1,
        gs: cr,
        pe: doc?.system?.details?.xp?.value ?? (cr != null ? CONFIG.DND5E?.CR_EXP_LEVELS?.[cr] ?? null : null),
      });
    }
  }
  // ambienti di daggerheart: gli avversari possibili coi nomi
  if (game.system.id === "daggerheart" && actor.type === "environment") {
    const gruppi = elenco(actor.system.potentialAdversaries);
    const uuid = gruppi.flatMap((g) => elenco(g?.adversaries));
    vista.avversariPossibili = (await Promise.all(uuid.map(nomeDa))).filter(Boolean);
  }
  return vista;
}

/**
 * Competenze in armi e armature e padronanze scelte di un PG dnd5e, coi nomi di Foundry. La proprietà di padronanza
 * (Vessare, Rovesciare…) si legge dall'arma che il PG ha, altrimenti da quella base nel compendio.
 */
export async function competenzeDi(actor) {
  const tratti = actor.system?.traits ?? {};
  const nome = (chiave, trait) => dnd5e.documents.Trait.keyLabel(chiave, { trait }) || chiave;
  const lista = (p, trait) => [...elenco(p?.value).map((k) => nome(k, trait)), ...String(p?.custom ?? "").split(";").map((x) => x.trim()).filter(Boolean)];
  const padronanze = [];
  for (const id of elenco(tratti.weaponProf?.mastery?.value)) {
    let arma = elenco(actor.items.contents).find((i) => i.type === "weapon" && i.system.type?.baseItem === id);
    if (!arma) {
      try { arma = await fromUuid(CONFIG.DND5E.weaponIds?.[id]); } catch { arma = null; }
    }
    const proprieta = arma?.system?.mastery ?? null;
    padronanze.push({
      nome: nome(id, "weapon"),
      proprieta,
      etichetta: proprieta ? game.i18n.localize(CONFIG.DND5E.weaponMasteries?.[proprieta]?.label ?? proprieta) : null,
    });
  }
  return { armi: lista(tratti.weaponProf, "weapon"), armature: lista(tratti.armorProf, "armor"), padronanze };
}

/** Nome, immagine e cartella: uguali per ogni sistema. */
export function intestazione(actor) {
  const finta = !actor.img || actor.img.includes("mystery-man");
  return {
    foundryId: actor.id,
    nome: actor.name,
    immagine: assoluto(finta ? actor.prototypeToken?.texture?.src : actor.img),
    cartella: actor.folder?.name ?? null,
  };
}

/** Le etichette tradotte che servono ai traduttori. */
export function contesto() {
  const etichette = (cfg) => Object.fromEntries(Object.entries(cfg ?? {}).map(([k, v]) => [k, game.i18n.localize(typeof v === "string" ? v : v?.label ?? k)]));
  if (game.system.id === "dnd5e") return { taglie: etichette(CONFIG.DND5E?.actorSizes), tipiCreatura: etichette(CONFIG.DND5E?.creatureTypes) };
  return {};
}
