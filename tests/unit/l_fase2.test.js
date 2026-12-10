/* Fase 2: categorie, suoni, gesto indietro, duplicati, immagini, migrazione */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, data, st, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 3, 10);

/* askDlg finto: risponde «sì» */
const yes = app => app.run("askDlg=async()=>true");

test("categorie: conteggio, eliminazione da tutte le carte, nessun'altra etichetta cambia", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "a", cats: ["HSK 1", "Cibo"], tags: ["x"] }), card({ id: "b", cats: ["Cibo", "Cibo/Frutta"] }), card({ id: "c", cats: ["HSK 2"] })], {}, { schemaVersion: 10, set: { excl: ["Cibo", "HSK 2"], sel: ["cat:Cibo", "src:esterno"] } }) });
  assert.equal(app.run('catCount("Cibo")'), 2);
  assert.match(app.run('SEXTRA.cat()'), /Cibo <small class=mu>2 flashcard<\/small>/);
  yes(app);
  await app.run('catDel("Cibo")');
  const C = app.run("D.cards.map(c=>c.id+':'+c.cats.join('|')+':'+c.tags.join('|'))");
  assert.deepEqual([...C], ["a:HSK 1:x", "b:Cibo/Frutta:", "c:HSK 2:"]);
  assert.deepEqual([...app.run("D.set.excl")], ["HSK 2"]);
  assert.deepEqual([...app.run("D.set.sel")], ["src:esterno"]);
  assert.ok(app.run("D.cards[0].u") > 0, "passa da save(): la sincronizzazione la registra");
  assert.ok(!app.run("cats()").includes("Cibo"));
});

test("categorie: senza conferma non cambia nulla; quelle delle voci del dizionario si tolgono dai tag della voce", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "a", cats: ["Cibo"] })], {}, { schemaVersion: 10, dict: [{ id: "x1", zh: "苹果", py: "píngguǒ", it: "mela", cat: "Vocaboli", tags: ["Cibo"], ts: 1 }] }) });
  assert.equal(app.run('catCount("Cibo")'), 2);
  app.run("askDlg=async()=>false");
  await app.run('catDel("Cibo")');
  assert.equal(app.run('catCount("Cibo")'), 2);
  yes(app);
  await app.run('catDel("Cibo")');
  assert.equal(app.run('catCount("Cibo")'), 0);
  assert.deepEqual([...app.run("D.dict[0].tags")], []);
  await app.run('catDel("Vocaboli")');
  assert.equal(app.run('catCount("Vocaboli")'), 1, "il tipo automatico resta");
  assert.match(app.run('document.querySelector("#toast").textContent'), /tipo automatico/);
});
