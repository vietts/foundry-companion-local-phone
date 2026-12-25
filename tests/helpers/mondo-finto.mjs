// Un piccolo mondo dnd5e per il Foundry finto: un master, due giocatori, due PG, due PNG, una nota, tre compendi.
import { documento, compendio } from "./foundry-finto.mjs";

/** Lo stat block come lo prepara dnd5e per `@Embed[... statblock]` (regole 2024), ridotto al goblin. */
function contestoGoblin() {
  const car = (label, value, mod, save) => ({ label, value, mod, save: { value: save }, valid: true });
  return {
    rulesVersion: "2024",
    summary: { tag: "Folletto Piccolo (goblinoide), Caotico Neutrale" },
    definitions: {
      upper: [
        { label: "DND5E.AC", definitions: [15] },
        { label: "DND5E.Initiative", definitions: ["+2 (12)"] },
        { label: "DND5E.HP", definitions: [10, "(3d6)"] },
        { label: "DND5E.Speed", definitions: ["9 m"] }
      ],
      lower: [
        { label: "DND5E.Skills", definitions: ["Furtività +6"] },
        { label: "DND5E.Gear.Label", definitions: ["<a class=\"content-link\" data-uuid=\"Compendium.dnd.oggetti.Item.scimitarra\">Scimitarra</a>, Arco corto"], allowHTML: true },
        { label: "DND5E.Senses", definitions: ["Scurovisione 18 m; Percezione passiva 9"] },
        { label: "DND5E.Languages", definitions: ["Comune, Goblin"] },
        { label: "DND5E.AbbreviationCR", definitions: ["1/4 (PE 50; BC +2)"] }
      ]
    },
    abilityTables: [
      { abilities: [car("For", 8, -1, -1), car("Int", 10, 0, 0)] },
      { abilities: [car("Des", 15, 2, 2), car("Sag", 8, -1, -1)] },
      { abilities: [car("Cos", 10, 0, 0), car("Car", 8, -1, -1)] }
    ],
    actionSections: {
      action: {
        label: "Azioni",
        actions: [
          { name: "Scimitarra", openingTag: "<p>", description: "<em>Attacco in mischia:</em> +4, portata 1,5 m. <em>Colpito:</em> 5 (1d6 + 2) danni taglienti.</p>" },
          { name: "Arco corto", openingTag: "<p>", description: "<em>Attacco a distanza:</em> +4, gittata 24/96 m. <em>Colpito:</em> 5 (1d6 + 2) danni perforanti.</p>" }
        ]
      },
      bonus: {
        label: "Azioni bonus",
        actions: [{ name: "Fuga agile", openingTag: "<p>", description: "Il goblin effettua l'azione di Disimpegno o Nascondersi.</p>" }]
      }
    }
  };
}

export function mondoDnd() {
  const utenti = [
    documento("User", { id: "gm", name: "Master", isGM: true, role: 4, active: true, color: { css: "#1d5c63" }, character: null }),
    documento("User", { id: "anna", name: "Anna", isGM: false, role: 1, active: true, color: { css: "#a3302a" }, character: null }),
    documento("User", { id: "luca", name: "Luca", isGM: false, role: 1, active: false, color: { css: "#3f4f8f" }, character: null })
  ];
  const bestie = documento("Folder", { id: "bestie", name: "Bestie", type: "Actor", folder: null });
  const img = "icons/svg/mystery-man.svg";
  const attori = [
    documento("Actor", { id: "khari", name: "Khari", type: "character", img, ownership: { default: 0, anna: 3 }, system: {}, items: [] }),
    documento("Actor", { id: "mira", name: "Mira", type: "character", img, ownership: { default: 0, luca: 3 }, system: {}, items: [] }),
    documento("Actor", {
      id: "goblin", name: "Goblin", type: "npc", img,
      system: {
        details: { cr: 0.25, biography: { value: "<p>Piccoli, cattivi, numerosi. Vedi @UUID[Compendium.dnd.incantesimi.Item.dardo]{Dardo incantato}.</p>" } },
        attributes: { hp: { value: 7, max: 10, temp: 0 } },
        abilities: {},
        _prepareEmbedContext: async () => contestoGoblin()
      },
      items: [{ id: "dardo", name: "Dardo incantato", type: "spell", img, system: { level: 1, description: { value: "<p>Tre dardi di forza.</p>" } } }]
    }),
    documento("Actor", {
      id: "lupo", name: "Lupo", type: "npc", img, folder: bestie,
      system: { details: { cr: 0.25 }, attributes: { hp: { value: 11, max: 11 } } },
      items: [{ id: "morso", name: "Morso", type: "weapon", img, system: { description: { value: "<p>+4, 7 (2d4 + 2) danni perforanti.</p>" } } }]
    })
  ];
  utenti[1].character = attori[0];
  utenti[2].character = attori[1];

  const note = [documento("JournalEntry", {
    id: "imboscata", name: "Imboscata sulla strada",
    // In sola lettura: l'editor vero (ProseMirror) è di Foundry e ha i suoi test.
    pages: [{ id: "p1", name: "Scena", type: "text", sort: 1, canUserModify: () => false, text: { content: "<p>Quattro @UUID[Actor.goblin]{Goblin} dietro i cespugli.</p>" } }]
  })];

  const compendi = [
    compendio({ id: "dnd.mostri", label: "Mostri", documentName: "Actor", docs: [
      { id: "orco", name: "Orco", type: "npc", img, system: { details: { cr: 0.5 }, attributes: { hp: { value: 15, max: 15 } } }, items: [] }
    ] }),
    compendio({ id: "dnd.incantesimi", label: "Incantesimi", documentName: "Item", docs: [
      { id: "dardo", name: "Dardo incantato", type: "spell", img, labels: { level: "1° livello", school: "Invocazione", activation: "1 azione", range: "36 m", components: { vsm: "V, S" } },
        system: { level: 1, description: { value: "<p>Crei tre dardi luminosi di forza magica. Ogni dardo infligge 1d4 + 1 danni da forza.</p>" } } },
      { id: "palla", name: "Palla di fuoco", type: "spell", img, labels: { level: "3° livello", school: "Invocazione" },
        system: { level: 3, description: { value: "<p>8d6 danni da fuoco in una sfera di 6 metri.</p>" } } }
    ] }),
    compendio({ id: "dnd.regole", label: "Regole", documentName: "JournalEntry", docs: [
      { id: "condizioni", name: "Condizioni", pages: [
        { id: "a", name: "Accecato", type: "text", sort: 1, text: { content: "<p>Fallisce le prove che richiedono la vista.</p>" } },
        { id: "b", name: "Prono", type: "text", sort: 2, text: { content: "<p>Può solo strisciare.</p>" } }
      ] }
    ] })
  ];
  const playlist = [
    documento("Playlist", { id: "taverna", name: "Taverna", mode: 0, sounds: [
      { id: "liuto", name: "Liuto allegro" }, { id: "brusio", name: "Brusio di sala" }
    ] }),
    documento("Playlist", { id: "effetti", name: "Effetti", mode: -1, sounds: [
      { id: "tuono", name: "Tuono" }, { id: "porta", name: "Porta che cigola" }
    ] })
  ];
  return { sistema: "dnd5e", utenti, attori, cartelle: [bestie], note, compendi, playlist };
}
