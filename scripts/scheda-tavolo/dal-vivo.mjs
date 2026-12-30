/**
 * Tavoli dal vivo (dadi veri, niente chat) o online. La regola e' quella del telefono: la scelta del dispositivo,
 * poi le impostazioni. Dal vivo la Scheda del tavolo non tira: spende slot e usi in silenzio.
 */
import { MODULE_ID, SETTINGS } from "../constants.mjs";

const impostazione = chiave => game.settings.get(MODULE_ID, chiave);

export function dadiAccesi(leggi = impostazione) {
  const scelta = leggi(SETTINGS.DICE_CHOICE);
  if (scelta === "on" || scelta === "off") return scelta === "on";
  return !!leggi(SETTINGS.DIGITAL_DICE) || !!leggi(SETTINGS.DICE_ALL);
}

/** L'oggetto, a usarlo, consuma qualcosa o accende una concentrazione? Se no, dal vivo il bottone non serve. */
export function daSpendere(item) {
  const attivita = Array.from(item.system.activities?.values?.() ?? []);
  if (!attivita.length) return false;
  if (item.type === "spell" && item.system.level > 0) return true;
  if (item.system.uses?.max) return true;
  return attivita.some(a => a.consumption?.targets?.length || a.uses?.max || a.duration?.concentration);
}

/** `use` di un oggetto o di un'attivita' di dnd5e: resta la finestra delle scelte (lo slot), il resto tace. */
export function usaZitto(doc, event) {
  return doc.use({ event, subsequentActions: false, create: { measuredTemplate: false } }, {}, { create: false });
}

/** Una riga di Daggerheart che dal vivo serve ancora: costa qualcosa (anche se poi si tira) o trasforma. */
export function spendeSenzaTiri(actor, riga) {
  const item = actor.items.get(String(riga.id ?? "").split(".")[0]);
  const actionId = riga.data?.actionId ?? riga.data?.["action-id"];
  if (actionId === "unarmed") return false;
  const sole = Array.from(item?.system.actionsList ?? []);
  const azione = actionId === "attack" ? item?.system.attack
    : actionId ? item?.system.actions?.get(actionId) : sole.length === 1 ? sole[0] : null;
  return !!(azione && (azione.cost?.length || azione.uses?.max || azione.type === "beastform"));
}

/** L'azione tira, ferisce o cura: al tavolo dal vivo lo si fa coi dadi, qui si segna solo quello che costa. */
export function soloCosto(azione) {
  return !!(azione?.roll?.type || azione?.damage?.main || Object.keys(azione?.damage?.resources ?? {}).length);
}

/** Spende costi e usi con le regole di Daggerheart, senza tiro e senza chat. False se non bastano. */
export async function segnaCosto(azione) {
  const config = await azione.prepareConfig({});
  if (!config || !config.testSufficientResources() || !config.testSufficientUses()) return false;
  if (config.uses) config.uses.enabled = true;
  // Anche i costi «solo se riesce»: chi tocca il bottone ha gia' tirato.
  await config.spendResources({ alwaysConsume: true });
  return true;
}
