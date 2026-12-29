// COPIA di tavolo-daggerheart/.deploy/portale/schede-dnd.mjs (origin/main): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
// La pagina Schede: la scheda di un PG D&D 5e (la forma `scheda` del modulo ponte-dashboard). Puro.
// `opz.img(percorso)` da' l'URL di un'immagine di Foundry (o null).
import { tr, segna } from './lingua.js'
import { aureola, caselle, h, icona, maiusc, schede, segno, sezione, stemma, testata, val } from './schede-vista.mjs'

const NOMI_CAR = { str: segna('Forza'), dex: segna('Destrezza'), con: segna('Costituzione'), int: segna('Intelligenza'), wis: segna('Saggezza'), cha: segna('Carisma') }
const SIGLE_CAR = { str: segna('FOR'), dex: segna('DES'), con: segna('COS'), int: segna('INT'), wis: segna('SAG'), cha: segna('CAR') }
const sigla = (id) => (SIGLE_CAR[id] ? tr(SIGLE_CAR[id]) : id ?? '')
const MONETE = { pp: segna('mp'), gp: segna('mo'), ep: segna('me'), sp: segna('ma'), cp: segna('mr') }
const FONTE = { class: segna('Classe'), race: segna('Specie'), feat: segna('Talento'), background: segna('Background'), monster: segna('Mostro'), supernaturalGift: segna('Dono') }
const fonte = (f) => (FONTE[f] ? tr(FONTE[f]) : maiusc(f))
const PALLINO = { 0: '', 0.5: 'mezzo', 1: 'pieno', 2: 'doppio' }

function medaglione(c) {
  return h('div', { class: 'medaglione medaglione--car', 'data-car': c.id },
    h('span', { class: 'medaglione-valore' }, segno(c.mod) || '—'),
    h('span', { class: 'medaglione-punteggio' }, val(c.valore)),
    h('span', { class: 'medaglione-nome' }, sigla(c.id)),
    h('span', { class: `medaglione-ts${c.tsCompetente ? ' medaglione-ts--comp' : ''}`, title: tr('Tiro salvezza') }, segno(c.ts) || '—'))
}

function riga({ nome, immagine, info, dettagli }) {
  return h('div', { class: 'riga' },
    icona({ nome, immagine, info }),
    h('div', { class: 'riga-testo' }, h('span', { class: 'riga-nome' }, nome), h('span', { class: 'riga-dettagli' }, dettagli.filter(Boolean).join(' · '))))
}

/**
 * Si puo' lanciare adesso? Trucchetti, preparati e sempre preparati si', e anche quelli che non si preparano (innati, a
 * volonta', rituali: `modo`). Restano fuori quelli da slot o da patto non preparati.
 */
export const pronto = (x) => !x.livello || !!(x.preparato || x.sempre || (x.modo && x.modo !== 'pact'))

/** Per livello, prima quelli pronti, poi gli altri; dentro ogni gruppo in ordine alfabetico (come nel modulo Foundry). */
export const ordinaIncantesimi = (elenco) => [...elenco].sort((a, b) =>
  a.livello - b.livello || pronto(b) - pronto(a) || String(a.nome).localeCompare(String(b.nome), 'it'))

/** Il quadratino di un incantesimo non preparato e' in grigio, e il riquadro lo dice. */
function quadratino(x, o) {
  const ic = icona({
    nome: x.nome,
    immagine: o.img(x.icona),
    info: {
      titolo: x.nome,
      sotto: [x.scuola, x.livello === 0 ? tr('trucchetto') : tr('livello {n}', { n: x.livello })].filter(Boolean).join(' · '),
      righe: [[tr('Tempo'), val(x.tempo)], [tr('Gittata'), val(x.gittata)], [tr('Componenti'), val(x.componenti)],
        ...(x.concentrazione ? [[tr('Concentrazione'), tr('sì')]] : []), ...(x.rituale ? [[tr('Rituale'), tr('sì')]] : [])],
      testo: x.testo ?? '',
    },
  })
  if (!pronto(x)) ic.props.class += ' ic--spenta'
  return ic
}

function incantesimi(inc, o) {
  const elenco = ordinaIncantesimi(inc?.elenco ?? [])
  if (!elenco.length) return null
  const livelli = [...new Set(elenco.map((x) => x.livello))].sort((a, b) => a - b)
  const slotDi = new Map((inc.slot ?? []).map((s) => [s.livello, s]))
  return sezione('incantesimi', tr('Incantesimi'),
    h('div', { class: 'inc-testa' },
      inc.cd != null ? h('span', { class: 'inc-dato' }, h('small', {}, tr('CD')), h('b', {}, String(inc.cd))) : null,
      inc.attacco != null ? h('span', { class: 'inc-dato' }, h('small', {}, tr('Attacco')), h('b', {}, segno(inc.attacco))) : null),
    // gli slot del patto (warlock): tutti dello stesso livello, valgono per ogni incantesimo del patto
    inc.patto?.max ? h('div', { class: 'inc-patto' },
      h('span', { class: 'inc-livello-nome' }, inc.patto.livello ? tr('Patto · livello {n}', { n: inc.patto.livello }) : tr('Patto')),
      caselle('slot-pact', { valore: inc.patto.valore, max: inc.patto.max }, { forma: 'casella--tonda' })) : null,
    livelli.map((lv) => {
      const sl = slotDi.get(lv)
      return h('div', { class: 'inc-livello', 'data-livello': String(lv) },
        h('div', { class: 'inc-livello-testa' },
          h('span', { class: 'inc-livello-nome' }, lv === 0 ? tr('Trucchetti') : tr('Livello {n}', { n: lv })),
          sl ? caselle(`slot-${lv}`, { valore: sl.valore, max: sl.max }, { forma: 'casella--tonda' }) : null),
        h('div', { class: 'griglia' }, elenco.filter((x) => x.livello === lv).map((x) => quadratino(x, o))))
    }))
}

export function vistaDnd(s, opz = {}) {
  const o = { img: (p) => p || null, ...opz }
  const d = s.dnd ?? {}
  const pf = d.pf ?? {}

  const equip = [
    sezione('armi', tr('Armi'), (d.armi ?? []).map((a) => riga({
      nome: a.nome, immagine: o.img(a.icona), dettagli: [a.colpire, a.danno, a.gittata],
      info: { titolo: a.nome, sotto: tr('Arma'), righe: [[tr('Per colpire'), val(a.colpire)], [tr('Danno'), val(a.danno)], [tr('Gittata'), val(a.gittata)]], testo: a.testo ?? '' },
    }))),
    sezione('inventario', tr('Inventario'), (s.inventario ?? []).length
      ? h('div', { class: 'griglia' }, s.inventario.map((x) => icona({
          nome: x.nome, immagine: o.img(x.icona), etichetta: x.quantita > 1 ? x.quantita : null, segnata: x.equipaggiato,
          info: { titolo: x.nome, sotto: x.equipaggiato ? tr('Equipaggiato') : '', righe: x.quantita > 1 ? [[tr('Quantità'), String(x.quantita)]] : [], testo: x.testo ?? '' },
        })))
      : null),
    sezione('denaro', tr('Denaro'), (s.denaro ?? []).map((m) => h('span', { class: `moneta moneta--${m.nome}` }, h('b', {}, String(m.valore)), ` ${MONETE[m.nome] ? tr(MONETE[m.nome]) : m.nome}`))),
  ]

  const capacita = sezione('capacita', tr('Capacità'), (s.capacita ?? []).map((c) => riga({
    nome: c.nome, immagine: o.img(c.icona), dettagli: [fonte(c.fonte), c.usi ? `${c.usi.valore}/${c.usi.max}` : null],
    info: { titolo: c.nome, sotto: fonte(c.fonte), righe: c.usi ? [[tr('Usi'), `${c.usi.valore}/${c.usi.max}`]] : [], testo: c.testo ?? '' },
  })))

  const altro = [
    sezione('lingue', tr('Lingue'), (d.lingue ?? []).length ? h('p', { class: 'elenco' }, d.lingue.map(maiusc).join(', ')) : null),
    sezione('strumenti', tr('Strumenti'), (d.strumenti ?? []).length ? h('p', { class: 'elenco' }, d.strumenti.join(', ')) : null),
  ]
  const pieno = (xs) => (xs.some(Boolean) ? xs : null)

  return h('article', { class: 'pg pg--dnd' },
    testata(s, [
      [s.livello != null ? tr('Livello {n}', { n: s.livello }) : null, s.classe, s.sottoclasse].filter(Boolean).join(' · '),
      [s.stirpe, s.origine].filter(Boolean).join(' · '),
    ]),
    h('div', { class: 'pg-cuore' },
      h('div', { class: 'stemmi' },
        stemma('scudo', tr('CA'), d.ca),
        stemma('cuore', tr('PF'), pf.valore != null && pf.max != null ? `${pf.valore}/${pf.max}` : val(pf.max), { sotto: pf.temp ? tr('+{n} temporanei', { n: pf.temp }) : null }),
        stemma('stendardo', tr('Competenza'), segno(d.competenza) || null)),
      aureola({ nome: s.nome, immagine: o.img(s.ritratto), medaglioni: (d.caratteristiche ?? []).map(medaglione) })),
    h('div', { class: 'pg-vita' },
      h('div', { class: 'dati' },
        h('div', { class: 'dato' }, h('small', {}, tr('Iniziativa')), h('b', {}, segno(d.iniziativa) || '—')),
        h('div', { class: 'dato' }, h('small', {}, tr('Velocità')), h('b', {}, val(d.velocita))),
        h('div', { class: 'dato dato--occhio' }, h('small', {}, tr('Percezione passiva')), h('b', {}, val(d.percezionePassiva))),
        h('div', { class: 'dato' }, h('small', {}, tr('Dadi vita')), h('b', {}, val(d.dadiVita)))),
      sezione('abilita', tr('Abilità'), (d.abilita ?? []).length
        ? h('ul', { class: 'abilita' }, d.abilita.map((a) => h('li', { class: 'abilita-voce' },
            h('i', { class: `pallino ${PALLINO[a.competenza] ?? ''}`, title: a.competenza ? tr('Competente') : '' }),
            h('span', { class: 'abilita-nome' }, a.nome),
            h('small', { class: 'abilita-car' }, sigla(a.car)),
            h('b', { class: 'abilita-tot' }, segno(a.totale) || '—'))))
        : null)),
    h('div', { class: 'pg-schede' },
      schede([
        { id: 'equip', titolo: tr('Equipaggiamento'), corpo: pieno(equip) },
        { id: 'incantesimi', titolo: tr('Incantesimi'), corpo: incantesimi(d.incantesimi, o) },
        { id: 'capacita', titolo: tr('Capacità'), corpo: capacita },
        { id: 'altro', titolo: tr('Altro'), corpo: pieno(altro) },
      ])))
}

export { NOMI_CAR }
