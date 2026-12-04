/* Blocco C: sincronizzazione per elemento */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 3, 10), USER = { user: { id: "u1", email: "a@b.c" } };
const app0 = () => makeApp({ now: NOW, data: data([]) });
const ids = a => a.map(x => x.id).sort().join(",");

test("fusione di due archivi divergenti: elementi diversi, stessa modifica concorrente, cancellazione, registro in comune", () => {
  const app = app0();
  const base = () => ({ schemaVersion: 10, cards: [{ id: "a", zh: "爱", it: "amore" }, { id: "b", zh: "八", it: "otto" }, { id: "c", zh: "茶", it: "tè" }, { id: "e", zh: "饿", it: "fame" }],
    srs: { a: st(1, 1, 5), b: st(1, 1, 5) }, log: [{ t: 1, id: "a", sk: "recognition", g: 3 }, { t: 2, id: "b", sk: "recognition", g: 3 }], sents: [], notes: [], dict: [], del: {}, set: { newPerDay: 10 }, setU: 0 });
  const L = base(), R = base();
  L.cards[0] = { id: "a", zh: "爱", it: "amare", u: 10 };                 /* L modifica a */
  L.cards = L.cards.filter(c => c.id != "c"); L.del["card:c"] = 12;        /* L cancella c */
  L.notes.push({ id: "n1", text: "nota di L", ts: 5, u: 5 });
  L.log.push({ t: 3, id: "a", sk: "production", g: 1 });
  L.updatedAt = 100;
  R.cards[1] = { id: "b", zh: "八", it: "il numero otto", u: 11 };        /* R modifica b */
  R.cards[0] = { id: "a", zh: "爱", it: "amore (vecchio)", u: 4 };         /* R modifica a prima di L */
  R.cards[3] = { id: "e", zh: "饿", it: "avere fame", u: 30 };             /* concorrente su e: R più recente */
  L.cards[2] = { id: "e", zh: "饿", it: "affamato", u: 20 };
  R.cards.push({ id: "d", zh: "大", it: "grande", u: 8 });
  R.srs.b = st(1, 50, 90, { u: 50 });
  R.log.push({ t: 2, id: "b", sk: "recognition", g: 3 }, { t: 4, id: "d", sk: "recognition", g: 3 });
  R.updatedAt = 90; R.set = { newPerDay: 25 }; R.setU = 60;
  const M = app.run(`mergeData(${JSON.stringify(L)},${JSON.stringify(R)})`);
  const by = Object.fromEntries(M.cards.map(c => [c.id, c.it]));
  assert.deepEqual(by, { a: "amare", b: "il numero otto", e: "avere fame", d: "grande" });
  assert.equal(M.srs.b.last, 50);
  assert.deepEqual(M.log.map(l => l.t), [1, 2, 3, 4], "registro unito senza doppioni");
  assert.equal(M.notes.length, 1);
  assert.equal(M.del["card:c"], 12);
  assert.equal(M.set.newPerDay, 25, "impostazioni: vince la modifica più recente");
  /* la fusione non modifica gli archivi di partenza; è simmetrica sul contenuto */
  const M2 = app.run(`mergeData(${JSON.stringify(R)},${JSON.stringify(L)})`);
  assert.equal(ids(M2.cards), ids(M.cards));
  /* una modifica successiva alla cancellazione riporta l'elemento */
  R.cards[2] = { id: "c", zh: "茶", it: "tè verde", u: 15 };
  const M3 = app.run(`mergeData(${JSON.stringify(L)},${JSON.stringify(R)})`);
  assert.ok(M3.cards.some(c => c.id == "c"));
});

test("save() segna u sugli elementi cambiati e lascia lapidi per quelli cancellati", () => {
  const a = card(), b = card(), old = NOW - 3 * DAY;
  const app = makeApp({ now: NOW, data: data([a, b], { [a.id]: st(old, old, NOW + DAY), [b.id + ":production"]: st(old, old, NOW + DAY) }) });
  app.setNow(NOW + 1000);
  app.run(`D.cards[0].it="nuova traduzione";save()`);
  assert.equal(app.D().cards[0].u, NOW + 1000);
  assert.equal(app.D().cards[1].u, undefined, "carta non toccata: nessun u");
  app.setNow(NOW + 2000);
  app.run(`delCard(${JSON.stringify(b.id)});save()`);
  assert.equal(app.D().del["card:" + b.id], NOW + 2000);
  assert.equal(app.D().del["srs:" + b.id + ":production"], NOW + 2000);
  app.setNow(NOW + 3000); app.run("setVal('newPerDay',12)");
  assert.equal(app.D().setU, NOW + 3000);
});

test("due dispositivi: modifiche diverse si uniscono, le cancellazioni non riappaiono, il registro si unisce", async () => {
  const srv = { row: null, session: USER };
  const cs = [card({ id: "k1" }), card({ id: "k2" }), card({ id: "k3" })], old = NOW - 3 * DAY;
  const S = { k1: st(old, old, NOW - 1), k2: st(old, old, NOW - 1), k3: st(old, old, NOW - 1) };
  const A = makeApp({ now: NOW, server: srv, data: data(cs, S, { schemaVersion: 10 }) });
  await A.idle();
  assert.equal(srv.writes, 1, "primo invio di A");
  const B = makeApp({ now: NOW + 1000, server: srv, data: data([], {}, { schemaVersion: 10 }) });
  await B.idle();
  assert.equal(B.D().cards.length, 3, "B riceve l'archivio");
  /* A: modifica k1 e cancella k3. B: ripassa k2 e aggiunge una nota */
  A.setNow(NOW + 5000); A.run(`D.cards[0].it="modificata su A";delCard("k3");save()`);
  B.setNow(NOW + 6000); B.run(`REV=1;go('home')`);
  const seen = B.run("cur.id"); B.run("ans(3)"); B.run(`noteAdd("nota su B")`);
  await A.run("sync()"); await A.idle();
  await B.run("sync()"); await B.idle();
  await A.run("sync()"); await A.idle();
  const a = A.D(), b = B.D();
  assert.equal(ids(a.cards), "k1,k2"); assert.equal(ids(b.cards), "k1,k2", "k3 cancellata anche su B");
  assert.equal(b.cards.find(c => c.id == "k1").it, "modificata su A");
  assert.equal(a.log.length, 1); assert.equal(a.log[0].id, seen);
  assert.equal(a.srs[seen].last, NOW + 6000, "il ripasso di B arriva su A");
  assert.equal(a.notes[0].text, "nota su B");
  assert.equal(JSON.stringify(a.srs), JSON.stringify(b.srs));
  assert.equal(A.store["hanzisrs.v1"] && JSON.parse(A.store["hanzisrs.v1"]).cards.length, 2, "unione salvata in locale");
});

test("errore di rete: nessuna scrittura, messaggio chiaro", async () => {
  const srv = { row: null, session: USER, fail: true };
  const app = makeApp({ now: NOW, server: srv, data: data([card()], {}, { schemaVersion: 10 }) });
  await app.idle();
  const before = app.store["hanzisrs.v1"];
  await app.run("sync()");
  assert.equal(app.store["hanzisrs.v1"], before);
  assert.match(app.run("SYN"), /nessun dato modificato/);
  assert.equal(srv.row, null);
});

test("backup locale prima della prima fusione (una sola volta)", async () => {
  const srv = { row: { payload: data([card({ id: "r1" })], {}, { schemaVersion: 10, updatedAt: NOW - DAY }) }, session: USER };
  const app = makeApp({ now: NOW, server: srv, data: data([card({ id: "l1" })], {}, { schemaVersion: 10 }) });
  await app.idle();
  const bk = Object.keys(app.store).filter(k => k.startsWith("hanzisrs.backup-sync-"));
  assert.equal(bk.length, 1);
  assert.deepEqual(JSON.parse(app.store[bk[0]]).cards.map(c => c.id), ["l1"], "il backup è l'archivio locale prima della fusione");
  assert.equal(ids(app.D().cards), "l1,r1");
  await app.run("sync()"); await app.idle();
  assert.equal(Object.keys(app.store).filter(k => k.startsWith("hanzisrs.backup-sync-")).length, 1);
});

test("dati remoti di una versione più nuova dell'app: nessuna fusione, nessuna scrittura", async () => {
  const srv = { row: { payload: data([card()], {}, { schemaVersion: 99 }) }, session: USER };
  const app = makeApp({ now: NOW, server: srv, data: data([card({ id: "x" })], {}, { schemaVersion: 10 }) });
  await app.idle();
  assert.equal(srv.writes || 0, 0);
  assert.equal(ids(app.D().cards), "x");
  assert.match(app.run("SYN"), /versione più nuova/);
});

test("carte del dizionario create su due dispositivi: dopo la fusione una sola carta per voce, quella con i progressi", () => {
  const x = { id: "v1", zh: "学校", py: "xuéxiào", it: "scuola", cat: "Vocaboli" }, old = NOW - 3 * DAY;
  const app = makeApp({ now: NOW, data: data([{ id: "p1", src: "percorso", dictId: "v1", zh: "学校", py: "", it: "", cats: ["Vocaboli"], tags: [], ex: "" }, { id: "p2", src: "percorso", dictId: "v1", zh: "学校", py: "", it: "", cats: ["Vocaboli"], tags: [], ex: "" }], { p2: st(old, old, NOW + DAY) }, { schemaVersion: 10, dict: [x] }) });
  assert.deepEqual(app.D().cards.map(c => c.id), ["p2"]);
  const n = makeApp({ now: NOW, data: data([], {}, { schemaVersion: 10, dict: [{ id: "v2", zh: "老师", py: "lǎoshī", it: "insegnante", cat: "Vocaboli" }] }) });
  assert.deepEqual(n.D().cards.map(c => c.id), ["d_v2"], "id uguale su ogni dispositivo");
});

test("promemoria del backup in Impostazioni", () => {
  const app = makeApp({ now: NOW, data: data([card()]) });
  assert.match(app.run("bkBox()"), /Nessun backup scaricato/);
  app.run("expJson()");
  app.setNow(NOW + 20 * DAY);
  assert.match(app.run("bkBox()"), /20 giorni fa/);
});
