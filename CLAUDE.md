# Hanzi SRS — contesto del progetto

App web (PWA) di Andrea per studiare il vocabolario cinese del primo anno universitario (livello circa A1-A2). Flashcard con ripetizione dilazionata FSRS, esercizi, frasario, dizionario personale, sincronizzazione Supabase. Pubblicata su GitHub Pages: un repository, nessun server, nessuna build.

L'interfaccia è in italiano. Il codice, i commenti e i messaggi di commit possono essere in italiano. Parla con Andrea in italiano, con frasi semplici e dirette.

## Regole di lavoro (obbligatorie)

1. Una sola direzione: segui il piano scritto in `PROMPT_CLAUDE_CODE.md`. Se qualcosa non torna, fermati e chiedi, non inventare una seconda strada.
2. Ogni riga deve essere funzionale. Niente codice morto, niente funzioni mai richiamate, niente doppioni di sistemi che fanno la stessa cosa. Prima di chiudere un lavoro, cerca le funzioni non richiamate e rimuovile.
3. Non copiare codice scritto da altri (altri assistenti, siti, repository) senza dichiararlo ad Andrea in modo esplicito, con la provenienza.
4. I dati dell'utente sono sacri. Nessuna modifica deve azzerare o perdere progressi. Ogni cambio del formato dati richiede: aumento di `schemaVersion`, migrazione automatica, backup completo prima della migrazione (in `localStorage` con chiave `hanzisrs.backup-vN-<data>` e scaricabile come JSON), e un test della migrazione su dati finti.
5. Non dire "fatto" senza averlo verificato. Esegui i test, apri l'app in un browser headless (Playwright) e controlla la console senza errori.
6. A fine lavoro, scrivi un resoconto breve: cosa è cambiato, cosa è stato verificato e come, cosa non è stato verificato.

## File

- `index.html`: l'intera applicazione (HTML, CSS, JavaScript). Resta un unico file per semplicità di pubblicazione, salvo diversa indicazione nel piano.
- `sw.js`: service worker (uso offline). La versione della cache viene da `APP_VERSION` in `index.html` (`sw.js?v=...`).
- `vendor/`: librerie in locale con licenze e hash (`vendor/README.md`, `vendor/SHA256SUMS`).
- `manifest.json`, `icon.svg`, `icon-192.png`, `icon-512.png`: installazione come PWA.
- `.nojekyll`: GitHub Pages non elabora la cartella.
- `README.md`: istruzioni di pubblicazione e uso.
- `tests/`: harness Node (`unit/`) e Playwright (`e2e/run.js`), comandi in `tests/README.md`.

## Modello dati (`D`, salvato in `localStorage` e sincronizzato su Supabase)

- `D.cards[]`: contenuto delle parole (`id`, `zh`, `py`, `it`, `cats`, `img`, `ex`, `arch`, ecc.). Nessuno stato di ripasso dentro la carta. Le carte nate dal dizionario hanno `dictId` e id `d_<voce>`.
- Immagini automatiche (Wikimedia Commons), campi facoltativi della carta che restano solo sul dispositivo (`IMGF`: `autoImg`, `imgPref`, `imgBlock`, `imgQuery`, `imgMeta`, `imgNoMatch`): non cambiano `u`, `cloudOf` li toglie dal payload, `mergeData` tiene quelli locali. `c.img` (caricata a mano) va ancora nel cloud. Le immagini scaricate stanno nella cache `hanzisrs-imgs-v1`, che `sw.js` non cancella. Ricerca automatica solo per i nomi concreti di `IMG_NOUNS`, con filtro sul titolo del file; scelta manuale con «Cerca immagine» (`imgPref`). Termini di ricerca (`imgQs`, Fase 4): prima il carattere cinese, poi il termine inglese di `IMG_NOUNS` se il cinese non trova nulla, **mai l'italiano**; le parole scritte a mano (`imgQuery`) hanno la precedenza. La finestra «Cerca immagine» dice quando non trova nulla e ha «Carica un'immagine» (`imgResize`: 240 px, JPEG): l'immagine caricata va in `c.img` e ha la precedenza su ogni ricerca.
- `D.srs[id]`: stato di ripasso FSRS della parola (`reps, lapses, S, D, due, last, first, lg, cons, eerr`). Le proprietà sono collegate alle carte con `bindSrs`/`Object.defineProperty`.
- `D.srs["id:competenza"]`: stato di ripasso di una competenza diversa dal riconoscimento.
- `D.log[]`: storico. Eventi `k:"s"` (flashcard) con `g` (1-4), `sk` (competenza), `ok`, `n` (nuova); eventi `k:"e"` (esercizi) con `sk`, `ok`, `ms`; eventi `k:"i"` (Ripasso infinito) con `id`, `sk`, `g`, `ok`, `ms`: contano nelle Statistiche in un riquadro a parte e **non toccano `D.srs`**.
- `D.writes[]` (sezione Scrittura): testi ricevuti dall'AI e salvati dall'utente, `{id, ts, type, title, text, words, prompt, runs, u}`; `type` = `pinyin`, `regola`, `libero` o `traduzione` (i testi della Fase 1 sono `libero`, con il tipo di prima in `form`); `runs` = esiti degli esercizi `{ts, src, ok, n, items:[{zh, got, ok}]}`. Sincronizzati per elemento (lapide `write:<id>`), nel backup JSON, esportabili e importabili in CSV dalla sezione.
- `D.prompts[]` (sezione Scrittura): istruzioni di un tipo di esercizio cambiate dall'utente, `{id: tipo, text, u}`; senza elemento vale il default. Sincronizzate per elemento (lapide `prompt:<tipo>` quando si torna al default), nel backup, CSV dalla sezione.
- `D.sents`, `D.dict` (dizionario personale: le voci senza pinyin o traduzione sono le «Bozze»; campo facoltativo `seg` = scomposizione in parole), `D.notes` (`ref={tipo,id}` se collegata), `D.set` (impostazioni: un solo registro `SETS` in `index.html` con default consigliati; `profile`, `custom`), `D.undo`.
- Sincronizzazione per elemento: `u` (ultima modifica) su carte, frasi, note, voci e schede, assegnato da `save()`; `D.del` = lapidi delle cancellazioni (`"tipo:id"` → momento); `D.setU` per le impostazioni.
- `schemaVersion` attuale: 16 (v16: nuovo elenco `D.prompts`, campo `runs` sui testi, tipi della Fase 1 → `libero` con `form`; v15: nuovo elenco `D.writes`, vuoto all'inizio, nessun dato cambia; v14: eventi `k:"i"` del Ripasso infinito nello storico, nessun dato cambia; v11: tolte le immagini automatiche senza scelta a mano; v12: tolto il segno «nessuna immagine» delle vecchie ricerche; v13: campi facoltativi `ihId` ed `enProv` sulle voci del dizionario, nessun dato cambia).

## Parole da Interactive Hanzi (Tappa 2)

A ogni `sync()` Hanzi **legge** (mai scrive) `lexical_items` e `drafts` dal database condiviso. `ihImport` porta nelle Bozze le parole inviate da Interactive Hanzi (`extra.hanzi`): voce `D.dict` con id `ih_<id>`, `ihId`, data di creazione in `ts` (la più vecchia tra le bozze della parola), `enProv` = inglese provvisorio (mostrato come tale, mai al posto dell'italiano), `tags`, `cat`, `ex`. Chiave naturale: caratteri + pinyin senza toni; le voci già presenti (anche con pinyin vuoto), quelle nate in Hanzi (`legacy_dict_id`/`legacy_card_id`) e quelle cancellate qui (lapide) non si ricreano. Un nuovo arrivo riempie solo i campi vuoti. La carta di ripasso nasce solo con pinyin e traduzione italiana (`syncDictCards`), il ripasso resta collegato per id come prima. Non scritto: `legacy_card_id` nel database (un solo scrittore per dato). Test: `tests/unit/n_tappa2.test.js`, blocco e2e `Q`.

## Fase 4

- **Nuove parole HSK automatiche** (`hskFill`, impostazione `hskAuto`, accesa di default): all'apertura della Home, se le nuove in coda non bastano per il limite giornaliero (`newPerDay` meno le nuove già fatte oggi), aggiunge le parole della lista HSK 3.0 in ordine (livello 1, poi 2…), saltando quelle già nel vocabolario o nel dizionario (`userLex`) e quelle escluse dai filtri (`okc`). Le carte nascono con `hskCard` (traduzione inglese della lista, modificabile). Se `vendor/hsk30.js` non si carica (`HSKERR`), la Home lo dice e l'app continua. Statistiche → Andamento → «Avanzamento HSK»: parole iniziate / totale per livello (`hskProg`).
- **Ripasso infinito** (sostituisce «Ripasso illimitato», vista `free`, stato `FRF`): mazzo separato senza limite, stessi gesti e pulsanti della Home, filtri per categoria e versione. Ciclo di priorità esplicito `INF_CYCLE = dif, dif, vec, err, dif, cas`: `dif` = parole difficili (errori negli ultimi `INF_DAYS`=14 giorni, `D`≥7 o almeno 2 lapses; ordinate per D + 2·errori + lapses), `vec` = le altre studiate, dalla più vecchia, `err` = errori recenti, `cas` = a caso; nessuna parola si ripete prima di `INF_GAP`=6 carte. Le risposte vanno in `D.log` come `k:"i"` e non cambiano lo stato FSRS. Il tocco sulla carta la gira sempre (evento `click`, anche dopo uno swipe; `cardGest` con `onClick`); il ripasso classico non cambia.
- **Scrittura a mano** («✍ Scrivi», versioni Produzione e Ascolto, Home e Ripasso infinito): riconoscitore scritto per l'app sui tratti (`hzRecognize`: tratti ricampionati a 5 punti, allineamento dinamico con tratti mancanti o in più, ordine e verso tollerati con penalità, filtro sul numero di tratti). Dati: `vendor/hanzi-strokes.js` (`HZSTROKES`, 9565 caratteri), generato da `vendor/hanzi-strokes-build.py` dalle mediane di hanzi-writer-data 2.0.1 (Make Me a Hanzi, licenza Arphic PL, `vendor/ARPHICPL.TXT`); caricato solo quando si apre il pad (`loadStrokes`), nella cache offline. Nessun servizio esterno, nessun Gboard nel riquadro; il campo di testo sotto il pad accetta qualsiasi tastiera. Esito: carattere giusto al primo posto = corretto; tra i primi 5 con distacco ≤ `HZINC` (0,03) = incerto (mostra i candidati e il carattere giusto, non penalizza, suggerisce Good); altrimenti errato (suggerisce Again). Il suggerimento è solo evidenziato: la valutazione la sceglie l'utente. **Limiti di precisione** (misurati solo su tratti sintetici da 300 caratteri HSK 1-3, non su scrittura vera): tratti puliti 100%, con rumore 99,7%, un tratto mancante 84% (top 5: 94%), due tratti scambiati 85% (97%). Non riconosce il corsivo con tratti uniti; i caratteri molto simili (未/末, 大/尢) danno «incerto»; serve un ordine dei tratti vicino a quello standard.

## Sezione Scrittura (Fase 1 di 3; i tipi e il formato del messaggio sono cambiati nella Fase 2, sotto)

- Accesso: pulsante «Scrittura» nella Home, subito sotto «Ripasso infinito», colore `--wri` (#0b6e6e, testo bianco 6:1; anche bordo del titolo, `main[data-v=wr]`). Vista `wr`, stato `WR`.
- «Crea contenuti secondo le mie difficoltà» → `wrPick` sceglie le parole deboli. Punteggio 0…1 = **0,45·difficoltà + 0,35·errori recenti + 0,20·scadenza** (`WR_W`): difficoltà = D di FSRS più alto tra le versioni studiate, (D−1)/9; errori = risposte sbagliate negli ultimi 14 giorni in tutte le versioni (`recentErr`, condiviso con il Ripasso infinito), min(n/3, 1); scadenza = in ritardo 0,5 + 0,5·min(giorni/7, 1), in scadenza entro 2 giorni 0,5, altrimenti 0. Solo parole studiate e nei contenuti scelti (`okc`), una per carattere, punteggio 0 escluso. Massimo `D.set.wrMax` (impostazione della sezione, default 20, da 3 a 60).
- Messaggio (`wrMsg`, in italiano, modificabile nell'anteprima, «Copia negli appunti»): tipo di contenuto (`WR_TYPES`: testo breve, dialogo, 10 frasi), elenco carattere (pinyin) — traduzione, livello HSK 3.0 medio delle parole (dalla lista `vendor/hsk30.js`; «non disponibile» se non si carica), fino a 40 parole facili già studiate (D < 5) come collante, regole fisse: ogni parola almeno 2 volte e ricorrente, il testo non deve contenere solo le parole scelte, collante entro HSK = livello medio arrotondato in su (HSK 2 se la lista manca), formato con intestazioni fisse `TITOLO:`, `TESTO:`, `PINYIN:`, `TRADUZIONE:`, `PAROLE DA ESERCITARE:` (servirà alle fasi successive). Le regole grammaticali studiate non ci sono: l'app non ne ha un elenco.
- Testo dell'AI: incollato nel riquadro, salvato solo con «Salva in archivio» (titolo da `TITOLO:` o dalla prima riga, data, tipo, parole e messaggio usati); «Non salvare» chiede conferma. Si riapre dall'archivio, si copia, si elimina. Nessuna parola nuova nasce dal testo.
- CSV dei testi: colonne `data` (ISO), `tipo`, `titolo`, `parole` (separate da `|`), `testo`; importazione salta i testi già presenti e mostra le righe scartate.
- Nessun servizio esterno: l'utente copia il messaggio nell'AI che preferisce. Esercizi e riconoscimento da foto arrivano nelle fasi 2 e 3.
- Test: `tests/unit/q_scrittura.test.js`, blocco e2e `X` (screenshot in `docs/screenshots/fase1/`).

## Sezione Scrittura (Fase 2 di 3)

- **Cursori** (in `SETS`, sezione «Scrittura», prima del pulsante «Crea contenuti»; valori in `D.set`, sincronizzati come le impostazioni): `wrMax` parole da esercitare 3-60 (20), `wrLen` frasi 3-15 (8), `wrMix` % di parole da esercitare nel testo 0-100 a passi di 5 (40), `wrGram` asse vocaboli ↔ grammatica 0-100 a passi di 5 (50; cinque fasce di istruzioni `WR_GRAM`, non cambia la selezione). Tema e regola grammaticale: campi liberi della sessione (`WR.theme`, `WR.rule`), non salvati. Il messaggio si rifà (`wrSync`, firma `wrSig`) quando cambiano parole, tipo, cursori, tema, regola o istruzioni; le modifiche a mano restano fino ad allora. `wrMax` cambiato rifà la selezione.
- **Tipi** (`WR_TYPES`, default in `WR_DEF`): `pinyin` «Testo da pinyin» (frasi brevi, il pinyin deve corrispondere frase per frase), `regola` «Frasi con regola grammaticale» (regola obbligatoria, scritta dall'utente), `libero` «Testo libero sulle parole difficili», `traduzione` «Traduzione italiano → cinese» (TESTO = soluzione cinese, TRADUZIONE = frase italiana mostrata). Le istruzioni di contenuto si cambiano nella sezione («Salva istruzioni», «Ripristina default»), CSV `tipo,istruzioni`.
- **Formato fisso** `WR_FMT` (uguale per tutti i tipi, frasi numerate nello stesso ordine in TESTO, PINYIN e TRADUZIONE): le istruzioni si salvano (e il messaggio si copia) solo se lo contengono intatto (`wrFmtOk`, confronto riga per riga senza spazi in più), altrimenti messaggio chiaro e nessun salvataggio.
- **Parser** `wrParse`: sezioni per intestazione (anche con `**`/`#` del markdown, `:` o `：`), righe numerate `1.` `1)` `1、`; una riga senza numero continua la frase precedente; senza numeri una riga = una frase. `wrPairs` accoppia per numero se TESTO e la lista mostrata hanno la stessa numerazione, altrimenti **avviso e accoppiamento in ordine**, senza bloccare (le frasi mancanti restano vuote).
- **Esercizio frase per frase** (`WX`, `wxView`): una frase alla volta (pinyin, o italiano per la traduzione), pad esistente in modalità `ex` (niente esiti né caratteri giusti fino alla fine, «Carattere successivo»), «Avanti»; caratteri non scritti = errori. Confronto finale: caratteri giusti, riconosciuti (`top[0]`) o scritti con la tastiera, esito per frase (corretta se ogni carattere è giusto o incerto con la soglia `HZINC`). «Salva risultato in archivio» aggiunge un esito a `w.runs` (crea il testo se non era salvato). Nessun effetto su `D.srs` né sulle Statistiche. «Termina ora» (`wxEnd`) porta subito al confronto: contano solo le frasi fatte (quella in corso se ha qualcosa di scritto), le altre sono segnate «non fatte» con la soluzione, fuori dal punteggio e dall'esito salvato (`n` = frasi fatte).
- **Altri tipi**: testo intero per frasi numerate; la traduzione mostra l'italiano con la soluzione chiusa. Pad facoltativo: ✍ su una frase (esito subito, `PAD.show`) oppure «Esercizio su tutte le frasi» con il confronto alla fine.
- Test: `tests/unit/q_scrittura.test.js`, blocchi e2e `X` (Fase 1) e `V` (Fase 2, screenshot in `docs/screenshots/fase2/`). Riconoscimento da foto e carte per punti di forza e debolezza: Fase 3.

## Ponte con Interactive Hanzi

«Approfondisci» nella scheda della parola apre `https://andruscoli31-sudo.github.io/interactive-hanzi/?q=<parola>` (nuova scheda, `noopener`) e scrive in `localStorage` la chiave `hanzi-bridge` = `{v:1, focus, ts}` (stessa origine su GitHub Pages). La chiave non è in `D`, non va nel cloud; Interactive Hanzi la legge all'avvio (meno di 10 minuti) e la toglie.

## Colori delle icone

Variabili in `:root` (chiaro e scuro): `--ic-blu` dizionario e note, `--ic-ocra` approfondimento e bozze, `--ic-verde` statistiche, `--ic-ardesia` impostazioni, `--ic-rosso` allenamento. Sono colori di icone (contrasto minimo 3:1, verificato in `tests/unit/b_design.test.js`), non di testo. Usati anche per i bordi di sezione (`main[data-v]` → `--sec`, bordo a sinistra dei titoli `h2`), per il bordo dei badge di stato (`.b-new` ardesia, `.b-learn` ocra, `.b-cons` verde, `.b-rec` rosso; testo sempre `--fg`) e per le tinte con `color-mix` (`.hk.on`, `.st-unk`, `.sg`), controllate a 4,5:1 con il testo. L'accento rosso dei pulsanti principali (`--acl`/`--acd`) non cambia.

## Regole di ripasso

- Valutazione FSRS a 4 livelli: 1 Again, 2 Hard, 3 Good, 4 Easy. Gesti diagonali: sinistra-basso 1, sinistra-alto 2, destra-basso 3, destra-alto 4. Tastiera: frecce, spazio, Z.
- Sessione mista: `mixOrder` alterna ripassi e nuove parole (ogni `D.set.mixEvery`, default 3). `spaceOut` evita ripetizioni ravvicinate della stessa parola.
- Valutazione dai pulsanti (quattro livelli) o dai gesti; mappa dei gesti e tasti configurabili in Impostazioni (consigliato: frecce ← ↓ → ↑, spazio, Z).
- Librerie in `vendor/`: `ts-fsrs@5.4.1` (nome globale `FSRS`), `@supabase/supabase-js@2.45.4`, SheetJS 0.18.5, `pinyin-pro@3.29.5`, elenco di parole CC-CEDICT, parole HSK 3.0 (`vendor/hsk30.js`, complete-hsk-vocabulary, MIT; caricate in Statistiche e per le nuove parole automatiche), tratti dei caratteri (`vendor/hanzi-strokes.js`, Make Me a Hanzi, Arphic PL). `seedrandom` non è più usato.

## Come si verifica

- Sintassi: estrai lo `<script>` e usa `node --check`.
- Logica: harness Node con `vm` e stub minimi di `document`/`localStorage` (vedi `tests/`, da creare e mantenere).
- Interfaccia: Playwright con Chromium, controlla la console e fai screenshot a larghezza telefono (390 px) e desktop.

## Pubblicazione

Andrea carica i file nel repository GitHub (branch `main`, cartella radice). Prima di ogni aggiornamento che tocca i dati, ricordagli di fare il backup JSON dall'app (Vocabolario → Esporta).
