/* Archivio in IndexedDB (schema v20): livello unico di lettura e scrittura (stGet/stSet/stKeys/stRead/dataSave), spostamento
   automatico da localStorage con backup prima, spostamento non riuscito (si resta sui dati di prima), archivio che non si apre
   o vuoto, persistenza e spazio usato nelle Impostazioni. IndexedDB finto in tests/harness.js (fakeIDB). */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 16, 9), K = "hanzisrs.v1", BKV = () => "hanzisrs.backup-v" + makeApp().run("SCHEMA") + "-";
const IMG = "data:image/jpeg;base64," + "A".repeat(200000);

/* Dati di prova come li lascia la versione 19 in localStorage: parole, ripasso, registro, testi, immagine caricata a mano */
function v19() {
  const C = [card({ id: "a", zh: "你好", py: "nǐ hǎo", it: "ciao", img: IMG }), card({ id: "m", zh: "猫", py: "māo", it: "gatto" })];
  for (let i = 0; i < 40; i++) C.push(card({ id: "c" + i }));
  const S = { a: st(NOW - 20 * DAY, NOW - 5 * DAY, NOW + DAY), m: st(NOW - 9 * DAY, NOW - 2 * DAY, NOW - 1000), "m:production": st(NOW - 9 * DAY, NOW - 2 * DAY, NOW + 3 * DAY) };
  const log = [];
  for (let i = 0; i < 300; i++) log.push({ t: NOW - i * 3600e3, k: "s", id: i % 2 ? "a" : "m", sk: "recognition", g: 3, ok: 1 });
  log.push({ t: NOW - 100, k: "t", id: "a", zh: "你", sy: "ni", e: 3, g: 3, ok: 1, m: "solo", x: "ripasso" });
  const writes = [];
  for (let i = 0; i < 25; i++) writes.push({ id: "wr" + i, ts: NOW - i * DAY, type: "libero", title: "Testo " + i, text: "你好。".repeat(200), words: ["你好"], prompt: "…", runs: [], u: NOW - i * DAY });
  return data(C, S, { schemaVersion: 19, log, writes, set: { theme: "dark", hskAuto: false } });
}
/* avviso breve (#toast) e finestre aperte (askDlg) */
const toast = app => app.run('$("#toast").textContent+document.body.children.map(x=>x.innerHTML).join(" ")');
const open = (idb, store, o = {}) => makeApp(Object.assign({ now: NOW, idb, storage: store }, o));
/* Riassunto di quello che non deve perdersi */
const sum = d => JSON.stringify({ cards: d.cards.map(c => [c.id, c.zh, c.it, c.img && c.img.length]), srs: d.srs, log: d.log.length, writes: d.writes.map(w => [w.id, w.text.length]) });

test("livello di archiviazione: dati in IndexedDB, in localStorage solo impostazioni; dopo il riavvio i dati ci sono", async () => {
  const idb = {}, app = open(idb);
  await app.idle();
  assert.equal(app.run("!!STDB"), true);
  app.run(`D.cards.push(${JSON.stringify(card({ id: "z", zh: "水", it: "acqua", img: IMG }))});save()`);
  await app.idle();
  assert.equal(JSON.parse(idb.data.get(K)).cards[0].img, IMG, "immagine grande nell'archivio");
  const m = JSON.parse(app.store[K]);
  assert.deepEqual(Object.keys(m).sort(), ["schemaVersion", "set", "store"], "localStorage: solo la copia delle impostazioni");
  assert.ok(app.store[K].length < 5000);
  /* chiavi piccole restano in localStorage, i backup vanno nell'archivio */
  app.run('stSet("hanzi_email","a@b.c");stSet("hanzisrs.backup-prova-1","{\\"x\\":1}")');
  await app.idle();
  assert.equal(app.store.hanzi_email, "a@b.c");
  assert.equal(app.store["hanzisrs.backup-prova-1"], undefined);
  assert.equal(idb.data.get("hanzisrs.backup-prova-1"), '{"x":1}');
  assert.deepEqual(app.run("bkKeys()"), ["hanzisrs.backup-prova-1"]);
  assert.equal(await app.run('stRead("hanzisrs.backup-prova-1")'), '{"x":1}');
  assert.equal(app.run('stGet("hanzi_email")'), "a@b.c");
  /* riavvio con lo stesso archivio */
  const b = open(idb, Object.assign({}, app.store));
  await b.idle();
  assert.equal(b.D().cards[0].img, IMG);
  assert.equal(b.D().cards[0].zh, "水");
  assert.deepEqual(b.run("bkKeys()"), ["hanzisrs.backup-prova-1"]);
});

test("spostamento da localStorage: backup prima, nulla si perde (parole, ripasso, registro, testi, immagine)", async () => {
  const d = v19(), raw = JSON.stringify(d), idb = {};
  const store = { [K]: raw, "hanzisrs.backup-v19-2026-12-01T10-00-00": '{"vecchio":1}', hanzi_email: "a@b.c" };
  const app = open(idb, store);
  await app.idle();
  assert.match(toast(app), /Dati spostati nell'archivio del browser/);
  const bk = [...idb.data.keys()].find(k => k.startsWith("hanzisrs.backup-prima-di-indexeddb-"));
  assert.ok(bk, "backup completo prima dello spostamento");
  assert.equal(idb.data.get(bk), raw, "il backup è identico ai dati di partenza");
  assert.equal(idb.data.get(K), raw);
  assert.equal(idb.data.get("hanzisrs.backup-v19-2026-12-01T10-00-00"), '{"vecchio":1}', "i backup vecchi passano nell'archivio");
  assert.equal(app.store["hanzisrs.backup-v19-2026-12-01T10-00-00"], undefined, "…e lasciano localStorage");
  assert.equal(app.store.hanzi_email, "a@b.c", "le chiavi piccole restano");
  assert.equal(JSON.parse(app.store[K]).store, "idb");
  assert.ok([...idb.data.keys()].some(k => k.startsWith(BKV())), "backup della migrazione di schema dalla 19");
  const D = app.D();
  assert.equal(D.schemaVersion, app.run("SCHEMA"));
  assert.ok(app.run("SCHEMA") >= 20);
  assert.equal(sum(D), sum(d), "parole, ripasso, registro e testi uguali");
  assert.equal(D.set.theme, "dark");
  assert.equal(app.run("D.migrationBlocked"), undefined);
  /* un salvataggio dopo lo spostamento scrive nell'archivio, non in localStorage */
  app.run("save()");
  await app.idle();
  assert.equal(JSON.parse(idb.data.get(K)).schemaVersion, app.run("SCHEMA"));
  assert.ok(app.store[K].length < 5000);
  /* riavvio: nessun nuovo spostamento, dati uguali */
  const b = open(idb, Object.assign({}, app.store));
  await b.idle();
  assert.equal(toast(b), "");
  assert.equal(sum(b.D()), sum(d));
});

test("spostamento non riuscito: l'app resta sui dati di prima, messaggio chiaro, riprova al prossimo avvio", async () => {
  const d = v19(), raw = JSON.stringify(d), idb = { failPut: () => true };
  const store = { [K]: raw };
  const app = open(idb, store);
  await app.idle();
  assert.match(toast(app), /Spostamento dei dati nel nuovo archivio del browser non riuscito: l'app continua con i dati di prima/);
  assert.equal(app.store[K], raw, "localStorage intatto");
  assert.equal(idb.data.has(K), false, "niente di parziale nell'archivio");
  assert.equal(app.run("STDB"), null, "si lavora su localStorage");
  assert.equal(sum(app.D()), sum(d));
  assert.ok(Object.keys(app.store).some(k => k.startsWith(BKV())), "backup della migrazione di schema in localStorage");
  /* l'app si usa: il salvataggio va in localStorage */
  app.run("D.cards[1].it='gatto (micio)';save()");
  assert.equal(JSON.parse(app.store[K]).cards[1].it, "gatto (micio)");
  /* prossimo avvio, archivio di nuovo disponibile: lo spostamento riesce */
  delete idb.failPut;
  const b = open(idb, Object.assign({}, app.store));
  await b.idle();
  assert.match(toast(b), /Dati spostati/);
  assert.equal(b.D().cards[1].it, "gatto (micio)");
  assert.equal(JSON.parse(b.store[K]).store, "idb");
});

test("spostamento: un controllo di lettura sbagliato annulla tutto", async () => {
  const d = v19(), raw = JSON.stringify(d), idb = {};
  /* scrive una copia troncata dei dati: il controllo dopo la scrittura se ne accorge */
  idb.failPut = (k, v) => { if (k == K && v.length > 10) { idb.data.set(K, v.slice(0, 10)); return true } };
  const app = open(idb, { [K]: raw });
  await app.idle();
  assert.match(toast(app), /non riuscito/);
  assert.equal(idb.data.has(K), false);
  assert.equal(app.store[K], raw);
  assert.equal(sum(app.D()), sum(d));
});

test("archivio che non si apre o vuoto: messaggi chiari, nessuna scrittura che cancelli dati", async () => {
  const mirror = JSON.stringify({ store: "idb", schemaVersion: 20, set: { theme: "dark" } });
  const a = open({ failOpen: 1 }, { [K]: mirror });
  await a.idle();
  assert.match(toast(a), /Non riesco ad aprire l'archivio dei dati/);
  assert.equal(a.run("D.migrationBlocked"), true, "nessun salvataggio");
  a.run("save()");
  assert.equal(a.store[K], mirror, "la copia delle impostazioni non cambia");
  assert.equal(a.D().set.theme, "dark");
  const b = open({}, { [K]: mirror });
  await b.idle();
  assert.match(toast(b), /L'archivio del browser è vuoto/);
  assert.equal(b.D().cards.length, 0);
  assert.equal(b.D().set.theme, "dark");
});

test("una versione vecchia dell'app ha riscritto i dati in localStorage: diventano un backup, l'archivio resta", async () => {
  const idb = {}, app = open(idb, { [K]: JSON.stringify(v19()) });
  await app.idle();
  const old = JSON.stringify(data([card({ id: "q", zh: "鱼" })], {}, { schemaVersion: 19 }));
  const b = open(idb, Object.assign({}, app.store, { [K]: old }));
  await b.idle();
  const k = [...idb.data.keys()].find(k => k.startsWith("hanzisrs.backup-localstorage-"));
  assert.ok(k);
  assert.equal(idb.data.get(k), old);
  assert.equal(b.D().cards.length, 42, "si continua con l'archivio");
  assert.equal(JSON.parse(b.store[K]).store, "idb");
});

test("senza IndexedDB tutto resta in localStorage come prima", () => {
  const d = v19(), app = makeApp({ now: NOW, data: d });
  assert.equal(app.run("stAsync()"), false);
  assert.equal(sum(app.D()), sum(d));
  app.run("save()");
  assert.equal(JSON.parse(app.store[K]).cards.length, 42);
  assert.ok(app.run("bkKeys()").some(k => k.startsWith(BKV())));
});

test("Impostazioni: persistenza richiesta e spazio usato", async () => {
  const calls = [];
  const nav = { storage: { persisted: () => Promise.resolve(false), persist: () => (calls.push("persist"), Promise.resolve(true)), estimate: () => Promise.resolve({ usage: 3.5 * 1048576, quota: 2048 * 1048576 }) } };
  const app = open({}, { [K]: JSON.stringify(v19()) }, { nav });
  await app.idle();
  assert.deepEqual(calls, ["persist"]);
  assert.equal(app.run("STPER"), true);
  app.run("stInfo()");
  await app.idle();
  const t = app.run('$("#stinfo").innerHTML');
  assert.match(t, /Archivio: IndexedDB/);
  assert.match(t, /Persistenza: concessa/);
  assert.match(t, /Spazio usato: 3,5 MB su 2048 MB disponibili/);
  const n = open({}, {}, { nav: { storage: { persisted: () => Promise.resolve(false), persist: () => Promise.resolve(false) } } });
  await n.idle();
  n.run("stInfo()");
  await n.idle();
  assert.match(n.run('$("#stinfo").innerHTML'), /Persistenza: non concessa/);
});
