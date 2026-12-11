# Level up guidato nella Scheda del tavolo — progetto

11/12/2026 · approvato a voce da Francesco («top procedi») sulla strada 3.

## Perché

Le giocatrici di Faglia (D&D 5e 2024, dnd5e 6.1.2 su Foundry 14) fanno il level up al tavolo, con Francesco
vicino, un po' dal computer (Scheda del tavolo) e un po' dal telefono (Phone Companion). Oggi il percorso è un
misto di tre grafiche: il wizard di dnd5e (AdvancementManager, ora col vestito della scheda), il catalogo dei
compendi di dnd5e per le scelte da elenco (sul telefono già sostituito dalla nostra lista, `scripts/app/picker.mjs`)
e la nostra finestra degli incantesimi (`scripts/app/spell-step.mjs`). Molti titoli sono in inglese («Eldritch
Invocations», «Class Features», «Fighting Style») e metà dei passi non chiede niente ma va cliccata. Le giocatrici
«non capiscono una mazza»: serve un percorso unico, con inizio e fine chiari, tutto nella grafica della scheda.

## Obiettivi

- Un solo percorso, stessa grafica e stessa logica su computer e telefono, nel vestito della Scheda del tavolo
  (vetro scuro, quadro sfocato del PG, IM Fell; vedi `styles/tema-tavolo.css`).
- Pagina d'apertura «Cosa ottieni»: tutto ciò che arriva al nuovo livello, con segnato cosa va scelto.
- Passi uno per pagina, con barra dei passi e nomi in italiano; ogni passo con una riga che dice cosa fare.
- I passi senza scelta (valori di scala: «Eldritch Invocations Known», «Sneak Attack», «Aura Distance»…) non si
  cliccano: compaiono nell'apertura e nel riepilogo.
- Le scelte da elenco (suppliche, talenti, stile di combattimento) con la nostra lista anche su computer.
- Riepilogo finale «prima → dopo» (livello, PF, slot, privilegi nuovi, cosa ha scelto), poi il bottone per gli
  incantesimi (la finestra esistente; oggi si apre già da sola dopo il level up).

## Non obiettivi

- La creazione del personaggio (modulo `creazione-pg` sulla VPS): fuori, anche se il lavoro potrà servirle dopo.
- Aggiungere una seconda classe (multiclasse): il bottone sale solo nelle classi che il PG ha già.
- Spiegazioni lunghe o tutorial: al tavolo spiega Francesco; basta una riga per passo.
- Cambiare regole: le regole e i dati restano quelli di dnd5e.

## Anti-obiettivi (fallimento anche se «funziona»)

- Il salvataggio diventa nostro e perde o sporca dati («ci sono sempre problemi»): il salvataggio resta di dnd5e.
- Resta visibile una finestra o un catalogo con la grafica di dnd5e, o testo inglese dove esiste l'italiano.
- I PG che non usano la Scheda del tavolo cambiano comportamento.

## Vincoli

- Foundry 14 (ApplicationV2), dnd5e 6.1.2, Phone Companion 0.10.1 (`~/Repo/foundry-companion-local-phone`, ramo
  `feat/scheda-faglia-desktop`; sulla VPS gira il ramo WIP + i commit della scheda, vedi memoria
  `foundry_scheda_faglia_desktop.md`). Carolingian UI non è attivo in Faglia.
- Il wizard di dnd5e: `dnd5e.applications.advancement.AdvancementManager`, creato con `forLevelChange(actor,
  classId, 1)` (`scripts/app/level-up.mjs`). Ha `steps` (ognuno con `type`, `flow.advancement` di tipo
  HitPoints / ItemGrant / ItemChoice / ScaleValue / AbilityScoreImprovement / Subclass / Trait…, `automatic`),
  `step` corrente, azioni `next` / `previous` / `restart` / `complete` sui bottoni del suo `nav`, lavora su un
  `clone` dell'attore e scrive tutto alla fine con `performBulkUpdate` (hook `dnd5e.preAdvancementManagerComplete`
  con updates, toCreate, toUpdate, toDelete, poi `dnd5e.advancementManagerComplete`). Chiudendolo chiede conferma.
- Il companion blocca già le copie doppie degli incantesimi lanciati dagli oggetti (`scripts/app/doppioni.mjs`).
- Vale solo per i PG con la Scheda del tavolo (`usaSchedaTavolo` in `scripts/scheda-tavolo/tema.mjs`); sul telefono
  oggi il companion ha il tema chiaro: il level up guidato prende il vestito scuro anche lì, a tutto schermo.
- Finestre staccate di v14: usare `element.ownerDocument`, mai il `document` globale.

## Strade considerate

1. **Vestire tutto quello che c'è** (wizard dnd5e + nostra lista ovunque + una riga per passo). Il più rapido, ma
   ordine e forma dei passi restano di dnd5e: più ordinato, non guidato.
2. **Level up tutto nostro** (schermate nostre, leggiamo gli avanzamenti e scriviamo noi). Coerenza totale, ma ogni
   tipo di avanzamento va rifatto e il salvataggio diventa nostro: proprio il punto fragile.
3. **La nostra cornice, il motore di dnd5e sotto** — **scelta**. La nostra finestra guida (apertura, barra, righe,
   riepilogo), dentro lavora il wizard di dnd5e che salva. Per le giocatrici è un percorso solo nostro; il rischio
   sul salvataggio resta basso.

## Come (deciso con Francesco)

- Percorso: **Cosa ottieni → passi con scelta, uno per pagina → Fine (riepilogo) → incantesimi**.
- Barra dei passi in alto, nomi italiani; i passi senza scelta saltati e mostrati in apertura e riepilogo.
- Scelte da elenco con la nostra lista, nel vestito della scheda.
- Uguale su computer e telefono (sul telefono a tutto schermo), solo per i PG con la Scheda del tavolo.

## Lasciato a chi costruisce (mie proposte)

- **Come avvolgere il wizard.** Proposta: il wizard di dnd5e resta la finestra (è lui che tiene stato e salvataggio),
  ma noi ne prendiamo la forma con gli hook di render: sopra il suo contenuto la nostra barra dei passi e la riga di
  guida; l'apertura «Cosa ottieni» come prima pagina nostra prima di far partire il primo passo; i passi senza scelta
  fatti avanzare da soli (stesso effetto del clic su «Passo successivo»); il riepilogo come pagina nostra dopo
  l'ultimo passo, prima di «Completa», costruito confrontando l'attore con il clone. Alternativa se l'iniezione è
  fragile: una nostra finestra che ospita l'elemento del wizard.
- **Nomi italiani:** dizionario per tipo di avanzamento («Punti ferita», «Privilegi di classe», «Scegli: …»,
  «Talento o punteggi», «Sottoclasse») più traduzioni dei titoli inglesi noti dei compendi PHB 2024 usati in Faglia
  («Eldritch Invocations» → «Suppliche occulte», «Fighting Style» → «Stile di combattimento», ecc.); se un titolo non
  è nel dizionario resta com'è.
- **Punti ferita:** due bottoni grandi «Prendi la media (+N)» e «Tira il dado», media già scelta.
- **Contenuti dell'apertura:** PF previsti (media), slot nuovi (dalla tabella degli slot del livello), privilegi in
  arrivo (nomi dagli ItemGrant), cose da scegliere (ItemChoice, ASI, sottoclasse), valori di scala che crescono
  («Attacco furtivo 2d6 → 3d6»), incantesimi in più se il PG è incantatore.
- **Lista delle scelte su computer:** riusare `picker.mjs` (oggi attivo solo con `body.fcp-active`) anche su desktop
  per i PG con la Scheda del tavolo, col vestito `fs-tema`.
- **Telefono:** lo stesso codice; la cornice a tutto schermo come la finestra degli incantesimi sul telefono.
- **Verifica:** prova vera su un PG come l'11/12 (copia degli attori sulla VPS, sali, ricarica per vedere che ha
  salvato, scendi, confronto campo per campo), su almeno un warlock (scelte da elenco + valori di scala) e un PG con
  solo privilegi (Willow o Femke); più test unitari sulle parti pure (dizionario, riassunto dei passi, prima/dopo).

## Risposte alla lettura del costruttore (11/12)

- **Telefono, quali PG.** Il level up guidato vale per i PG con la Scheda del tavolo (flag `core.sheetClass` =
  `foundry-companion-local-phone.SchedaTavoloDnd`) **anche sul telefono**: serve una porta nuova che legge solo il
  flag e ignora `body.fcp-active`. `usaSchedaTavolo` resta com'è (vestito desktop, apertura incantesimi dopo il
  riposo lungo): chi lo usa oggi non cambia. I PG senza Scheda sul telefono tengono il wizard chiaro di oggi.
  *(Deciso con Francesco: «uguale su computer e telefono, solo per i PG con la Scheda».)*
- **Nomi italiani.** Verificato sui compendi di Faglia: i nomi di privilegi, suppliche e stili sono già italiani
  (Attacco extra, Aura di protezione, Colpo astuto, Memorizzare incantesimi, Deflagrazione agonizzante, Tiro…). In
  inglese sono solo i **titoli degli avanzamenti** («Class Features», «Fighting Style», «Eldritch Invocations», «Sneak
  Attack»…): il dizionario copre solo quelli.
- **Lista delle scelte su computer: dove vale.** *Mia scelta:* solo durante un level up guidato aperto (si tiene
  traccia del wizard attivo), così fuori dal level up non cambia niente.
- **Ramo e prova.** *Mia scelta:* si lavora su `feat/scheda-faglia-desktop`; per la VPS i commit si portano nel
  pacchetto di deploy (ramo WIP + commit della scheda) come finora, con copia del modulo prima. La prova vera si fa
  nel mondo Faglia, con copia degli attori sulla VPS prima e PG rimesso identico dopo, come l'11/12 (Francesco l'ha
  già accettato per quella prova).
