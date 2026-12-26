# Verifiche dentro Foundry

Cose che i test con `node --test` non coprono. Da rifare dopo ogni modifica che le tocca.

## Prima del tavolo (ogni release)

Su un telefono vero (almeno un iPhone e un Android), giocatore senza canvas, GM sul portatile.

**Ingresso**
1. QR di una carta appena stampata: pagina «Ciao, sei …» con ritratto, poi la stessa schermata mentre Foundry carica, poi la Mappa. Nessuna pagina di Foundry, nessuna domanda, nessun avviso rosso.
2. Carta vecchia (password cambiata): «Questa carta non vale più» con Riprova.
3. Finestra «Accessi della giornata dal vivo» senza indirizzo di accesso: avviso rosso e, se `/accesso/` risponde, il pulsante per usarla.
4. Ristampa con un giocatore collegato: la conferma lo nomina; non spuntato di default.

**Scheda e tiri (dnd5e)**
5. Tocco su caratteristica, salvezza, abilità: il tiro parte; con Vantaggio il dado è doppio, poi la barra torna su Normale.
6. Privilegio con più attività (es. Incanalare Divinità): ogni «Usa» parte.
7. Attacco con Vantaggio dalla scheda Azioni: la finestra di dnd5e si apre già su Vantaggio.
8. Iniziativa dal telefono col token già in combattimento: nessun combattente nuovo nel tracker; toccata due volte, sempre uno.
9. PF: tre «−» rapidi tolgono 3; doppio tocco su Danno lo applica una volta.

**Scheda e tiri (Daggerheart)**
10. Reazione per una prova, poi un attacco: l'attacco è un'azione (Speranza/Paura assegnate).
11. Esperienza scelta sul telefono con la finestra del tiro attiva: è già spuntata nella finestra.
12. Danno grezzo: soglie e armatura come dal desktop.

**Telefono**
13. Bloccare lo schermo 30 s e sbloccare: si torna sulla stessa tab, stesso personaggio, stessi oggetti aperti.
14. Durante un combattimento con tanti tiri: la barra in basso e i pulsanti rispondono al primo tocco.
15. Chat: rileggere un tiro vecchio mentre arrivano messaggi nuovi, la chat non salta in fondo; nessun messaggio doppio.
16. Scrivere nel campo dei PF mentre il GM cambia qualcosa del personaggio: la tastiera resta aperta.

## Effetti dal telefono (daggerheart-vfx)

Serve `daggerheart-vfx` attivo (o lo stub in `tools/vfx-stub/`, solo sul Foundry locale), un GM
con la scena aperta sul desktop e un giocatore dal telefono (o `?companion=1`) col canvas spento.

1. Toccare un token nella striscia dei bersagli: sullo schermo del GM compare il mirino col colore del giocatore; la ✕ lo toglie.
2. Con la nebbia attiva i token in zone inesplorate non sono nella striscia; i token nascosti non ci sono mai.
3. Un bersaglio selezionato che viene nascosto esce dalla selezione e non viene inviato.
4. ▶ con 0, 1 e 3 bersagli, in D&D e in Daggerheart: l'effetto parte dal token del giocatore. In Daggerheart l'attacco con l'arma arriva con l'id vero dell'azione d'attacco.
5. Una richiesta `vfxRequest` per un token non proprio non gioca niente.
6. Senza il modulo degli effetti la scheda Azioni è identica a prima.
7. Con il GM su un'altra scena il ▶ avvisa "Il GM non ha aperta la scena del tuo token."

Esito dell'ultima prova: 26/9/2026, VPS (Foundry 14.367), mondo `faglia` (dnd5e 6.0.3), daggerheart-vfx vero (branch `feature/dnd5e`), giocatore "tester" col canvas spento, GM sul portatile.

- 1 ok: il mirino compare sullo schermo del GM, ma piccolo (Foundry disegna così i bersagli degli altri utenti, le frecce grandi sono solo per i propri).
- 2 ok per la nebbia: i goblin in zona inesplorata non erano nella striscia. Token nascosti non provati dal vivo (coperti dai test).
- 3 non provato dal vivo (coperto dai test).
- 4 ok in D&D: Fire Bolt sul lupo e Longbow su lupo e due goblin partono, visti sullo schermo. Con 0 bersagli un proiettile non parte (`noEffect`): ora il telefono chiede di scegliere un bersaglio.
- 4 ok in Daggerheart (mondo `faglia-dh`, system 2.10.5): un ▶ per ogni azione delle carte di dominio, con l'id dell'azione; Cinder Grasp sull'orso e su orso e bandito, Unleash Chaos (proiettile) sull'orso, Unleash Chaos: Replenish Tokens senza bersagli sull'Arcanista: tutti partiti, visti sullo schermo. Le armi dei PG Daggerheart non hanno effetti in daggerheart-vfx, quindi niente ▶.
- 5 ok: origine falsa → `denied`; un `userId` falso nel messaggio viene ignorato (conta il mittente del server).
- 6 non provato.
- 7 ok: la risposta "scene" arriva, ma con il GM collegato da due client (uno senza canvas) arrivava per prima anche quando l'effetto partiva. Corretto: risponde solo il client che ha la scena aperta (testato con node; dal vivo in Daggerheart con un solo client GM arriva una sola risposta, il caso con due client non è stato rifatto).

Nota per chi prova: GM e giocatore vanno in due sessioni separate del browser (per esempio GM in incognito). Nello stesso profilo, entrare col secondo utente ricarica l'altra scheda con quell'utente, e "canvas spento" vale per tutte le schede.

## Banco del master (0.11.0)

Entrando come GM dal telefono (o dal portatile con `?companion=1`). Mai provato dentro Foundry: i test usano un
Foundry finto (`tests/gm-banco.test.mjs`).

**Schede**
1. In basso: Note, Schede, Compendi, Musica, Chat (dalla 0.12.0; gli Utenti sono nel menu ⋯). Un giocatore non vede niente di tutto questo.
2. «Al tavolo» elenca i PG con il nome del giocatore; sotto, tutti gli attori per cartelle. La ricerca filtra mentre si scrive, senza chiudere la tastiera.
3. Tocco su un PG: la sua scheda come sul telefono del giocatore, nell'ordine giusto (intestazione, scheda, barra in basso). PF, condizioni, equipaggiamento e riposi funzionano. In Daggerheart la scheda è scura e torna chiara tornando al banco.
4. «Master» in basso a destra (o nel menu ⋯) riporta al banco, sulla scheda da cui si era partiti. Bloccando e sbloccando il telefono dentro la scheda di un PG si torna su quel PG.
5. Tocco su un PNG di dnd5e: stat block completo, con le etichette tradotte dal sistema (CA, PF, Velocità…). Provare un mostro 2014 e uno 2024, uno con azioni leggendarie e uno incantatore: gli incantesimi sono in fondo e si aprono. Se nella console compare «stat block of … fell back to the plain one», il metodo di dnd5e è cambiato: segnarlo.
6. Tocco su un avversario e su un ambiente di Daggerheart: rango e tipo, difficoltà, soglie, attacco con danno, privilegi. Per un avversario del mondo, PF e Stress segnati.
7. Con uno stat block aperto, cambiare i PF di quell'attore dal portatile: il numero si aggiorna. Con l'elenco aperto, un combattimento con tanti danni non fa lampeggiare l'elenco.

**Compendi**
8. La ricerca in tutti i compendi risponde subito anche con i compendi di dnd5e (migliaia di voci); sopra le 100 dice quante ne restano.
9. Un incantesimo e un'arma di dnd5e mostrano tempo, gittata, durata, danno. Una carta dominio e un'arma di Daggerheart mostrano i loro dati.
10. Una voce del diario con più pagine si sfoglia; una tabella mostra le righe con gli intervalli.

**Collegamenti**
11. In una nota, un tocco su un collegamento a un PNG apre lo stat block nel telefono: la finestra di Foundry non si apre. Lo stesso da dentro uno stat block (un incantesimo citato) e «Indietro» torna alla creatura. Un collegamento a un'altra nota del mondo la apre in Note.
12. I tiri in linea (`[[/r 1d20]]`) dentro uno stat block tirano in chat come GM.

**Utenti** (dal menu ⋯ accanto al nome)
13. L'elenco segna chi è collegato; collegando e scollegando un giocatore il pallino cambia.
14. «Proponi» scrive una password nel campo senza cambiarla; «Imposta» chiede conferma, la cambia e la mostra in verde. Il giocatore entra con quella. Uscendo dall'utente e rientrando la password non si vede più.
15. Cambiare la password a un giocatore collegato: annotare se viene scollegato subito o al prossimo ingresso (il testo della conferma dice «potrebbe»).
16. «Togli la password»: il giocatore entra scegliendo solo il nome.
17. Cambiare il personaggio assegnato: sul telefono del giocatore il companion passa al nuovo personaggio.
18. Da assistente GM, sull'utente di un Gamemaster: i pulsanti non ci sono e c'è la frase «Il tuo ruolo non può modificare questo utente».
19. Una carta QR stampata prima del cambio di password non entra più (atteso): ristampata dagli Accessi, entra.

**Tablet**
20. In due colonne le Note restano a sinistra e Schede, Compendi, Utenti si aprono a destra.

## Musica dal telefono (0.12.0)

Come GM dal telefono, con il portatile o la TV collegati allo stesso mondo. Mai provato dentro Foundry: i test usano un
Foundry finto.

1. In basso c'è Musica; Utenti è nel menu ⋯ e si apre da lì.
2. Le playlist del mondo ci sono tutte. Quelle in modalità «Soundboard» sono griglie di tasti, le altre righe con il numero di tracce.
3. Tocco su una traccia: parte sulla TV. Sul telefono compare la carta in cima; la stessa traccia avviata dal portatile compare sul telefono senza ricaricare.
4. Il telefono resta muto (spunta «Questo dispositivo è muto» attiva). Se si sente l'eco dal telefono, segnarlo: i nomi dei volumi di Foundry sono cambiati.
5. Tasto di un effetto: suona sulla TV; a effetto finito il tasto torna chiaro da solo.
6. Pausa e riprendi: la traccia riparte da dov'era, non dall'inizio. Successiva e precedente cambiano traccia.
7. Il cursore del volume, al rilascio, cambia il volume sulla TV.
8. Una playlist intera parte dal tasto a destra e a fine traccia passa alla successiva. Provare anche con il solo telefono collegato come GM e la TV come giocatore, con il telefono bloccato: se la playlist non avanza, serve un GM con lo schermo acceso.
9. «Ferma tutto» spegne ogni cosa.
10. Togliendo la spunta il telefono suona; rimettendola tace. Da ⋯ «Interfaccia completa di Foundry» i volumi di Foundry sul telefono sono quelli di prima, non a zero.
11. Sul portatile con `?companion=1` la spunta parte spenta e il portatile continua a suonare.

## Incontri con «Calcolo incontri» (0.15.1)

Come GM dal telefono, mondo dnd5e con `calcolo-incontri` attivo. Mai provato dentro Foundry: i test usano una copia del suo motore (0.7.0) e un Foundry finto.

1. ⋯ › Incontri mostra gli incontri preparati sul portatile con Calcolo incontri (nomi, mostri, quantità, riposi), non un piano vuoto.
2. Difficoltà, esito e «il gruppo cade all'incontro N» sono gli stessi della finestra sul portatile.
3. Aggiungi un mostro dal telefono (la ricerca pesca dal compendio scelto in «Compendio dei mostri»), poi ricarica il portatile (F5) e apri Calcolo incontri: il mostro c'è, niente è andato perso (ritocchi ai PG, esclusi, opzioni).
4. «Crea incontro» usa le cartelle Incontri e Incontri › Mostri già esistenti, senza crearne di doppie.

## Veste «Mondo» e Invio alla dashboard (0.15.0)

Come GM dal telefono e dal tablet. Mai provato dentro Foundry: i test usano un Foundry finto e un Ponte finto.

1. Il banco del master è scuro come la dashboard (carbone, testo bianco, Crimson Text ed Eczar) in tutte le schede: Note, Schede, Compendi, Musica, Incontri, Utenti, Chat. Niente resta su carta chiara, niente testo scuro su scuro.
2. Dentro una nota: l'editor si legge e si scrive bene (testo chiaro, barra degli strumenti visibile). **È il punto più a rischio**: l'editor è di Foundry e nell'anteprima non c'è.
3. In Chat le carte dei tiri di Foundry si leggono (sfondo, totale del dado, pulsanti).
4. Le finestre di conferma (cancella incontro, password) si leggono.
5. Una giocatrice sul suo telefono vede il companion di prima, non la veste scura del master.
6. Con il Ponte dashboard attivo, nel menu ⋯ c'è Invio; senza il modulo non c'è.
7. La prima volta sul telefono la scheda chiede la chiave del ponte: scritta e salvata, il campo sparisce e resta via anche dopo aver ricaricato.
8. Le spunte messe dal telefono compaiono nella finestra «Invia alla dashboard…» del portatile, e viceversa, senza ricaricare.
9. «Invia (N)»: compare la conferma del Ponte, poi il messaggio di esito; la riga in alto dice «Ultimo invio: …» e gli attori passano a «inviato il…». Sulla dashboard e sul portale del tavolo arrivano. Se l'invio fallisce per l'origine (CORS), l'indirizzo con cui il telefono apre Foundry non è tra quelli che la dashboard accetta.
10. Da Incontri, «Crea incontro» spunta l'incontro e i suoi mostri; «Invia alla dashboard e al tavolo» apre Invio con quelle righe già spuntate.

## Incontri dal telefono (0.14.0)

Come GM dal telefono o dal tablet, in un mondo dnd5e con il modulo «Calcolo incontri (D&D 5e)» attivo. Mai provato
dentro Foundry: i test usano un Foundry finto e una copia del motore del modulo.

1. Nel menu ⋯ c'è Incontri (in un mondo Daggerheart no). Si apre sul gruppo giusto: stessi PG, livelli e soglie della finestra sul portatile.
2. Il piano è quello già fatto dal portatile: stessi incontri, stessi mostri, stesso esito e stessa frase della giornata.
3. «Aggiungi mostri»: la ricerca trova i mostri dei compendi scelti nelle impostazioni del modulo (di default gli SRD) e i PNG del mondo; il filtro GS funziona. Un tocco aggiunge, la tastiera resta aperta, accanto al mostro compare ×1, ×2.
4. − e + cambiano il numero; a zero il mostro esce. Difficoltà, XP ed esito si aggiornano.
5. Nome dell'incontro, «riposo breve dopo», frecce su e giù, Duplica, Elimina (chiede conferma se ci sono mostri).
6. Gruppo aperto: togliere la spunta a un PG cambia soglie ed esiti; un numero scritto a mano ha il bordo oro, svuotando il campo torna la stima. I due cursori e «parti a PF pieni» cambiano gli esiti.
7. «Quante volte di fila lo reggono?» dà gli stessi due numeri del portatile.
8. Un tocco su un mostro apre il suo stat block (in Compendi o in Schede); da ⋯ si torna a Incontri e il piano è dov'era.
9. «Crea incontro»: tra gli attori compare l'Incontro nella cartella Incontri, con i mostri copiati in Incontri › Mostri (una copia sola per mostro, anche rifacendolo). Il tasto diventa «Aggiorna incontro». Dal portatile, «In scena» lo piazza.
10. Portatile e telefono insieme: un cambio fatto sul portatile compare sul telefono senza ricaricare. Al contrario, dopo aver lavorato dal telefono, sul portatile serve F5 prima di riaprire il Calcolo incontri (vedi README).
11. Con il modulo spento la scheda dice di attivarlo, senza errori in console.

## Scheda del tavolo D&D sul telefono (0.13.0)

Giocatrice su un telefono vero, mondo dnd5e, un PG incantatore con almeno un'arma, uno scudo e una capacità a usi.

1. La tab Scheda è quella scura del computer (quadro di sfondo, ritratto, caratteristiche ad arco), anche per un PG che sul computer usa la scheda di dnd5e. Azioni, Oggetti e Chat sono scure anche loro. In alto resta solo il menu «⋯».
2. Tocco su una caratteristica: prova in chat. Tocco sul piccolo scudo in alto a destra del medaglione: tiro salvezza, non la prova. Tocco su un'abilità e su «Iniziativa»: il loro tiro. Vantaggio e svantaggio dalla barra in basso valgono.
3. Dadi spenti (menu «⋯»): gli stessi tocchi non tirano, in alto compare cosa tirare e la voce toccata resta evidenziata.
4. Cuore: si apre «Punti ferita». Scrivere 5 e «Ferita»: i PF scendono (prima i temporanei), il riquadro resta aperto coi numeri nuovi e la casella vuota. «Cura» li rialza. Scrivere 8 e «Dai come temporanei»: sotto il cuore compare «+8 temporanei»; riprovare con 3: resta 8 e un avviso lo dice.
5. Portare il PG a 0 PF: in cima alla colonna compare «A terra» con successi e fallimenti da segnare e «Tira contro la morte». Tornato sopra 0, sparisce.
6. «Dadi vita»: si apre il riquadro con le caselle; segnarne una, poi «Tira un dado vita».
7. Tab Incantesimi della scheda: toccare una casella degli slot la spende, ritoccarla la ridà; il conto è lo stesso della tab Azioni. Toccare un incantesimo: testo e «Lancia» (finestra di dnd5e nel vestito scuro); uno non preparato ha «Prepara», che lo fa comparire fra le Azioni.
8. Lanciare un incantesimo a concentrazione: in cima compare «Concentrazione» col nome, «Tiro salvezza» e «Interrompi».
9. Toccare un'arma: «Attacca» col bonus e «Togli» / «Equipaggia»; la CA cambia con lo scudo. Una capacità con più attività ha un bottone per attività; una a usi ha «Segna un uso».
10. In fondo alla colonna: condizioni (chiuse, con le attive nel titolo), «Sali al livello N» (level up guidato), riposo breve e lungo.
11. Una creatura evocata, scelta dal selettore in alto: la scheda a liste chiara di prima, con *Stats* e *Abilità*. Tornando al PG torna la scheda scura.
12. Tablet in orizzontale: scheda a sinistra, Azioni a destra.
13. Sul computer la Scheda del tavolo D&D è rimasta com'era.

## Registro degli errori

Ogni errore del modulo, e sui telefoni ogni errore o avviso che il giocatore vede, finisce in
`Data/worlds/<mondo>/phone-companion-log/<aaaa-mm-gg>.txt`: una riga JSON per evento, con utente,
personaggio, tab, dispositivo, versioni e stack. Lo scrive il client del GM attivo (i telefoni mandano
a lui); senza GM collegato il telefono tiene fino a 60 eventi e li manda quando un GM entra.
Nessuna password, nessun QR, nessun testo di chat.

- Dal server: `jq -c '{t,lvl,where,msg,user,actor,tab,dev}' Data/worlds/<mondo>/phone-companion-log/<giorno>.txt`
- Dalla console del GM: `await game.modules.get("foundry-companion-local-phone").api.errorLog("2026-11-15")`

Il GM deve avere il permesso di caricare file (il ruolo Gamemaster ce l'ha).
