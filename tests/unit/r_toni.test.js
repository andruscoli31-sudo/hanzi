/* Pannello dei toni (Fase A): riconoscimento dei gesti (con varianti sbagliate), sillabe e segni del pinyin, interruttore,
   esercizio «Solo tono» e «Lettere + tono» su parole e frasi, registro k:"t" senza effetti su D.srs, Statistiche, CSV,
   migrazione v16 → v17 con backup */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 15, 18), old = NOW - 60 * DAY, far = NOW + 30 * DAY, SZ = 300;

/* Tracce: segmenti tra punti [x,y] in pixel (y verso il basso), 12 punti per segmento, rumore facoltativo */
function tr(pts, noise = 0, seed = 1) {
  let r = seed; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280 - .5, out = [];
  for (let i = 1; i < pts.length; i++) for (let k = i == 1 ? 0 : 1; k <= 12; k++) { const a = pts[i - 1], b = pts[i], f = k / 12; out.push([a[0] + (b[0] - a[0]) * f + rnd() * noise, a[1] + (b[1] - a[1]) * f + rnd() * noise]) }
  return out;
}
const G = { /* gesto → tracce [tratti] */
  1: [[tr([[40, 150], [260, 150]])], [tr([[260, 150], [40, 150]])], [tr([[40, 170], [260, 130]])], [tr([[40, 130], [260, 165]])], [tr([[40, 150], [150, 140], [260, 152]], 6)]],
  2: [[tr([[60, 240], [240, 60]])], [tr([[120, 260], [180, 40]])], [tr([[60, 220], [70, 228], [240, 60]])], [tr([[100, 180], [150, 120]])], [tr([[60, 240], [240, 60]], 8, 3)]],
  4: [[tr([[60, 60], [240, 240]])], [tr([[120, 40], [180, 260]])], [tr([[60, 60], [240, 240], [250, 232]])], [tr([[240, 60], [60, 240]])], [tr([[60, 60], [240, 240]], 8, 5)]],
  3: [[tr([[60, 80], [150, 230], [240, 80]])], [tr([[90, 150], [140, 220], [250, 60]])], [tr([[60, 80], [90, 200], [150, 230], [210, 200], [240, 80]])], [tr([[240, 80], [150, 230], [60, 80]])], [tr([[60, 80], [150, 230], [240, 80]], 8, 7)]],
  5: [[[[150, 150]]], [tr([[148, 150], [155, 154]])], [[[150, 150]], [[156, 152]]], [tr([[140, 140], [150, 150]], 2)]]
};

test("gesti: linea = 1, salita = 2, V = 3, discesa = 4, punto = neutro, con le varianti", () => {
  const app = makeApp({ now: NOW });
  for (const [t, L] of Object.entries(G)) L.forEach((S, i) => assert.equal(app.run(`tnGesture(${JSON.stringify(S)},${SZ})`), +t, `tono ${t}, variante ${i + 1}`));
});

test("gesti sbagliati o al limite: Λ e niente = non riconosciuto; linea troppo inclinata = 2 o 4; V con un braccio cortissimo = 4; tratto vero + tocco per sbaglio", () => {
  const app = makeApp({ now: NOW }), g = (S, size = SZ) => app.run(`tnGesture(${JSON.stringify(S)},${size})`);
  assert.equal(g([tr([[60, 230], [150, 80], [240, 230]])]), 0, "Λ (sale e riscende)");
  assert.equal(g([]), 0, "nessun tratto");
  assert.equal(g([tr([[40, 150], [260, 150]])], 0), 0, "pannello senza misura");
  assert.equal(g([tr([[40, 200], [260, 60]])]), 2, "linea inclinata di 32° verso l'alto: 2");
  assert.equal(g([tr([[40, 100], [260, 240]])]), 4, "linea inclinata di 32° verso il basso: 4");
  assert.equal(g([tr([[60, 60], [200, 240], [215, 232]])]), 4, "discesa con una risalita piccola alla fine (meno del 30% del braccio)");
  assert.equal(g([tr([[60, 210], [80, 225], [240, 50]])]), 2, "segno di spunta con una discesa piccola all'inizio: 2");
  assert.equal(g([[[30, 30]], tr([[60, 60], [240, 240]])]), 4, "un tocco per sbaglio non cambia il tratto lungo");
  /* soglie uguali in pannelli di misura diversa: le distanze sono in frazioni del lato corto */
  assert.equal(g([tr([[20, 75], [130, 75]])], 150), 1);
  assert.equal(g([tr([[74, 75], [78, 77]])], 150), 5);
});

test("pinyin: sillabe e toni da segni, numeri, v per ü, apostrofo, erhua, maiuscole e punteggiatura", () => {
  const app = makeApp({ now: NOW }), s = p => { const r = app.run(`pySyl(${JSON.stringify(p)})`); return r && r.map(x => x.b + x.t).join(" ") };
  assert.equal(s("píngguǒ"), "ping2 guo3");
  assert.equal(s("Wǒ qù shìchǎng."), "wo3 qu4 shi4 chang3");
  assert.equal(s("xièxie"), "xie4 xie5");
  assert.equal(s("ni3hao3"), "ni3 hao3");
  assert.equal(s("lv4 nü3"), "lü4 nü3");
  assert.equal(s("nǚ'ér"), "nü3 er2");
  assert.equal(s("Xī'ān"), "xi1 an1");
  assert.equal(s("fāng'àn"), "fang1 an4");
  assert.equal(s("nǎr"), "nar3");
  assert.equal(s("yīdiǎnr"), "yi1 dianr3");
  assert.equal(s("zhuǎnràng"), "zhuan3 rang4");
  assert.equal(s("Nǐ hǎo! Nǐ shì xuésheng ma?"), "ni3 hao3 ni3 shi4 xue2 sheng5 ma5");
  assert.equal(s("pengyou"), "peng5 you5", "senza segni: tutte senza tono");
  assert.equal(s("nver"), "nü5 er5", "erhua solo se senza non si divide");
  assert.equal(s("hello"), null, "non è pinyin");
  assert.equal(s(""), null);
});

test("segno sulla vocale giusta: a, e, ou, poi l'ultima vocale (iu, ui), ü", () => {
  const app = makeApp({ now: NOW }), m = (b, t) => app.run(`pyMark(${JSON.stringify(b)},${t})`);
  assert.deepEqual([m("hao", 3), m("xue", 2), m("zhou", 1), m("liu", 4), m("gui", 4), m("lü", 3), m("nü", 4), m("er", 2), m("nar", 3), m("zhuang", 4), m("qiong", 2), m("shi", 4), m("ma", 5), m("ma", 0)],
    ["hǎo", "xué", "zhōu", "liù", "guì", "lǚ", "nǜ", "ér", "nǎr", "zhuàng", "qióng", "shì", "ma", "ma"]);
});

function deck(extra = {}) {
  const cards = [card({ id: "a", zh: "朋友", py: "péngyou", it: "amico" }), card({ id: "b", zh: "女儿", py: "nǚ'ér", it: "figlia" }), card({ id: "c", zh: "绿", py: "lǜ", it: "verde" })];
  const srs = { a: st(old, NOW - 2 * DAY, far, { D: 9 }), b: st(old, NOW - 2 * DAY, far, { D: 8 }), c: st(old, NOW - 2 * DAY, far, { D: 7 }) };
  return data(cards, srs, Object.assign({ schemaVersion: 17, log: [], writes: [], prompts: [], set: { skills: ["recognition"], hskAuto: false } }, extra));
}
const draw = (app, t) => app.run(`tnDraw(${JSON.stringify(G[t][0])},${SZ})`);

test("interruttore spento di default: la sezione è come prima; acceso: esercizio sulle parole e sui testi", () => {
  const app = makeApp({ now: NOW, data: deck() });
  app.run("go('wr')");
  let h = app.main();
  assert.equal(app.run("D.set.wrPanel"), false);
  assert.ok(h.includes("Attiva pannello di scrittura") && !h.includes("Esercizio toni") && !h.includes("Modalità del pannello") && !h.includes("tnw"));
  app.run("D.writes.push({id:'w1',ts:0,type:'pinyin',title:'T',text:'TESTO:\\n1. 我好。\\nPINYIN:\\n1. Wǒ hǎo.',words:[],prompt:'',runs:[]});wrOpen('w1')");
  assert.ok(!app.main().includes("Esercizio toni"));
  app.run("wrOpen(null);setVal('wrPanel',true)");
  h = app.main();
  assert.ok(h.includes("Esercizio toni sulle parole") && h.includes("Modalità del pannello") && h.includes("Solo tono"));
  app.run("wrOpen('w1')");
  assert.ok(app.main().includes("Esercizio toni"));
});

test("Solo tono: sillabe senza segno, tono disegnato, Verifica con l'atteso, registro k:\"t\" e nessun effetto su D.srs", () => {
  const app = makeApp({ now: NOW, data: deck({ set: { skills: ["recognition"], hskAuto: false, wrPanel: true } }) });
  app.run("go('wr')");
  const srs0 = JSON.stringify(app.run("D.srs"));
  app.run("tnStart('carte')");
  assert.deepEqual(app.run("TN.items.map(x=>x.id)").slice(), ["a", "b", "c"], "parole deboli, in ordine di punteggio");
  let h = app.main();
  assert.ok(h.includes("class=tnw") && h.includes("朋友") && h.includes(">peng<") && h.includes(">you<") && !h.includes("péng") && h.includes("Solo tono") && h.includes("id=tnc"));
  draw(app, 2);
  h = app.main();
  assert.ok(h.includes("Riconosciuto: 2° tono → péng") && h.includes(">péng<"), "tono disegnato sulla sillaba");
  assert.equal(app.run("TN.sel"), 1, "passa alla sillaba successiva");
  draw(app, 3);
  app.run("tnCheck()");
  h = app.main();
  assert.ok(h.includes("✗ 1 tono sbagliato") && h.includes("✗ atteso you · neutro, disegnato 3° tono") && h.includes("✓ 2° tono"), "esito subito con il tono atteso");
  const L = app.run("D.log").map(l => [l.k, l.id, l.zh, l.sy, l.e, l.g, l.ok, l.m, l.x]);
  assert.deepEqual(L, [["t", "a", "朋", "peng", 2, 2, 1, "solo", "carte"], ["t", "a", "友", "you", 5, 3, 0, "solo", "carte"]]);
  assert.equal(new Set(app.run("D.log").map(l => l.t)).size, 2, "momenti diversi: la sincronizzazione non li unisce");
  assert.equal(JSON.stringify(app.run("D.srs")), srs0, "D.srs non cambia");
  /* sillaba rifatta: tocco e nuovo gesto; gesto non riconosciuto */
  app.run("tnNext()");
  assert.ok(app.main().includes("女儿"));
  app.run(`tnDraw(${JSON.stringify([tr([[60, 230], [150, 80], [240, 230]])])},${SZ})`);
  assert.ok(app.main().includes("Gesto non riconosciuto") && app.run("TN.tones.length") == 0);
  draw(app, 1); app.run("tnSel(0)"); draw(app, 3); draw(app, 2);
  assert.deepEqual(app.run("TN.tones").slice(), [3, 2]);
  app.run("tnClear()");
  assert.equal(app.run("TN.tones[1]"), undefined, "Cancella toglie il tono della sillaba scelta");
  draw(app, 2); app.run("tnCheck();tnNext()");
  app.run("tnCheck();tnNext()"); /* 绿 senza tono disegnato: errore, «nessun tono» */
  const last = app.run("D.log").slice(-1)[0];
  assert.deepEqual([last.sy, last.e, last.g, last.ok], ["lü", 4, 0, 0]);
  h = app.main();
  assert.ok(h.includes("Toni · 3 su 5 giusti") && !h.includes("class=tnw"), "riepilogo finale");
  app.run("tnStop()");
  assert.equal(app.run("TN"), null);
});

test("Lettere + tono: swipe/pulsanti di modalità, lettere con la tastiera, segno sulla vocale giusta, lettere sbagliate segnalate", () => {
  const app = makeApp({ now: NOW, data: deck({ set: { skills: ["recognition"], hskAuto: false, wrPanel: true } }) });
  app.run("go('wr');tnStart('carte');tnMode(1)");
  assert.equal(app.run("D.set.tnMode"), "lettere");
  let h = app.main();
  assert.ok(h.includes("<b>Lettere + tono</b> <small class=mu>2/2</small>") && h.includes("id=tnin") && !h.includes(">peng<"), "le lettere non si vedono");
  app.run("tnMode(1)");
  assert.equal(app.run("D.set.tnMode"), "solo", "dopo l'ultima torna alla prima");
  app.run("tnMode(-1)");
  assert.equal(app.run("D.set.tnMode"), "lettere");
  draw(app, 2);
  assert.ok(app.main().includes("Scrivi prima le lettere"));
  app.run("tnLetters('pengyou')");
  assert.ok(app.run("$('#tnsy').innerHTML").includes(">peng<"));
  app.run("tnSel(0)"); draw(app, 2); app.run("tnSel(1)"); draw(app, 5);
  assert.ok(app.main().includes(">péng<") && app.main().includes(">you<"));
  app.run("tnCheck()");
  assert.ok(app.main().includes("✓ Toni corretti"));
  assert.deepEqual(app.run("D.log").map(l => [l.m, l.g, l.ok]), [["lettere", 2, 1], ["lettere", 5, 1]]);
  /* ü con v, lettere sbagliate */
  app.run("tnNext();tnLetters('nver')"); app.run("tnSel(0)"); draw(app, 3); draw(app, 2);
  assert.ok(app.main().includes(">nǚ<") && app.main().includes(">ér<"));
  app.run("tnCheck();tnNext();tnLetters('lu')"); draw(app, 4); app.run("tnCheck()");
  h = app.main();
  assert.ok(h.includes("lù") && h.includes("(lettere: lü)") && h.includes("✓ 4° tono"), "tono giusto, lettere sbagliate segnalate");
});

test("esercizio toni sulle frasi di un testo dell'archivio", () => {
  const T = "TITOLO: Saluti\nTESTO:\n1. 你好。\n2. 他是学生吗？\nPINYIN:\n1. Nǐ hǎo.\n2. Tā shì xuésheng ma?\nTRADUZIONE:\n1. Ciao.\n2. È uno studente?";
  const app = makeApp({ now: NOW, data: deck({ writes: [{ id: "w1", ts: NOW, type: "libero", title: "Saluti", text: T, words: [], prompt: "", runs: [] }], set: { skills: ["recognition"], hskAuto: false, wrPanel: true } }) });
  app.run("go('wr');wrOpen('w1');tnStart('frasi','w1')");
  assert.deepEqual(app.run("TN.items.map(x=>x.id+'|'+x.zh+'|'+x.sy.length)").slice(), ["w:w1:1|你好|2", "w:w1:2|他是学生吗|5"]);
  assert.ok(app.main().includes("frase 1 di 2") && app.main().includes("Ciao."));
  draw(app, 3); draw(app, 3); app.run("tnCheck()");
  assert.deepEqual(app.run("D.log").map(l => [l.id, l.zh, l.e, l.g, l.ok, l.x]), [["w:w1:1", "你", 3, 3, 1, "frasi"], ["w:w1:1", "好", 3, 3, 1, "frasi"]]);
});

test("Statistiche «Toni»: niente dati = «Nessun dato ancora»; con dati tasso e tentativi per tono; CSV e backup JSON", () => {
  const app = makeApp({ now: NOW, data: deck() });
  app.run("go('stats')");
  assert.ok(/<b>Toni<\/b><p class=mu>Nessun dato ancora\.<\/p>/.test(app.main()));
  app.run(`D.log.push({k:"t",t:${NOW - DAY},id:"a",zh:"朋",sy:"peng",e:2,g:2,ok:1,m:"solo",x:"carte",ms:3000},{k:"t",t:${NOW - DAY + 1},id:"a",zh:"友",sy:"you",e:5,g:3,ok:0,m:"solo",x:"carte",ms:0},{k:"t",t:${NOW - DAY + 2},id:"c",zh:"绿",sy:"lü",e:4,g:4,ok:1,m:"lettere",x:"carte",ms:0});render()`);
  const h = app.main();
  assert.ok(h.includes("<b>Toni</b>") && !h.includes("Nessun dato ancora"));
  assert.ok(h.includes("<span>2° tono</span>") && h.includes("100% · 1 tentativo") && h.includes("<span>neutro</span>") && h.includes("0% · 1 tentativo") && h.includes("<span>1° tono</span>") && h.includes("nessun tentativo"));
  assert.ok(!h.includes("NaN"), "il tempo di studio resta un numero");
  const csv = app.run("tnCsv()").split("\n");
  assert.equal(csv[0], "data,parola,carattere,sillaba,tono_atteso,tono_riconosciuto,esito,modalita,esercizio");
  assert.equal(csv.length, 4);
  assert.equal(csv[2], [new Date(NOW - DAY + 1).toISOString(), "a", "友", "you", "neutro", "3° tono", "sbagliato", "solo tono", "parole"].map(x => `"${x}"`).join(","));
  assert.ok(JSON.stringify(app.run("D")).includes('"k":"t"'), "le voci sono nel backup JSON (tutto D)");
  /* la scheda della parola e gli errori recenti del ripasso non vedono i toni */
  assert.equal(app.run("Object.keys(recentErr(14)).length"), 0);
});

test("migrazione v16 → v17: backup completo, nessun dato cambia, interruttore spento", () => {
  const d = deck({ schemaVersion: 16, log: [{ k: "s", t: NOW - DAY, id: "a", sk: "recognition", g: 3, ok: 1, ms: 2000 }], writes: [{ id: "w", ts: 1, type: "libero", title: "x", text: "y", words: [], prompt: "", runs: [] }] });
  const before = JSON.parse(JSON.stringify(d));
  const app = makeApp({ now: NOW, data: d });
  const bk = Object.keys(app.store).filter(k => k.startsWith("hanzisrs.backup-v" + app.run("SCHEMA") + "-"));
  assert.equal(bk.length, 1, "backup prima della migrazione");
  assert.deepEqual(JSON.parse(app.store.getItem(bk[0])), before, "backup = dati di prima");
  const D = app.run("D");
  assert.equal(D.schemaVersion, app.run("SCHEMA"));
  assert.deepEqual(JSON.parse(JSON.stringify([D.cards, D.srs, D.log, D.writes])), [before.cards, before.srs, before.log, before.writes]);
  assert.deepEqual([D.set.wrPanel, D.set.tnMode], [false, "solo"]);
});
