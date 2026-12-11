// Al posto di lingua.js del portale (che legge la lingua dalla pagina e i dizionari del portale): dentro Foundry la
// scheda del tavolo parla italiano, la lingua di Faglia. La frase italiana e' gia' il testo; {n} si riempie.
// Questo file NON viene dal portale: tools/sincronizza-scheda.mjs non lo tocca.
export function tr(frase, valori) {
  if (!valori) return frase;
  return frase.replace(/\{(\w+)\}/g, (intero, nome) => (Object.hasOwn(valori, nome) ? String(valori[nome]) : intero));
}

export function segna(frase) { return frase; }

export const locale = () => "it-IT";
