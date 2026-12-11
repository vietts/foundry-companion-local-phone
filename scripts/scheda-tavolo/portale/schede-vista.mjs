// COPIA di tavolo-daggerheart/.deploy/portale/schede-vista.mjs (feat/schede-slot-patto): non modificare qui,
// cambia l'originale e rifai `node tools/sincronizza-scheda.mjs`.
// La pagina Schede: i mattoni del disegno. Puro (niente DOM): le viste costruiscono un albero di nodi
// { tag, props, figli, info } che schede.js monta nel documento. Cosi' i test leggono il disegno senza browser.
//
// `info` e' la scheda descrittiva che si apre al tocco (come i riquadri di Baldur's Gate 3):
// { titolo, sotto, righe: [[etichetta, valore]], testo }.

/** Un nodo. I figli null/false/'' si scartano, gli array si appiattiscono. */
export function h(tag, props = {}, ...figli) {
  const { info, ...resto } = props ?? {}
  const n = { tag, props: resto, figli: figli.flat(Infinity).filter((f) => f !== null && f !== undefined && f !== false && f !== '') }
  if (info) n.info = info
  return n
}

/** Il primo nodo (in profondita') che soddisfa `pred`, o null. */
export function trova(n, pred) {
  if (!n || typeof n !== 'object') return null
  if (pred(n)) return n
  for (const f of n.figli ?? []) {
    const r = trova(f, pred)
    if (r) return r
  }
  return null
}

/** Tutti i nodi che soddisfano `pred`, in ordine di documento. */
export function tutti(n, pred, out = []) {
  if (!n || typeof n !== 'object') return out
  if (pred(n)) out.push(n)
  for (const f of n.figli ?? []) tutti(f, pred, out)
  return out
}

/** Il testo di un albero, spazi fra i pezzi. */
export function testoDi(n) {
  if (n == null) return ''
  if (typeof n === 'string' || typeof n === 'number') return String(n)
  return (n.figli ?? []).map(testoDi).join(' ')
}

/** Numero col segno, col meno tipografico: 2 → «+2», -1 → «−1». Vuoto se non e' un numero. */
export const segno = (v) => (typeof v !== 'number' || Number.isNaN(v) ? '' : v < 0 ? `−${Math.abs(v)}` : `+${v}`)

/** Un valore da mostrare: '—' se manca. */
export const val = (v) => (v === null || v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v)) ? '—' : String(v))

/** Prima lettera maiuscola. */
export const maiusc = (s) => (typeof s === 'string' && s ? s[0].toUpperCase() + s.slice(1) : '')

/**
 * Un'icona quadrata con cornice (inventario, carte, incantesimi, capacita'). Senza immagine: il monogramma.
 * `immagine` e' gia' un URL (vedi urlImmagine in schede.js), o null.
 */
export function icona({ nome, immagine, info, extra = {}, etichetta = null, segnata = false }) {
  return h('button', { type: 'button', class: `ic${segnata ? ' ic--segnata' : ''}`, 'aria-label': nome, info, ...extra },
    immagine ? h('img', { src: immagine, alt: '', loading: 'lazy', decoding: 'async' }) : h('span', { class: 'ic-mono' }, (nome || '?')[0]),
    etichetta != null ? h('span', { class: 'ic-num' }, String(etichetta)) : null)
}

/** Una fila di caselle: `max` caselle, le prime `piene` piene. `forma` e' una classe (casella--rombo…). */
export function caselle(risorsa, { valore, max }, { forma = '', titolo = '' } = {}) {
  const n = Number.isFinite(Number(max)) && Number(max) > 0 ? Number(max) : 0
  const p = Math.max(0, Math.min(n, Number(valore) || 0))
  return h('div', { class: 'fila', 'data-risorsa': risorsa },
    h('span', { class: 'fila-nome' }, titolo),
    h('span', { class: 'fila-caselle' }, Array.from({ length: n }, (_, i) => h('i', { class: `casella ${forma}${i < p ? ' piena' : ''}` }))),
    h('span', { class: 'fila-conto' }, `${p}/${n}`))
}

/** Una sezione con titolo; null se non ha contenuto (una sezione vuota non si disegna). */
export function sezione(id, titolo, ...contenuto) {
  const pieno = contenuto.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== '')
  if (!pieno.length) return null
  return h('section', { class: `sez sez--${id}`, 'data-sezione': id }, h('h2', { class: 'sez-titolo' }, titolo), pieno)
}

/** Le posizioni dei medaglioni sull'arco attorno al ritratto, in % del riquadro (da sinistra in basso a destra in basso). */
export function arco(n, { cx = 50, cy = 56, r = 39.5, da = 192, a = -12 } = {}) {
  return Array.from({ length: n }, (_, i) => {
    const g = ((da + ((a - da) * i) / Math.max(1, n - 1)) * Math.PI) / 180
    return { x: +(cx + r * Math.cos(g)).toFixed(2), y: +(cy - r * Math.sin(g)).toFixed(2) }
  })
}

/** Il ritratto con l'aureola dei medaglioni. `medaglioni`: nodi gia' fatti, uno per posto sull'arco. */
export function aureola({ nome: n, immagine, medaglioni }) {
  const nome = n == null ? '' : String(n)
  const posti = arco(medaglioni.length)
  return h('div', { class: 'aureola' },
    h('div', { class: 'aureola-anello' }),
    h('div', { class: 'ritratto', 'data-iniziale': (nome || '?')[0].toUpperCase() },
      immagine ? h('img', { src: immagine, alt: nome, decoding: 'async' }) : h('span', { class: 'ritratto-mono' }, (nome || '?')[0])),
    medaglioni.map((m, i) => h('div', { class: 'aureola-posto', style: `--x:${posti[i].x}%;--y:${posti[i].y}%` }, m)))
}

/** La testata: nome, riga di classe, riga di origine. */
export function testata(s, righe) {
  return h('header', { class: 'testata' },
    h('h1', { class: 'testata-nome' }, s.nome),
    righe.filter(Boolean).map((r) => h('p', { class: 'testata-riga' }, r)))
}

/** Scudo, cuore, stendardo: un numero dentro una forma. */
export function stemma(forma, etichetta, valore, { sotto = null, extra = {} } = {}) {
  return h('div', { class: `stemma stemma--${forma}`, ...extra },
    h('span', { class: 'stemma-etichetta' }, etichetta),
    h('span', { class: 'stemma-forma' }, h('span', { class: 'stemma-valore' }, val(valore))),
    sotto ? h('span', { class: 'stemma-sotto' }, sotto) : null)
}

/** Le schede (tab) del telefono: sul computer le sezioni stanno tutte in vista. */
export function schede(voci) {
  const piene = voci.filter((v) => v.corpo)
  return h('div', { class: 'tab' },
    h('nav', { class: 'tab-barra', role: 'tablist' },
      piene.map((v, i) => h('button', { type: 'button', role: 'tab', class: 'tab-voce', 'data-tab': v.id, 'aria-selected': i === 0 ? 'true' : 'false' }, v.titolo))),
    piene.map((v, i) => h('div', { class: 'tab-pannello', role: 'tabpanel', 'data-pannello': v.id, ...(i === 0 ? {} : { 'data-nascosto': '' }) }, v.corpo)))
}
