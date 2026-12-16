/* Barra dei filtri comune (Statistiche, ripasso classico, Ripasso infinito, Scrittura): combinazione dei gruppi,
   effetto sulla selezione delle carte, modalità «Personalizzata» / «Casuale» del Ripasso infinito, migrazione v21 → v22 */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 16, 12);
const J = x => JSON.parse(JSON.stringify(x));

/* Una parola per stato, una frase e un testo; registro con una dimenticata, scrittura e toni */
function deck(set = {}, extra = {}) {
  const C = [
    card({ id: "n", zh: "猫", py: "māo", it: "gatto", cats: ["HSK 3.0/1", "Animali"], tags: ["casa"] }),
    card({ id: "l", zh: "水", py: "shuǐ", it: "acqua", cats: ["HSK 3.0/1"] }),
    card({ id: "c", zh: "你好", py: "nǐ hǎo", it: "ciao", cats: ["HSK 3.0/1", "Saluti"], tags: ["casa"] }),
    card({ id: "r", zh: "电脑", py: "diàn nǎo", it: "computer", cats: ["HSK 3.0/2"], tags: ["lavoro"] }),
    card({ id: "f", zh: "我喜欢喝水和茶", py: "wǒ xǐhuan hē shuǐ hé chá", it: "mi piace bere acqua e tè", cats: ["Frasi utili"] }),
    card({ id: "t", zh: "今天天气很好我们一起去公园散步然后去饭馆吃饭晚上回家看书再早点睡觉明天还要上课呢好的", py: "x", it: "testo", cats: ["Letture"] })
  ];
  const S = {
    l: st(NOW - 20 * DAY, NOW - 3 * DAY, NOW - DAY, { S: 5, D: 4 }),
    c: st(NOW - 90 * DAY, NOW - 10 * DAY, NOW + 30 * DAY, { S: 40, D: 2, cons: NOW - 5 * DAY }),
    r: st(NOW - 40 * DAY, NOW - 2 * DAY, NOW + DAY, { lg: 1, D: 8, lapses: 3, eerr: 1 })
  };
  const log = [
    { t: NOW - 2 * DAY, id: "r", k: "s", g: 1, ok: 0, sk: "recognition", ms: 1000 },
    { t: NOW - DAY, id: "c", k: "c", zh: "你", got: "你", v: "ok", ok: 1, x: "ripasso", ms: 900 },
    { t: NOW - 1000, id: "r", k: "t", zh: "电", sy: "dian", e: 4, g: 4, ok: 1, m: "solo", x: "ripasso", ms: 800 }
  ];
  return data(C, S, Object.assign({ schemaVersion: 22, log, set: Object.assign({ hskAuto: false, skills: ["recognition"] }, set) }, extra));
}
const app0 = (set, extra) => makeApp({ now: NOW, data: deck(set, extra) });
/* Parole che passano il filtro f (oggetto parziale) */
const pass = (a, f) => J(a.run(`(()=>{const ok=fltFn(Object.assign(FL0(),${JSON.stringify(f)}));return D.cards.filter(ok).map(c=>c.id).sort()})()`));

test("gruppi: stato di apprendimento, tipo di contenuto, tipo di apprendimento, HSK, tag, categoria", () => {
  const a = app0();
  assert.deepEqual(pass(a, {}), ["c", "f", "l", "n", "r", "t"], "nessun filtro: tutte");
  assert.deepEqual(pass(a, { st: ["cons"] }), ["c"]);
  assert.deepEqual(pass(a, { st: ["learn"] }), ["l"]);
  assert.deepEqual(pass(a, { st: ["due"] }), ["l"], "da ripassare: scadenza passata");
  assert.deepEqual(pass(a, { st: ["fg"] }), ["r"], "dimenticate negli ultimi 30 giorni");
  assert.deepEqual(pass(a, { st: ["ap"] }), ["c"], "apprese negli ultimi 30 giorni");
  assert.deepEqual(pass(a, { ty: ["Vocaboli"] }), ["c", "l", "n", "r"]);
  assert.deepEqual(pass(a, { ty: ["Frasi"] }), ["f"]);
  assert.deepEqual(pass(a, { ty: ["Testi"] }), ["t"]);
  assert.deepEqual(pass(a, { ap: ["scr"] }), ["c"]);
  assert.deepEqual(pass(a, { ap: ["ton"] }), ["r"]);
  assert.deepEqual(pass(a, { ap: ["voc"] }), ["r"]);
  assert.deepEqual(pass(a, { h: ["2"] }), ["r"]);
  assert.deepEqual(pass(a, { g: ["casa"] }), ["c", "n"]);
  assert.deepEqual(pass(a, { c: ["HSK 3.0"] }), ["c", "l", "n", "r"], "categoria madre con le sottocategorie");
});

test("combinazione: dentro un gruppo basta una voce, tra gruppi servono tutte", () => {
  const a = app0();
  assert.deepEqual(pass(a, { st: ["cons", "fg"] }), ["c", "r"], "o dentro il gruppo");
  assert.deepEqual(pass(a, { ty: ["Frasi", "Testi"] }), ["f", "t"]);
  assert.deepEqual(pass(a, { st: ["cons", "fg"], g: ["casa"] }), ["c"], "e tra i gruppi");
  assert.deepEqual(pass(a, { ty: ["Vocaboli"], h: ["1"], st: ["learn", "cons"], ap: ["scr"] }), ["c"]);
  assert.deepEqual(pass(a, { ty: ["Frasi"], st: ["cons"] }), [], "nessuna parola");
  /* nelle Statistiche «dimenticate» segue il periodo scelto */
  a.run("V='stats';ST.r='1'");
  assert.deepEqual(pass(a, { st: ["fg"] }), [], "oggi nessuna dimenticata");
  a.run("ST.r='30'");
  assert.deepEqual(pass(a, { st: ["fg"] }), ["r"]);
});

test("filtro salvato e pulito: tutte le sezioni usano lo stesso, valori non validi scartati", () => {
  const a = app0();
  a.run("setVal('flt',{h:['1',2,'1'],st:'x',zz:['a']})");
  assert.deepEqual(J(a.run("D.set.flt")), { h: ["1"], st: [], ty: [], ap: [], g: [], c: [] });
  a.run("fltTog('g','casa');fltTog('g','lavoro');fltTog('g','casa')");
  assert.deepEqual(J(a.run("D.set.flt.g")), ["lavoro"]);
  assert.equal(a.run("fltOn()"), 2);
  assert.ok(JSON.parse(a.store.getItem("hanzisrs.v1")).set.flt.g.includes("lavoro"), "salvato con i dati");
  a.run("fltClear()");
  assert.equal(a.run("fltOn()"), 0);
});

test("ripasso classico: la coda contiene solo le parole dei filtri", () => {
  const a = app0();
  const q = () => J(a.run("queue().map(x=>x.c.id)")).sort();
  assert.ok(q().includes("l") && q().includes("f"));
  a.run("fltTog('ty','Frasi')");
  assert.deepEqual([...new Set(q())], ["f"]);
  a.run("fltClear();fltTog('st','due')");
  assert.deepEqual([...new Set(q())], ["l"]);
  a.run("V='home';render()");
  let h = a.main();
  assert.match(h, /class=fbar/, "barra nel riepilogo");
  assert.doesNotMatch(h, /Modalità di selezione/, "il ripasso classico non mostra la modalità");
  a.run("REV=1;render()");
  h = a.main();
  assert.match(h, /class=fbar/, "barra anche durante il ripasso");
  assert.match(h, /data-word="l"/);
  /* lo stato FSRS non cambia per un filtro */
  assert.deepEqual(J(a.run("D.srs")), J(deck().srs));
});

test("Ripasso infinito: filtri, modalità personalizzata (ciclo) e casuale, ricordata tra le sessioni", () => {
  const a = app0();
  assert.equal(a.run("D.set.infMode"), "cal", "di default personalizzata");
  a.run("frOpen();render()");
  assert.equal(a.run("FRF.cur.g"), "dif", "personalizzata: prima le difficili");
  assert.equal(a.run("FRF.cur.c.id"), "r");
  let h = a.main();
  assert.match(h, /aria-label="Modalità di selezione: Selezione: personalizzata"/);
  a.run("fltOpen('m')");
  h = a.main();
  assert.match(h, /<input type=radio name=infm checked onchange="setVal\('infMode','cal'\)"> Personalizzata/);
  a.run("setVal('infMode','rnd')");
  const g = new Set(), ids = new Set();
  for (let i = 0; i < 40; i++) { a.run("frAns(3)"); g.add(a.run("FRF.cur.g")); ids.add(a.run("FRF.cur.c.id")) }
  assert.deepEqual([...g], ["cas"], "casuale: nessun ciclo");
  assert.ok(ids.size >= 4, "carte diverse a caso");
  assert.match(a.main(), /<small class=infg>a caso<\/small>/);
  assert.deepEqual(J(a.run("D.srs")), J(deck().srs), "mai D.srs");
  assert.equal(JSON.parse(a.store.getItem("hanzisrs.v1")).set.infMode, "rnd", "salvata");
  /* filtri del mazzo */
  a.run("fltTog('ty','Frasi');render()");
  assert.deepEqual(J(a.run("[...new Set(FRF.pool.cas.map(x=>x.c.id))]")), ["f"]);
  a.run("fltClear();fltTog('st','cons');fltTog('ty','Frasi')");
  assert.match(a.main(), /Nessuna carta con questi filtri/);
  /* nuova sessione: la modalità resta */
  const b = makeApp({ now: NOW, data: JSON.parse(a.store.getItem("hanzisrs.v1")) });
  assert.equal(b.run("D.set.infMode"), "rnd");
});

test("Scrittura: le parole da esercitare rispettano i filtri e si rifanno quando cambiano", () => {
  const a = app0();
  const w = () => J(a.run("wrPick().map(x=>x.c.id)")).sort();
  assert.deepEqual(w(), ["c", "l", "r"], "parole studiate con un punteggio");
  a.run("fltTog('g','lavoro')");
  assert.deepEqual(w(), ["r"]);
  a.run("fltClear();WR.P=wrPick();fltTog('h','1')");
  assert.deepEqual(J(a.run("WR.P.map(x=>x.c.id)")).sort(), ["c", "l"], "selezione rifatta al cambio del filtro");
  a.run("V='wr';render()");
  assert.match(a.main(), /class=fbar/);
  assert.doesNotMatch(a.main(), /Modalità di selezione/);
});

test("barra: un pulsante per gruppo, menu con i conteggi solo quando si apre, filtro attivo e Azzera", () => {
  const a = app0();
  a.run("V='home';render()");
  let h = a.main();
  for (const l of ["Livello HSK", "Stato di apprendimento", "Tipo di contenuto", "Tipo di apprendimento", "Tag", "Categoria"])
    assert.match(h, new RegExp(`aria-label="${l}: `), l);
  assert.doesNotMatch(h, /class=fbp/, "chiusa finché non si tocca un gruppo");
  assert.doesNotMatch(h, /Azzera filtri/);
  a.run("fltOpen('st')");
  h = a.main();
  assert.match(h, /aria-expanded=true aria-label="Stato di apprendimento/);
  assert.match(h, /data-v="due"  onchange="fltTog\(this.dataset.k,this.dataset.v\)"> da ripassare <small class=mu>1<\/small>/);
  a.run("fltTog('st','due')");
  h = a.main();
  assert.match(h, /class="fb on"[^>]*>da ripassare ▾/, "una voce: si vede il nome");
  a.run("fltTog('st','cons')");
  assert.match(a.main(), /class="fb on"[^>]*>Stato · 2 ▾/, "più voci: quante");
  assert.match(a.main(), /✕ Azzera filtri/);
  a.run("fltOpen('st')");
  assert.doesNotMatch(a.main(), /class=fbp/, "secondo tocco: si chiude");
  /* il gruppo «Selezione» aperto nel Ripasso infinito non resta aperto altrove */
  a.run("frOpen();fltOpen('m');go('home')");
  assert.doesNotMatch(a.main(), /class=fbp/);
});

test("Frasario «completa la frase»: la scelta funziona (prima il nome era coperto dal Ripasso infinito)", () => {
  const a = app0();
  a.run("FR={s:{zh:'我喝水',tg:'水',py:'',it:''},opts:['茶','水'],done:0,ok:0,typed:null,ts:Date.now()};frOpt(1)");
  assert.equal(a.run("FR.ok"), true);
  assert.equal(a.run("D.log.at(-1).k"), "e");
});

test("migrazione v21 → attuale (v22 e oltre): backup prima, filtro vuoto e selezione personalizzata, nessun dato cambia", () => {
  const d = deck({}, { schemaVersion: 21 });
  delete d.set.flt; delete d.set.infMode;
  const before = J(d), app = makeApp({ now: NOW, data: J(d) }), D = app.run("D");
  const S = app.run("SCHEMA");
  assert.ok(S >= 22);
  const bk = Object.keys(app.store).filter(k => k.startsWith("hanzisrs.backup-v" + S + "-"));
  assert.equal(bk.length, 1);
  assert.deepEqual(JSON.parse(app.store.getItem(bk[0])), before);
  assert.deepEqual(J(D.set.flt), { h: [], st: [], ty: [], ap: [], g: [], c: [] });
  assert.equal(D.set.infMode, "cal");
  assert.equal(D.schemaVersion, S);
  assert.deepEqual(J([D.cards.map(c => ({ id: c.id, zh: c.zh, cats: c.cats, tags: c.tags })), D.srs, D.log]),
    [before.cards.map(c => ({ id: c.id, zh: c.zh, cats: c.cats, tags: c.tags })), before.srs, before.log]);
  assert.deepEqual(app.run("queue().length") > 0, true, "senza filtri la coda è quella di prima");
});
