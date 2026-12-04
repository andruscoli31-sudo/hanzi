/* Blocco I: note integrate */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 3, 10);
const q = (app, s) => app.ctx.document.querySelector(s);

test("migrazione: le note esistenti restano, libere, con la sezione di provenienza", () => {
  const notes = [{ id: "n1", text: "ricordare i toni", ts: NOW - DAY, sec: "Home" }, { id: "n2", text: "学 = studiare", ts: NOW - 2 * DAY, sec: "Approfondimento · 学" }];
  const old = data([card()], {}, { schemaVersion: 7, notes });
  const orig = JSON.parse(JSON.stringify(notes));
  const app = makeApp({ now: NOW, data: old });
  assert.deepEqual(app.D().notes, orig);
  assert.equal(app.run("notesList().length"), 2);
  app.run("NF.tipo='libere'");
  assert.equal(app.run("notesList().length"), 2);
});

test("nota durante il ripasso: un tocco, stessa carta, cronometro in pausa, indicatore sulla carta", () => {
  const c = card(), old = NOW - 3 * DAY;
  const app = makeApp({ now: NOW, data: data([c], { [c.id]: st(old, old, NOW - 1) }) });
  app.run("REV=1;go('home');flip=1;render();shown=Date.now()");
  app.run("noteQuick()");
  assert.deepEqual(app.run("NOTE.ref"), { tipo: "parola", id: c.id });
  app.setNow(NOW + 30000);
  q(app, "#nt").value = "il radicale è 子";
  app.run("noteSaveNew()");
  assert.equal(app.run("NOTE"), null);
  assert.equal(app.run("cur.id"), c.id);
  assert.equal(app.run("flip"), 1);
  assert.equal(app.D().log.length, 0, "nessuna valutazione");
  app.run("render()");
  assert.match(app.main(), /✎ 1/);
  app.setNow(NOW + 32000);
  app.run("ans(3)");
  assert.equal(app.D().log[0].ms, 2000, "i 30 s della nota non contano");
});

test("nota nella scheda parola e collegata alla parola", () => {
  const c = card({ zh: "学" });
  const app = makeApp({ now: NOW, data: data([c]) });
  app.run(`sheetOpen(${JSON.stringify(c.id)})`);
  q(app, "#shnt").value = "si usa in 学生";
  app.run("sheetNote()");
  assert.match(q(app, "#shb").innerHTML, /si usa in 学生/);
  assert.deepEqual(app.D().notes[0].ref, { tipo: "parola", id: c.id });
});

test("vista Note: ricerca, filtri per tipo, per parola e per data", () => {
  const c = card({ zh: "茶" }), s = { id: "s1", zh: "我喝茶。", it: "Bevo tè", lv: 1 };
  const notes = [
    { id: "a", text: "libera di oggi", ts: NOW - 1000, sec: "Home" },
    { id: "b", text: "sulla parola", ts: NOW - 2000, sec: "Ripasso", ref: { tipo: "parola", id: c.id } },
    { id: "c", text: "sulla frase", ts: NOW - 10 * DAY, sec: "Scomponi", ref: { tipo: "frase", id: "s1" } }
  ];
  const app = makeApp({ now: NOW, data: data([c], {}, { notes, sents: [s] }) });
  const ids = () => app.run("notesList().map(n=>n.id)");
  app.run("NF={q:'',tipo:'collegate',per:'all'}"); assert.deepEqual(ids(), ["b", "c"]);
  app.run("NF={q:'',tipo:'frase',per:'all'}"); assert.deepEqual(ids(), ["c"]);
  app.run("NF={q:'茶',tipo:'',per:'all'}"); assert.deepEqual(ids(), ["b", "c"], "per parola: la parola collegata o il testo");
  app.run("NF={q:'',tipo:'',per:'week'}"); assert.deepEqual(ids(), ["a", "b"]);
  app.run("NF={q:'oggi',tipo:'',per:'all'}"); assert.deepEqual(ids(), ["a"]);
});

test("nota → bozza e nota → frase d'esempio", async () => {
  const c = card({ zh: "茶", ex: "" });
  const notes = [{ id: "a", text: "parole nuove: 绿茶 e 红茶", ts: NOW, sec: "" }, { id: "b", text: "我喜欢喝茶。", ts: NOW, sec: "", ref: { tipo: "parola", id: c.id } }];
  const app = makeApp({ now: NOW, data: data([c], {}, { notes }) });
  app.run("noteToDraft('a')");
  assert.deepEqual(app.run("drafts().map(x=>x.zh)"), ["绿茶", "红茶"]);
  await app.run("noteToEx('b')");
  assert.equal(app.D().cards.find(x => x.id == c.id).ex, "我喜欢喝茶。");
});

test("il vecchio pannello «Area personale» non esiste più", () => {
  const app = makeApp({ now: NOW, data: data([]) });
  ["apOpen", "apClose", "apSave", "apView", "apDel"].forEach(f => assert.equal(app.run("typeof " + f), "undefined", f));
});
