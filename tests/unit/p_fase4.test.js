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

/* Pad di scrittura: tratti finti presi dai modelli (con rumore, spostati e ingranditi come su un canvas) */
const STROKES = fs.readFileSync(path.join(ROOT, "vendor", "hanzi-strokes.js"), "utf8");
const withPad = app => { app.run(STROKES); app.run("loadStrokes();setTimeout=(f)=>{f();return 0}"); return app };
const fake = (app, ch, o = {}) => JSON.parse(app.run(`(()=>{let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647;
  const l=window.__L||(window.__L=new Map(${JSON.stringify(JSON.parse(STROKES.slice(STROKES.indexOf("=") + 1, STROKES.lastIndexOf(";"))).split("\n").filter(l => "猫我你好是大未末水火".includes(l[0])).map(l => [l[0], l.slice(1)]))}));
  const t=l.get(${JSON.stringify(ch)}),S=[];for(let k=0;k<t.length;k+=10){const p=[];for(let j=0;j<5;j++)p.push([HZA.indexOf(t[k+j*2])*16*.3+40+(r()-.5)*${o.jit || 8},HZA.indexOf(t[k+j*2+1])*16*.3+30+(r()-.5)*${o.jit || 8}]);S.push(p)}
  ${o.drop ? "S.splice(1,1);" : ""}return JSON.stringify(S)})()`));
function padDeck(sk) {
  const c = card({ id: "m", zh: "猫", py: "māo", it: "gatto" });
  return data([c], { ["m" + (sk == "recognition" ? "" : ":" + sk)]: st(NOW - 9 * DAY, NOW - 5 * DAY, NOW - 1000), m: st(NOW - 20 * DAY, NOW - 10 * DAY, NOW + 9 * DAY) }, { schemaVersion: 14, set: { skills: ["recognition", sk], hskAuto: false, skillOrder: ["recognition", "production", "pinyin", "listening"] } });
}

test("riconoscitore: i modelli rumorosi tornano primi; carattere giusto tra i candidati anche con un tratto in meno; 9565 modelli", () => {
  const app = withPad(makeApp({ now: NOW, data: data([], {}, { schemaVersion: 14 }) }));
  assert.equal(app.run("HZT.length"), 9565);
  for (const ch of "猫我你好是大水火") {
    const r = app.run(`hzRecognize(${JSON.stringify(fake(app, ch))},${JSON.stringify(ch)})`);
    assert.equal(r.top[0], ch, ch + " → " + r.top.join(""));
  }
  const r = app.run(`hzRecognize(${JSON.stringify(fake(app, "猫", { drop: 1 }))},"猫")`);
  assert.ok(r.rank >= 0 && r.rank < 5, "con un tratto in meno resta tra i primi 5: posto " + r.rank);
  assert.equal(app.run(`hzVerdict({rank:0})`), "ok"); assert.equal(app.run(`hzVerdict({rank:3,gap:.01})`), "inc"); assert.equal(app.run(`hzVerdict({rank:1,gap:.08})`), "no"); assert.equal(app.run(`hzVerdict({rank:9,gap:.01})`), "no");
  assert.deepEqual(JSON.parse(JSON.stringify(app.run("hzRecognize([],'猫')"))), { top: [], rank: -1 });
});

test("pad nella carta Produzione: corretto → suggerisce Good, gira la carta, non scrive nulla finché non confermi", () => {
  const app = withPad(makeApp({ now: NOW, voices: [{ lang: "zh-CN" }], data: padDeck("production") }));
  app.run("REV=1;flip=0;go('home')");
  assert.equal(app.run("CURSK"), "production");
  assert.match(app.main(), /✍ Scrivi/);
  const D0 = JSON.stringify([app.run("D.srs"), app.run("D.log")]);
  app.run("padOpen()");
  assert.match(app.main(), /<canvas id=padc/);
  app.run(`PAD.S=${JSON.stringify(fake(app, "猫"))};padCheck()`);
  assert.equal(app.run("PAD.done"), 1); assert.equal(app.run("PAD.sug"), 3); assert.equal(app.run("flip"), 1);
  assert.match(app.main(), /Esito: corretto/); assert.match(app.main(), /Valutazione suggerita: <b>Bene \(Good\)<\/b>/);
  assert.match(app.main(), /<button class="g3 sug" onclick=ans\(3\)>/);
  assert.equal(JSON.stringify([app.run("D.srs"), app.run("D.log")]), D0, "l'esito da solo non cambia nulla");
  app.run("ans(3)");
  assert.equal(app.run("D.log.length"), 1, "la valutazione confermata va nel registro come sempre");
  assert.equal(app.run("PAD&&padOn()"), null, "carta successiva: pad chiuso");
});

test("pad: carattere sbagliato → Again suggerito, carattere giusto e candidati mostrati; tastiera; senza modelli si usa il testo", () => {
  const app = withPad(makeApp({ now: NOW, voices: [{ lang: "zh-CN" }], data: padDeck("listening") }));
  app.run("REV=1;flip=0;go('home')");
  assert.equal(app.run("CURSK"), "listening");
  app.run("padOpen()");
  app.run(`PAD.S=${JSON.stringify(fake(app, "水"))};padCheck()`);
  assert.equal(app.run("PAD.sug"), 1);
  const h = app.main();
  assert.match(h, /Esito: errato/); assert.match(h, /✗ errato · carattere giusto <span class=zh style="font-size:28px">猫<\/span>/); assert.match(h, /Il riconoscitore ha letto: <span lang=zh-CN style="font-size:20px">水/); assert.match(h, /Non la so \(Again\)/);
  assert.match(h, /il riconoscitore può sbagliare, decidi tu/);
  /* tastiera (anche Gboard): tutta la parola nel campo di testo */
  app.run("flip=0;padOpen();$('#padtxt').value='猫';padCheck()");
  assert.equal(app.run("PAD.sug"), 3); assert.match(app.main(), /✓ corretto · carattere giusto .*hai scritto «猫»/s);
  app.run("flip=0;padOpen();$('#padtxt').value='<b>';padCheck();$('#padtxt').value=''");
  assert.equal(app.run("PAD.sug"), 1); assert.match(app.main(), /✗ errato .*hai scritto «&lt;b&gt;»/s);
  /* tratti non caricati: messaggio e campo di testo, nessun blocco */
  const app2 = makeApp({ now: NOW, voices: [{ lang: "zh-CN" }], data: padDeck("production") });
  app2.run("REV=1;flip=0;HZTERR=true;go('home');padOpen()");
  assert.match(app2.main(), /Riconoscimento non disponibile/); assert.match(app2.main(), /<input id=padtxt/);
});

test("pad: solo nelle carte Produzione e Ascolto, anche nel Ripasso infinito", () => {
  const app = withPad(makeApp({ now: NOW, voices: [{ lang: "zh-CN" }], data: padDeck("production") }));
  app.run("FRF.sk='recognition';frOpen();render()");
  assert.doesNotMatch(app.main(), /✍ Scrivi/);
  app.run("frSet('sk','production')");
  assert.match(app.main(), /✍ Scrivi/);
  app.run(`padOpen();PAD.S=${JSON.stringify(fake(app, "猫"))};padCheck()`);
  assert.equal(app.run("FRF.back"), 1); assert.match(app.main(), /<button class="g3 sug" onclick=frAns\(3\)>/);
  const srs0 = JSON.stringify(app.run("D.srs")); app.run("frAns(3)");
  assert.equal(JSON.stringify(app.run("D.srs")), srs0);
});
