/**
 * Class features that change which spells a character chooses, or how many (dnd5e 2024).
 *
 * dnd5e has no "choose spells" step for classes: its data carries cantrips known and prepared spells (which the window
 * reads from the class, effects included) and the spells it grants by itself. What is left is only in the features'
 * text, so it is written here, once, by feature identifier. `tools/controlla-incantesimi.mjs` reads the manual and
 * reports every feature that talks about choosing spells and is in neither table below.
 *
 * SPELL_FEATURES
 *   cls      the class whose window shows it
 *   savant   the school of the free spells it adds to the wizard's book
 *   lists    with `extend`: class lists added to the class's own, for prepared spells
 *   slots    a separate set of picks, outside the class's numbers: always prepared, chosen in their own tab.
 *            (level) => [{ count, min, max, ritual }], levels from `min` to `max` ("castable" = highest slot)
 *   free     cast once per long rest without a slot
 *   needs    only when the character has this cantrip from somewhere else
 *   sets     the lists are alternatives: one is chosen, with all its spells (the druid's land)
 *   adopts   spells already on the sheet that belong to it, even if added by hand
 */
export const ALL_LISTS = ["bard", "cleric", "druid", "paladin", "ranger", "sorcerer", "warlock", "wizard"];

export const SPELL_FEATURES = {
  "abjuration-savant": { cls: "wizard", savant: "abj" },
  "divination-savant": { cls: "wizard", savant: "div" },
  "evocation-savant": { cls: "wizard", savant: "evo" },
  "illusion-savant": { cls: "wizard", savant: "ill" },
  "improved-illusions": {
    cls: "wizard", lists: ["wizard"], needs: "minor-illusion",
    slots: () => [{ count: 1, min: 0, max: 0 }]
  },
  "magical-secrets": { cls: "bard", extend: true, lists: ["cleric", "druid", "wizard"] },
  "magical-discoveries": {
    cls: "bard", lists: ["cleric", "druid", "wizard"],
    slots: () => [{ count: 2, min: 0, max: "castable" }]
  },
  "pact-of-the-tome": {
    cls: "warlock", lists: ALL_LISTS,
    slots: () => [{ count: 3, min: 0, max: 0 }, { count: 2, min: 1, max: 1, ritual: true }]
  },
  "mystic-arcanum": {
    cls: "warlock", lists: ["warlock"], free: true, adopts: spell => spell.system.level >= 6,
    slots: level => [[11, 6], [13, 7], [15, 8], [17, 9]].filter(([from]) => level >= from)
      .map(([, spell]) => ({ count: 1, min: spell, max: spell }))
  },
  // dnd5e registers the four lists but no advancement grants them. Each has one cantrip and one spell per level, 1 to 5.
  "circle-of-the-land-spells": {
    cls: "druid", sets: true, lists: ["subclass:land-arid", "subclass:land-polar", "subclass:land-temperate", "subclass:land-tropical"],
    slots: (level, castable) => [{ count: Math.min(5, castable) + 1, min: 0, max: Math.min(5, castable) }]
  }
};

/** Read and left alone: why the window has nothing to do for them. */
export const NOTHING_TO_CHOOSE = {
  "the class data already has the number (scale value or active effect)": [
    "spellcasting", "pact-magic", "divine-order", "divine-order-thaumaturge", "primal-order", "primal-order-magician"
  ],
  "dnd5e grants the spells, or asks for them in its own level up": [
    "animal-speaker", "beguiling-magic", "mantle-of-majesty", "words-of-creation", "life-domain-spells", "light-domain-spells",
    "trickery-domain-spells", "war-domain-spells", "druidic", "circle-of-the-moon-spells",
    "circle-of-the-sea-spells", "telekinetic-master", "pact-of-the-chain", "manipulate-elements", "shadow-arts",
    "oath-of-the-ancients-spells", "oath-of-devotion-spells", "oath-of-glory-spells", "oath-of-vengeance-spells",
    "faithful-steed", "paladins-smite", "favored-enemy", "fey-wanderer-spells", "gloom-stalker-spells", "draconic-spells",
    "psionic-spells", "clockwork-spells", "archfey-spells", "fiend-spells", "celestial-spells", "great-old-one-spells",
    "contact-patron", "eldritch-hex", "phantasmal-creatures", "spell-breaker", "blessed-warrior", "druidic-warrior",
    "fey-touched", "magic-initiate", "ritual-caster", "shadow-touched", "telepathic",
    "fiendish-legacy", "fiendish-legacy-abyssal", "fiendish-legacy-chthonic", "fiendish-legacy-infernal",
    "elven-lineage", "elven-lineage-drow", "elven-lineage-high-elf", "elven-lineage-wood-elf",
    "gnomish-lineage-forest", "gnomish-lineage-rock", "light-bearer", "otherworldly-presence"
  ],
  "its cantrip is added by hand: HAND_ADDED keeps it out of the class's numbers": ["telekinetic"],
  "it marks or uses spells the character already has": [
    "spell-mastery", "signature-spells", "memorize-spell", "ritual-adept", "arcane-recovery", "natural-recovery",
    "agonizing-blast", "eldritch-spear", "repelling-blast"
  ],
  "it only changes how spells are cast": [
    "blessed-strikes", "blessed-strikes-potent-spellcasting", "improved-blessed-strikes", "elemental-fury",
    "elemental-fury-potent-spellcasting", "improved-elemental-fury", "extra-attack", "war-magic", "martial-training",
    "divine-intervention", "greater-divine-intervention", "wild-companion", "spell-thief", "use-magic-device",
    "clockwork-cavalcade", "elemental-affinity", "psionic-sorcery", "tamed-surge", "radiant-soul", "arcane-ward",
    "empowered-evocation", "potent-cantrip", "sculpt-spells", "careful-spell", "natures-ward"
  ]
};

/** Feats whose spell dnd5e does not grant: whoever adds it by hand gets a copy tagged with the class. */
export const HAND_ADDED = { telekinetic: "mage-hand" };

const feature = (actor, id) => [...actor.items].find(i => i.type === "feat" && i.system?.identifier === id);

/** The features of SPELL_FEATURES the actor has for one class: [{ id, item, rule }]. */
export function spellFeatures(actor, cls) {
  return Object.entries(SPELL_FEATURES)
    .filter(([, rule]) => rule.cls === cls)
    .map(([id, rule]) => ({ id, rule, item: feature(actor, id) }))
    .filter(f => f.item && (!f.rule.needs || knowsOnItsOwn(actor, f.rule.needs)));
}

/**
 * A cantrip the character already knew: picked by hand, or given by the species or a feat. Not the copy the subclass
 * itself grants (that is the one the feature speaks of), nor one a magic item casts.
 */
const knowsOnItsOwn = (actor, id) => [...actor.items].some(i => {
  if (i.type !== "spell" || i.system?.identifier !== id || i.flags?.dnd5e?.cachedFor) return false;
  const origin = i.flags?.dnd5e?.advancementOrigin;
  if (!origin) return true;
  const giver = [...actor.items].find(g => g.id === origin.split(".")[0]);
  return !!giver && giver.type !== "subclass";
});

/** Separate picks of a class: [{ id, name, lists, free, sets, adopts, slots }], with real numbers in the slots. */
export function spellPools(actor, cls, level, castable) {
  return spellFeatures(actor, cls).filter(f => f.rule.slots).map(({ id, rule, item }) => ({
    id, name: item.name, lists: rule.lists, free: !!rule.free, sets: !!rule.sets, adopts: rule.adopts,
    slots: rule.slots(level, castable).map(s => ({ ...s, max: s.max === "castable" ? castable : s.max }))
  }));
}

/** The slot of a pool a spell can go in, or -1. */
export function slotFor(pool, level, ritual) {
  return pool.slots.findIndex(s => level >= s.min && level <= s.max && (!s.ritual || ritual));
}

/** The pool a spell on the sheet belongs to: marked by this window, or by its source, or adopted. */
export function poolOf(pools, spell, moduleId) {
  const mark = spell.flags?.[moduleId]?.pool;
  return pools.find(p => p.id === mark)
    ?? pools.find(p => spell.system.sourceItem === `feat:${p.id}` && !spell.flags?.dnd5e?.cachedFor)
    ?? (mark ? null : pools.find(p => p.adopts?.(spell) && !spell.flags?.dnd5e?.cachedFor && !spell.flags?.dnd5e?.advancementOrigin
      && (!spell.system.sourceItem || spell.system.sourceItem === `class:${SPELL_FEATURES[p.id].cls}`))) ?? null;
}

/** A pool's spell added by hand: not always prepared, or without the free cast it should have. */
export function needsFix(pool, spell) {
  const { method, prepared, uses } = spell.system;
  return pool.free ? !(uses?.max && ["innate", "atwill"].includes(method)) : prepared !== 2;
}

/**
 * A pool's spell as dnd5e would grant it: always prepared, tied to the class (its ability), and for a free one its use
 * per long rest, as `SpellConfigurationData#applySpellChanges` does for a spell with uses and no slots.
 */
export function asPoolSpell(data, pool, { cls, method, moduleId }) {
  Object.assign(data.system, { method: pool.free ? "innate" : method, prepared: 2, sourceItem: `class:${cls}` });
  data.flags = { ...data.flags, [moduleId]: { ...data.flags?.[moduleId], pool: pool.id } };
  if (pool.free) {
    data.system.uses = { ...data.system.uses, max: "1", spent: 0, recovery: [{ period: "lr", type: "recoverAll" }] };
    for (const activity of Object.values(data.system.activities ?? {})) {
      if (!activity.consumption?.spellSlot || activity.consumption.targets?.some(x => x.type === "itemUses")) continue;
      activity.consumption.targets = [...(activity.consumption.targets ?? []), { type: "itemUses", target: "", value: "1" }];
    }
  }
  return data;
}

/** Over the limit because of what was just picked: a sheet that was already over must not lock the window. */
export const newlyOver = (now, max, before) => max != null && now > max && now > before;
