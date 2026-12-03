/* Blocco F: Bozze */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 3, 10);
const dv = (id, zh, py, it, o = {}) => Object.assign({ id, zh, py, pos: "", it, tags: [], ex: "", tit: "", cat: "Vocaboli", ts: NOW - DAY }, o);

test("migrazione v5 → v6: le voci incomplete diventano bozze, nessun progresso perso", () => {
  const dict = [dv("d1", "学生", "xuésheng", "studente"), dv("d2", "老师", "", "", { fav: true, tags: ["HSK1"] }), dv("d3", "朋友", "péngyou", ""), dv("d4", "天气", "", "tempo")];
  const cards = [card({ id: "k1", dictId: "d1", zh: "学生" }), card({ id: "k2", dictId: "d2", zh: "老师", py: "", it: "" }), card({ id: "k3", dictId: "d3", zh: "朋友" }), card({ id: "k4", dictId: "d4", zh: "天气" }), card({ id: "k5", zh: "水" })];
  const srs = { k3: st(NOW - 5 * DAY, NOW - 2 * DAY, NOW + DAY), k5: st(NOW - 5 * DAY, NOW - 2 * DAY, NOW + DAY), k2: { reps: 0, lapses: 0, S: 0, D: 5, due: 0, last: 0, first: 0, lg: 0, cons: 0, eerr: 0 } };
  const old = data(cards, srs, { schemaVersion: 5, dict });
  const orig = JSON.parse(JSON.stringify(old));
  const app = makeApp({ now: NOW, data: old });
  const D = JSON.parse(app.run("JSON.stringify(D)"));
  assert.deepEqual(D.dict, orig.dict, "voci del dizionario intatte, tutti i campi");
  assert.deepEqual(D.cards.map(c => c.id).sort(), ["k1", "k3", "k5"], "k2 e k4 tornano bozze, k3 resta perché studiata");
  assert.deepEqual(D.srs.k3, orig.srs.k3);
  assert.deepEqual(D.srs.k5, orig.srs.k5);
  assert.equal(D.srs.k2, undefined);
  assert.deepEqual(app.run("drafts().map(x=>x.id)"), ["d2", "d3", "d4"]);
  const bk = Object.keys(app.store).find(k => k.startsWith("hanzisrs.backup-v6-"));
  assert.deepEqual(JSON.parse(app.store[bk]), orig);
});

test("un solo messaggio per l'AI: prompt, riga vuota, una bozza per riga", () => {
  const app = makeApp({ now: NOW, data: data([], {}, { dict: [dv("d1", "老师", "lǎoshī", ""), dv("d2", "朋友", "", "")] }) });
  const m = app.run("aiMessage(drafts())");
  const P = app.run("PROMPT_IMP");
  assert.equal(m, P + "\n\n老师 ; lǎoshī\n朋友");
  app.run("D.set.prompt='Formatta:'");
  assert.equal(app.run("aiMessage(drafts())"), "Formatta:\n\n老师 ; lǎoshī\n朋友");
});

test("copia: modalità tutte / selezionate / non copiate, segno di invio annullabile, ripiego senza clipboard", () => {
  const app = makeApp({ now: NOW, data: data([], {}, { dict: [dv("d1", "老师", "", ""), dv("d2", "朋友", "", ""), dv("d3", "天气", "", "")] }) });
  app.run("DRMODE='sel';DRSEL={d2:true};draftCopy()");
  assert.deepEqual(app.run("D.dict.map(x=>!!x.sent)"), [false, true, false]);
  assert.ok(app.ctx.document.body.children.some(e => e.id == "clipm"), "riquadro di copia mostrato");
  app.run("DRMODE='new';draftCopy()");
  assert.deepEqual(app.run("D.dict.map(x=>!!x.sent)"), [true, true, true]);
  app.run("draftUnsent('d1')");
  assert.deepEqual(app.run("D.dict.map(x=>!!x.sent)"), [false, true, true]);
  app.run("draftUnsent()");
  assert.deepEqual(app.run("D.dict.map(x=>!!x.sent)"), [false, false, false]);
  assert.equal(app.run("drafts().length"), 3, "le bozze restano nell'elenco");
});

test("con clipboard disponibile il testo va negli appunti", async () => {
  const app = makeApp({ now: NOW, data: data([], {}, { dict: [dv("d1", "老师", "", "")] }) });
  let got = null;
  app.ctx.navigator.clipboard = { writeText: t => { got = t; return Promise.resolve() } };
  app.run("DRMODE='all';draftCopy()");
  assert.ok(got.endsWith("\n\n老师"));
});

test("risposta dell'AI: completa le bozze, crea carte, nessun duplicato, righe scartate segnalate", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k9", zh: "水", py: "shuǐ", it: "acqua" })], {}, { dict: [dv("d1", "老师", "", ""), dv("d2", "朋友", "", "")] }) });
  app.ctx.document.querySelector("#drai").value = [
    "老师;lǎoshī;HSK1,persona;insegnante. 他是老师。",
    "", "朋友;péngyou;;", "水;shuǐ;;acqua", "咖啡;kāfēi;cibo;caffè", "una riga senza formato", "老师;lǎoshī;;insegnante"
  ].join("\n");
  app.run("draftRead()");
  const P = app.run("DRPV");
  assert.equal(P.upd.length, 1);
  assert.equal(P.add.length, 1);
  assert.equal(P.dup.length, 1);
  assert.deepEqual(P.bad.map(b => b.r), ["manca la traduzione", "formato non riconosciuto (servono i punti e virgola)", "riga ripetuta"]);
  app.run("draftApply()");
  const D = app.D();
  assert.deepEqual(app.run("drafts().map(x=>x.zh)"), ["朋友"]);
  const t = D.cards.find(c => c.zh == "老师");
  assert.equal(t.it, "insegnante");
  assert.equal(t.ex, "他是老师。");
  assert.ok(t.cats.includes("HSK1"));
  assert.equal(D.cards.filter(c => c.zh == "水").length, 1);
  assert.equal(D.cards.filter(c => c.zh == "咖啡").length, 1);
});

test("parola aggiunta a mano senza traduzione finisce nelle Bozze", () => {
  const app = makeApp({ now: NOW, data: data([]) });
  app.run("go('edit','new')");
  const q = s => app.ctx.document.querySelector(s);
  q("#f_zh").value = "电脑"; q("#f_py").value = ""; q("#f_it").value = "";
  app.run("edSave()");
  assert.deepEqual(app.run("drafts().map(x=>x.zh)"), ["电脑"]);
  assert.equal(app.D().cards.length, 0);
  assert.equal(app.run("V"), "drafts");
  assert.equal(app.run("draftAdd('电脑')"), null, "nessun doppione");
});
