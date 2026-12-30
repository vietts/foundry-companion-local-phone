/**
 * Dall'attore Daggerheart al disegno giocabile: i dati li legge il codice del modulo ponte, i comandi li da'
 * l'adattatore del companion (le stesse righe delle tab Azioni e Oggetti). Uguale per la finestra e per il telefono.
 */
import { soloCosto, spendeSenzaTiri } from "../dal-vivo.mjs";
import { SETTINGS } from "../../constants.mjs";
import { getSetting } from "../../settings.mjs";
import { vistaDi } from "../ponte/vista.mjs";
import { lettore } from "../ponte/comune.mjs";
import { schedaDaggerheart } from "../ponte/scheda-daggerheart.mjs";
import { comandiDaRighe, conArmatura, conElimina, disegnoDh, idsDi } from "./disegno.mjs";

/** Un percorso di Foundry → URL; i percorsi relativi del mondo passano dal prefisso di Foundry. */
const url = p => (!p ? null : /^(https?:|data:|blob:|\/)/.test(p) ? p : foundry.utils.getRoute(p));

/** L'illustrazione di una carta, nella cartella scelta dal master (vuota: le carte sono il loro testo). */
export function arte(file) {
  const cartella = String(getSetting(SETTINGS.CARD_ART) || "").replace(/\/+$/, "");
  return cartella ? url(`${cartella}/${file}`) : null;
}

/** L'albero da montare per questo attore (vedi disegnoDh). */
export async function preparaDisegno(actor, adapter, { mio = actor.isOwner, dadi = true, fissato = null, testiElimina = null } = {}) {
  const t = k => game.i18n.localize(k);
  const vista = await vistaDi(actor);
  vista.items = vista.items.filter(i => i.type !== "feature" || adapter.isAvailable(actor, actor.items.get(i._id)));
  const s = actor.system;
  const elenchi = mio ? [await adapter.prepareActions(actor), await adapter.prepareInventory(actor)] : [];
  if (!dadi) for (const r of elenchi.flatMap(e => e.groups.flatMap(g => g.items))) if (r.action === "useItem") {
    r.spende = spendeSenzaTiri(actor, r);
    const item = actor.items.get(String(r.id).split(".")[0]);
    const id = r.data?.["action-id"];
    const azione = id === "attack" ? item?.system.attack : id ? item?.system.actions?.get(id) : Array.from(item?.system.actionsList ?? [])[0];
    if (r.spende && soloCosto(azione)) r.actionLabel = t("FCP.DH.Segna");
  }
  const azioni = [];
  if (mio) {
    if (s.needsCharacterSetup) azioni.push({ sopra: true, testo: t("FCP.DH.Setup"), dati: { "data-action": "charSetup" } });
    else {
      const livello = s.levelData?.level?.current ?? 1;
      azioni.push({ testo: game.i18n.format("FCP.D5.LevelUp", { n: livello + 1 }), dati: { "data-action": "levelUp" } });
    }
    azioni.push({ testo: t("FCP.Rest.Short"), dati: { "data-action": "rest", "data-kind": "short" } },
      { testo: t("FCP.Rest.Long"), dati: { "data-action": "rest", "data-kind": "long" } });
    if (s.deathMoveViable) azioni.push({ testo: t("FCP.DH.DeathMove"), dati: { "data-action": "rest", "data-kind": "deathMove" } });
  }
  return disegnoDh(conArmatura(schedaDaggerheart(vista, lettore(vista, [], actor.name)), s.armorScore), {
    ids: idsDi(vista.items),
    img: url,
    arte,
    origini: Object.fromEntries(actor.items.filter(i => i.type === "domainCard").map(i => [i.name, i._stats?.compendiumSource])),
    mio, dadi, fissato, t, azioni,
    esperienze: Object.entries(s.experiences ?? {}).filter(([, e]) => e?.name).map(([id, e]) => ({ id, nome: e.name })),
    scelte: adapter.selectedExperiences,
    comandi: mio && testiElimina ? conElimina(comandiDaRighe(elenchi, { dadi }), vista.items, testiElimina) : comandiDaRighe(elenchi, { dadi }),
    condizioni: mio ? adapter.conditions(actor) : [],
    effetti: actor.effects.filter(e => e.name && !e.disabled && !e.isSuppressed && !e.statuses?.size).map(e => e.name)
  });
}

