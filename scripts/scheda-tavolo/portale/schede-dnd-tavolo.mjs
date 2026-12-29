// COPIA di tavolo-daggerheart/.deploy/portale/schede-dnd-tavolo.mjs (origin/main): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
// La scheda D&D con l'impaginazione di quella Daggerheart: incantesimi a righe col nome in vista, abilita' a tutta
// larghezza sotto il ritratto, lingue e strumenti sotto l'inventario (le fasce le fa schede-dnd.css). Puro. Sta a parte da `vistaDnd` perche' il modulo Foundry la copia.
import { tr, segna } from './lingua.js'
import { ordinaIncantesimi, vistaDnd } from './schede-dnd.mjs'
import { caselle, h, sezione, trova, tutti } from './schede-vista.mjs'

/** I codici di recupero di Foundry. */
const RECUPERO = { sr: segna('riposo breve'), lr: segna('riposo lungo'), day: segna('ogni giorno'), dawn: segna('all’alba'), dusk: segna('al tramonto') }
const recupero = (u) => (RECUPERO[u?.recupero] ? tr(RECUPERO[u.recupero]) : null)
const conto = (u) => [`${u.valore}/${u.max}`, recupero(u)].filter(Boolean).join(' · ')

const conClasse = (c) => (n) => (n.props?.class ?? '').split(' ').includes(c)

/** Il quadratino di un incantesimo → una riga intera, toccabile, con tempo, gittata, concentrazione e rituale. */
function rigaIncantesimo(ic, x = {}) {
  const [tempo, gittata, , ...segni] = ic.info.righe
  const sempre = x.sempre ? tr('Sempre preparato') : null
  const da = x.fonte ? tr('da {nome}', { nome: x.fonte }) : null
  const dettagli = [tempo[1], gittata[1]].filter((v) => v !== '—').concat(segni.map(([etichetta]) => etichetta), sempre ?? [], da ?? [])
  const usi = x.usi ? conto(x.usi) : null
  const spento = ic.props.class.split(' ').includes('ic--spenta')
  const info = { ...ic.info, righe: [...ic.info.righe,
    ...(sempre || spento ? [[tr('Preparazione'), sempre ?? tr('Non preparato')]] : []), ...(x.fonte ? [[tr('Fonte'), x.fonte]] : []), ...(usi ? [[tr('Usi'), usi]] : [])] }
  return h('button', { type: 'button', class: spento ? 'riga riga--inc riga--spenta' : 'riga riga--inc', 'aria-label': info.titolo, info },
    h('span', { class: x.sempre ? `${ic.props.class} ic--sempre` : ic.props.class, 'data-iniziale': info.titolo[0] }, ic.figli),
    h('span', { class: 'riga-testo' }, h('span', { class: 'riga-nome' }, info.titolo), h('span', { class: 'riga-dettagli' }, dettagli.join(' · ')),
      usi ? h('span', { class: 'riga-cariche' }, usi) : null))
}

/**
 * Tutto quello che si usa un tot di volte, in un posto solo: capacita', oggetti e incantesimi con cariche proprie.
 * Una riga per risorsa (l'incantesimo lanciato da un oggetto usa le cariche dell'oggetto, che c'e' gia').
 * `data-risorsa="uso-<oggetto>[-<attivita>]"`: nel modulo Foundry toccare una casella la spende.
 */
function cariche(s) {
  const d = s.dnd ?? {}
  const viste = new Set()
  const righe = [...(s.capacita ?? []), ...(d.armi ?? []), ...(s.inventario ?? []), ...(d.incantesimi?.elenco ?? [])]
    .flatMap((x) => {
      const u = x.usi
      if (!u) return []
      const chiave = u.id ? [u.id, u.attivita].filter(Boolean).join('-') : x.nome
      if (viste.has(chiave)) return []
      viste.add(chiave)
      return [h('div', { class: 'carica' },
        h('span', { class: 'carica-testo' }, h('span', { class: 'carica-nome' }, x.nome), h('small', {}, recupero(u))),
        // oltre le sei caselle (Imposizione delle mani: 25) basta il numero
        u.max <= 6 ? caselle(u.id ? `uso-${chiave}` : 'uso', u, { forma: 'casella--tonda' }) : h('b', { class: 'carica-conto' }, `${u.valore}/${u.max}`))]
    })
  return sezione('cariche', tr('Cariche'), righe)
}

/** Cosa fa ogni proprieta' di padronanza (regole 2024), in breve. */
const PADRONANZA = {
  cleave: segna('Se colpisci in mischia, attacchi anche una seconda creatura entro 1,5 m dalla prima (senza modificatore al danno). Una volta per turno.'),
  graze: segna('Se manchi, fai comunque danni pari al modificatore della caratteristica.'),
  nick: segna('L’attacco extra delle armi leggere fa parte dell’azione di Attacco, non usa l’azione bonus. Una volta per turno.'),
  push: segna('Se colpisci, spingi il bersaglio (Grande o più piccolo) fino a 3 m.'),
  sap: segna('Se colpisci, il bersaglio ha svantaggio al suo prossimo tiro per colpire.'),
  slow: segna('Se fai danni, la velocità del bersaglio cala di 3 m fino al tuo prossimo turno.'),
  topple: segna('Se colpisci, il bersaglio fa un tiro salvezza su Costituzione o cade prono.'),
  vex: segna('Se fai danni, hai vantaggio al prossimo attacco contro lo stesso bersaglio.'),
}

/** Padronanza delle armi e competenze in armi e armature. Senza i dati (scheda vecchia) non c'e'. */
function competenze(c) {
  if (!c) return null
  const righe = (c.padronanze ?? []).map((p) => {
    const testo = PADRONANZA[p.proprieta] ? tr(PADRONANZA[p.proprieta]) : ''
    return h('button', { type: 'button', class: 'padronanza', info: { titolo: p.etichetta ?? p.nome, sotto: p.nome, righe: [], testo } },
      h('span', { class: 'padronanza-nome' }, p.nome, p.etichetta ? h('b', {}, p.etichetta) : null),
      testo ? h('small', {}, testo) : null)
  })
  const fila = (titolo, voci) => h('p', { class: 'competenza-fila' }, h('b', {}, titolo), ' ', voci?.length ? voci.join(', ') : tr('nessuna'))
  return sezione('competenze', tr('Padronanze e competenze'),
    righe.length ? h('div', { class: 'padronanze' }, righe) : h('p', { class: 'competenza-fila' }, h('b', {}, tr('Padronanza d’armi')), ' ', tr('nessuna')),
    fila(tr('Armi'), c.armi), fila(tr('Armature'), c.armature))
}

const pannelloDi = (tab, id) => trova(tab, (n) => n.props?.['data-pannello'] === id)

/** Lingue e strumenti sono due righe: non meritano una tab, stanno sotto l'inventario. */
function altroSottoLInventario(albero) {
  const tab = trova(albero, conClasse('tab'))
  const pannello = pannelloDi(tab, 'altro')
  if (!pannello) return
  const equip = pannelloDi(tab, 'equip')
  if (!equip) return
  const eraAperto = !('data-nascosto' in pannello.props)
  tab.figli = tab.figli.filter((n) => n !== pannello)
  const barra = trova(tab, conClasse('tab-barra'))
  barra.figli = barra.figli.filter((n) => n.props['data-tab'] !== 'altro')
  if (eraAperto && barra.figli.length) {
    barra.figli[0].props['aria-selected'] = 'true'
    delete tab.figli[1].props['data-nascosto']
  }
  const denaro = equip.figli.findIndex((n) => n.props?.['data-sezione'] === 'denaro')
  equip.figli.splice(denaro < 0 ? equip.figli.length : denaro, 0, ...pannello.figli)
}

/** Le abilita' escono dalla colonna di sinistra: hanno una fascia loro, sotto il ritratto. */
function abilitaInFascia(albero) {
  const vita = trova(albero, conClasse('pg-vita'))
  const abilita = vita.figli.find((n) => n.props?.['data-sezione'] === 'abilita')
  if (!abilita) return
  vita.figli = vita.figli.filter((n) => n !== abilita)
  albero.figli.splice(albero.figli.indexOf(vita) + 1, 0, abilita)
}

export function vistaDndTavolo(s, opz = {}) {
  const albero = vistaDnd(s, opz)
  // lo stesso ordine di vistaDnd: ogni quadratino si abbina alla sua voce per posizione
  const elenco = ordinaIncantesimi(s.dnd?.incantesimi?.elenco ?? [])
  for (const livello of tutti(albero, conClasse('inc-livello'))) {
    const griglia = trova(livello, conClasse('griglia'))
    griglia.props.class = 'inc-righe'
    const suoi = elenco.filter((x) => String(x.livello) === livello.props['data-livello'])
    griglia.figli = griglia.figli.map((ic, i) => rigaIncantesimo(ic, suoi[i]))
    // richiudibile: nel titolo restano il nome del livello e gli slot
    const testa = trova(livello, conClasse('inc-livello-testa'))
    testa.tag = 'summary'
    livello.tag = 'details'
    livello.props.open = true
  }
  altroSottoLInventario(albero)
  abilitaInFascia(albero)
  const d = s.dnd ?? {}
  // ispirazione eroica: un pallino sotto CA, PF e competenza (nel modulo Foundry si tocca)
  if (d.ispirazione != null) {
    const cuore = trova(albero, conClasse('pg-cuore'))
    cuore.figli.splice(1, 0, h('div', { class: 'ispirazione' },
      caselle('ispirazione', { valore: d.ispirazione ? 1 : 0, max: 1 }, { forma: 'casella--tonda', titolo: tr('Ispirazione eroica') })))
  }
  const comp = competenze(d.competenze)
  const pannello = comp && pannelloDi(albero, 'capacita')
  if (pannello) pannello.figli.unshift(comp)
  const usi = cariche(s)
  // subito sotto i numeri (iniziativa, velocita'...): sono cose che si spendono giocando
  if (usi) trova(albero, conClasse('pg-vita')).figli.splice(1, 0, usi)
  return albero
}
