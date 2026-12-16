# Hanzi SRS

App web (PWA) per studiare il vocabolario cinese del primo anno: flashcard con ripetizione dilazionata FSRS in quattro versioni (riconoscimento, produzione, pinyin, ascolto), esercizi, frasario, dizionario personale, Bozze da completare con l'AI, note e statistiche. Un solo file `index.html`, nessun server, nessuna build.

## Pubblicazione su GitHub Pages

1. Carica tutti i file di questa cartella nella radice del repository, branch `main` (cartella `tests/` facoltativa: serve solo per i test).
2. **Settings → Pages**: «Deploy from a branch», branch `main`, cartella `/ (root)`.
3. Dopo qualche minuto l'app è su `https://TUO-NOME.github.io/NOME-REPOSITORY/`.

File necessari: `index.html`, `sw.js`, `manifest.json`, `icon.svg`, `icon-192.png`, `icon-512.png`, `.nojekyll` e tutta la cartella `vendor/`.

## Installazione come app

Su telefono apri il link in Safari (iPhone) o Chrome (Android) e scegli «Aggiungi alla schermata Home». Dopo il primo caricamento l'app funziona anche **offline**: il service worker (`sw.js`) conserva l'app e le librerie di `vendor/`.

## Aggiornamento

1. **Prima di ogni aggiornamento scarica un backup**: Impostazioni → Dati e sincronizzazione → «Scarica backup completo adesso».
2. Carica i file nuovi su GitHub.
3. Nell'app: Impostazioni → Avanzate → «Controlla aggiornamenti». Il numero «Versione dell'app» (`APP_VERSION`, anche nella console del browser) deve diventare quello nuovo. Se è uguale, GitHub Pages non ha ancora pubblicato: riprova dopo qualche minuto.

Quando cambia il formato dei dati l'app aggiorna i dati da sola e prima ne salva una copia completa sul dispositivo (Impostazioni → Backup).

## Sincronizzazione tra dispositivi

Impostazioni → Dati e sincronizzazione: scrivi la tua email e apri il link che arriva **sul dispositivo da collegare**. Usa la stessa email ovunque.

Le modifiche si uniscono **parola per parola**: se su un telefono ripassi e sull'altro modifichi una traduzione, si tengono entrambe; per la stessa parola vince la modifica più recente; le parole cancellate non riappaiono; lo storico delle risposte si unisce. Se la rete o il server non rispondono, l'app non modifica nulla e lo dice. Prima della prima unione su ogni dispositivo viene salvata una copia completa dei dati locali.

## Immagini automatiche

Sul retro della carta, nell'approfondimento e nella scheda della parola compare una foto da Wikimedia Commons, con autore e licenza. La ricerca automatica parte solo per i nomi di cose concrete (animali, cibi, oggetti, luoghi: elenco nel codice) e cerca prima il carattere cinese, poi, se non trova nulla, il nome in inglese (mai l'italiano), tenendo solo i file il cui titolo contiene la parola cercata. «Cerca immagine» mostra fino a 4 proposte: si salva solo quella che scegli; se non trova nulla lo dice, e con «Carica un'immagine» puoi usare una foto tua. «Togli» la spegne per quella parola. Un'immagine caricata a mano ha sempre la precedenza.

Le scelte sulle immagini restano **solo sul dispositivo**: non vanno nel cloud. Le immagini delle prossime carte vengono preparate per l'uso offline (Impostazioni → Versioni delle carte → «Immagini da preparare offline», 10 consigliato); lì si possono anche spegnere e si svuota la loro cache.

## Dove stanno i dati

Dalla versione 2026.12.16 parole, immagini caricate a mano, testi della Scrittura, registro delle risposte e copie automatiche stanno nell'**archivio del browser (IndexedDB)**, che ha molto più spazio di prima: il messaggio «Salvataggio sospeso: libera spazio» non dovrebbe più comparire. Restano nel piccolo archivio di prima (localStorage) solo le impostazioni e pochi dati di servizio.

- **Primo avvio** della nuova versione: l'app salva una copia completa (Impostazioni → Backup, «prima-di-indexeddb»), sposta i dati e lo dice con un avviso breve. Se lo spostamento non riesce, una finestra lo spiega e l'app continua con i dati di prima, senza cambiare nulla; riprova all'avvio successivo.
- **Impostazioni → Dati e sincronizzazione → Archivio dei dati**: archivio in uso, persistenza (se il browser ha promesso di non cancellare i dati da solo; installare l'app come PWA aiuta) e spazio usato.
- Backup JSON, CSV e sincronizzazione funzionano come prima.
- Una versione vecchia dell'app, se ancora aperta in un'altra scheda, non vede i dati spostati: chiudila e riapri l'app.

## Backup

- **Scarica**: Impostazioni → Dati e sincronizzazione → Backup. L'app ricorda quando hai scaricato l'ultimo e ti avvisa dopo 14 giorni.
- **Copie automatiche** sul dispositivo (prima di aggiornamenti del formato, della prima sincronizzazione e di un ripristino): stesso riquadro, pulsante «Scarica».
- **Ripristino**: Vocabolario → incolla il backup JSON nel riquadro di importazione → «Leggi testo incollato». L'app chiede conferma e salva prima una copia dei dati attuali.
- **Impostazioni da sole**: Impostazioni → Dati e sincronizzazione → «Esporta impostazioni» / «Importa impostazioni».

## Importazione

- Dizionario personale: righe `caratteri;pinyin;tag;traduzione. frase_esempio`, oppure CSV/Excel `caratteri, pinyin, tag, traduzione, frase`.
- Vocabolario: CSV con caratteri, pinyin, traduzione, categorie, tag, frase, pinyin frase, traduzione frase (categorie e tag separati da `|`).
- Le righe scartate vengono mostrate con il motivo e si possono copiare per correggerle.
- Leggi un testo (Dizionario): incolla un testo cinese, le parole che non hai ancora sono evidenziate e con «+ Bozze» vanno nelle Bozze. Il testo resta solo sullo schermo finché non tocchi «Salva testo», che lo salva come nota. L'app non apre pagine di altri siti: incolla il testo, non il link.
- Approfondisci (scheda della parola): apre Interactive Hanzi in una nuova scheda con la parola in primo piano (pinyin e significati). Passa solo la parola: nessun altro dato esce dall'app. Se Interactive Hanzi non è disponibile, la scheda nuova mostra solo l'errore del sito; Hanzi SRS non cambia.

## Ripasso infinito

Home → «Ripasso infinito»: un mazzo senza limite, separato dal ripasso normale. Le parole difficili e quelle sbagliate di recente tornano più spesso, alternate alle altre. Le risposte **non cambiano** il ripasso programmato; compaiono nelle Statistiche nel riquadro «Ripasso infinito». Tocca la carta per girarla; lo swipe valuta come nella Home.

## Scrittura (contenuti con l'AI)

Home → «Scrittura» → «Crea contenuti secondo le mie difficoltà». L'app sceglie le parole che ti riescono peggio (difficili, sbagliate di recente, da ripassare) e prepara un messaggio: lo puoi modificare, poi «Copia negli appunti» e lo incolli nell'AI che preferisci. Il testo che ricevi lo incolli nel riquadro «Testo generato dall'AI» e, se vuoi, lo salvi in archivio, da dove si riapre. Il numero massimo di parole si cambia nella sezione (20 consigliato). I testi sono nel backup e si esportano in CSV dalla sezione.

Prima di creare il messaggio scegli il **tipo di esercizio** (testo da pinyin, frasi con una regola grammaticale, testo libero, traduzione italiano → cinese) e regola i **cursori**: quante parole, quante frasi, quanto spazio alle parole da esercitare, vocaboli o grammatica, più un tema facoltativo. Le istruzioni di ogni tipo si possono cambiare e tornano al default con un tocco; il formato della risposta (TITOLO, TESTO, PINYIN, TRADUZIONE, PAROLE DA ESERCITARE) non si cambia. Con «Testo da pinyin», «Inizia esercizio» mostra una frase alla volta in pinyin: la scrivi sul pad, «Avanti», e alla fine vedi il confronto con i caratteri giusti; il risultato si salva nell'archivio. Gli altri tipi mostrano il testo intero, con il pad facoltativo su ogni frase.

## Pannello dei toni

Scrittura → «Pannello dei toni» → «Attiva pannello di scrittura» (spento di default). Con l'interruttore acceso compare «Esercizio toni sulle parole» (le parole da esercitare) e, nei testi dell'archivio, «Esercizio toni» sulle frasi. Il pannello sta sotto la carta sul telefono e a destra su tablet o con il telefono in orizzontale. Si disegna il tono: linea orizzontale = 1° tono, verso l'alto = 2°, V = 3°, verso il basso = 4°, punto = neutro. Due modalità, da cambiare con uno swipe sulla barra in alto del pannello o con ‹ ›: «Solo tono» (le sillabe sono già scritte, si disegna solo il tono) e «Lettere + tono» (si scrivono le lettere con la tastiera, poi si tocca la sillaba e si disegna il tono). «Verifica» dice subito se il tono è giusto e, se no, quale era; il ripasso delle carte non cambia. I risultati sono in Statistiche → «Toni», esportabili in CSV.

Con il pannello acceso, anche l'esercizio frase per frase di «Testo da pinyin» (e «Esercizio su tutte le frasi») cambia: la frase si vede in pinyin senza segni, scrivi prima i caratteri e poi, dopo «Avanti», disegni i toni della stessa frase. Alla fine il confronto mostra caratteri e toni; una frase è corretta se sono giusti tutti e due.

## Toni e scrittura nel ripasso

Impostazioni → Ripasso, due interruttori spenti di default («Disegna i toni» e «Scrittura obbligatoria»):

- **Disegna i toni**: lo stesso interruttore compare anche sulla carta, sopra i pulsanti di valutazione, nel ripasso e nel Ripasso infinito, e resta come lo lasci. Acceso, la carta si riduce e sotto il carattere compare un pannello: disegni i toni (linea = 1°, salita = 2°, V = 3°, discesa = 4°, punto = neutro), oppure con «Tastiera» scrivi le lettere del pinyin («Disegna toni» per tornare). «Pulisci» cancella, «Suggerimento» mostra il pinyin senza toni. Se la carta mostra la traduzione o l'audio, prima scrivi i caratteri, uno alla volta con le frecce ‹ › (quello che hai scritto resta finché non premi «Pulisci»), poi i toni. Il pannello è grande: in verticale quasi metà dello schermo, in orizzontale sta a destra della carta. «Verifica» mostra l'esito nella carta, carattere per carattere e per tutta la parola, e suggerisce una valutazione (Non la so, Difficile, Bene, Facile): la confermi tu, con i pulsanti, lo swipe o la tastiera. Nel Ripasso infinito i risultati vanno solo nelle statistiche. Il testo dei gesti si chiude in «Funzionamento gestures», che puoi riaprire.
- **Scrittura obbligatoria**: nel ripasso il pannello è sempre aperto nella carta e scrivi la faccia nascosta: il carattere (poi i toni) se vedi la traduzione o senti l'audio, le lettere del pinyin e i toni se vedi il carattere. Anche qui l'esito suggerisce una valutazione e decidi tu. L'interruttore sulla carta chiude il pannello solo per quella carta.

Tocchi e tratti dentro il pannello non girano la carta; swipe sulla carta fuori dal pannello = valutazione, come prima.

Statistiche → Andamento: tocca una casella (totali, nuove, in apprendimento, consolidate, da ripassare, da recuperare, corrette SRS, corrette esercizi, dimenticate, apprese 7 o 30 giorni, giorni di serie) per vedere i vocaboli di quella categoria. L'elenco si ordina per carattere, pinyin, traduzione, ultimo ripasso, difficoltà o errori (↓/↑ inverte l'ordine) e si filtra con la barra dei filtri (sotto). Le caselle sulle risposte usano il periodo scelto; quelle sullo stato mostrano lo stato di oggi. Tocca un vocabolo per aprire la sua scheda; «← Statistiche» torna indietro.

Barra dei filtri: in Home (anche durante il ripasso), nel Ripasso infinito, in Scrittura e negli elenchi delle Statistiche c'è la stessa riga di pulsanti: Livello HSK, Stato (consolidate, da ripassare, dimenticate, apprese, in apprendimento), Contenuto (vocaboli, frasi, testi), Apprendimento (flashcard, scrittura, toni), Tag, Categoria. Tocca un pulsante per aprire il suo menu e spunta una o più voci; i filtri valgono insieme e restano scelti finché non li cambi o tocchi «✕ Azzera filtri». Il ripasso del giorno, il Ripasso infinito e le parole della Scrittura usano solo le parole dei filtri; il ripasso programmato (FSRS) non cambia. Nel Ripasso infinito il primo pulsante, «Selezione», sceglie tra «Personalizzata» (prima le parole difficili, come prima) e «Casuale».

«⏭ Salta per ora»: nel ripasso, nel Ripasso infinito e negli esercizi della Scrittura (parole e frasi) toglie la carta (o la frase) per il resto della giornata; torna da sola il giorno dopo. Non è un errore e non cambia il ripasso programmato. Le parole saltate, con le date, sono in Statistiche → Andamento → «saltate per ora».

Impostazioni → Ripasso → «Richiedi il pinyin negli esercizi di produzione» (spento di default): sulle carte Ascolto il pannello si apre da solo e, dopo il carattere, chiede le lettere del pinyin con i toni; nella Scrittura «Testo da pinyin», dopo i caratteri di ogni frase, chiede pinyin e toni. «Pinyin richiesto in» sceglie dove vale (di default tutti e due).

Statistiche → «Scrittura e toni»: confronto tra toni e caratteri, successo per tipo di esercizio, andamento per settimana o per mese (con filtri), caratteri con errori ricorrenti, tratti più difficili (solo con almeno 20 caratteri scritti nella scrittura obbligatoria), punti di forza. Dove mancano i dati: «Nessun dato ancora». Da qui si esportano in CSV i toni e i caratteri.

## Scrittura a mano

Nelle versioni Produzione e Ascolto, «✍ Scrivi» apre un riquadro dove scrivere il carattere con il dito o il mouse. Il riconoscimento avviene nel telefono, senza internet. Mostra il carattere giusto e suggerisce una valutazione, che scegli tu. Funziona meglio con l'ordine dei tratti standard; se non riconosce bene, puoi scrivere nel campo di testo con qualsiasi tastiera.

## Parole HSK

Statistiche → «Parole HSK»: la lista HSK 3.0 (livelli 1-6 e 7-9) a riquadri. Verde con ✓ = parola iniziata; • = tra le tue parole ma non ancora studiata; grigio = non ancora aggiunta. Toccando una parola non aggiunta, «Studia» la mette tra le nuove (la traduzione è in inglese: puoi cambiarla). Quando non ci sono più parole nuove, la Home aggiunge da sola le prossime parole HSK in ordine (prima tutto HSK 1, poi HSK 2…), entro il limite giornaliero e senza doppioni; si spegne in Impostazioni («Parole nuove automatiche dalla lista HSK»). In Statistiche → Andamento, «Avanzamento HSK» mostra quante parole hai iniziato per livello.

## File

- `index.html`: l'intera applicazione (HTML, CSS, JavaScript).
- `sw.js`: service worker per l'uso offline.
- `manifest.json`, `icon.svg`, `icon-192.png`, `icon-512.png`: installazione come app.
- `vendor/`: librerie in locale (ts-fsrs, supabase-js, SheetJS, pinyin-pro) elenco di parole CC-CEDICT, parole HSK 3.0 e tratti dei caratteri, con licenze e hash (vedi `vendor/README.md`).
- `.nojekyll`: GitHub Pages non elabora la cartella.
- `tests/`: test automatici (vedi `tests/README.md`).

## Licenze di terze parti

ts-fsrs, supabase-js e pinyin-pro (MIT), SheetJS (Apache-2.0), elenco di parole da CC-CEDICT (CC BY-SA 4.0), parole HSK 3.0 da complete-hsk-vocabulary (MIT), tratti dei caratteri da Make Me a Hanzi / hanzi-writer-data (Arphic Public License, `vendor/ARPHICPL.TXT`). I testi delle licenze sono in `vendor/`.
