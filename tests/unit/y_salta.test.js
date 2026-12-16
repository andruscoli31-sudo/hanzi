/* «Salta per ora» (ripasso classico, scrittura obbligatoria, Ripasso infinito, Scrittura: parole e frasi) e
   «Richiedi il pinyin negli esercizi di produzione» (carte Ascolto, Scrittura «testo da pinyin»); migrazione v22 → v23 */
const test = require("node:test"), assert = require("node:assert");
const { makeApp: mk0, card, st, data, DAY } = require("../harness");
/* voce cinese finta: le carte Ascolto sono attive solo con una voce */
const makeApp = o => mk0(Object.assign({ voices: [{ lang: "zh-CN" }] }, o));
const NOW = Date.UTC(2026, 11, 16, 12);
const J = x => JSON.parse(JSON.stringify(x));
const SKO = ["recognition", "production", "pinyin", "listening"];

/* Tre parole da ripassare (riconoscimento scaduto) */
function deck(set = {}, extra = {}) {
  const C = [card({ id: "a", zh: "水", py: "shuǐ", it: "acqua" }), card({ id: "b", zh: "茶", py: "chá", it: "tè" }), card({ id: "c", zh: "你好", py: "nǐ hǎo", it: "ciao" })];
  const S = { a: st(NOW - 20 * DAY, NOW - 5 * DAY, NOW - DAY, { D: 8, lapses: 2 }), b: st(NOW - 20 * DAY, NOW - 5 * DAY, NOW - 2 * DAY), c: st(NOW - 20 * DAY, NOW - 5 * DAY, NOW - 3 * DAY) };
  return data(C, S, Object.assign({ schemaVersion: 23, log: [], set: Object.assign({ hskAuto: false, skills: ["recognition"], skillOrder: SKO, newPerDay: 0 }, set) }, extra));
}
const ids = a => J(a.run("queue().map(x=>x.c.id)"));

test("ripasso classico: la carta saltata esce dalla sessione, nessun effetto su FSRS, torna il giorno dopo", () => {
  const a = makeApp({ now: NOW, data: deck() });
  a.run("V='home';REV=1;render()");
  const first = ids(a)[0], srs = J(a.run("D.srs"));
  assert.match(a.main(), /onclick="skipCard\(\)">⏭ Salta per ora/);
  a.run("skipCard()");
  const ev = J(a.run("D.log.at(-1)"));
  assert.deepEqual({ k: ev.k, id: ev.id, sk: ev.sk, x: ev.x }, { k: "p", id: first, sk: "recognition", x: "ripasso" });
  assert.equal(ids(a).includes(first), false, "non torna nella sessione");
  assert.equal(ids(a).length, 2);
  assert.deepEqual(J(a.run("D.srs")), srs, "FSRS invariato");
  assert.doesNotMatch(a.main(), new RegExp(`data-word="${first}"`));
  /* stesso giorno, dopo un riavvio: resta fuori */
  const b = makeApp({ now: NOW + 3600e3, data: JSON.parse(a.store.getItem("hanzisrs.v1")) });
  assert.equal(ids(b).includes(first), false);
  /* giorno dopo: torna */
  b.setNow(NOW + DAY);
  assert.equal(ids(b).includes(first), true, "torna il giorno dopo");
});

test("non è un errore: fuori da risposte, tempo, serie, errori recenti e scheda della parola", () => {
  const a = makeApp({ now: NOW, data: deck() });
  a.run("V='home';REV=1;render();skipCard();skipCard()");
  assert.equal(a.run("D.log.filter(l=>l.k=='p').length"), 2);
  assert.equal(a.run("streak()"), 0, "saltare non fa una serie");
  assert.deepEqual(J(a.run("recentErr(14)")), {}, "nessun errore");
  a.run("V='stats';ST.r='30';render()");
  const h = a.main();
  assert.match(h, /risposte nel periodo: 0/);
  assert.match(h, /Tempo totale di studio: 0 min/);
  assert.match(h, /aria-label="2 saltate per ora: apri/, "casella «saltate per ora»");
  a.run("sheetOpen('a')");
  assert.doesNotMatch(a.run("$('#shb').innerHTML") || "", /Salta/);
});

test("Statistiche: elenco delle parole saltate con la data", () => {
  const a = makeApp({ now: NOW, data: deck() });
  a.run("V='home';REV=1;render();skipCard()");
  a.setNow(NOW + DAY);
  a.run("V='home';REV=1;render();skipCard()");
  a.run("V='stats';ST.r='30';dlOpen('sa')");
  const R = J(a.run("(()=>{const[s,e]=stRange();return dlRows('sa',s,e,Date.now()).map(r=>({id:r.c.id,days:r.days}))})()"));
  assert.equal(R.length, 1, "la stessa parola saltata due giorni (torna il giorno dopo ed è di nuovo la prima)");
  assert.equal(R[0].days.length, 2, "due date");
  assert.ok(R[0].days[0] > R[0].days[1], "dalla più recente");
  const h = a.main();
  assert.match(h, /Saltate per ora · 1 vocabolo/);
  assert.match(h, /Periodo: Mese/);
  assert.match(h, /<small class=mu>\d{1,2} \w+/, "data accanto alla parola");
});

test("scrittura obbligatoria: il salto è registrato come «obbligatoria», la carta esce", () => {
  const a = makeApp({ now: NOW, data: deck({ rvWrite: true }) });
  a.run("V='home';REV=1;render()");
  const first = ids(a)[0];
  assert.ok(a.run("!!TN&&TN.ob"), "pannello aperto dalla scrittura obbligatoria");
  a.run("skipCard()");
  assert.equal(a.run("D.log.at(-1).x"), "obbligatoria");
  assert.equal(ids(a).includes(first), false);
  assert.equal(a.run("D.log.filter(l=>l.k=='c'||l.k=='t').length"), 0, "nessun carattere o tono registrato");
});

test("Ripasso infinito: la carta saltata esce dal mazzo fino a domani, mai D.srs", () => {
  const a = makeApp({ now: NOW, data: deck() });
  a.run("frOpen();render()");
  const k = a.run("infKey(FRF.cur)"), srs = J(a.run("D.srs"));
  assert.match(a.main(), /onclick="frSkip\(\)">⏭ Salta per ora/);
  a.run("frSkip()");
  assert.equal(a.run("D.log.at(-1).x"), "infinito");
  for (let i = 0; i < 20; i++) { assert.notEqual(a.run("infKey(FRF.cur)"), k); a.run("frAns(3)") }
  a.run("FRF.pool=null;render()");
  assert.equal(a.run(`FRF.pool.cas.some(x=>infKey(x)=='${k}')`), false, "anche ricostruendo il mazzo");
  assert.deepEqual(J(a.run("D.srs")), srs);
  assert.ok(ids(a).includes(k.split(":")[0]), "il ripasso classico non cambia");
  a.setNow(NOW + DAY); a.run("FRF.pool=null;render()");
  assert.equal(a.run(`FRF.pool.cas.some(x=>infKey(x)=='${k}')`), true, "torna il giorno dopo");
});

test("Scrittura: parola saltata nell'esercizio toni (fuori dalle parole da esercitare fino a domani), frase saltata nell'esercizio", () => {
  const a = makeApp({ now: NOW, data: deck({ wrPanel: true }) });
  a.run("V='wr';tnStart('carte')");
  const id = a.run("TN.items[0].id"), n = a.run("TN.items.length");
  assert.match(a.main(), /onclick="tnSkip\(\)">⏭ Salta per ora/);
  a.run("tnSkip()");
  assert.equal(a.run("TN.i"), 1);
  assert.deepEqual(J(a.run("(({k,id,x})=>({k,id,x}))(D.log.at(-1))")), { k: "p", id, x: "carte" });
  assert.equal(J(a.run("wrPick().map(x=>x.c.id)")).includes(id), false);
  assert.equal(a.run("tnItems('carte').length"), n - 1);
  /* frasi: la frase saltata non conta nel punteggio e nel risultato salvato */
  const txt = "TITOLO: t\nTESTO:\n1. 我喝水。\n2. 你好。\nPINYIN:\n1. wǒ hē shuǐ.\n2. nǐ hǎo.\nTRADUZIONE:\n1. bevo acqua\n2. ciao";
  a.run(`TN=null;wxStart(${JSON.stringify(txt)},"py")`);
  assert.match(a.main(), /onclick="wxSkip\(\)">⏭ Salta per ora/);
  a.run("wxSkip()");
  assert.equal(a.run("D.log.at(-1).x"), "frasi");
  a.run("PAD.res=[{ch:'你好',typed:'你好',v:'ok'}];wxNext()");
  if (a.run("!!TN")) a.run("TN.letters='ni hao';wxNext()");
  assert.equal(a.run("WX.end"), 1);
  const h = a.main();
  assert.match(h, /Confronto finale · 0 su 1 frase fatta corretta/, "toni non disegnati: errata, ma è l'unica fatta");
  assert.match(h, /Saltate: 1/);
  assert.match(h, /⏭ saltata/);
  a.run("wxSave()");
  const run = J(a.run("D.writes[0].runs[0]"));
  assert.equal(run.n, 1, "solo la frase fatta");
  assert.equal(a.run("D.log.filter(l=>l.k=='c').map(l=>l.zh).join('')"), "你好", "nessun carattere della frase saltata");
});

test("pinyin richiesto, spento di default: il ripasso è come prima", () => {
  const d = deck({ skills: ["recognition", "listening"] }, {});
  d.srs["a:listening"] = st(NOW - 9 * DAY, NOW - 4 * DAY, NOW - 1000);
  const a = makeApp({ now: NOW, data: d });
  assert.equal(a.run("D.set.pyReq"), 0);
  assert.deepEqual(J(a.run("D.set.pyReqT")), ["listening", "pinyin"], "di default tutti i tipi insieme");
  a.run("V='home';REV=1;render()");
  for (let i = 0; i < 5 && a.run("CURSK") != "listening"; i++) a.run("skipCard()");
  assert.equal(a.run("CURSK"), "listening");
  assert.equal(a.run("!!TN"), false, "pannello chiuso");
});

test("pinyin richiesto: carta Ascolto con il pannello aperto da solo, prima il carattere poi lettere e toni", () => {
  const d = deck({ skills: ["recognition", "listening"], pyReq: true });
  d.srs["a:listening"] = st(NOW - 9 * DAY, NOW - 4 * DAY, NOW - 1000);
  const a = makeApp({ now: NOW, data: d });
  a.run("V='home';REV=1;render()");
  for (let i = 0; i < 5 && a.run("CURSK") != "listening"; i++) a.run("skipCard()");
  assert.ok(a.run("!!TN&&TN.rv"), "si apre da solo");
  assert.equal(a.run("TN.step"), "ch", "prima il carattere");
  assert.equal(a.run("TN.lock"), "lettere");
  assert.match(a.main(), /pinyin richiesto/);
  a.run("PAD.kb=1;PAD.txt='水';rvVerify()");
  assert.equal(a.run("TN.step"), "tn");
  assert.equal(a.run("tnM()"), "lettere", "lettere obbligatorie");
  assert.match(a.main(), /id=tnin/, "tastiera aperta per le lettere");
  /* l'interruttore lo chiude solo per questa carta, rvDraw non cambia */
  a.run("rvToggle()");
  assert.equal(a.run("!!TN"), false);
  assert.equal(a.run("D.set.rvDraw"), 0);
  /* Ripasso infinito: vale anche lì */
  const b = makeApp({ now: NOW, data: J(d) });
  b.run("FRF.sk='listening';frOpen();render()");
  assert.equal(b.run("FRF.cur.sk"), "listening");
  assert.ok(b.run("!!TN&&TN.rv&&TN.lock=='lettere'"));
  /* solo per il tipo scelto */
  const c = makeApp({ now: NOW, data: J(d) });
  c.run("setVal('pyReqT',['pinyin']);FRF.sk='listening';frOpen();render()");
  assert.equal(c.run("!!TN"), false, "Ascolto non scelto: pannello chiuso");
});

test("pinyin richiesto nella Scrittura «testo da pinyin»: toni dopo i caratteri anche col pannello spento, lettere obbligatorie", () => {
  const txt = "TITOLO: t\nTESTO:\n1. 我喝水。\nPINYIN:\n1. wǒ hē shuǐ.\nTRADUZIONE:\n1. bevo acqua";
  const a = makeApp({ now: NOW, data: deck() });
  a.run(`V='wr';wxStart(${JSON.stringify(txt)},"py")`);
  assert.equal(a.run("WX.tn"), 0, "spento: solo i caratteri");
  const b = makeApp({ now: NOW, data: deck({ pyReq: true }) });
  b.run(`V='wr';wxStart(${JSON.stringify(txt)},"py")`);
  assert.equal(b.run("WX.tn"), 1);
  b.run("PAD.res=[{ch:'我喝水',typed:'我喝水',v:'ok'}];wxNext()");
  assert.ok(b.run("!!TN&&TN.wx"));
  assert.equal(b.run("tnM()"), "lettere");
  /* traduzione (sorgente italiana): non cambia */
  const c = makeApp({ now: NOW, data: deck({ pyReq: true }) });
  c.run(`V='wr';wxStart(${JSON.stringify(txt)},"it")`);
  assert.equal(c.run("WX.tn"), 0);
  /* solo Ascolto scelto: la Scrittura non cambia */
  const e = makeApp({ now: NOW, data: deck({ pyReq: true, pyReqT: ["listening"] }) });
  e.run(`V='wr';wxStart(${JSON.stringify(txt)},"py")`);
  assert.equal(e.run("WX.tn"), 0);
});

test("migrazione v22 → v23: backup prima, impostazioni nuove ai valori di default, nessun dato cambia", () => {
  const d = deck({}, { schemaVersion: 22, log: [{ t: NOW - DAY, id: "a", k: "s", g: 3, ok: 1, sk: "recognition", ms: 1000 }] });
  delete d.set.pyReq; delete d.set.pyReqT;
  const before = J(d), app = makeApp({ now: NOW, data: J(d) }), D = app.run("D"), S = app.run("SCHEMA");
  assert.equal(S, 23);
  const bk = Object.keys(app.store).filter(k => k.startsWith("hanzisrs.backup-v23-"));
  assert.equal(bk.length, 1);
  assert.deepEqual(JSON.parse(app.store.getItem(bk[0])), before);
  assert.equal(D.set.pyReq, false);
  assert.deepEqual(J(D.set.pyReqT), ["listening", "pinyin"]);
  assert.equal(D.schemaVersion, 23);
  assert.deepEqual(J([D.srs, D.log]), [before.srs, before.log]);
});
