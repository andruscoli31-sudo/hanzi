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
- Immagini automatiche (Wikimedia Commons), campi facoltativi della carta che restano solo sul dispositivo (`IMGF`: `autoImg`, `imgPref`, `imgBlock`, `imgQuery`, `imgMeta`, `imgNoMatch`): non cambiano `u`, `cloudOf` li toglie dal payload, `mergeData` tiene quelli locali. `c.img` (caricata a mano) va ancora nel cloud. Le immagini scaricate stanno nella cache `hanzisrs-imgs-v1`, che `sw.js` non cancella. Ricerca automatica solo per i nomi concreti di `IMG_NOUNS` (nome italiano → termine inglese per la ricerca), con filtro sul titolo del file; scelta manuale con «Cerca immagine» (`imgPref`).
- `D.srs[id]`: stato di ripasso FSRS della parola (`reps, lapses, S, D, due, last, first, lg, cons, eerr`). Le proprietà sono collegate alle carte con `bindSrs`/`Object.defineProperty`.
- `D.srs["id:competenza"]`: stato di ripasso di una competenza diversa dal riconoscimento.
- `D.log[]`: storico. Eventi `k:"s"` (flashcard) con `g` (1-4), `sk` (competenza), `ok`, `n` (nuova); eventi `k:"e"` (esercizi) con `sk`, `ok`, `ms`.
- `D.sents`, `D.dict` (dizionario personale: le voci senza pinyin o traduzione sono le «Bozze»; campo facoltativo `seg` = scomposizione in parole), `D.notes` (`ref={tipo,id}` se collegata), `D.set` (impostazioni: un solo registro `SETS` in `index.html` con default consigliati; `profile`, `custom`), `D.undo`.
- Sincronizzazione per elemento: `u` (ultima modifica) su carte, frasi, note, voci e schede, assegnato da `save()`; `D.del` = lapidi delle cancellazioni (`"tipo:id"` → momento); `D.setU` per le impostazioni.
- `schemaVersion` attuale: 13 (v11: tolte le immagini automatiche senza scelta a mano; v12: tolto il segno «nessuna immagine» delle vecchie ricerche; v13: campi facoltativi `ihId` ed `enProv` sulle voci del dizionario, nessun dato cambia).

## Parole da Interactive Hanzi (Tappa 2)

A ogni `sync()` Hanzi **legge** (mai scrive) `lexical_items` e `drafts` dal database condiviso. `ihImport` porta nelle Bozze le parole inviate da Interactive Hanzi (`extra.hanzi`): voce `D.dict` con id `ih_<id>`, `ihId`, data di creazione in `ts` (la più vecchia tra le bozze della parola), `enProv` = inglese provvisorio (mostrato come tale, mai al posto dell'italiano), `tags`, `cat`, `ex`. Chiave naturale: caratteri + pinyin senza toni; le voci già presenti (anche con pinyin vuoto), quelle nate in Hanzi (`legacy_dict_id`/`legacy_card_id`) e quelle cancellate qui (lapide) non si ricreano. Un nuovo arrivo riempie solo i campi vuoti. La carta di ripasso nasce solo con pinyin e traduzione italiana (`syncDictCards`), il ripasso resta collegato per id come prima. Non scritto: `legacy_card_id` nel database (un solo scrittore per dato). `ihSent` = quando Interactive Hanzi ha inviato la parola (da `drafts.extra.sent_at`), mostrato nelle Bozze. Il contratto dei campi è in `interactive-hanzi/docs/hanzi-contract.md`; lo stesso file di righe è in `tests/fixtures/ih-contract.json` (test `o_bridge.test.js`).

## Errori di sincronizzazione

`sync()` rilegge la sessione a ogni giro (se il rinnovo fallisce non scrive nulla: senza accesso valido la lettura di `user_data` torna vuota in silenzio e la scrittura viola la RLS). «new row violates row-level security policy for table user_data» = quasi sempre sessione assente o scaduta: `synWhy` lo dice in italiano e indica di riaprire il link della posta. Le policy RLS non si toccano da qui. Test: `tests/unit/n_tappa2.test.js`, blocco e2e `Q`.

## Ponte con Interactive Hanzi

«Approfondisci» nella scheda della parola apre `https://andruscoli31-sudo.github.io/interactive-hanzi/?q=<parola>` (nuova scheda, `noopener`) e scrive in `localStorage` la chiave `hanzi-bridge` = `{v:1, focus, ts}` (stessa origine su GitHub Pages). La chiave non è in `D`, non va nel cloud; Interactive Hanzi la legge all'avvio (meno di 10 minuti) e la toglie.

## Colori delle icone

Variabili in `:root` (chiaro e scuro): `--ic-blu` dizionario e note, `--ic-ocra` approfondimento e bozze, `--ic-verde` statistiche, `--ic-ardesia` impostazioni, `--ic-rosso` allenamento. Sono colori di icone (contrasto minimo 3:1, verificato in `tests/unit/b_design.test.js`), non di testo. Usati anche per i bordi di sezione (`main[data-v]` → `--sec`, bordo a sinistra dei titoli `h2`), per il bordo dei badge di stato (`.b-new` ardesia, `.b-learn` ocra, `.b-cons` verde, `.b-rec` rosso; testo sempre `--fg`) e per le tinte con `color-mix` (`.hk.on`, `.st-unk`, `.sg`), controllate a 4,5:1 con il testo. L'accento rosso dei pulsanti principali (`--acl`/`--acd`) non cambia.

## Regole di ripasso

- Valutazione FSRS a 4 livelli: 1 Again, 2 Hard, 3 Good, 4 Easy. Gesti diagonali: sinistra-basso 1, sinistra-alto 2, destra-basso 3, destra-alto 4. Tastiera: frecce, spazio, Z.
- Sessione mista: `mixOrder` alterna ripassi e nuove parole (ogni `D.set.mixEvery`, default 3). `spaceOut` evita ripetizioni ravvicinate della stessa parola.
- Valutazione dai pulsanti (quattro livelli) o dai gesti; mappa dei gesti e tasti configurabili in Impostazioni (consigliato: frecce ← ↓ → ↑, spazio, Z).
- Librerie in `vendor/`: `ts-fsrs@5.4.1` (nome globale `FSRS`), `@supabase/supabase-js@2.45.4`, SheetJS 0.18.5, `pinyin-pro@3.29.5`, elenco di parole CC-CEDICT, parole HSK 3.0 (`vendor/hsk30.js`, complete-hsk-vocabulary, MIT; caricate solo nella griglia delle Statistiche). `seedrandom` non è più usato.

## Come si verifica

- Sintassi: estrai lo `<script>` e usa `node --check`.
- Logica: harness Node con `vm` e stub minimi di `document`/`localStorage` (vedi `tests/`, da creare e mantenere).
- Interfaccia: Playwright con Chromium, controlla la console e fai screenshot a larghezza telefono (390 px) e desktop.

## Pubblicazione

Andrea carica i file nel repository GitHub (branch `main`, cartella radice). Prima di ogni aggiornamento che tocca i dati, ricordagli di fare il backup JSON dall'app (Vocabolario → Esporta).
