/* Fase 3: griglia HSK, importazione di testi, ponte con Interactive Hanzi */
const test = require("node:test"), assert = require("node:assert");
const fs = require("fs"), path = require("path");
const { makeApp, card, data, st, DAY, ROOT } = require("../harness");
const NOW = Date.UTC(2026, 11, 10, 10);
const HSKJS = fs.readFileSync(path.join(ROOT, "vendor", "hsk30.js"), "utf8");
const withHsk = app => { app.run(HSKJS); app.run("loadHsk()"); return app };

test("lista HSK 3.0: 10969 parole, livelli 1-6 e 7-9, fonte e licenza dichiarate", () => {
  const app = withHsk(makeApp({ now: NOW, data: data([]) }));
  assert.equal(app.run("HSK.length"), 10969);
  assert.deepEqual(app.run("[1,2,3,4,5,6,7].map(l=>HSK.filter(w=>w.l==l).length)"), [506, 750, 953, 972, 1059, 1123, 5606]);
  assert.deepEqual(JSON.parse(JSON.stringify(app.run("HSK.find(w=>w.zh=='我')"))), { i: 2, l: 1, zh: "我", py: "wǒ", en: "I; me; my" });
  assert.match(HSKJS, /licenza MIT/); assert.ok(fs.existsSync(path.join(ROOT, "vendor", "LICENSE-hsk-vocabulary.txt")));
  assert.match(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8"), /"vendor\/hsk30\.js"/, "disponibile offline");
});

test("griglia HSK: verde solo per le parole con progressi, testo oltre al colore; la vista non crea carte", () => {
  const cards = [card({ id: "a", zh: "我" }), card({ id: "b", zh: "你" }), card({ id: "c", zh: "猫" })];
  const srs = { a: st(NOW - 9 * DAY, NOW - DAY, NOW + DAY), "c:production": st(NOW - 9 * DAY, NOW - DAY, NOW + DAY) };
  const app = withHsk(makeApp({ now: NOW, data: data(cards, srs, { schemaVersion: 12 }) }));
  const before = JSON.stringify([app.run("D.cards"), app.run("D.srs"), app.run("D.log")]);
  app.run("ST.v='hsk';ST.lv=1;go('stats')");
  const h = app.main();
  assert.match(h, /<button class="hk on" data-i=\d+ aria-label="我, iniziata"><i aria-hidden=true>✓<\/i>我/);
  assert.match(h, /<button class="hk in" data-i=\d+ aria-label="你, tra le tue parole, non ancora studiata"><i aria-hidden=true>•<\/i>你/);
  assert.match(h, /<button class="hk no" data-i=\d+ aria-label="他, non ancora aggiunta">他/);
  assert.match(h, /iniziate: 1</); assert.match(h, /tra le tue parole: 1</); assert.match(h, /non ancora aggiunte: 504</);
  app.run("ST.lv=2;render()");
  assert.match(app.main(), /aria-label="猫, iniziata"/, "basta una versione con progressi");
  assert.equal(JSON.stringify([app.run("D.cards"), app.run("D.srs"), app.run("D.log")]), before, "guardare la griglia non cambia nulla");
});

test("griglia HSK: dimensione dei riquadri ricordata nelle impostazioni (piccoli, medi, grandi)", () => {
  const app = withHsk(makeApp({ now: NOW, data: data([], {}, { schemaVersion: 12 }) }));
  assert.equal(app.run("D.set.hskZoom"), "m");
  app.run("ST.v='hsk';go('stats')");
  assert.match(app.main(), /<div class=hkg data-z=m /); assert.doesNotMatch(app.main(), /<small>wǒ<\/small>/);
  app.run("setVal('hskZoom','l')");
  assert.equal(app.run("D.set.hskZoom"), "l"); assert.match(app.main(), /data-z=l/); assert.match(app.main(), /我<small>wǒ<\/small>/);
  assert.equal(JSON.parse(app.store.getItem("hanzisrs.v1")).set.hskZoom, "l");
  assert.equal(app.run("setValid(SE('hskZoom'),'xx')"), undefined);
  const css = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.match(css, /\.hkg\{--hk:56px;display:grid;grid-template-columns:repeat\(auto-fill,minmax\(var\(--hk\),1fr\)\)/);
});

test("griglia HSK: «Studia» aggiunge una sola carta nuova, senza progressi; nessun doppione; una carta esistente apre la sua scheda", async () => {
  const app = withHsk(makeApp({ now: NOW, data: data([card({ id: "a", zh: "我" })], { a: st(NOW - 9 * DAY, NOW - DAY, NOW + DAY) }, { schemaVersion: 12 }) }));
  const srs0 = JSON.stringify(app.run("D.srs"));
  const i = app.run("HSK.find(w=>w.zh=='你').i");
  app.run(`hskAdd(${i})`);
  const c = app.run("D.cards.find(c=>c.zh=='你')");
  assert.equal(c.py, "nǐ"); assert.deepEqual([...c.cats], ["HSK 3.0/1"]); assert.equal(c.it, "you (informal, as opposed to courteous 您)");
  assert.equal(JSON.stringify(app.run("D.srs")), srs0, "nessun progresso cambiato o creato");
  assert.ok(app.run("queue().some(x=>x.c.zh=='你')") || app.run("D.cards.length") == 2);
  app.run(`hskAdd(${i})`);
  assert.equal(app.run("D.cards.filter(c=>c.zh=='你').length"), 1);
  await app.run(`hskTap(${app.run("HSK.find(w=>w.zh=='我').i")})`);
  assert.equal(app.run("SHEET&&SHEET.id"), "a");
});

/* B: Leggi un testo (Dizionario) */
const CED = fs.readFileSync(path.join(ROOT, "vendor", "cedict-words.js"), "utf8");
const rdApp = (cards = [], dict = []) => { const app = makeApp({ now: NOW, data: data(cards, {}, { schemaVersion: 12, dict }) }); app.run(CED); app.run("loadWords()"); return app };

test("leggi un testo: scomposizione con CC-CEDICT, evidenziate solo le parole che non ho", () => {
  const app = rdApp([card({ id: "a", zh: "我" })], [{ id: "x1", zh: "喜欢", py: "xǐhuan", it: "piacere", cat: "Vocaboli", ts: 1 }]);
  assert.deepEqual([...app.run("segWords('我喜欢学习中文。')")], ["我", "喜欢", "学习", "中文", "。"]);
  app.run("go('dict');RD='我喜欢学习中文。';render()");
  const h = app.main();
  assert.match(h, /2 parole nuove evidenziate/);
  for (const w of ["学习", "中文"]) assert.match(h, new RegExp(`<div class="seg st-unk" ><span class=zh>${w}</span>[\\s\\S]*?data-w="${w}">\\+ Bozze`));
  assert.match(h, /<div class="seg st-learn" data-word="a"><span class=zh>我<\/span>/);
  assert.match(h, /<div class="seg st-learn" data-word="d_x1"><span class=zh>喜欢<\/span>/, "voce completa del dizionario: già una carta");
  assert.equal(app.run("D.notes.length"), 0, "leggere non salva nulla");
});

test("leggi un testo: un tocco aggiunge la parola alle Bozze (voce senza pinyin e traduzione), poi non è più evidenziata", () => {
  const app = rdApp();
  app.run("go('dict');RD='我喜欢学习。';render()");
  app.run("segDraft('学习')");
  const x = app.run("D.dict.find(x=>x.zh=='学习')");
  assert.equal(x.py, ""); assert.equal(x.it, ""); assert.equal(app.run("isDraft(D.dict.find(x=>x.zh=='学习'))"), true);
  assert.equal(x.studied, undefined); assert.equal(x.hsk, undefined);
  assert.equal(app.run("D.cards.length"), 0, "una bozza non diventa carta");
  assert.doesNotMatch(app.main(), /class="seg st-unk" ><span class=zh>学习/);
  assert.match(app.main(), /class="seg st-draft"[^>]*><span class=zh>学习/);
});

test("leggi un testo: il testo incollato è sempre mostrato con escape", () => {
  const app = rdApp();
  app.run(`go('dict');RD=${JSON.stringify('<script>alert(1)</script><img src=x onerror=alert(2)>你好"\'')};render()`);
  const h = app.main();
  assert.doesNotMatch(h, /<script>|<img src=x/);
  assert.match(h, /&lt;script&gt;|&lt;/);
  assert.match(h, /<textarea id=rdtxt[^>]*>&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});

test("leggi un testo: «Salva testo» crea una nota solo quando si tocca; un link da solo non viene aperto", () => {
  const app = rdApp();
  app.run(`go('dict');$("#rdtxt").value="今天我学习中文。";rdSave()`);
  const n = app.run("D.notes");
  assert.equal(n.length, 1); assert.equal(n[0].text, "今天我学习中文。"); assert.equal(n[0].sec, "Dizionario");
  let calls = 0; app.ctx.fetch = async () => { calls++; return { ok: true } };
  app.run(`$("#rdtxt").value="https://example.com/articolo";rdRead()`);
  assert.match(app.main(), /L'app non apre pagine di altri siti/);
  assert.equal(calls, 0);
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.doesNotMatch(html.slice(html.indexOf("let RD="), html.indexOf("/* Collegamento dizionario personale -> schede")), /fetch\(/);
});

/* C: ponte con Interactive Hanzi */
test("Approfondisci: link https con la parola codificata, nuova scheda, chiave hanzi-bridge v1 con la sola parola", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "a", zh: "学习", py: "xuéxí", it: "studiare" })], {}, { schemaVersion: 12 }) });
  assert.equal(app.run("ihLink('学习')"), "https://andruscoli31-sudo.github.io/interactive-hanzi/?q=%E5%AD%A6%E4%B9%A0");
  assert.equal(app.run("ihLink('a&b c')"), "https://andruscoli31-sudo.github.io/interactive-hanzi/?q=a%26b%20c");
  app.run("sheetOpen('a')");
  const h = app.run('$("#shb").innerHTML');
  assert.match(h, /<a class="btn ih" href="https:\/\/andruscoli31-sudo\.github\.io\/interactive-hanzi\/\?q=%E5%AD%A6%E4%B9%A0" target=_blank rel=noopener onclick="ihMark\(this\.dataset\.w\)" data-w="学习">Approfondisci/);
  app.run("ihMark('学习')");
  const k = JSON.parse(app.store.getItem("hanzi-bridge"));
  assert.deepEqual(Object.keys(k), ["v", "focus", "ts"]); assert.equal(k.v, 1); assert.equal(k.focus, "学习"); assert.equal(k.ts, NOW);
});

test("Approfondisci: senza localStorage nessun errore; la chiave del ponte non va nel salvataggio né nel cloud", async () => {
  const srv = { session: { user: { id: "u1", email: "a@b.c" } } };
  const app = makeApp({ now: NOW, server: srv, data: data([card({ id: "a", zh: "学习" })], {}, { schemaVersion: 12 }) });
  app.run("ihMark('学习')");
  app.run('RD="我喜欢学习。"');
  await app.run("sync()"); await app.idle();
  const p = JSON.stringify(srv.row.payload), loc = app.store.getItem("hanzisrs.v1");
  for (const s of [p, loc]) { assert.ok(!s.includes("hanzi-bridge")); assert.ok(!s.includes("我喜欢学习")) }
  app.run('localStorage.setItem=()=>{throw new Error("pieno")}');
  assert.doesNotThrow(() => app.run("ihMark('学习')"));
  assert.equal(app.run("ihBtn('abc')"), "", "senza caratteri cinesi nessun pulsante");
});
