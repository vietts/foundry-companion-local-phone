/**
 * I titoli degli avanzamenti nei compendi PHB 2024 di Faglia sono in inglese (i nomi delle cose no).
 * Dizionario esatto: un titolo che non c'e' resta com'e'.
 */
const DIZIONARIO = {
  "Class Features": "Privilegi di classe",
  "Fighting Style": "Stile di combattimento",
  "Psionic Energy Die": "Dado di energia psionica",
  "Aura Distance": "Raggio dell'aura",
  "Sneak Attack": "Attacco furtivo",
  "Max Prepared Spells": "Incantesimi preparati",
  "Eldritch Invocations": "Suppliche occulte",
  "Eldritch Invocations Known": "Suppliche conosciute",
  "Max Pact Magic Spells": "Incantesimi del patto preparati",
  "Archfey Spells": "Incantesimi del Signore Fatato",
  "Ability Score Improvement": "Aumento dei punteggi",
  "Weapon Mastery": "Maestria nelle armi",
  "Cantrips Known": "Trucchetti conosciuti",
  "Rage Damage": "Danni dell'ira",
  "Rages": "Ire",
  "Martial Arts": "Arti marziali",
  "Focus Points": "Punti concentrazione",
  "Channel Divinity": "Incanalare divinità",
  "Wild Shape": "Forma selvatica",
  "Sorcery Points": "Punti stregoneria",
  "Bardic Die": "Dado bardico",
  "Expertise": "Competenza esperta",
  "Hit Points": "Punti ferita",
  "Subclass": "Sottoclasse"
};

export const titoloItaliano = titolo => DIZIONARIO[titolo] ?? titolo ?? "";
