/* Blocco J: impostazioni con registro, profili, ripristino, esportazione */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 3, 10), ZH = [{ lang: "zh-CN", name: "Tingting" }, { lang: "zh-TW", name: "Meijia" }];
const ids = app => app.run("queue().map(x=>x.c.id+'|'+x.sk)");
const due = (n, extra = {}) => { const cs = [], S = {}, old = NOW - 9 * DAY; for (let i = 0; i < n; i++) { const c = card(); cs.push(c); S[c.id] = st(old, old, NOW - 1000 - i) } return data(cs, S, extra) };
const fresh = (n, extra = {}) => data(Array.from({ length: n }, () => card()), {}, extra);

test("ogni impostazione ha spiegazione e valore consigliato; i default sono quelli consigliati", () => {
  const app = makeApp({ now: NOW, data: data([]) });
  const bad = app.run("SETS.filter(x=>!x.l||!x.h||x.def===undefined||!SEZ[x.s]&&x.t!='flt').map(x=>x.k)");
  assert.deepEqual(bad, []);
  assert.equal(app.run("SETS.every(x=>JSON.stringify(gp(D.set,x.k))===JSON.stringify(x.def))"), true);
  assert.equal(app.run("D.set.profile"), "consigliato");
  assert.equal(app.run("SETS.every(x=>setValid(x,x.def)!==undefined)"), true, "ogni default è valido");
});

test("nuove al giorno e ripassi al giorno limitano davvero la coda", () => {
  const a = makeApp({ now: NOW, data: fresh(30) });
  assert.equal(ids(a).length, 10);
  a.run("setVal('newPerDay',4)");
  assert.equal(ids(a).length, 4);
  const b = makeApp({ now: NOW, data: due(30) });
  b.run("setVal('revPerDay',7)");
  assert.equal(ids(b).length, 7);
});

test("mix nuove/ripassi segue mixEvery", () => {
  const cs = [], S = {}, old = NOW - 9 * DAY;
  for (let i = 0; i < 6; i++) { const c = card(); cs.push(c); S[c.id] = st(old, old, NOW - 1000 - i) }
  for (let i = 0; i < 3; i++) cs.push(card());
  const app = makeApp({ now: NOW, data: data(cs, S, { set: { spacing: 0 } }) });
  const pat = () => app.run("queue().map(x=>x.st?'R':'N').join('')");
  app.run("setVal('mixEvery',2)"); assert.equal(pat(), "RRNRRNRRN");
  app.run("setVal('mixEvery',3)"); assert.equal(pat(), "RRRNRRRNN");
});

test("ritenzione: più alta = intervallo più corto", () => {
  const iv = r => { const c = card(), old = NOW - 5 * DAY; const app = makeApp({ now: NOW, data: data([c], { [c.id]: st(old, old, NOW - 1) }) }); app.run(`setVal('ret',${r})`); app.run("REV=1;go('home');ans(3)"); return app.D().srs[c.id].due - NOW };
  assert.ok(iv(.95) < iv(.85));
});

test("ordine di sblocco: la seconda versione è quella scelta", () => {
  const c = card(), old = NOW - 3 * DAY;
  const app = makeApp({ now: NOW, voices: ZH, data: data([c], { [c.id]: st(old, old, NOW + 5 * DAY) }) });
  assert.deepEqual(ids(app), [c.id + "|production"]);
  app.run("setMove(2)");
  assert.deepEqual(app.D().set.skillOrder, ["recognition", "pinyin", "production", "listening"]);
  assert.deepEqual(ids(app), [c.id + "|pinyin"]);
  app.run("setVal('skillOrder',['recognition','recognition','pinyin','listening'])");
  assert.equal(app.D().set.skillOrder[2], "production", "ordine non valido ignorato");
});

test("orario di inizio del giorno: alle 2 di notte si è ancora nel giorno precedente", () => {
  /* ore locali: il giorno di studio segue l'orologio del dispositivo, in qualunque fuso */
  const night = new Date(2026, 11, 4, 2).getTime();
  const app = makeApp({ now: night, data: fresh(1) });
  assert.equal(app.run("t0()"), new Date(2026, 11, 3, 4).getTime(), "consigliato: il giorno inizia alle 4");
  app.run("setVal('dayStart',0)");
  assert.equal(app.run("t0()"), new Date(2026, 11, 4, 0).getTime());
  /* conteggio: una carta nuova studiata alle 23 conta per lo stesso giorno di studio delle 2 */
  const c = card(), c2 = card();
  const b = makeApp({ now: night, data: data([c, c2], {}, { set: { newPerDay: 1 }, log: [{ t: night - 3 * 36e5, id: "x", k: "s", sk: "recognition", g: 3, ok: 1, n: 1 }] }) });
  assert.equal(ids(b).length, 0);
  b.run("setVal('dayStart',0)");
  assert.equal(ids(b).length, 1);
});

test("durata massima della sessione: propone la pausa, si può continuare", () => {
  const app = makeApp({ now: NOW, data: due(10) });
  app.run("setVal('sessionMax',5);REV=1;go('home');ans(3)");
  for (let i = 1; i <= 3; i++) { app.setNow(NOW + i * 2 * 6e4); app.run("ans(3)") }
  app.run("render()");
  assert.match(app.main(), /Pausa\?/);
  assert.doesNotMatch(app.main(), /id=card/, "carta nascosta durante la pausa");
  app.run("RUN.more=1;render()");
  assert.match(app.main(), /id=card/, "Continua comunque");
  app.setNow(NOW + 60 * 6e4); app.run("RUN.more=0;ans(3);render()");
  assert.doesNotMatch(app.main(), /Pausa\?/, "dopo 30 minuti di stacco la sessione riparte");
});

test("profili: cambiano i valori del ripasso; una modifica diventa Personalizzato e resta salvata", () => {
  const app = makeApp({ now: NOW, data: fresh(30) });
  app.run("setProfile('intensivo')");
  assert.equal(app.D().set.newPerDay, 20); assert.equal(app.D().set.ret, .92);
  assert.equal(ids(app).length, 20);
  app.run("setProfile('ripasso')");
  assert.equal(ids(app).length, 0, "solo ripasso: nessuna nuova");
  app.run("setVal('newPerDay',3)");
  assert.equal(app.D().set.profile, "custom");
  app.run("setProfile('consigliato')");
  assert.equal(app.D().set.newPerDay, 10);
  app.run("setProfile('custom')");
  assert.equal(app.D().set.newPerDay, 3);
  assert.equal(app.D().set.revPerDay, 300);
});

test("Ripristina consigliato: per sezione e per tutto", () => {
  const app = makeApp({ now: NOW, data: fresh(3) });
  app.run("setVal('newPerDay',50);setVal('accent','blu');setVal('gest.lb',4);setVal('keys.1','a')");
  app.run("setReset('asp')");
  assert.equal(app.D().set.accent, "rosso");
  assert.equal(app.D().set.newPerDay, 50, "le altre sezioni non cambiano");
  app.run("setReset('rip')");
  assert.equal(app.D().set.newPerDay, 10); assert.equal(app.D().set.profile, "consigliato");
  app.run("setReset()");
  assert.equal(app.run("SETS.every(x=>JSON.stringify(gp(D.set,x.k))===JSON.stringify(x.def))"), true);
});

test("esporta e importa le impostazioni (valori non validi ignorati)", () => {
  const a = makeApp({ now: NOW, data: fresh(3) });
  a.run("setVal('newPerDay',17);setVal('tones','off');setVal('ro.max',5)");
  const txt = a.run("setExport()");
  const o = JSON.parse(txt);
  assert.equal(o.tipo, "impostazioni"); assert.equal(o.set.cards, undefined);
  assert.equal(o.set.newPerDay, 17);
  const b = makeApp({ now: NOW, data: fresh(3) });
  o.set.ret = 5; o.set.accent = "fucsia";
  const r = b.run(`setImport(${JSON.stringify(JSON.stringify(o))})`);
  assert.equal(r.bad, 1, "colore inesistente ignorato");
  assert.equal(b.D().set.newPerDay, 17); assert.equal(b.D().set.tones, "off"); assert.equal(b.D().set.ro.max, 5);
  assert.equal(b.D().set.ret, .97, "fuori limite: riportato al massimo"); assert.equal(b.D().set.accent, "rosso");
  assert.equal(b.D().cards.length, 3, "i dati non cambiano");
  assert.equal(b.run("setImport('non json')"), null);
});

test("gesti: mappa e sensibilità; tasti rapidi; vibrazione", () => {
  const app = makeApp({ now: NOW, data: due(3) });
  assert.equal(app.run("swipeRating(-100,70)"), 1);
  assert.equal(app.run("swipeRating(100,-70)"), 4);
  assert.equal(app.run("swipeRating(70,50)"), 0);
  app.run("setVal('gest.lb',3);setVal('swipe',60)");
  assert.equal(app.run("swipeRating(-70,50)"), 3);
  app.run("setVal('keys.4','e');REV=1;go('home')");
  let vib = 0; app.ctx.navigator.vibrate = () => vib++;
  const keyHandler = app.run("D.set.keys");
  assert.equal(keyHandler[4], "e");
  app.run("ans(4)"); assert.equal(vib, 1);
  app.run("setVal('vibrate',false);ans(3)"); assert.equal(vib, 1);
});

test("fronte e retro configurabili per versione", () => {
  const c = card({ zh: "茶", py: "chá", it: "tè", ex: "我喝茶。" });
  const app = makeApp({ now: NOW, data: data([c]) });
  const back = () => app.run(`cardFace(D.cards[0],"recognition",1)`);
  assert.match(back(), /我喝茶/); assert.match(back(), /tè/);
  app.run("setFace('recognition','back','ex');setFace('recognition','back','it')");
  assert.doesNotMatch(back(), /我喝茶/); assert.doesNotMatch(back(), /tè/);
  assert.match(app.run(`cardFace(D.cards[0],"recognition",0)`), /Ascolta/, "fronte: audio consigliato");
  app.run("setFace('recognition','front','snd')");
  assert.doesNotMatch(app.run(`cardFace(D.cards[0],"recognition",0)`), /Ascolta/);
  app.run("setVal('faces.pinyin',{front:['py'],back:['it']})");
  assert.deepEqual(app.D().set.faces.pinyin, { front: [], back: ["it"] }, "il pinyin non può stare sul fronte della versione Pinyin");
});

test("audio: voce scelta, velocità, riproduzione automatica sul retro", () => {
  const c = card({ zh: "茶" }), old = NOW - 5 * DAY;
  const app = makeApp({ now: NOW, voices: ZH, data: data([c], { [c.id]: st(old, old, NOW - 1) }) });
  let last; app.ctx.speechSynthesis.speak = u => { last = u };
  app.run("setVal('voice','Meijia');setVal('rate',0.7);speak('茶')");
  assert.equal(last.voice.name, "Meijia"); assert.equal(last.rate, .7);
  last = null; app.run("setVal('autoplay','back');REV=1;go('home')"); assert.equal(last, null, "fronte: niente audio");
  app.run("flip=1;render()"); assert.equal(last && last.text, "茶");
});

test("esercizi: numero di esche e formato dell'elenco per l'AI", () => {
  const cs = Array.from({ length: 8 }, (_, i) => card({ it: "parola " + i, py: "p" + i }));
  const app = makeApp({ now: NOW, data: data(cs, {}, { set: { types: ["tr"] } }) });
  app.run("setVal('choices',5);Q=mkEx()"); assert.equal(app.run("Q.o.length"), 6);
  app.run("setVal('choices',1);Q=mkEx()"); assert.equal(app.run("Q.o.length"), 2);
  assert.equal(app.run("draftLine({zh:'茶',py:'chá',it:'tè'})"), "茶 ; chá ; tè");
  app.run("setVal('aiFmt','zh')");
  assert.equal(app.run("draftLine({zh:'茶',py:'chá',it:'tè'})"), "茶");
});

test("migrazione v8 → v9: nessuna impostazione persa, profilo dedotto", () => {
  const mk = set => data([card()], {}, { schemaVersion: 8, set });
  const a = makeApp({ now: NOW, data: mk({ newPerDay: 25, revPerDay: 100, ret: .9, theme: "dark", rate: .7, ro: { max: 6 }, excl: ["HSK 2"], prompt: "mio prompt" }) });
  const s = a.D().set;
  assert.equal(s.newPerDay, 25); assert.equal(s.theme, "dark"); assert.equal(s.rate, .7); assert.equal(s.prompt, "mio prompt");
  assert.deepEqual(s.excl, ["HSK 2"]); assert.equal(s.ro.max, 6); assert.equal(s.ro.decoys, 0, "sottovoce mancante = consigliata");
  assert.equal(s.profile, "custom"); assert.equal(s.custom.newPerDay, 25);
  assert.ok(Object.keys(a.store).some(k => /^hanzisrs\.backup-v\d+-/.test(k)), "backup prima della migrazione");
  const b = makeApp({ now: NOW, data: mk({ newPerDay: 10, revPerDay: 100, ret: .9, mixEvery: 3, skillGap: 1 }) });
  assert.equal(b.D().set.profile, "consigliato");
});
