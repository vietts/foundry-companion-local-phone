// «Calcolo incontri» 0.7.0, scripts/calcolo.mjs: the engine of the GM's own module, copied as it is to check that
// the companion reads it through the planner's names (scripts/app/encounter-modules.mjs). Not shipped: tests only.
/**
 * Calcolo incontri: il conto, senza Foundry.
 * Tutto quello che qui dentro è una stima lo è in modo dichiarato: valori medi attesi, niente dadi.
 */

/* XP per GS (DMG 2024, uguale a CONFIG.DND5E.CR_EXP_LEVELS per i GS interi). */
const XP_INTERI = [10, 200, 450, 700, 1100, 1800, 2300, 2900, 3900, 5000, 5900, 7200, 8400, 10000, 11500, 13000,
  15000, 18000, 20000, 22000, 25000, 33000, 41000, 50000, 62000, 75000, 90000, 105000, 120000, 135000, 155000];

/* Budget XP per personaggio: [Bassa, Moderata, Alta] (DMG 2024, = CONFIG.DND5E.ENCOUNTER_DIFFICULTY). */
export const BUDGET_2024 = [[0, 0, 0], [50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500],
  [500, 750, 1100], [600, 1000, 1400], [750, 1300, 1700], [1000, 1700, 2100], [1300, 2000, 2600],
  [1600, 2300, 3100], [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400], [2900, 4900, 6200],
  [3300, 5400, 7800], [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200],
  [6400, 13200, 22000]];

/* XP di una giornata d'avventura per personaggio (DMG 2014): solo riferimento, il 2024 non lo dà più. */
export const GIORNATA_2014 = [0, 300, 600, 1200, 1700, 3500, 4000, 5000, 6000, 7500, 9000, 10500, 11500, 13500,
  15000, 18000, 20000, 25000, 27000, 30000, 40000];

/* Mostri per GS (DMG 2014, «Monster Statistics by Challenge Rating»): danni per round medi e bonus d'attacco. */
/* PF e CA tipici per GS: mediane dei Mostri 2024 (compendio faglia-it.mostri, 17/12/2026), lisciate dove i mostri sono
   pochi (GS 12, 14, 17–18) e interpolate dove mancano (GS 26–29). La tabella DMG 2014 dava PF quasi doppi ai GS bassi. */
const PF_CA_PER_GS = {
  0: [3, 11], 0.125: [8, 13], 0.25: [13, 13], 0.5: [19, 13], 1: [26, 13], 2: [45, 13], 3: [65, 14], 4: [71, 15],
  5: [94, 15], 6: [110, 16], 7: [126, 16], 8: [136, 16], 9: [156, 18], 10: [162, 18], 11: [197, 17], 12: [190, 18],
  13: [195, 18], 14: [200, 18], 15: [210, 18], 16: [250, 19], 17: [250, 19], 18: [260, 19], 19: [287, 19], 20: [332, 20],
  21: [333, 21], 22: [402, 21], 23: [468, 22], 24: [526, 22], 25: [553, 23], 26: [580, 23], 27: [610, 24], 28: [640, 24],
  29: [670, 24], 30: [697, 25]
};
const MOSTRI_PER_GS = {
  0: [1, 3], 0.125: [2.5, 3], 0.25: [4.5, 3], 0.5: [7, 3], 1: [11.5, 3], 2: [17.5, 3], 3: [23.5, 4], 4: [29.5, 5],
  5: [35.5, 6], 6: [41.5, 6], 7: [47.5, 6], 8: [53.5, 7], 9: [59.5, 7], 10: [65.5, 7], 11: [71.5, 8], 12: [77.5, 8],
  13: [83.5, 8], 14: [89.5, 8], 15: [95.5, 8], 16: [101.5, 9], 17: [107.5, 10], 18: [113.5, 10], 19: [119.5, 10],
  20: [131.5, 10], 21: [149.5, 11], 22: [167.5, 11], 23: [185.5, 11], 24: [203.5, 12], 25: [221.5, 12],
  26: [239.5, 12], 27: [257.5, 13], 28: [275.5, 13], 29: [293.5, 13], 30: [311.5, 14]
};

/* Danni medi per round di un PG se tutti gli attacchi vanno a segno, per livello (stima da tavolo, modificabile). */
const DANNI_PG = [0, 8, 9, 11, 12, 19, 20, 21, 23, 25, 26, 32, 33, 34, 35, 37, 38, 44, 45, 46, 48];

/* Quanto picchia una classe rispetto alla media (identificatore dnd5e, uguale anche nei compendi tradotti). */
const PESO_CLASSE = {
  barbarian: 1.15, fighter: 1.15, paladin: 1.2, ranger: 1.05, rogue: 1.05, monk: 1.0, warlock: 1.0,
  sorcerer: 0.9, wizard: 0.85, artificer: 0.9, cleric: 0.85, druid: 0.8, bard: 0.75
};

/* Cure magiche in una giornata (PF), per livello di classe: Imposizione delle mani 5×liv, gli altri a occhio. */
const CURE_CLASSE = { paladin: 5, cleric: 4, druid: 3, bard: 2.5 };

export function gsNumero(cr) {
  if (typeof cr === "number") return cr;
  if (cr == null || cr === "") return null;
  const s = String(cr).trim();
  if (s.includes("/")) { const [a, b] = s.split("/").map(Number); return b ? a / b : null; }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function gsTesto(cr) {
  const n = gsNumero(cr);
  if (n == null) return "—";
  return { 0.125: "1/8", 0.25: "1/4", 0.5: "1/2" }[n] ?? String(n);
}

export function xpPerGs(cr) {
  const n = gsNumero(cr);
  if (n == null) return 0;
  if (n === 0) return 10;
  if (n < 1) return Math.round(200 * n);       // 1/8 → 25, 1/4 → 50, 1/2 → 100
  return XP_INTERI[Math.min(Math.round(n), 30)] ?? 0;
}

export function statMostroPerGs(cr) {
  const n = gsNumero(cr) ?? 0;
  const chiavi = Object.keys(MOSTRI_PER_GS).map(Number).sort((a, b) => a - b);
  const k = chiavi.reduce((best, c) => (c <= n ? c : best), 0);
  const [danni, attacco] = MOSTRI_PER_GS[k];
  const [pf, ca] = PF_CA_PER_GS[k];
  return { danni, attacco, pf, ca };
}

export const bonusAttaccoPg = livello => {
  const comp = 2 + Math.floor((Math.max(1, livello) - 1) / 4);
  const car = livello >= 8 ? 5 : livello >= 4 ? 4 : 3;
  return comp + car;
};

/** Stima di partenza di un PG a partire da livello e classi ({identificatore: livelli}). */
export function stimaPg({ livello, classi = {} }) {
  const tot = Object.values(classi).reduce((a, b) => a + b, 0) || 1;
  const peso = Object.keys(classi).length ? Object.entries(classi).reduce((s, [id, liv]) => s + (PESO_CLASSE[id] ?? 1) * liv, 0) / tot : 1;
  const cure = Object.entries(classi).reduce((s, [id, liv]) => s + (CURE_CLASSE[id] ?? 0) * liv, 0);
  return {
    danni: Math.round(DANNI_PG[Math.min(Math.max(livello, 1), 20)] * peso * 10) / 10,
    attacco: bonusAttaccoPg(livello),
    cure: Math.round(cure)
  };
}

export const probColpire = (attacco, ca) => Math.min(0.95, Math.max(0.05, (21 + attacco - ca) / 20));

/** Difficoltà 2024 di un incontro per un gruppo: livelli = [liv di ogni PG]. */
export function difficolta(xp, livelli) {
  const soglie = [0, 1, 2].map(i => livelli.reduce((s, l) => s + (BUDGET_2024[Math.min(Math.max(l, 0), 20)]?.[i] ?? 0), 0));
  let nome = "—", chiave = "nessuna";
  if (xp > soglie[2]) { nome = "Oltre Alta"; chiave = "oltre"; }
  else if (xp > soglie[1]) { nome = "Alta"; chiave = "alta"; }
  else if (xp > soglie[0]) { nome = "Moderata"; chiave = "moderata"; }
  else if (xp > 0) { nome = "Bassa"; chiave = "bassa"; }
  return { nome, chiave, soglie };
}

/**
 * Un combattimento a valori attesi, round per round.
 * pg: [{id, pf, pfMax, ca, danni, attacco, primoRound?}] (pf = PF all'inizio dello scontro; primoRound = danni extra solo nel round 1)
 * mostri: [{nome, pf, ca, danni, attacco}] una voce per ogni creatura
 * opz: {efficacia, letalita} moltiplicatori (1 = 100%)
 * Il gruppo concentra i colpi sul mostro che fa più male per PF (bersaglio migliore), i danni dei mostri si spalmano
 * sui PG in piedi in proporzione ai PF massimi. Un PG a 0 PF non attacca più.
 */
export function combatti(pg, mostri, { efficacia = 1, letalita = 1, maxRound = 20 } = {}) {
  const stato = pg.map(p => ({ ...p }));
  const nemici = mostri.map(m => ({ ...m, resto: m.pf }))
    .sort((a, b) => (b.danni / Math.max(b.pf, 1)) - (a.danni / Math.max(a.pf, 1)));
  const caMedia = stato.reduce((s, p) => s + p.ca * p.pfMax, 0) / Math.max(1, stato.reduce((s, p) => s + p.pfMax, 0));
  let round = 0, danniSubiti = 0, danniInflitti = 0;
  const vivi = () => nemici.filter(n => n.resto > 0);
  const inPiedi = () => stato.filter(p => p.pf > 0);
  while (vivi().length && inPiedi().length && round < maxRound) {
    round++;
    // Danni dei mostri vivi a inizio round
    let colpiMostri = vivi().reduce((s, n) => s + n.danni * probColpire(n.attacco, caMedia), 0) * letalita;
    // Danni del gruppo (in proporzione a chi è in piedi)
    let colpiGruppo = 0;
    const bersaglio = vivi()[0];
    for (const p of inPiedi()) colpiGruppo += (p.danni + (round === 1 ? p.primoRound ?? 0 : 0)) * probColpire(p.attacco, bersaglio.ca) * efficacia;
    danniInflitti += colpiGruppo;
    // Applica i danni del gruppo in ordine, l'eccesso passa al successivo. Chi muore in questo round colpisce solo per la
    // parte di round in cui è ancora vivo (quota dei danni del gruppo spesa prima della sua morte): così il risultato
    // varia con continuità al variare dei danni del gruppo, invece che a scatti di round interi.
    let rimasti = colpiGruppo, tolto = 0;
    for (const n of vivi()) {
      if (rimasti <= 0) break;
      const prima = n.resto;
      n.resto = Math.max(0, n.resto - rimasti);
      rimasti -= prima - n.resto;
      if (n.resto === 0) tolto += n.danni * probColpire(n.attacco, caMedia) * letalita * (1 - (colpiGruppo - rimasti) / colpiGruppo);
    }
    colpiMostri -= tolto;
    // Spalma sui PG in piedi
    const piedi = inPiedi();
    const totMax = piedi.reduce((s, p) => s + p.pfMax, 0);
    for (const p of piedi) {
      const quota = colpiMostri * p.pfMax / totMax;
      const prima = p.pf;
      p.pf = Math.max(0, p.pf - quota);
      danniSubiti += prima - p.pf;
    }
  }
  const pfDopo = stato.reduce((s, p) => s + p.pf, 0);
  return {
    round,
    vinto: vivi().length === 0,
    stallo: vivi().length > 0 && inPiedi().length > 0,
    danniSubiti: Math.round(danniSubiti),
    danniSubitiEsatti: danniSubiti,
    danniInflitti,
    pg: stato
  };
}

/**
 * Una giornata: incontri uno dopo l'altro, con riposi brevi dove indicati e cure magiche fra uno scontro e l'altro.
 * gruppo: [{id, nome, pfMax, pf, ca, danni, attacco, dadiVita: {n, media}, cure}]
 * incontri: [{nome, mostri: [...], riposoBreve: bool, primoRound?: {idPg: danni}}] (danni extra solo nel round 1)
 */
export function giornata(gruppo, incontri, opz = {}) {
  let pg = gruppo.map(p => ({ ...p, dv: p.dadiVita?.n ?? 0 }));
  let cure = gruppo.reduce((s, p) => s + (p.cure ?? 0), 0);
  const pfMaxTot = gruppo.reduce((s, p) => s + p.pfMax, 0);
  const esiti = [];
  let caduti = null;
  for (const [i, inc] of incontri.entries()) {
    if (!inc.mostri.length) { esiti.push({ vuoto: true }); continue; }
    const pfPrima = pg.reduce((s, p) => s + p.pf, 0);
    const r = combatti(pg.map(p => ({ ...p, primoRound: inc.primoRound?.[p.id] ?? 0 })), inc.mostri, opz);
    pg = pg.map((p, j) => ({ ...p, pf: r.pg[j].pf }));
    const pfFine = pg.reduce((s, p) => s + p.pf, 0);
    const aTerra = pg.filter(p => p.pf <= 0).map(p => p.nome);
    // Dopo lo scontro: chi è a terra viene rimesso in piedi con le cure, poi riposo breve, poi cure fino al pieno
    let cureUsate = 0, dvUsati = 0;
    const curaA = (p, quanto) => { const c = Math.min(quanto, cure, p.pfMax - p.pf); p.pf += c; cure -= c; cureUsate += c; };
    if (!r.vinto) caduti ??= i;
    if (r.vinto) {
      for (const p of pg) if (p.pf <= 0) curaA(p, 1);
      if (inc.riposoBreve) {
        for (const p of pg) {
          while (p.dv > 0 && p.pfMax - p.pf >= p.dadiVita.media * 0.75) { p.pf = Math.min(p.pfMax, p.pf + p.dadiVita.media); p.dv--; dvUsati++; }
        }
      }
      if (i < incontri.length - 1) for (const p of pg) curaA(p, p.pfMax - p.pf);
    }
    const pfDopoCure = pg.reduce((s, p) => s + p.pf, 0);
    esiti.push({
      round: r.round, vinto: r.vinto, stallo: r.stallo, danni: r.danniSubiti, danniEsatti: r.danniSubitiEsatti,
      pfPrima: Math.round(pfPrima), pfFine: Math.round(pfFine), pfDopo: Math.round(pfDopoCure),
      quotaFine: pfFine / pfMaxTot, aTerra, cureUsate: Math.round(cureUsate), dvUsati,
      rischio: !r.vinto ? "morte" : (aTerra.length || pfFine / pfMaxTot < 0.25) ? "rosso" : pfFine / pfMaxTot < 0.5 ? "giallo" : "verde"
    });
    if (!r.vinto) break;
  }
  return { esiti, caduti, cureRimaste: Math.round(cure), dvRimasti: pg.reduce((s, p) => s + p.dv, 0), pfFinali: Math.round(pg.reduce((s, p) => s + p.pf, 0)), pfMaxTot };
}

/** Quante volte di fila il gruppo regge lo stesso incontro (con o senza riposo breve dopo ognuno).
 * primoRound: [{idPg: danni}] per i primi incontri (es. una carica di bacchetta per incontro). */
export function quantiNeReggono(gruppo, mostri, { riposoBreve = false, primoRound = [], ...opz } = {}, max = 15) {
  const incontri = Array.from({ length: max }, (_, i) => ({ nome: `#${i + 1}`, mostri, riposoBreve, primoRound: primoRound[i] }));
  const g = giornata(gruppo, incontri, opz);
  // «Regge» = vince senza nessuno a terra a fine scontro
  let n = 0;
  for (const e of g.esiti) { if (!e.vinto || e.aTerra.length) break; n++; }
  return { n, primoMorto: g.caduti, max };
}
