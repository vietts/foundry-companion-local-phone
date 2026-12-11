# Level up guidato — piano di lavoro

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** per i PG con la Scheda del tavolo, il level up diventa un percorso unico nel vestito della scheda: «Cosa ottieni» → passi con scelta, uno per pagina, con nomi italiani → riepilogo «prima → dopo» → incantesimi; computer e telefono.

**Architecture:** il wizard di dnd5e (`AdvancementManager`) resta la finestra e fa il salvataggio. Un hook di render lo trasforma quando il manager è segnato `fsGuidato`: barra dei passi, riga di guida, pagina d'apertura sovrapposta, passi senza scelta avanzati da soli, riepilogo sovrapposto che intercetta «Completa». Le parti di calcolo (testi, riassunto dei passi, confronto) sono funzioni pure testate con `node --test`.

**Tech Stack:** Foundry VTT 14 (ApplicationV2), dnd5e 6.1.2, ES modules senza build, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-11-level-up-guidato-design.md`

## Global Constraints

- Vale solo per i PG con flag `core.sheetClass` = `foundry-companion-local-phone.SchedaTavoloDnd`, su computer **e** telefono; tutti gli altri PG si comportano come oggi.
- Il salvataggio resta di dnd5e: mai `actor.update` / `createEmbeddedDocuments` nostri durante il level up.
- Nessun testo inglese dove esiste l'italiano: i titoli degli avanzamenti passano dal dizionario; titolo sconosciuto = resta com'è.
- Vestito: classi e variabili di `styles/tema-tavolo.css` (`.fs-tema`, `--ft-*`); ogni regola nuova sotto `.application.fs-tema` o `#fcp-picker.fs-tema` (il test di perimetro esistente deve continuare a passare).
- Finestre staccate di v14: `element.ownerDocument`, mai `document` globale.
- Testi utente in `lang/it.json` e `lang/en.json`, chiavi piatte `FCP.LU.*`.
- Test: `PORTALE_REF=feat/schede-slot-patto node --test tests/*.test.mjs` tutto verde dopo ogni task.
- `git add` solo con percorsi espliciti; commit con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Un passo saltato da solo che non passa la validazione** (dnd5e segna errore e ri-renderizza): niente ciclo infinito di clic; il passo si mostra come pagina normale. → test `deveSaltare` in Task 2.
2. **Passi aggiunti a metà strada** (dnd5e `#synthesizeSteps`, es. scelta di sottoclasse che porta privilegi): la barra si ricalcola a ogni render dai `manager.steps` correnti. → test in Task 2.
3. **Finestra chiusa a metà** (la giocatrice annulla): niente salvato, la lista delle scelte su computer torna quella di dnd5e. → controllo nel Task 5 (prova dal vivo) e `guidaAttiva()` svuotata sull'hook `closeAdvancementManager` (Task 3).
4. **Livello senza scelte né privilegi nuovi** (solo PF): apertura e riepilogo mostrano comunque livello e PF, nessuna pagina vuota. → test in Task 1 e Task 2.
5. **«Completa» arriva da un passo saltato da solo**: invece del salvataggio diretto si apre il riepilogo. → gestito nel Task 3 (un solo intercettore sul bottone `complete`), verificato nel Task 5.

---

### Task 1: Testi e confronto (puri)

**Files:**
- Create: `scripts/level-up-guidato/testi.mjs`
- Create: `scripts/level-up-guidato/confronto.mjs`
- Create: `tests/level-up-guidato.test.mjs`

**Interfaces:**
- Produces:
  - `titoloItaliano(titolo: string): string` — dizionario esatto (chiave = titolo inglese), altrimenti il titolo invariato.
  - `confronta(prima: Foto, dopo: Foto): { righe: {etichetta: string, prima: string, dopo: string}[], nuovi: string[] }`
    con `Foto = { livello: number, pfMax: number, slot: Record<string, {max: number, livello?: number}>, oggetti: {id: string, name: string, type: string}[] }`. Righe solo per ciò che cambia, in quest'ordine: «Livello», «Punti ferita massimi», poi una riga per ogni chiave di `slot` con `max` diverso (`spell1` → «Slot di 1° livello», …, `pact` → «Slot del patto» con il livello del patto nel valore, es. `"2 di 2°"` → `"2 di 3°"`). `nuovi` = nomi degli oggetti con id assente in `prima`, esclusi i duplicati di nome.

Dizionario iniziale (inglese → italiano): Class Features → Privilegi di classe · Fighting Style → Stile di combattimento · Psionic Energy Die → Dado di energia psionica · Aura Distance → Raggio dell'aura · Sneak Attack → Attacco furtivo · Max Prepared Spells → Incantesimi preparati · Eldritch Invocations → Suppliche occulte · Eldritch Invocations Known → Suppliche conosciute · Max Pact Magic Spells → Incantesimi del patto preparati · Archfey Spells → Incantesimi del Signore Fatato · Ability Score Improvement → Aumento dei punteggi · Weapon Mastery → Maestria nelle armi · Cantrips Known → Trucchetti conosciuti · Rage Damage → Danni dell'ira · Rages → Ire · Martial Arts → Arti marziali · Focus Points → Punti concentrazione · Channel Divinity → Incanalare divinità · Wild Shape → Forma selvatica · Sorcery Points → Punti stregoneria · Bardic Die → Dado bardico · Expertise → Competenza esperta · Hit Points → Punti ferita · Subclass → Sottoclasse.

- [ ] **Step 1: Scrivi i test che falliscono**

```js
test("titoli: dizionario esatto, sconosciuti invariati", async () => {
  const { titoloItaliano } = await import("../scripts/level-up-guidato/testi.mjs");
  assert.equal(titoloItaliano("Eldritch Invocations"), "Suppliche occulte");
  assert.equal(titoloItaliano("Class Features"), "Privilegi di classe");
  assert.equal(titoloItaliano("Punti Ferita"), "Punti Ferita");
  assert.equal(titoloItaliano(""), "");
});
test("confronto: livello, PF, slot del patto, oggetti nuovi", async () => {
  const { confronta } = await import("../scripts/level-up-guidato/confronto.mjs");
  const prima = { livello: 4, pfMax: 33, slot: { pact: { max: 2, livello: 2 } }, oggetti: [{ id: "a", name: "Falcetto", type: "weapon" }] };
  const dopo = { livello: 5, pfMax: 40, slot: { pact: { max: 2, livello: 3 } }, oggetti: [{ id: "a", name: "Falcetto", type: "weapon" }, { id: "b", name: "Intermittenza", type: "spell" }] };
  const r = confronta(prima, dopo);
  assert.deepEqual(r.righe.map(x => x.etichetta), ["Livello", "Punti ferita massimi", "Slot del patto"]);
  assert.deepEqual(r.righe[2], { etichetta: "Slot del patto", prima: "2 di 2°", dopo: "2 di 3°" });
  assert.deepEqual(r.nuovi, ["Intermittenza"]);
});
test("confronto: solo PF, niente righe vuote", async () => {
  const { confronta } = await import("../scripts/level-up-guidato/confronto.mjs");
  const f = (l, pf) => ({ livello: l, pfMax: pf, slot: { spell1: { max: 4 } }, oggetti: [] });
  const r = confronta(f(4, 24), f(5, 28));
  assert.deepEqual(r.righe.map(x => x.etichetta), ["Livello", "Punti ferita massimi"]);
  assert.deepEqual(r.nuovi, []);
});
```

- [ ] **Step 2:** `node --test tests/level-up-guidato.test.mjs` → FAIL (moduli mancanti).
- [ ] **Step 3:** implementa `testi.mjs` e `confronto.mjs` (nessun accesso a `game`/`CONFIG`: le etichette sono stringhe italiane fisse nel modulo).
- [ ] **Step 4:** `node --test tests/level-up-guidato.test.mjs` → PASS; poi tutta la suite verde.
- [ ] **Step 5:** commit `Level up guidato: dizionario dei titoli e confronto prima/dopo`.

### Task 2: Riassunto dei passi (puro)

**Files:**
- Create: `scripts/level-up-guidato/passi.mjs`
- Test: `tests/level-up-guidato.test.mjs`

**Interfaces:**
- Consumes: `titoloItaliano` (Task 1).
- Produces:
  - `riassumiPasso(p: PassoGrezzo): Riassunto` con
    `PassoGrezzo = { type: string, title: string, level: number, pfMedia?: number, scelte?: number, ora?: string, dopo?: string, oggetti?: string[], opzionale?: boolean }`
    e `Riassunto = { tipo, titolo, pagina: boolean, voce: string, daScegliere: boolean }`.
    Regole: `HitPoints` → pagina true, voce `"+{pfMedia} punti ferita (media)"`; `ItemChoice` → pagina true, daScegliere true, voce `"{scelte} da scegliere: {titolo}"`; `AbilityScoreImprovement` → pagina true, daScegliere true, voce `"Talento o aumento dei punteggi"`; `Subclass` → pagina true, daScegliere true, voce `"La sottoclasse"`; `Trait` → pagina true, daScegliere true, voce `titolo`; `ScaleValue` → pagina false, voce `"{titolo}: {ora} → {dopo}"`; `ItemGrant` → pagina solo se `opzionale`, voce `"{titolo}: {oggetti.join(', ')}"`; tipo sconosciuto → pagina true, voce `titolo`.
  - `barra(riassunti: Riassunto[], indiceCorrente: number): { etichetta: string, stato: "fatto"|"ora"|"dopo" }[]` — prima voce «Cosa ottieni», poi un'etichetta per ogni riassunto con `pagina` (titolo), ultima «Fine»; `indiceCorrente` è l'indice nei riassunti completi, i passi senza pagina contano come fatti.
  - `deveSaltare(r: Riassunto, indice: number, giaSaltati: Set<number>): boolean` — true se `!r.pagina` e `indice` non è in `giaSaltati` (un secondo render sullo stesso passo, per errore di validazione, lo mostra come pagina).

- [ ] **Step 1: Scrivi i test che falliscono**

```js
test("riassunto: Niffer 4→5", async () => {
  const { riassumiPasso } = await import("../scripts/level-up-guidato/passi.mjs");
  const passi = [
    { type: "HitPoints", title: "Punti Ferita", level: 5, pfMedia: 7 },
    { type: "ItemChoice", title: "Eldritch Invocations", level: 5, scelte: 2 },
    { type: "ScaleValue", title: "Eldritch Invocations Known", level: 5, ora: "3", dopo: "5" },
    { type: "ItemGrant", title: "Archfey Spells", level: 5, oggetti: ["Intermittenza", "Crescita vegetale"] }
  ].map(riassumiPasso);
  assert.deepEqual(passi.map(p => p.pagina), [true, true, false, false]);
  assert.equal(passi[0].voce, "+7 punti ferita (media)");
  assert.equal(passi[1].voce, "2 da scegliere: Suppliche occulte");
  assert.equal(passi[2].voce, "Suppliche conosciute: 3 → 5");
  assert.equal(passi[3].voce, "Incantesimi del Signore Fatato: Intermittenza, Crescita vegetale");
});
test("barra: i passi senza pagina non compaiono, passi aggiunti a metà sì", async () => {
  const { riassumiPasso, barra } = await import("../scripts/level-up-guidato/passi.mjs");
  const r = [{ type: "HitPoints", title: "Punti Ferita", level: 5, pfMedia: 7 }, { type: "ScaleValue", title: "Sneak Attack", level: 5, ora: "2d6", dopo: "3d6" }].map(riassumiPasso);
  assert.deepEqual(barra(r, 0).map(b => [b.etichetta, b.stato]), [["Cosa ottieni", "fatto"], ["Punti Ferita", "ora"], ["Fine", "dopo"]]);
  const r2 = [...r, riassumiPasso({ type: "ItemChoice", title: "Fighting Style", level: 5, scelte: 1 })];
  assert.equal(barra(r2, 2).at(-2).etichetta, "Stile di combattimento");
});
test("deveSaltare: una volta sola per passo", async () => {
  const { riassumiPasso, deveSaltare } = await import("../scripts/level-up-guidato/passi.mjs");
  const s = riassumiPasso({ type: "ScaleValue", title: "Aura Distance", level: 6, ora: "3", dopo: "3" });
  assert.equal(deveSaltare(s, 2, new Set()), true);
  assert.equal(deveSaltare(s, 2, new Set([2])), false);
  assert.equal(deveSaltare(riassumiPasso({ type: "HitPoints", title: "Punti Ferita", level: 5, pfMedia: 5 }), 0, new Set()), false);
});
```

- [ ] **Step 2:** esegui → FAIL. **Step 3:** implementa `passi.mjs`. **Step 4:** esegui → PASS, suite verde. **Step 5:** commit `Level up guidato: riassunto dei passi e barra`.

### Task 3: La cornice sul wizard di dnd5e

**Files:**
- Create: `scripts/level-up-guidato/guida.mjs`
- Create: `styles/level-up-guidato.css`
- Modify: `scripts/app/level-up.mjs` (segna il manager), `scripts/scheda-tavolo/tema.mjs` (porta e foglio), `scripts/app/advancement.mjs` (niente tema chiaro sui guidati), `scripts/main.mjs` (installa), `lang/it.json`, `lang/en.json`
- Test: `tests/scheda-tavolo.test.mjs` (il test di perimetro CSS esteso a `styles/level-up-guidato.css`)

**Interfaces:**
- Consumes: `riassumiPasso`, `barra`, `deveSaltare` (Task 2); `confronta` (Task 1); `titoloItaliano` (Task 1).
- Produces:
  - in `tema.mjs`: `haSchedaTavolo(actor): boolean` (solo il flag, vale anche sul telefono); `usaSchedaTavolo` diventa `!fcp-active && haSchedaTavolo(actor)` (comportamento invariato); `vesti(el, actor, { ovunque = false } = {})` — con `ovunque` usa `haSchedaTavolo`; `FOGLI` aggiunge `["fcp-level-up-guidato-stile", "styles/level-up-guidato.css"]`.
  - in `guida.mjs`: `usaGuidato(actor): boolean` (= `haSchedaTavolo`), `guidaAttiva(): Actor|null` (l'attore di un manager guidato aperto, altrimenti null), `installaLevelUpGuidato(): void`.
  - in `level-up.mjs`: prima di `render`, `manager.fsGuidato = usaGuidato(actor)`.
- Comportamento di `installaLevelUpGuidato` (hook `renderAdvancementManager`, solo se `app.fsGuidato`):
  - `vesti(element, actor, { ovunque: true })` + classe `fs-lu`; sul telefono (`body.fcp-active`) la finestra a tutto schermo (regola in `level-up-guidato.css` sotto `.application.fs-tema.fs-lu`).
  - converte ogni `manager.steps[i]` con `flow` in `PassoGrezzo` (`advancement.type`, `title`, `flow.level`; `pfMedia` = `advancement.average` + `actor.system.abilities.con.mod`; `scelte` = `configuration.choices[level].count`; `ora`/`dopo` = `valueForLevel(level-1/level)?.display ?? String(...)`; `oggetti` = nomi da `fromUuidSync(item.uuid)` di `configuration.items`; `opzionale` = `configuration.optional`).
  - inserisce in testa a `.window-content` una `nav.fs-lu-barra` da `barra(...)` e sopra il form del passo una `p.fs-lu-guida` con la riga del tipo (chiavi `FCP.LU.Guida.HitPoints` «Prendi la media o tira il dado.», `.ItemChoice` «Scegli {n} dall'elenco: tocca il nome per leggere cosa fa.», `.AbilityScoreImprovement` «Scegli un talento oppure aumenta due punteggi.», `.Subclass` «Scegli la tua sottoclasse.», `.Trait` «Scegli dalla lista.», `.Altro` «Controlla e vai avanti.»); il titolo `h3` del passo passa da `titoloItaliano`.
  - al primo render: sovrapposizione `.fs-lu-apertura` «Al livello {n} {nome} ottiene:» con le `voce` di tutti i riassunti (quelle `daScegliere` segnate «da scegliere»), più «Alla fine: gli incantesimi» se `isCaster` di una classe; bottone «Cominciamo» (`FCP.LU.Comincia`) la toglie.
  - passi da saltare: se `deveSaltare(...)`, aggiungi l'indice ai saltati e fai `click()` sul bottone `[data-action="next"]` o `[data-action="complete"]` del `nav` del manager.
  - riepilogo: listener in cattura sul bottone `[data-action="complete"]`; se non ancora confermato, `preventDefault` + `stopImmediatePropagation` e mostra `.fs-lu-riepilogo` con `confronta(fotografa(actor), fotografa(manager.clone))` (`fotografa` legge `system.details.level`, `system.attributes.hp.max`, `system.spells` (`max`, e `level` per `pact`), `items` → `{id,name,type}`); bottoni «Indietro» (chiude il riepilogo) e «Conferma: sali al livello {n}» (segna confermato e rifà `click()` sul bottone).
  - `guidaAttiva()`: insieme dei manager guidati aperti; si aggiunge al render, si toglie su `closeAdvancementManager`.
  - `advancement.mjs`: se `app.fsGuidato` non applica il tema chiaro.

- [ ] **Step 1:** estendi il test di perimetro CSS in `tests/scheda-tavolo.test.mjs` per leggere anche `styles/level-up-guidato.css`; esegui → FAIL (file assente).
- [ ] **Step 2:** scrivi `level-up-guidato.css` (barra a pillole come `.fs-bottone`, voce «ora» piena crema; sovrapposizioni a tutto il riquadro con `var(--ft-velo)` e vetro; riga di guida in corsivo Fell `--ft-testo-2`) e `guida.mjs`, collega tutto; testi in `lang`. Esegui suite → PASS.
- [ ] **Step 3:** `node --check` su ogni file toccato; commit `Level up guidato: la cornice sul wizard di dnd5e`.

### Task 4: La nostra lista delle scelte anche su computer, durante il level up guidato

**Files:**
- Modify: `scripts/app/picker.mjs`

**Interfaces:**
- Consumes: `guidaAttiva()` (Task 3), `vesti` (tema.mjs).
- Produces: in `CB.select`, la lista nostra si usa se `body.fcp-active` **oppure** `guidaAttiva()`; nel secondo caso (e anche sul telefono se l'attore guidato ha la Scheda) la radice `#fcp-picker` riceve `vesti(root, guidaAttiva(), { ovunque: true })`.

- [ ] **Step 1:** modifica il gate e la vestizione; `node --check scripts/app/picker.mjs`; suite verde.
- [ ] **Step 2:** commit `Level up guidato: la nostra lista delle scelte anche su computer`.

### Task 5: Installazione e prova vera

- [ ] **Step 1:** cherry-pick dei commit nel pacchetto di deploy (`/private/tmp/claude-501/s/707185506074/scratchpad/deploy-companion`), copia del modulo e degli attori di Faglia sulla VPS, rsync (procedura dell'11/12 nella memoria). **Serve il sì di Francesco per l'installazione.**
- [ ] **Step 2:** Niffer con la Scheda del tavolo (temporanea), «Sali al livello 5»: apertura con le voci attese (PF media, 2 suppliche da scegliere, suppliche conosciute 3 → 5, incantesimi del patto 5 → 6, Intermittenza e Crescita vegetale); barra «Cosa ottieni · Punti Ferita · Suppliche occulte · Fine»; i passi dei numeri non si vedono; le suppliche con la nostra lista vestita; riepilogo con Livello 4 → 5, PF 33 → 40, Slot del patto 2 di 2° → 2 di 3°; conferma; ricarica: salvato; incantesimi aperti da soli; nessun doppione.
- [ ] **Step 3:** riporta Niffer al 4 (`forLevelChange(actor, classId, -1)`), confronto campo per campo con la copia, flag tolto.
- [ ] **Step 4:** stessa prova su Willow (solo privilegi: «Memorizzare incantesimi»), anche chiudendo a metà una volta (niente salvato, lista dnd5e di nuovo normale).
- [ ] **Step 5:** stessa apertura dal telefono (companion, viewport stretta) su Niffer: a tutto schermo, vestito scuro; annulla senza salvare.
- [ ] **Step 6:** aggiorna la memoria `foundry_scheda_faglia_desktop.md`.
