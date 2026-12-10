"""Genera vendor/hsk30.js dalla lista HSK 3.0 di complete-hsk-vocabulary (MIT).
Uso: python3 -I vendor/hsk30-build.py <complete.min.json> > vendor/hsk30.js
Per ogni parola dei livelli nuovi (n1..n6, n7 = livelli 7-9): livello più basso, caratteri semplificati,
pinyin e primo significato inglese (CC-CEDICT, come nella fonte), accorciato a 70 caratteri."""
import json, sys

d = json.load(open(sys.argv[1], encoding="utf-8"))
rows, seen = [], set()
for e in d:
    lv = sorted(int(l[1:]) for l in e["l"] if l.startswith("n"))
    if not lv or e["s"] in seen:
        continue
    seen.add(e["s"])
    f = e["f"][0]
    en = (f.get("m") or [""])[0].replace("\t", " ").replace("\n", " ")
    if len(en) > 70:
        en = en[:69].rstrip() + "…"
    rows.append((lv[0], e.get("q") or 10**6, e["s"], f["i"]["y"].replace("\t", " "), en))
rows.sort(key=lambda r: (r[0], r[1], r[2]))
data = "\n".join("\t".join([str(r[0]), r[2], r[3], r[4]]) for r in rows)
print("/* Parole HSK 3.0 (livelli 1-6 e 7-9) per la griglia delle Statistiche di Hanzi SRS.")
print("   Fonte: complete-hsk-vocabulary di Yanis Zafirópulos (https://github.com/drkameleon/complete-hsk-vocabulary), licenza MIT")
print("   (LICENSE-hsk-vocabulary.txt). Significati inglesi da CC-CEDICT (CC BY-SA 4.0, LICENSE-CEDICT.txt), come nella fonte.")
print("   Generato con vendor/hsk30-build.py: una riga per parola, livello<TAB>caratteri<TAB>pinyin<TAB>significato, in ordine di livello e frequenza. */")
print("window.HSK30=" + json.dumps(data, ensure_ascii=False) + ";")
