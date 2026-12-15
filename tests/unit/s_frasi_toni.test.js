/* Esercizio frase per frase con i toni: pinyin senza segni, prima i caratteri e poi i toni (pannello acceso), niente soluzioni fino
   alla fine, confronto con caratteri e toni, registro separato (k:"c" caratteri, k:"t" toni), esito salvato, migrazione da v17 */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 15, 18), SZ = 300;
const line = (a, b) => { const o = []; for (let k = 0; k <= 12; k++) o.push([a[0] + (b[0] - a[0]) * k / 12, a[1] + (b[1] - a[1]) * k / 12]); return o };
const G = { 1: [line([40, 150], [260, 150])], 2: [line([60, 240], [240, 60])], 3: [line([60, 80], [150, 230]).concat(line([150, 230], [240, 80]).slice(1))], 4: [line([60, 60], [240, 240])], 5: [[[150, 150]]] };
const draw = (app, t) => app.run(`tnDraw(${JSON.stringify(G[t])},${SZ})`);
const T = "TITOLO: Saluti\nTESTO:\n1. 你好。\n2. 我喝茶。\n3. 他是学生。\nPINYIN:\n1. Nǐ hǎo.\n2. Wǒ hē chá.\n3. Tā shì xuésheng.\nTRADUZIONE:\n1. Ciao.\n2. Bevo il tè.\n3. È uno studente.";
const deck = (set = {}, extra = {}) => data([card({ id: "a", zh: "你", py: "nǐ", it: "tu" })], { a: st(NOW - 9 * DAY, NOW - DAY, NOW + 9 * DAY) },
  Object.assign({ schemaVersion: 18, log: [], writes: [{ id: "w1", ts: NOW, type: "pinyin", title: "Saluti", text: T, words: [], prompt: "", runs: [] }], prompts: [], set: Object.assign({ skills: ["recognition"], hskAuto: false }, set) }, extra));

test("pinyin senza segni dei toni (maiuscole conservate)", () => {
  const app = makeApp({ now: NOW });
  assert.equal(app.run("pyPlain('Tā shì xuésheng. Ǎi! lǜ')"), "Ta shi xuesheng. Ai! lü");
});

test("pannello spento: esercizio come prima (pinyin con i segni, solo caratteri), esiti dei caratteri nel registro k:\"c\"", () => {
  const app = makeApp({ now: NOW, data: deck() });
  app.run("go('wr');wxStart(D.writes[0].text,'py','w1')");
  assert.ok(app.main().includes("Nǐ hǎo.") && !app.main().includes("poi i toni"));
  app.run("$('#padtxt').value='你好';padCheck();wxNext()");
  assert.equal(app.run("TN"), null, "niente fase dei toni");
  app.run("wxEnd()");
  const L = app.run("D.log").map(l => [l.k, l.id, l.zh, l.got, l.v, l.ok]);
  assert.deepEqual(L, [["c", "w:w1:1", "你", "你", "ok", 1], ["c", "w:w1:1", "好", "好", "ok", 1]]);
  assert.ok(app.main().includes("1 su 1 frase fatta corretta") && !app.main().includes("toni 2/2"));
});

test("pannello acceso: caratteri, poi toni della stessa frase, niente soluzioni fino alla fine, confronto con caratteri e toni", () => {
  const app = makeApp({ now: NOW, data: deck({ wrPanel: true }) });
  const srs0 = JSON.stringify(app.run("D.srs"));
  app.run("go('wr');wxStart(D.writes[0].text,'py','w1')");
  let h = app.main();
  assert.ok(h.includes("Ni hao.") && !h.includes("Nǐ hǎo.") && !h.includes("你好") && h.includes("poi i toni") && h.includes("id=padc"), "pinyin senza segni, pad dei caratteri");
  /* frase 1: caratteri con la tastiera, poi toni: 3 giusto, 4 sbagliato (atteso 3) */
  app.run("$('#padtxt').value='你好';padCheck();wxNext()");
  h = app.main();
  assert.ok(app.run("TN.wx") == 1 && h.includes("class=tnw") && h.includes("ora i toni") && h.includes("Ni hao.") && !h.includes("你好") && h.includes(">ni<") && h.includes(">hao<"), "fase dei toni, senza caratteri");
  assert.ok(!h.includes("Verifica") && h.includes(">Avanti<") && h.includes("Termina ora"), "nessuna verifica a metà");
  draw(app, 3); draw(app, 4);
  assert.ok(!app.main().includes("✗") && !app.main().includes("atteso"), "nessun esito prima della fine");
  app.run("wxNext()");
  assert.equal(app.run("TN"), null);
  assert.ok(app.main().includes("Wo he cha.") && app.main().includes("frase 2 di 3"));
  /* frase 2: caratteri giusti, toni giusti (3 1 2) in «Lettere + tono» */
  app.run("$('#padtxt').value='我喝茶';padCheck();wxNext();setVal('tnMode','lettere');tnLetters('wo he cha')");
  app.run("tnSel(0)"); draw(app, 3); draw(app, 1); draw(app, 2);
  assert.ok(app.main().includes(">wǒ<") && app.main().includes(">chá<"));
  app.run("wxNext()");
  /* frase 3: un carattere sbagliato, poi «Termina ora» durante i toni senza toni disegnati */
  app.run("$('#padtxt').value='他是学土';padCheck();wxNext();wxEnd()");
  h = app.main();
  assert.ok(h.includes("Confronto finale · 1 su 3 frasi fatte corrette"), "frase 1 errata per i toni, 2 corretta, 3 errata per un carattere");
  assert.ok(h.includes("nǐ hǎo") && h.includes('<span class=wx-no>hào</span>') && h.includes("toni 1/2") && h.includes("toni 3/3") && h.includes("caratteri e toni sono giusti"), "toni giusti e disegnati nel confronto");
  const L = app.run("D.log");
  assert.deepEqual(L.filter(l => l.k == "c").map(l => [l.id, l.zh, l.ok]), [["w:w1:1", "你", 1], ["w:w1:1", "好", 1], ["w:w1:2", "我", 1], ["w:w1:2", "喝", 1], ["w:w1:2", "茶", 1], ["w:w1:3", "他", 1], ["w:w1:3", "是", 1], ["w:w1:3", "学", 1], ["w:w1:3", "生", 0]]);
  assert.deepEqual(L.filter(l => l.k == "t").map(l => [l.id, l.zh, l.sy, l.e, l.g, l.ok, l.m, l.x]),
    [["w:w1:1", "你", "ni", 3, 3, 1, "solo", "frasi"], ["w:w1:1", "好", "hao", 3, 4, 0, "solo", "frasi"], ["w:w1:2", "我", "wo", 3, 3, 1, "lettere", "frasi"], ["w:w1:2", "喝", "he", 1, 1, 1, "lettere", "frasi"], ["w:w1:2", "茶", "cha", 2, 2, 1, "lettere", "frasi"]]);
  assert.equal(new Set(L.map(l => l.t)).size, L.length, "momenti tutti diversi: la sincronizzazione non unisce le voci");
  assert.deepEqual(Object.keys(L.find(l => l.k == "t")).sort(), ["e", "g", "id", "k", "m", "ms", "ok", "sy", "t", "x", "zh"], "voce dei toni con il formato della Fase A");
  assert.equal(JSON.stringify(app.run("D.srs")), srs0, "D.srs non cambia");
  app.run("wxSave()");
  const r = app.run("D.writes[0].runs[0]");
  assert.deepEqual([r.ok, r.n, r.items.map(x => [x.ok, x.tok, x.tn].join("/"))], [1, 3, ["0/1/2", "1/3/3", "0//"]]);
  /* Statistiche «Toni» con i dati veri dell'esercizio */
  app.run("go('stats')");
  assert.ok(app.main().includes("<b>Toni</b>") && app.main().includes("<b>5</b>tentativi") && app.main().includes("<b>80%</b>giusti"), "4 toni giusti su 5");
});

test("interrompere l'esercizio non scrive nulla nel registro", async () => {
  const app = makeApp({ now: NOW, data: deck({ wrPanel: true }) });
  app.run("askDlg=async()=>true;go('wr');wxStart(D.writes[0].text,'py','w1');$('#padtxt').value='你好';padCheck();wxNext()");
  draw(app, 3);
  await app.run("wxStop()");
  assert.deepEqual([app.run("WX"), app.run("TN"), app.run("D.log").length], [null, null, 0]);
});

test("migrazione da v17 alla versione attuale: backup completo, nessun dato cambia", () => {
  const d = deck({ wrPanel: true }, { schemaVersion: 17, log: [{ k: "t", t: NOW - DAY, id: "a", zh: "你", sy: "ni", e: 3, g: 3, ok: 1, m: "solo", x: "carte", ms: 2000 }] });
  const before = JSON.parse(JSON.stringify(d));
  const app = makeApp({ now: NOW, data: d });
  const bk = Object.keys(app.store).filter(k => k.startsWith("hanzisrs.backup-v" + app.run("SCHEMA") + "-"));
  assert.equal(bk.length, 1);
  assert.deepEqual(JSON.parse(app.store.getItem(bk[0])), before);
  const D = app.run("D");
  assert.equal(D.schemaVersion, app.run("SCHEMA"));
  assert.deepEqual(JSON.parse(JSON.stringify([D.cards, D.srs, D.log, D.writes])), [before.cards, before.srs, before.log, before.writes]);
});
