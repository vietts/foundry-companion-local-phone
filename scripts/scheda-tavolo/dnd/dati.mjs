/**
 * Dall'attore dnd5e al disegno giocabile del telefono: i dati li legge il codice del modulo ponte (gli stessi della
 * Scheda del tavolo sul computer), i comandi li da' l'adattatore del companion (le righe delle tab Azioni e Oggetti).
 */
import { vistaDi } from "../ponte/vista.mjs";
import { lettore } from "../ponte/comune.mjs";
import { schedaDnd } from "../ponte/scheda-dnd5e.mjs";
import { dadoRiserva, ordinaElenco, ordinaIncantesimi, poteriDi, segnaFurtivo, statoPreparato } from "../poteri.mjs";
import { classesToLevel } from "../../app/level-up.mjs";
import { requisitiDi, segnaRequisiti } from "../componenti.mjs";
import { comandiDnd, disegnoDnd } from "./disegno.mjs";

/** Un percorso di Foundry → URL; i percorsi relativi del mondo passano dal prefisso di Foundry. */
const url = p => (!p ? null : /^(https?:|data:|blob:|\/)/.test(p) ? p : foundry.utils.getRoute(p));

/** Gli stessi tipi che il ponte mette nell'inventario (le armi stanno a parte). */
const INVENTARIO = new Set(["equipment", "loot", "consumable", "tool", "container", "backpack"]);

/** L'albero da montare per questo PG (vedi disegnoDnd). */
export async function preparaDisegnoDnd(actor, adapter, { dadi = true, fissato = null } = {}) {
  const t = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
  const vista = await vistaDi(actor);
  const scheda = schedaDnd(vista, lettore(vista, [], actor.name));
  const spells = ordinaIncantesimi(actor.items.filter(i => i.type === "spell"));
  scheda.dnd.incantesimi.elenco = ordinaElenco(scheda.dnd.incantesimi.elenco, spells);
  const [mosse, zaino] = [await adapter.prepareActions(actor), await adapter.prepareInventory(actor)];
  const comandi = comandiDnd([mosse, zaino], { dadi });
  const altro = (id, testo, action) => (comandi[id] ??= []).push({ testo, primario: false, dati: { "data-action": action, "data-item-id": id } });

  // Le capacita' con usi contati si segnano anche a mano, come nel blocco «Risorse» di prima.
  for (const i of actor.items) {
    const u = i.type === "feat" ? i.system.uses : null;
    if (u?.max) altro(i.id, `${t("FCP.D5.MarkUse")} · ${u.value ?? 0}/${u.max}`, "spendUse");
  }
  // Gli incantesimi che si preparano: l'interruttore del libro degli incantesimi, qui nel riquadro.
  for (const sp of zaino.groups.flatMap(g => g.levels ?? []).flatMap(l => l.spells)) {
    if (!sp.always) altro(sp.id, t(sp.prepared ? "FCP.D5.Unprepare" : "FCP.D5.Prepare"), "toggleItem");
  }

  const classi = classesToLevel(actor);
  const azioni = [
    ...classi.map(c => ({
      testo: classi.length > 1 ? t("FCP.D5.LevelUpClass", { cls: c.name, n: c.system.levels + 1 }) : t("FCP.D5.LevelUp", { n: c.system.levels + 1 }),
      dati: { "data-action": "levelUp", "data-class-id": c.id }
    })),
    { testo: t("FCP.Rest.Short"), dati: { "data-action": "rest", "data-kind": "short" } },
    { testo: t("FCP.Rest.Long"), dati: { "data-action": "rest", "data-kind": "long" } },
    ...zaino.groups.flatMap(g => g.adders ?? []).map(a => ({ dove: "incantesimi", testo: a.label, dati: { "data-action": "addSpells", "data-class-id": a.classId } }))
  ];

  const a = actor.system.attributes;
  const hd = a.hd;
  const conc = actor.concentration;
  const concentrato = Array.from(conc?.effects ?? [])[0];
  const di = tipi => actor.items.filter(i => tipi(i.type)).map(i => ({ id: i.id, name: i.name }));
  const albero = disegnoDnd(scheda, {
    img: url, mio: true, dadi, fissato, comandi, azioni, t,
    nomeCar: id => game.i18n.localize(CONFIG.DND5E.abilities[id]?.label ?? id),
    oggetti: {
      armi: di(x => x === "weapon"), inventario: di(x => INVENTARIO.has(x)),
      incantesimi: spells.map(i => ({ id: i.id, name: i.name, prep: statoPreparato(i) })), capacita: di(x => x === "feat")
    },
    riserve: Object.fromEntries(actor.items.filter(i => i.type === "feat")
      .map(i => [i.id, { dado: dadoRiserva(i, actor.system.scale), poteri: poteriDi(i) }])),
    condizioni: adapter.conditions(actor),
    effetti: actor.effects.filter(e => e.name && !e.disabled && !e.isSuppressed && !e.statuses?.size).map(e => e.name),
    morte: Math.max(a.hp?.value ?? 0, 0) <= 0 ? { successi: a.death?.success ?? 0, fallimenti: a.death?.failure ?? 0 } : null,
    dadiVita: hd?.max ? { valore: hd.value ?? 0, max: hd.max, dadi: Array.from(hd.sizes ?? []).sort((x, y) => y - x).map(n => `d${n}`).join(" / ") } : null,
    concentrazione: concentrato ? Array.from(conc.items ?? [])[0]?.name ?? concentrato.name : null
  });
  segnaFurtivo(albero, actor, "Attacco furtivo");
  return segnaRequisiti(albero, requisitiDi(actor.items), t);
}
