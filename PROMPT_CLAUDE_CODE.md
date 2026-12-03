# Prompt per Claude Code — Grande aggiornamento di Hanzi SRS

Leggi prima `CLAUDE.md`: contiene le regole di lavoro e il modello dati. Poi leggi tutto `index.html` prima di toccare qualcosa.

## Obiettivo

Un unico grande aggiornamento, in una sola sessione, con una sola direzione. Ci sono undici blocchi (A–K). Ordine di lavoro: **A, F, G, H, I, J, B+K, C, D, E**. Il design (B) e il cursore (K) vengono applicati dopo le funzioni, così coprono tutto. Un commit per blocco, e testa ogni blocco prima di passare al successivo.

Principio generale: **la configurazione di default deve essere la migliore possibile** (l'utente non deve toccare nulla per studiare bene), **e allo stesso tempo tutto deve essere personalizzabile** (Blocco J). Non lasciare mezze modifiche e non introdurre un secondo sistema che faccia la stessa cosa di uno esistente.

Prima di iniziare:
1. Fai una copia di sicurezza di `index.html` fuori dal repository.
2. Controlla che il file attuale funzioni (sintassi, avvio in Playwright, console senza errori). Annota gli eventuali errori già presenti.
3. Elenca le funzioni mai richiamate (oggi almeno `quizView`) e il codice da rimuovere.

---

## Blocco A — Flashcard a versioni multiple (priorità massima)

### Cosa vuole l'utente

Ogni parola viene studiata in più versioni, alternate nella stessa sessione di ripasso, ognuna con il proprio stato di ripasso. Non solo "carattere davanti". Le versioni sono quattro:

| Versione (`sk`) | Fronte | Retro |
|---|---|---|
| `recognition` | carattere | pinyin, traduzione, frase |
| `production` | traduzione italiana | carattere, pinyin |
| `pinyin` | carattere | pinyin con toni (colorati) |
| `listening` | solo audio (sintesi vocale `zh-CN`) | carattere, pinyin, traduzione |

L'utente si autovaluta con i quattro livelli (Again, Hard, Good, Easy), come oggi. Non serve scrivere nulla.

### Regole di scelta

1. Ogni versione ha la propria scheda FSRS. `recognition` mantiene lo stato base `D.srs[id]`. Le altre usano `D.srs["id:sk"]`. Le schede delle altre versioni vengono create alla prima comparsa, non tutte in anticipo.
2. Le versioni vanno studiate in momenti separati: l'utente ritiene che sia più efficace. Quindi:
   - una versione nuova di una parola può comparire solo quando la versione precedente è stata ripassata almeno una volta, e non nello stesso giorno (intervallo minimo configurabile, default 1 giorno);
   - nella coda di una sessione, due versioni della stessa parola non compaiono a meno di `D.set.spacing` voci l'una dall'altra (già implementato in `spaceOut`, mantienilo);
   - ordine di sblocco: `recognition` → `production` → `pinyin` → `listening`.
3. Il livello di competenza decide la frequenza: una versione con stabilità bassa o con molti errori recenti torna più spesso. Questo avviene già con FSRS (stabilità e data di scadenza propri di ciascuna versione). Non aggiungere un secondo meccanismo di priorità parallelo.
4. Le versioni attive sono scelte in Impostazioni (`D.set.skills`, default tutte e quattro). La versione `listening` va disattivata automaticamente se il dispositivo non ha una voce cinese; mostra un avviso chiaro.
5. Il budget giornaliero (`newPerDay`, `revPerDay`) conta le carte-versione, e va spiegato bene nell'interfaccia.
6. Esercizi: l'esito di un esercizio aggiorna lo stato della versione corrispondente. Regola proposta: risposta sbagliata → applica `Again` alla scheda di quella versione (se esiste); risposta giusta → solo registrata nel log, senza spostare la scadenza. Se pensi che la regola vada cambiata, spiegalo e chiedi.

### Da eliminare in questo blocco

- `promoteCheck` e `D.set.promo`: con tutte le versioni presenti da subito la promozione non serve più. Sostituisci la logica con quella sopra, senza lasciare tracce.
- Il vecchio calcolo `reviewOld`, solo quando il Blocco D avrà reso FSRS sempre disponibile offline. Prima di allora lascialo.

### Migrazione dati

- Porta `schemaVersion` a 5. Le schede `D.srs["id:production"]` già esistenti (create dalla promozione) vengono conservate come stato della versione `production`.
- Backup automatico completo prima della migrazione (vedi `CLAUDE.md`, regola 4).
- Test: migrazione di dati finti con 200 parole, alcune con schede promosse, verificando che non si perda nulla (conteggio carte, `reps`, `due`, `log`).

### Verifica del blocco

Test automatici con harness Node su: sblocco ordinato delle versioni, intervallo minimo di un giorno, spaziatura in coda, rating che aggiorna solo la versione mostrata, annulla, eliminazione di una parola che rimuove tutte le sue schede, migrazione. Test in Playwright: le prime 10 carte di una sessione mostrano più di un tipo di fronte quando ci sono parole con più versioni dovute.

---

## Blocco B — Design: «moderno colorato»

Direzione scelta dall'utente: moderno e colorato, con progressi evidenti e qualche animazione. Mobile-first (telefono), ottimo anche su desktop.

- **Sistema di design con variabili CSS**: colori, spazi, raggi, ombre, tipografia, tutto in `:root`. Modalità chiara, scura e automatica. Nessun colore scritto a mano fuori dalle variabili.
- **Un colore per versione**: riconoscimento, produzione, pinyin, ascolto. Compare come fascia o etichetta sulla carta, nelle statistiche e nelle impostazioni. Scegli palette con contrasto sufficiente (WCAG AA) in chiaro e scuro, e verifica con un calcolo del contrasto.
- **Colori dei toni** per il pinyin (quattro toni + neutro), coerenti ovunque. Il carattere resta ben leggibile anche per chi non distingue i colori: aggiungi anche il segno del tono.
- **Home**: titolo del giorno, anello di avanzamento delle carte previste/ripassate, serie di giorni consecutivi, pulsante grande «Inizia ripasso».
- **Carta**: carattere molto grande, animazione di rotazione leggera, feedback visivo del gesto (la carta si inclina e prende il colore del livello mentre la trascini), pulsanti dei quattro livelli ben visibili anche senza gesti, con etichette Again/Hard/Good/Easy in italiano chiaro.
- **Navigazione** a barra in basso con icone (SVG inline, non emoji), voce attiva evidente, aree toccabili di almeno 44 px.
- **Statistiche**: grafico dei ripassi per giorno, ritenzione per versione, parole per stato (nuova, in apprendimento, consolidata, da recuperare). Grafici in SVG o canvas senza librerie pesanti.
- **Dizionario, Frasario, Esercizi, Impostazioni**: stessa lingua visiva (card arrotondate, ombre morbide, gerarchia tipografica), senza cambiare le funzioni.
- **Tipografia**: caratteri cinesi con stack `"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif`; testo latino con un font di sistema moderno. Nessun font esterno obbligatorio, così l'app funziona anche offline.
- **Accessibilità**: attributi `aria`, focus visibile, rispetto di `prefers-reduced-motion` (spegni le animazioni), `prefers-color-scheme`, contrasto verificato, niente informazioni solo a colore.
- **Prestazioni**: nessuna animazione su elenchi lunghi, nessun ricalcolo pesante a ogni render.

Verifica: screenshot Playwright a 390×844 e 1280×800, chiaro e scuro, di Home, carta (fronte e retro per ciascuna versione), Esercizi, Statistiche, Dizionario, Impostazioni. Controlla che non ci siano testi tagliati o scorrimenti orizzontali.

---

## Blocco C — Dati, archiviazione e sincronizzazione

1. **Archiviazione parole**: aggiungi un flag `arch` sulla carta. Le parole archiviate non entrano in coda né negli esercizi, restano nel Vocabolario con un filtro «Archiviate» e si possono ripristinare con tutta la loro storia. Archiviare non cancella nulla.
2. **Sincronizzazione per elemento**: oggi `syncPush`/`syncPull` sovrascrivono l'intero archivio. Sostituisci con una fusione per elemento:
   - ogni carta, frase, nota, voce di dizionario e scheda SRS ha un campo `u` (timestamp dell'ultima modifica);
   - alla sincronizzazione si scarica il dato remoto, si fonde elemento per elemento (vince `u` più recente), si ricarica l'unione, e solo allora la si salva;
   - le cancellazioni sono registrate come «lapidi» (`D.del[id]=timestamp`) così non riappaiono sull'altro dispositivo;
   - il `log` si fonde per unione, deduplicando per `t+id+sk`;
   - nessun cambio alla tabella Supabase `user_data` (una riga per utente, `payload jsonb`): resta lo schema attuale, la fusione è nel client.
3. **Mai perdere dati in sincronizzazione**: prima della prima fusione, backup locale. In caso di errore di rete o di fusione, l'app non scrive nulla e mostra un messaggio chiaro.
4. **Backup**: promemoria visibile in Impostazioni con la data dell'ultimo backup scaricato.
5. Test della fusione con due archivi finti divergenti: modifiche su elementi diversi, stessa modifica concorrente, cancellazione su un lato, `log` con eventi in comune.

---

## Blocco D — PWA offline e verifica dell'aggiornamento

1. **Librerie in locale**: scarica `ts-fsrs@5.4.1`, `seedrandom@3.0.5`, `@supabase/supabase-js@2.45.4`, SheetJS 0.18.5 in `vendor/` e punta l'app a quei file, così l'app non dipende da CDN. Verifica gli hash e mantieni le versioni attuali.
2. **Service worker** (`sw.js`) che mette in cache l'app e le librerie, con strategia «rete prima, cache come ripiego» per `index.html` e cache per `vendor/` e icone.
3. **Numero di versione**: costante `APP_VERSION` (es. `2026.12.1`) mostrata in Impostazioni, nella console e nel nome della cache del service worker. L'utente non riusciva a capire se l'aggiornamento fosse arrivato: deve poterlo vedere. Aggiungi anche un pulsante «Controlla aggiornamenti» che ricarica app e cache.
4. Dopo che FSRS è sempre disponibile offline, rimuovi `reviewOld`, il confronto di programmazione e ogni ramo che gestisce «libreria non caricata».
5. `manifest.json`: nome, colori coerenti con il nuovo design, `theme_color` e `background_color` allineati.

---

## Blocco E — Pulizia, errori e documentazione

- Rimuovi le funzioni mai richiamate e le chiavi del modello dati non più usate (cerca anche `D.attempts`, `D.skillSrs`, `skillsOn`: non devono esistere).
- Controlla ogni pulsante e ogni `onclick` dell'interfaccia: la funzione richiamata deve esistere. Scrivi un test che lo verifichi automaticamente.
- Gestione errori: nessun errore silenzioso in salvataggio, importazione, sincronizzazione. Messaggi in italiano comprensibili.
- Importazione CSV/Excel: mantieni il formato `caratteri;pinyin;tag;traduzione. frase_esempio` e CSV `caratteri, pinyin, tag, traduzione, frase`. Segnala le righe scartate invece di ignorarle.
- Aggiorna `README.md`: oggi dice che i dati non si sincronizzano, ed è sbagliato. Descrivi pubblicazione, sincronizzazione, backup, installazione come app, aggiornamento.
- Crea la cartella `tests/` con harness Node e script Playwright, e un `tests/README.md` con i comandi.

---

## Blocco F — Bozze: sezione visibile e copia in un clic per l'AI

Nota per Claude Code: nel codice attuale **non esiste una sezione chiamata «Bozze»**. L'utente intende con «bozze» i vocaboli raccolti ma non ancora integrati nel Vocabolario (oggi stanno nel Dizionario personale, `D.dict`, e vengono trasformati in carte da `syncDictCards`). Verifica nel codice, e se la lettura è giusta chiama questo insieme **Bozze** in tutta l'interfaccia. Se trovi un'altra struttura che corrisponde meglio, fermati e chiedi.

Cosa deve fare:
1. **Visibilità**: voce «Bozze» nella barra di navigazione principale, con un badge che mostra quante ce ne sono. Ogni parola nuova (aggiunta a mano, da testo scomposto, da esercizio, da scheda) che non è ancora una carta finisce nelle Bozze.
2. **Copia in un solo clic**: pulsante grande «Copia tutto per l'AI». Mette negli appunti **un solo messaggio** fatto così: il prompt di impaginazione (`PROMPT_IMP`, già esistente, modificabile dall'utente in Impostazioni; non creare un secondo prompt), una riga vuota, poi l'elenco delle bozze una per riga (caratteri, pinyin se noto, traduzione se nota). Un solo punto del codice costruisce questo messaggio.
3. Opzioni, in un menu piccolo accanto al pulsante: copia tutte / solo le selezionate / solo quelle non ancora copiate. Dopo la copia, segna le bozze come «inviate» (con data) senza toglierle dall'elenco, e permettere di annullare il segno.
4. **Ritorno dall'AI**: nella stessa schermata, un campo «Incolla la risposta dell'AI». L'app la legge con l'importazione esistente (`caratteri;pinyin;tag;traduzione. frase`), mostra un'anteprima con le righe scartate, e alla conferma crea le carte e toglie le bozze corrispondenti. Nessuna duplicazione di carte già esistenti (avvisa).
5. Compatibilità clipboard su telefono: se `navigator.clipboard` non è disponibile, mostra il testo in un riquadro già selezionato con il messaggio «Tocca e tieni premuto per copiare». Mai un fallimento silenzioso.
6. Migrazione: le voci di `D.dict` già presenti e non ancora carte diventano bozze, senza perdere campi. Backup prima.

---

## Blocco G — Scheda parola apribile ovunque, modificabile sul posto

Durante il ripasso delle flashcard, durante gli esercizi (Riordina, Accoppiamento, Pinyin, Toni, Traduzione) e in Frasario/Dizionario, l'utente può aprire la scheda di una parola e **modificarla senza uscire**.

- Un pulsante discreto «Scheda» (icona) in ogni punto dove compare una parola, e il tocco prolungato o il doppio tocco sul carattere come scorciatoia.
- Si apre un pannello dal basso (bottom sheet) sopra la schermata corrente. Mostra: carattere, pinyin con toni colorati, traduzione, frase d'esempio, categorie, immagine, nota collegata, stato di ripasso per ciascuna versione, ultime risposte. Ha le azioni: audio, preferito, archivia, **modifica**.
- **Modifica sul posto**: tutti i campi editabili nello stesso pannello. Salvando, la schermata sotto si aggiorna e l'utente torna **alla stessa carta o allo stesso esercizio**, senza perdere lo stato (carta girata, tessere già posizionate, tempo). Il cronometro del ripasso si mette in pausa mentre il pannello è aperto, così il tempo di modifica non falsa le statistiche.
- Chiusura con scorrimento verso il basso, pulsante di chiusura e tasto Esc. Rispetta aria e focus.
- **Un solo editor**: lo stesso componente serve il pannello e la pagina di modifica del Vocabolario. Non duplicare il codice dell'editor. Rimuovi quello vecchio se diventa inutile.
- Se la parola modificata cambia il carattere o il pinyin, aggiorna anche le carte-versione già create e i frammenti che la usano (esercizi attivi), senza perdere gli stati di ripasso, che sono legati all'`id`.

---

## Blocco H — Scomposizione di frasi e testi in parole, e nuovo «Riordina»

Obiettivo: ogni frase o testo si scompone in **parole** (non solo caratteri), e questa scomposizione alimenta la sezione Riordina e il resto dell'app.

1. **Segmentazione**, in quest'ordine:
   - `Intl.Segmenter("zh", {granularity:"word"})` quando disponibile nel browser (nessuna libreria);
   - ripiego: massima corrispondenza in avanti contro il lessico dell'utente (carte, dizionario, bozze) più una lista di parole comuni inclusa in `vendor/` (scegli una fonte con licenza compatibile, ad esempio CC-CEDICT limitata alle parole utili, e **dichiaralo all'utente** con licenza e provenienza);
   - il pinyin delle parole viene dal lessico dell'utente quando c'è, altrimenti da una libreria di conversione inclusa in `vendor/` (valuta una libreria con licenza permissiva, dichiarala); mai dal caso.
2. **Correzione manuale**: l'utente può unire due pezzi o dividerne uno in una frase e salvare la scomposizione corretta (`D.sents[i].seg`, `D.dict[i].seg`). Riordina usa quella salvata.
3. **Vista «Scomponi»** per ogni frase o testo: una riga di tessere, ciascuna con pinyin, traduzione (se nota) e stato (conosciuta, in apprendimento, sconosciuta). Una parola sconosciuta si manda alle **Bozze** con un tocco. I testi lunghi si scompongono per frasi e poi per parole.
4. **Riordina nuovo**:
   - le tessere sono parole (con pinyin mostrabile o nascosto a scelta);
   - difficoltà regolabile: numero di parole, aggiunta di tessere-esca (parole sbagliate ma plausibili), pinyin visibile o no, traduzione italiana come aiuto;
   - modalità inversa: dal cinese all'ordine delle parole in italiano non serve; mantieni solo cinese ← italiano;
   - controllo ordine accettando varianti valide quando la frase ha più ordini corretti (almeno per i complementi di tempo e luogo comuni; se non gestibile, segnala all'utente invece di dichiarare errata una frase corretta);
   - l'esito alimenta la versione `production` delle parole coinvolte con le regole del Blocco A;
   - rimuovi la vecchia logica per caratteri se resta inutilizzata.
5. Importazione di frasi: le frasi importate (`frasi_hsk1.txt` e simili, formato `cinese,pinyin,traduzione,livello,parola`) vengono scomposte al momento dell'importazione, e segnalate quelle che non si scompongono bene.
6. Test: scomposizione di almeno 30 frasi HSK1 e 10 testi corti, con controllo a mano di una frazione. Un test verifica che la ricomposizione delle tessere restituisca esattamente il testo originale.

---

## Blocco I — Note integrate

Oggi le note stanno in un pannello a parte (pulsante «✎ Nota»), poco usato. Vanno integrate nel resto dell'app.

- **Collegamento a un elemento**: ogni nota può essere attaccata a una parola, una frase, un testo o una voce di dizionario (`n.ref = {tipo, id}`), oppure restare libera.
- Nella scheda parola (Blocco G) c'è una sezione «Note» con aggiunta rapida, e un'icona sul carattere mostra che esiste una nota.
- **Durante il ripasso**: scrivere una nota su una carta richiede un tocco e non interrompe la sessione. Può essere vocale (se supportato) o testuale.
- **Vista Note** dedicata: elenco con ricerca, filtri (per parola, per tipo, per data, libere/collegate), possibilità di trasformare una nota in **bozza** (se contiene una parola da aggiungere) o in frase d'esempio della parola.
- Mantieni le note già salvate (`D.notes`): quelle esistenti diventano «libere», con la sezione di provenienza conservata.
- Il vecchio pulsante flottante può restare come scorciatoia, ma dentro lo stesso sistema, non un secondo.

---

## Blocco J — Personalizzazione profonda, con default ottimo

Regola: **tutte** le opzioni hanno un valore di default scelto per studiare bene, senza che l'utente tocchi nulla. In più, tutto è modificabile.

1. **Profili pronti**: «Consigliato» (default), «Intensivo», «Rilassato», «Solo ripasso». Un profilo cambia molte impostazioni insieme, e l'utente può modificarne singole e salvarle come «Personalizzato». Pulsante «Ripristina consigliato» per sezione e per tutto.
2. **Sezioni chiare** delle Impostazioni (con ricerca delle impostazioni): Ripasso, Versioni delle carte, Esercizi, Aspetto, Audio, Gesti e tastiera, Dati e sincronizzazione, Bozze e AI, Avanzate.
3. Cosa deve essere configurabile, come minimo:
   - Ripasso: nuove al giorno, ripassi al giorno, ritenzione desiderata, mix nuove/ripassi, distanza tra versioni della stessa parola, ordine di sblocco, intervallo minimo tra versioni, orario di inizio del «giorno», durata massima sessione;
   - Versioni: quali attive, fronte e retro per ciascuna, cosa mostrare sul retro (pinyin, traduzione, frase, immagine, nota);
   - Esercizi: tipi attivi, difficoltà di Riordina (Blocco H), numero di esche, tempi;
   - Aspetto: tema, colore di accento tra una scelta di palette, dimensione del carattere cinese, densità (comoda/compatta), animazioni attive o ridotte, colori dei toni, caratteri semplificati o tradizionali **solo se già gestiti** (non aggiungerli senza chiedere);
   - Audio: voce, velocità, riproduzione automatica sul fronte o sul retro;
   - Gesti: mappa dei quattro gesti (ognuno associabile a uno dei quattro livelli, cambiabile), sensibilità, tasti rapidi, vibrazione;
   - Bozze e AI: testo del prompt, formato dell'elenco copiato.
4. **Esporta e importa le impostazioni** come file JSON, separato dai dati.
5. Ogni impostazione ha un testo breve che spiega cosa fa e qual è il valore consigliato. Nessun interruttore senza spiegazione.
6. Le impostazioni fanno parte del modello dati (`D.set`) con migrazione: nessuna impostazione esistente va persa.
7. Test: ogni impostazione modificata cambia davvero il comportamento (almeno quelle del ripasso, verificate con harness Node) e «Ripristina consigliato» riporta ai valori di default.

---

## Blocco K — Cursore moderno

L'utente chiede che il **cursore** (lo slider) sia più moderno. Nel codice c'è oggi lo slider `#dslide` del lettore del dizionario, e ne potranno servire altri (ritenzione, limiti, velocità audio, difficoltà). Se con «cursore» intendeva altro (per esempio il puntatore del gesto), fermati e chiedi.

- Un solo componente CSS per tutti i `input[type=range]` dell'app, stilato per WebKit e Firefox: binario sottile arrotondato con la parte percorsa riempita nel colore di accento, maniglia grande (almeno 28 px, area toccabile 44 px), ombra morbida, ingrandimento leggero durante il trascinamento, animazione che rispetta `prefers-reduced-motion`.
- Etichetta con il valore che segue la maniglia durante il trascinamento, e tacche per i valori discreti.
- Funziona con tastiera (frecce, Home, Fine) e con screen reader (`aria-valuetext` leggibile).
- Colori dalle variabili del design (Blocco B), chiaro e scuro.
- Nessuna libreria. Controlla anche che sul telefono il trascinamento non faccia scorrere la pagina.

---

## Criteri di accettazione (controllali uno per uno nel resoconto)

1. `node --check` sul JavaScript passa e Playwright avvia l'app senza errori in console.
2. Le prime carte di una sessione mostrano versioni diverse della stessa parola in momenti diversi, mai nello stesso giorno per la stessa parola.
3. Dati esistenti migrati senza perdita, con backup. Nessuna riga di migrazione azzera i progressi.
4. Nessuna funzione mai richiamata, nessun `onclick` verso funzione inesistente.
5. L'app si apre offline dopo il primo caricamento e mostra `APP_VERSION`.
6. Fusione di sincronizzazione verificata con i test sopra.
7. Screenshot dei punti elencati nel Blocco B, senza testi tagliati.
8. Bozze: un clic copia un messaggio unico (prompt + elenco), l'incolla della risposta dell'AI crea le carte, e funziona anche con clipboard non disponibile.
9. Scheda parola apribile da ripasso ed esercizi, modificabile sul posto, e si torna alla stessa carta o allo stesso esercizio senza perdere lo stato.
10. Riordina usa parole, non caratteri; la ricomposizione delle tessere restituisce il testo originale; la scomposizione è correggibile e salvata.
11. Note collegate a elementi, visibili nella scheda parola; note esistenti conservate.
12. Impostazioni con profili, spiegazioni, ripristino, esportazione e test di ogni impostazione importante.
13. Un solo cursore moderno applicato a tutti gli slider.
14. Resoconto finale scritto: file toccati, novità, test eseguiti e risultati, punti non verificati (per esempio il test su telefono reale e la sincronizzazione reale con Supabase, che richiedono l'utente).

## Cose da NON fare

- Non azzerare, ricreare o «ripulire» dati utente.
- Non cambiare la tabella Supabase senza chiederlo.
- Non copiare codice da altre fonti senza dichiararlo.
- Non aggiungere dipendenze non necessarie né librerie di grafica pesanti.
- Non lasciare due sistemi per la stessa cosa (ad esempio due promozioni, due calcoli di ripasso).
- Non dichiarare «fatto» senza averlo eseguito e controllato.
- Non scegliere in silenzio una lettura incerta delle richieste: dove il prompt dice «fermati e chiedi» (Bozze, cursore, licenze delle liste di parole), chiedi all'utente.
- Non duplicare componenti: un solo editor di parola, un solo costruttore del messaggio per l'AI, un solo componente per i cursori.

## Dopo il lavoro

Fornisci all'utente: l'elenco dei file da caricare su GitHub, il promemoria di scaricare il backup JSON prima dell'aggiornamento, e il modo di controllare `APP_VERSION` per vedere se la nuova versione è arrivata.
