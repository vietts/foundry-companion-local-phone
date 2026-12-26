# Phone Companion per Foundry VTT

Interfaccia mobile per giocare **dal vivo, al tavolo, con Foundry sullo schermo del GM**. I giocatori aprono lo stesso mondo dal telefono e trovano, al posto dell'interfaccia standard, una schermata pensata per il touch. Il telefono sostituisce la scheda cartacea e serve a muovere il proprio token; i dadi restano quelli veri, a meno che non si attivino i dadi digitali.

Priorità, in ordine:

1. **Scheda**: punti ferita con danno/cura, caratteristiche, abilità, tiri salvezza (D&D 5e) o tratti, Speranza, Stress, Armatura, soglie di danno (Daggerheart), condizioni, riposi. È il riferimento da tenere sotto mano.
2. **Mappa**: minimappa leggera (senza canvas) con i token e un pad direzionale per muovere il proprio token di una casella alla volta, oppure toccando un punto della minimappa. I movimenti vengono validati dal client del GM, che controlla i muri. Con la **nebbia di guerra** la mappa mostra solo le zone che il gruppo ha esplorato, con i muri disegnati come linee di riferimento.
3. **Azioni** e **Oggetti**: attacchi, incantesimi, carte dominio, privilegi e inventario. Toccando una riga si apre il testo dell'oggetto, per leggere cosa fa. Equipaggia, prepara, sposta nel vault.
4. **Chat**: in secondo piano, per le regole o gli appunti che il GM manda in chat. Con un badge sui messaggi non letti.

Per il GM, lo stesso modulo trasforma il journal in un documento: aprendo una nota si scrive subito, con salvataggio automatico, e dal telefono il companion mostra le note al posto della scheda. Chi entra come GM dal telefono ha anche il suo **banco**: le schede di tutti (i PG come li vede il giocatore, i PNG come stat block), i compendi con una ricerca sola, e gli utenti con le password.

Con **Dadi digitali** attivi (impostazione del dispositivo, spenta di default) toccare caratteristiche, attacchi e incantesimi tira tramite il sistema, con il risultato nella chat di Foundry, e la chat guadagna dadi rapidi e formule libere.

Il modulo non usa un server esterno e nemmeno CDN: gira dentro il normale client Foundry, con font (Cinzel e Montserrat per l'interfaccia, Source Serif 4 per i testi discorsivi, tutti OFL) e icone (Phosphor duotone, MIT) inclusi in `styles/vendor/`. Sul telefono si può disattivare il canvas (il modulo lo propone al primo avvio), così non vengono scaricate le immagini delle scene e il caricamento resta leggero.

> **Beta.** Provato dal vivo al nostro tavolo su Foundry 14 con D&D 5e e Daggerheart. Segnala i problemi nelle [Issues](https://github.com/vietts/foundry-companion-local-phone/issues), dicendo sistema, telefono e browser.

## Schermate

| D&D 5e · Scheda | D&D 5e · Abilità | D&D 5e · Azioni (dadi digitali) |
|---|---|---|
| ![Scheda D&D](docs/screenshots/dnd-scheda.png) | ![Abilità D&D](docs/screenshots/dnd-abilita.png) | ![Azioni D&D](docs/screenshots/dnd-azioni.png) |
| **D&D 5e · A 0 PF** | **D&D 5e · Oggetti e libro** | **Mappa · nebbia e muri** |
| ![Tiri contro morte](docs/screenshots/dnd-a-terra.png) | ![Oggetti D&D](docs/screenshots/dnd-oggetti.png) | ![Mappa con nebbia](docs/screenshots/mappa-nebbia.png) |
| **Daggerheart · Scheda** | **Daggerheart · Azioni** | **Daggerheart · Oggetti e vault** |
| ![Scheda Daggerheart](docs/screenshots/dh-scheda.png) | ![Azioni Daggerheart](docs/screenshots/dh-azioni.png) | ![Oggetti Daggerheart](docs/screenshots/dh-oggetti.png) |

**Tablet**: scheda sempre a sinistra, le altre sezioni a destra.

![Tablet](docs/screenshots/tablet.png)

Le schermate usano personaggi di prova.

## Requisiti

- Foundry VTT v14
- Sistema **dnd5e** (provato con la 6.0.3) oppure **daggerheart** (provato con la 2.10.1). Con altri sistemi restano disponibili chat, dadi e mappa.

## Installazione

In Foundry: *Moduli aggiuntivi → Installa modulo*, incolla nel campo **URL del manifest**:

```
https://github.com/vietts/foundry-companion-local-phone/releases/latest/download/module.json
```

Poi, in ogni mondo dove vuoi usarlo, attiva **Phone Companion** da *Gestisci moduli*: il modulo si attiva mondo per mondo. Gli aggiornamenti arrivano da Foundry come per gli altri moduli.

Senza accesso a internet dal server: scarica `module.zip` dalla [pagina delle release](https://github.com/vietts/foundry-companion-local-phone/releases/latest), crea `Data/modules/foundry-companion-local-phone` e scompatta lo zip **dentro** quella cartella (`module.json` deve stare direttamente lì), poi riavvia Foundry.

## Uso al tavolo

1. Il GM crea un utente Foundry per ogni giocatore e gli assegna il personaggio (proprietà sull'attore).
2. Il telefono apre lo stesso indirizzo che usa il GM: `http://<ip-del-pc>:30000` sulla stessa Wi‑Fi se Foundry gira sul computer del GM, oppure il dominio del server se Foundry è ospitato altrove. Se Foundry gira in Docker, il link "LAN" degli inviti mostra l'indirizzo interno del container e dal telefono non funziona.
3. Il giocatore entra con il suo utente. Su telefono e tablet l'interfaccia companion parte da sola. Sul tablet (da 740 px di larghezza) è su due colonne: la scheda sempre a sinistra, a destra Azioni, Oggetti, Chat o Mappa.
4. Al primo avvio il modulo propone di disattivare il canvas su quel dispositivo: accetta.

Per forzare la modalità da desktop (per esempio per provarla): `Impostazioni → Phone Companion → Modalità companion = Sempre attiva`, oppure aggiungi `?companion=1` all'URL. Dal companion il pulsante con il monitor riporta all'interfaccia Foundry completa.

## Giornata dal vivo

Per eventi con giocatori nuovi e schede di carta: il telefono serve solo a muovere il token.

1. Nelle impostazioni del modulo accendi **Giornata dal vivo**.
2. Da **Accessi della giornata dal vivo → Account e QR** spunta i pregenerati e premi **Crea gli account mancanti**: un account Giocatore per personaggio, con lo stesso nome, proprietario del personaggio e collegato come suo personaggio.
3. **Scarica il PDF con i QR**: sei carte per foglio A4, una per personaggio col nome sopra, da mettere sopra la scheda di carta.
   In alternativa, scegli lo **Schermo al tavolo** (un utente senza personaggio, per esempio quello del display) e premi il monitor accanto a un personaggio: il suo QR compare a tutto schermo sul display e sparisce quando quel personaggio entra. Il QR arriva solo a quell'utente, non agli altri collegati.

| Account e QR (GM) | Il telefono del giocatore | Le carte in PDF |
|---|---|---|
| ![Account e QR](docs/screenshots/live-account-qr.png) | ![Telefono dal vivo](docs/screenshots/live-telefono.png) | ![Carte QR](docs/screenshots/live-pdf.png) |

**Schermo al tavolo**: il QR di un personaggio a tutto schermo, finché non entra (QR sfocato nella schermata).

![Schermo al tavolo](docs/screenshots/live-schermo.png)

Chi entra con uno di questi account si trova sempre sulla tab Mappa, su qualsiasi dispositivo: la minimappa è compressa (la mappa la guardano sullo schermo del tavolo), il pad è grande e sopra c'è la fila dei bersagli, che il GM vede sul canvas. Il pulsante **Mappa** la riapre; la scelta resta su quel telefono. Scheda, azioni, oggetti e chat restano nella barra in basso, per chi ne ha bisogno. Non ci sono pulsanti per uscire o tornare all'interfaccia desktop. Il GM e gli utenti senza personaggio (per esempio uno schermo al tavolo) non cambiano. Serve il GM collegato, come sempre per il movimento.

Il QR può funzionare in due modi:

- **Senza niente da installare** (predefinito): il QR apre la pagina di accesso di Foundry, il giocatore sceglie il nome scritto sulla carta e preme Entra. Gli account non hanno password.
- **Accesso diretto**: pubblica `tools/live-login/index.html` sullo stesso dominio di Foundry (per esempio `https://foundry.example.com/accesso/` tramite il reverse proxy) e scrivi quell'indirizzo in **Pagina di accesso diretto**. Il QR porta utente e password nel frammento dell'indirizzo e fa entrare subito. A ogni stampa le password cambiano: le carte vecchie smettono di funzionare. Foundry da solo non può servire la pagina, perché i file `.html` dentro `Data/` escono come testo.

## Giocare senza internet

Il modulo non ha bisogno di internet, ma i telefoni devono raggiungere Foundry. Se Foundry è ospitato su un server e al tavolo non c'è rete, lo si fa girare sul portatile del GM e i telefoni si collegano lì, su una Wi‑Fi senza internet (hotspot del portatile o router da viaggio). La licenza Foundry permette di usarlo su più macchine, ma non su due nello stesso momento.

`tools/foundry-offline.sh` sposta i dati fra server (Foundry in Docker, raggiungibile via ssh) e Mac:

1. Copia `tools/offline.env.example` in `tools/offline.env` e inserisci host ssh, percorso di `Data/` e nome del container.
2. Prima della sessione, con Foundry chiuso sul portatile: `tools/foundry-offline.sh pull`. Spegne Foundry sul server, fa un backup dei mondi locali e copia mondi, sistemi, moduli e asset. La prima volta ci mette un po', poi copia solo le differenze.
3. Al tavolo apri Foundry sul portatile. I telefoni vanno su `http://<ip-del-portatile>:30000`: lo script stampa l'indirizzo.
4. Dopo la sessione, con Foundry chiuso: `tools/foundry-offline.sh push`. Fa un backup dei mondi sul server, ci ricopia mondi e asset nuovi e riaccende Foundry.

Fra `pull` e `push` Foundry sul server resta spento, così il mondo non viene modificato in due posti. `tools/foundry-offline.sh status` dice dove si sta giocando. Serve la stessa versione di Foundry su server e portatile, e se non coincidono il `pull` avvisa.

## Note del GM

- **Sul portatile** le voci del journal si aprono nel foglio *Documento*: le pagine di testo sono sempre in modifica (niente matita, niente finestra separata) e si salvano da sole un secondo dopo l'ultima modifica; l'indicatore in alto dice se è salvato. "+ Pagina" aggiunge una pagina di testo. Segnaposti sulla mappa, *Jump to Pin*, link e permessi funzionano come prima. Per tornare al foglio di Foundry: *Configura foglio* sulla voce.
- **Dal telefono**, entrando come GM, il companion mostra **Note**, il banco del master (**Schede**, **Compendi**, **Musica**, descritti sotto) e **Chat**; gli **Incontri** (solo D&D 5e), l'**Invio** alla dashboard (con il modulo Ponte dashboard) e gli **Utenti** sono nel menu ⋯. Il banco del master veste come la dashboard del master («Mondo»): carbone, inchiostro bianco, nessun colore d'accento; il lato delle giocatrici non cambia. Nelle note: ricerca, recenti, cartelle, e le note si leggono e si scrivono con lo stesso editor. **Appunto** crea al volo una nota nella cartella "Appunti", intitolata con data e ora (la cartella prende il nome nella lingua di Foundry: "Appunti" in italiano, "Inbox" in inglese).
- Se la stessa pagina è aperta su due dispositivi dello stesso utente (per esempio portatile e telefono), quello che scrivi da una parte compare dall'altra appena viene salvato, se lì non stai scrivendo. Lo stesso vale fra utenti diversi (un co-GM): le modifiche compaiono dopo ogni salvataggio, non lettera per lettera.
- Le pagine di testo in Markdown, le immagini, i PDF e i video si leggono come in Foundry.

## Il banco del master

Solo per chi entra come GM (o assistente), dal telefono o con `?companion=1`. Tre schede accanto a Note e Chat, per controllare le cose tecniche senza andare al portatile.

- **Schede**: in cima i personaggi dei giocatori, con il nome di chi li gioca; sotto tutti gli attori del mondo, per cartelle, con la ricerca. Toccando un **PG** si apre la sua scheda esattamente come ce l'ha il giocatore sul telefono (Scheda, Azioni, Oggetti, Chat), con tutti i pulsanti che funzionano: punti ferita, condizioni, equipaggiamento, riposi, passaggio di livello. **Master**, in basso a destra, riporta al banco. Toccando un **PNG** o un avversario si apre il suo **stat block**, da leggere: in D&D 5e è quello che il sistema prepara per i diari (CA, PF, velocità, caratteristiche e salvezze, abilità, sensi, GS, tratti, azioni, reazioni, azioni leggendarie), più l'elenco degli incantesimi, ognuno a un tocco; in Daggerheart rango e tipo, difficoltà, soglie, PF e Stress, attacco, esperienze, motivazioni e privilegi (anche per gli ambienti). Per un attore del mondo si vedono anche i PF di adesso.
- **Compendi**: l'elenco dei compendi visibili, per tipo, e in cima una ricerca che cerca **in tutti insieme** (da due lettere in su): «palla» trova Palla di fuoco senza sapere in quale compendio sta. Creature come stat block, oggetti e incantesimi come carta (tempo, gittata, durata, danno, testo), voci del diario pagina per pagina, tabelle riga per riga. Scene, macro e playlist si aprono dal portatile.
- **Musica**: il telefono come telecomando delle playlist di Foundry. Le playlist sono condivise, quindi una traccia avviata da qui parte su tutti i dispositivi collegati (il portatile, la TV del tavolo). In cima c'è ciò che sta suonando, con pausa, stop, traccia precedente e successiva e il **volume della traccia** (vale per tutti). Le playlist in modalità «Soundboard» di Foundry diventano una **griglia di tasti** per gli effetti: un tocco e l'effetto parte, un altro e si ferma. Le altre playlist si aprono sulle loro tracce o partono intere. La ricerca trova tracce ed effetti in tutte le playlist. **«Questo dispositivo è muto»**: ogni client di Foundry suona per conto suo, quindi il telefono del master tiene a zero i suoi volumi per non fare l'eco; su un telefono è già attivo, su un portatile aperto con `?companion=1` no. Togliendo la spunta, o tornando all'interfaccia completa di Foundry, i volumi tornano com'erano. Il volume generale degli altri dispositivi non si comanda da qui: in Foundry è di ciascun dispositivo.
  - **Come si prepara una soundboard.** Non è una cosa a parte: è una normale playlist di Foundry in modalità «Solo soundboard», e si crea e si modifica dal portatile, nell'interfaccia completa (dal telefono si può solo suonarla). Nella scheda **Playlist** della barra laterale: «Crea playlist», un nome (diventa il titolo del gruppo di tasti sul telefono), e alla voce «Modalità di riproduzione» scegliere **Solo soundboard** («Soundboard Only» in inglese). Poi si aggiungono i suoni con il **+** accanto alla playlist: ogni suono è un tasto, e il nome del suono è la scritta sul tasto.
  - **Come si modifica.** Tasto destro su un suono → Modifica, per rinominarlo o cambiare file e volume; aggiungere o eliminare suoni aggiunge o toglie tasti. Una playlist che esiste già diventa una soundboard cambiandole la modalità (tasto destro sulla playlist → Modifica, oppure un clic sull'icona della modalità accanto al nome, che le fa scorrere). Le modifiche compaiono sul telefono da sole. Le soundboard possono essere più d'una: ognuna è un gruppo di tasti con il suo titolo, in ordine alfabetico.
  - **Due accorgimenti.** Con «Ripeti» attivo nella scheda di un suono l'effetto va in loop finché non si ritocca il tasto: bene per pioggia o fuoco, da spegnere per un tuono. I tasti sono larghi circa un terzo dello schermo: «Tuono» sta meglio di «Tuono lontano con eco 02». I nomi delle voci di menu possono cambiare di poco da una versione di Foundry all'altra.
- **Utenti** (dal menu ⋯ accanto al nome): chi è collegato, con che ruolo e che personaggio. Toccando un utente: una **password nuova** (scritta a mano o proposta dal telefono, corta e senza lettere ambigue, da dire a voce), **togliere la password**, cambiare il **personaggio assegnato**, e le schede di cui è proprietario. Foundry conserva le password cifrate: nessuno le può rileggere, quindi una password dimenticata si sostituisce. La password nuova resta sullo schermo finché non esci da quell'utente. Attenzione: le carte con il QR della giornata dal vivo portano dentro la password, e cambiandola da qui smettono di funzionare (si ristampano dagli «Accessi della giornata dal vivo»).
- I **collegamenti** dentro note, stat block e descrizioni (`@UUID[...]`) si aprono nel telefono invece che nella finestra di Foundry: da una nota con «quattro @Goblin» un tocco porta allo stat block, e **Indietro** riporta dove eri.

Il banco è di sola lettura, tranne la scheda dei PG, la password e il personaggio assegnato. Per cambiare uno stat block si va al portatile.

## Effetti dal telefono

Con il modulo **Tavolo VFX** (`daggerheart-vfx`) attivo, la scheda Azioni mostra in cima una striscia con i token della scena: toccandoli si scelgono i bersagli, che compaiono sullo schermo del GM con il mirino del giocatore. Le azioni che hanno un effetto hanno un ▶: quando il GM dice che è riuscito, lo si tocca e l'effetto parte sullo schermo grande dal token del personaggio verso i bersagli. Senza bersagli partono solo gli effetti che non ne hanno bisogno (ad area o sul personaggio); un dardo o una freccia chiedono di sceglierne uno.

- Il ▶ non consuma slot, Speranza o usi: si segnano come sempre con le caselle della scheda.
- La striscia mostra i token non nascosti, ordinati per distanza (in combattimento prima i combattenti, per iniziativa), con il proprio in fondo. Con la nebbia attiva, solo quelli nelle zone esplorate.
- L'effetto lo gioca il client del GM, che controlla che il giocatore possieda il personaggio: serve un GM connesso con la scena del token aperta. Se il GM è collegato da più dispositivi, risponde quello che ha la scena aperta.
- Senza Tavolo VFX la scheda Azioni resta com'è.

## Impostazioni

Mondo (GM):

- **Token mostrati sulla minimappa**: solo i propri, propri + amichevoli, tutti i non nascosti.
- **Nebbia di guerra sulla mappa del telefono**: attiva di default. La mappa mostra sfondo, muri e token degli altri solo nelle zone esplorate dal gruppo. Le zone le registra il client del GM mentre i token dei giocatori si muovono (linea di vista contro i muri, porte comprese), quindi serve un GM connesso con la scena aperta; l'esplorazione è condivisa dal gruppo e parte da zero. Per azzerarla su una scena, da macro: `game.modules.get("foundry-companion-local-phone").api.resetFog()`.
- **Stile della mappa del telefono**: *Schema* (default: fondo bianco con la griglia della scena e i muri in nero, leggibile su qualsiasi mappa) oppure *Immagine della scena*. I muri disegnati sono solo quelli che bloccano la vista (pieni) o la limitano (terrain, tratteggiati); le porte sono in azzurro, le porte segrete appaiono come muri.
- **Valida i movimenti sul client del GM**: attivo di default. Il telefono invia la richiesta, il client del GM esegue lo spostamento con controllo dei muri. Il controllo funziona solo se il GM sta guardando la scena attiva; se guarda un'altra scena, o se nessun GM è connesso, il token viene mosso senza controllo e il giocatore riceve un avviso.

Dispositivo (ogni giocatore):

- **Modalità companion**: auto / sempre / off.
- **Dadi digitali**: spenti di default. Accesi, le caratteristiche e gli oggetti diventano tirabili.
- **Tiri rapidi**: tira subito con la modalità scelta sul telefono (vantaggio, svantaggio, reazione) senza aprire il dialog del sistema. Disattivala se vuoi il dialog completo (per esempio per lanciare un incantesimo a livello più alto in D&D 5e).
- **Messaggi di chat tenuti sul telefono**.

## Cosa fa per ogni sistema

**D&D 5e**: sul telefono la scheda del PG è la stessa «Scheda del tavolo» del computer (scura, col quadro di sfondo, ritratto e caratteristiche ad arco), per tutti i PG, anche per chi sul computer usa la scheda di dnd5e. Un tocco su una caratteristica tira la prova, sul piccolo scudo il tiro salvezza, su un'abilità o sull'iniziativa il loro tiro. Il cuore apre danno, cura e *Dai come temporanei* (i PF temporanei non si sommano: resta il numero più alto); «Dadi vita» apre le caselle da segnare e il tiro; gli slot incantesimo si segnano casella per casella. Toccando un'arma, un oggetto, un incantesimo o una capacità si apre il riquadro col testo e i bottoni: *Attacca*, *Lancia*, *Usa* (uno per attività), *Equipaggia* / *Togli*, *Prepara*, *Segna un uso*. A 0 PF compaiono in cima i tiri salvezza contro morte; con una concentrazione attiva, il suo tiro salvezza e *Interrompi*. In fondo alla colonna: condizioni, riposi e *Sali al livello*. Le creature evocate tengono la scheda a liste di prima (chiara, sottoschede *Stats* e *Abilità*). Con i dadi spenti, toccare un tiro lo fissa in testata ("Forza · prova d20 +4"); aprire un'azione fissa colpire e danno. Azioni: attacchi, incantesimi per livello con le caselle degli slot, privilegi e consumabili attivabili. Oggetti: equipaggia/togli, danni delle armi, monete e peso, libro degli incantesimi con ricerca, filtro "solo preparati" e interruttori. Danno e cura passano da `applyDamage` del sistema (PF temporanei compresi).

**Incantesimi di classe (D&D 5e 2024)**: le classi del 2024 non fanno scegliere incantesimi durante l'avanzamento, quindi a fine level up di una classe che lancia incantesimi si apre da sola una finestra stile Baldur's Gate 3, sul telefono e sul desktop: la lista della classe divisa per livello fino agli slot disponibili, con i contatori della classe (trucchetti conosciuti, incantesimi preparati, per il mago anche il libro) e cosa resta da scegliere. Tocca per preparare (il mago prima copia nel libro, poi prepara); niente cambia finché non confermi. Gli incantesimi sempre preparati (sottoclasse, talenti) si vedono ma non contano. Si apre anche da *Scegli incantesimi* nel libro del telefono, dal menu della scheda desktop (*Incantesimi di classe*) o da macro: `game.modules.get("foundry-companion-local-phone").api.openSpellStep(actor)`.

**Daggerheart**: tratti con tiro Speranza/Paura (`rollTrait`), modalità azione/reazione/vantaggio/svantaggio, esperienze selezionabili per il tiro successivo (costano 1 Speranza), contatori Speranza/Stress/Armatura, soglie di danno. Il danno inserito passa da `takeDamage`, quindi applica soglie e slot armatura come dal foglio. Azioni: attacchi con le armi equipaggiate (o disarmato), carte dominio nel loadout, privilegi con azioni. Oggetti: armi e armature con equipaggiamento, consumabili, vault delle carte dominio con recall, oro. Riposi e mossa di morte aprono i dialog del sistema. La scheda è la stessa sul telefono e sul computer: lì si sceglie come «Scheda del tavolo» (ingranaggio → Scheda) e le carte dominio stanno in fondo, grandi. Le illustrazioni non sono nel modulo: si mettono in una cartella dei dati di Foundry (impostazione «Illustrazioni delle carte»); senza, ogni carta mostra il suo testo.

- **Incontri** (solo D&D 5e, dal menu ⋯): il modulo **Calcolo incontri** (`calcolo-incontri`) dal telefono o dal tablet, per preparare la giornata lontano dal portatile. Funziona anche con la sua edizione pubblica, [Encounter Planner (D&D 5e)](https://github.com/vietts/foundry-encounter-planner); con tutti e due attivi usa Calcolo incontri. Serve uno dei due installato e attivo; senza, la scheda lo dice. Il piano è **lo stesso** della finestra sul portatile (è un'impostazione del mondo di quel modulo) e i conti li fa il suo motore: difficoltà 2024 dal GS dei mostri sul gruppo, esito previsto di ogni scontro, a quale incontro il gruppo cade.
  - In cima il **gruppo** (il party di dnd5e, o i PG dei giocatori) con le tre soglie di XP. Aprendolo: spunta per escludere un PG, i tuoi numeri al posto delle stime (danni per round, attacco, cure; bordo oro, campo vuoto per tornare alla stima), efficacia del gruppo, letalità dei mostri, PF pieni o attuali.
  - Sotto, la **giornata** (una barra per incontro, piena quanto i PF rimasti) e una carta per incontro: nome, difficoltà, XP, esito, mostri con − e +, riposo breve dopo, «Quante volte di fila lo reggono?». Un tocco su un mostro apre il suo stat block.
  - **Aggiungi mostri** apre la ricerca per nome e GS nei compendi scelti nelle impostazioni del Calcolo incontri (più i PNG del mondo): ogni tocco ne aggiunge uno, la ricerca resta aperta.
  - **Crea incontro** crea o aggiorna l'attore Incontro di dnd5e nella cartella *Incontri*, con le copie dei mostri in *Incontri › Mostri*, come dal portatile. **Metterlo in scena** si fa dal portatile («In scena» nel Calcolo incontri): serve la mappa.
  - Con il Ponte dashboard attivo, **Crea incontro** spunta anche l'incontro e i suoi mostri per l'invio, e sotto compare **Invia alla dashboard e al tavolo**, che porta alla scheda Invio.
  - Un piano salvato dal portatile compare sul telefono da solo, e viceversa: da Calcolo incontri 0.7.1 (Encounter Planner dopo la 0.1.0) la finestra sul portatile segue il piano salvato. Con versioni precedenti, dopo aver lavorato dal telefono ricaricare la pagina del portatile (F5) prima di riaprire la finestra, altrimenti salva sopra le modifiche.

- **Invio** (dal menu ⋯, solo con il modulo privato *Ponte dashboard* attivo): quello che dal portatile è «Invia alla dashboard…», cioè gli attori che vanno alla dashboard del master e alle Schede del portale del tavolo.
  - L'elenco degli attori con la spunta, per cartella, con lo stato di ognuno (da inviare, inviato il…, modificato dopo l'invio, ancora sulla dashboard); ricerca, **Tutti** e **Nessuno** sulle righe che si vedono. Le spunte sono le stesse della finestra sul portatile.
  - **Invia (N)** fa partire l'invio del Ponte, con la sua conferma e i suoi messaggi. Vale la sua regola: sulla dashboard restano solo gli attori spuntati.
  - La chiave del ponte è un'impostazione del singolo browser: sul telefono va scritta una volta, nel campo che la scheda mostra finché manca. Resta nelle impostazioni di Foundry di quel dispositivo; il companion non la mostra e non la copia altrove. Indirizzo e campagna si impostano dal portatile.

## Stato

Versione 0.4.8, provata dal vivo su Foundry 14.367 con dnd5e 6.0.3 e Daggerheart 2.10.1: scheda, azioni, oggetti, chat, movimento sulla mappa, nebbia di guerra e sincronizzazione con la scheda desktop. L'impaginazione a due colonne per tablet (0.2.1) è provata solo in anteprima. Le API usate sono quelle dei sistemi (stessi metodi chiamati dai loro fogli). Le note del GM (0.3.0) sono provate su un Foundry locale; sul telefono vero non ancora. Gli effetti dal telefono (0.4.0) sono provati dal vivo sul server con Tavolo VFX, in D&D 5e e in Daggerheart 2.10.5, con il giocatore in modalità companion senza canvas. Le creature evocate in D&D 5e (0.4.1, per esempio il compagno del Signore delle Bestie) sono provate dal vivo dal telefono. Il gruppo Reazioni e le righe per singola attività (0.4.2, per esempio Protective Field del Psi Warrior) sono provati dal vivo dal telefono. Il bonus per colpire e la CD in evidenza su ogni riga (0.4.3) sono provati sulle schede vere del mondo. Il banco del master (0.11.0: Schede, Compendi, Utenti) è provato con i test su un Foundry finto e in anteprima nel browser; dentro Foundry non ancora: la lista delle cose da provare è in `docs/verifiche-in-foundry.md`. Lo stesso vale per la Musica dal telefono (0.12.0), per la Scheda del tavolo D&D sul telefono (0.13.0) e per gli Incontri dal telefono (0.14.0).

## Struttura

```
scripts/
  main.mjs              avvio, hook, attivazione della modalità companion
  settings.mjs          impostazioni
  device.mjs            rilevamento telefono/tablet
  socket.mjs            richieste di movimento verso il client GM
  vfx.mjs               ponte opzionale verso daggerheart-vfx (effetti dal telefono)
  movement.mjs          esecuzione dello spostamento e minimappa
  fog.mjs               zone esplorate, registrate dal client del GM
  app/companion-app.mjs interfaccia (ApplicationV2)
  app/targets-data.mjs  ordine e filtri della striscia dei bersagli
  systems/              adattatori: dnd5e, daggerheart, generico
  scheda-tavolo/        la «Scheda del tavolo»: disegno del portale, finestra del computer, comandi per il telefono (dh/, dnd/)
  journal/doc-sheet.mjs   foglio "Documento" del journal
  journal/doc-editor.mjs  editor sempre attivo con salvataggio automatico
  journal/autosave.mjs    salvataggio differito, uno alla volta
  app/gm-notes.mjs        scheda Note del GM nel companion
  app/gm-desk.mjs         banco del master: Schede, Compendi, Utenti
  app/gm-music.mjs        banco del master: Musica (playlist, effetti, telefono muto)
  app/gm-encounters.mjs   banco del master: Incontri (il modulo Calcolo incontri di dnd5e, dal telefono)
  app/encounter-data.mjs  gruppo, piano e ricerca dei mostri per Incontri (parti pure)
  app/encounter-modules.mjs  i due moduli di Incontri: Calcolo incontri (piano e motore in italiano) e Encounter Planner
  app/gm-send.mjs         banco del master: Invio alla dashboard (il modulo Ponte dashboard, dal telefono)
  app/send-data.mjs       spunte e stato degli attori per Invio (parti pure)
  app/gm-docs.mjs         un documento da leggere (stat block, oggetto, diario, tabella)
  app/statblock.mjs       lo stat block di una creatura, per sistema
  app/gm-data.mjs         ricerca, gruppi e proprietari (parti pure)
templates/parts/        template Handlebars per ogni sezione
styles/companion.css
  styles/vendor/        font e icone incluse (licenze accanto ai file)
lang/                   en, it
tests/                  test delle parti pure (node --test)
  tests/helpers/        un Foundry finto per montare il companion nei test
```

Gli adattatori di sistema espongono la stessa interfaccia (`prepareHeader`, `prepareSheet`, `prepareActions`, `prepareInventory`, `handle`), quindi aggiungere un sistema vuol dire scrivere un file in `scripts/systems/`.

## Licenza

MIT.
