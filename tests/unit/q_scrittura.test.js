/* Sezione Scrittura (Fase 1 di 3): selezione delle parole deboli, messaggio per l'AI, archivio dei testi
   (salvataggio, riapertura, eliminazione), CSV, sincronizzazione, migrazione v14 → v15 con backup */
const test = require("node:test"), assert = require("node:assert");
const fs = require("fs"), path = require("path");
const { makeApp, card, st, data, DAY, ROOT } = require("../harness");
const HSKJS = fs.readFileSync(path.join(ROOT, "vendor", "hsk30.js"), "utf8");
const NOW = Date.UTC(2026, 11, 15, 18), old = NOW - 60 * DAY, far = NOW + 30 * DAY;
/* livello HSK di una parola, letto dalla lista vera */
const LV = new Map(); new Function("window", HSKJS)(globalThis.__h = {}); globalThis.__h.HSK30.split("\n").forEach(r => { const [l, zh] = r.split("\t"); if (!LV.has(zh)) LV.set(zh, +l) });

function deck(extra = {}) {
  /* a: difficile (D 9); b: due errori recenti (D 4); c: in ritardo di 10 giorni (D 3); h: in scadenza domani (D 2);
     d: facile e lontana (D 1) → punteggio 0; e: mai studiata; f: stesso carattere di a, meno difficile; g: archiviata */
  const cards = [card({ id: "a", zh: "爱", py: "ài", it: "amare" }), card({ id: "b", zh: "朋友", py: "péngyou", it: "amico" }),
    card({ id: "c", zh: "医生", py: "yīshēng", it: "medico" }), card({ id: "h", zh: "学习", py: "xuéxí", it: "studiare" }),
    card({ id: "d", zh: "我", py: "wǒ", it: "io" }), card({ id: "e", zh: "飞机", py: "fēijī", it: "aereo" }),
    card({ id: "f", zh: "爱", py: "ài", it: "amore" }), card({ id: "g", zh: "猫", py: "māo", it: "gatto", arch: true })];
  const srs = { a: st(old, NOW - 2 * DAY, far, { D: 9 }), b: st(old, NOW - 2 * DAY, far, { D: 4 }), c: st(old, NOW - 20 * DAY, NOW - 10 * DAY, { D: 3 }),
    h: st(old, NOW - 2 * DAY, NOW + DAY, { D: 2 }), d: st(old, NOW - 2 * DAY, far, { D: 1, reps: 9 }), f: st(old, NOW - 2 * DAY, far, { D: 8 }),
    g: st(old, NOW - 2 * DAY, NOW - 5 * DAY, { D: 10 }) };
  const log = [{ k: "s", t: NOW - 3 * DAY, id: "b", sk: "recognition", g: 1, ok: 0, ms: 2000 }, { k: "e", t: NOW - DAY, id: "b", sk: "production", ok: 0, ms: 3000 },
    { k: "s", t: NOW - 30 * DAY, id: "h", sk: "recognition", g: 1, ok: 0, ms: 2000 }];
  return data(cards, srs, Object.assign({ schemaVersion: 15, log, writes: [], set: { skills: ["recognition", "production"], hskAuto: false } }, extra));
}
const withHsk = app => { app.run(HSKJS); app.run("loadHsk()"); return app };

test("selezione: mix pesato di difficoltà, errori recenti e scadenza; niente doppioni, mai studiate, archiviate né punteggio 0", () => {
  const app = makeApp({ now: NOW, data: deck() });
  const P = JSON.parse(app.run("JSON.stringify(wrPick(20).map(x=>[x.c.id,Math.round(x.s*1000)]))"));
  /* a: .45·8/9 = .400 · b: .45·3/9 + .35·2/3 = .383 · c: .45·2/9 + .20·1 = .300 · h: .45·1/9 + .20·.5 = .150 (errore di 30 giorni fa ignorato) */
  assert.deepEqual(P, [["a", 400], ["b", 383], ["c", 300], ["h", 150]]);
  assert.deepEqual(JSON.parse(app.run("JSON.stringify(WR_W)")), { dif: .45, err: .35, due: .2 });
  assert.deepEqual(app.run("wrPick(2).map(x=>x.c.id)").slice(), ["a", "b"], "massimo rispettato");
  assert.equal(app.run("D.set.wrMax"), 20, "20 parole di default");
  assert.equal(app.run("wrPick().length"), 4);
});

test("messaggio: parole con pinyin e traduzione, livello HSK medio, collante entro un livello, formato fisso", () => {
  const app = withHsk(makeApp({ now: NOW, data: deck() }));
  const m = app.run("wrMsg(wrPick(3),'dialogo')");
  for (const l of ["1. 爱 (ài) — amare", "2. 朋友 (péngyou) — amico", "3. 医生 (yīshēng) — medico"]) assert.ok(m.includes(l), l);
  assert.ok(!m.includes("学习 (xuéxí)"), "solo le parole scelte nell'elenco");
  const L = ["爱", "朋友", "医生"].map(z => LV.get(z)), avg = Math.round(10 * L.reduce((a, b) => a + b) / 3) / 10;
  assert.ok(m.includes(`Livello HSK medio di queste parole: ${String(avg).replace(".", ",")} (HSK 3.0; 3 su 3`), m);
  assert.ok(m.includes(`entro il livello HSK ${Math.max(1, Math.ceil(avg))}`));
  assert.ok(m.includes("almeno 2 volte") && m.includes("NON deve contenere soltanto le parole da esercitare"));
  assert.match(m, /collante: .*我/, "parole facili conosciute come collante");
  assert.ok(!/collante: .*(爱|朋友|猫|飞机)/.test(m), "collante senza parole scelte, archiviate o mai studiate");
  assert.ok(m.includes("dialogo naturale tra due persone"));
  for (const h of ["TITOLO:", "TESTO:", "PINYIN:", "TRADUZIONE:", "PAROLE DA ESERCITARE:"]) assert.ok(m.includes("\n" + h), h);
  assert.ok(!/\n\n\n/.test(m));
});

test("messaggio senza lista HSK: livello non disponibile, collante entro HSK 2", () => {
  const app = makeApp({ now: NOW, data: deck() });
  app.run("HSKERR=true");
  const m = app.run("wrMsg(wrPick(3),'testo')");
  assert.ok(m.includes("Livello HSK medio di queste parole: non disponibile.") && m.includes("entro il livello HSK 2"));
});

test("vista: pulsante, parole scelte, anteprima modificabile, nessuna parola studiata", async () => {
  const app = withHsk(makeApp({ now: NOW, data: deck() }));
  app.run("go('wr')");
  assert.ok(app.main().includes("Crea contenuti secondo le mie difficoltà") && !app.main().includes("Parole scelte"));
  await app.run("wrCreate()");
  const h = app.main();
  assert.ok(h.includes("Parole scelte (4)") && h.includes("id=wrmsg") && h.includes("Copia negli appunti"), "selezione e anteprima");
  assert.ok(h.includes("2 errori") && h.includes("in ritardo di 10 giorni"), "motivo della scelta");
  app.run("WR.msg='messaggio cambiato a mano';render()");
  assert.ok(app.main().includes("messaggio cambiato a mano"), "le modifiche restano");
  app.run("wrType('frasi')");
  assert.ok(app.run("WR.msg").includes("10 frasi brevi"), "il tipo rigenera il messaggio");
  const empty = makeApp({ now: NOW, data: data([card({ id: "x" })], {}, { schemaVersion: 15 }) });
  empty.run("go('wr')");
  assert.ok(empty.main().includes("Non hai ancora parole studiate") && !empty.main().includes("Crea contenuti"));
});

test("archivio: si salva solo su richiesta, con data e tipo; si riapre e si elimina; nessuna parola nuova", async () => {
  const app = withHsk(makeApp({ now: NOW, data: deck() }));
  app.run("askDlg=async()=>true;go('wr')");
  await app.run("wrCreate()");
  const n0 = app.run("D.cards.length+D.dict.length");
  app.run("wrSave()");
  assert.equal(app.run("D.writes.length"), 0, "campo vuoto: niente salvato");
  const T = "TITOLO: Al parco\nTESTO:\n我爱我的朋友。我的朋友是医生。\nPINYIN:\nWǒ ài wǒ de péngyou.\nTRADUZIONE:\nAmo il mio amico.";
  app.run(`WR.paste=${JSON.stringify(T)};$('#wrin').value=WR.paste;wrSave()`);
  const w = app.run("D.writes[0]");
  assert.equal(w.title, "Al parco"); assert.equal(w.type, "testo"); assert.equal(w.ts, NOW); assert.equal(w.text, T);
  assert.deepEqual([...w.words], ["爱", "朋友", "医生", "学习"]); assert.ok(w.prompt.includes("TITOLO:"));
  assert.equal(app.run("D.cards.length+D.dict.length"), n0, "nessuna parola nuova");
  assert.equal(JSON.parse(app.store.getItem("hanzisrs.v1")).writes.length, 1, "salvato sul dispositivo");
  assert.equal(app.run("WR.paste"), "", "campo svuotato");
  assert.ok(app.main().includes("Al parco") && app.main().includes("wrOpen("), "in archivio");
  app.run(`wrOpen(${JSON.stringify(w.id)})`);
  assert.ok(app.main().includes("我爱我的朋友") && app.main().includes("Messaggio usato"), "riaperto");
  /* Non salvare: con conferma, il testo incollato sparisce e l'archivio non cambia */
  app.run("wrOpen(null);WR.paste='altro testo'");
  await app.run("wrDiscard()");
  assert.equal(app.run("WR.paste"), ""); assert.equal(app.run("D.writes.length"), 1);
  await app.run(`wrDel(${JSON.stringify(w.id)})`);
  assert.equal(app.run("D.writes.length"), 0);
  assert.ok(app.run(`D.del["write:${w.id}"]`) > 0, "lapide per la sincronizzazione");
});

test("CSV: esportazione e importazione dei testi (andata e ritorno, duplicati, righe scartate)", () => {
  const app = makeApp({ now: NOW, data: deck({ writes: [{ id: "w1", ts: NOW - DAY, type: "dialogo", title: "Al bar, \"caffè\"", text: "A：你好！\nB：你好。", words: ["你好", "咖啡"], prompt: "msg" }] }) });
  const csv = app.run("wrCsv()");
  assert.ok(csv.startsWith("data,tipo,titolo,parole,testo\n"));
  const b = makeApp({ now: NOW, data: deck() });
  b.run("discarded=()=>{}");
  const bad = 'x,testo,senza data,,ciao\n2026-12-01T10:00:00Z,poesia,tipo strano,,testo\n2026-12-01T10:00:00Z,frasi,vuoto,,';
  const r = b.run(`wrImp(${JSON.stringify(csv + "\n" + bad)})`);
  assert.deepEqual({ a: r.a, d: r.d, bad: r.bad }, { a: 1, d: 0, bad: 3 });
  const w = b.run("D.writes[0]");
  assert.deepEqual([w.ts, w.type, w.title, w.text, [...w.words]], [NOW - DAY, "dialogo", "Al bar, \"caffè\"", "A：你好！\nB：你好。", ["你好", "咖啡"]]);
  assert.equal(b.run(`wrImp(${JSON.stringify(csv)}).d`), 1, "duplicato saltato");
  assert.equal(b.run("wrImp('a,b\\n1,2')"), null, "senza colonna testo: rifiutato");
  assert.equal(b.run("D.writes.length"), 1);
});

test("backup e sincronizzazione: i testi viaggiano per elemento come le note", () => {
  const app = makeApp({ now: NOW, data: deck() });
  const w = (id, u, text) => ({ id, ts: NOW, u, type: "testo", title: id, text, words: [], prompt: "" });
  const L = Object.assign(deck(), { updatedAt: NOW, writes: [w("x", NOW, "locale"), w("y", NOW - 9, "vecchio")], del: {} });
  const R = Object.assign(deck(), { updatedAt: NOW - 1, writes: [w("y", NOW - 1, "nuovo"), w("z", NOW - 1, "remoto")], del: { "write:x": NOW + 1 } });
  const M = app.run(`mergeData(${JSON.stringify(L)},${JSON.stringify(R)})`);
  assert.deepEqual(M.writes.map(x => x.id + ":" + x.text).sort(), ["y:nuovo", "z:remoto"], "vince la modifica più recente, la lapide cancella");
  assert.ok(app.run("dataSig({...D,writes:[{id:1}]})") != app.run("dataSig(D)"), "un testo nuovo cambia la firma");
  /* il backup JSON è l'intero D */
  app.run("D.writes.push({id:'k',ts:1,type:'testo',title:'t',text:'x',words:[],prompt:''})");
  let out = ""; app.run("dlFile=(n,t)=>{globalThis.__bk=t}"); app.run("expJson()"); out = app.run("__bk");
  assert.equal(JSON.parse(out).writes[0].id, "k");
});

test("migrazione v14 → v15: backup completo, D.writes vuoto, nessun dato cambia", () => {
  const d = deck(); d.schemaVersion = 14; delete d.writes;
  const app = makeApp({ now: NOW, data: JSON.parse(JSON.stringify(d)) });
  const bk = Object.keys(app.store).filter(k => k.startsWith("hanzisrs.backup-v15-"));
  assert.equal(bk.length, 1);
  assert.equal(JSON.stringify(JSON.parse(app.store[bk[0]]).cards), JSON.stringify(d.cards));
  assert.equal(app.run("D.schemaVersion"), 15);
  assert.deepEqual(app.run("D.writes").length, 0);
  for (const k of ["srs", "log", "cards"]) assert.equal(JSON.stringify(app.run("D." + k)), JSON.stringify(d[k]), k);
  /* archivio remoto di un'app vecchia: portato al formato attuale */
  assert.equal(app.run(`syncRemote(${JSON.stringify(d)}).writes.length`), 0);
});
