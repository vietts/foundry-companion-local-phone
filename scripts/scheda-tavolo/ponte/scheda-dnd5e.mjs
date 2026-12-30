// COPIA di foundry-ponte-dashboard/scripts/scheda-dnd5e.mjs (HEAD): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
/** La scheda completa di un PG dnd5e (vedi scheda-comune.mjs). Puro. */
import { elenco, testoPiano } from "./comune.mjs";
import { CARATTERISTICHE, NOMI_CAR, velocita } from "./dnd5e-base.mjs";
import { cariche, ignoto, monete, schedaComune, testoDi, usiDi, voceInventario } from "./scheda-comune.mjs";

const INVENTARIO = new Set(["equipment", "loot", "consumable", "tool", "container", "backpack"]);
const MONETE = ["pp", "gp", "ep", "sp", "cp"];
const ABILITA = {
  acr: "Acrobazia", ani: "Addestrare animali", arc: "Arcano", ath: "Atletica", dec: "Inganno", his: "Storia",
  ins: "Intuizione", itm: "Intimidire", inv: "Indagare", med: "Medicina", nat: "Natura", prc: "Percezione",
  prf: "Intrattenere", per: "Persuasione", rel: "Religione", slt: "Rapidità di mano", ste: "Furtività", sur: "Sopravvivenza",
};
const COMPONENTI = [["vocal", "V"], ["somatic", "S"], ["material", "M"]];
const SCUOLE = { abj: "Abiurazione", con: "Evocazione", div: "Divinazione", enc: "Ammaliamento", evo: "Invocazione", ill: "Illusione", nec: "Necromanzia", trs: "Trasmutazione" };
const ATTIVAZIONE = { action: "Azione", bonus: "Azione bonus", reaction: "Reazione", minute: "minuti", hour: "ore", day: "giorni", special: "Speciale" };
const UNITA = { self: "Incantatore", touch: "Contatto", spec: "Speciale", any: "Illimitata", sight: "A vista" };
const DANNI = { acid: "acido", bludgeoning: "contundente", cold: "freddo", fire: "fuoco", force: "forza", lightning: "fulmine", necrotic: "necrotico", piercing: "perforante", poison: "veleno", psychic: "psichico", radiant: "radioso", slashing: "tagliente", thunder: "tuono", healing: "guarigione", temphp: "PF temporanei" };
const CAR_PIENE = { str: "Forza", dex: "Destrezza", con: "Costituzione", int: "Intelligenza", wis: "Saggezza", cha: "Carisma" };
const MONETE_IT = { pp: "mp", gp: "mo", ep: "me", sp: "ma", cp: "mr" };

/** I valori che le formule dei testi possono chiedere: livelli di classe, livello dell'oggetto, competenza. */
function valoriDi(vista, oggetto) {
  const classi = elenco(vista?.items).filter((o) => o.type === "class");
  const livelli = (c) => Number(c.system?.levels ?? 0);
  return (percorso) => {
    const m = /^classes\.([\w-]+)\.levels$/.exec(percorso);
    if (m) {
      const c = classi.find((c) => (c.system?.identifier ?? c.name?.toLowerCase()) === m[1]);
      return c ? livelli(c) : undefined;
    }
    if (percorso === "item.level") return oggetto?.system?.level != null ? Number(oggetto.system.level) : undefined;
    if (percorso === "details.level") return classi.length ? classi.reduce((t, c) => t + livelli(c), 0) : undefined;
    if (percorso === "prof" || percorso === "attributes.prof") return numero(vista?.system?.attributes?.prof) ?? undefined;
    return undefined;
  };
}

/** Una formula di Foundry calcolata coi valori noti; null se chiede altro o non è un conto semplice. */
function calcola(formula, valore) {
  let ignoto = false;
  const conto = formula.replace(/@([\w.-]+)/g, (_, p) => {
    const v = valore(p);
    if (v === undefined || Number.isNaN(v)) ignoto = true;
    return String(v);
  });
  if (ignoto || !/^[\d\s+\-*/().,]*$/.test(conto.replace(/\b(floor|ceil|round|min|max|abs)\b/g, ""))) return null;
  try {
    const r = Function(`"use strict";const{floor,ceil,round,min,max,abs}=Math;return (${conto});`)();
    return Number.isFinite(r) ? r : null;
  } catch {
    return null;
  }
}

const opzioni = (dentro) => Object.fromEntries([...dentro.matchAll(/(\w+)=(\S+)/g)].map((m) => [m[1], m[2]]));
const cd = (dc) => (dc && /^\d+$/.test(dc) ? ` CD ${dc}` : "");

/**
 * I codici dnd5e nei testi diventano parole, prima delle regole generiche di testoPiano:
 * [[/check ability=int skill=inv dc=15]] → «Intelligenza (Indagare) CD 15» (una CD che è una formula si tace:
 * il testo la dice già), [[/save dex dc=13]] → «tiro salvezza su Destrezza CD 13», [[/damage 2d4 type=…]] → «2d4»
 * (il tipo è già nella frase), [[/award 55GP]] → «55 mo», [[floor(@classes.druid.levels / 3)]] → il conto;
 * una formula che non si sa calcolare diventa «—», un lookup che non si sa risolvere sparisce.
 */
export function arricchimentiDnd(vista, oggetto) {
  const valore = valoriDi(vista, oggetto);
  return (html) =>
    html
      .replace(/\[\[\/(check|skill|save|tool)\s+([^\]]*)\]\](\{([^}]*)\})?/g, (_, tipo, dentro, __, etichetta) => {
        if (etichetta) return etichetta;
        const o = opzioni(dentro);
        const nudo = dentro.split(/\s+/).filter((x) => x && !x.includes("="));
        const car = CAR_PIENE[o.ability ?? nudo.find((x) => CAR_PIENE[x])];
        const ab = ABILITA[o.skill ?? nudo.find((x) => ABILITA[x])];
        if (tipo === "save") return `tiro salvezza su ${car ?? "?"}${cd(o.dc)}`;
        return `${[car, ab && (car ? `(${ab})` : ab)].filter(Boolean).join(" ") || "prova"}${cd(o.dc)}`;
      })
      // [[/damage]] da solo è il danno dell'oggetto stesso (Marchio del cacciatore)
      .replace(/\[\[\/damage(?:\s+([^\]]*))?\]\](\{([^}]*)\})?/g, (_, dentro, __, etichetta) =>
        etichetta ?? dentro?.split(/\s+/).find((x) => x && !x.includes("=")) ?? elenco(oggetto?.labels?.damages).map((d) => d.formula).filter(Boolean).join(" + "))
      // un tiro che chiede un dato del PG (@…) non si sa scrivere: la frase attorno dice già che dado si tira
      .replace(/\[\[\/r(?:oll)?\s+[^\]]*@[^\]]*\]\](\{([^}]*)\})?/g, (_, __, etichetta) => etichetta ?? "")
      .replace(/\[\[\/award\s+([^\]]*)\]\](\{([^}]*)\})?/g, (_, dentro, __, etichetta) =>
        etichetta ?? dentro.replace(/(\d+)\s*(pp|gp|ep|sp|cp)\b/gi, (_, n, m) => `${n} ${MONETE_IT[m.toLowerCase()]}`).trim())
      .replace(/\[\[lookup\s+@([\w.-]+)[^\]]*\]\](\{([^}]*)\})?/gi, (tutto, p, __, etichetta) => {
        if (p === "name") return tutto; // il nome lo risolve testoPiano
        const v = valore(p);
        return v !== undefined ? String(v) : etichetta ?? "";
      })
      .replace(/\[\[(?!\/|lookup)([^\]]+)\]\](\{([^}]*)\})?/gi, (_, formula, __, etichetta) => {
        const r = calcola(formula, valore);
        return r != null ? String(r) : etichetta ?? "—";
      });
}

/** Un testo dnd5e pulito per un oggetto del PG (per i test e per chi ha solo l'HTML). */
export function testoDnd(html, vista, oggetto) {
  return testoPiano(html, { nome: vista?.name ?? "", arricchisci: arricchimentiDnd(vista, oggetto) });
}

const numero = (v) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

function modDi(a) {
  if (a?.mod != null) return Number(a.mod);
  return a?.value != null ? Math.floor((Number(a.value) - 10) / 2) : null;
}

function dannoArma(o) {
  const etichetta = o.labels?.damage ?? o.labels?.damages?.map((d) => d.formula ?? d.label).join(" + ");
  if (etichetta) return etichetta;
  const b = o.system?.damage?.base;
  if (!b?.number || !b?.denomination) return "";
  return `${b.number}d${b.denomination}${b.bonus ? `+${b.bonus}` : ""}${b.types?.length ? ` ${b.types.map((t) => DANNI[t] ?? t).join("/")}` : ""}`;
}

/** La gittata da mostrare: l'etichetta di Foundry se c'è; una formula non ancora calcolata non esce. */
function gittata(r, etichetta) {
  if (etichetta) return etichetta;
  if (!r) return null;
  if (r.value != null && !Number.isFinite(Number(r.value))) return null;
  if (r.value && r.long) return `${r.value}/${r.long} ${r.units ?? ""}`.trim();
  if (r.value) return `${r.value} ${r.units ?? ""}`.trim();
  if (r.reach) return `${r.reach} ${r.units ?? ""}`.trim();
  return r.units && r.units !== "m" && r.units !== "ft" ? UNITA[r.units] ?? r.units : null;
}

/**
 * L'oggetto da cui arriva un incantesimo che non è della classe: talento, specie, sottoclasse, oggetto magico.
 * `system.sourceItem` è «tipo:identificatore», e due oggetti possono avere lo stesso (Iniziato alla magia preso due
 * volte): `origine` è l'id di quello che l'ha concesso.
 */
function fonteDi(o, oggetti) {
  const [tipo, nome] = String(o.system?.sourceItem ?? "").split(":");
  if (!nome || tipo === "class") return null;
  const candidati = oggetti.filter((x) => x.type === tipo && x.system?.identifier === nome);
  return candidati.find((x) => x._id === o.origine) ?? (candidati.length === 1 ? candidati[0] : null);
}

function incantesimo(o, nomePg, vista, oggetti) {
  const s = o.system ?? {};
  const prop = new Set(elenco(s.properties));
  const att = s.activation ?? elenco(s.activities).map((a) => a?.activation).find(Boolean);
  const fonte = fonteDi(o, oggetti);
  // cariche sue (da specie o talento), o quelle dell'oggetto che lo lancia: gli incantesimi «sempre preparati»
  // si lanciano con gli slot, non con gli usi di chi li ha concessi
  const usi = cariche(o) ?? (fonte && Number(s.prepared) !== 2 ? cariche(fonte) : null);
  return {
    nome: o.name,
    icona: o.img || null,
    livello: Number(s.level ?? 0),
    scuola: SCUOLE[s.school] ?? s.school ?? null,
    tempo: att?.type ? (att.value ? `${att.value} ${ATTIVAZIONE[att.type] ?? att.type}` : ATTIVAZIONE[att.type] ?? att.type) : null,
    gittata: gittata(s.range, o.labels?.range),
    componenti: COMPONENTI.filter(([k]) => prop.has(k)).map(([, v]) => v).join(", "),
    concentrazione: prop.has("concentration"),
    rituale: prop.has("ritual"),
    preparato: Boolean(s.prepared),
    sempre: Number(s.prepared) === 2,
    modo: s.method && s.method !== "spell" ? s.method : null,
    fonte: fonte?.name ?? null,
    usi,
    testo: testoDi(o, nomePg, arricchimentiDnd(vista, o)),
  };
}

export function schedaDnd(vista, l) {
  const s = vista.system ?? {};
  const oggetti = elenco(vista.items);
  const nomePg = vista.name;
  const prof = numero(s.attributes?.prof) ?? 0;
  const classi = oggetti.filter((o) => o.type === "class");

  const caratteristiche = CARATTERISTICHE.map((id) => {
    const a = s.abilities?.[id] ?? {};
    const mod = modDi(a);
    const comp = Number(a.proficient ?? 0) >= 1;
    const ts = numero(a.save?.value ?? a.save) ?? (mod == null ? null : mod + (comp ? prof : 0));
    return { id, nome: NOMI_CAR[id], valore: numero(a.value), mod, ts, tsCompetente: comp };
  });
  const modCar = Object.fromEntries(caratteristiche.map((c) => [c.id, c.mod]));

  const abilita = Object.entries(s.skills ?? {}).map(([id, sk]) => {
    const competenza = Number(sk?.value ?? 0);
    const base = modCar[sk?.ability];
    const totale = numero(sk?.total) ?? (base == null ? null : base + Math.floor(competenza * prof));
    return { id, nome: ABILITA[id] ?? id, car: sk?.ability ?? null, totale, competenza };
  });

  const slot = [];
  for (let n = 1; n <= 9; n++) {
    const sl = s.spells?.[`spell${n}`];
    const max = numero(sl?.max) ?? numero(sl?.override);
    if (max) slot.push({ livello: n, valore: numero(sl?.value) ?? 0, max });
  }
  // gli slot del patto (warlock): tutti dello stesso livello, si recuperano col riposo breve
  const pa = s.spells?.pact;
  const maxPatto = numero(pa?.max) ?? numero(pa?.override);
  const patto = maxPatto ? { livello: numero(pa?.level), valore: numero(pa?.value) ?? 0, max: maxPatto } : null;
  const incantesimi = oggetti
    // gli incantesimi di un oggetto non identificato ne svelerebbero i poteri
    .filter((o) => o.type === "spell" && !ignoto(fonteDi(o, oggetti)))
    .map((o) => incantesimo(o, nomePg, vista, oggetti))
    .sort((a, b) => a.livello - b.livello);

  const dadiVita = classi
    .map((c) => {
      const d = c.system?.hd?.denomination ?? c.system?.hitDice;
      return d ? `${c.system?.levels ?? 1}${d}` : null;
    })
    .filter(Boolean)
    .join(" + ") || null;

  const lingue = [...elenco(s.traits?.languages?.value), ...String(s.traits?.languages?.custom ?? "").split(/[;,]/).map((x) => x.trim()).filter(Boolean)];

  return {
    ...schedaComune(vista, "dnd5e", {
      livello: l.forse("system.details.level") ?? (classi.reduce((n, c) => n + Number(c.system?.levels ?? 0), 0) || null),
      classe: classi.map((c) => c.name).join(" / ") || null,
      sottoclasse: oggetti.filter((o) => o.type === "subclass").map((o) => o.name).join(" / ") || null,
      stirpe: oggetti.find((o) => o.type === "race")?.name ?? null,
      origine: oggetti.find((o) => o.type === "background")?.name ?? null,
      denaro: monete(s.currency, MONETE),
      inventario: oggetti.filter((o) => INVENTARIO.has(o.type)).map((o) => voceInventario(o, nomePg, arricchimentiDnd(vista, o))),
      capacita: oggetti
        .filter((o) => o.type === "feat")
        .map((o) => ({ nome: o.name, icona: o.img || null, fonte: o.system?.type?.value ?? null, testo: testoDi(o, nomePg, arricchimentiDnd(vista, o)), usi: usiDi(o) })),
    }),
    dnd: {
      caratteristiche,
      abilita,
      ca: numero(s.attributes?.ac?.value),
      pf: { valore: numero(s.attributes?.hp?.value), max: numero(s.attributes?.hp?.max), temp: numero(s.attributes?.hp?.temp) },
      dadiVita,
      velocita: velocita(s.attributes?.movement),
      iniziativa: numero(s.attributes?.init?.total) ?? modCar.dex,
      percezionePassiva: numero(s.skills?.prc?.passive),
      competenza: numero(s.attributes?.prof),
      armi: oggetti
        .filter((o) => o.type === "weapon")
        .map((o) => ({ nome: o.name, icona: o.img || null, colpire: o.labels?.toHit ?? null, danno: dannoArma(o), gittata: gittata(o.system?.range, o.labels?.range), testo: testoDi(o, nomePg, arricchimentiDnd(vista, o)), ...(cariche(o) ? { usi: cariche(o) } : {}) })),
      incantesimi: {
        cd: numero(s.attributes?.spell?.dc ?? s.attributes?.spelldc),
        attacco: numero(s.attributes?.spell?.attack),
        slot,
        patto,
        elenco: incantesimi,
      },
      lingue,
      ispirazione: Boolean(s.attributes?.inspiration),
      // nomi gia' tradotti da Foundry (vista.mjs, competenzeDi): qui non ci sono le tabelle di dnd5e
      competenze: vista.competenze ?? null,
      strumenti: [...new Set(oggetti.filter((o) => o.type === "tool").map((o) => o.name))],
    },
  };
}
