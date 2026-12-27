// COPIA di foundry-ponte-dashboard/scripts/scheda-daggerheart.mjs (origin/main): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
/** La scheda completa di un PG Daggerheart (vedi scheda-comune.mjs). Puro. */
import { elenco, maiuscola } from "./comune.mjs";
import { GITTATA, NOMI_TRATTI, TRATTI_PG, danno } from "./daggerheart-base.mjs";
import { monete, schedaComune, testoDi, usiDi, voceInventario } from "./scheda-comune.mjs";

const INVENTARIO = new Set(["loot", "consumable", "armor"]);
const MONETE = ["coins", "handfuls", "bags", "chests"];

const risorsa = (r) => ({ valore: r?.value ?? null, max: r?.max ?? null });
const nomi = (oggetti, tipo) => oggetti.filter((o) => o.type === tipo).map((o) => o.name).join(" / ") || null;

/** Chi ha dato una capacità: l'oggetto con l'id del `granter`, altrimenti il primo del suo tipo. */
function fonte(o, oggetti) {
  const g = o.system?.granter;
  if (!g) return null;
  const da = oggetti.find((x) => x._id === g.id) ?? oggetti.find((x) => x.type === g.type);
  return da?.name ?? null;
}

function arma(o, l, nomePg) {
  const att = o.system?.attack ?? {};
  return {
    nome: o.name,
    icona: o.img || null,
    slot: o.system?.secondary ? "secondaria" : "primaria",
    tratto: att.roll?.trait ?? null,
    gittata: GITTATA[att.range] ?? maiuscola(att.range ?? ""),
    danno: att.damage ? danno(att, l, o.name) : "",
    testo: testoDi(o, nomePg),
  };
}

export function schedaDaggerheart(vista, l) {
  const s = vista.system ?? {};
  const oggetti = elenco(vista.items);
  const nomePg = vista.name;
  const armatura = oggetti.find((o) => o.type === "armor" && o.system?.equipped) ?? oggetti.find((o) => o.type === "armor");
  // armorScore.max è il punteggio (armatura, scudi, effetti), .value le caselle GIÀ SEGNATE; nelle versioni vecchie era un numero
  const totale = typeof s.armorScore === "object" ? s.armorScore : null;
  const punteggio = totale ? totale.max ?? null : s.armorScore ?? null;

  return {
    ...schedaComune(vista, "daggerheart", {
      livello: l.forse(["system.levelData.level.current", "system.level"]),
      classe: nomi(oggetti, "class"),
      sottoclasse: nomi(oggetti, "subclass"),
      stirpe: nomi(oggetti, "ancestry"),
      origine: nomi(oggetti, "community"),
      denaro: monete(s.gold, MONETE),
      inventario: oggetti.filter((o) => INVENTARIO.has(o.type)).map((o) => voceInventario(o, nomePg)),
      capacita: oggetti
        .filter((o) => o.type === "feature")
        .map((o) => ({ nome: o.name, icona: o.img || null, fonte: fonte(o, oggetti), testo: testoDi(o, nomePg), usi: usiDi(o) })),
    }),
    dh: {
      tratti: TRATTI_PG.map((id) => ({ id, nome: NOMI_TRATTI[id], valore: s.traits?.[id]?.value ?? null })),
      evasione: s.evasion ?? null,
      armatura: {
        punteggio: punteggio ?? armatura?.system?.armor?.max ?? null,
        segnati: totale?.value ?? armatura?.system?.armor?.current ?? 0,
        max: totale?.max ?? armatura?.system?.armor?.max ?? punteggio ?? null,
      },
      soglie: { maggiore: s.damageThresholds?.major ?? null, grave: s.damageThresholds?.severe ?? null },
      pf: risorsa(s.resources?.hitPoints),
      stress: risorsa(s.resources?.stress),
      speranza: risorsa(s.resources?.hope),
      competenza: s.proficiency ?? null,
      esperienze: elenco(s.experiences).filter((e) => e?.name).map((e) => ({ nome: e.name, valore: Number(e.value ?? 0) })),
      armi: oggetti.filter((o) => o.type === "weapon").map((o) => arma(o, l, nomePg)),
      carte: oggetti
        .filter((o) => o.type === "domainCard")
        .map((o) => ({
          nome: o.name,
          icona: o.img || null,
          dominio: o.system?.domain ?? null,
          livello: o.system?.level ?? null,
          richiamo: o.system?.recallCost ?? null,
          tipo: o.system?.type ?? null,
          testo: testoDi(o, nomePg),
          nelVault: Boolean(o.system?.inVault),
        })),
    },
  };
}
