/* Tappa 2 e FASE 6: parole da Interactive Hanzi (lexical_items, sola lettura), Bozze con data, tag, categoria, traduzione */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 3, 10), USER = { user: { id: "u1", email: "a@b.c" } };
const li = (id, characters, pinyin, hz, o = {}) => Object.assign({ id, characters, pinyin, created_at: "2026-12-01T08:05:00Z", extra: hz ? { hanzi: hz } : {} }, o);
const server = tables => ({ session: USER, row: null, tables });
const dv = (id, zh, py, it, o = {}) => Object.assign({ id, zh, py, pos: "", it, tags: [], ex: "", tit: "", cat: "Vocaboli", ts: NOW - DAY }, o);

test("migrazione v12 → v13 (e successive): backup, nessun dato cambia, versione attuale", () => {
  const cards = Array.from({ length: 200 }, (_, i) => card({ id: "k" + i, zh: "字" + i, it: "p" + i }));
  const srs = { k3: st(NOW - 9 * DAY, NOW - 5 * DAY, NOW + DAY, { reps: 4 }) }, log = [{ k: "s", t: NOW - DAY, id: "k3", sk: "recognition", g: 3, ok: true }];
  const before = data(cards, srs, { schemaVersion: 12, log, dict: [dv("d1", "老师", "", "")] });
  const app = makeApp({ now: NOW, data: JSON.parse(JSON.stringify(before)) });
  const bk = Object.keys(app.store).filter(k => new RegExp("^hanzisrs\\.backup-v" + app.run("SCHEMA") + "-").test(k));
  assert.equal(bk.length, 1);
  assert.equal(JSON.stringify(JSON.parse(app.store[bk[0]]).cards), JSON.stringify(before.cards));
  assert.equal(app.run("D.schemaVersion"), app.run("SCHEMA"));
  assert.equal(app.run("D.cards.length"), 200);
  assert.equal(JSON.stringify(app.run("D.srs")), JSON.stringify(before.srs));
  assert.equal(JSON.stringify(app.run("D.log")), JSON.stringify(before.log));
  assert.equal(JSON.stringify(app.run("D.dict")), JSON.stringify(before.dict));
});

test("arrivo: la parola inviata diventa bozza con data, tag, categoria, inglese provvisorio; le non inviate e le nate in Hanzi restano fuori", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "水", py: "shuǐ", it: "acqua" })], {}, { dict: [dv("d9", "学生", "xuésheng", "studente")] }) });
  const items = [
    li("a", "银行", "yínháng", { py: "yínháng", enProv: "bank", tags: ["HSK3"], cat: "Vocaboli", ex: "我去银行。" }),
    li("b", "天气", "tiānqì", null),
    li("c", "学生", "xuésheng", { py: "xuésheng" }, { legacy_dict_id: "d9" }),
    li("d", "水", "shuǐ", { py: "shuǐ", enProv: "water" })
  ];
  const n = app.run(`ihImport(${JSON.stringify(items)},${JSON.stringify([{ lexical_item_id: "a", created_at: "2026-12-02T09:30:00Z" }, { lexical_item_id: "a", created_at: "2026-12-03T09:30:00Z" }])})`);
  assert.equal(n, 1, "solo 银行 è nuova: 天气 non è inviata, 学生 è di Hanzi, 水 è già nel Vocabolario");
  const x = app.run("D.dict.find(x=>x.zh=='银行')");
  assert.deepEqual([x.id, x.ihId, x.py, x.it, x.enProv, x.ex, x.cat, x.tags, x.ts], ["ih_a", "a", "yínháng", "", "bank", "我去银行。", "Vocaboli", ["HSK3"], Date.parse("2026-12-02T09:30:00Z")], "data della bozza più vecchia");
  assert.equal(app.run("drafts().length"), 1);
  assert.equal(app.run("D.cards.length"), 2, "k1 e la carta di 学生: nessuna carta nuova senza traduzione italiana");
});

test("nessun doppione: due arrivi uguali, pinyin con o senza toni, voce già nelle Bozze; 行 háng e xíng sono parole diverse", () => {
  const app = makeApp({ now: NOW, data: data([], {}, { dict: [dv("d1", "银行", "", "")] }) });
  const items = [li("a", "银行", "yínháng", { py: "yínháng" }), li("b", "行", "háng", { py: "háng" }), li("c", "行", "xíng", { py: "xíng" }), li("d", "行", "xing", { py: "xing" })];
  assert.equal(app.run(`ihImport(${JSON.stringify(items)},[])`), 2, "银行 c'è già (pinyin vuoto); 行 háng e xíng sì, xing = xíng no");
  assert.equal(app.run(`ihImport(${JSON.stringify(items)},[])`), 0, "secondo arrivo: niente di nuovo");
  assert.equal(app.run("D.dict.length"), 3);
});

test("campi mancanti e riarrivo: riempie solo i vuoti; la bozza cancellata non torna", () => {
  const app = makeApp({ now: NOW, data: data([], {}, {}) });
  app.run(`ihImport([${JSON.stringify(li("a", "银行", "yínháng", { py: "yínháng" }))}],[]);save()`);
  const x = () => app.run("D.dict.find(x=>x.id=='ih_a')");
  assert.deepEqual([x().it, x().enProv, x().ex, x().tags, x().cat], ["", "", "", [], "Vocaboli"]);
  app.run(`D.dict[0].it="";D.dict[0].ex="mia frase";ihImport([${JSON.stringify(li("a", "银行", "yínháng", { py: "yínháng", it: "banca", ex: "altra frase", enProv: "bank", tags: ["HSK3"] }))}],[])`);
  assert.deepEqual([x().it, x().ex, x().enProv, x().tags], ["banca", "mia frase", "bank", ["HSK3"]]);
  app.run(`draftDel("ih_a")`);
  assert.equal(app.run(`ihImport([${JSON.stringify(li("a", "银行", "yínháng", { py: "yínháng" }))}],[])`), 0);
  assert.equal(app.run("D.dict.length"), 0);
});

test("visualizzazione: data e ora, categoria, tag, inglese provvisorio distinto dall'italiano", () => {
  const app = makeApp({ now: NOW, data: data([], {}, { dict: [
    dv("a", "银行", "yínháng", "", { enProv: "bank", tags: ["HSK3"], ts: Date.UTC(2026, 11, 2, 9, 30) }),
    dv("b", "老师", "", "", { cat: "Vocaboli", ts: 0 }), dv("c", "朋友", "péngyou", "", { it: "", enProv: "friend", tags: [] })] }) });
  const html = app.run("draftView()");
  assert.match(html, /creata il 0?2\/12\/2026,? \d{2}[:.]\d{2}/);
  assert.match(html, /inglese provvisorio: bank/);
  assert.match(html, /Vocaboli · HSK3/);
  assert.equal((html.match(/creata il/g) || []).length, 2, "senza data (ts 0) non si inventa");
  const it = app.run("fdtFull(0)"); assert.ok(it);
  app.run("D.dict[0].it='banca'");
  assert.equal(app.run("drafts().length"), 2, "con la traduzione italiana non è più bozza");
});

test("sync: legge lexical_items e drafts, aggiunge le bozze, il ripasso e le altre carte non cambiano, nulla viene scritto nelle tabelle", async () => {
  const tables = { lexical_items: [li("a", "银行", "yínháng", { py: "yínháng", enProv: "bank" })], drafts: [{ lexical_item_id: "a", created_at: "2026-12-02T09:30:00Z" }] };
  const srv = server(tables);
  const cs = [card({ id: "k1" })], S = { k1: st(NOW - 9 * DAY, NOW - 5 * DAY, NOW + DAY, { reps: 4 }) };
  const app = makeApp({ now: NOW, server: srv, data: data(cs, S, {}) });
  await app.idle(); await app.run("sync()"); await app.idle();
  assert.equal(app.run("D.dict.length"), 1);
  assert.equal(app.run("D.dict[0].u>0"), true, "ha u: viaggia nel cloud come ogni voce");
  assert.deepEqual(app.run("D.srs.k1.reps"), 4);
  assert.equal(srv.row.payload.dict.length, 1, "la bozza arriva anche al cloud di Hanzi");
  assert.deepEqual(tables.lexical_items.length, 1);
  /* offline o errore sulle tabelle: la sincronizzazione normale prosegue */
  srv.tables = null; await app.run("sync()"); await app.idle();
  assert.equal(app.run("D.dict.length"), 1);
});
