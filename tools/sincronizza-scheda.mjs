#!/usr/bin/env node
// La «scheda del tavolo» dentro Foundry usa gli stessi file del portale (il disegno) e del modulo ponte (i dati
// dall'attore). Qui si copiano, presi da git (la versione salvata, mai i file a meta' lavoro), e il CSS del portale si
// trasforma per stare dentro una finestra invece che in una pagina intera.
//
//   node tools/sincronizza-scheda.mjs              copia e riscrive
//   node tools/sincronizza-scheda.mjs --controlla  dice solo se le copie sono indietro (esce con 1)
//
// Da dove legge (variabili d'ambiente, con i default):
//   PORTALE_REPO=~/Repo/tavolo-daggerheart   PORTALE_REF=origin/main
//   PONTE_REPO=~/Repo/foundry-ponte-dashboard PONTE_REF=HEAD
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const QUI = join(dirname(fileURLToPath(import.meta.url)), "..");
const casa = p => p.replace(/^~(?=\/)/, homedir());

export const FONTI = {
  portale: { repo: casa(process.env.PORTALE_REPO ?? "~/Repo/tavolo-daggerheart"), ref: process.env.PORTALE_REF ?? "origin/main" },
  ponte: { repo: casa(process.env.PONTE_REPO ?? "~/Repo/foundry-ponte-dashboard"), ref: process.env.PONTE_REF ?? "HEAD" }
};

const TESTI = [
  ["ponte", "scripts/comune.mjs", "scripts/scheda-tavolo/ponte/comune.mjs"],
  ["ponte", "scripts/dnd5e-base.mjs", "scripts/scheda-tavolo/ponte/dnd5e-base.mjs"],
  ["ponte", "scripts/scheda-comune.mjs", "scripts/scheda-tavolo/ponte/scheda-comune.mjs"],
  ["ponte", "scripts/scheda-dnd5e.mjs", "scripts/scheda-tavolo/ponte/scheda-dnd5e.mjs"],
  ["ponte", "scripts/vista.mjs", "scripts/scheda-tavolo/ponte/vista.mjs"],
  ["ponte", "scripts/proprietari.mjs", "scripts/scheda-tavolo/ponte/proprietari.mjs"],
  ["ponte", "scripts/daggerheart-base.mjs", "scripts/scheda-tavolo/ponte/daggerheart-base.mjs"],
  ["ponte", "scripts/scheda-daggerheart.mjs", "scripts/scheda-tavolo/ponte/scheda-daggerheart.mjs"],
  ["ponte", "test/esempi/scheda-dnd5e.json", "tests/fixtures/scheda-dnd5e.json"],
  ["ponte", "test/esempi/scheda-daggerheart.json", "tests/fixtures/scheda-daggerheart.json"],
  ["portale", ".deploy/portale/schede-vista.mjs", "scripts/scheda-tavolo/portale/schede-vista.mjs"],
  ["portale", ".deploy/portale/schede-dnd.mjs", "scripts/scheda-tavolo/portale/schede-dnd.mjs"],
  ["portale", ".deploy/portale/schede-dh.mjs", "scripts/scheda-tavolo/portale/schede-dh.mjs"],
  ["portale", ".deploy/portale/schede-dnd-tavolo.mjs", "scripts/scheda-tavolo/portale/schede-dnd-tavolo.mjs"]
];
const BINARI = [
  ...["im-fell-english-latin-400-normal", "im-fell-english-latin-400-italic", "im-fell-english-sc-latin-400-normal"]
    .map(f => ["portale", `.deploy/portale/assets/fonts/${f}.woff2`, `styles/vendor/${f}.woff2`]),
  ...[1, 2, 3, 4].map(n => ["portale", `.deploy/portale/assets/sfondi-schede/${n}.webp`, `assets/sfondi-schede/${n}.webp`])
];
const CSS = ["portale", ".deploy/portale/schede.css", "styles/scheda-tavolo.css"];
/** L'impaginazione della scheda D&D, che sul portale sta in un foglio a parte: si accoda al primo. */
const CSS_DND = ".deploy/portale/schede-dnd.css";

function leggi(fonte, percorso, binario = false) {
  const { repo, ref } = FONTI[fonte];
  return execFileSync("git", ["-C", repo, "show", `${ref}:${percorso}`], { encoding: binario ? "buffer" : "utf8", maxBuffer: 64 << 20 });
}

const intestazione = (fonte, percorso) => {
  const { ref } = FONTI[fonte];
  return `// COPIA di ${fonte === "ponte" ? "foundry-ponte-dashboard" : "tavolo-daggerheart"}/${percorso} (${ref}): non modificare qui,\n`
    + "// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.\n";
};

/** Le regole @nome{…} di primo livello (graffe annidate comprese), tolte dal testo. */
export function estraiAt(css, nome) {
  const presi = [];
  let resto = "", i = 0;
  while (i < css.length) {
    const j = css.indexOf(`@${nome}`, i);
    if (j < 0) { resto += css.slice(i); break; }
    resto += css.slice(i, j);
    let k = css.indexOf("{", j), livello = 0;
    for (; k < css.length; k++) {
      if (css[k] === "{") livello++;
      else if (css[k] === "}" && --livello === 0) break;
    }
    presi.push(css.slice(j, k + 1));
    i = k + 1;
  }
  return { presi, resto };
}

/**
 * Il CSS della pagina Schede del portale → il CSS della finestra di Foundry.
 * - tutto annidato sotto `.fs-cornice:not(#fs-mai)`: il `:not(#…)` vale un id, così le nostre regole battono quelle di
 *   Carolingian UI (che non sta nei livelli di Foundry, come questo file, e usa lo stesso trucco);
 * - le misure dello schermo (@media min-width) diventano misure della finestra (@container fs);
 * - :root e body.schede diventano la cornice; il quadro sfocato dello sfondo va su `.fs-fondo` (vedi EXTRA);
 * - @font-face e @keyframes restano fuori (non si possono annidare), i font puntano a styles/vendor/.
 */
export function trasformaCss(src) {
  const font = estraiAt(src, "font-face");
  const anim = estraiAt(font.resto, "keyframes");
  let corpo = anim.resto
    .replace(/:root\{/g, "&{")
    .replace(/(^|\n)html\{[^}]*\}/g, "$1")
    .replace(/body\.schede::before\{/g, ".fs-fondo::before{")
    .replace(/body\.schede::after\{/g, ".fs-fondo::after{")
    .replace(/body\.schede\{/g, "&{")
    .replace(/@media \(min-width:(\d+)px\)/g, "@container fs (min-width:$1px)");
  const fuori = font.presi.map(f => f.replace(/url\("\/portale\/assets\/fonts\//g, 'url("vendor/')).join("\n");
  return [
    "/* GENERATO da tools/sincronizza-scheda.mjs dal CSS della pagina Schede del portale: non modificare qui. */",
    fuori,
    anim.presi.join("\n"),
    ".fs-cornice:not(#fs-mai){",
    AZZERA,
    corpo.trim(),
    EXTRA,
    "}",
    FINESTRA
  ].join("\n") + "\n";
}

// Prima del CSS del portale: toglie quello che Foundry (e Carolingian) mettono su bottoni, titoli e paragrafi. Stessa
// forza delle regole del portale che vengono dopo, quindi vincono quelle.
const AZZERA = `/* azzeramento: Foundry e Carolingian stilizzano ogni button/h1/p; il disegno del portale parte da zero */
:where(button,h1,h2,h3,p,nav,ul,dl,dd,dt,section,header,article,aside){all:unset;box-sizing:border-box}
:where(h1,h2,h3,p,nav,ul,dl,section,header,article,aside){display:block}
:where(button){display:inline-block;cursor:pointer}
:where(img){border:0;max-width:none}
:where([hidden]){display:none}`;

// Dopo il CSS del portale: quello che cambia da pagina intera a finestra.
const EXTRA = `/* ── dentro la finestra di Foundry ── */
&{position:relative;height:100%;min-height:0;overflow:hidden;container:fs/inline-size;isolation:isolate}
.fs-fondo{position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none}
.fs-fondo::before,.fs-fondo::after{position:absolute}
.schede-radice{position:absolute;inset:0;z-index:1;overflow:auto;max-width:none;padding:18px 16px 28px}
.schede-radice>.pg{max-width:1400px;margin:0 auto}
.info{position:absolute;max-height:70%}
.vuoto{margin:20% auto 0}
[data-risorsa^="slot-"].fs-cliccabile .casella{cursor:pointer;transition:transform .1s;position:relative}
[data-risorsa^="slot-"].fs-cliccabile .casella::after{content:"";position:absolute;inset:-5px}
[data-risorsa^="slot-"].fs-cliccabile .casella:hover{transform:scale(1.25);border-color:var(--testo)}
[data-risorsa^="slot-"].fs-cliccabile .casella:focus-visible{outline:2px solid var(--testo);outline-offset:2px}
/* i bottoni che ci sono solo in Foundry: level up e incantesimi di classe */
.fs-azioni{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:10px}
.fs-bottone{padding:5px 14px;border-radius:999px;border:1px solid var(--filo-forte);background:var(--vetro-2);
  font:400 15px/1.2 var(--etichette);color:var(--testo);text-shadow:none;transition:background .15s,color .15s}
.fs-bottone:hover,.fs-bottone:focus-visible{background:var(--testo);color:var(--notte);outline:none}
.inc-testa{align-items:center;flex-wrap:wrap}
.inc-testa .fs-bottone{margin-left:auto;font-size:14px;padding:3px 12px}
/* ferite e cure: il cuore dei PF si apre nel pannello laterale (pf.mjs) */
.stemma--cuore.fs-cliccabile{cursor:pointer;transition:transform .1s}
.stemma--cuore.fs-cliccabile:hover{transform:scale(1.06)}
.stemma--cuore.fs-cliccabile:focus-visible{outline:2px solid var(--testo);outline-offset:4px;border-radius:12px}
.fs-pf-ora{margin:10px 0 0;display:flex;align-items:baseline;gap:12px}
.fs-pf-ora b{font:400 44px/1 var(--titoli);color:var(--testo)}
.fs-pf-ora span{font:400 15px var(--etichette);color:var(--testo-2)}
.fs-pf-aiuto{margin:12px 0 6px;font:italic 400 15px/1.35 var(--titoli);color:var(--testo-3)}
.fs-pf-casella{all:unset;box-sizing:border-box;display:block;width:100%;height:64px;padding:0 16px;border:2px solid var(--filo-forte);
  border-radius:14px;background:rgba(0,0,0,.35);text-align:center;font:400 38px/64px var(--titoli);color:var(--testo);caret-color:var(--testo)}
.fs-pf-casella:focus{border-color:var(--testo)}
.fs-pf-casella::placeholder{color:var(--testo-3)}
.fs-pf-fila{display:flex;gap:8px;margin-top:10px}
.fs-pf-bottone{flex:1;min-height:48px;border-radius:999px;border:1px solid var(--filo-forte);background:var(--vetro-2);text-align:center;
  font:400 19px/48px var(--etichette);color:var(--testo);transition:background .15s,color .15s}
.fs-pf-bottone:hover,.fs-pf-bottone:focus-visible{background:var(--testo);color:var(--notte);outline:none}
.fs-pf-ferita{border-color:#b9483a;background:rgba(185,72,58,.28)}
.fs-pf-cura{border-color:#6f9a5a;background:rgba(111,154,90,.26)}
.fs-pf-piccoli .fs-pf-bottone{flex:0 0 auto;min-height:36px;padding:0 16px;font-size:16px;line-height:36px}
.fs-pf-piccoli .fs-pf-temp{flex:1}
/* equipaggiare e sintonizzare: nel riquadro di un'arma o di un oggetto (equip.mjs) */
.fs-ogg{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 4px}
.fs-ogg-bottone{flex:1;min-width:130px;min-height:44px;border-radius:999px;border:1px solid var(--filo-forte);background:var(--vetro-2);
  text-align:center;font:400 18px/44px var(--etichette);color:var(--testo);transition:background .15s,color .15s}
.fs-ogg-primario{background:var(--testo);color:var(--notte);border-color:var(--testo)}
.fs-ogg-bottone:hover:not(:disabled),.fs-ogg-bottone:focus-visible{background:var(--testo);color:var(--notte);outline:none}
.fs-ogg-bottone:disabled{opacity:.45;cursor:not-allowed}
.fs-ogg-nota{flex-basis:100%;margin:2px 0 0;font:400 14px var(--etichette);color:var(--testo-3)}
/* i tiri dalla scheda (tiri.mjs): medaglioni, tiro salvezza, abilita', iniziativa */
.fs-tiro{cursor:pointer;transition:transform .1s,background .15s}
.fs-tiro:hover{transform:scale(1.05)}
.fs-tiro:focus-visible{outline:2px solid var(--testo);outline-offset:3px}
.abilita-voce.fs-tiro{border-radius:8px}
.abilita-voce.fs-tiro:hover{transform:none;background:var(--vetro-2)}
.medaglione-ts.fs-tiro:hover{transform:scale(1.2)}
/* un oggetto trascinato sopra la scheda (trascina.mjs) */
&.fs-rilascio::after{content:"";position:absolute;inset:6px;z-index:5;pointer-events:none;border:2px dashed var(--testo);border-radius:14px;
  background:rgba(255,255,255,.06)}
/* ── Daggerheart (dh/): il disegno e' quello del portale, qui solo i comandi e le carte sotto ── */
/* dopo il primo disegno niente entrata animata: la scheda si ridisegna a ogni cambio dell'attore */
&.fs-fermo :is(.testata,.pg-cuore,.pg-vita,.pg-schede,.pg-carte){animation:none}
.fs-tocca{cursor:pointer;transition:transform .1s,background .15s;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.fs-tocca:focus-visible{outline:2px solid var(--testo);outline-offset:3px}
.medaglione.fs-tocca:active,.stemma.fs-tocca:active{transform:scale(.94)}
.soglia.fs-tocca:hover{background:var(--vetro-2)}
.soglia.fs-tocca:active{background:rgba(185,72,58,.45)}
.medaglione.fs-fissato{background:var(--testo)}
.medaglione.fs-fissato>*{color:var(--notte)}
.casella.fs-tocca{position:relative}
.casella.fs-tocca::after{content:"";position:absolute;inset:-10px -3px}
.casella--rombo.fs-tocca::after{inset:-6px}
[data-risorsa="armatura"] .piena{background:#7f9ab5;border-color:#c0d2e4}
.sez-titolo.fs-con-bottone{display:flex;align-items:center;justify-content:space-between;gap:10px}
.sez-titolo .fs-bottone{font-size:14px;padding:5px 12px}
.esperienza.fs-tocca{padding-left:8px;padding-right:8px;margin:0 -8px}
.esperienza.fs-scelta{border-radius:6px;background:var(--speranza);color:var(--notte)}
.esperienza.fs-scelta b{color:var(--notte)}
.riga:has(.ic){cursor:pointer}
.fs-chips{display:flex;flex-wrap:wrap;gap:7px}
.fs-chip{padding:6px 13px;border-radius:999px;border:1px solid var(--filo);font:400 15px/1.2 var(--etichette);color:var(--testo-3)}
.fs-chip[aria-pressed="true"]{background:var(--testo);border-color:var(--testo);color:var(--notte)}
/* condizioni: chiuse, nel titolo si leggono quelle attive */
.sez--condizioni>summary{display:flex;align-items:baseline;gap:12px;margin:0;cursor:pointer;list-style:none}
.sez--condizioni>summary::-webkit-details-marker{display:none}
.sez--condizioni>summary::after{content:"";flex:none;width:8px;height:8px;margin:0 3px 0 auto;align-self:center;border:solid var(--testo-3);border-width:0 1.5px 1.5px 0;transform:translateY(-2px) rotate(45deg);transition:transform .15s}
.sez--condizioni[open]>summary::after{transform:translateY(2px) rotate(-135deg)}
.sez--condizioni[open]>summary{margin-bottom:12px}
.sez--condizioni>summary:focus-visible{outline:2px solid var(--testo);outline-offset:4px;border-radius:4px}
.fs-attive{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--testo)}
.sez--condizioni[open] .fs-attive{visibility:hidden}
.fs-effetto{margin:8px 0 0;font-size:15px;color:var(--testo-2)}
/* le carte: sotto a tutto, grandi abbastanza da leggerle; colonne uguali, una sola quando e' stretto */
.pg-carte{grid-area:carte;animation:sale .5s ease-out .24s both}
.pg--dh{grid-template-areas:"testata" "cuore" "vita" "schede" "carte"}
/* finestra media: ritratto e risorse affiancati, se no si apre e si vede solo il ritratto */
@container fs (min-width:700px) and (max-width:999.9px){
  .pg--dh{grid-template-columns:minmax(0,1.1fr) minmax(320px,1fr);column-gap:20px;align-items:start;grid-template-areas:"testata testata" "cuore vita" "schede schede" "carte carte"}
}
@container fs (min-width:1000px){
  .pg--dh{grid-template-columns:minmax(330px,1fr) minmax(380px,1.15fr) minmax(330px,1fr);column-gap:22px;
    grid-template-areas:"vita testata schede" "vita cuore schede" "capacita capacita capacita" "carte carte carte";grid-template-rows:auto 1fr auto auto}
  /* le capacita' sono tante (classe, stirpe, comunita'): una fascia sotto al ritratto, non in fondo alla colonna */
  .pg--dh :is(.pg-schede,.tab){display:contents}
  .pg--dh .tab-pannello{grid-area:schede;margin:0;animation:sale .5s ease-out .18s both}
  .pg--dh .tab-pannello[data-pannello="capacita"]{grid-area:capacita}
  &.fs-fermo .pg--dh .tab-pannello{animation:none}
  /* fermo in cima resterebbe dietro alle carte, che qui stanno sotto */
  .pg--dh .pg-cuore{position:relative;top:auto}
}
@container fs (min-width:700px){
  .pg--dh .sez--capacita{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 22px}
  .pg--dh .sez--capacita .riga{border:0}
  .pg--dh .sez--capacita>.sez-titolo{grid-column:1/-1}
}
@container fs (min-width:1000px){.pg--dh .sez--capacita{grid-template-columns:repeat(4,minmax(0,1fr))}}
/* tutte le carte della stessa misura, nel loadout e nel vault: tante colonne quante ne servono, da 3 a 5 */
.pg-carte .mazzo{display:flex;flex-wrap:wrap;justify-content:center;gap:22px 16px;align-items:flex-start}
@container fs (min-width:700px){.pg-carte .carta-posto{width:calc((100% - 16px*(var(--colonne,3) - 1))/var(--colonne,3));margin:0}}
@container fs (min-width:700px) and (max-width:999.9px){.pg-carte{--colonne:3!important}}
.carta-posto{display:flex;flex-direction:column;gap:10px;width:100%;max-width:380px;margin:0 auto}
.pg-carte .carta{display:block;width:100%;border-radius:14px}
.pg-carte .carta:hover{transform:none}
.pg-carte .carta-nome{display:none}
.pg-carte .mazzo--vault .carta{filter:none}
.pg-carte .mazzo--vault .carta img{filter:saturate(.55) brightness(.85)}
/* carte vere: spessore, ombra sul tavolo, inclinazione e riflesso (le variabili le scrive dh/carte-vive.mjs) */
.pg-carte .carta-posto{perspective:900px}
.pg-carte .carta:not(.carta--testo,.senza-img),.pg-carte .carta:not(.carta--testo,.senza-img):hover{border:0;
transform:rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg));transition:transform .18s ease-out,box-shadow .18s ease-out;
box-shadow:0 1px 0 rgba(255,255,255,.35) inset,0 2px 3px rgba(0,0,0,.5),calc(var(--ry,0deg)/1deg*-1.4px) calc(14px + var(--rx,0deg)/1deg*1.4px) 28px rgba(0,0,0,.55)}
.pg-carte .carta:not(.carta--testo,.senza-img)::after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;
background:radial-gradient(circle at var(--gx,50%) var(--gy,-10%),rgba(255,255,255,.3),rgba(255,255,255,.07) 35%,transparent 60%);mix-blend-mode:soft-light}
@media (prefers-reduced-motion:reduce){.pg-carte .carta:not(.carta--testo,.senza-img){transition:none}}
.carta-testo{display:none;padding:18px 18px 20px;text-align:left}
.carta-testo b{display:block;font:400 25px/1.1 var(--titoli);color:var(--testo)}
.carta-testo small{display:block;margin:3px 0 10px;font:400 15px var(--etichette);color:var(--testo-3)}
.carta-testo p{margin:0 0 8px;font-size:16px;line-height:1.45;color:var(--testo-2)}
.carta-testo strong{color:var(--testo);font-weight:600}
/* senza illustrazione la carta e' il suo testo, alta quanto serve */
.pg-carte .carta:is(.senza-img,.carta--testo){aspect-ratio:auto}
.pg-carte .carta:is(.senza-img,.carta--testo) .carta-testo{display:block}
.carta-comandi{display:flex;flex-wrap:wrap;gap:8px}
.carta-comandi .fs-ogg-bottone{min-width:0;flex:1 1 auto;padding:0 14px}
/* sul telefono: dentro la tab Scheda del companion, che ha gia' il quadro dietro */
&.fs-telefono .fs-fondo{display:none}
&.fs-telefono .schede-radice{padding:14px 14px 24px;-webkit-overflow-scrolling:touch}
&.fs-telefono .testata{padding:0 44px}
.pg-vita .fs-azioni{margin-top:14px}
/* riposi e livello su una riga sola, larghi uguali */
.pg-vita .fs-azioni .fs-bottone{flex:1 1 0;padding:6px 4px;font-size:15px;white-space:nowrap;text-align:center}
@container fs (min-width:700px){.pg--dh .testata-nome{font-size:clamp(34px,3.6cqw,54px);text-wrap:balance}.pg--dh .aureola{margin-bottom:-28px}}
&.fs-telefono .fs-bottone{padding:9px 16px}
&.fs-telefono .pg-vita .fs-azioni .fs-bottone{padding:10px 6px}
&.fs-telefono .casella{width:20px;height:20px}
&.fs-telefono .fila-caselle{gap:8px}
&.fs-telefono .fila{grid-template-columns:6.4em 1fr auto;padding:9px 0}
&.fs-telefono .medaglione-nome{font-size:clamp(11px,3vw,14px)}
&.fs-telefono .carta:hover,&.fs-telefono .ic:hover{transform:none}
/* ── D&D 5e sul telefono (dnd/): tiri al tocco, dadi vita, tiri contro la morte, concentrazione ── */
.abilita-voce.fs-tocca{border-radius:8px}
:is(.abilita-voce,.dato).fs-tocca:active{background:var(--vetro-2)}
.medaglione-ts.fs-tocca::after{content:"";position:absolute;inset:-9px}
:is(.abilita-voce,.dato,.medaglione-ts).fs-fissato{background:var(--testo);color:var(--notte)}
:is(.abilita-voce,.dato).fs-fissato :is(b,small,span){color:var(--notte)}
[data-risorsa^="slot-"] .casella.fs-tocca::after{inset:-8px -4px}
.fs-nota{margin:0 0 4px;font:italic 400 15px/1.35 var(--titoli);color:var(--testo-3)}
.fs-concentrato{margin:0;font:400 20px/1.25 var(--titoli);color:var(--testo)}
.sez--morte{border-color:#b9483a}
[data-risorsa="morte-failure"] .piena{background:#b9483a;border-color:#e0a79d}
:is(.sez--morte,.sez--concentrazione) .fs-azioni{justify-content:flex-start;margin-top:12px}
.info [data-risorsa="dadi-vita"]{grid-template-columns:1fr auto;margin-top:12px}
.info [data-risorsa="dadi-vita"] .fila-nome{display:none}
:is([data-risorsa="dadi-vita"],[data-risorsa="morte-success"]) .piena{background:var(--testo);border-color:var(--testo)}
&.fs-telefono :is(.inc-livello-testa,.inc-patto) .fila{grid-template-columns:auto;padding:0}
&.fs-telefono .pg--dnd .fs-ogg-bottone{min-width:0;flex:1 1 auto;padding:12px 16px;line-height:1.2}`;

// Fuori dalla cornice: la finestra di Foundry senza margini interni, il disegno arriva fino al bordo.
const FINESTRA = `.application.fs-scheda>.window-content{padding:0;overflow:hidden;background:#0e0d0b}`;

function scrivi(dest, dati, controlla, diversi) {
  const p = join(QUI, dest);
  const ora = existsSync(p) ? readFileSync(p) : null;
  const nuovo = Buffer.isBuffer(dati) ? dati : Buffer.from(dati);
  if (ora && ora.equals(nuovo)) return;
  diversi.push(dest);
  if (controlla) return;
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, nuovo);
}

/** Le schede d'esempio vengono da un tavolo vero: in questo repo, pubblico, il personaggio non ha il suo nome. */
const anonimo = (testo, a) => a !== "tests/fixtures/scheda-daggerheart.json" ? testo : testo
  .replace(/^( "nome": )".*"/m, '$1"Personaggio di prova"').replace(/^( "ritratto": )".*"/m, '$1"assets/ritratto.webp"');

export function sincronizza({ controlla = false } = {}) {
  const diversi = [];
  for (const [fonte, da, a] of TESTI) {
    const testo = anonimo(leggi(fonte, da), a);
    scrivi(a, a.endsWith(".json") ? testo : intestazione(fonte, da) + testo, controlla, diversi);
  }
  for (const [fonte, da, a] of BINARI) scrivi(a, leggi(fonte, da, true), controlla, diversi);
  scrivi(CSS[2], trasformaCss(`${leggi(CSS[0], CSS[1])}\n${leggi(CSS[0], CSS_DND)}`), controlla, diversi);
  return diversi;
}

/** Le fonti ci sono su questa macchina? (I test saltano il controllo se no.) */
export const fontiPresenti = () => Object.values(FONTI).every(({ repo }) => existsSync(join(repo, ".git")));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const controlla = process.argv.includes("--controlla");
  const diversi = sincronizza({ controlla });
  if (!diversi.length) console.log("Copie allineate.");
  else console.log(`${controlla ? "Indietro" : "Aggiornati"}:\n  ${diversi.join("\n  ")}`);
  if (controlla && diversi.length) process.exit(1);
}
