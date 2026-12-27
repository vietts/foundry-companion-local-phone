// COPIA di tavolo-daggerheart/.deploy/portale/schede-dh.mjs (feat/schede-competenze): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
// La pagina Schede: la scheda di un PG Daggerheart (la forma `scheda` del modulo ponte-dashboard). Puro.
// `opz.img(percorso)` da' l'URL di un'immagine di Foundry (o null), `opz.artCarta(nome)` l'arte di una carta.
import { tr, segna } from './lingua.js'
import { aureola, caselle, h, icona, maiusc, schede, segno, sezione, stemma, testata, val } from './schede-vista.mjs'

const NOMI_TRATTO = { agility: segna('Agilità'), strength: segna('Forza'), finesse: segna('Astuzia'), instinct: segna('Istinto'), presence: segna('Presenza'), knowledge: segna('Conoscenza') }
const tratto = (id) => (NOMI_TRATTO[id] ? tr(NOMI_TRATTO[id]) : maiusc(id))
const MONETE = { coins: segna('Monete'), handfuls: segna('Manciate'), bags: segna('Borse'), chests: segna('Forzieri') }
const TIPO_DANNO = { phy: segna('fisico'), mag: segna('magico') }

/** Il danno come lo scrive il ponte («prof×d8+1 mag») in parole, coi dadi moltiplicati per la competenza. */
export function dannoLeggibile(danno, competenza) {
  if (typeof danno !== 'string' || !danno) return ''
  const dadi = Number.isFinite(Number(competenza)) && competenza !== null ? String(competenza) : ''
  return danno
    .replace(/prof×/g, dadi)
    .replace(/\b(phy|mag)(?:\/(phy|mag))?\b/, (_, a, b) => [a, b].filter(Boolean).map((t) => tr(TIPO_DANNO[t])).join('/'))
}

const TIPO_CARTA = { ability: segna('Abilità'), spell: segna('Incantesimo'), grimoire: segna('Grimorio') }

function medaglione(t) {
  return h('div', { class: 'medaglione', 'data-tratto': t.id },
    h('span', { class: 'medaglione-valore' }, segno(t.valore) || '—'),
    h('span', { class: 'medaglione-nome' }, NOMI_TRATTO[t.id] ? tratto(t.id) : t.nome || t.id))
}

function soglie(s) {
  const { maggiore, grave } = s.soglie ?? {}
  return h('div', { class: 'soglie', 'aria-label': tr('Soglie di danno') },
    h('span', { class: 'soglia' }, h('b', {}, tr('Minore')), h('small', {}, tr('{n} PF', { n: 1 }))),
    h('span', { class: 'soglia-numero' }, val(maggiore)),
    h('span', { class: 'soglia' }, h('b', {}, tr('Maggiore')), h('small', {}, tr('{n} PF', { n: 2 }))),
    h('span', { class: 'soglia-numero' }, val(grave)),
    h('span', { class: 'soglia' }, h('b', {}, tr('Grave')), h('small', {}, tr('{n} PF', { n: 3 }))))
}

function riga({ nome, immagine, info, dettagli }) {
  return h('div', { class: 'riga' },
    icona({ nome, immagine, info }),
    h('div', { class: 'riga-testo' }, h('span', { class: 'riga-nome' }, nome), h('span', { class: 'riga-dettagli' }, dettagli.filter(Boolean).join(' · '))))
}

function carta(c, opz) {
  const arte = opz.artCarta(c.nome)
  const info = {
    titolo: c.nome,
    sotto: [maiusc(c.dominio), c.livello != null ? tr('livello {n}', { n: c.livello }) : null, TIPO_CARTA[c.tipo] ? tr(TIPO_CARTA[c.tipo]) : maiusc(c.tipo)].filter(Boolean).join(' · '),
    righe: c.richiamo != null ? [[tr('Richiamo'), String(c.richiamo)]] : [],
    testo: c.testo ?? '',
    arte,
  }
  return h('button', { type: 'button', class: `carta carta--${c.dominio ?? 'x'}`, 'data-carta': c.nome, 'aria-label': c.nome, info },
    arte ? h('img', { src: arte, alt: '', loading: 'lazy', decoding: 'async' }) : h('span', { class: 'carta-cornice' }, h('span', {}, c.nome)),
    h('span', { class: 'carta-nome' }, c.nome))
}

export function vistaDh(s, opz = {}) {
  const o = { img: (p) => p || null, artCarta: () => null, ...opz }
  const d = s.dh ?? {}
  const armi = d.armi ?? []
  const carte = d.carte ?? []
  const nelLoadout = carte.filter((c) => !c.nelVault)
  const nelVault = carte.filter((c) => c.nelVault)

  const equip = [
    sezione('armi', tr('Armi'), armi.map((a) => riga({
      nome: a.nome,
      immagine: o.img(a.icona),
      dettagli: [a.slot === 'secondaria' ? tr('Secondaria') : tr('Primaria'), tratto(a.tratto), a.gittata, dannoLeggibile(a.danno, d.competenza)],
      info: { titolo: a.nome, sotto: a.slot === 'secondaria' ? tr('Arma secondaria') : tr('Arma primaria'), righe: [[tr('Tratto'), a.tratto ? tratto(a.tratto) : val(a.tratto)], [tr('Gittata'), val(a.gittata)], [tr('Danno'), val(dannoLeggibile(a.danno, d.competenza))]], testo: a.testo ?? '' },
    }))),
    sezione('inventario', tr('Inventario'), (s.inventario ?? []).length
      ? h('div', { class: 'griglia' }, s.inventario.map((x) => icona({
          nome: x.nome, immagine: o.img(x.icona), etichetta: x.quantita > 1 ? x.quantita : null, segnata: x.equipaggiato,
          info: { titolo: x.nome, sotto: x.equipaggiato ? tr('Indossato') : maiusc(x.tipo), righe: x.quantita > 1 ? [[tr('Quantità'), String(x.quantita)]] : [], testo: x.testo ?? '' },
        })))
      : null),
    sezione('denaro', tr('Denaro'), (s.denaro ?? []).map((m) => h('span', { class: 'moneta' }, h('b', {}, String(m.valore)), ` ${MONETE[m.nome] ? tr(MONETE[m.nome]) : m.nome}`))),
  ]

  const corpoCarte = [
    sezione('loadout', tr('Nel loadout'), nelLoadout.length ? h('div', { class: 'mazzo' }, nelLoadout.map((c) => carta(c, o))) : null),
    sezione('vault', tr('Nel vault'), nelVault.length ? h('div', { class: 'mazzo mazzo--vault' }, nelVault.map((c) => carta(c, o))) : null),
  ]

  const corpoCapacita = sezione('capacita', tr('Capacità'), (s.capacita ?? []).map((c) => riga({
    nome: c.nome, immagine: o.img(c.icona), dettagli: [c.fonte, c.usi ? `${c.usi.valore}/${c.usi.max}` : null],
    info: { titolo: c.nome, sotto: c.fonte ?? '', righe: c.usi ? [[tr('Usi'), `${c.usi.valore}/${c.usi.max}`]] : [], testo: c.testo ?? '' },
  })))

  const pieno = (xs) => (xs.some(Boolean) ? xs : null)

  return h('article', { class: 'pg pg--dh' },
    testata(s, [
      [s.livello != null ? tr('Livello {n}', { n: s.livello }) : null, s.classe, s.sottoclasse].filter(Boolean).join(' · '),
      [s.stirpe, s.origine].filter(Boolean).join(' · '),
    ]),
    h('div', { class: 'pg-cuore' },
      h('div', { class: 'stemmi' },
        stemma('scudo', tr('Evasione'), d.evasione),
        stemma('scudo', tr('Armatura'), d.armatura?.punteggio, { sotto: d.armatura?.max ? tr('{segnati}/{max} segnati', { segnati: d.armatura.segnati ?? 0, max: d.armatura.max }) : null }),
        stemma('stendardo', tr('Competenza'), d.competenza)),
      aureola({ nome: s.nome, immagine: o.img(s.ritratto), medaglioni: (d.tratti ?? []).map(medaglione) })),
    h('div', { class: 'pg-vita' },
      sezione('soglie', tr('Soglie di danno'), soglie(d)),
      sezione('risorse', tr('Risorse'),
        caselle('pf', d.pf ?? {}, { titolo: tr('Punti ferita') }),
        caselle('stress', d.stress ?? {}, { titolo: tr('Stress') }),
        caselle('speranza', d.speranza ?? {}, { titolo: tr('Speranza'), forma: 'casella--rombo' })),
      sezione('esperienze', tr('Esperienze'), (d.esperienze ?? []).map((e) => h('div', { class: 'esperienza' }, h('span', {}, e.nome), h('b', {}, segno(e.valore)))))),
    h('div', { class: 'pg-schede' },
      schede([
        { id: 'equip', titolo: tr('Equipaggiamento'), corpo: pieno(equip) },
        { id: 'carte', titolo: tr('Carte'), corpo: pieno(corpoCarte) },
        { id: 'capacita', titolo: tr('Capacità'), corpo: corpoCapacita },
      ])))
}
