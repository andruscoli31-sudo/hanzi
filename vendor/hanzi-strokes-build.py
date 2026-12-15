"""Genera vendor/hanzi-strokes.js (tratti dei caratteri per il riconoscitore della scrittura a mano di Hanzi SRS)
dai dati di hanzi-writer-data 2.0.1 (npm), derivati da Make Me a Hanzi e dai font Arphic: Arphic Public License
(vendor/ARPHICPL.TXT, copiato senza modifiche).
Uso: python3 -I vendor/hanzi-strokes-build.py <cartella del pacchetto hanzi-writer-data> > vendor/hanzi-strokes.js
Modifica rispetto ai dati originali (Arphic PL, 2a): si tengono solo le linee mediane dei tratti ("medians") dei
caratteri CJK unificati; ogni tratto è ricampionato in K=5 punti a distanza uguale lungo la linea, con l'asse y
rovesciato (verso il basso, come sullo schermo: y' = 900 - y) e le coordinate (0-1023) divise per 16 (0-63), scritte
con un alfabeto di 64 simboli. Una riga per carattere: carattere + 10 simboli per tratto, nell'ordine dei tratti."""
import glob, json, math, os, sys

K, A = 5, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

def resample(pts):
    pts = [(x, 900 - y) for x, y in pts]
    seg = [math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
    tot = sum(seg)
    if tot == 0 or len(pts) == 1:
        return [pts[0]] * K
    out, i, acc = [], 0, 0.0
    for k in range(K):
        t = tot * k / (K - 1)
        while i < len(seg) - 1 and acc + seg[i] < t:
            acc += seg[i]; i += 1
        f = 0 if seg[i] == 0 else min(1, max(0, (t - acc) / seg[i]))
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]
        out.append((x0 + (x1 - x0) * f, y0 + (y1 - y0) * f))
    return out

q = lambda v: A[min(63, max(0, round(v / 16)))]
rows = []
for f in sorted(glob.glob(os.path.join(sys.argv[1], "*.json"))):
    ch = os.path.basename(f)[:-5]
    if len(ch) != 1 or not ("一" <= ch <= "鿿" or "㐀" <= ch <= "䶿"):
        continue
    d = json.load(open(f, encoding="utf-8"))
    if "medians" not in d:
        continue
    rows.append(ch + "".join(q(x) + q(y) for m in d["medians"] for x, y in resample(m)))
print("/* Tratti di " + str(len(rows)) + " caratteri cinesi per il riconoscitore della scrittura a mano di Hanzi SRS (caricato solo con il pad).")
print("   Fonte: hanzi-writer-data 2.0.1 (https://github.com/chanind/hanzi-writer-data), derivato da Make Me a Hanzi")
print("   (https://github.com/skishore/makemeahanzi) e dai font Arphic. Licenza: Arphic Public License (vendor/ARPHICPL.TXT).")
print("   File modificato (Arphic PL, 2a) il 2026-12-15 con vendor/hanzi-strokes-build.py: solo le linee mediane dei tratti,")
print("   ricampionate in 5 punti, asse y verso il basso, coordinate ridotte a 0-63. Una riga per carattere:")
print("   carattere + 10 simboli per tratto (x,y per 5 punti). Nessuna garanzia; ridistribuibile alle condizioni della licenza. */")
print("window.HZSTROKES=" + json.dumps("\n".join(rows), ensure_ascii=False) + ";")
