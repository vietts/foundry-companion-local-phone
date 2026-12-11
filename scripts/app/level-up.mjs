import { usaGuidato } from "../level-up-guidato/guida.mjs";

/**
 * Level up of a dnd5e class, shared by the phone (systems/dnd5e.mjs) and the table sheet (scheda-tavolo/).
 * Same path as the level selector on the desktop sheet: the system's advancement window walks through hit points,
 * features, subclass and ASI, and nothing changes until its last step. Without advancements it just adds the level.
 * When it ends on a caster class, spell-step.mjs opens the class spells window by itself.
 */
export async function levelUpClass(actor, classId) {
  const cls = actor.items.get(classId);
  if (cls?.type !== "class") return false;
  if (!game.settings.get("dnd5e", "disableAdvancements")) {
    const manager = dnd5e.applications.advancement.AdvancementManager.forLevelChange(actor, classId, 1);
    if (!manager.steps.length) return cls.update({ "system.levels": cls.system.levels + 1 });
    // Per i PG con la Scheda del tavolo il wizard diventa il level up guidato (level-up-guidato/guida.mjs).
    manager.fsGuidato = usaGuidato(actor);
    return manager.render({ force: true });
  }
  return cls.update({ "system.levels": cls.system.levels + 1 });
}

/** The classes that can still go up a level (none at the level cap; summons and NPCs have no classes). */
export function classesToLevel(actor) {
  if (actor?.type !== "character") return [];
  const cap = CONFIG.DND5E.maxLevel ?? 20;
  if ((actor.system.details?.level ?? 0) >= cap) return [];
  return Object.values(actor.classes ?? {});
}
