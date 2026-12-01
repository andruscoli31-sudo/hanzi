# Hanzi SRS

App web per la memorizzazione del vocabolario cinese: flashcard con ripetizione dilazionata (FSRS), allenamento, frasario, dizionario personale e note.

## Pubblicazione su GitHub Pages

1. Crea un repository pubblico su GitHub (es. `hanzi-srs`).
2. Carica tutti i file di questa cartella nella radice del repository.
3. Vai su **Settings → Pages**, in "Build and deployment" scegli **Deploy from a branch**, branch `main`, cartella `/ (root)`.
4. Dopo qualche minuto l'app è su `https://TUO-NOME.github.io/hanzi-srs/`.

Su telefono: apri il link in Safari o Chrome e scegli "Aggiungi alla schermata Home".

## Dati

Tutti i dati (parole, frasi, statistiche, note) sono salvati nel browser del dispositivo. Non si sincronizzano tra dispositivi: usa il backup JSON dalla sezione Vocabolario.

## File

- `index.html`: l'intera applicazione.
- `manifest.json`: installazione come app (PWA).
- `icon.svg`, `icon-192.png`, `icon-512.png`: icone.
- `.nojekyll`: indica a GitHub Pages di non elaborare la cartella con Jekyll.

## Note

La lettura dei file Excel usa SheetJS caricato da cdnjs, quindi serve connessione la prima volta.
