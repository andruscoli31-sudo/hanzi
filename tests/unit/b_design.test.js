/* Blocco B: contrasto WCAG AA dei colori del tema, in chiaro e in scuro */
const test = require("node:test"), assert = require("node:assert");
const fs = require("fs"), path = require("path");
const { ROOT } = require("../harness");
const css = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").match(/<style>([\s\S]*?)<\/style>/)[1];
const vars = sel => { const i = css.indexOf(sel + "{"); assert.ok(i >= 0, sel); const b = css.slice(i + sel.length + 1, css.indexOf("}", i)); return Object.fromEntries([...b.matchAll(/--([\w-]+):(#[0-9a-f]{6})/gi)].map(m => [m[1], m[2]])) };
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) };
const LIGHT = vars(":root"), DARK = Object.assign({}, LIGHT, vars(':root[data-theme="dark"]'));
const TEXT = ["fg", "mu", "ok", "no", "g1", "g2", "g3", "g4", "v-recognition", "v-production", "v-pinyin", "v-listening", "t1", "t2", "t3", "t4", "t5"];

for (const [name, P] of [["chiaro", LIGHT], ["scuro", DARK]]) test("contrasto AA (4,5:1) del testo colorato su carta e sfondo, tema " + name, () => {
  const low = [];
  for (const k of TEXT) for (const bg of ["card", "bg"]) { const r = ratio(P[k], P[bg]); if (r < 4.5) low.push(`${k} su ${bg}: ${r.toFixed(2)}`) }
  assert.deepEqual(low, []);
});

test("colori di accento leggibili, con il testo dei pulsanti", () => {
  const acc = { rosso: [LIGHT.acl, LIGHT.acd] };
  for (const m of css.matchAll(/\[data-accent=(\w+)\]\{--acl:(#\w{6});--acd:(#\w{6})\}/g)) acc[m[1]] = [m[2], m[3]];
  assert.equal(Object.keys(acc).length, 6);
  const low = [];
  for (const [n, [l, d]] of Object.entries(acc)) {
    if (ratio(l, LIGHT.card) < 4.5) low.push(n + " chiaro su carta");
    if (ratio(l, LIGHT.onac) < 4.5) low.push(n + " chiaro, testo del pulsante");
    if (ratio(d, DARK.card) < 4.5) low.push(n + " scuro su carta");
    if (ratio(d, DARK.onac) < 4.5) low.push(n + " scuro, testo del pulsante");
  }
  assert.deepEqual(low, []);
});

test("toni a contrasto alto: almeno 7:1 in chiaro", () => {
  const A = vars(":root[data-tones=alto]");
  for (const k of ["t1", "t2", "t3", "t4", "t5"]) assert.ok(ratio(A[k], LIGHT.card) >= 7, k + " " + ratio(A[k], LIGHT.card).toFixed(2));
});

test("nessun colore scritto a mano fuori dalle variabili del tema", () => {
  const h = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const tokens = css.slice(0, css.indexOf("*{box-sizing"));
  const rest = css.slice(css.indexOf("*{box-sizing")) + h.slice(h.indexOf("</style>"));
  assert.ok(tokens.length > 0);
  const found = [...rest.matchAll(/#[0-9a-f]{3,6}\b|rgba?\(/gi)].map(m => rest.slice(m.index - 30, m.index + 12));
  assert.deepEqual(found, []);
});

/* Fase 2: colori delle icone per sezione. Sono elementi grafici, non testo: WCAG AA chiede almeno 3:1 (1.4.11) su carta e sfondo */
const ICONS = { "ic-blu": "#2b5b84", "ic-ocra": "#b7791f", "ic-verde": "#2e7d4f", "ic-ardesia": "#5a626a", "ic-rosso": "#b4332b" };
test("colori delle icone: valori richiesti in chiaro, contrasto AA per elementi grafici (3:1) in chiaro e in scuro", () => {
  for (const [k, v] of Object.entries(ICONS)) assert.equal(LIGHT[k].toLowerCase(), v, k);
  const low = [];
  for (const [name, P] of [["chiaro", LIGHT], ["scuro", DARK]]) for (const k of Object.keys(ICONS)) for (const bg of ["card", "bg", "bg2"]) {
    const r = ratio(P[k], P[bg]); if (r < 3) low.push(`${name} ${k} su ${bg}: ${r.toFixed(2)}`) }
  assert.deepEqual(low, []);
  /* il pulsante delle note (blu pieno) con l'icona nel colore del testo dei pulsanti */
  assert.ok(ratio(LIGHT["ic-blu"], LIGHT.onac) >= 4.5 && ratio(DARK["ic-blu"], DARK.onac) >= 4.5);
  /* lo stesso nei due blocchi del tema scuro */
  const D2 = vars('@media(prefers-color-scheme:dark){:root:not([data-theme="light"])');
  for (const k of Object.keys(ICONS)) assert.equal(D2[k], DARK[k], k);
});

test("icone colorate al posto giusto: navigazione, intestazione, pulsante delle note", () => {
  const h = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  for (const [v, c] of [["ex", "rosso"], ["drafts", "ocra"], ["notes", "blu"], ["stats", "verde"]]) assert.ok(css.includes(`nav button[data-v=${v}]{--icn:var(--ic-${c})}`), v);
  assert.match(css, /\.hb \.ib svg\.ic\{color:var\(--ic-blu\)\}\.hb \.ia svg\.ic\{color:var\(--ic-ardesia\)\}/);
  assert.match(h, /class="g ia" aria-label="Impostazioni"/);
  assert.match(css, /#isl\{[^}]*background:var\(--ic-blu\)/);
});
