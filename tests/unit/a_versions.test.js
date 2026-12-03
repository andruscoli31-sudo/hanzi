/* Blocco A: flashcard a versioni multiple */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 3, 10), ZH = [{ lang: "zh-CN" }];
const q = app => app.run("queue().map(x=>x.c.id+'|'+x.sk)");

test("sblocco ordinato: recognition → production → pinyin → listening", () => {
  const a = card(), b = card(), c = card(), d = card();
  const old = NOW - 3 * DAY, fut = NOW + 5 * DAY;
  const app = makeApp({ now: NOW, voices: ZH, data: data([a, b, c, d], {
    [a.id]: st(old, old, fut),
    [b.id]: st(old, old, fut), [b.id + ":production"]: st(old, old, fut),
    [c.id]: st(old, old, fut), [c.id + ":production"]: st(old, old, fut), [c.id + ":pinyin"]: st(old, old, fut)
  }) });
  const Q = q(app);
  assert.ok(Q.includes(a.id + "|production"), "a: production sbloccata");
  assert.ok(!Q.some(x => x.startsWith(a.id + "|pinyin")), "a: pinyin non ancora");
  assert.ok(Q.includes(b.id + "|pinyin"), "b: pinyin");
  assert.ok(Q.includes(c.id + "|listening"), "c: listening");
  assert.ok(Q.includes(d.id + "|recognition"), "d: parola nuova");
  assert.equal(Q.filter(x => x.startsWith(a.id)).length, 1, "una sola versione nuova per parola");
});

test("listening esclusa senza voce cinese", () => {
  const c = card(), old = NOW - 3 * DAY, fut = NOW + 5 * DAY;
  const S = { [c.id]: st(old, old, fut), [c.id + ":production"]: st(old, old, fut), [c.id + ":pinyin"]: st(old, old, fut) };
  assert.deepEqual(q(makeApp({ now: NOW, voices: [{ lang: "it-IT" }], data: data([c], S) })), []);
  assert.deepEqual(q(makeApp({ now: NOW, voices: ZH, data: data([c], S) })), [c.id + "|listening"]);
});

test("intervallo minimo: mai lo stesso giorno, configurabile", () => {
  const c = card(), fut = NOW + 5 * DAY;
  const today = makeApp({ now: NOW, data: data([c], { [c.id]: st(NOW - 3600e3, NOW - 3600e3, fut) }) });
  assert.deepEqual(q(today), [], "recognition studiata oggi: niente production");
  const yest = makeApp({ now: NOW, data: data([c], { [c.id]: st(NOW - DAY, NOW - DAY, fut) }) });
  assert.deepEqual(q(yest), [c.id + "|production"]);
  const gap2 = makeApp({ now: NOW, data: data([c], { [c.id]: st(NOW - DAY, NOW - DAY, fut) }, { set: { skillGap: 2 } }) });
  assert.deepEqual(q(gap2), [], "con 2 giorni serve aspettare");
  gap2.setNow(NOW + DAY);
  assert.deepEqual(q(gap2), [c.id + "|production"]);
});

test("una versione nuova non entra se un'altra versione della parola è in scadenza oggi", () => {
  const c = card(), old = NOW - 5 * DAY;
  const app = makeApp({ now: NOW, data: data([c], { [c.id]: st(old, old, NOW - 1000) }) });
  assert.deepEqual(q(app), [c.id + "|recognition"]);
});

test("spaziatura: due versioni della stessa parola distano almeno D.set.spacing voci", () => {
  const cs = [], S = {}, old = NOW - 9 * DAY;
  for (let i = 0; i < 8; i++) { const c = card(); cs.push(c); S[c.id] = st(old, old, NOW - 1000 - i); S[c.id + ":production"] = st(old, old, NOW - 2000 - i) }
  const app = makeApp({ now: NOW, data: data(cs, S, { set: { spacing: 4 } }) });
  const ids = app.run("queue().map(x=>x.c.id)");
  assert.equal(ids.length, 16);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < Math.min(ids.length, i + 4); j++) assert.notEqual(ids[i], ids[j], "posizioni " + i + "," + j);
});

test("budget: newPerDay conta le carte-versione", () => {
  const cs = [card(), card(), card()];
  const app = makeApp({ now: NOW, data: data(cs, {}, { set: { newPerDay: 2 }, log: [{ t: NOW - 3600e3, id: "x", k: "s", sk: "production", g: 3, ok: 1, n: 1 }] }) });
  assert.equal(q(app).length, 1);
});

test("valutazione aggiorna solo la versione mostrata; annulla ripristina", () => {
  const c = card(), old = NOW - 3 * DAY, fut = NOW + 5 * DAY;
  const app = makeApp({ now: NOW, data: data([c], { [c.id]: st(old, old, fut) }) });
  app.run("REV=1;go('home')");
  assert.equal(app.run("CURSK"), "production");
  assert.match(app.main(), /data-sk="production"/);
  const before = JSON.stringify(app.D().srs[c.id]);
  app.run("ans(3)");
  const D = app.D();
  assert.equal(JSON.stringify(D.srs[c.id]), before, "recognition invariata");
  assert.equal(D.srs[c.id + ":production"].reps, 1);
  assert.equal(D.log.at(-1).sk, "production");
  assert.equal(D.log.at(-1).n, 1);
  app.run("undo()");
  assert.equal(app.D().srs[c.id + ":production"], undefined, "scheda nuova rimossa");
  assert.equal(app.D().log.length, 0);
});

test("annulla su versione già esistente ripristina lo stato precedente", () => {
  const c = card(), old = NOW - 3 * DAY;
  const app = makeApp({ now: NOW, data: data([c], { [c.id]: st(old, old, NOW - 1) }) });
  app.run("REV=1;go('home');ans(1)");
  assert.notEqual(app.D().srs[c.id].last, old);
  app.run("undo()");
  assert.equal(app.D().srs[c.id].last, old);
  assert.equal(app.D().srs[c.id].reps, 2);
});

test("eliminazione di una parola rimuove tutte le sue schede", () => {
  const c = card(), k = card(), old = NOW - 3 * DAY;
  const app = makeApp({ now: NOW, data: data([c, k], { [c.id]: st(old, old, NOW), [c.id + ":production"]: st(old, old, NOW), [c.id + ":pinyin"]: st(old, old, NOW), [k.id]: st(old, old, NOW) }) });
  app.run(`delCard(${JSON.stringify(c.id)})`);
  const D = app.D();
  assert.deepEqual(Object.keys(D.srs), [k.id]);
  assert.equal(D.cards.length, 1);
});

test("esercizi: errore = Again sulla versione, giusto = solo registro", () => {
  const c = card(), old = NOW - 3 * DAY, fut = NOW + 9 * DAY;
  const app = makeApp({ now: NOW, data: data([c], { [c.id]: st(old, old, fut), [c.id + ":pinyin"]: st(old, old, fut) }) });
  const card0 = `D.cards[0]`;
  app.run(`exResult(${card0},"pinyin",true,100)`);
  assert.equal(app.D().srs[c.id + ":pinyin"].due, fut);
  app.run(`exResult(${card0},"pinyin",false,100)`);
  const p = app.D().srs[c.id + ":pinyin"];
  assert.ok(p.due < fut && p.lg == 1, "Again applicato");
  assert.equal(app.D().srs[c.id].due, fut, "recognition intatta");
  app.run(`exResult(${card0},"listening",false,100)`);
  assert.equal(app.D().srs[c.id + ":listening"], undefined, "nessuna scheda creata");
  assert.equal(app.D().log.filter(l => l.k == "e").length, 3);
});

test("migrazione v4 → v5 di 200 parole senza perdita, con backup", () => {
  const cs = [], S = {}, log = [];
  for (let i = 0; i < 200; i++) {
    const c = card(); cs.push(c);
    if (i % 2 == 0) S[c.id] = st(NOW - 30 * DAY, NOW - i * 3600e3, NOW + i * 3600e3, { reps: 1 + i % 7 });
    if (i % 10 == 0) S[c.id + ":production"] = { reps: 0, lapses: 0, S: 0, D: 5, due: 0, last: 0, first: 0, lg: 0, cons: 0, eerr: 0, promoted: NOW - DAY };
    if (i % 20 == 0) S[c.id + ":production"] = st(NOW - 9 * DAY, NOW - 2 * DAY, NOW + 4 * DAY, { promoted: NOW - 10 * DAY });
    log.push({ t: NOW - i * 1000, id: c.id, k: "s", sk: "recognition", g: 3, ok: 1, n: 0 });
  }
  const old = data(cs, S, { schemaVersion: 4, log, set: { newPerDay: 15, skills: ["recognition", "production"], promo: { errors: 3, window: 5 }, front: "it" } });
  const orig = JSON.parse(JSON.stringify(old));
  const app = makeApp({ now: NOW, data: old });
  const D = JSON.parse(app.run("JSON.stringify(D)"));
  assert.equal(D.schemaVersion, app.run("SCHEMA"));
  assert.equal(D.cards.length, 200);
  assert.equal(D.log.length, 200);
  assert.deepEqual(D.log, orig.log);
  for (const k of Object.keys(orig.srs)) {
    assert.equal(D.srs[k].reps, orig.srs[k].reps, k);
    assert.equal(D.srs[k].due, orig.srs[k].due, k);
    assert.equal(D.srs[k].S, orig.srs[k].S, k);
  }
  assert.equal(Object.keys(D.srs).length, Object.keys(orig.srs).length);
  assert.equal(D.set.newPerDay, 15, "impostazione conservata");
  assert.equal(D.set.promo, undefined);
  assert.equal(D.set.front, undefined);
  assert.deepEqual(D.set.skills, ["recognition", "production", "pinyin", "listening"]);
  const bk = Object.keys(app.store).find(k => /^hanzisrs\.backup-v\d+-/.test(k));
  assert.ok(bk, "backup presente");
  assert.deepEqual(JSON.parse(app.store[bk]), orig, "il backup è il dato originale");
  /* un secondo avvio non migra né crea un altro backup */
  app.run("save()");
  const app2 = makeApp({ now: NOW, storage: Object.assign({}, app.store) });
  assert.equal(Object.keys(app2.store).filter(k => k.startsWith("hanzisrs.backup-")).length, 1);
  assert.equal(app2.D().cards.length, 200);
});

test("migrazione sospesa se il backup non riesce: nessuna modifica salvata", () => {
  const c = card(), S = { [c.id]: st(NOW - DAY, NOW - DAY, NOW + DAY) };
  const old = data([c], S, { schemaVersion: 4, set: { promo: { errors: 3, window: 5 } } });
  const raw = JSON.stringify(old);
  const app = makeApp({ now: NOW, data: old, failBackup: true });
  assert.equal(app.run("D.migrationBlocked"), true);
  app.run("save()");
  assert.equal(app.store["hanzisrs.v1"], raw, "dati originali intatti");
});

test("spaziatura anche rispetto alle carte appena valutate", () => {
  const cs = [], S = {}, old = NOW - 9 * DAY;
  for (let i = 0; i < 3; i++) { const c = card(); cs.push(c); S[c.id] = st(old, old, NOW - 1000 - i); S[c.id + ":production"] = st(old, old, NOW - 5000 - i) }
  const app = makeApp({ now: NOW, data: data(cs, S, { set: { spacing: 2 } }) });
  app.run("REV=1;go('home')");
  const seen = [];
  for (let i = 0; i < 6; i++) { seen.push(app.run("cur.id")); app.run("ans(3)") }
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1], seen.join(" "));
});
