/**
 * Le carte di dominio come carte vere: si inclinano sotto il mouse e, col dito, mentre si scorre. Qui si scrivono solo
 * quattro variabili CSS sulla carta; ombra, prospettiva e riflesso stanno in scheda-tavolo.css.
 */
const GRADI_MOUSE = 9;
const GRADI_SCORRI = 5;
const VIVA = ":is(.pg-carte, .fs-lu-mazzo) .carta:not(.carta--testo, .senza-img)";
const stretto = (v, m) => Math.min(Math.max(v, -m), m);

/** Puntatore dentro la carta (0…1 sui due lati) → inclinazione verso chi guarda e posto del riflesso. */
export function sottoIlMouse(x, y) {
  return { rx: (0.5 - y) * 2 * GRADI_MOUSE, ry: (x - 0.5) * 2 * GRADI_MOUSE, gx: x * 100, gy: y * 100 };
}

/** Distanza dal centro dello schermo (−1 in alto, 1 in basso): al centro la carta e' dritta, per leggerla. */
export function nelloScorrere(d) {
  const oltre = Math.sign(d) * Math.max(0, Math.abs(d) - 0.15) / 0.85;
  const k = stretto(oltre, 1);
  return { rx: k * -GRADI_SCORRI, ry: k * GRADI_SCORRI * 0.35, gx: 50 + k * 35, gy: 50 - k * 60 };
}

function scrivi(carta, v) {
  for (const [k, n, u] of [["--rx", v?.rx, "deg"], ["--ry", v?.ry, "deg"], ["--gx", v?.gx, "%"], ["--gy", v?.gy, "%"]]) {
    if (v) carta.style.setProperty(k, `${n.toFixed(2)}${u}`);
    else carta.style.removeProperty(k);
  }
}

/** Accende l'effetto su una cornice. @returns {() => void} da chiamare dopo ogni ridisegno */
export function carteVive(radice) {
  const win = radice.ownerDocument.defaultView;
  const fermo = win.matchMedia("(prefers-reduced-motion: reduce)");
  const dito = win.matchMedia("(hover: none)");
  let sopra = null, attesa = 0;

  const lascia = () => { if (sopra) scrivi(sopra, null); sopra = null; };
  radice.addEventListener("pointermove", ev => {
    if (ev.pointerType !== "mouse" || fermo.matches) return;
    // Si misura il posto della carta, che non si inclina: il bordo della carta inclinata si sposterebbe sotto il mouse.
    const carta = ev.target.closest?.(VIVA);
    if (carta !== sopra) lascia();
    if (!carta) return;
    sopra = carta;
    const p = carta.parentElement.getBoundingClientRect();
    scrivi(carta, sottoIlMouse(Math.min(Math.max((ev.clientX - p.left) / p.width, 0), 1),
      Math.min(Math.max((ev.clientY - p.top) / carta.offsetHeight, 0), 1)));
  }, { passive: true });
  radice.addEventListener("pointerleave", lascia);

  const scorri = () => {
    attesa = 0;
    if (!dito.matches || fermo.matches || !radice.isConnected) return;
    const r = radice.getBoundingClientRect();
    const misure = [...radice.querySelectorAll(VIVA)].map(c => [c, c.parentElement.getBoundingClientRect().top + c.offsetHeight / 2]);
    for (const [c, centro] of misure) {
      const d = (centro - (r.top + r.height / 2)) / (r.height / 2);
      if (Math.abs(d) < 2.2) scrivi(c, nelloScorrere(d));
    }
  };
  const chiedi = () => { attesa ||= win.requestAnimationFrame(scorri); };
  radice.addEventListener("scroll", chiedi, { passive: true });
  return chiedi;
}
