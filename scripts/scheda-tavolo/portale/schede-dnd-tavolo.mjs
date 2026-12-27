// COPIA di tavolo-daggerheart/.deploy/portale/schede-dnd-tavolo.mjs (feat/schede-cariche): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
// La scheda D&D con l'impaginazione di quella Daggerheart: incantesimi a righe col nome in vista, lingue e strumenti sotto
// le abilita' (le fasce larghe le fa schede-dnd.css). Puro. Sta a parte da `vistaDnd` perche' il modulo Foundry la copia.
import { tr, segna } from './lingua.js'
import { vistaDnd } from './schede-dnd.mjs'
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
  const info = { ...ic.info, righe: [...ic.info.righe,
    ...(sempre ? [[tr('Preparazione'), sempre]] : []), ...(x.fonte ? [[tr('Fonte'), x.fonte]] : []), ...(usi ? [[tr('Usi'), usi]] : [])] }
  return h('button', { type: 'button', class: 'riga riga--inc', 'aria-label': info.titolo, info },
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

/** Lingue e strumenti sono due righe: non meritano una tab, stanno sotto le abilita'. */
function altroSottoLeAbilita(albero) {
  const tab = trova(albero, conClasse('tab'))
  const pannello = trova(tab, (n) => n.props?.['data-pannello'] === 'altro')
  if (!pannello) return
  const eraAperto = !('data-nascosto' in pannello.props)
  tab.figli = tab.figli.filter((n) => n !== pannello)
  const barra = trova(tab, conClasse('tab-barra'))
  barra.figli = barra.figli.filter((n) => n.props['data-tab'] !== 'altro')
  if (eraAperto && barra.figli.length) {
    barra.figli[0].props['aria-selected'] = 'true'
    delete tab.figli[1].props['data-nascosto']
  }
  trova(albero, conClasse('pg-vita')).figli.push(...pannello.figli)
}

export function vistaDndTavolo(s, opz = {}) {
  const albero = vistaDnd(s, opz)
  const elenco = s.dnd?.incantesimi?.elenco ?? []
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
  altroSottoLeAbilita(albero)
  const usi = cariche(s)
  // subito sotto i numeri (iniziativa, velocita'...): sono cose che si spendono giocando
  if (usi) trova(albero, conClasse('pg-vita')).figli.splice(1, 0, usi)
  return albero
}
