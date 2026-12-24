/**
 * Le regole del passaggio di livello di Daggerheart, su dati semplici: niente Foundry, si prova con node.
 *
 * `dati` e' il DhLevelup del sistema passato per toObject() (tiers, levels, startLevel, currentLevel, endLevel): lo
 * prepara il sistema e lo rilegge il sistema (salva.mjs). Qui si cambiano solo le scelte del livello corrente, nella
 * stessa forma che scrive la sua finestra. Un livello alla volta.
 */

/** Cosa va deciso dopo aver preso un'opzione. */
const DA_DETTAGLIARE = new Set(["trait", "experience", "domainCard", "subclass"]);

export const livelloDi = dati => dati.levels[dati.currentLevel];

/** Tutte le scelte fatte, di ogni livello: [{ livello, chiave, nr, ...scelta }]. */
export function tutteLeScelte(dati) {
  return Object.entries(dati.levels).flatMap(([livello, l]) => Object.entries(l.choices ?? {}).flatMap(([chiave, nn]) =>
    Object.entries(nn).map(([nr, s]) => ({ ...s, livello: Number(livello), chiave, nr: Number(nr) }))));
}

/** Le scelte del livello che si sta facendo. */
export const scelteOra = dati => tutteLeScelte(dati).filter(s => s.livello === dati.currentLevel);

export const costo = o => o.minCost ?? 1;
export const puntiSpesi = dati => scelteOra(dati).reduce((n, s) => n + costo(s), 0);
export const puntiLiberi = dati => livelloDi(dati).maxSelections - puntiSpesi(dati);

/** Il rango a cui appartiene il livello corrente. */
export const rangoOra = dati => Object.entries(dati.tiers).find(([, t]) => t.belongingLevels.includes(dati.currentLevel))?.[0];

/** I tratti ancora da segnare: quelli presi in un altro livello dello stesso rango sono fermi fino al rango dopo. */
export function trattiLiberi(dati, tratti) {
  const livelli = dati.tiers[rangoOra(dati)]?.belongingLevels ?? [];
  const presi = new Set(tutteLeScelte(dati)
    .filter(s => s.type === "trait" && s.livello !== dati.currentLevel && livelli.includes(s.livello)).flatMap(s => s.data ?? []));
  return tratti.filter(k => !presi.has(k));
}

/**
 * Le opzioni, rango per rango, con quante volte si possono ancora prendere e perche' no.
 * @param {{tratti:string[], esperienze:number}} pg  le chiavi dei tratti; quante Esperienze ha, contando quella nuova
 */
export function opzioni(dati, pg) {
  const tutte = tutteLeScelte(dati);
  const ora = scelteOra(dati);
  const liberi = puntiLiberi(dati);
  const multi = tutte.find(s => s.type === "multiclass");
  return Object.entries(dati.tiers).filter(([, t]) => Math.min(...t.belongingLevels) <= dati.currentLevel).map(([rango, t]) => ({
    rango: Number(rango),
    voci: Object.entries(t.options).map(([chiave, o]) => {
      const mie = tutte.filter(s => s.chiave === chiave && String(s.tier) === rango);
      const adesso = mie.filter(s => s.livello === dati.currentLevel).length;
      const volte = Math.floor(o.checkboxSelections / costo(o));
      const altrove = ora.filter(s => s.chiave === chiave && String(s.tier) !== rango);
      const nr = numeroLibero(o, mie, altrove);
      let blocco = null;
      if (mie.length >= volte) blocco = adesso ? null : "finita";
      else if (o.type === "multiclass") blocco = "multiclasse";
      else if (o.type === "subclass" && multi && String(multi.tier) === rango) blocco = "multiclasseNelRango";
      else if (o.type === "subclass" && tutte.filter(s => s.type === "subclass").length >= 2) blocco = "finita";
      else if (nr === null) blocco = "stessoLivello";
      else if (o.type === "trait" && trattiLiberi(dati, pg.tratti).length - ora.filter(s => s.type === "trait").reduce((n, s) => n + (s.amount ?? 1), 0) < (o.amount ?? 1)) blocco = "tratti";
      else if (o.type === "experience" && pg.esperienze < (o.amount ?? 1)) blocco = "esperienze";
      else if (liberi < costo(o)) blocco = liberi ? "costa" : "punti";
      return { ...o, rango: Number(rango), chiave, nr, volte, usate: mie.length, adesso, costo: costo(o), blocco };
    })
  }));
}

/**
 * La casella da segnare. Il sistema salva le scelte di un livello come {opzione: {casella: scelta}}, senza il rango:
 * due ranghi con la stessa casella si sovrascrivono e una scelta sparisce. Se non ce n'e' una libera: null.
 */
function numeroLibero(o, mie, altrove) {
  const presi = new Set([...mie, ...altrove].map(s => s.nr));
  for (let nr = 1; nr <= o.checkboxSelections; nr += costo(o)) if (!presi.has(nr)) return nr;
  return null;
}

/** Prende un'opzione; ritorna i dati nuovi (gli stessi se non si puo'). */
export function prendi(dati, rango, chiave, pg) {
  const o = opzioni(dati, pg).find(r => r.rango === Number(rango))?.voci.find(v => v.chiave === chiave);
  if (!o || o.blocco || o.usate >= o.volte) return dati;
  const nuovi = structuredClone(dati);
  const scelta = {
    tier: Number(rango), minCost: o.costo, amount: o.amount ?? null, value: o.value == null ? undefined : String(o.value),
    data: [], secondaryData: {}, type: o.type, subType: o.subType ?? null
  };
  if (o.type === "domainCard") scelta.secondaryData.limit = String(Math.max(...dati.tiers[rango].belongingLevels));
  (livelloDi(nuovi).choices[chiave] ??= {})[o.nr] = scelta;
  return nuovi;
}

/** Lascia l'ultima presa di un'opzione, solo se e' di questo livello. */
export function lascia(dati, rango, chiave) {
  const mie = scelteOra(dati).filter(s => s.chiave === chiave && s.tier === Number(rango));
  if (!mie.length) return dati;
  const nuovi = structuredClone(dati);
  const l = livelloDi(nuovi);
  delete l.choices[chiave][Math.max(...mie.map(s => s.nr))];
  if (!Object.keys(l.choices[chiave]).length) delete l.choices[chiave];
  return nuovi;
}

/** I posti da riempire per un tipo («trait», «experience»): quanti sono e cosa c'e' gia'. */
export function posti(dati, tipo) {
  const mie = scelteOra(dati).filter(s => s.type === tipo);
  return { max: mie.reduce((n, s) => n + (s.amount ?? 1), 0), scelti: mie.flatMap(s => s.data ?? []) };
}

/** Accende o spegne un tratto o un'Esperienza; le caselle dello stesso tipo si riempiono in ordine. */
export function alterna(dati, tipo, valore) {
  const { max, scelti } = posti(dati, tipo);
  const via = scelti.includes(valore);
  if (!via && scelti.length >= max) return dati;
  const resto = via ? scelti.filter(v => v !== valore) : [...scelti, valore];
  const nuovi = structuredClone(dati);
  for (const s of scelteOra(dati).filter(x => x.type === tipo)) {
    livelloDi(nuovi).choices[s.chiave][s.nr].data = resto.splice(0, s.amount ?? 1);
  }
  return nuovi;
}

/** Le carte dominio da scegliere a questo livello: quella che arriva sempre e quelle prese come avanzamento. */
export function carteDaScegliere(dati) {
  const l = livelloDi(dati);
  const sempre = Object.entries(l.achievements.domainCards ?? {}).filter(([, c]) => c.level === dati.currentLevel)
    .map(([id, c]) => ({ dove: "sempre", id, limite: dati.currentLevel, uuid: c.uuid ?? null }));
  const prese = scelteOra(dati).filter(s => s.type === "domainCard").map(s => ({
    dove: "opzione", id: `${s.chiave}.${s.nr}`, limite: Math.min(Number(s.secondaryData?.limit ?? dati.currentLevel), dati.currentLevel), uuid: s.data?.[0] ?? null
  }));
  return [...sempre, ...prese];
}

export function scegliCarta(dati, posto, uuid) {
  const nuovi = structuredClone(dati);
  const l = livelloDi(nuovi);
  if (posto.dove === "sempre") l.achievements.domainCards[posto.id].uuid = uuid;
  else {
    const [chiave, nr] = posto.id.split(".");
    l.choices[chiave][nr].data = uuid ? [uuid] : [];
  }
  return nuovi;
}

/** La carta sottoclasse che si prende: 2 = Specializzazione, 3 = Maestria. Ogni presa sale di uno. */
export function scegliSottoclasse(dati, uuid) {
  const nuovi = structuredClone(dati);
  const quante = tutteLeScelte(dati).filter(s => s.type === "subclass").length;
  for (const s of scelteOra(dati).filter(x => x.type === "subclass")) {
    Object.assign(livelloDi(nuovi).choices[s.chiave][s.nr], { data: [uuid], secondaryData: { featureState: String(1 + quante), isMulticlass: "false" } });
  }
  return nuovi;
}

export function nominaEsperienza(dati, id, nome) {
  const nuovi = structuredClone(dati);
  livelloDi(nuovi).achievements.experiences[id].name = nome;
  return nuovi;
}

export const esperienzeNuove = dati => Object.entries(livelloDi(dati).achievements.experiences ?? {}).map(([id, e]) => ({ id, ...e }));

/** Le pagine da mostrare con le scelte di adesso: [{ id, fatta }]. */
export function pagine(dati) {
  const l = livelloDi(dati);
  const tipi = new Set(scelteOra(dati).map(s => s.type));
  const pieno = tipo => { const p = posti(dati, tipo); return p.scelti.length === p.max; };
  const p = [{ id: "apertura", fatta: true }];
  if (esperienzeNuove(dati).length) p.push({ id: "nuovaEsperienza", fatta: esperienzeNuove(dati).every(e => e.name?.trim()) });
  if (l.maxSelections > 0) p.push({ id: "avanzamenti", fatta: puntiLiberi(dati) === 0 });
  if (tipi.has("trait")) p.push({ id: "tratti", fatta: pieno("trait") });
  if (tipi.has("experience")) p.push({ id: "esperienze", fatta: pieno("experience") });
  if (tipi.has("subclass")) p.push({ id: "sottoclasse", fatta: scelteOra(dati).filter(s => s.type === "subclass").every(s => s.data?.length) });
  carteDaScegliere(dati).forEach((c, i) => p.push({ id: `carta:${i}`, fatta: !!c.uuid }));
  p.push({ id: "fine", fatta: true });
  return p;
}

export const completo = dati => pagine(dati).every(p => p.fatta);

/** Qualche tipo di opzione che non sappiamo guidare (regole di casa)? Allora si usa la finestra di Daggerheart. */
export const daDettagliare = tipo => DA_DETTAGLIARE.has(tipo);

/** La fine dell'uuid: le traduzioni dei compendi tengono lo stesso id dell'originale. */
export const coda = uuid => String(uuid ?? "").split(".").pop();

const piega = s => String(s ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();

/**
 * Le carte che si possono prendere in un posto.
 * @param {{uuid,name,system:{domain,level}}[]} tutte
 * @param {{domini:{id:string,meta?:boolean}[], sue:{name,origine}[], prese:string[], limite:number, livello:number}} o
 *   `meta`: dominio della multiclasse, fino a meta' livello; `prese`: uuid gia' scelti negli altri posti
 */
export function carteAdatte(tutte, { domini, sue, prese, limite, livello }) {
  const nomi = new Set(sue.map(c => piega(c.name)));
  const ids = new Set([...sue.map(c => coda(c.origine)).filter(Boolean), ...prese.map(coda)]);
  const tetto = new Map(domini.map(d => [d.id, Math.min(limite, d.meta ? Math.ceil(livello / 2) : livello)]));
  const buone = new Map();
  for (const c of tutte) {
    const { domain, level } = c.system ?? {};
    if (!tetto.has(domain) || !(level <= tetto.get(domain)) || nomi.has(piega(c.name)) || ids.has(coda(c.uuid))) continue;
    // La stessa carta in inglese (sistema) e tradotta (mondo): vince quella che non viene dal sistema.
    const c0 = buone.get(coda(c.uuid));
    if (!c0 || c0.uuid.startsWith("Compendium.daggerheart.")) buone.set(coda(c.uuid), c);
  }
  return [...buone.values()].sort((a, b) => b.system.level - a.system.level || a.name.localeCompare(b.name));
}

/**
 * Prima → dopo. `pg`: competenza, soglie {maggiore, grave}, armatura (bool), pf, stress, evasione, tratti {chiave: valore},
 * esperienze {id: {name, value}}.
 */
export function primaDopo(dati, pg) {
  const l = livelloDi(dati);
  const somma = tipo => scelteOra(dati).filter(s => s.type === tipo).reduce((n, s) => n + Number(s.value ?? 0), 0);
  const righe = [{ chiave: "livello", prima: dati.currentLevel - 1, dopo: dati.currentLevel }];
  const riga = (chiave, prima, piu) => { if (piu) righe.push({ chiave, prima, dopo: prima + piu }); };
  riga("competenza", pg.competenza, (l.achievements.proficiency ?? 0) + somma("proficiency"));
  riga("sogliaMaggiore", pg.soglie.maggiore, 1);
  riga("sogliaGrave", pg.soglie.grave, pg.armatura ? 1 : 2);
  riga("pf", pg.pf, somma("hitPoint"));
  riga("stress", pg.stress, somma("stress"));
  riga("evasione", pg.evasione, somma("evasion"));
  for (const k of posti(dati, "trait").scelti) righe.push({ tratto: k, prima: pg.tratti[k], dopo: pg.tratti[k] + 1 });
  const nuove = Object.fromEntries(esperienzeNuove(dati).map(e => [e.id, e]));
  const aumenti = scelteOra(dati).filter(s => s.type === "experience");
  for (const s of aumenti) for (const id of s.data) {
    if (nuove[id]) continue;
    const e = pg.esperienze[id];
    if (e) righe.push({ esperienza: e.name, prima: e.value, dopo: e.value + Number(s.value ?? 0) });
  }
  const bonus = id => aumenti.filter(s => s.data.includes(id)).reduce((n, s) => n + Number(s.value ?? 0), 0);
  return { righe, esperienze: Object.values(nuove).map(e => ({ nome: e.name.trim(), valore: e.modifier + bonus(e.id) })) };
}
