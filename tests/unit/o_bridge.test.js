/* Ponte con Interactive Hanzi: contratto dati condiviso, data di invio, nessun doppione, errori di sincronizzazione leggibili */
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const { makeApp, card, data } = require("../harness");
const NOW = Date.UTC(2026, 11, 12, 10), USER = { user: { id: "u1", email: "a@b.c" } };
/* Lo stesso file è in interactive-hanzi (tests/fixtures/hanzi-contract.json): righe come le legge Hanzi dal database */
const CONTRACT = JSON.parse(fs.readFileSync(path.join(__dirname, "../fixtures/ih-contract.json"), "utf8"));
const rows = () => {
  const c = JSON.parse(JSON.stringify(CONTRACT));
  c.lexical_items.forEach((r, i) => { r.id = "00000000-0000-4000-8000-00000000000" + (i + 1) });
  c.drafts.forEach(d => { const m = /^<lexical_items\[(\d+)\]>$/.exec(d.lexical_item_id); if (m) d.lexical_item_id = c.lexical_items[+m[1]].id });
  return c;
};

test("contratto: le righe scritte da Interactive Hanzi diventano una bozza completa, con data di creazione e di invio", () => {
  const app = makeApp({ now: NOW, data: data([], {}, {}) });
  const c = rows();
  assert.equal(app.run(`ihImport(${JSON.stringify(c.lexical_items)},${JSON.stringify(c.drafts)})`), 1);
  const x = app.run("D.dict[0]");
  assert.deepEqual([x.zh, x.py, x.it, x.enProv, x.ex, x.cat, x.tags], ["银行", "yínháng", "banca", "bank; CL:家[jia1]; financial institution", "我们去银行。", "Vocaboli", ["HSK3", "luoghi"]]);
  assert.equal(x.ts, Date.parse(c.drafts[0].created_at));
  assert.equal(x.ihSent, c.drafts[0].extra.sent_at);
  /* con italiano e pinyin non è più una bozza: diventa subito una carta */
  assert.equal(app.run("drafts().length"), 0);
  app.run("syncDictCards()");
  assert.ok(app.run("D.cards.some(c=>c.zh=='银行'&&c.it=='banca')"));
});

test("senza traduzione italiana resta bozza: inglese provvisorio distinto, data di invio visibile", () => {
  const app = makeApp({ now: NOW, data: data([], {}, {}) });
  const c = rows();
  delete c.lexical_items[0].extra.hanzi.it;
  app.run(`ihImport(${JSON.stringify(c.lexical_items)},${JSON.stringify(c.drafts)})`);
  assert.equal(app.run("drafts().length"), 1);
  const html = app.run("draftView()");
  assert.match(html, /inglese provvisorio: bank/);
  assert.match(html, /creata il 11\/12\/2026/);
  assert.match(html, /inviata da Interactive Hanzi il 1\d\/12\/2026/);
});

test("nessun doppione: parola già presente (stessi caratteri, pinyin senza toni), anche al secondo arrivo", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "银行", py: "yin2hang2", it: "banca" })], {}, {}) });
  const c = rows();
  assert.equal(app.run(`ihImport(${JSON.stringify(c.lexical_items)},${JSON.stringify(c.drafts)})`), 0);
  assert.equal(app.run("D.dict.length"), 0);
  const app2 = makeApp({ now: NOW, data: data([], {}, {}) });
  assert.equal(app2.run(`ihImport(${JSON.stringify(c.lexical_items)},${JSON.stringify(c.drafts)})`), 1);
  assert.equal(app2.run(`ihImport(${JSON.stringify(c.lexical_items)},${JSON.stringify(c.drafts)})`), 0);
  assert.equal(app2.run("D.dict.length"), 1);
});

test("parole senza extra.hanzi (non inviate) e voci nate in Hanzi non arrivano", () => {
  const app = makeApp({ now: NOW, data: data([], {}, {}) });
  const c = rows();
  const noSend = JSON.parse(JSON.stringify(c.lexical_items[0])); noSend.id = "x2"; noSend.characters = "公园"; noSend.extra = {};
  const legacy = JSON.parse(JSON.stringify(c.lexical_items[0])); legacy.id = "x3"; legacy.characters = "老师"; legacy.legacy_dict_id = "d1";
  assert.equal(app.run(`ihImport(${JSON.stringify([noSend, legacy])},[])`), 0);
});

test("sincronizzazione senza accesso valido: nessuna scrittura, messaggio chiaro", async () => {
  const srv = { session: null, row: null };
  const app = makeApp({ now: NOW, server: srv, data: data([card()], {}, {}) });
  await app.idle(); await app.run("sync()"); await app.idle();
  assert.ok(!srv.writes);
  assert.match(app.run("SYN"), /Non connesso/);
});

test("rifiuto del cloud per la sicurezza (RLS): motivo leggibile, i dati restano", async () => {
  const srv = { session: USER, row: null, rls: true };
  const app = makeApp({ now: NOW, server: srv, data: data([card({ id: "k1" })], {}, {}) });
  await app.idle(); await app.run("sync()"); await app.idle();
  const msg = app.run("SYN");
  assert.match(msg, /accesso su questo dispositivo non è valido o è scaduto/);
  assert.match(msg, /I dati di questo dispositivo sono al sicuro/);
  assert.ok(!/row-level security/.test(msg), "niente testo tecnico");
  assert.equal(app.run("D.cards.length"), 1);
});

test("altro errore del cloud: il messaggio originale resta leggibile", () => {
  const app = makeApp({ now: NOW, data: data([], {}, {}) });
  assert.equal(app.run('synWhy({message:"timeout"})'), "timeout.");
  assert.match(app.run('synWhy({code:"42501",message:"x"})'), /non è valido o è scaduto/);
});
