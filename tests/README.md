# Test di Hanzi SRS

Servono Node.js 20 o più recente. Per i test nel browser serve Playwright con Chromium.

## Test della logica (harness Node)

```sh
cd tests
node --test unit/*.test.js
```

`harness.js` esegue lo `<script>` di `index.html` in un contesto `vm` con stub minimi di `document`, `localStorage`, `speechSynthesis`, un orologio controllabile e, se serve, un server Supabase finto condiviso tra più «dispositivi». Le librerie vengono da `../vendor/`.

| File | Cosa verifica |
|---|---|
| `unit/a_versions.test.js` | versioni delle carte, coda, spaziatura, budget, annulla, migrazione v4 con backup |
| `unit/f_drafts.test.js` | Bozze, messaggio per l'AI, lettura della risposta |
| `unit/g_sheet.test.js` | scheda parola, modifica sul posto, stato conservato |
| `unit/h_segment.test.js` | scomposizione in parole, Riordina |
| `unit/i_notes.test.js` | note collegate, filtri, nota → bozza / frase |
| `unit/j_settings.test.js` | ogni impostazione cambia il comportamento, profili, ripristino, export/import |
| `unit/b_design.test.js` | contrasto WCAG AA dei colori (anche tinte dei colori di sezione, bordi di sezione, badge di stato), nessun colore fuori dalle variabili |
| `unit/c_sync.test.js` | fusione per elemento, lapidi, due dispositivi, errori di rete |
| `unit/e_clean.test.js` | ogni `onclick` richiama una funzione esistente, nessuna funzione inutilizzata, conferme e righe scartate |
| `unit/k_backimg.test.js` | immagini: solo nomi concreti, filtro sul titolo, «Cerca immagine», Togli, ricerca col carattere e poi in inglese, precaricamento, sincronizzazione, migrazione v11 con 50 carte |
| `unit/l_fase2.test.js` | eliminazione delle categorie, suoni, gesto Indietro, niente doppioni nell'Approfondimento |
| `unit/m_fase3.test.js` | griglia HSK (stato, zoom, Studia), Leggi un testo (scomposizione, evidenziazione, Bozze, escape), ponte con Interactive Hanzi |
| `unit/o_ripasso_infinito.test.js` | Ripasso infinito: ciclo di priorità, nessuna modifica a `D.srs`, eventi `k:"i"` nelle statistiche, filtri, migrazione v14 con backup |
| `unit/p_fase4.test.js` | nuove parole HSK automatiche (limite giornaliero, niente doppioni, lista non disponibile), avanzamento HSK, riconoscitore dei tratti e pad di scrittura |
| `unit/r_toni.test.js` | pannello dei toni: gesti (tracce di esempio per ogni tono, varianti sbagliate e al limite), sillabe del pinyin (segni, numeri, v = ü, erhua), segno sulla vocale giusta, interruttore, «Solo tono» e «Lettere + tono» su parole e frasi, registro k:"t" senza effetti su D.srs, Statistiche «Toni», CSV, migrazione v17 con backup |
| `unit/s_frasi_toni.test.js` | esercizio frase per frase con i toni: pinyin senza segni, caratteri poi toni, niente soluzioni fino alla fine, confronto con caratteri e toni, registro separato k:"c"/k:"t", esito con i toni, interruzione senza registro, migrazione v18 con backup |
| `unit/t_ripasso_toni.test.js` | Fasi B + C con il pannello nella carta (v21): valutazione suggerita (rvSug, anche con il suggerimento), interruttore «Disegna i toni» (acceso/spento, stato conservato, animazione, «Funzionamento gestures»), tastiera ↔ disegno, Pulisci, Suggerimento, Verifica con FSRS solo alla conferma, frecce tra i caratteri e verifica carattere per carattere, Ripasso infinito senza D.srs, scrittura obbligatoria (carattere visibile → pinyin e toni; traduzione visibile → carattere, poi toni), tratti difficili (hzBad), statistiche «Scrittura e toni», CSV dei caratteri, scheda della parola, migrazioni v18 → attuale e v20 → v21 (rvPanel → rvDraw) con backup |
| `unit/u_indexeddb.test.js` | archivio in IndexedDB (IndexedDB finto `fakeIDB` in `harness.js`, opzione `idb`): dati nell'archivio e solo le impostazioni in localStorage, riavvio, spostamento da localStorage con backup e nessuna perdita (parole, ripasso, registro, testi, immagine), spostamento non riuscito e controllo di lettura sbagliato (si resta sui dati di prima), archivio che non si apre o vuoto, versione vecchia che riscrive localStorage, senza IndexedDB come prima, persistenza e spazio usato |
| `unit/w_statistiche.test.js` | Statistiche → caselle cliccabili: vocaboli di ogni categoria (anche con il periodo e la serie), valori delle righe (ultimo ripasso, difficoltà, errori, HSK), filtri della barra comune sull'elenco e azzeramento, ordinamento e inversione, vista (periodo, scheda, elenco vuoto); frecce del pannello nella carta con i tratti conservati e «Pulisci» |
| `unit/x_filtri.test.js` | barra dei filtri: ogni gruppo (stato, contenuto, apprendimento, HSK, tag, categoria), combinazione (o dentro un gruppo, e tra gruppi), periodo delle Statistiche, filtro salvato e pulito, coda del ripasso classico, Ripasso infinito personalizzato/casuale ricordato tra le sessioni, Scrittura, menu con i conteggi, «completa la frase» del Frasario, migrazione v21 → v22 con backup |
| `unit/y_salta.test.js` | «Salta per ora»: carta fuori dalla sessione e di nuovo il giorno dopo (anche dopo un riavvio), FSRS invariato, nessun errore, fuori da risposte, tempo e serie; casella ed elenco «saltate per ora» con le date; scrittura obbligatoria, Ripasso infinito, parole e frasi della Scrittura; pinyin richiesto (spento di default, carte Ascolto con il pannello aperto da solo e lettere obbligatorie, solo i tipi scelti, Scrittura «testo da pinyin»); migrazione v22 → v23 con backup |
| `unit/q_scrittura.test.js` | sezione Scrittura: pesi della selezione, cursori che cambiano il messaggio, controllo del formato fisso, istruzioni dei tipi (CSV, sincronizzazione), parser numerato e accoppiamento con avviso, esercizio frase per frase, archivio con esiti, CSV, migrazione v16 con backup |
| `unit/n_tappa2.test.js` | parole da Interactive Hanzi: migrazione v13 con backup, arrivo, chiave naturale senza doppioni, campi mancanti, data e ora nelle Bozze, sync in sola lettura |

## Test nell'interfaccia (Playwright)

```sh
cd tests
node e2e/run.js            # tutti i blocchi
node e2e/run.js ABJ        # solo alcuni blocchi (lettere E N C U A F G H I J B D K S W Z Y T P Q R M X V O L b i s f k; k minuscola = «Salta per ora» nel ripasso classico, nella scrittura obbligatoria, nel Ripasso infinito e nella Scrittura, casella «saltate per ora», pinyin richiesto sulle carte Ascolto, screenshot in `docs/screenshots/ripasso-filtri/` dal 15; f minuscola = barra dei filtri nel ripasso classico, nel Ripasso infinito (con la modalità casuale/personalizzata), in Scrittura e nelle Statistiche, telefono e computer, screenshot in `docs/screenshots/ripasso-filtri/`; R = Ripasso infinito, M = pad di scrittura, X = sezione Scrittura Fase 1, V = Scrittura Fase 2 con screenshot in `docs/screenshots/fase2/`, O = pannello dei toni con screenshot in `docs/screenshots/fase-a/`, L = Scrittura con i toni con screenshot in `docs/screenshots/fase-2/`, b minuscola = pannello «Disegna i toni» nella carta e scrittura obbligatoria con screenshot in `docs/screenshots/fase-b/` (statistiche in `docs/screenshots/fase-b-c/`), s minuscola = Statistiche con le caselle cliccabili (tocco su ogni casella, ordinamento, filtri, scheda, elenco vuoto) e pannello di scrittura più grande con le frecce, screenshot in `docs/screenshots/statistiche-pannello/`, i minuscola = archivio in IndexedDB: spostamento, foto grande, 430 testi, riavvio, spazio usato, backup e reimportazione, spostamento non riuscito, screenshot in `docs/screenshots/indexeddb/`)
```

Se Playwright è installato globalmente: `NODE_PATH=$(npm root -g) node e2e/run.js`.
Gli screenshot (telefono 390×844 e desktop 1280×800, chiaro e scuro) finiscono in `tests/shots/` (non versionata). Ogni esecuzione controlla che la console non abbia errori.

## Sintassi

```sh
sed -n '/<script>/,/<\/script>/p' index.html | sed '1d;$d' > /tmp/app.js && node --check /tmp/app.js
```

## Dati di prova

`data/frasi_hsk1.txt` e `data/testi.txt`: frasi e testi di esempio per la scomposizione in parole.
