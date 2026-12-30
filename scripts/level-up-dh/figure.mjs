/** Il nome del file dell'illustrazione di una carta di dominio, comunque sia arrivata. */
import { fileCarta, fileDaOrigine } from "../scheda-tavolo/dh/disegno.mjs";

export function fileDellaCarta({ uuid, origine, name, system } = {}) {
  return fileDaOrigine(uuid) ?? fileDaOrigine(origine) ?? fileCarta(name, system?.domain);
}
