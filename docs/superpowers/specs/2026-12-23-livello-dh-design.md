# Passaggio di livello guidato per Daggerheart — progetto

23/12/2026 · approvato da Francesco in conversazione.

## Perché

La finestra di Daggerheart è larga 1000 pixel e le carte si trascinano: sul telefono non si usa. Per D&D c'è già il
level up guidato; qui serve lo stesso, uguale su telefono e computer, dal bottone «Sali al livello» della scheda.

## Cosa fa

Una pagina alla volta: cosa ottieni → nuova Esperienza (livelli 2, 5, 8) → avanzamenti → tratti / Esperienze /
sottoclasse se servono → carta dominio (testo intero) → prima e dopo → «Conferma». Un livello alla volta.

## Strade considerate

1. Vestire la finestra del sistema, come per dnd5e: troppo larga, tre schede e trascinamento.
2. **Schermate nostre, dati e salvataggio del sistema — scelta.** `CharacterLevelup` prepara i dati (mai aperta),
   `DhLevelup` li rilegge e li convalida, `Actor#levelUp` salva.
3. Tutto nostro, salvataggio compreso: il punto fragile, scartata.

## Trappole evitate

- La finestra del sistema scrive `level.changed` all'apertura: qui la scheda non cambia fino a «Conferma».
- `Actor#levelUp` scrive a pezzi: si controlla tutto prima e, se fallisce, si toglie solo ciò che ha creato.
- Le scelte di un livello sono salvate per opzione e casella, senza rango: la stessa casella da due ranghi si
  sovrascrive. Si usa una casella libera, altrimenti l'opzione aspetta il livello dopo.
- Le traduzioni dei compendi tengono l'id: i doppioni si riconoscono dall'id, non solo dal nome.
- Telefono e computer insieme: prima di salvare si ricontrolla il livello.

## Fuori

Multiclasse (un bottone apre la finestra del sistema), compagno animale (lo chiede il sistema dopo il salvataggio),
scambio di una carta già posseduta, scendere di livello.
