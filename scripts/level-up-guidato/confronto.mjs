/**
 * Il riepilogo «prima → dopo» del level up: solo cio' che cambia.
 * Foto = { livello, pfMax, slot: { spell1: {max}, …, pact: {max, livello} }, oggetti: [{id, name, type}] }.
 */
const ordinale = n => `${n}°`;
const etichettaSlot = chiave => chiave === "pact" ? "Slot del patto" : `Slot di ${ordinale(Number(chiave.replace("spell", "")))} livello`;
const valoreSlot = (chiave, s) => !s ? "0" : chiave === "pact" ? `${s.max ?? 0} di ${ordinale(s.livello ?? 0)}` : String(s.max ?? 0);

export function confronta(prima, dopo) {
  const righe = [];
  const riga = (etichetta, a, b) => { if (String(a) !== String(b)) righe.push({ etichetta, prima: String(a), dopo: String(b) }); };
  riga("Livello", prima.livello, dopo.livello);
  riga("Punti ferita massimi", prima.pfMax, dopo.pfMax);
  const chiavi = [...new Set([...Object.keys(prima.slot ?? {}), ...Object.keys(dopo.slot ?? {})])]
    .sort((a, b) => (a === "pact") - (b === "pact") || a.localeCompare(b, undefined, { numeric: true }));
  for (const k of chiavi) riga(etichettaSlot(k), valoreSlot(k, prima.slot?.[k]), valoreSlot(k, dopo.slot?.[k]));
  const vecchi = new Set((prima.oggetti ?? []).map(o => o.id));
  const nuovi = [...new Set((dopo.oggetti ?? []).filter(o => !vecchi.has(o.id)).map(o => o.name))];
  return { righe, nuovi };
}
