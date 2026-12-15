/* Sezione Scrittura (Fase 1 di 3): selezione delle parole deboli, messaggio per l'AI, archivio dei testi
   (salvataggio, riapertura, eliminazione), CSV, sincronizzazione, migrazione v14 → v15 con backup */
const test = require("node:test"), assert = require("node:assert");
const fs = require("fs"), path = require("path");
const { makeApp, card, st, data, DAY, ROOT } = require("../harness");
const HSKJS = fs.readFileSync(path.join(ROOT, "vendor", "hsk30.js"), "utf8");
const NOW = Date.UTC(2026, 11, 15, 18), old = NOW - 60 * DAY, far = NOW + 30 * DAY;
/* livello HSK di una parola, letto dalla lista vera */
const LV = new Map(); new Function("window", HSKJS)(globalThis.__h = {}); globalThis.__h.HSK30.split("\n").forEach(r => { const [l, zh] = r.split("\t"); if (!LV.has(zh)) LV.set(zh, +l) });

function deck(extra = {}) {
  /* a: difficile (D 9); b: due errori recenti (D 4); c: in ritardo di 10 giorni (D 3); h: in scadenza domani (D 2);
     d: facile e lontana (D 1) → punteggio 0; e: mai studiata; f: stesso carattere di a, meno difficile; g: archiviata */
  const cards = [card({ id: "a", zh: "爱", py: "ài", it: "amare" }), card({ id: "b", zh: "朋友", py: "péngyou", it: "amico" }),
    card({ id: "c", zh: "医生", py: "yīshēng", it: "medico" }), card({ id: "h", zh: "学习", py: "xuéxí", it: "studiare" }),
    card({ id: "d", zh: "我", py: "wǒ", it: "io" }), card({ id: "e", zh: "飞机", py: "fēijī", it: "aereo" }),
    card({ id: "f", zh: "爱", py: "ài", it: "amore" }), card({ id: "g", zh: "猫", py: "māo", it: "gatto", arch: true })];
  const srs = { a: st(old, NOW - 2 * DAY, far, { D: 9 }), b: st(old, NOW - 2 * DAY, far, { D: 4 }), c: st(old, NOW - 20 * DAY, NOW - 10 * DAY, { D: 3 }),
    h: st(old, NOW - 2 * DAY, NOW + DAY, { D: 2 }), d: st(old, NOW - 2 * DAY, far, { D: 1, reps: 9 }), f: st(old, NOW - 2 * DAY, far, { D: 8 }),
    g: st(old, NOW - 2 * DAY, NOW - 5 * DAY, { D: 10 }) };
  const log = [{ k: "s", t: NOW - 3 * DAY, id: "b", sk: "recognition", g: 1, ok: 0, ms: 2000 }, { k: "e", t: NOW - DAY, id: "b", sk: "production", ok: 0, ms: 3000 },
    { k: "s", t: NOW - 30 * DAY, id: "h", sk: "recognition", g: 1, ok: 0, ms: 2000 }];
  return data(cards, srs, Object.assign({ schemaVersion: 16, log, writes: [], prompts: [], set: { skills: ["recognition", "production"], hskAuto: false } }, extra));
}
const withHsk = app => { app.run(HSKJS); app.run("loadHsk()"); return app };

test("selezione: mix pesato di difficoltà, errori recenti e scadenza; niente doppioni, mai studiate, archiviate né punteggio 0", () => {
  const app = makeApp({ now: NOW, data: deck() });
  const P = JSON.parse(app.run("JSON.stringify(wrPick(20).map(x=>[x.c.id,Math.round(x.s*1000)]))"));
  /* a: .45·8/9 = .400 · b: .45·3/9 + .35·2/3 = .383 · c: .45·2/9 + .20·1 = .300 · h: .45·1/9 + .20·.5 = .150 (errore di 30 giorni fa ignorato) */
  assert.deepEqual(P, [["a", 400], ["b", 383], ["c", 300], ["h", 150]]);
  assert.deepEqual(JSON.parse(app.run("JSON.stringify(WR_W)")), { dif: .45, err: .35, due: .2 });
  assert.deepEqual(app.run("wrPick(2).map(x=>x.c.id)").slice(), ["a", "b"], "massimo rispettato");
  assert.equal(app.run("D.set.wrMax"), 20, "20 parole di default");
  assert.equal(app.run("wrPick().length"), 4);
});

test("messaggio: parole con pinyin e traduzione, livello HSK medio, collante entro un livello, istruzioni del tipo, formato fisso", () => {
  const app = withHsk(makeApp({ now: NOW, data: deck() }));
  const m = app.run("wrMsg(wrPick(3),'libero')");
  for (const l of ["1. 爱 (ài) — amare", "2. 朋友 (péngyou) — amico", "3. 医生 (yīshēng) — medico"]) assert.ok(m.includes(l), l);
  assert.ok(!m.includes("学习 (xuéxí)"), "solo le parole scelte nell'elenco");
  const L = ["爱", "朋友", "医生"].map(z => LV.get(z)), avg = Math.round(10 * L.reduce((a, b) => a + b) / 3) / 10;
  assert.ok(m.includes(`Livello HSK medio di queste parole: ${String(avg).replace(".", ",")} (HSK 3.0; 3 su 3`), m);
  assert.ok(m.includes(`entro il livello HSK ${Math.max(1, Math.ceil(avg))}`));
  assert.ok(m.includes("ognuna almeno 2 volte") && m.includes("NON deve contenere soltanto le parole da esercitare"));
  assert.match(m, /collante: .*我/, "parole facili conosciute come collante");
  assert.ok(!/collante: .*(爱|朋友|猫|飞机)/.test(m), "collante senza parole scelte, archiviate o mai studiate");
  assert.ok(m.includes("Tipo di esercizio: testo libero") && m.includes("«Testo libero sulle parole difficili»"));
  assert.ok(m.endsWith(app.run("WR_FMT")), "formato fisso in fondo");
  for (const h of ["TITOLO:", "TESTO:", "PINYIN:", "TRADUZIONE:", "PAROLE DA ESERCITARE:"]) assert.ok(m.includes("\n" + h), h);
  assert.ok(!/\n\n\n/.test(m));
});

test("messaggio senza lista HSK: livello non disponibile, collante entro HSK 2", () => {
  const app = makeApp({ now: NOW, data: deck() });
  app.run("HSKERR=true");
  const m = app.run("wrMsg(wrPick(3),'pinyin')");
  assert.ok(m.includes("Livello HSK medio di queste parole: non disponibile.") && m.includes("entro il livello HSK 2"));
});

test("cursori: default e istruzioni che cambiano il messaggio (lunghezza, peso, asse grammatica, tema, regola)", () => {
  const app = makeApp({ now: NOW, data: deck() });
  assert.deepEqual(["wrMax", "wrLen", "wrMix", "wrGram"].map(k => app.run("D.set." + k)), [20, 8, 40, 50]);
  const msg = () => app.run("wrMsg(wrPick(3),WR.type)");
  assert.ok(msg().includes("- Lunghezza: 8 frasi, numerate da 1 a 8.") && msg().includes("Circa il 40% delle parole") && msg().includes("il resto (circa il 60%)"));
  assert.ok(msg().includes("Equilibrio tra lessico e grammatica") && msg().includes("50 su 100"));
  app.run("setVal('wrLen',12);setVal('wrMix',100);setVal('wrGram',0)");
  let m = msg();
  assert.ok(m.includes("- Lunghezza: 12 frasi, numerate da 1 a 12.") && m.includes("Usa il più possibile le parole da esercitare") && !m.includes("NON deve contenere soltanto"));
  assert.ok(m.includes("Concentrati solo sul lessico") && m.includes("0 su 100"));
  app.run("setVal('wrMix',0);setVal('wrGram',100)");
  m = msg();
  assert.ok(m.includes("anche una sola volta ciascuna") && m.includes("Concentrati sulla grammatica: ripeti"));
  assert.equal(app.run("setVal('wrLen',40);D.set.wrLen"), 15, "massimo 15 frasi");
  assert.equal(app.run("setVal('wrMix',37);D.set.wrMix"), 35, "a passi di 5");
  /* l'asse grammatica non cambia la selezione */
  const ids = () => app.run("wrPick().map(x=>x.c.id).join()");
  const before = ids(); app.run("setVal('wrGram',20)"); assert.equal(ids(), before);
  assert.ok(!msg().includes("Tema:"));
  app.run("WR.theme='  una giornata al mercato ';WR.rule='了 per le azioni compiute'");
  assert.ok(msg().includes("- Tema: una giornata al mercato.") && !msg().includes("Regola grammaticale da usare"));
  app.run("WR.type='regola'");
  assert.ok(msg().includes("- Regola grammaticale da usare in tutte le frasi: 了 per le azioni compiute."));
});

test("vista: il messaggio si rifà quando cambia un cursore, il tipo o il tema; le modifiche a mano restano fino ad allora", async () => {
  const app = withHsk(makeApp({ now: NOW, data: deck() }));
  app.run("go('wr')");
  const h0 = app.main();
  assert.ok(h0.includes("Crea contenuti secondo le mie difficoltà") && !h0.includes("Parole scelte"));
  for (const k of ["s_wrMax", "s_wrLen", "s_wrMix", "s_wrGram"]) assert.ok(h0.indexOf(k) > 0 && h0.indexOf(k) < h0.indexOf("Crea contenuti"), k + " prima del pulsante");
  assert.ok(h0.indexOf("wrtheme") < h0.indexOf("Crea contenuti") && h0.includes("Tipo di esercizio"));
  await app.run("wrCreate()");
  const h = app.main();
  assert.ok(h.includes("Parole scelte (4)") && h.includes("id=wrmsg") && h.includes("Copia negli appunti"), "selezione e anteprima");
  assert.ok(h.includes("2 errori") && h.includes("in ritardo di 10 giorni"), "motivo della scelta");
  app.run("WR.msg='messaggio cambiato a mano';render()");
  assert.ok(app.main().includes("messaggio cambiato a mano"), "le modifiche restano");
  app.run("setVal('wrLen',5)");
  assert.ok(app.run("WR.msg").includes("5 frasi"), "il cursore rifà il messaggio");
  app.run("setVal('wrMax',3)");
  assert.equal(app.run("WR.P.length"), 3, "il numero di parole rifà la selezione");
  app.run("WR.theme='al mercato';render()");
  assert.ok(app.run("WR.msg").includes("Tema: al mercato"));
  app.run("wrType('traduzione')");
  assert.ok(app.run("WR.msg").includes("traduzione dall'italiano al cinese"), "il tipo rifà il messaggio");
  /* regola grammaticale: obbligatoria per il suo tipo */
  app.run("WR.P=null;wrType('regola')");
  await app.run("wrCreate()");
  assert.equal(app.run("WR.P"), null, "senza regola non si crea");
  app.run("WR.rule='是…的'"); await app.run("wrCreate()");
  assert.ok(app.run("WR.msg").includes("Regola grammaticale da usare in tutte le frasi: 是…的."));
  const empty = makeApp({ now: NOW, data: data([card({ id: "x" })], {}, { schemaVersion: 16 }) });
  empty.run("go('wr')");
  assert.ok(empty.main().includes("Non hai ancora parole studiate") && !empty.main().includes("Crea contenuti"));
});

test("formato fisso: le istruzioni si salvano solo con le intestazioni intatte; Ripristina default; copia bloccata", async () => {
  const app = withHsk(makeApp({ now: NOW, data: deck() }));
  app.run("go('wr');wrType('libero')");
  const def = app.run("WR_DEF('libero')");
  assert.equal(app.run("wrFmtOk(WR_DEF('libero'))"), true);
  for (const t of Object.keys(app.run("WR_TYPES"))) assert.ok(app.run(`wrFmtOk(WR_DEF('${t}'))`), t);
  /* tolta un'intestazione: non salvato, messaggio chiaro */
  app.run(`$('#wrpt').value=${JSON.stringify(def.replace("PINYIN:\n", ""))};wrPSave()`);
  assert.equal(app.run("D.prompts.length"), 0);
  assert.ok(app.main().includes("il formato della risposta è fisso") && app.main().includes("TITOLO, TESTO, PINYIN, TRADUZIONE, PAROLE DA ESERCITARE"));
  /* cambiata una riga del formato: non salvato */
  app.run(`$('#wrpt').value=${JSON.stringify(def.replace("TRADUZIONE:", "TRADUZIONE IN INGLESE:"))};wrPSave()`);
  assert.equal(app.run("D.prompts.length"), 0);
  /* istruzioni di contenuto cambiate: salvate, usate nel messaggio */
  const mine = def.replace("Tipo di esercizio: testo libero.", "Tipo di esercizio: testo libero sul mio quartiere.");
  app.run(`$('#wrpt').value=${JSON.stringify(mine)};wrPSave()`);
  assert.deepEqual(app.run("D.prompts.map(p=>p.id+':'+(p.text==" + JSON.stringify(mine) + "))"), ["libero:true"]);
  assert.ok(app.run("wrMsg(wrPick(2),'libero')").includes("sul mio quartiere"));
  assert.ok(app.main().includes("personalizzate"));
  assert.equal(JSON.parse(app.store.getItem("hanzisrs.v1")).prompts.length, 1, "salvate sul dispositivo");
  /* gli spazi in più non contano; uguali al default = nessun elemento */
  app.run(`$('#wrpt').value=${JSON.stringify(def.replace(/\n/g, "\n  "))};wrPSave()`);
  assert.equal(app.run("D.prompts.length"), 0);
  app.run(`$('#wrpt').value=${JSON.stringify(mine)};wrPSave();wrPReset()`);
  assert.equal(app.run("D.prompts.length"), 0, "Ripristina default");
  assert.ok(app.run("D.del['prompt:libero']") > 0, "lapide: il ritorno al default si sincronizza");
  /* copia: il messaggio senza formato non si copia */
  let copied = null; app.run("clip=(t)=>{globalThis.__c=t}");
  await app.run("wrCreate()");
  app.run(`$('#wrmsg').value=WR.msg.replace('PAROLE DA ESERCITARE:','');wrCopy()`);
  assert.equal(app.run("globalThis.__c"), undefined);
  app.run("$('#wrmsg').value=WR.msg;wrCopy()"); copied = app.run("globalThis.__c");
  assert.equal(copied, app.run("WR.msg"));
});

test("CSV delle istruzioni: esportazione e importazione, con controllo del formato", () => {
  const app = makeApp({ now: NOW, data: deck() });
  app.run("discarded=()=>{}");
  const mine = app.run("WR_DEF('pinyin')").replace("Niente nomi propri rari.", "Solo frasi sulla famiglia.");
  app.run(`wrPSet('pinyin',${JSON.stringify(mine)})`);
  const csv = app.run("wrPCsv()");
  assert.ok(csv.startsWith("tipo,istruzioni\n") && csv.includes("Solo frasi sulla famiglia."));
  const b = makeApp({ now: NOW, data: deck() }); b.run("discarded=()=>{}");
  const r = b.run(`wrPImp(${JSON.stringify(csv + '\nboh,"x"\nlibero,"senza formato"')})`);
  assert.deepEqual([r.a, r.bad], [4, 2]);
  assert.deepEqual(b.run("D.prompts.map(p=>p.id)"), ["pinyin"], "solo quelle diverse dal default");
  assert.equal(b.run("wrPrompt('pinyin')"), mine);
  assert.equal(b.run("wrPImp('a,b\\n1,2')"), null);
});

test("parser numerato: sezioni, numeri, markdown, righe spezzate; accoppiamento per numero o in ordine con avviso", () => {
  const app = makeApp({ now: NOW, data: deck() });
  const T = "**TITOLO:** Al mercato\n\nTESTO:\n2. 我买苹果。\n1. 我去市场。\n3) 苹果很\n好吃。\n**PINYIN:**\n1. Wǒ qù shìchǎng.\n2. Wǒ mǎi píngguǒ.\n3. Píngguǒ hěn hǎochī.\nTRADUZIONE：\n1、Vado al mercato.\n2、Compro mele.\n3、Le mele sono buone.\nPAROLE DA ESERCITARE:\n苹果 — 2";
  const p = app.run(`wrParse(${JSON.stringify(T)})`);
  assert.equal(p.title, "Al mercato"); assert.equal(p.ok, true);
  assert.deepEqual(p.zh.map(x => [x.n, x.t]), [[2, "我买苹果。"], [1, "我去市场。"], [3, "苹果很 好吃。"]]);
  const r = app.run(`wrPairs(wrParse(${JSON.stringify(T)}),'py')`);
  assert.equal(r.warn, true, "ordine diverso dei numeri: si segnala");
  const T2 = T.replace("2. 我买苹果。\n1. 我去市场。", "1. 我去市场。\n2. 我买苹果。");
  const r2 = app.run(`wrPairs(wrParse(${JSON.stringify(T2)}),'py')`);
  assert.equal(r2.warn, false);
  assert.deepEqual(r2.items.map(x => [x.n, x.zh, x.py, x.it]), [[1, "我去市场。", "Wǒ qù shìchǎng.", "Vado al mercato."], [2, "我买苹果。", "Wǒ mǎi píngguǒ.", "Compro mele."], [3, "苹果很 好吃。", "Píngguǒ hěn hǎochī.", "Le mele sono buone."]]);
  /* numero di frasi diverso: avviso, frasi usate come vengono (in ordine), niente blocco */
  const T3 = T2.replace("3. Píngguǒ hěn hǎochī.\n", "");
  const r3 = app.run(`wrPairs(wrParse(${JSON.stringify(T3)}),'py')`);
  assert.deepEqual([r3.warn, r3.na, r3.nz, r3.items.length, r3.items[2].zh, r3.items[2].py], [true, 2, 3, 3, "苹果很 好吃。", ""]);
  /* senza numeri: una riga = una frase, in ordine */
  const r4 = app.run(`wrPairs(wrParse("TESTO:\\n我好。\\n你好。\\nPINYIN:\\nWǒ hǎo.\\nNǐ hǎo."),'py')`);
  assert.deepEqual([r4.warn, r4.items.map(x => x.zh + "|" + x.py)], [true, ["我好。|Wǒ hǎo.", "你好。|Nǐ hǎo."]]);
  /* traduzione: si accoppia l'italiano */
  const r5 = app.run(`wrPairs(wrParse(${JSON.stringify(T2)}),'it')`);
  assert.deepEqual(r5.items.map(x => x.it), ["Vado al mercato.", "Compro mele.", "Le mele sono buone."]);
  assert.equal(app.run("wrParse('solo testo libero').ok"), false);
});

test("esercizio da pinyin frase per frase: niente caratteri giusti fino alla fine, confronto, salvataggio dell'esito", () => {
  const app = makeApp({ now: NOW, data: deck() });
  app.run("go('wr')");
  const T = "TITOLO: Al mercato\nTESTO:\n1. 我去市场。\n2. 苹果很好吃。\n3. 我好。\nPINYIN:\n1. Wǒ qù shìchǎng.\n2. Píngguǒ hěn hǎochī.\n3. Wǒ hǎo.\nTRADUZIONE:\n1. Vado al mercato.\n2. Le mele sono buone.\n3. Sto bene.";
  app.run(`WR.paste=${JSON.stringify(T)};wxStart(WR.paste,'py')`);
  let h = app.main();
  assert.ok(h.includes("Wǒ qù shìchǎng.") && !h.includes("我去市场") && !h.includes("Pǐngguǒ") && h.includes("frase 1 di 3") && h.includes("id=padc"), "solo il pinyin della frase");
  /* frase 1: caratteri riconosciuti (simulati come esito del pad): uno sbagliato, uno incerto */
  app.run(`PAD.res=[{ch:'我',top:['我'],v:'ok'},{ch:'去',top:['丢','去'],v:'inc'},{ch:'市',top:['巾'],v:'no'},{ch:'场',top:['场'],v:'ok'}];PAD.i=4;padFinish()`);
  h = app.main();
  assert.ok(h.includes("Frase scritta") && !h.includes("我去市场") && !h.includes("✗") && !h.includes("errato"), "nessun esito prima della fine");
  app.run("wxNext()");
  assert.ok(app.main().includes("Píngguǒ hěn hǎochī.") && app.main().includes("frase 2 di 3"));
  /* frase 2: tastiera, giusta (la punteggiatura non conta) */
  app.run("$('#padtxt').value='苹果很好吃';padCheck();wxNext()");
  /* frase 3: non scritta */
  app.run("wxNext()");
  h = app.main();
  assert.ok(h.includes("Confronto finale · 1 su 3 frasi fatte corrette") && !h.includes("Termina ora") && !h.includes("Non fatte"), "confronto");
  assert.ok(h.includes("我去市场") && h.includes("苹果很好吃") && h.includes("✗ errata") && h.includes("✓ corretta"), "caratteri giusti ed esiti");
  assert.ok(h.includes('<span class=wx-inc>丢</span>') && h.includes('<span class=wx-no>巾</span>'), "riconosciuti, con errori e incerti segnati");
  const o = app.run("WX.out").map(x => [x.got, x.ok]);
  assert.deepEqual(o, [["我丢巾场", 0], ["苹果很好吃", 1], ["··", 0]]);
  assert.equal(app.run("D.writes.length"), 0, "niente salvato da solo");
  app.run("wxSave()");
  const w = app.run("D.writes[0]");
  assert.deepEqual([w.type, w.title, w.text, w.runs.length, w.runs[0].ok, w.runs[0].n, w.runs[0].src], ["pinyin", "Al mercato", T, 1, 1, 3, "py"]);
  assert.equal(app.run("WR.paste"), "", "il testo incollato è ora in archivio");
  /* di nuovo dall'archivio: l'esito si aggiunge allo stesso testo */
  app.run(`wxStop();wrOpen('${w.id}')`);
  assert.ok(app.main().includes("Inizia esercizio") && app.main().includes("1 su 3 frasi corrette"));
  app.run(`wxStart(D.writes[0].text,'py','${w.id}');wxNext();wxNext();wxNext();wxSave()`);
  assert.deepEqual([app.run("D.writes.length"), app.run("D.writes[0].runs.length")], [1, 2]);
  app.run("wxStop()");
  assert.equal(app.run("WX"), null);
});

test("«Termina ora»: correzione solo sulle frasi fatte, la parte non fatta segnalata", () => {
  const app = makeApp({ now: NOW, data: deck() });
  app.run("go('wr')");
  const T = "TITOLO: Corto\nTESTO:\n1. 我好。\n2. 你好。\n3. 他好。\n4. 我们好。\nPINYIN:\n1. Wǒ hǎo.\n2. Nǐ hǎo.\n3. Tā hǎo.\n4. Wǒmen hǎo.\nTRADUZIONE:\n1. a\n2. b\n3. c\n4. d";
  app.run(`WR.paste=${JSON.stringify(T)};wxStart(WR.paste,'py')`);
  assert.ok(app.main().includes("Termina ora"));
  app.run("$('#padtxt').value='我好';padCheck();wxNext()");
  /* frase 2 iniziata (un carattere): conta; 3 e 4 non fatte */
  app.run("PAD.res=[{ch:'你',top:['你'],v:'ok'}];PAD.i=1;wxEnd()");
  let h = app.main();
  assert.ok(h.includes("Confronto finale · 1 su 2 frasi fatte corrette"), "punteggio solo sulle fatte");
  assert.ok(h.includes("Non fatte: 2 di 4") && h.includes("(3, 4)") && h.includes("Parte non fatta") && h.includes("他好") && h.includes("我们好") && h.includes("— non fatta"), "parte non fatta segnalata con la soluzione");
  assert.deepEqual(app.run("WX.out").map(x => [x.got, x.ok]), [["我好", 1], ["你·", 0]]);
  app.run("wxSave()");
  const r = app.run("D.writes[0].runs[0]");
  assert.deepEqual([r.ok, r.n, r.items.length], [1, 2, 2]);
  /* frase in corso senza niente di scritto: non conta */
  app.run("wxStop();wxStart(D.writes[0].text,'py',D.writes[0].id);wxEnd()");
  h = app.main();
  assert.ok(h.includes("Nessuna frase fatta") && h.includes("Non fatte: 4 di 4") && /disabled>Salva risultato/.test(h));
  app.run("wxSave()");
  assert.equal(app.run("D.writes[0].runs.length"), 1, "niente da salvare");
});

test("altri tipi: testo intero, traduzione con l'italiano e soluzione nascosta, pad facoltativo per frase o su tutte", async () => {
  const T = "TITOLO: Traduci\nTESTO:\n1. 我喝茶。\n2. 他是学生。\nPINYIN:\n1. Wǒ hē chá.\n2. Tā shì xuésheng.\nTRADUZIONE:\n1. Bevo il tè.\n2. Lui è uno studente.";
  const app = makeApp({ now: NOW, data: deck({ writes: [{ id: "t1", ts: NOW, type: "traduzione", title: "Traduci", text: T, words: [], prompt: "", runs: [] }, { id: "l1", ts: NOW, type: "libero", title: "Libero", text: T, words: [], prompt: "", runs: [] }] }) });
  app.run("askDlg=async()=>true;go('wr');wrOpen('t1')");
  let h = app.main();
  assert.ok(h.includes("1. Bevo il tè.") && h.includes("<summary><small>Soluzione</small></summary><span class=zh style=\"font-size:20px\">我喝茶。") && h.includes("Esercizio su tutte le frasi"));
  app.run("wrPadOpen('t1',1)");
  assert.ok(app.run("PAD.zh") == "他是学生" && app.run("PAD.show") == 1 && app.main().includes("id=padc"), "pad sulla frase 2");
  app.run("$('#padtxt').value='他是学生';padCheck()");
  assert.ok(app.main().includes("Esito: corretto") && !app.main().includes("Valutazione suggerita"), "esito subito, senza valutazione FSRS");
  app.run("wxStart(D.writes[0].text,'it','t1')");
  assert.ok(app.main().includes("Bevo il tè.") && !app.main().includes("我喝茶"), "esercizio su tutte: si vede l'italiano");
  await app.run("wxStop()"); app.run("wrOpen('l1')");
  h = app.main();
  assert.ok(h.includes("我喝茶。") && h.includes("Wǒ hē chá.") && h.includes("Il pad è facoltativo"), "testo intero con ✍ per frase");
  assert.equal(app.run("JSON.stringify(D.srs)"), JSON.stringify(deck().srs), "nessun cambio al ripasso");
  assert.equal(app.run("D.log.length"), 3, "nessun evento nelle statistiche");
});

test("archivio: si salva solo su richiesta, con data e tipo; si riapre e si elimina; nessuna parola nuova", async () => {
  const app = withHsk(makeApp({ now: NOW, data: deck() }));
  app.run("askDlg=async()=>true;go('wr');wrType('libero')");
  await app.run("wrCreate()");
  const n0 = app.run("D.cards.length+D.dict.length");
  app.run("wrSave()");
  assert.equal(app.run("D.writes.length"), 0, "campo vuoto: niente salvato");
  const T = "TITOLO: Al parco\nTESTO:\n1. 我爱我的朋友。\n2. 我的朋友是医生。\nPINYIN:\n1. Wǒ ài wǒ de péngyou.\n2. Wǒ de péngyou shì yīshēng.\nTRADUZIONE:\n1. Amo il mio amico.\n2. Il mio amico è medico.";
  app.run(`WR.paste=${JSON.stringify(T)};$('#wrin').value=WR.paste;wrSave()`);
  const w = app.run("D.writes[0]");
  assert.equal(w.title, "Al parco"); assert.equal(w.type, "libero"); assert.equal(w.ts, NOW); assert.equal(w.text, T);
  assert.deepEqual([...w.words], ["爱", "朋友", "医生", "学习"]); assert.ok(w.prompt.includes("TITOLO:"));
  assert.equal(app.run("D.cards.length+D.dict.length"), n0, "nessuna parola nuova");
  assert.equal(JSON.parse(app.store.getItem("hanzisrs.v1")).writes.length, 1, "salvato sul dispositivo");
  assert.ok(app.main().includes("Al parco") && app.main().includes("wrOpen("), "in archivio");
  app.run(`wrOpen(${JSON.stringify(w.id)})`);
  assert.ok(app.main().includes("我爱我的朋友") && app.main().includes("Messaggio usato"), "riaperto");
  app.run("wrOpen(null);WR.paste='altro testo'");
  await app.run("wrDiscard()");
  assert.equal(app.run("WR.paste"), ""); assert.equal(app.run("D.writes.length"), 1);
  await app.run(`wrDel(${JSON.stringify(w.id)})`);
  assert.equal(app.run("D.writes.length"), 0);
  assert.ok(app.run(`D.del["write:${w.id}"]`) > 0, "lapide per la sincronizzazione");
});

test("CSV: esportazione e importazione dei testi con gli esiti (andata e ritorno, duplicati, righe scartate)", () => {
  const runs = [{ ts: NOW, src: "py", ok: 1, n: 2, items: [{ zh: "你好", got: "你好", ok: 1 }, { zh: "咖啡", got: "加啡", ok: 0 }] }];
  const app = makeApp({ now: NOW, data: deck({ writes: [{ id: "w1", ts: NOW - DAY, type: "pinyin", title: "Al bar, \"caffè\"", text: "A：你好！\nB：你好。", words: ["你好", "咖啡"], prompt: "msg", runs }] }) });
  const csv = app.run("wrCsv()");
  assert.ok(csv.startsWith("data,tipo,titolo,parole,testo,esercizi\n"));
  const b = makeApp({ now: NOW, data: deck() });
  b.run("discarded=()=>{}");
  const bad = 'x,libero,senza data,,ciao,\n2026-12-01T10:00:00Z,poesia,tipo strano,,testo,\n2026-12-01T10:00:00Z,libero,vuoto,,,\n2026-12-01T10:00:00Z,libero,esiti rotti,,altro,{rotto';
  const r = b.run(`wrImp(${JSON.stringify(csv + "\n" + bad)})`);
  assert.deepEqual({ a: r.a, d: r.d, bad: r.bad }, { a: 1, d: 0, bad: 4 });
  const w = b.run("D.writes[0]");
  assert.deepEqual([w.ts, w.type, w.title, w.text, [...w.words], JSON.stringify(w.runs)], [NOW - DAY, "pinyin", "Al bar, \"caffè\"", "A：你好！\nB：你好。", ["你好", "咖啡"], JSON.stringify(runs)]);
  assert.equal(b.run(`wrImp(${JSON.stringify(csv)}).d`), 1, "duplicato saltato");
  assert.equal(b.run("wrImp('a,b\\n1,2')"), null, "senza colonna testo: rifiutato");
  /* CSV della Fase 1 (senza colonna esercizi): si legge ancora */
  assert.equal(b.run(`wrImp("data,tipo,titolo,parole,testo\\n2026-12-01T10:00:00Z,libero,Vecchio,,vecchio testo").a`), 1);
});

test("backup e sincronizzazione: i testi viaggiano per elemento come le note", () => {
  const app = makeApp({ now: NOW, data: deck() });
  const w = (id, u, text) => ({ id, ts: NOW, u, type: "testo", title: id, text, words: [], prompt: "" });
  const L = Object.assign(deck(), { updatedAt: NOW, writes: [w("x", NOW, "locale"), w("y", NOW - 9, "vecchio")], del: {} });
  const R = Object.assign(deck(), { updatedAt: NOW - 1, writes: [w("y", NOW - 1, "nuovo"), w("z", NOW - 1, "remoto")], del: { "write:x": NOW + 1 } });
  const M = app.run(`mergeData(${JSON.stringify(L)},${JSON.stringify(R)})`);
  assert.deepEqual(M.writes.map(x => x.id + ":" + x.text).sort(), ["y:nuovo", "z:remoto"], "vince la modifica più recente, la lapide cancella");
  assert.ok(app.run("dataSig({...D,writes:[{id:1}]})") != app.run("dataSig(D)"), "un testo nuovo cambia la firma");
  /* il backup JSON è l'intero D */
  app.run("D.writes.push({id:'k',ts:1,type:'testo',title:'t',text:'x',words:[],prompt:''})");
  let out = ""; app.run("dlFile=(n,t)=>{globalThis.__bk=t}"); app.run("expJson()"); out = app.run("__bk");
  assert.equal(JSON.parse(out).writes[0].id, "k");
});

test("sincronizzazione delle istruzioni: per elemento, il ritorno al default (lapide) vince sulle vecchie", () => {
  const app = makeApp({ now: NOW, data: deck() });
  const L = Object.assign(deck(), { updatedAt: NOW, prompts: [{ id: "pinyin", text: "mie", u: NOW }], del: { "prompt:libero": NOW } });
  const R = Object.assign(deck(), { updatedAt: NOW - 1, prompts: [{ id: "libero", text: "vecchie", u: NOW - 5 }, { id: "regola", text: "remote", u: NOW - 1 }], del: {} });
  const M = app.run(`mergeData(${JSON.stringify(L)},${JSON.stringify(R)})`);
  assert.deepEqual(M.prompts.map(p => p.id + ":" + p.text).sort(), ["pinyin:mie", "regola:remote"]);
});

test("migrazione alla v16 da v14 e da v15: backup completo, D.prompts vuoto, tipi della Fase 1 → libero, nessun dato perso", () => {
  const d = deck(); d.schemaVersion = 14; delete d.writes;
  const app = makeApp({ now: NOW, data: JSON.parse(JSON.stringify(d)) });
  const bk = Object.keys(app.store).filter(k => k.startsWith("hanzisrs.backup-v" + app.run("SCHEMA") + "-"));
  assert.equal(bk.length, 1);
  assert.equal(JSON.stringify(JSON.parse(app.store[bk[0]]).cards), JSON.stringify(d.cards));
  assert.equal(app.run("D.schemaVersion"), app.run("SCHEMA"));
  assert.deepEqual([app.run("D.writes").length, app.run("D.prompts").length], [0, 0]);
  for (const k of ["srs", "log", "cards"]) assert.equal(JSON.stringify(app.run("D." + k)), JSON.stringify(d[k]), k);
  /* v15 con testi della Fase 1 */
  const W = ["testo", "dialogo", "frasi"].map((t, i) => ({ id: "w" + i, ts: NOW - i, type: t, title: t, text: "TESTO:\n1. 你好。", words: ["你好"], prompt: "p", u: NOW - 9 }));
  const d15 = deck({ writes: W }); d15.schemaVersion = 15;
  const b = makeApp({ now: NOW, data: JSON.parse(JSON.stringify(d15)) });
  assert.equal(Object.keys(b.store).filter(k => k.startsWith("hanzisrs.backup-v" + b.run("SCHEMA") + "-")).length, 1, "backup anche da v15");
  assert.deepEqual(b.run("D.writes.map(w=>[w.type,w.form,w.title,w.text,w.runs.length].join('|'))"), ["libero|testo|testo|TESTO:\n1. 你好。|0", "libero|dialogo|dialogo|TESTO:\n1. 你好。|0", "libero|frasi|frasi|TESTO:\n1. 你好。|0"]);
  b.run("go('wr');wrOpen('w1')");
  assert.ok(b.main().includes("Testo libero sulle parole difficili"), "si aprono");
  /* archivio remoto di un'app vecchia: portato al formato attuale */
  assert.equal(app.run(`syncRemote(${JSON.stringify(d15)}).writes[0].type`), "libero");
});
