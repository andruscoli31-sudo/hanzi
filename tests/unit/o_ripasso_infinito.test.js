/* Ripasso infinito (sostituisce il Ripasso illimitato): mazzo separato, ciclo di priorità, risposte nel registro
   come k:"i" (Statistiche a parte), nessuna modifica a D.srs né alla coda del ripasso classico */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 15, 18), ZH = [{ lang: "zh-CN" }];
const old = NOW - 30 * DAY, fut = NOW + 5 * DAY;

function deck() {
  /* a: difficoltà 9; b: errore recente; c: facile visto da poco; d: facile visto da tanto; e: mai studiata */
  const cards = ["a", "b", "c", "d", "e"].map(id => card({ id, zh: id.toUpperCase() + "字" }));
  const srs = {
    a: st(old, NOW - 2 * DAY, fut, { D: 9 }), b: st(old, NOW - 2 * DAY, fut, { D: 4 }),
    c: st(old, NOW - DAY, fut, { D: 3 }), d: st(old, NOW - 20 * DAY, fut, { D: 3 })
  };
  const log = [{ k: "s", t: NOW - 3 * DAY, id: "b", sk: "recognition", g: 1, ok: 0, ms: 2000 }];
  return data(cards, srs, { schemaVersion: 14, log, set: { skills: ["recognition"], hskAuto: false } });
}

test("le risposte del Ripasso infinito non cambiano D.srs né la coda; vanno nel registro come k:\"i\"", () => {
  const app = makeApp({ now: NOW, voices: ZH, data: deck() });
  const srs0 = JSON.stringify(app.run("D.srs")), q0 = app.run("JSON.stringify(queue().map(x=>x.c.id+'|'+x.sk))");
  app.run("frOpen()");
  for (const g of [1, 4, 3, 2, 1, 3]) app.run(`frAns(${g})`);
  assert.equal(JSON.stringify(app.run("D.srs")), srs0, "stabilità, difficoltà e scadenze invariate");
  assert.equal(app.run("JSON.stringify(queue().map(x=>x.c.id+'|'+x.sk))"), q0, "coda del ripasso classico invariata");
  const I = app.run("D.log.filter(l=>l.k=='i')");
  assert.equal(I.length, 6);
  assert.deepEqual(I.map(l => [l.g, l.ok]), [[1, 0], [4, 1], [3, 1], [2, 0], [1, 0], [3, 1]]);
  assert.ok(I.every(l => l.sk == "recognition" && typeof l.ms == "number" && l.ms >= 0));
  assert.equal(app.run("D.log.filter(l=>l.k=='s').length"), 1, "nessuna risposta classica aggiunta");
  assert.equal(JSON.parse(app.store.getItem("hanzisrs.v1")).log.length, 7, "salvate");
});

test("ciclo di priorità: gruppi e ordine documentati", () => {
  const app = makeApp({ now: NOW, voices: ZH, data: deck() });
  app.run("Math.random=()=>0;frOpen();render()");
  const P = app.run("JSON.stringify({dif:FRF.pool.dif.map(x=>x.c.id),vec:FRF.pool.vec.map(x=>x.c.id),err:FRF.pool.err.map(x=>x.c.id),cas:FRF.pool.cas.length})");
  assert.deepEqual(JSON.parse(P), { dif: ["a", "b"], vec: ["d", "c"], err: ["b"], cas: 5 }, "difficili per punteggio (a: 9; b: 4+2), vecchie dalla meno recente");
  assert.deepEqual([...app.run("INF_CYCLE")], ["dif", "dif", "vec", "err", "dif", "cas"]);
  const seq = [];
  for (let i = 0; i < 12; i++) { seq.push(app.run("FRF.cur.g+':'+FRF.cur.c.id")); app.run("frAns(3)") }
  assert.deepEqual(seq.slice(0, 3), ["dif:a", "dif:b", "vec:d"], "si parte dalle più difficili");
  for (let i = 1; i < seq.length; i++) assert.notEqual(seq[i].split(":")[1], seq[i - 1].split(":")[1], "mai la stessa parola due volte di fila: " + seq.join(" "));
  assert.ok(new Set(seq.map(x => x.split(":")[0])).size >= 3, "tipi alternati: " + seq.join(" "));
  assert.ok(seq.some(x => x.endsWith(":e")), "anche le parole mai studiate passano dal gruppo «a caso»: " + seq.join(" "));
});

test("mazzo senza limiti: continua oltre la dimensione del mazzo; filtri per categoria e versione", () => {
  const a = card({ id: "x", cats: ["luoghi"] }), b = card({ id: "y", cats: ["cibo"] });
  const app = makeApp({ now: NOW, voices: ZH, data: data([a, b], {}, { schemaVersion: 14, set: { hskAuto: false } }) });
  app.run("frOpen();render()");
  for (let i = 0; i < 30; i++) app.run("frAns(4)");
  assert.equal(app.run("D.log.filter(l=>l.k=='i').length"), 30);
  assert.ok(app.run("!!FRF.cur"));
  app.run("FRF.cats=['luoghi'];FRF.sk='all';FRF.pool=null;render()");
  assert.ok(app.run("FRF.pool.cas.every(x=>x.c.id=='x')"));
  assert.equal(app.run("FRF.pool.cas.length"), app.run("activeSkills().length"), "una parola × versioni attive");
  app.run("frSet('sk','production')");
  assert.ok(app.run("FRF.pool.cas.every(x=>x.sk=='production')"));
  app.run("FRF.cats=['nessuna'];FRF.pool=null;render()");
  assert.match(app.main(), /Nessuna carta con questi filtri/);
});

test("tocco e tastiera: la carta si gira sempre; i tasti valutano solo nel Ripasso infinito aperto", () => {
  const app = makeApp({ now: NOW, voices: ZH, data: deck() });
  app.run("frOpen();render()");
  assert.equal(app.run("FRF.back"), 0);
  app.run("frFlip()"); assert.equal(app.run("FRF.back"), 1);
  app.run("frFlip()"); assert.equal(app.run("FRF.back"), 0, "girare di nuovo torna al fronte");
  assert.match(app.main(), /Tocca la carta per girarla/);
  assert.match(app.main(), /<button class="g1" onclick=frAns\(1\)>Non la so<\/button>/);
  app.run("V='home';frAns(3)");
  assert.equal(app.run("D.log.filter(l=>l.k=='i').length"), 0, "fuori dal Ripasso infinito nessuna risposta");
});

test("Statistiche: sezione «Ripasso infinito» separata; i numeri delle flashcard non cambiano", () => {
  const app = makeApp({ now: NOW, voices: ZH, data: deck() });
  app.run("ST.v='g';go('stats')");
  const before = app.main();
  assert.doesNotMatch(before, /<b>Ripasso infinito<\/b>/, "nessuna sezione senza risposte (niente dati inventati)");
  app.run("frOpen()"); app.run("frAns(1)"); app.run("frAns(3)"); app.run("frAns(4)");
  app.run("go('stats')");
  const h = app.main();
  assert.match(h, /<b>Ripasso infinito<\/b>/);
  assert.match(h, /<div><b>3<\/b>risposte<\/div><div><b>67%<\/b>giuste<\/div>/);
  const srsPart = x => x.match(/<b>([^<]*)<\/b>corrette SRS/)[1];
  assert.equal(srsPart(h), srsPart(before), "«corrette SRS» conta solo il ripasso classico");
});

test("migrazione da v13 (prima del Ripasso infinito) alla versione attuale: backup, nessun dato cambia", () => {
  const d = deck(); d.schemaVersion = 13;
  const app = makeApp({ now: NOW, voices: ZH, data: JSON.parse(JSON.stringify(d)) });
  const S = app.run("SCHEMA"), bk = Object.keys(app.store).filter(k => k.startsWith("hanzisrs.backup-v" + S + "-"));
  assert.equal(bk.length, 1);
  assert.equal(JSON.stringify(JSON.parse(app.store[bk[0]]).srs), JSON.stringify(d.srs));
  assert.equal(app.run("D.schemaVersion"), S);
  assert.equal(JSON.stringify(app.run("D.srs")), JSON.stringify(d.srs));
  assert.equal(JSON.stringify(app.run("D.log")), JSON.stringify(d.log));
});
