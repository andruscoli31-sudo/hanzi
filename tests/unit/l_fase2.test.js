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

/* Web Audio finto: registra le note suonate */
function fakeAudio(app) {
  app.ctx.__notes = []; app.ctx.__made = 0;
  app.run(`AudioContext=function(){__made++;this.state="running";this.currentTime=0;this.destination={};
    this.createGain=()=>({gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}});
    this.createOscillator=()=>{const o={frequency:{},connect(){},start(){__notes.push(o.type+":"+Math.round(o.frequency.value))},stop(){}};return o}}`);
}
test("suoni: predefiniti a sì su dati vecchi senza la voce; giusto sale, sbagliato scende; niente prima di un tocco", () => {
  const app = makeApp({ now: NOW, data: data([card()], {}, { schemaVersion: 10, set: { newPerDay: 7 } }) });
  assert.equal(app.run("D.set.sounds"), 1); assert.equal(app.run("D.set.newPerDay"), 7);
  fakeAudio(app);
  app.run("sfx(true)");
  assert.equal(app.ctx.__made, 0, "nessun contesto audio prima di un gesto");
  app.run("sfxInit()"); app.run("sfx(true)"); app.run("sfx(false)");
  assert.deepEqual([...app.ctx.__notes], ["sine:523", "sine:659", "sine:784", "triangle:392", "triangle:311"]);
  app.run("sfxInit()"); assert.equal(app.ctx.__made, 1, "un solo contesto");
});

test("suoni: spenti non suonano; un errore audio non blocca l'esercizio", () => {
  const app = makeApp({ now: NOW, data: data([card()], {}, { schemaVersion: 10, set: { sounds: 0 } }) });
  fakeAudio(app); app.run("sfxInit()"); app.run("sfx(true)");
  assert.equal(app.ctx.__made + app.ctx.__notes.length, 0);
  app.run("D.set.sounds=1;sfxInit();AC.createOscillator=()=>{throw new Error('rotto')}");
  assert.doesNotThrow(() => app.run("sfx(false)"));
});

test("suoni: Quiz e Speedy match suonano a ogni risposta", () => {
  const cs = ["猫", "狗", "鱼", "鸟", "马"].map((zh, i) => card({ id: "q" + i, zh, py: "p" + i, it: "it" + i }));
  const app = makeApp({ now: NOW, data: data(cs, {}, { schemaVersion: 10, set: { types: ["tr"] } }) });
  fakeAudio(app); app.run("sfxInit()");
  app.run("Q=mkEx();pick(Q.o.indexOf(Q.a))");
  assert.equal(app.ctx.__notes.length, 3, "giusto: tre note");
  app.run("newMatch();const L=MG.left[0];mgL(L);mgR(MG.right.find(x=>x!=L))");
  assert.equal(app.ctx.__notes.slice(3).join(), "triangle:392,triangle:311", "Speedy match sbagliato");
});

test("gesto indietro (popstate): prima il pannello più in alto, poi la vista precedente; le voci rimaste da pannelli chiusi si saltano", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto" })], {}, { schemaVersion: 10 }) });
  app.ctx.__backs = 0; app.run("history={back(){__backs++},state:{n:3}}");
  app.run("go('lib');sheetOpen('k1');noteNew()");
  app.run("onPop({state:{v:'lib',n:2}})");
  assert.deepEqual([app.run("!!NOTE"), app.run("!!SHEET"), app.run("V")], [false, true, "lib"], "chiude prima la nota");
  app.run("onPop({state:{v:'lib',n:1}})");
  assert.deepEqual([app.run("!!SHEET"), app.run("V")], [false, "lib"], "poi la scheda");
  app.run("onPop({state:{v:'home',n:0}})");
  assert.equal(app.run("V"), "home", "poi la vista precedente");
  /* voce rimasta: stessa vista di adesso → si salta con un altro indietro */
  app.run("go('stats')"); app.run("onPop({state:{v:'stats',n:4}})");
  assert.equal(app.ctx.__backs, 1); assert.equal(app.run("V"), "stats");
  /* in Home, all'inizio della cronologia: niente */
  app.run("go('home')"); app.run("onPop({state:null})");
  assert.equal(app.run("V"), "home"); assert.equal(app.ctx.__backs, 1);
});

test("approfondimento: la stessa parola in tre fonti è una sola voce con tre origini", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "苹果", py: "píngguǒ", it: "mela" }), card({ id: "k2", zh: "我吃苹果", it: "mangio una mela", ex: "苹果", exIt: "Mela " })], {}, { schemaVersion: 10,
    sents: [{ id: "s1", zh: "苹果 ", py: "píngguǒ", it: "mela", lv: 1 }], dict: [{ id: "x1", zh: "苹果", py: "píngguǒ", it: "mela", cat: "Frasi", ts: 1 }] }) });
  const L = app.run("matFind('苹果')");
  const apple = L.filter(m => m.zh.trim() == "苹果");
  assert.equal(apple.length, 1, "una sola voce");
  assert.equal(apple[0].k, "w:k1", "si mostra la parola del Vocabolario");
  assert.deepEqual([...apple[0].froms].sort(), ["Dizionario", "Frasario", "Vocabolario"]);
  assert.equal(L.length, 2, "la frase diversa resta a parte");
  app.run("dpOpen('苹果')");
  const html = app.run('$("#dplist").innerHTML');
  assert.equal((html.match(/data-sid=/g) || []).length, 2);
  assert.match(html, /· (Vocabolario|Frasario|Dizionario), (Vocabolario|Frasario|Dizionario), (Vocabolario|Frasario|Dizionario)</);
});
