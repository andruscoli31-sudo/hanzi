/* Fase 4: nuove parole automatiche HSK, Ripasso infinito, pad di scrittura, ricerca immagini */
const test = require("node:test"), assert = require("node:assert");
const fs = require("fs"), path = require("path");
const { makeApp, card, data, st, DAY, ROOT } = require("../harness");
const NOW = Date.UTC(2026, 11, 15, 10);
const HSKJS = fs.readFileSync(path.join(ROOT, "vendor", "hsk30.js"), "utf8");
const withHsk = app => { app.run(HSKJS); app.run("loadHsk()"); return app };
const studied = (ids) => Object.fromEntries(ids.map(id => [id, st(NOW - 9 * DAY, NOW - DAY, NOW + 5 * DAY)]));

test("parole HSK automatiche: quando finiscono le nuove, si aggiungono le successive di HSK 1 fino al limite di oggi", () => {
  const cards = [card({ id: "a", zh: "我" }), card({ id: "b", zh: "爱" })];
  const app = withHsk(makeApp({ now: NOW, data: data(cards, studied(["a", "b"]), { schemaVersion: 12, set: { newPerDay: 5, skills: ["recognition"] } }) }));
  const srs0 = JSON.stringify(app.run("D.srs"));
  app.run("go('home')");
  const added = app.run("D.cards.slice(2).map(c=>c.zh)");
  const first = app.run("HSK.filter(w=>w.l==1&&w.zh!='我'&&w.zh!='爱').slice(0,5).map(w=>w.zh)");
  assert.deepEqual([...added], [...first], "in ordine di lista, saltando le parole già presenti");
  assert.ok(app.run("D.cards.slice(2).every(c=>c.cats[0]=='HSK 3.0/1'&&c.src=='percorso'&&!c.reps)"));
  assert.equal(JSON.stringify(app.run("D.srs")), srs0, "nessun progresso creato o cambiato");
  assert.equal(app.run("queue().length"), 5);
  app.run("render()");
  assert.equal(app.run("D.cards.length"), 7, "nessun doppione a ogni nuova vista");
});

test("parole HSK automatiche: rispettano le nuove già fatte oggi, saltano dizionario e archiviate, passano a HSK 2 dopo HSK 1", () => {
  const app = withHsk(makeApp({ now: NOW, data: data([], {}, { schemaVersion: 12, set: { newPerDay: 3, skills: ["recognition"] } }) }));
  const L1 = app.run("HSK.filter(w=>w.l==1).map(w=>w.zh)");
  /* tutte le parole di HSK 1 sono già note (carte studiate, una archiviata, una nel dizionario personale) tranne l'ultima */
  app.run(`(${JSON.stringify(L1.slice(0, -2))}).forEach((zh,i)=>{const c={id:"h"+i,src:"esterno",zh,py:"",it:"x",cats:[],tags:[]};D.cards.push(c);bindSrs(c);c.reps=1;c.S=3;c.due=Date.now()+9*864e5;c.last=Date.now()-864e5;c.first=c.last})`);
  app.run(`D.cards[0].arch=1;D.dict.push({id:"x1",zh:${JSON.stringify(L1[L1.length - 2])},py:"",it:""});LEXV++`);
  app.run("D.log.push({k:'s',t:Date.now()-1000,id:'h1',sk:'recognition',g:3,ok:1,n:1})");
  app.run("go('home')");
  const add = app.run("D.cards.filter(c=>c.cats[0]&&c.cats[0].startsWith('HSK 3.0')).map(c=>[c.zh,c.cats[0]])");
  assert.equal(add.length, 2, "3 al giorno meno 1 già fatta oggi");
  assert.deepEqual([...add[0]], [L1[L1.length - 1], "HSK 3.0/1"]);
  assert.equal(add[1][1], "HSK 3.0/2", "finito HSK 1 si passa a HSK 2");
  assert.ok(!add.some(a => a[0] == L1[0] || a[0] == L1[L1.length - 2]), "archiviate e voci del dizionario saltate");
});

test("parole HSK automatiche: spente, a limite zero o con la categoria esclusa non aggiungono nulla; senza lista un avviso e l'app continua", () => {
  for (const set of [{ hskAuto: false }, { newPerDay: 0 }, { excl: ["HSK 3.0"] }]) {
    const app = withHsk(makeApp({ now: NOW, data: data([], {}, { schemaVersion: 12, set }) }));
    app.run("go('home')");
    assert.equal(app.run("D.cards.length"), 0, JSON.stringify(set));
  }
  const app = makeApp({ now: NOW, data: data([card({ id: "a" })], studied(["a"]), { schemaVersion: 12 }) });
  app.run("HSKERR=true;go('home')");
  assert.match(app.main(), /Lista HSK non disponibile/);
  assert.equal(app.run("D.cards.length"), 1);
  app.run("go('stats')");
  assert.match(app.main(), /Lista HSK non disponibile: l'avanzamento per livello non si può calcolare/);
  app.run("ST.v='hsk';render()");
  assert.match(app.main(), /Lista HSK non disponibile/);
  assert.equal(app.run("D.set.hskAuto"), true, "attive di default");
});

test("Statistiche: avanzamento per livello HSK (parole iniziate / totale), senza dati inventati", () => {
  const cards = [card({ id: "a", zh: "我" }), card({ id: "b", zh: "你" }), card({ id: "c", zh: "猫" })];
  const app = withHsk(makeApp({ now: NOW, data: data(cards, studied(["a", "c"]), { schemaVersion: 12, set: { hskAuto: false } }) }));
  app.run("ST.v='g';go('stats')");
  const h = app.main();
  assert.match(h, /Avanzamento HSK/);
  assert.match(h, /<span>HSK 1<\/span>.*?<b>1\/506<\/b>/s);
  assert.match(h, /<span>HSK 2<\/span>.*?<b>1\/750<\/b>/s);
  assert.match(h, /<span>HSK 7–9<\/span>.*?<b>0\/5606<\/b>/s);
});
