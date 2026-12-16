/* Statistiche → Andamento: caselle cliccabili con l'elenco dei vocaboli (calcolo delle categorie, filtri, ordinamento, vista),
   e frecce del pannello di scrittura nella carta (i tratti restano finché non si usa «Pulisci») */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 16, 12);
const J = x => JSON.parse(JSON.stringify(x));

/* Mazzo di prova: una parola per stato, più tag, categorie e un registro con risposte, scrittura e toni */
function deck() {
  const C = [
    card({ id: "n", zh: "猫", py: "māo", it: "gatto", cats: ["HSK 3.0/1", "Animali"], tags: ["casa"] }),
    card({ id: "l", zh: "水", py: "shuǐ", it: "acqua", cats: ["HSK 3.0/1"], tags: [] }),
    card({ id: "c", zh: "你好", py: "nǐ hǎo", it: "ciao", cats: ["HSK 3.0/1", "Saluti"], tags: ["casa"] }),
    card({ id: "r", zh: "电脑", py: "diàn nǎo", it: "computer", cats: ["HSK 3.0/2"], tags: ["lavoro"] }),
    card({ id: "x", zh: "龙", py: "lóng", it: "drago", cats: ["Mitologia"], tags: [] })
  ];
  const S = {
    l: st(NOW - 20 * DAY, NOW - 3 * DAY, NOW - DAY, { S: 5, D: 4 }),
    c: st(NOW - 90 * DAY, NOW - 10 * DAY, NOW + 30 * DAY, { S: 40, D: 2, cons: NOW - 5 * DAY }),
    "c:production": st(NOW - 60 * DAY, NOW - DAY, NOW + 9 * DAY, { D: 6.5, lapses: 1 }),
    r: st(NOW - 40 * DAY, NOW - 2 * DAY, NOW + DAY, { lg: 1, D: 8, lapses: 3, eerr: 1 }),
    x: st(NOW - 50 * DAY, NOW - 20 * DAY, NOW + 2 * DAY, { S: 30, D: 3, cons: NOW - 20 * DAY })
  };
  const log = [
    { t: NOW - 3 * DAY, id: "l", k: "s", g: 3, ok: 1, sk: "recognition", ms: 1000 },
    { t: NOW - 2 * DAY, id: "r", k: "s", g: 1, ok: 0, sk: "recognition", ms: 1000 },
    { t: NOW - 45 * DAY, id: "x", k: "s", g: 1, ok: 0, sk: "recognition", ms: 1000 },
    { t: NOW - DAY, id: "c", k: "e", ok: 1, sk: "production", ms: 1000 },
    { t: NOW - DAY, id: "c", k: "c", zh: "你", got: "你", v: "ok", ok: 1, x: "ripasso", ms: 900 },
    { t: NOW - 1000, id: "r", k: "t", zh: "电", sy: "dian", e: 4, g: 4, ok: 1, m: "solo", x: "ripasso", ms: 800 },
    { t: NOW - 1000 + 1, id: "l", k: "s", g: 4, ok: 1, sk: "recognition", ms: 700 }
  ];
  return data(C, S, { schemaVersion: 21, log, set: { hskAuto: false } });
}
const app0 = () => { const a = makeApp({ now: NOW, data: deck() }); a.run("ST.r='30'"); return a };
const rows = (a, k) => J(a.run(`(()=>{const[s,e]=stRange();return dlRows(${JSON.stringify(k)},s,e,Date.now()).map(r=>({id:r.c.id,last:r.last,dif:r.dif,err:r.err,hsk:r.hsk,ty:r.ty,days:r.days}))})()`));
const ids = (a, k) => rows(a, k).map(r => r.id).sort();

test("categorie: stessi vocaboli del numero della casella", () => {
  const a = app0();
  assert.deepEqual(ids(a, "tot"), ["c", "l", "n", "r", "x"]);
  assert.deepEqual(ids(a, "new"), ["n"]);
  assert.deepEqual(ids(a, "learn"), ["l"]);
  assert.deepEqual(ids(a, "cons"), ["c", "x"]);
  assert.deepEqual(ids(a, "rec"), ["r"]);
  assert.deepEqual(ids(a, "due"), ["l"], "da ripassare: scadenza passata");
  assert.deepEqual(ids(a, "a7"), ["c"], "apprese 7 gg");
  assert.deepEqual(ids(a, "a30"), ["c", "x"], "apprese 30 gg");
  /* le caselle del registro usano il periodo: «dimenticate» di 45 giorni fa resta fuori dal mese */
  assert.deepEqual(ids(a, "fg"), ["r"]);
  assert.deepEqual(ids(a, "srs"), ["l"]);
  assert.deepEqual(ids(a, "ex"), ["c"]);
  a.run("ST.r='365'");
  assert.deepEqual(ids(a, "fg"), ["r", "x"], "periodo Anno: anche la dimenticata di 45 giorni fa");
  /* conteggi delle caselle uguali agli elenchi */
  a.run("V='stats';ST.r='30';render()");
  const h = a.main();
  for (const [k, n] of [["tot", 5], ["new", 1], ["learn", 1], ["cons", 2], ["due", 1], ["rec", 1], ["fg", 1], ["a7", 1], ["a30", 2]])
    assert.match(h, new RegExp(`onclick="dlOpen\\('${k}'\\)" aria-label="${n} `), "casella " + k);
  assert.equal((h.match(/class=stk /g) || []).length, 12, "dodici caselle cliccabili");
});

test("giorni di serie: parole studiate nei giorni della serie, con la data", () => {
  const a = app0();
  const R = rows(a, "st");
  const all = J(a.run("streak()"));
  assert.equal(all, 4, "oggi, ieri, 2 e 3 giorni fa");
  assert.deepEqual(R.map(r => r.id).sort(), ["c", "l", "r"], "la dimenticata di 45 giorni fa non è nella serie");
  const l = R.find(r => r.id == "l");
  assert.equal(l.days.length, 2, "水: due giorni della serie");
  assert.ok(l.days[0] > l.days[1], "date dalla più recente");
  a.run("V='stats';dlOpen('st')");
  assert.match(a.main(), /Giorni della serie attuale/);
});

test("valori delle righe: ultimo ripasso, difficoltà, errori, HSK, tipo", () => {
  const a = app0(), R = rows(a, "tot"), g = id => R.find(r => r.id == id);
  assert.equal(g("c").last, NOW - DAY, "ultimo ripasso tra tutte le versioni");
  assert.equal(g("c").dif, 6.5, "difficoltà FSRS: la più alta tra le versioni");
  assert.equal(g("c").err, 1);
  assert.equal(g("r").err, 4, "lapses + errori negli esercizi");
  assert.equal(g("n").last, 0, "mai ripassata");
  assert.equal(g("r").hsk, 2, "HSK dalla categoria se la lista non è caricata");
  assert.equal(g("x").hsk, 0, "fuori HSK");
  a.run("HSK=[{i:0,l:3,zh:'龙',py:'lóng',en:'dragon'},{i:1,l:2,zh:'电脑',py:'diànnǎo',en:'computer'}]");
  const R2 = rows(a, "tot");
  assert.equal(R2.find(r => r.id == "x").hsk, 3, "con la lista HSK 3.0 caricata vale il suo livello");
  assert.equal(R2.find(r => r.id == "n").hsk, 1, "parola non nella lista: livello della categoria");
  assert.deepEqual(g("c").ty, ["voc", "scr"], "flashcard/esercizi e scrittura nel periodo");
  assert.deepEqual(g("r").ty, ["voc", "ton"]);
  assert.deepEqual(g("n").ty, []);
});

test("filtri: HSK, categoria, tag, tipo; insieme e azzerati", () => {
  const a = app0();
  const f = o => J(a.run(`(()=>{const[s,e]=stRange();return dlFilter(dlRows("tot",s,e,Date.now()),Object.assign({},DLF0,${JSON.stringify(o)})).map(r=>r.c.id).sort()})()`));
  assert.deepEqual(f({}), ["c", "l", "n", "r", "x"]);
  assert.deepEqual(f({ h: "1" }), ["c", "l", "n"]);
  assert.deepEqual(f({ h: "0" }), ["x"], "fuori HSK");
  assert.deepEqual(f({ c: "Animali" }), ["n"]);
  assert.deepEqual(f({ c: "HSK 3.0" }), ["c", "l", "n", "r"], "categoria madre con le sottocategorie");
  assert.deepEqual(f({ g: "casa" }), ["c", "n"]);
  assert.deepEqual(f({ y: "scr" }), ["c"]);
  assert.deepEqual(f({ y: "ton" }), ["r"]);
  assert.deepEqual(f({ y: "voc" }), ["c", "l", "r"]);
  assert.deepEqual(f({ h: "1", g: "casa", y: "voc" }), ["c"], "filtri combinati");
  /* vista: filtro attivo visibile e pulsante per azzerarlo */
  a.run("V='stats';dlOpen('tot');ST.df.g='casa';render()");
  let h = a.main();
  assert.match(h, /Filtri attivi: <span class=chip>tag casa<\/span>/);
  assert.match(h, /Azzera filtri/);
  assert.match(h, /Totali · 2 vocaboli/);
  a.run("ST.df=Object.assign({},DLF0);render()");
  h = a.main();
  assert.doesNotMatch(h, /Filtri attivi/);
  assert.match(h, /Totali · 5 vocaboli/);
  /* nuova casella: filtri azzerati */
  a.run("ST.df.h='2';dlOpen('cons')");
  assert.deepEqual(J(a.run("ST.df")), { h: "", c: "", g: "", y: "" });
});

test("ordinamento: carattere, pinyin, traduzione, ultimo ripasso, difficoltà, errori; invertibile", () => {
  const a = app0();
  const o = (k, d = 1) => J(a.run(`(()=>{const[s,e]=stRange();return dlSort(dlRows("tot",s,e,Date.now()),"${k}",${d}).map(r=>r.c.id)})()`));
  assert.deepEqual(o("py"), ["r", "x", "n", "c", "l"], "diàn, lóng, māo, nǐ, shuǐ");
  assert.deepEqual(o("py", -1), ["l", "c", "n", "x", "r"]);
  assert.deepEqual(o("it"), ["l", "c", "r", "x", "n"], "acqua, ciao, computer, drago, gatto");
  assert.deepEqual(o("last"), ["c", "r", "l", "x", "n"], "dal più recente; mai ripassata in fondo");
  assert.deepEqual(o("dif").slice(0, 2), ["r", "c"], "difficoltà dalla più alta");
  assert.deepEqual(o("err").slice(0, 2), ["r", "c"], "errori dal più alto");
  const z = o("zh");
  assert.equal(z.length, 5);
  assert.deepEqual(o("zh", -1), [...z].reverse(), "carattere invertito");
  /* vista: ordinamento scelto e pulsante di inversione */
  a.run("V='stats';dlOpen('tot');ST.ds='it';render()");
  const h = a.main(), pos = w => h.indexOf(`<span class=zh>${w}</span>`);
  assert.ok(pos("水") < pos("你好") && pos("你好") < pos("猫"), "ordine per traduzione nella vista");
  assert.match(h, /<option value="it" selected>Ordina per traduzione/);
  a.run("ST.dd=-1;render()");
  const h2 = a.main(), p2 = w => h2.indexOf(`<span class=zh>${w}</span>`);
  assert.ok(p2("猫") < p2("水"), "ordine invertito");
});

test("vista: periodo, scheda del vocabolo, elenco vuoto, ritorno", () => {
  const a = app0();
  a.run("V='stats';dlOpen('fg')");
  let h = a.main();
  assert.match(h, /Dimenticate · 1 vocabolo/);
  assert.match(h, /Periodo: Mese \(/);
  assert.match(h, /onclick="sheetOpen\('r'\)"/, "dal vocabolo si apre la scheda");
  assert.match(h, /← Statistiche/);
  a.run("dlOpen('cons')");
  assert.match(a.main(), /Stato attuale dei vocaboli/);
  a.run("ST.df.g='nessuno';render()");
  assert.match(a.main(), /Nessun vocabolo in questa categoria con questi filtri\./);
  a.run("ST.r='1';dlOpen('fg')");
  assert.match(a.main(), /Nessun vocabolo in questa categoria\./, "oggi nessuna dimenticata: niente dati inventati");
  a.run("ST.dl='';render()");
  assert.match(a.main(), /class=stk/, "di nuovo le caselle");
  /* il registro e i dati non cambiano */
  assert.equal(J(a.run("D.log.length")), 7);
});

test("pannello: frecce solo per parole di più caratteri, tratti conservati finché non si usa Pulisci", () => {
  const two = data([card({ id: "a", zh: "你好", py: "nǐ hǎo", it: "ciao" })], { "a:production": st(NOW - 9 * DAY, NOW - 5 * DAY, NOW - 1000), a: st(NOW - 20 * DAY, NOW - 10 * DAY, NOW + 9 * DAY) },
    { schemaVersion: 21, log: [], set: { rvDraw: true, skills: ["recognition", "production"], hskAuto: false, skillOrder: ["recognition", "production", "pinyin", "listening"] } });
  const a = makeApp({ now: NOW, data: two });
  a.run("V='home';REV=1;render()");
  let h = a.main();
  assert.match(h, /Carattere 1 di 2/);
  assert.match(h, /class="rva r" aria-label="Carattere successivo"/);
  assert.doesNotMatch(h, /Carattere precedente/, "sul primo carattere niente freccia a sinistra");
  a.run("PAD.S=[[[10,10],[50,50]]]");
  a.run("rvGo(1)");
  h = a.main();
  assert.match(h, /Carattere 2 di 2/);
  assert.match(h, /class="rva l" aria-label="Carattere precedente"/);
  assert.doesNotMatch(h, /Carattere successivo/, "sull'ultimo niente freccia a destra");
  assert.equal(J(a.run("PAD.S.length")), 0, "secondo carattere vuoto");
  a.run("PAD.S=[[[20,20],[60,20]],[[30,10],[30,70]]]");
  a.run("rvGo(-1)");
  assert.deepEqual(J(a.run("PAD.S")), [[[10, 10], [50, 50]]], "tratto del primo carattere conservato");
  a.run("rvGo(1)");
  assert.equal(J(a.run("PAD.S.length")), 2, "tratti del secondo conservati");
  a.run("rvClean()");
  assert.equal(J(a.run("PAD.S.length")), 0, "Pulisci cancella il carattere in corso");
  a.run("rvGo(-1)");
  assert.equal(J(a.run("PAD.S.length")), 1, "…e non l'altro");
  /* parola di un carattere: nessuna freccia */
  const one = data([card({ id: "m", zh: "猫", py: "māo", it: "gatto" })], { "m:production": st(NOW - 9 * DAY, NOW - 5 * DAY, NOW - 1000), m: st(NOW - 20 * DAY, NOW - 10 * DAY, NOW + 9 * DAY) },
    { schemaVersion: 21, log: [], set: { rvDraw: true, skills: ["recognition", "production"], hskAuto: false, skillOrder: ["recognition", "production", "pinyin", "listening"] } });
  const b = makeApp({ now: NOW, data: one });
  b.run("V='home';REV=1;render()");
  h = b.main();
  assert.match(h, /Scrivi il carattere/);
  assert.doesNotMatch(h, /class="rva/);
});
