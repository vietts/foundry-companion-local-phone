import { nelLoadout } from "./loadout.mjs";

/**
 * Il ponte col sistema: chi prepara i dati del livello e chi li salva resta Daggerheart (DhLevelup, Actor#levelUp).
 *
 * Due trappole del sistema che qui si evitano:
 *  - la sua finestra scrive `levelData.level.changed` appena si apre: chiusa a meta', il PG resta «in salita». Qui sulla
 *    scheda non si scrive niente fino alla conferma;
 *  - Actor#levelUp crea esperienze, carte e livello uno alla volta: se si ferma a meta' restano pezzi orfani. Qui si
 *    controlla tutto prima, e se qualcosa va storto si toglie quello che ha creato.
 */

const classeFinestra = () => game.system.api?.applications?.levelup?.CharacterLevelup;

export const livelloMassimo = tiers => Math.max(...Object.values(tiers).map(t => t.levels.end));

/** Perche' questo PG non puo' salire da qui: una chiave di FCP.DHLU.No, o null. */
export function impedimento(actor) {
  const s = actor.system;
  if (!classeFinestra()) return "Sistema";
  if (!s.class?.value || !s.class?.subclass) return "Classe";
  if ((s.levelData?.level?.current ?? 1) >= livelloMassimo(s.levelupTiers.tiers)) return "Massimo";
  return null;
}

/**
 * I dati del livello dopo, fatti dal sistema stesso: la sua finestra, mai aperta, su una copia dell'attore che dice gia'
 * «livello + 1». @returns {{ dati: object, Modello: Function }}
 */
export function prepara(actor) {
  const Finestra = classeFinestra();
  const levelData = actor.system.levelData.toObject();
  levelData.level.changed = levelData.level.current + 1;
  const app = new Finestra({ name: actor.name, system: { levelupTiers: actor.system.levelupTiers, levelData } });
  return { dati: app.levelup.toObject(), Modello: app.levelup.constructor };
}

const foto = actor => ({
  oggetti: new Set(actor.items.map(i => i.id)),
  esperienze: new Set(Object.keys(actor._source.system.experiences ?? {})),
  sottoclasse: actor.system.class?.subclass,
  grado: actor.system.class?.subclass?.system.featureState,
  changed: actor.system.levelData.level.changed
});

/** Toglie quello che un salvataggio interrotto ha lasciato: solo oggetti ed esperienze nati dopo la foto. */
async function ripulisci(actor, prima) {
  const nuovi = actor.items.filter(i => !prima.oggetti.has(i.id)).map(i => i.id);
  if (nuovi.length) await actor.deleteEmbeddedDocuments("Item", nuovi);
  if (prima.sottoclasse && prima.sottoclasse.system.featureState !== prima.grado) await prima.sottoclasse.update({ "system.featureState": prima.grado });
  const update = { "system.levelData.level.changed": prima.changed };
  for (const id of Object.keys(actor._source.system.experiences ?? {})) {
    if (!prima.esperienze.has(id)) update[`system.experiences.${id}`] = globalThis._del ?? new foundry.data.operators.ForcedDeletion();
  }
  await actor.update(update);
}

const errore = chiave => Object.assign(new Error(game.i18n.localize(`FCP.DHLU.No.${chiave}`)), { previsto: true });

/** Salva il livello con Actor#levelUp del sistema. Se fallisce la scheda torna com'era e l'errore risale. */
export async function salva(actor, dati, Modello) {
  const n = dati.currentLevel;
  // Un altro schermo (il telefono e il computer insieme, o il master) puo' aver gia' fatto salire il PG.
  if (actor.system.levelData.level.current !== n - 1) throw errore("Cambiato");
  const modello = new Modello(dati);
  if (!modello.currentLevelFinished) throw errore("Incompleto");
  const livello = modello.levels[n].toObject();
  const carte = [...Object.values(livello.achievements.domainCards).map(c => c.uuid), ...Object.values(livello.choices.domainCard ?? {}).flatMap(s => s.data)];
  if (new Set(carte).size !== carte.length) throw errore("Incompleto");
  if ((await Promise.all(carte.map(u => fromUuid(u)))).some(c => c?.type !== "domainCard")) throw errore("Carta");

  const prima = foto(actor);
  try {
    if (prima.changed !== n) await actor.updateLevel(n);
    await actor.levelUp({ [n]: livello });
    if (actor.system.levelData.level.current !== n) throw errore("NonSalvato");
  } catch (err) {
    // Salvato lo stesso (l'errore e' venuto dopo, dalla finestra del compagno animale): non si tocca niente.
    if (actor.system.levelData.level.current === n) return void console.error("foundry-companion-local-phone | dopo il livello", err);
    await ripulisci(actor, prima);
    throw err;
  }
  // Il livello e' salvato: se questo non riesce le carte restano nel Vault, da spostare a mano.
  await nelLoadout(actor, prima.oggetti).catch(err => console.error("foundry-companion-local-phone | carte nel loadout", err));
}
