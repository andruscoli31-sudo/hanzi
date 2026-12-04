/* Blocco G: scheda parola apribile ovunque, editor unico */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 3, 10);
/* Riempie i campi dell'editor come farebbe l'utente */
function fill(app, id, over) {
  const fields = app.run(`(wordOf(${JSON.stringify(id)}).x?EDF.dict:EDF.card).map(f=>f[0])`);
  const o = app.run(`(()=>{const w=wordOf(${JSON.stringify(id)});return JSON.parse(JSON.stringify(w.x||w.c))})()`);
  fields.forEach(k => { app.ctx.document.querySelector("#f_" + k).value = Array.isArray(o[k]) ? o[k].join(", ") : o[k] || "" });
  Object.entries(over).forEach(([k, v]) => { app.ctx.document.querySelector("#f_" + k).value = v });
}

test("modifica dalla scheda durante il ripasso: stessa carta, carta girata, stato di ripasso intatto", () => {
  const c = card({ zh: "茶", py: "chá", it: "te" }), old = NOW - 3 * DAY;
  const app = makeApp({ now: NOW, data: data([c], { [c.id]: st(old, old, NOW - 1), [c.id + ":production"]: st(old, old, NOW + DAY) }) });
  app.run("REV=1;go('home');flip=1;render()");
  const srs = JSON.stringify(app.D().srs);
  app.run(`sheetOpen(cur.id,'edit')`);
  fill(app, c.id, { it: "tè", py: "chá" });
  app.run("sheetSave()");
  assert.equal(app.run("SHEET.mode"), "view");
  app.run("sheetClose()");
  assert.equal(app.D().cards[0].it, "tè");
  assert.equal(JSON.stringify(app.D().srs), srs, "nessuna scheda di ripasso cambiata");
  assert.equal(app.run("cur.id"), c.id);
  assert.equal(app.run("flip"), 1);
  assert.match(app.main(), /tè/);
});

test("il cronometro del ripasso è in pausa mentre la scheda è aperta", () => {
  const c = card(), old = NOW - 3 * DAY;
  const app = makeApp({ now: NOW, data: data([c], { [c.id]: st(old, old, NOW - 1) }) });
  app.run("REV=1;go('home');shown=Date.now()");
  app.setNow(NOW + 5000);
  app.run("sheetOpen(cur.id)");
  app.setNow(NOW + 65000);
  app.run("sheetClose()");
  app.setNow(NOW + 70000);
  app.run("ans(3)");
  assert.equal(app.D().log[0].ms, 10000, "contano solo i 10 s fuori dalla scheda");
});

test("carta nata dal dizionario: si modifica la voce, la carta segue, il ripasso resta", () => {
  const x = { id: "d1", zh: "朋友", py: "péngyou", pos: "", it: "amico", tags: [], ex: "", tit: "", cat: "Vocaboli", ts: 1 };
  const c = card({ id: "k1", dictId: "d1", zh: "朋友", py: "péngyou", it: "amico", cats: ["Vocaboli"] });
  const app = makeApp({ now: NOW, data: data([c], { k1: st(NOW - DAY, NOW - DAY, NOW + DAY) }, { dict: [x] }) });
  app.run("sheetOpen('d1','edit')");
  assert.equal(app.run("SHEET.id"), "k1", "la scheda si apre sulla carta");
  fill(app, "k1", { zh: "好朋友", py: "hǎo péngyou", it: "buon amico" });
  app.run("sheetSave()");
  const D = app.D();
  assert.equal(D.dict[0].zh, "好朋友");
  assert.equal(D.cards.length, 1);
  assert.equal(D.cards[0].id, "k1");
  assert.equal(D.cards[0].zh, "好朋友");
  assert.equal(D.srs.k1.reps, 2);
});

test("esercizio in corso: dopo la modifica mostra i nuovi valori senza ricominciare", () => {
  const cs = [card({ zh: "水", py: "shuǐ", it: "acqua" }), card({ zh: "茶", py: "chá", it: "tè" }), card({ zh: "米", py: "mǐ", it: "riso" }), card({ zh: "书", py: "shū", it: "libro" })];
  const app = makeApp({ now: NOW, data: data(cs, {}, { set: { types: ["tr"] } }) });
  app.run("go('ex');setCat('quiz')");
  const id = app.run("Q.c.id"), opts = app.run("Q.o.slice()"), oldIt = app.run("Q.a");
  const i = opts.indexOf(oldIt);
  app.run(`pick(${(i + 1) % 4})`);
  app.run(`sheetOpen(${JSON.stringify(id)},'edit')`);
  fill(app, id, { it: oldIt + " (nuova)" });
  app.run("sheetSave();sheetClose()");
  assert.equal(app.run("Q.c.id"), id, "stesso esercizio");
  assert.equal(app.run("Q.done"), 1, "risposta già data conservata");
  assert.equal(app.run("Q.a"), oldIt + " (nuova)");
  assert.equal(app.run("Q.o")[i], oldIt + " (nuova)", "stessa posizione delle opzioni");
  assert.match(app.main(), /Sbagliato/);
});

test("un solo editor: pagina e scheda usano editorHtml/editorSave", () => {
  const c = card({ zh: "书", py: "shū", it: "libro" });
  const app = makeApp({ now: NOW, data: data([c]) });
  app.run(`go('edit',${JSON.stringify(c.id)})`);
  assert.match(app.main(), /id=f_zh/);
  fill(app, c.id, { it: "volume" });
  app.run("edSave()");
  assert.equal(app.D().cards[0].it, "volume");
  assert.equal(app.run("typeof dictEditor"), "undefined");
  assert.equal(app.run("typeof sv"), "undefined");
});

test("archivia dalla scheda: fuori da coda ed esercizi, ripristino con tutta la storia", () => {
  const c = card(), k = card(), old = NOW - 3 * DAY;
  const app = makeApp({ now: NOW, data: data([c, k], { [c.id]: st(old, old, NOW - 1), [k.id]: st(old, old, NOW - 1) }, { log: [{ t: old, id: c.id, k: "s", sk: "recognition", g: 3, ok: 1, n: 1 }] }) });
  const srs = JSON.stringify(app.D().srs[c.id]);
  app.run(`sheetOpen(${JSON.stringify(c.id)});togArch(${JSON.stringify(c.id)})`);
  assert.deepEqual(app.run("queue().map(x=>x.c.id)"), [k.id]);
  assert.equal(app.run(`D.cards.filter(okc).some(x=>x.id==${JSON.stringify(c.id)})`), false);
  app.run(`togArch(${JSON.stringify(c.id)})`);
  assert.equal(app.run("queue().length"), 2);
  assert.equal(JSON.stringify(app.D().srs[c.id]), srs);
  assert.equal(app.D().log.length, 1);
});
