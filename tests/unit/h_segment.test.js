/* Blocco H: scomposizione in parole e nuovo Riordina */
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 3, 10);
const lines = f => fs.readFileSync(path.join(__dirname, "..", "data", f), "utf8").trim().split("\n");
const HSK = lines("frasi_hsk1.txt"), TXT = lines("testi.txt");
const seg = (app, t) => app.run(`segWords(${JSON.stringify(t)})`);

/* Controllo a mano: scomposizioni attese per una parte delle frasi */
const EXP = {
  "我每天喝咖啡。": "我|每天|喝|咖啡|。",
  "我是中国人。": "我|是|中国人|。",
  "他在北京工作。": "他|在|北京|工作|。",
  "我想去商店买东西。": "我|想|去|商店|买东西|。",
  "你会说汉语吗？": "你|会|说|汉语|吗|？",
  "我的朋友是老师。": "我|的|朋友|是|老师|。",
  "我们坐出租车去火车站。": "我们|坐|出租车|去|火车站|。",
  "你喜欢吃米饭吗？": "你|喜欢|吃|米饭|吗|？",
  "桌子上有一本书。": "桌子|上|有|一|本|书|。",
  "我很高兴认识你。": "我|很|高兴|认识|你|。",
  "我爸爸在学校开车。": "我|爸爸|在|学校|开车|。",
  "星期六我们去飞机场。": "星期六|我们|去|飞机场|。"
};

test("30 frasi HSK1: la ricomposizione restituisce esattamente il testo", () => {
  const app = makeApp({ now: NOW, data: data([]) });
  assert.equal(HSK.length, 30);
  HSK.forEach(t => assert.equal(seg(app, t).join(""), t));
});

test("controllo a mano di 12 frasi su 30", () => {
  const app = makeApp({ now: NOW, data: data([]) });
  for (const [t, e] of Object.entries(EXP)) assert.equal(seg(app, t).join("|"), e, t);
});

test("10 testi corti: divisi in frasi e poi in parole, ricomposizione esatta", () => {
  const app = makeApp({ now: NOW, data: data([]) });
  assert.equal(TXT.length, 10);
  TXT.forEach(t => {
    const T = seg(app, t), S = app.run(`splitSents(${JSON.stringify(T)})`);
    assert.equal(T.join(""), t);
    assert.equal(S.map(s => s.join("")).join(""), t.replace(/\s/g, ""));
    assert.ok(S.length >= 1 && S.length <= 4, t);
  });
});

test("ripiego senza Intl.Segmenter: massima corrispondenza con lessico e lista CEDICT", () => {
  const app = makeApp({ now: NOW, data: data([]), noSegmenter: true });
  assert.equal(app.run("typeof Intl.Segmenter"), "undefined");
  HSK.concat(TXT).forEach(t => assert.equal(seg(app, t).join(""), t));
  assert.equal(seg(app, "我们坐出租车去火车站。").join("|"), "我们|坐|出租车|去|火车站|。");
});

test("le parole dell'utente contano; senza lista CEDICT restano almeno quelle", () => {
  const app = makeApp({ now: NOW, data: data([card({ zh: "喝水", py: "hē shuǐ", it: "bere acqua" })]), noWords: true, noSegmenter: true });
  assert.equal(seg(app, "我想喝水。").join("|"), "我|想|喝水|。");
});

test("pinyin: dal lessico dell'utente, altrimenti pinyin-pro sul contesto; mai inventato", () => {
  const app = makeApp({ now: NOW, data: data([card({ zh: "银行", py: "yínháng (mia)", it: "banca" })]) });
  const T = seg(app, "我去银行。");
  const P = app.run(`segPy(${JSON.stringify(T)})`);
  assert.deepEqual(T, ["我", "去", "银行", "。"]);
  assert.deepEqual(P, ["wǒ", "qù", "yínháng (mia)", ""]);
  assert.deepEqual(app.run(`segPy(["行长"])`), ["háng zhǎng"]);
});

test("correzione manuale: si salva in seg e Riordina la usa", () => {
  const s = { id: "s1", src: "esterno", zh: "我每天喝咖啡。", py: "", it: "Bevo caffè ogni giorno", lv: 1, tg: "" };
  const app = makeApp({ now: NOW, data: data([], {}, { sents: [s] }) });
  app.run("segOpen('s:s1');SEGED=segOf(segItem(eid));SEGSEL=1");
  app.run("segSplit(1)");
  app.run("SEGSEL=3;segJoin()");
  app.run("segSave()");
  assert.deepEqual(app.D().sents[0].seg, ["我", "每", "天", "喝咖啡", "。"]);
  app.run("LV=1;RO=newRo()");
  assert.deepEqual(app.run("RO.W"), ["我", "每", "天", "喝咖啡"]);
  app.run("segReset()");
  assert.equal(app.D().sents[0].seg, undefined);
  /* una scomposizione che non ricompone più il testo viene ignorata */
  app.run("D.sents[0].seg=['我','喝'];RO=newRo()");
  assert.deepEqual(app.run("RO.W"), ["我", "每天", "喝", "咖啡"]);
});

test("Riordina: tessere-parola, ordine giusto, variante con il tempo, errore solo sulle parole fuori posto", () => {
  const s = { id: "s1", src: "esterno", zh: "我每天喝咖啡。", py: "", it: "Bevo caffè ogni giorno", lv: 1, tg: "" };
  const cs = [card({ zh: "咖啡", py: "kāfēi", it: "caffè" }), card({ zh: "喝", py: "hē", it: "bere" }), card({ zh: "每天", py: "měitiān", it: "ogni giorno" })];
  const old = NOW - 5 * DAY, S = {};
  cs.forEach(c => { S[c.id] = st(old, old, NOW + DAY); S[c.id + ":production"] = st(old, old, NOW + 9 * DAY) });
  const app = makeApp({ now: NOW, data: data(cs, S, { sents: [s] }) });
  const order = ws => { app.run("RO=newRo();RO.board=[];RO.bank=RO.tiles.map((_,i)=>i)"); ws.forEach(w => app.run(`roTo(RO.tiles.findIndex((t,i)=>t.w==${JSON.stringify(w)}&&!RO.board.includes(i)))`)) };
  app.run("LV=1");
  order(["我", "每天", "喝", "咖啡"]);
  assert.equal(app.run("RO.ok"), 1);
  order(["每天", "我", "喝", "咖啡"]);
  assert.equal(app.run("RO.ok"), 1, "complemento di tempo all'inizio: accettato");
  assert.equal(app.run("RO.alt"), true);
  const before = JSON.stringify(app.D().srs);
  order(["我", "每天", "咖啡", "喝"]);
  assert.equal(app.run("RO.ok"), 0);
  const D1 = app.D();
  assert.ok(D1.srs[cs[0].id + ":production"].due < NOW + 9 * DAY, "咖啡 fuori posto: Again");
  assert.ok(D1.srs[cs[1].id + ":production"].due < NOW + 9 * DAY, "喝 fuori posto: Again");
  assert.equal(D1.srs[cs[2].id + ":production"].due, NOW + 9 * DAY, "每天 al posto giusto: invariata");
  assert.equal(D1.srs[cs[0].id].due, NOW + DAY, "riconoscimento invariato");
  app.run("roWasRight()");
  const noU = x => JSON.stringify(x, (k, v) => k == "u" ? undefined : v);
  assert.equal(noU(app.D().srs), noU(JSON.parse(before)), "«era corretto» annulla l'errore (u = momento del ripristino)");
  assert.equal(app.D().log.at(-1).ok, 1);
});

test("Riordina: esche e numero massimo di parole", () => {
  const sents = [{ id: "a", zh: "我每天喝咖啡。", it: "x", lv: 1 }, { id: "b", zh: "我们坐出租车去火车站。", it: "y", lv: 1 }];
  const app = makeApp({ now: NOW, data: data([], {}, { sents, set: { ro: { max: 4, decoys: 2, py: 0, it: 1 } } }) });
  app.run("LV=1;RO=newRo()");
  assert.equal(app.run("RO.s.id"), "a", "solo la frase con al massimo 4 parole");
  assert.equal(app.run("RO.tiles.filter(t=>t.decoy).length"), 2);
  assert.equal(app.run("RO.tiles.filter(t=>!t.decoy).map(t=>t.w).join('')"), "我每天喝咖啡");
});

test("importazione frasi: scomposte subito, dubbie segnalate, righe scartate", async () => {
  const app = makeApp({ now: NOW, data: data([]) });
  await app.run(`impSents(${JSON.stringify("我每天喝咖啡,wǒ měitiān hē kāfēi,Bevo il caffè ogni giorno,1,喝\n他在北京工作,tā zài Běijīng gōngzuò,Lui lavora a Pechino,1,上海\nriga,senza,livello")})`);
  const D = app.D();
  assert.equal(D.sents.length, 2);
  assert.deepEqual(D.sents[0].seg, ["我", "每天", "喝", "咖啡"]);
  const R = app.run("SIMP");
  assert.equal(R.bad.length, 1);
  assert.equal(R.warn.length, 1);
  assert.match(R.warn[0].why, /上海/);
});

test("il vecchio riordino per caratteri non esiste più", () => {
  const app = makeApp({ now: NOW, data: data([]) });
  ["ordPick", "ordUndo", "ordCheck", "clean"].forEach(f => assert.equal(app.run("typeof " + f), "undefined", f));
  assert.equal(app.run("EX.order"), undefined);
});
