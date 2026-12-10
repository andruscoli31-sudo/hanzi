# Librerie in locale

L'app non dipende da CDN: queste copie vengono messe in cache dal service worker e funzionano offline.

| File | Libreria | Versione | Fonte | Licenza |
|---|---|---|---|---|
| `ts-fsrs.umd.js` | ts-fsrs (`dist/index.umd.js`) | 5.4.1 | npm | MIT (`LICENSE-ts-fsrs.txt`) |
| `supabase.js` | @supabase/supabase-js (`dist/umd/supabase.js`) | 2.45.4 | npm | MIT (`LICENSE-supabase-js.txt`) |
| `xlsx.full.min.js` | SheetJS xlsx (`dist/xlsx.full.min.js`) | 0.18.5 | npm | Apache-2.0 (`LICENSE-xlsx.txt`) |
| `pinyin-pro.js` | pinyin-pro (`dist/index.js`) | 3.29.5 | npm | MIT (`LICENSE-pinyin-pro.txt`) |
| `cedict-words.js` | elenco di parole da CC-CEDICT | vedi intestazione del file | cc-cedict | CC BY-SA 4.0 (`LICENSE-CEDICT.txt`) |
| `hsk30.js` | parole HSK 3.0 (livelli 1-6 e 7-9) con pinyin e primo significato inglese | `complete.min.json` del 10/12/2026, sha256 `52d8e64b…76434` | github.com/drkameleon/complete-hsk-vocabulary | MIT (`LICENSE-hsk-vocabulary.txt`); significati CC-CEDICT, CC BY-SA 4.0 |

I file sono identici a quelli dei pacchetti npm (integrità sha512 del pacchetto verificata da npm; sha256 dei file in `SHA256SUMS`).
Controllo: `sha256sum -c SHA256SUMS` dalla cartella `vendor/`.
`hsk30.js` si rigenera con `python3 -I vendor/hsk30-build.py complete.min.json > vendor/hsk30.js`.
