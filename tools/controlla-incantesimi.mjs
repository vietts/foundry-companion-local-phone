#!/usr/bin/env node
// Legge i privilegi e i talenti del manuale e segnala quelli che parlano di scegliere incantesimi e non sono in
// scripts/app/spell-rules.mjs: né tra quelli gestiti, né tra quelli letti e lasciati stare. Da lanciare quando si
// aggiungono classi, talenti o manuali.
//
//   node tools/controlla-incantesimi.mjs [cartella]     esce con 1 se manca qualcosa
//   PACCHETTI=~/foundry-migration/faglia-it/build/packs  la cartella dei pacchetti in JSON
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { NOTHING_TO_CHOOSE, SPELL_FEATURES } from "../scripts/app/spell-rules.mjs";

export const CARTELLA = (process.env.PACCHETTI ?? "~/foundry-migration/faglia-it/build/packs").replace(/^~(?=\/)/, homedir());

const PARLA = new RegExp([
  "trucchett", "libro degli incantesimi", "list[ae] d[^.]{0,30}incantesim",
  "(?:scegli|scelt|appren|impar|conosc|aggiung)[^.]{0,80}incantesim",
  "incantesim[^.]{0,60}(?:a scelta|sempre (?:considerat|preparat))",
  "cantrip", "spellbook", "spell list", "(?:choose|learn|know|add)[^.]{0,80}spell", "spells?[^.]{0,60}always[^.]{0,20}prepared"
].join("|"), "i");

const testo = html => String(html ?? "").replace(/<[^>]+>|@UUID\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();

export function daClassificare(cartella = CARTELLA) {
  const noti = new Set([...Object.keys(SPELL_FEATURES), ...Object.values(NOTHING_TO_CHOOSE).flat()]);
  const mancano = new Map();
  let letti = 0;
  for (const file of readdirSync(cartella).filter(f => /^(classes|feats|origins).*\.json$/.test(f))) {
    for (const doc of Object.values(JSON.parse(readFileSync(join(cartella, file), "utf8")))) {
      if (doc?.type !== "feat" || !doc.system) continue;
      letti++;
      const descrizione = testo(doc.system.description?.value);
      const trovato = PARLA.exec(descrizione);
      if (!trovato || noti.has(doc.system.identifier)) continue;
      mancano.set(doc.system.identifier, `${doc.name.trim()}: …${descrizione.slice(Math.max(0, trovato.index - 60), trovato.index + 120)}…`);
    }
  }
  return { letti, mancano };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cartella = process.argv[2] ?? CARTELLA;
  if (!existsSync(cartella)) {
    console.error(`Non trovo i pacchetti in ${cartella}`);
    process.exit(2);
  }
  const { letti, mancano } = daClassificare(cartella);
  for (const [id, frase] of mancano) console.log(`${id}\n  ${frase}`);
  console.log(`${letti} privilegi e talenti letti, ${mancano.size} da classificare in scripts/app/spell-rules.mjs`);
  process.exit(mancano.size ? 1 : 0);
}
