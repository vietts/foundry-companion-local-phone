/** Le carte escono da un mazzo in fondo alla pagina e vanno al loro posto, una dopo l'altra. */
export function dalMazzo(mazzo, pagina) {
  const view = mazzo.ownerDocument.defaultView;
  if (view.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = pagina.getBoundingClientRect();
  [...mazzo.children].forEach((posto, i) => {
    if (!posto.animate) return;
    const r = posto.getBoundingClientRect();
    const dx = box.left + box.width / 2 - (r.left + r.width / 2);
    const dy = box.bottom - r.height / 3 - (r.top + r.height / 2);
    const giro = ((i % 5) - 2) * 4;
    // Le prime stanno sopra: il mazzo si sfoglia.
    posto.animate([
      { transform: `translate(${dx}px, ${dy}px) rotate(${giro}deg) scale(.55)`, opacity: 0, zIndex: 40 - i },
      { opacity: 1, offset: 0.2 },
      { transform: `translate(${dx * -0.03}px, ${dy * -0.03}px) rotate(${giro * -0.15}deg) scale(1.03)`, offset: 0.82 },
      { transform: "none", opacity: 1, zIndex: 40 - i }
    ], { duration: 620, delay: Math.min(i, 14) * 90, easing: "cubic-bezier(.2,.75,.25,1)", fill: "backwards" });
  });
}
