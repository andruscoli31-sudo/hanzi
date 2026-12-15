/* Fasi B + C: pannello dei toni nel ripasso e nel Ripasso infinito, scrittura obbligatoria (carattere → pad e toni, carattere mostrato
   → pinyin e toni), valutazione suggerita che si conferma, registro separato (k:"c" caratteri, k:"t" toni), tratti difficili,
   statistiche «Scrittura e toni» in sola lettura, CSV dei caratteri, migrazioni.
   Fase B nuova (v21): interruttore «Disegna i toni» sulla carta, pannello dentro la carta, tastiera ↔ disegno, frecce tra i caratteri */
const test = require("node:test"), assert = require("node:assert");
const fs = require("fs"), path = require("path");
const { makeApp, card, st, data, DAY } = require("../harness");
const ROOT = path.resolve(__dirname, "..", "..");
const NOW = Date.UTC(2026, 11, 15, 18), SZ = 300;
const line = (a, b) => { const o = []; for (let k = 0; k <= 12; k++) o.push([a[0] + (b[0] - a[0]) * k / 12, a[1] + (b[1] - a[1]) * k / 12]); return o };
const G = { 1: [line([40, 150], [260, 150])], 2: [line([60, 240], [240, 60])], 3: [line([60, 80], [150, 230]).concat(line([150, 230], [240, 80]).slice(1))], 4: [line([60, 60], [240, 240])], 5: [[[150, 150]]] };
const draw = (app, t) => app.run(`tnDraw(${JSON.stringify(G[t])},${SZ})`);
const J = x => JSON.parse(JSON.stringify(x));
/* Mazzo: carta «a» (你好) in Riconoscimento da ripassare; carta «m» (猫) in Produzione da ripassare se sk = "production" */
function deck(set = {}, sk = "recognition", extra = {}) {
  const C = [card({ id: "a", zh: "你好", py: "nǐ hǎo", it: "ciao" }), card({ id: "m", zh: "猫", py: "māo", it: "gatto" }), card({ id: "x", zh: "好", py: "???", it: "bene" })];
  const S = sk == "production" ? { "m:production": st(NOW - 9 * DAY, NOW - 5 * DAY, NOW - 1000), m: st(NOW - 20 * DAY, NOW - 10 * DAY, NOW + 9 * DAY), a: st(NOW - 20 * DAY, NOW - 10 * DAY, NOW + 9 * DAY) }
    : sk == "x" ? { x: st(NOW - 9 * DAY, NOW - 5 * DAY, NOW - 1000) } : { a: st(NOW - 9 * DAY, NOW - 5 * DAY, NOW - 1000) };
  return data(C, S, Object.assign({ schemaVersion: 21, log: [], set: Object.assign({ skills: ["recognition", "production"], hskAuto: false, skillOrder: ["recognition", "production", "pinyin", "listening"] }, set) }, extra));
}
const STROKES = fs.readFileSync(path.join(ROOT, "vendor", "hanzi-strokes.js"), "utf8");
const withPad = app => { app.run(STROKES); app.run("loadStrokes();setTimeout=(f)=>{f();return 0}"); return app };
const fake = (app, ch, o = {}) => JSON.parse(app.run(`(()=>{let s=7;const r=()=>(s=(s*16807)%2147483647)/2147483647;
  const l=window.__L||(window.__L=new Map(${JSON.stringify(JSON.parse(STROKES.slice(STROKES.indexOf("=") + 1, STROKES.lastIndexOf(";"))).split("\n").filter(l => "猫水你好".includes(l[0])).map(l => [l[0], l.slice(1)]))}));
  const t=l.get(${JSON.stringify(ch)}),S=[];for(let k=0;k<t.length;k+=10){const p=[];for(let j=0;j<5;j++)p.push([HZA.indexOf(t[k+j*2])*16*.3+40+(r()-.5)*8,HZA.indexOf(t[k+j*2+1])*16*.3+30+(r()-.5)*8]);S.push(p)}
  ${o.drop ? "S.splice(1,1);" : ""}return JSON.stringify(S)})()`));

test("valutazione suggerita (rvSug): caratteri, toni, tempo", () => {
  const app = makeApp({ now: NOW });
  const s = (ch, tn, ms) => app.run(`rvSug(${JSON.stringify(ch)},${JSON.stringify(tn)},${ms})`);
  const ok = { ok: 1, lt: null }, no = { ok: 0, lt: null }, lettere = { ok: 1, lt: 0 };
  assert.equal(s(null, null, 0), 0, "niente da suggerire");
  assert.equal(s(null, [ok, ok], 20000), 3, "toni giusti, lento → Good");
  assert.equal(s(null, [ok, ok], 5000), 4, "toni giusti, veloce → Easy");
  assert.equal(s(null, [ok, ok], 0), 3, "tempo sconosciuto → Good");
  assert.equal(s(null, [ok, no], 5000), 2, "un tono su due sbagliato → Hard");
  assert.equal(s(null, [no, no], 5000), 1, "tutti sbagliati → Again");
  assert.equal(s(null, [ok, lettere], 5000), 2, "lettere sbagliate contano come errore");
  assert.equal(s(["ok"], [ok], 3000), 4);
  assert.equal(s(["inc"], [ok], 3000), 3, "incerto: non penalizza ma niente Easy");
  assert.equal(s(["na"], null, 1000), 3);
  assert.equal(s(["no"], [ok], 1000), 1, "carattere sbagliato → Again");
  assert.equal(s(["ok", "miss"], [ok, ok], 1000), 1, "carattere non scritto → Again");
});

/* Mazzo con una parola di due caratteri (你好) in Produzione da ripassare */
const deck2 = (set = {}) => data([card({ id: "a", zh: "你好", py: "nǐ hǎo", it: "ciao" })], { "a:production": st(NOW - 9 * DAY, NOW - 5 * DAY, NOW - 1000), a: st(NOW - 20 * DAY, NOW - 10 * DAY, NOW + 9 * DAY) },
  { schemaVersion: 21, log: [], set: Object.assign({ skills: ["recognition", "production"], hskAuto: false, skillOrder: ["recognition", "production", "pinyin", "listening"] }, set) });
const rev = app => { app.run("REV=1;flip=0;go('home')"); return app.main() };

test("interruttore «Disegna i toni»: spento di default sopra i pulsanti; acceso → carta ridotta con animazione e guida chiusa; spento → carta normale", () => {
  const app = makeApp({ now: NOW, data: deck() });
  assert.equal(app.run("D.set.rvDraw"), false); assert.equal(app.run("D.set.rvWrite"), false);
  let h = rev(app);
  assert.ok(h.includes("class=rvsw") && h.indexOf("Disegna i toni") < h.indexOf("class=rate") && h.indexOf("id=card") < h.indexOf("class=rvsw"), "interruttore tra la carta e i pulsanti");
  assert.ok(!h.includes("checked") && !h.includes("class=rvp") && h.includes('class="card"') && h.includes("<p><small>Tocca la carta"), "spento: ripasso come prima");
  assert.equal(app.run("TN"), null);
  app.run("rvToggle()");
  h = app.main();
  assert.equal(app.run("D.set.rvDraw"), true);
  assert.ok(h.includes('class="card dr rvin"') && h.includes("checked") && h.includes("class=rvp") && h.includes("<canvas id=tnc"), "acceso: carta ridotta con animazione, pannello dentro la carta");
  assert.ok(h.indexOf("class=rvp") < h.indexOf("class=rvsw"), "il pannello è dentro la carta");
  assert.ok(h.includes("<summary>Funzionamento gestures</summary><p><small>Tocca la carta") && h.includes("• punto = tono neutro"), "guida dei gesti chiusa, con il punto = neutro");
  app.run("render()");
  assert.ok(app.main().includes('class="card dr"'), "l'animazione parte una volta sola");
  app.run("GSTO=true;render()"); assert.ok(app.main().includes("<details class=gst open "), "la guida si riapre e resta aperta");
  /* resta tra le sessioni: nuova apertura dell'app con gli stessi dati */
  const b = makeApp({ now: NOW, storage: Object.assign({}, app.store) });
  assert.ok(rev(b).includes("class=rvp") && b.run("!!D.set.rvDraw"));
  app.run("rvToggle()");
  h = app.main();
  assert.ok(!app.run("D.set.rvDraw") && app.run("TN") === null && h.includes('class="card rvout"') && !h.includes("class=rvp"), "spento: pannello chiuso, carta normale");
  app.run("go('set')");
  assert.ok(app.main().includes("Disegna i toni") && app.main().includes("Scrittura obbligatoria"), "voci in Impostazioni");
});

test("tastiera ↔ disegno, Pulisci e Suggerimento", () => {
  const app = makeApp({ now: NOW, data: deck({ rvDraw: true }) });
  let h = rev(app);
  assert.ok(h.includes(">Pulisci<") && h.includes(">Tastiera<") && h.includes(">Suggerimento<") && h.includes(">Verifica<"));
  assert.ok(h.includes(">1</button>") && h.includes(">2</button>") && !h.includes(">ni<"), "senza lettere le sillabe non si vedono");
  draw(app, 3);
  assert.ok(app.main().includes(">ˇ</button>"), "tono disegnato sulla prima sillaba");
  app.run("tnSel(0);rvClean()"); assert.equal(app.run("TN.tones[0]"), undefined, "Pulisci toglie il tono della sillaba scelta");
  app.run("rvKb()"); h = app.main();
  assert.ok(h.includes("<input id=tnin") && h.includes(">Disegna toni<") && !h.includes("id=tnc"), "«Tastiera» apre il campo, il pulsante diventa «Disegna toni»");
  assert.ok(/class=rvpa><input id=tnin/.test(h), "stesso riquadro del disegno");
  app.run("tnLetters('nihao')"); assert.equal(app.run("tnM()"), "lettere");
  app.run("rvKb()"); h = app.main();
  assert.ok(h.includes("<canvas id=tnc") && h.includes(">Tastiera<") && h.includes(">ni</button>") && h.includes(">hao</button>"), "«Disegna toni» torna al disegno con le sillabe scritte");
  app.run("rvKb();rvClean()"); assert.equal(app.run("TN.letters"), "", "Pulisci con la tastiera svuota il campo");
  /* Suggerimento: pinyin senza segni, la valutazione suggerita non va oltre «Bene» */
  const b = makeApp({ now: NOW, data: deck({ rvDraw: true }) });
  rev(b); b.run("rvHint()"); h = b.main();
  assert.ok(h.includes(">ni</button>") && h.includes(">hao</button>") && /onclick="rvHint\(\)" disabled/.test(h));
  b.setNow(NOW + 3000); draw(b, 3); draw(b, 3); b.run("rvVerify()");
  assert.equal(b.run("TN.sug"), 3); assert.ok(b.main().includes("con il suggerimento"));
});

test("ripasso: Verifica suggerisce, FSRS cambia solo alla conferma, toni nel registro (x:ripasso)", () => {
  const app = makeApp({ now: NOW, data: deck({ rvDraw: true }) });
  rev(app);
  const srs0 = JSON.stringify(app.run("D.srs"));
  app.setNow(NOW + 20000);
  draw(app, 3); draw(app, 3); app.run("rvVerify()");
  assert.equal(app.run("TN.sug"), 3); assert.equal(app.run("flip"), 1, "la carta si gira e mostra la risposta");
  let h = app.main();
  assert.ok(h.includes('class="g3 sug" onclick=ans(3)') && h.includes("Valutazione suggerita: <b>Bene (Good)</b>") && h.includes("✓ Toni corretti"));
  assert.ok(h.indexOf("✓ Toni corretti") < h.indexOf("class=rvsw"), "esito dentro la carta");
  assert.equal(JSON.stringify(app.run("D.srs")), srs0, "nessun cambio di FSRS senza conferma");
  assert.deepEqual(J(app.run("D.log")).map(l => [l.k, l.id, l.zh, l.sy, l.e, l.g, l.ok, l.m, l.x]), [["t", "a", "你", "ni", 3, 3, 1, "solo", "ripasso"], ["t", "a", "好", "hao", 3, 3, 1, "solo", "ripasso"]]);
  app.run("ans(3)");
  assert.notEqual(JSON.stringify(app.run("D.srs")), srs0, "conferma: FSRS aggiornato");
  assert.equal(J(app.run("D.log")).filter(l => l.k == "s").length, 1);
  /* errori → Difficile o Non la so */
  const e = makeApp({ now: NOW, data: deck({ rvDraw: true }) });
  rev(e); draw(e, 3); draw(e, 4); e.run("rvVerify()"); assert.equal(e.run("TN.sug"), 2);
  e.run("flip=0;TN=null;render()"); draw(e, 1); draw(e, 1); e.run("rvVerify()");
  assert.equal(e.run("TN.sug"), 1); assert.ok(e.main().includes('class="g1 sug" onclick=ans(1)'));
  /* retro prima della verifica: il pannello non c'è, la risposta è visibile; torna sul fronte */
  e.run("flip=0;TN=null;render();doFlip()"); assert.ok(!e.main().includes("class=rvp"));
  e.run("doFlip()"); assert.ok(e.main().includes("class=rvp"));
  /* carta senza pinyin leggibile: messaggio nel pannello */
  const x = makeApp({ now: NOW, data: deck({ rvDraw: true }, "x") });
  assert.ok(rev(x).includes("non ha un pinyin leggibile"));
});

test("modalità carattere: frecce tra i caratteri, stesso riquadro, verifica carattere per carattere, esito della parola alla fine", () => {
  const app = withPad(makeApp({ now: NOW, voices: [{ lang: "zh-CN" }], data: deck2({ rvDraw: true }) }));
  let h = rev(app);
  assert.equal(app.run("CURSK"), "production");
  assert.ok(app.run("TN.step") == "ch" && h.includes('class="rvp ch"') && h.includes("Carattere 1 di 2") && /class=rvpa><canvas id=padc/.test(h) && h.includes("ciao"), "pad nello stesso riquadro, si vede la traduzione");
  assert.ok(h.includes('onclick="rvGo(1)"') && !h.includes('onclick="rvGo(-1)"'), "solo la freccia a destra sul primo carattere");
  const S1 = fake(app, "你");
  app.run(`PAD.S=${JSON.stringify(S1)};rvGo(1)`); h = app.main();
  assert.ok(h.includes("Carattere 2 di 2") && h.includes('onclick="rvGo(-1)"') && !h.includes('onclick="rvGo(1)"') && app.run("PAD.S.length") == 0);
  app.run("rvGo(-1)"); assert.equal(app.run("PAD.S.length"), S1.length, "tornando indietro i tratti ci sono ancora");
  assert.equal(J(app.run("D.log")).length, 0, "nessun esito prima della verifica");
  app.run(`rvGo(1);PAD.S=${JSON.stringify(fake(app, "好"))}`);
  app.setNow(NOW + 3000); app.run("rvVerify()");
  let L = J(app.run("D.log"));
  assert.deepEqual(L.map(l => [l.k, l.id, l.zh, l.got, l.v, l.ok, l.x]), [["c", "a", "你", "你", "ok", 1, "ripasso"], ["c", "a", "好", "好", "ok", 1, "ripasso"]], "un esito per carattere");
  assert.equal(L[0].ms, 3000); assert.ok(Array.isArray(L[0].bs));
  h = app.main();
  assert.ok(app.run("TN.step") == "tn" && h.includes("Ora i toni") && /class=rvpa><canvas id=tnc/.test(h), "poi i toni, stesse proporzioni");
  draw(app, 3); draw(app, 3); app.run("rvVerify()");
  assert.equal(app.run("TN.sug"), 4, "tutto giusto e veloce → Facile");
  h = app.main();
  assert.ok(h.includes("✓ Parola giusta") && h.includes("1. ✓ corretto") && h.includes("2. ✓ corretto") && h.includes('class="g4 sug" onclick=ans(4)'));
  /* secondo carattere non scritto → esito della parola sbagliato, Non la so */
  const b = withPad(makeApp({ now: NOW, voices: [{ lang: "zh-CN" }], data: deck2({ rvDraw: true }) }));
  rev(b); b.run(`PAD.S=${JSON.stringify(fake(b, "你"))};rvVerify()`);
  assert.deepEqual(J(b.run("D.log")).map(l => [l.v, l.ok]), [["ok", 1], ["miss", 0]]);
  draw(b, 3); draw(b, 3); b.run("rvVerify()");
  assert.equal(b.run("TN.sug"), 1); assert.ok(b.main().includes("✗ Parola sbagliata") && b.main().includes("✗ non scritto"));
  /* tastiera al posto del disegno */
  const c = makeApp({ now: NOW, data: deck2({ rvDraw: true }) });
  rev(c); c.run("rvKb()"); h = c.main();
  assert.ok(/class=rvpa><input id=padtxt/.test(h) && h.includes(">Scrivi a mano<"));
  c.run("PAD.txt='你好';rvVerify()");
  assert.deepEqual(J(c.run("D.log")).map(l => [l.k, l.zh, l.got, l.v, "bs" in l]), [["c", "你好", "你好", "ok", false]]);
});

test("Ripasso infinito: pannello solo nel registro (x:infinito), D.srs mai toccato, interruttore anche qui", () => {
  const app = makeApp({ now: NOW, data: deck({ rvDraw: true }) });
  const srs0 = JSON.stringify(app.run("D.srs"));
  app.run("FRF.sk='recognition';frOpen();render()");
  assert.equal(app.run("FRF.cur.c.id"), "a", "l'unica parola studiata");
  let h = app.main();
  assert.ok(app.run("TN.x") == "infinito" && h.includes('class="card inf dr"') && h.includes("class=rvp") && h.includes("class=rvsw") && h.includes("onclick=frAns(3)"));
  draw(app, 3); draw(app, 3); app.run("rvVerify()");
  assert.equal(app.run("FRF.back"), 1); assert.ok(app.main().includes("Nel Ripasso infinito non cambia il ripasso programmato") && app.main().includes('class="g3 sug" onclick=frAns(3)'));
  assert.deepEqual(J(app.run("D.log")).map(l => [l.k, l.x, l.ok]), [["t", "infinito", 1], ["t", "infinito", 1]]);
  app.run("frAns(3)");
  assert.equal(JSON.stringify(app.run("D.srs")), srs0, "D.srs mai toccato");
  assert.ok(app.run("!TN||TN.done==0&&!TN.res"), "carta successiva (a caso): pannello nuovo, o messaggio se non ha pinyin");
  app.run("rvToggle()"); assert.equal(app.run("D.set.rvDraw"), false); assert.ok(!app.main().includes("class=rvp"));
});

test("scrittura obbligatoria nel nuovo pannello: carattere mostrato → lettere e toni; l'interruttore chiude solo la carta in corso", () => {
  const app = makeApp({ now: NOW, data: deck({ rvWrite: true }) });
  let h = rev(app);
  assert.ok(app.run("TN.ob") == 1 && app.run("TN.lock") == "lettere" && h.includes("class=rvp") && h.includes("<input id=tnin") && h.includes("scrittura obbligatoria") && h.includes("checked"), "aperto da solo, con la tastiera");
  assert.ok(h.includes("<div class=zh>你好</div>"), "si vede il carattere");
  app.run("rvToggle()");
  assert.equal(app.run("TN"), null); assert.equal(app.run("D.set.rvDraw"), false, "l'impostazione non cambia");
  app.run("render()"); assert.ok(!app.main().includes("class=rvp"), "resta chiuso su questa carta");
  app.run("rvToggle()"); assert.equal(app.run("TN.lock"), "lettere");
  const srs0 = JSON.stringify(app.run("D.srs"));
  app.run("tnLetters('nihao');rvKb();tnSel(0)"); draw(app, 3); draw(app, 3); app.run("rvVerify()");
  assert.equal(app.run("TN.sug"), 3);
  assert.deepEqual(J(app.run("D.log")).map(l => [l.k, l.x, l.m, l.ok]), [["t", "obbligatoria", "lettere", 1], ["t", "obbligatoria", "lettere", 1]]);
  assert.equal(JSON.stringify(app.run("D.srs")), srs0);
  app.run("ans(2)");
  assert.equal(J(app.run("D.log")).filter(l => l.k == "s")[0].g, 2, "decide chi studia");
});

test("scrittura obbligatoria, traduzione mostrata: prima il carattere (k:\"c\" con i tratti difficili), poi i toni", () => {
  const app = withPad(makeApp({ now: NOW, voices: [{ lang: "zh-CN" }], data: deck({ rvWrite: true }, "production") }));
  let h = rev(app);
  assert.ok(app.run("TN.step") == "ch" && h.includes("<canvas id=padc") && h.includes("Scrivi il carattere") && h.includes("gatto"));
  app.setNow(NOW + 3000);
  app.run(`PAD.S=${JSON.stringify(fake(app, "猫"))};rvVerify()`);
  const L = J(app.run("D.log"));
  assert.deepEqual([L[0].k, L[0].id, L[0].zh, L[0].got, L[0].v, L[0].ok, L[0].x, L[0].ms], ["c", "m", "猫", "猫", "ok", 1, "obbligatoria", 3000]);
  assert.deepEqual(L[0].bs, [], "tratti puliti: nessun tratto difficile");
  draw(app, 1); app.run("rvVerify()");
  assert.equal(app.run("TN.sug"), 4);
  assert.deepEqual(J(app.run("D.log")).map(l => [l.k, l.x]), [["c", "obbligatoria"], ["t", "obbligatoria"]]);
  const b = withPad(makeApp({ now: NOW, voices: [{ lang: "zh-CN" }], data: deck({ rvWrite: true }, "production") }));
  rev(b); b.run(`PAD.S=${JSON.stringify(fake(b, "水"))};rvVerify()`);
  draw(b, 1); b.run("rvVerify()");
  assert.equal(b.run("TN.sug"), 1); assert.ok(b.main().includes("✗ Parola sbagliata") && b.main().includes("letto:"));
});

test("tratti difficili (hzBad): tratti puliti → [], tratto mancante segnato, carattere senza modello → null", () => {
  const app = withPad(makeApp({ now: NOW }));
  assert.deepEqual(J(app.run(`hzBad(${JSON.stringify(fake(app, "猫"))},"猫")`)), []);
  const r = J(app.run(`hzBad(${JSON.stringify(fake(app, "猫", { drop: 1 }))},"猫")`));
  assert.ok(r.length >= 1 && r.includes(2), "il secondo tratto manca: " + r);
  assert.equal(app.run(`hzBad(${JSON.stringify(fake(app, "猫"))},"Ω")`), null);
  /* la funzione di punteggio non cambia dopo la divisione in hzDP */
  assert.equal(app.run(`hzRecognize(${JSON.stringify(fake(app, "猫"))},"猫").top[0]`), "猫");
});

/* Registro di prova per le statistiche */
function logData() {
  const L = [], t = NOW - 3 * DAY;
  const T = (i, id, zh, e, g, x) => L.push({ k: "t", t: t + i, id, zh, sy: "x", e, g, ok: e == g ? 1 : 0, m: "solo", x, ms: 0 });
  const Cc = (i, id, zh, v, x, bs) => L.push(Object.assign({ k: "c", t: t + 100 + i, id, zh, got: zh, v, ok: v == "no" || v == "miss" ? 0 : 1, x, ms: 0 }, bs ? { bs } : {}));
  for (let i = 0; i < 12; i++) T(i, "a", "你", 3, 3, "ripasso");          /* 3° tono sempre giusto */
  T(20, "a", "好", 3, 4, "obbligatoria"); T(21, "a", "好", 3, 2, "obbligatoria");
  T(22, "w:w1:1", "茶", 2, 2, "frasi");
  Cc(0, "m", "猫", "no", "obbligatoria", [2, 5]); Cc(1, "m", "猫", "no", "obbligatoria", [2]); Cc(2, "m", "猫", "ok", "obbligatoria", []);
  Cc(3, "w:w1:1", "茶", "miss", "frasi");
  L.push({ k: "s", t: t + 500, id: "a", g: 3, ok: 1, n: 0, sk: "recognition", ms: 1000 });
  L.push({ k: "t", t: NOW - 40 * DAY, id: "a", zh: "你", sy: "ni", e: 3, g: 1, ok: 0, m: "solo", x: "ripasso", ms: 0 });
  return L;
}

test("analisi: tasso per tipo, errori ricorrenti, punti di forza, tratti, confronto (dati di prova)", () => {
  const app = makeApp({ now: NOW, data: deck({}, "recognition", { log: logData() }) });
  const L = "D.log.filter(l=>l.t>=Date.now()-30*DAY)";
  assert.deepEqual(J(app.run(`scTypes(${L})`)).map(g => [g.lab, g.ok, g.n]), [
    ["Caratteri · frasi (Scrittura)", 0, 1], ["Caratteri · scrittura obbligatoria", 1, 3],
    ["Toni · frasi (Scrittura)", 1, 1], ["Toni · scrittura obbligatoria", 0, 2], ["Toni · ripasso", 12, 12]]);
  assert.deepEqual(J(app.run(`scRecur(${L})`)).map(g => [g.zh, g.c, g.t, g.n]), [["猫", 2, 0, 3], ["好", 0, 2, 2]]);
  const s = J(app.run(`scStrong(${L})`));
  assert.deepEqual(s.words.map(g => [g.k, g.ok, g.n]), [], "«a»: 12 giusti su 14 (86%), sotto il 90%");
  assert.deepEqual(s.tones.map(g => [g.k, g.ok, g.n]), [[3, 12, 14]], "3° tono: 12 su 14 = 86% ≥ 85%");
  assert.equal(app.run(`scStrokes(${L})`), null, "3 caratteri con i tratti: troppo pochi");
  /* 20 caratteri con i dati dei tratti */
  app.run(`for(let i=0;i<17;i++)D.log.push({k:"c",t:Date.now()-DAY+i,id:"m",zh:"猫",got:"猫",v:"ok",ok:1,x:"obbligatoria",ms:0,bs:i<3?[2]:[]})`);
  const k = J(app.run(`scStrokes(${L})`));
  assert.equal(k.n, 20); assert.deepEqual(k.top.map(x => [x.zh, x.s, x.err, x.n]), [["猫", 2, 5, 20]], "tratto 5 sbagliato una volta sola: escluso");
});

test("analisi: andamento per settimana e per mese, con filtri; nessun dato finto", () => {
  const app = makeApp({ now: NOW, data: deck({}, "recognition", { log: logData() }) });
  const W = J(app.run(`scTrend(D.log,"w","all","all",Date.now())`));
  assert.equal(W.length, 12);
  assert.equal(new Date(W[11].t).getDay(), 1, "settimane da lunedì");
  assert.equal(W.reduce((a, b) => a + b.n, 0), 20, "tutti gli esiti di toni e caratteri delle ultime 12 settimane");
  assert.deepEqual([W[11].n + W[10].n, W[11].ok + W[10].ok], [19, 14]);
  const M = J(app.run(`scTrend(D.log,"m","t","ripasso",Date.now())`));
  assert.equal(M.length, 12); assert.equal(new Date(M[11].t).getDate(), 1);
  assert.deepEqual([M[11].n, M[11].ok, M[10].n, M[10].ok], [12, 12, 1, 0], "solo toni del ripasso: 12 a dicembre, 1 a novembre");
  assert.equal(J(app.run(`scTrend(D.log,"w","c","ripasso",Date.now())`)).reduce((a, b) => a + b.n, 0), 0);
  /* vista senza dati */
  const e = makeApp({ now: NOW, data: deck() });
  e.run("ST.v='sc';go('stats')");
  const h = e.main();
  assert.equal((h.match(/Nessun dato ancora/g) || []).length, 6, "ogni riquadro dice «Nessun dato ancora»");
  assert.ok(h.includes("Servono almeno 20 caratteri"));
});

test("statistiche «Scrittura e toni»: vista, filtri, CSV dei caratteri; il registro non cambia", () => {
  const app = makeApp({ now: NOW, data: deck({}, "recognition", { log: logData() }) });
  const log0 = JSON.stringify(app.run("D.log"));
  app.run("ST.v='sc';go('stats')");
  let h = app.main();
  assert.ok(h.includes("Toni e caratteri a confronto") && h.includes("87%") && h.includes("toni giusti<br><small>15 esiti") && h.includes("25%") && h.includes("caratteri giusti<br><small>4 esiti"), "confronto");
  assert.ok(h.includes("Successo per tipo di esercizio") && h.includes("Toni · ripasso") && h.includes("Caratteri con errori ricorrenti") && h.includes("2 errori di scrittura") && h.includes("2 toni sbagliati"));
  assert.ok(h.includes("Punti di forza") && h.includes("Toni sicuri") && h.includes("Andamento nel tempo") && h.includes("dal "));
  app.run("ST.tu='m';ST.tk='c';ST.tx='frasi';render()");
  h = app.main();
  assert.ok(h.includes("Ultimi 12 mesi") && /<option value="c" selected>/.test(h) && /<option value="frasi" selected>/.test(h));
  app.run("ST.r='365';render();ST.v='g';render();ST.v='hsk';render()");
  assert.equal(JSON.stringify(app.run("D.log")), log0, "le statistiche non modificano il registro");
  const csv = app.run("chCsv()").split("\n");
  assert.equal(csv[0], "data,parola,carattere,scritto,esito,esercizio,tratti_difficili");
  assert.equal(csv.length, 5);
  assert.ok(csv[1].endsWith('"m","猫","猫","sbagliato","scrittura obbligatoria","2 5"'), csv[1]);
  assert.ok(csv[4].endsWith('"non scritto","frasi (Scrittura)",""'), csv[4]);
  assert.ok(app.run("tnCsv()").includes("scrittura obbligatoria"), "CSV dei toni con il nuovo esercizio");
});

test("scheda della parola: solo le valutazioni, esclusi caratteri e toni (k:\"c\", k:\"t\")", () => {
  const app = makeApp({ now: NOW, data: deck({}, "recognition", { log: logData() }) });
  app.run("sheetOpen('a')");
  const a = app.run("$('#shb').innerHTML").split("Ultime risposte")[1] || "";
  assert.equal((a.match(/<div class=row>/g) || []).length, 1, "solo la valutazione k:\"s\", non i 15 toni");
  app.run("sheetClose();sheetOpen('m')");
  assert.ok(!app.run("$('#shb').innerHTML").includes("Ultime risposte"), "nessun evento dei caratteri");
});

test("migrazione da v18 alla versione attuale: backup completo, nessun dato cambia, impostazioni nuove spente", () => {
  const d = deck({}, "recognition", { schemaVersion: 18, log: logData() });
  delete d.set.rvDraw; delete d.set.rvWrite;
  const before = J(d);
  const app = makeApp({ now: NOW, data: d });
  const bk = Object.keys(app.store).filter(k => k.startsWith("hanzisrs.backup-v" + app.run("SCHEMA") + "-"));
  assert.equal(bk.length, 1);
  assert.deepEqual(JSON.parse(app.store.getItem(bk[0])), before);
  const D = app.run("D");
  assert.equal(D.schemaVersion, app.run("SCHEMA"));
  assert.deepEqual(J([D.cards, D.srs, D.log]), [before.cards, before.srs, before.log]);
  assert.equal(D.set.rvDraw, false); assert.equal(D.set.rvWrite, false);
});

test("migrazione v20 → v21: «Pannello dei toni nel ripasso» acceso diventa «Disegna i toni» acceso, backup prima, nessun dato cambia", () => {
  const on = deck({ rvPanel: true, rvWrite: true }, "recognition", { schemaVersion: 20, log: logData(), setU: { rvPanel: NOW - DAY } });
  delete on.set.rvDraw;
  const before = J(on), app = makeApp({ now: NOW, data: on }), D = app.run("D");
  assert.equal(app.run("SCHEMA"), 21);
  const bk = Object.keys(app.store).filter(k => k.startsWith("hanzisrs.backup-v21-"));
  assert.equal(bk.length, 1); assert.deepEqual(JSON.parse(app.store.getItem(bk[0])), before);
  assert.equal(D.set.rvDraw, true); assert.equal("rvPanel" in D.set, false); assert.equal(D.set.rvWrite, true);
  assert.deepEqual(J(D.setU), { rvDraw: NOW - DAY });
  assert.deepEqual(J([D.cards, D.srs, D.log]), [before.cards, before.srs, before.log]);
  const off = deck({ rvPanel: false }, "recognition", { schemaVersion: 20 });
  delete off.set.rvDraw;
  assert.equal(makeApp({ now: NOW, data: off }).run("D.set.rvDraw"), false);
});
