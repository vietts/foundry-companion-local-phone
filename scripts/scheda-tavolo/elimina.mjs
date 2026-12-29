/**
 * Armi e oggetti si tolgono dal riquadro della Scheda del tavolo. Niente finestra di conferma: il primo tocco su
 * «Elimina» cambia il testo del bottone, il secondo elimina (se il riquadro si chiude, si ricomincia da capo).
 */
export const AZIONI_ELIMINA = new Set(["togli-uno", "elimina"]);

export function azioniElimina(quantita, testi) {
  return [
    ...(Number(quantita) > 1 ? [{ azione: "togli-uno", testo: testi.uno, primario: false }] : []),
    { azione: "elimina", testo: testi.elimina, primario: false }
  ];
}

export async function applicaElimina(item, azione, bottone, testi) {
  if (bottone.disabled) return;
  if (azione === "elimina" && !bottone.dataset.sicuro) {
    bottone.dataset.sicuro = "1";
    bottone.textContent = testi.conferma;
    return;
  }
  bottone.disabled = true;
  try {
    if (azione === "elimina") await item.delete();
    else await item.update({ "system.quantity": Math.max(Number(item.system.quantity) - 1, 1) });
  } finally {
    bottone.disabled = false;
  }
}
