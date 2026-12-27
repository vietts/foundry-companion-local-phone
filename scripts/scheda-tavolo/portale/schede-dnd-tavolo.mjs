// COPIA di tavolo-daggerheart/.deploy/portale/schede-dnd-tavolo.mjs (origin/main): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
// La scheda D&D con l'impaginazione di quella Daggerheart: incantesimi a righe col nome in vista, lingue e strumenti sotto
// le abilita' (le fasce larghe le fa schede-dnd.css). Puro. Sta a parte da `vistaDnd` perche' il modulo Foundry la copia.
import { vistaDnd } from './schede-dnd.mjs'
import { h, trova, tutti } from './schede-vista.mjs'

const conClasse = (c) => (n) => (n.props?.class ?? '').split(' ').includes(c)

/** Il quadratino di un incantesimo → una riga intera, toccabile, con tempo, gittata, concentrazione e rituale. */
function rigaIncantesimo(ic) {
  const [tempo, gittata, , ...segni] = ic.info.righe
  const dettagli = [tempo[1], gittata[1]].filter((x) => x !== '—').concat(segni.map(([etichetta]) => etichetta))
  return h('button', { type: 'button', class: 'riga riga--inc', 'aria-label': ic.info.titolo, info: ic.info },
    h('span', { class: ic.props.class, 'data-iniziale': ic.info.titolo[0] }, ic.figli),
    h('span', { class: 'riga-testo' }, h('span', { class: 'riga-nome' }, ic.info.titolo), h('span', { class: 'riga-dettagli' }, dettagli.join(' · '))))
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
  for (const livello of tutti(albero, conClasse('inc-livello'))) {
    const griglia = trova(livello, conClasse('griglia'))
    griglia.props.class = 'inc-righe'
    griglia.figli = griglia.figli.map(rigaIncantesimo)
    // richiudibile: nel titolo restano il nome del livello e gli slot
    const testa = trova(livello, conClasse('inc-livello-testa'))
    testa.tag = 'summary'
    livello.tag = 'details'
    livello.props.open = true
  }
  altroSottoLeAbilita(albero)
  return albero
}
