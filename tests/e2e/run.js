/* Test Playwright: apre index.html in Chromium headless, controlla la console e il comportamento.
   Uso: node e2e/run.js  (dalla cartella tests/) */
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs");
const ROOT = path.resolve(__dirname, "../.."), SHOTS = path.join(__dirname, "..", "shots");
fs.mkdirSync(SHOTS, { recursive: true });
const DAY = 864e5;

/* Le librerie sono in vendor/: nessuna CDN. Supabase non è raggiungibile nei test. */
/* Wikimedia finto: ogni ricerca restituisce quattro file; i primi tre hanno la parola cercata nel titolo, il quarto no (va scartato). Le immagini sono icon-512.png */
const PNG = fs.readFileSync(path.join(ROOT, "icon-512.png"));
const commons = q => ({ query: { pages: Object.fromEntries([1, 2, 3, 4].map(i => [i, { index: i, title: "File:" + (i < 4 ? q.replace(" filetype:bitmap", "") + "-" + i : "Altro-" + i) + ".png", imageinfo: [{ url: `https://upload.wikimedia.org/w/${encodeURIComponent(q)}-${i}.png`, thumburl: `https://upload.wikimedia.org/w/thumb/${encodeURIComponent(q)}-${i}.png`, mime: "image/png", width: 800, height: 600, descriptionurl: "https://commons.wikimedia.org/wiki/File:x" + i + ".png", extmetadata: { Artist: { value: "<b>Autore " + i + "</b>" }, LicenseShortName: { value: "CC BY-SA 4.0" } } }] }])) } });
const IMGLOG = [];
async function routeCdn(page) {
  await page.route(/supabase\.co/, r => r.abort());
  await page.route(/commons\.wikimedia\.org/, r => { const q = new URL(r.request().url()).searchParams; IMGLOG.push(q.get("gsrsearch") + "@" + q.get("gsroffset")); r.fulfill({ status: 200, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: JSON.stringify(q.get("gsroffset") == "0" ? commons(q.get("gsrsearch")) : {}) }) });
  await page.route(/upload\.wikimedia\.org/, r => r.fulfill({ status: 200, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "image/png", body: PNG }));
}
/* Voce cinese finta, così la versione Ascolto è attiva */
const FAKE_VOICE = `(()=>{const s=window.speechSynthesis;if(!s)return;s.getVoices=()=>[{lang:"zh-CN",name:"finta"}];s.speak=()=>{};window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}}})()`;

/* Nomi concreti al posto di «parola N»: con questi la ricerca automatica delle immagini parte */
const NOUNS = "gatto cane mela pane libro sedia treno casa fiore albero tazza scarpa luna pesce banana".split(" ");
const concrete = d => { d.cards.forEach((c, i) => c.it = NOUNS[i]); return d };
function seed(now) {
  const cards = [], srs = {}, W = "我 你 他 好 是 不 人 大 中 学 生 吃 喝 水 茶".split(" "), P = "wǒ nǐ tā hǎo shì bù rén dà zhōng xué shēng chī hē shuǐ chá".split(" ");
  W.forEach((zh, i) => {
    const id = "c" + i;
    cards.push({ id, src: "esterno", zh, py: P[i], it: "parola " + i, cats: ["HSK 1"], tags: [], img: null, ex: "", exPy: "", exIt: "", added: 1e12 + i });
    const old = now - (5 + i) * DAY;
    if (i < 10) srs[id] = { reps: 3, lapses: 0, S: 4, D: 5, due: now - (i + 1) * 6e4, last: old, first: old, lg: 3, cons: 0, eerr: 0 };
    if (i < 6) srs[id + ":production"] = { reps: 2, lapses: 0, S: 3, D: 5, due: now - (i + 1) * 6e4 - 3e4, last: old, first: old, lg: 3, cons: 0, eerr: 0 };
    if (i < 3) srs[id + ":pinyin"] = { reps: 1, lapses: 0, S: 2, D: 5, due: now - 9e4, last: old, first: old, lg: 3, cons: 0, eerr: 0 };
  });
  return { schemaVersion: 5, cards, srs, log: [], sents: [], notes: [], dict: [], set: {} };
}

const checks = [];
const ok = (c, m) => { checks.push((c ? "OK   " : "FAIL ") + m); if (!c) process.exitCode = 1 };

const errs = [];
/* Nuova pagina con dati iniziali. opts.clipboard: concede gli appunti; opts.noClipboard: li toglie */
async function open(b, d, opts = {}) {
  const ctx = await b.newContext({ viewport: opts.viewport || { width: 390, height: 844 }, colorScheme: opts.scheme || "light", hasTouch: !!opts.touch, deviceScaleFactor: opts.dpr || 1, acceptDownloads: true });
  if (opts.clipboard) await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  const p = await ctx.newPage();
  p.on("console", m => { if (m.type() == "error" || m.type() == "warning") errs.push(m.type() + ": " + m.text()) });
  p.on("pageerror", e => errs.push("pageerror: " + e.message));
  await routeCdn(p);
  await p.addInitScript(FAKE_VOICE);
  if (opts.init) await p.addInitScript(opts.init);
  if (opts.noClipboard) await p.addInitScript(() => { Object.defineProperty(navigator, "clipboard", { value: undefined }) });
  await p.addInitScript(d => { if (!localStorage.getItem("hanzisrs.v1")) localStorage.setItem("hanzisrs.v1", d) }, JSON.stringify(d));
  await p.goto("file://" + path.join(ROOT, "index.html"));
  await p.waitForTimeout(600);
  return p;
}
const shot = (p, n, full) => p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: !!full });

async function blockA(b) {
  const p = await open(b, seed(Date.now()));
  ok(await p.evaluate(() => typeof FSRS == "object" && typeof FSRS.fsrs == "function"), "FSRS caricato da vendor/");
  await shot(p, "a-home");
  await p.click("text=Inizia ripasso");
  /* le prime 10 carte mostrano più di un tipo di fronte */
  const seen = [];
  for (let i = 0; i < 10; i++) {
    const sk = await p.getAttribute("#card", "data-sk");
    const id = await p.evaluate(() => cur && cur.id);
    seen.push(id + ":" + sk);
    await p.keyboard.press("ArrowRight");
    await p.waitForTimeout(50);
  }
  const kinds = new Set(seen.map(x => x.split(":")[1]));
  ok(kinds.size > 1, "A: prime 10 carte, tipi di fronte: " + [...kinds].join(", "));
  const ids = seen.map(x => x.split(":")[0]);
  ok(ids.every((x, i) => ids.slice(Math.max(0, i - 3), i).indexOf(x) < 0), "A: stessa parola mai a meno di 4 voci: " + ids.join(" "));
  ok((await p.evaluate(() => D.log.length)) == 10, "A: 10 valutazioni registrate");
  for (const v of ["home", "ex", "stats", "lib", "set", "dict", "sents", "drafts"]) { await p.evaluate(v => go(v), v); await p.waitForTimeout(100) }
  await p.evaluate(() => { go("ex"); setCat("quiz") });
  ok(await p.evaluate(() => !!Q), "A: Quiz raggiungibile da Allenamento");
  await p.close();
}

async function blockF(b) {
  const d = seed(Date.now());
  d.dict = [{ id: "d1", zh: "老师", py: "", pos: "", it: "", tags: [], ex: "", tit: "", cat: "Vocaboli", ts: 1 }];
  let p = await open(b, d, { clipboard: true });
  ok((await p.textContent("#drn")) == "1", "F: badge Bozze = 1");
  await p.click("nav button[data-v=drafts]");
  await p.fill("#dradd", "朋友");
  await p.click("text=+ Aggiungi alle Bozze");
  ok((await p.textContent("#drn")) == "2", "F: parola aggiunta, badge = 2");
  await p.click("text=Copia tutto per l'AI");
  await p.waitForTimeout(200);
  const cb = await p.evaluate(() => navigator.clipboard.readText());
  ok(cb.endsWith("\n\n老师\n朋友") && cb.startsWith("Sei un assistente"), "F: un clic copia prompt + elenco negli appunti");
  ok((await p.locator("text=inviata").count()) == 2, "F: bozze segnate come inviate");
  await p.fill("#drai", "老师;lǎoshī;HSK1;insegnante. 他是老师。\n朋友;péngyou;HSK1;amico\nriga sbagliata");
  await p.click("text=Leggi la risposta");
  await shot(p, "f-anteprima");
  ok((await p.evaluate(() => DRPV.bad.length)) == 1 && (await p.inputValue("#drai")).includes("riga sbagliata"), "F: anteprima segnala le righe scartate, testo incollato conservato");
  await p.click("text=Conferma e crea le carte");
  ok((await p.evaluate(() => drafts().length)) == 0 && (await p.evaluate(() => D.cards.some(c => c.zh == "老师" && c.it == "insegnante"))), "F: risposta dell'AI crea le carte e svuota le bozze");
  await p.close();
  p = await open(b, d, { noClipboard: true });
  await p.evaluate(() => go("drafts"));
  await p.click("text=Copia tutto per l'AI");
  const sel = await p.evaluate(() => { const t = document.querySelector("#clipm textarea"); return t && t.selectionEnd - t.selectionStart == t.value.length && t.value.length > 0 });
  await shot(p, "f-senza-clipboard");
  ok(sel, "F: senza clipboard, riquadro con testo già selezionato");
  await p.close();
}

async function blockG(b) {
  const p = await open(b, seed(Date.now()));
  await p.click("text=Inizia ripasso");
  await p.keyboard.press("Space");
  await p.waitForTimeout(400); /* fine della rotazione della carta */
  const id = await p.evaluate(() => cur.id), box = await p.locator("#card").boundingBox();
  await p.mouse.move(box.x + 60, box.y + 40); await p.mouse.down(); await p.waitForTimeout(750); await p.mouse.up();
  ok(await p.isVisible("#sheet"), "G: pressione prolungata sulla carta apre la scheda");
  ok((await p.evaluate(() => flip)) == 1, "G: la carta resta girata (la pressione non la gira)");
  await p.keyboard.press("ArrowRight");
  ok((await p.evaluate(() => D.log.length)) == 0, "G: con la scheda aperta la tastiera non valuta la carta");
  await shot(p, "g-scheda");
  await p.click("#sheet >> text=✎ Modifica");
  await p.fill("#f_it", "traduzione corretta");
  await p.click("#sheet button:text-is(\"Salva\")");
  await p.keyboard.press("Escape");
  ok(!(await p.isVisible("#sheet")), "G: Esc chiude la scheda");
  const st = await p.evaluate(() => [cur.id, flip, D.cards.find(c => c.id == cur.id).it]);
  ok(st.join() == id + ",1,traduzione corretta" && (await p.textContent("#card")).includes("traduzione corretta"), "G: stessa carta, girata, con il testo nuovo " + st.join() + " atteso " + id);
  await p.evaluate(() => { go("ex"); setCat("speedy") });
  const tb = await p.locator("[data-word] >> nth=0").boundingBox();
  await p.mouse.move(tb.x + 10, tb.y + 10); await p.mouse.down(); await p.waitForTimeout(750); await p.mouse.up();
  ok(await p.isVisible("#sheet"), "G: pressione prolungata su una tessera di Accoppia apre la scheda");
  ok((await p.evaluate(() => MG.sl)) == null, "G: la pressione prolungata non seleziona la tessera");
  await p.click("#sheet button[aria-label=Chiudi]");
  await p.evaluate(() => setCat("quiz"));
  await p.click(".opt >> nth=0");
  await p.click("text=ⓘ Scheda");
  await p.click("#sheet button[aria-label=Chiudi]");
  ok((await p.evaluate(() => Q.done)) == 1 && (await p.locator("text=Avanti").count()) == 1, "G: dopo la scheda il quiz mostra ancora l'esito");
  await p.close();
}

async function blockH(b) {
  const d = seed(Date.now());
  d.sents = [{ id: "s1", src: "esterno", zh: "我们坐出租车去火车站。", py: "wǒmen zuò chūzūchē qù huǒchēzhàn", it: "Andiamo alla stazione in taxi", lv: 1, tg: "" }];
  const p = await open(b, d);
  await p.waitForFunction(() => CEDW && window.pinyinPro);
  const EXP = { "我是中国人。": "我|是|中国人|。", "我想去商店买东西。": "我|想|去|商店|买东西|。", "桌子上有一本书。": "桌子|上|有|一|本|书|。", "我们坐出租车去火车站。": "我们|坐|出租车|去|火车站|。", "星期六我们去飞机场。": "星期六|我们|去|飞机场|。" };
  const got = await p.evaluate(E => Object.keys(E).map(t => segWords(t).join("|")), EXP);
  ok(got.join() == Object.values(EXP).join(), "H: Chromium, scomposizioni attese: " + got.join("  "));
  await p.evaluate(() => { go("ex"); setCat("frasi"); FM = "ro"; RO = null; render() });
  const n = await p.locator("#reb [data-rs]").count();
  ok(n == 5, "H: Riordina usa 5 tessere-parola (non 10 caratteri): " + n);
  for (const w of ["我们", "坐", "出租车", "去", "火车站"]) await p.click(`#reb [data-rs]:has(.zh:text-is("${w}"))`);
  ok((await p.locator("text=Corretta!").count()) == 1, "H: ordine giusto riconosciuto");
  await shot(p, "h-riordina");
  await p.click("text=Correggi la scomposizione");
  ok((await p.evaluate(() => V)) == "seg", "H: dalla soluzione si apre Scomponi");
  await shot(p, "h-scomponi");
  const before = await p.evaluate(() => drafts().length);
  await p.click(".st-unk >> text=+ Bozze >> nth=0");
  ok((await p.evaluate(() => drafts().length)) == before + 1, "H: parola sconosciuta mandata alle Bozze con un tocco");
  await p.evaluate(() => go("sents"));
  await p.fill("#sio", "我很高兴认识你,wǒ hěn gāoxìng rènshi nǐ,Piacere di conoscerti,1,认识");
  await p.click("text=Importa frasi incollate");
  await p.waitForTimeout(200);
  ok((await p.evaluate(() => D.sents.at(-1).seg.join("|"))) == "我|很|高兴|认识|你", "H: frase importata già scomposta");
  await p.close();
}

async function blockI(b) {
  const p = await open(b, seed(Date.now()));
  await p.evaluate(() => { REV = 1; go("home"); flip = 1; render() });
  const id = await p.evaluate(() => cur.id);
  await p.click("#isl");
  ok((await p.locator("#note textarea").count()) == 1, "I: il pulsante flottante apre la nota senza lasciare la carta");
  await p.fill("#nt", "ricordare il tono");
  await shot(p, "i-nota-rapida");
  await p.click("text=Salva nota");
  ok((await p.evaluate(() => [cur.id, flip, D.log.length, D.notes[0].ref && D.notes[0].ref.id].join())) == [id, 1, 0, id].join(), "I: stessa carta, stessa faccia, nessuna valutazione, nota collegata");
  ok((await p.locator("#card .ntag").count()) == 1, "I: indicatore di nota sulla carta");
  await p.click("nav >> text=Note");
  ok((await p.locator("#nlist .box").count()) == 1, "I: la nota compare nella vista Note");
  await p.selectOption("select[aria-label=Tipo]", "libere");
  ok((await p.locator("#nlist .box").count()) == 0, "I: filtro Libere");
  await shot(p, "i-note");
  await p.close();
}

async function blockJ(b) {
  const p = await open(b, seed(Date.now()));
  await p.evaluate(() => go("set"));
  /* Fase 2 A: sezioni a tendina, all'inizio aperta solo «Gestione categorie»; lo stato resta per la sessione */
  const st0 = await p.evaluate(() => [...document.querySelectorAll("details[data-sec]")].map(d => d.dataset.sec + ":" + (d.open ? 1 : 0)));
  ok(st0.filter(x => x.endsWith(":1")).join() == "cat:1", "A2: all'inizio è aperta solo Gestione categorie: " + st0.join(" "));
  await p.click("details[data-sec=asp] > summary"); await p.click("details[data-sec=cat] > summary"); await p.waitForTimeout(150);
  await p.evaluate(() => go("home")); await p.evaluate(() => go("set"));
  const st1 = await p.evaluate(() => [...document.querySelectorAll("details[open][data-sec]")].map(d => d.dataset.sec).join());
  ok(st1 == "asp", "A2: dopo essere tornati, aperte le stesse sezioni: " + st1);
  await p.reload(); await p.waitForTimeout(400); await p.evaluate(() => go("set"));
  ok(await p.evaluate(() => [...document.querySelectorAll("details[open][data-sec]")].map(d => d.dataset.sec).join()) == "asp", "A2: stato ricordato per la sessione (anche dopo ricarica)");
  await p.evaluate(() => document.querySelectorAll("details[data-sec]").forEach(d => d.open = true));
  const secs = await p.locator("details[data-sec] h3").allTextContents();
  ok(secs.join("|") == "Gestione categorie|Ripasso|Versioni delle carte|Esercizi|Scrittura|Aspetto|Audio|Gesti e tastiera|Dati e sincronizzazione|Bozze e AI|Avanzate", "J: sezioni " + secs.join(", "));
  const noHelp = await p.evaluate(() => [...document.querySelectorAll(".srow")].filter(r => !r.querySelector("small.h")).length);
  ok(noHelp == 0, "J: ogni impostazione ha la sua spiegazione");
  await shot(p, "j-impostazioni", true);
  await p.fill("#setq", "vibra");
  const vis = await p.evaluate(() => [...document.querySelectorAll(".srow")].filter(r => r.offsetParent).map(r => r.dataset.q.slice(0, 20)));
  ok(vis.length == 1 && vis[0].startsWith("vibrazione"), "J: la ricerca trova l'impostazione: " + vis.join(","));
  await p.fill("#setq", "");
  await p.click("button:text-is('Intensivo')");
  ok((await p.evaluate(() => [D.set.profile, D.set.newPerDay].join())) == "intensivo,20", "J: profilo Intensivo");
  await p.selectOption("#s_accent", "blu");
  const ac = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ac").trim());
  ok(ac == "#1d5fbf", "J: colore di accento applicato: " + ac);
  await p.fill("#s_newPerDay", "7"); await p.press("#s_newPerDay", "Tab");
  ok((await p.evaluate(() => [D.set.profile, D.set.newPerDay].join())) == "custom,7", "J: modifica → Personalizzato");
  ok((await p.locator("button:text-is('Personalizzato')").count()) == 1, "J: pulsante Personalizzato");
  await p.focus("#s_keys_1"); await p.keyboard.press("j");
  ok((await p.evaluate(() => D.set.keys[1])) == "j", "J: tasto rapido catturato");
  const dl = p.waitForEvent("download");
  await p.click("text=Esporta impostazioni");
  const f = await (await dl).path();
  ok(JSON.parse(fs.readFileSync(f, "utf8")).set.newPerDay == 7, "J: file delle impostazioni scaricato");
  await p.evaluate(() => { REV = 1; go("home") });
  const id = await p.evaluate(() => cur.id);
  await p.keyboard.press("j");
  ok((await p.evaluate(() => D.log.length == 1 && D.log[0].g == 1 && D.log[0].id)) == id, "J: il tasto scelto valuta la carta");
  await p.evaluate(() => { D.set.theme = "dark"; save(); go("set"); document.querySelectorAll("details[data-sec]").forEach(d => d.open = true) });
  await shot(p, "j-impostazioni-scuro");
  await p.close();
}

/* Blocco B+K: screenshot a 390×844 e 1280×800, chiaro e scuro; nessun testo tagliato, nessuno scorrimento orizzontale */
async function blockB(b) {
  const now = Date.now(), d = seed(now);
  for (let i = 0; i < 160; i++) d.log.push({ t: now - Math.floor(i / 6) * DAY - i * 6e4, id: "c" + (i % 10), k: "s", sk: SKS[i % 4], g: i % 5 ? 3 : 1, ok: i % 5 ? 1 : 0, n: 0, ms: 4000 });
  d.cards[0].ex = "我爱我的家。"; d.cards[0].exIt = "Amo la mia casa.";
  d.dict = [{ id: "d1", zh: "学校", py: "xuéxiào", it: "scuola", cat: "Vocaboli" }];
  const bad = [];
  for (const [vw, vh] of [[390, 844], [1280, 800]]) for (const scheme of ["light", "dark"]) {
    const p = await open(b, d, { viewport: { width: vw, height: vh }, scheme }), tag = `${vw}-${scheme}`;
    const check = async name => {
      const r = await p.evaluate(() => {
        const m = document.querySelector("main"), out = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push("pagina più larga dello schermo");
        if (m.scrollWidth > m.clientWidth + 1) out.push("scorrimento orizzontale in main");
        document.querySelectorAll("main button, main h2, main h3, main label, main .chip, main .sktag, nav button, .rate button").forEach(e => { if (e.offsetParent && e.scrollWidth > e.clientWidth + 1) out.push("tagliato: " + e.textContent.trim().slice(0, 30)) });
        return out;
      });
      r.forEach(x => bad.push(`${tag} ${name}: ${x}`));
      await shot(p, `b-${tag}-${name}`);
    };
    await check("home");
    for (const sk of SKS) {
      await p.evaluate(sk => { D.set.skills = [sk]; REV = 1; flip = 0; go("home") }, sk);
      await check("carta-" + sk + "-fronte");
      await p.evaluate(() => { flip = 1; render() });
      await check("carta-" + sk + "-retro");
    }
    await p.evaluate(() => { D.set.skills = SK.slice(); REV = 0; go("ex"); setCat("quiz") }); await check("esercizi");
    await p.evaluate(() => go("stats")); await check("statistiche");
    await p.evaluate(() => go("dict")); await check("dizionario");
    await p.evaluate(() => { go("set"); document.querySelectorAll("details[data-sec]").forEach(d => d.open = true) }); await check("impostazioni");
    await p.close();
  }
  ok(bad.length == 0, "B: nessun testo tagliato né scorrimento orizzontale" + (bad.length ? ":\n  " + bad.join("\n  ") : ""));
  /* K: il cursore segue i valori, tastiera compresa */
  const p = await open(b, d);
  await p.evaluate(() => { go("set"); document.querySelectorAll("details[data-sec]").forEach(d => d.open = true) });
  const r = p.locator("#s_ret");
  await r.focus(); await p.keyboard.press("End");
  ok((await r.getAttribute("aria-valuetext")) == "97%" && (await r.evaluate(e => e.style.getPropertyValue("--p"))) == "100%", "K: tasto Fine → 97%, binario pieno");
  await p.keyboard.press("Home");
  ok((await r.getAttribute("aria-valuetext")) == "80%", "K: tasto Inizio → 80%");
  const box = await r.boundingBox();
  await p.mouse.move(box.x + 14, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
  ok(await p.isVisible("#rgtip"), "K: etichetta del valore durante il trascinamento: " + (await p.locator("#rgtip").textContent().catch(() => "")));
  await p.mouse.up();
  ok(!(await p.isVisible("#rgtip")), "K: etichetta nascosta al rilascio");
  const sty = await p.evaluate(() => { const e = document.querySelector("#s_ret"); return [getComputedStyle(e).touchAction, document.querySelectorAll("input[type=range]").length] });
  ok(sty[0] == "pan-y", "K: trascinare il cursore non fa scorrere la pagina in orizzontale (touch-action " + sty[0] + ")");
  await p.close();
}
/* Fase 2 B: eliminare una categoria dalle Impostazioni, con conferma */
async function blockCat(b) {
  const d = seed(Date.now()); d.cards[0].cats = ["HSK 1", "Inutile"]; d.cards[1].cats = ["HSK 1", "Inutile"];
  const p = await open(b, d);
  await p.evaluate(() => go("set"));
  const row = p.locator(".catl li", { hasText: "Inutile" });
  ok(/Inutile 2 flashcard/.test(await row.textContent()), "B2: categoria con il numero di flashcard");
  await row.locator("button").click();
  ok(/Eliminare la categoria «Inutile»\?\s*Verrà tolta da 2 flashcard/.test(await p.textContent("body")), "B2: conferma con nome e conteggio");
  await p.click("button:text-is('Elimina') >> nth=-1"); await p.waitForTimeout(200);
  ok(await p.evaluate(() => D.cards.every(c => !c.cats.includes("Inutile")) && D.cards.filter(c => c.cats.includes("HSK 1")).length == 15), "B2: tolta da tutte le carte, le altre categorie restano");
  ok(await p.locator(".catl li", { hasText: "Inutile" }).count() == 0, "B2: sparita dall'elenco");
  await p.close();
}
/* Fase 2 C: suoni in Speedy match (Web Audio vero di Chromium) */
async function blockSnd(b) {
  const p = await open(b, seed(Date.now()));
  await p.evaluate(() => { CAT = "speedy"; go("ex") }); await p.waitForTimeout(200);
  ok(await p.evaluate(() => AC === null), "C2: nessun contesto audio prima di un tocco");
  const L = await p.evaluate(() => MG.left[0]), R = await p.evaluate(() => MG.right.find(x => x != MG.left[0]));
  await p.click(`button[data-word="${L}"] >> nth=0`);
  await p.evaluate(() => { window.__osc = 0; const f = AC.createOscillator.bind(AC); AC.createOscillator = () => (window.__osc++, f()) });
  await p.click(`[onclick="mgR('${R}')"]`); await p.waitForTimeout(100);
  ok(await p.evaluate(() => AC && __osc == 2), "C2: risposta sbagliata, due toni (" + await p.evaluate(() => window.__osc) + ")");
  await p.waitForTimeout(800);
  await p.click(`[onclick="mgL('${L}')"]`); await p.click(`[onclick="mgR('${L}')"]`); await p.waitForTimeout(100);
  ok(await p.evaluate(() => __osc == 5), "C2: risposta giusta, tre note");
  await p.evaluate(() => { D.set.sounds = 0 }); await p.waitForTimeout(800);
  const L2 = await p.evaluate(() => MG.left[0]);
  await p.click(`[onclick="mgL('${L2}')"]`); await p.click(`[onclick="mgR('${L2}')"]`); await p.waitForTimeout(100);
  ok(await p.evaluate(() => __osc == 5), "C2: con i suoni spenti nessun suono");
  await p.close();
}
/* Fase 2 D: gesto indietro (history.back) */
async function blockBack(b) {
  const p = await open(b, seed(Date.now()));
  const st = () => p.evaluate(() => [V, !!SHEET, DPO, !!NOTE].join());
  const back = async () => { await p.evaluate(() => history.back()); await p.waitForTimeout(200) };
  await p.evaluate(() => go("set")); await p.evaluate(() => go("lib")); await p.waitForTimeout(100);
  await p.evaluate(() => sheetOpen("c0")); await p.evaluate(() => noteNew({ tipo: "parola", id: "c0" }));
  ok(await st() == "lib,true,false,true", "D2: vista con scheda e nota aperte");
  await back(); ok(await st() == "lib,true,false,false", "D2: indietro chiude prima la nota");
  await back(); ok(await st() == "lib,false,false,false", "D2: poi la scheda");
  await back(); ok(await st() == "set,false,false,false", "D2: poi torna alla vista precedente (Impostazioni)");
  await p.click("button[aria-label=Indietro]"); await p.waitForTimeout(200);
  ok(await st() == "home,false,false,false", "D2: il pulsante ← dell'app usa la stessa cronologia");
  await p.evaluate(() => dpOpen("我")); await p.waitForTimeout(100);
  await back(); ok(await st() == "home,false,false,false", "D2: indietro chiude l'approfondimento");
  /* scheda chiusa con ✕: la voce si consuma; chiusa dall'app (Scomponi): la voce rimasta si salta */
  await p.evaluate(() => sheetOpen("c1")); await p.click("#shb button[aria-label=Chiudi]"); await p.waitForTimeout(200);
  ok(await st() == "home,false,false,false" && await p.evaluate(() => history.state.n) == 0, "D2: ✕ della scheda passa dalla cronologia");
  await p.evaluate(() => go("lib")); await p.evaluate(() => { sheetOpen("c2"); sheetClose() });
  await back(); ok(await st() == "home,false,false,false", "D2: un solo indietro torna a Home anche dopo un pannello chiuso dall'app");
  await p.close();
}
/* Fase 2 E: una sola voce in Approfondimento per la stessa parola in più fonti */
async function blockDup(b) {
  const d = seed(Date.now()); d.sents = [{ id: "s1", zh: "茶", py: "chá", it: "parola 14", lv: 1 }]; d.dict = [{ id: "x1", zh: "茶", py: "chá", it: "parola 14", cat: "Frasi", ts: 1 }];
  const p = await open(b, d);
  await p.evaluate(() => dpOpen("茶")); await p.waitForTimeout(300);
  const items = await p.locator("#dplist .item").allTextContents();
  ok(items.length == 1 && /Vocabolario/.test(items[0]) && /Frasario/.test(items[0]) && /Dizionario/.test(items[0]), "E2: una voce con tre origini: " + items.join(" | "));
  await p.close();
}
/* Fase 2 G: icone colorate, Annulla dopo una valutazione, screenshot delle parti cambiate (telefono e computer, chiaro e scuro) */
async function blockZ(b) {
  {
    const p = await open(b, seed(Date.now()));
    const col = await p.evaluate(() => { const c = s => getComputedStyle(document.querySelector(s)).color, v = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim(),
      rgb = h => "rgb(" + [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(", ") + ")";
      return { ex: c("nav button[data-v=ex] svg") == rgb(v("--ic-rosso")), drafts: c("nav button[data-v=drafts] svg") == rgb(v("--ic-ocra")), notes: c("nav button[data-v=notes] svg") == rgb(v("--ic-blu")),
        stats: c("nav button[data-v=stats] svg") == rgb(v("--ic-verde")), gear: c("button[aria-label=Impostazioni] svg") == rgb(v("--ic-ardesia")), libro: c("button[aria-label=Vocabolario] svg") == rgb(v("--ic-blu")),
        nota: getComputedStyle(document.querySelector("#isl")).backgroundColor == rgb(v("--ic-blu")) } });
    ok(Object.values(col).every(Boolean), "G2: icone nei colori di sezione, ingranaggio ardesia: " + JSON.stringify(col));
    ok((await p.evaluate(() => [...document.querySelectorAll("nav button")].map(b => b.dataset.v).join())) == "ex,home,drafts,notes,stats", "G2: navigazione invariata");
    await p.click("button[aria-label=Impostazioni]"); await p.waitForTimeout(150);
    ok(await p.evaluate(() => V) == "set", "G2: l'ingranaggio apre le Impostazioni");
    /* Annulla: la valutazione si toglie, progressi e registro tornano come prima */
    await p.evaluate(() => go("home")); await p.click("text=Inizia ripasso");
    const before = await p.evaluate(() => JSON.stringify([D.srs, D.log, cur.id], (k, v) => k == "u" ? undefined : v));
    await p.keyboard.press("Space"); await p.click(".rate .g3"); await p.waitForTimeout(200);
    ok(await p.evaluate(() => D.log.length) == 1, "G2: valutazione registrata");
    await p.click("button:has-text('Annulla')"); await p.waitForTimeout(200);
    ok((await p.evaluate(() => JSON.stringify([D.srs, D.log, cur.id], (k, v) => k == "u" ? undefined : v))) == before && await p.evaluate(() => V) == "home", "G2: Annulla riporta la carta, i progressi e il registro come prima (cambia solo u, per la sincronizzazione)");
    await p.close();
  }
  for (const [vw, vh] of [[390, 844], [1280, 800]]) for (const scheme of ["light", "dark"]) {
    const d = concrete(seed(Date.now())); d.set = { skills: ["recognition"] };
    d.sents = [{ id: "s1", zh: "茶", py: "chá", it: "banana", lv: 1 }]; d.dict = [{ id: "x1", zh: "茶", py: "chá", it: "banana", cat: "Frasi", ts: 1 }];
    const p = await open(b, d, { viewport: { width: vw, height: vh }, scheme }), tag = vw + "-" + scheme;
    await p.waitForTimeout(400); await shot(p, "f2-home-" + tag);
    await p.evaluate(() => { CAT = "speedy"; go("ex") }); await p.waitForTimeout(400); await shot(p, "f2-speedy-" + tag);
    await p.evaluate(() => go("home")); await p.evaluate(() => dpOpen("茶")); await p.waitForTimeout(500); await shot(p, "f2-approfondimento-" + tag);
    ok(await p.locator("#dplist .item").count() == 1, "G2: approfondimento con una sola voce " + tag);
    await p.evaluate(() => dpClose()); await p.evaluate(() => { sessionStorage.clear(); go("set") }); await p.waitForTimeout(300); await shot(p, "f2-impostazioni-" + tag);
    ok((await p.evaluate(() => [...document.querySelectorAll("details[data-sec]")].filter(d => d.open).map(d => d.dataset.sec).join())) == "cat", "G2: impostazioni a fisarmonica, aperta solo Gestione categorie " + tag);
    await p.evaluate(() => go("home")); await p.waitForTimeout(3600); /* immagine pronta */
    await p.evaluate(() => sheetOpen(D.cards[0].id)); await p.waitForTimeout(500); await shot(p, "f2-scheda-" + tag);
    ok(await p.locator("#shb figure.imgb img").count() == 1, "G2: scheda parola con immagine " + tag);
    await p.close();
  }
}
/* Fase 3 A: Statistiche → Parole HSK → riquadro → Studia; nessuno scorrimento orizzontale; screenshot */
async function blockHsk(b) {
  for (const [vw, vh] of [[390, 844], [1280, 800]]) for (const scheme of ["light", "dark"]) {
    const d = seed(Date.now()), tag = vw + "-" + scheme;
    const p = await open(b, d, { viewport: { width: vw, height: vh }, scheme });
    await p.click("nav button[data-v=stats]"); await p.click(".sg button:has-text('Parole HSK')");
    await p.waitForSelector(".hkg .hk", { timeout: 5000 });
    const lay = async () => p.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth, cut: [...document.querySelectorAll(".sg button, .hkl span")].filter(e => e.scrollWidth > e.clientWidth + 1).length }));
    const z = {};
    for (const k of ["s", "m", "l"]) { await p.evaluate(k => setVal("hskZoom", k), k); await p.waitForTimeout(100); z[k] = await lay() }
    ok(Object.values(z).every(x => x.sw <= x.w && !x.cut), "HSK " + tag + ": nessuno scorrimento orizzontale né testo tagliato con riquadri piccoli, medi e grandi: " + JSON.stringify(z));
    if (vw == 390 && scheme == "light") {
      await p.evaluate(() => setVal("hskZoom", "m"));
      ok(await p.locator(".hkg .hk.on").count() > 0 && await p.locator(".hkg .hk.on").count() == await p.evaluate(() => HSK.filter(w => w.l == 1 && hskStateFn()(w)[0] == "on").length), "HSK: riquadri verdi per le parole iniziate");
      const n0 = await p.evaluate(() => D.cards.length), srs0 = await p.evaluate(() => JSON.stringify(D.srs));
      await p.click(".hkg .hk.no >> nth=0"); await p.waitForTimeout(150);
      ok(await p.locator("text=Non ancora tra le tue parole").count() == 1 && await p.evaluate(() => D.cards.length) == n0, "HSK: la scheda della parola si apre senza creare carte");
      await shot(p, "f3-hsk-scheda-" + tag);
      await p.click("button:has-text('Studia')"); await p.waitForTimeout(150);
      ok(await p.evaluate(() => D.cards.length) == n0 + 1 && await p.evaluate(() => JSON.stringify(D.srs)) == srs0, "HSK: Studia aggiunge una carta nuova, progressi invariati");
      ok(await p.locator(".hkg .hk.in").count() >= 1, "HSK: la parola aggiunta compare come «tra le tue parole»");
      await p.click(".hkg .hk.on >> nth=0"); await p.waitForTimeout(300);
      ok(await p.evaluate(() => !!SHEET), "HSK: una parola già studiata apre la sua scheda");
      await p.evaluate(() => sheetClose());
    }
    await p.evaluate(() => { setVal("hskZoom", "m"); scrollTo(0, 0) }); await p.waitForTimeout(150); await shot(p, "f3-hsk-" + tag);
    await p.close();
  }
}
/* Fase 3 B: Dizionario → incolla testo → parole nuove evidenziate → Bozza; escape; screenshot */
async function blockTxt(b) {
  for (const [vw, vh] of [[390, 844], [1280, 800]]) for (const scheme of ["light", "dark"]) {
    const tag = vw + "-" + scheme, p = await open(b, seed(Date.now()), { viewport: { width: vw, height: vh }, scheme });
    await p.evaluate(() => go("dict")); await p.waitForTimeout(150);
    await p.fill("#rdtxt", "我喜欢学习中文。今天天气很好，我们去公园吧！<b>x</b>"); await p.click("button:has-text('Evidenzia parole nuove')");
    await p.waitForFunction(() => !!CEDW, null, { timeout: 5000 }); await p.waitForTimeout(200);
    const r = await p.evaluate(() => ({ unk: [...document.querySelectorAll("#rdout .st-unk .zh")].map(e => e.textContent), b: !!document.querySelector("#rdout b"), sw: document.documentElement.scrollWidth, w: innerWidth }));
    ok(r.unk.includes("学习") && r.unk.includes("公园") && !r.unk.includes("我") && !r.b && r.sw <= r.w, "Testo " + tag + ": parole nuove evidenziate, testo con escape, nessuno scorrimento orizzontale: " + r.unk.join(" "));
    if (vw == 390 && scheme == "light") {
      const n0 = await p.evaluate(() => [D.dict.length, D.cards.length, D.notes.length]);
      await p.click("#rdout button[data-w='公园']"); await p.waitForTimeout(150);
      ok(await p.evaluate(() => { const x = D.dict.find(x => x.zh == "公园"); return !!x && isDraft(x) && D.cards.length }) == n0[1], "Testo: un tocco porta la parola nelle Bozze, nessuna carta creata");
      ok(await p.locator("#rdout .st-unk:has-text('公园')").count() == 0 && await p.evaluate(() => D.notes.length) == n0[2], "Testo: la parola non è più evidenziata; nessuna nota senza «Salva testo»");
      await p.click("button:has-text('Salva testo')"); await p.waitForTimeout(150);
      ok(await p.evaluate(() => D.notes.length) == n0[2] + 1, "Testo: «Salva testo» crea una nota");
    }
    await p.evaluate(() => document.querySelector("#rdtxt").scrollIntoView({ block: "start" })); await p.waitForTimeout(100); await shot(p, "f3-testo-" + tag);
    await p.close();
  }
}
/* Fase 3 C: «Approfondisci» nella scheda → nuova scheda su Interactive Hanzi con ?q=, chiave hanzi-bridge; screenshot */
async function blockIh(b) {
  for (const [vw, vh] of [[390, 844], [1280, 800]]) for (const scheme of ["light", "dark"]) {
    const tag = vw + "-" + scheme, p = await open(b, seed(Date.now()), { viewport: { width: vw, height: vh }, scheme });
    await p.evaluate(() => sheetOpen("c11")); await p.waitForTimeout(500);
    const a = p.locator("a.ih");
    ok(await a.count() == 1 && await a.getAttribute("href") == "https://andruscoli31-sudo.github.io/interactive-hanzi/?q=" + encodeURIComponent("吃") && await a.getAttribute("target") == "_blank" && /noopener/.test(await a.getAttribute("rel")), "Ponte " + tag + ": «Approfondisci» punta a Interactive Hanzi con ?q=吃, nuova scheda, noopener");
    const box = await a.boundingBox(), sw = await p.evaluate(() => { const r = document.querySelector("a.ih").parentElement; return document.documentElement.scrollWidth <= innerWidth && r.scrollWidth <= r.clientWidth });
    ok(box && box.height >= 44 && sw, "Ponte " + tag + ": pulsante alto almeno 44 px, fila di pulsanti che va a capo senza uscire dalla scheda");
    await shot(p, "f3-approfondisci-" + tag);
    if (vw == 390 && scheme == "light") {
      /* La pagina esterna non viene caricata davvero: si risponde con una pagina vuota e si controlla l'indirizzo */
      await p.context().route("https://andruscoli31-sudo.github.io/**", r => r.fulfill({ status: 200, contentType: "text/html", body: "<title>IH</title>" }));
      const d0 = await p.evaluate(() => dataGet());
      const [pop] = await Promise.all([p.waitForEvent("popup"), a.click()]);
      await pop.waitForLoadState();
      ok(new URL(pop.url()).searchParams.get("q") == "吃", "Ponte: la nuova scheda si apre con ?q=吃");
      const k = await p.evaluate(() => JSON.parse(localStorage.getItem("hanzi-bridge")));
      ok(k && k.v == 1 && k.focus == "吃" && Math.abs(Date.now() - k.ts) < 60000 && Object.keys(k).length == 3, "Ponte: chiave hanzi-bridge {v:1, focus, ts} e nient'altro");
      ok(await p.evaluate(() => dataGet()) == d0, "Ponte: i dati di Hanzi SRS non cambiano");
      await pop.close();
    }
    await p.close();
  }
}
/* Fase 4.2-3: Ripasso infinito. Tocco (mouse e dito) gira sempre la carta, anche dopo uno scorrimento annullato;
   lo scorrimento valuta; nessuna modifica a D.srs; sezione separata nelle Statistiche; screenshot */
async function blockInf(b) {
  for (const [vw, vh, touch] of [[390, 844, true], [1280, 800, false]]) for (const scheme of ["light", "dark"]) {
    const tag = vw + "-" + scheme, d = seed(Date.now()); d.set = { hskAuto: false };
    const p = await open(b, d, { viewport: { width: vw, height: vh }, scheme, touch });
    await p.click("button:has-text('Ripasso infinito')"); await p.waitForSelector("#card.inf");
    const srs0 = await p.evaluate(() => JSON.stringify(D.srs));
    const box = await p.locator("#card").boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2, tx = box.x + 30, ty = box.y + box.height - 30;
    /* tocco su una parte vuota della carta (al centro del retro c'è il pulsante audio) */
    const tap = async () => { if (touch) await p.touchscreen.tap(tx, ty); else await p.mouse.click(tx, ty); await p.waitForTimeout(150) };
    const back = () => p.evaluate(() => FRF.back);
    await tap(); const b1 = await back(); await tap(); const b2 = await back();
    /* scorrimento corto (sotto la soglia): la carta torna al suo posto, il tocco dopo gira ancora */
    await p.mouse.move(tx, ty); await p.mouse.down(); await p.mouse.move(tx + 30, ty + 10, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(100);
    await tap(); const b3 = await back();
    ok(b1 == 1 && b2 == 0 && b3 == 1, "Infinito " + tag + ": il tocco gira la carta e la rigira, anche dopo uno scorrimento annullato (" + [b1, b2, b3] + ")");
    const id0 = await p.evaluate(() => FRF.cur.c.id + FRF.cur.sk);
    await p.mouse.move(tx, cy); await p.mouse.down(); await p.mouse.move(tx + 160, cy + 120, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(200);
    await p.mouse.move(tx + 200, cy); await p.mouse.down(); await p.mouse.move(tx + 40, cy + 120, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(200);
    const I = await p.evaluate(() => D.log.filter(l => l.k == "i").map(l => l.g));
    ok(JSON.stringify(I) == "[3,1]" && await p.evaluate(() => JSON.stringify(D.srs)) == srs0 && await p.evaluate(() => FRF.cur.c.id + FRF.cur.sk) != id0, "Infinito " + tag + ": destra = la so (3), sinistra = non la so (1), stato SRS invariato: " + JSON.stringify(I));
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Infinito " + tag + ": nessuno scorrimento orizzontale");
    await shot(p, "f4-infinito-" + tag);
    if (vw == 390 && scheme == "light") {
      await p.evaluate(() => { ST.v = "g"; go("stats") }); await p.waitForTimeout(300);
      ok(await p.locator(".box:has-text('Ripasso infinito') >> text=risposte").count() >= 1, "Infinito: sezione separata nelle Statistiche");
      await p.locator(".box:has-text('Ripasso infinito')").first().scrollIntoViewIfNeeded(); await shot(p, "f4-infinito-stats-" + tag);
    }
    await p.close();
  }
}
/* Sezione Scrittura (Fase 1 di 3): pulsante sotto Ripasso infinito, selezione delle parole deboli, anteprima modificabile del
   messaggio, copia negli appunti, testo dell'AI salvato in archivio e riaperto, CSV. Gli screenshot della Fase 1 consegnati sono in
   docs/screenshots/fase1/ (fermi alla Fase 1); qui vanno in tests/shots/ con il prefisso scr1- */
async function blockScr(b) {
  const now = Date.now(), d = seed(now);
  d.cards.forEach((c, i) => c.it = "io tu lui bene essere non persona grande Cina studiare studente mangiare bere acqua tè".split(" ")[i]);
  [[3, 9], [7, 8], [11, 7]].forEach(([i, D]) => d.srs["c" + i] = Object.assign({}, d.srs["c" + i] || { reps: 2, lapses: 1, S: 2, due: now + 3 * DAY, last: now - 2 * DAY, first: now - 9 * DAY, lg: 3, cons: 0, eerr: 0 }, { D }));
  d.log = [[1, "recognition", 1], [1, "production", 1], [4, "recognition", 1], [5, "production", 1]].map(([i, sk, g], j) => ({ k: "s", t: now - (j + 1) * 3600e3, id: "c" + i, sk, g, ok: 0, n: 0, ms: 3000 }));
  d.set = { hskAuto: false };
  const p = await open(b, d, { clipboard: true, dpr: 2 });
  const snap = (n, full) => p.screenshot({ path: path.join(SHOTS, "scr1-" + n + ".png"), fullPage: !!full });
  const order = await p.$$eval("main button.big", a => a.map(x => x.textContent.trim()));
  const col = await p.evaluate(() => [".free", ".wri"].map(s => getComputedStyle(document.querySelector("main " + s)).backgroundColor));
  ok(order.indexOf("Scrittura") == order.indexOf("Ripasso infinito") + 1 && col[0] != col[1], "Scrittura: pulsante subito sotto Ripasso infinito, con un colore diverso: " + order.join(" | ") + " " + col.join(" "));
  await p.locator("button.wri").scrollIntoViewIfNeeded(); await snap("01-home-pulsante-scrittura");
  await p.click("button.wri"); await p.waitForTimeout(200);
  ok(await p.evaluate(() => V) == "wr" && await p.locator("text=Crea contenuti secondo le mie difficoltà").count() == 1 && await p.locator("text=Nessun testo salvato").count() == 1, "Scrittura: schermata con il pulsante e archivio vuoto");
  await snap("02-sezione-vuota", true);
  await p.click("text=Crea contenuti secondo le mie difficoltà"); await p.waitForSelector("#wrmsg");
  const P = await p.evaluate(() => WR.P.map(x => x.c.zh));
  ok(P.length > 0 && P.length <= 20 && new Set(P).size == P.length && P[0] == "你", "Scrittura: parole scelte senza doppioni, la più debole prima (你: due errori, difficoltà 5, in ritardo): " + P.join(" "));
  ok(await p.evaluate(() => WR.P.every(x => SK.some(sk => stOfSk(x.c.id, sk))) && !WR.P.some(x => x.c.id == "c14")), "Scrittura: nessuna parola mai studiata");
  await p.locator(".box:has-text('Ordinate per punteggio')").scrollIntoViewIfNeeded(); await snap("03-parole-scelte");
  const msg = await p.inputValue("#wrmsg");
  ok(/1\. 你 \(nǐ\) — tu/.test(msg) && /Livello HSK medio di queste parole: 1 /.test(msg) && /entro il livello HSK 1/.test(msg) && /TITOLO:/.test(msg), "Scrittura: messaggio con parole, livello HSK medio, collante e formato: " + msg.split("\n").slice(0, 16).join(" / "));
  await p.locator("#wrmsg").scrollIntoViewIfNeeded(); await snap("04-anteprima-messaggio");
  await p.locator("#wrmsg").press("End"); await p.locator("#wrmsg").press("Control+End"); await p.keyboard.type("\nTema: la famiglia.");
  await p.click("text=Copia negli appunti"); await p.waitForTimeout(200);
  const cb = await p.evaluate(() => navigator.clipboard.readText());
  ok(cb.endsWith("Tema: la famiglia.") && cb == await p.evaluate(() => WR.msg), "Scrittura: il messaggio modificato a mano è quello copiato negli appunti");
  const T = "TITOLO: A casa\nTESTO:\n我很好。你好吗？我喝茶，他喝水。我们都很好。\nPINYIN:\nWǒ hěn hǎo. Nǐ hǎo ma? Wǒ hē chá, tā hē shuǐ. Wǒmen dōu hěn hǎo.\nTRADUZIONE:\nIo sto bene. Tu come stai? Io bevo tè, lui beve acqua. Stiamo tutti bene.\nPAROLE DA ESERCITARE:\n好 — 3";
  await p.fill("#wrin", T); await p.locator("#wrin").scrollIntoViewIfNeeded(); await snap("05-testo-incollato");
  const n0 = await p.evaluate(() => D.cards.length);
  await p.click("text=Salva in archivio"); await p.waitForTimeout(200);
  const w = await p.evaluate(() => D.writes[0]);
  ok(w && w.title == "A casa" && w.type == "pinyin" && w.text == T && await p.evaluate(() => D.cards.length) == n0, "Scrittura: testo salvato con data e tipo, nessuna parola nuova");
  await p.locator(".box:has-text('Archivio')").last().scrollIntoViewIfNeeded(); await snap("06-salvato-in-archivio");
  await p.reload(); await p.waitForTimeout(500); await p.evaluate(() => go("wr")); await p.waitForTimeout(200);
  await p.click(".item:has-text('A casa')"); await p.waitForTimeout(200);
  ok(await p.locator(".wrt:has-text('我很好')").count() == 1, "Scrittura: dopo il riavvio il testo si riapre dall'archivio");
  await snap("07-testo-riaperto", true);
  await p.click("text=Chiudi");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("text=Esporta testi (CSV)")]);
  const csvTxt = fs.readFileSync(await dl.path(), "utf8");
  ok(/^﻿data,tipo,titolo,parole,testo,esercizi\n/.test(csvTxt) && csvTxt.includes("我很好"), "Scrittura: esportazione CSV dei testi");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Scrittura 390: nessuno scorrimento orizzontale");
  await p.close();
  /* computer, tema scuro */
  const q = await open(b, Object.assign(seed(now), { log: d.log, srs: d.srs, cards: d.cards, set: { hskAuto: false } }), { viewport: { width: 1280, height: 800 }, scheme: "dark", dpr: 2 });
  await q.evaluate(() => go("wr")); await q.click("text=Crea contenuti secondo le mie difficoltà"); await q.waitForSelector("#wrmsg");
  ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Scrittura 1280 scuro: nessuno scorrimento orizzontale");
  await q.screenshot({ path: path.join(SHOTS, "scr1-08-computer-tema-scuro.png"), fullPage: true });
  await q.close();
}
/* Sezione Scrittura, Fase 2: cursori che cambiano il messaggio, tipi di esercizio, istruzioni modificate (e bloccate se cambiano il
   formato fisso), esercizio da pinyin frase per frase con il pad vero (大 e 人 disegnati), confronto finale salvato in archivio,
   traduzione con il pad su una frase, computer in tema scuro. Screenshot in docs/screenshots/fase2/ */
const SCR2 = path.join(SHOTS, "scr2"); /* gli screenshot della Fase 2 in docs/screenshots/fase2/ restano quelli di allora */
function scrSeed(now) {
  const d = seed(now);
  d.cards.forEach((c, i) => c.it = "io tu lui bene essere non persona grande Cina studiare studente mangiare bere acqua tè".split(" ")[i]);
  [[3, 9], [7, 8], [11, 7]].forEach(([i, D]) => d.srs["c" + i] = Object.assign({}, d.srs["c" + i] || { reps: 2, lapses: 1, S: 2, due: now + 3 * DAY, last: now - 2 * DAY, first: now - 9 * DAY, lg: 3, cons: 0, eerr: 0 }, { D }));
  d.log = [[1, "recognition", 1], [1, "production", 1], [4, "recognition", 1], [5, "production", 1]].map(([i, sk, g], j) => ({ k: "s", t: now - (j + 1) * 3600e3, id: "c" + i, sk, g, ok: 0, n: 0, ms: 3000 }));
  d.set = { hskAuto: false };
  return d;
}
const SCR2T = "TITOLO: Il tè del pomeriggio\nTESTO:\n1. 大人好。\n2. 我喝茶。\n3. 他是学生。\nPINYIN:\n1. Dàrén hǎo.\n2. Wǒ hē chá.\n3. Tā shì xuésheng.\nTRADUZIONE:\n1. Buongiorno, signore.\n2. Io bevo il tè.\n3. Lui è uno studente.\nPAROLE DA ESERCITARE:\n大 — 1, 好 — 1";
async function blockScr2(b) {
  fs.mkdirSync(SCR2, { recursive: true });
  const now = Date.now(), p = await open(b, scrSeed(now), { clipboard: true, dpr: 2 });
  const snap = (n, full) => p.screenshot({ path: path.join(SCR2, n + ".png"), fullPage: !!full });
  const msg = () => p.evaluate(() => WR.msg);
  await p.evaluate(() => go("wr")); await p.waitForTimeout(200);
  /* 1. cursori: con la tastiera, il valore si vede accanto all'etichetta */
  const key = async (id, k, n) => { await p.focus("#" + id); for (let i = 0; i < n; i++) { await p.keyboard.press(k); await p.waitForTimeout(60) } };
  await key("s_wrLen", "ArrowRight", 2); await key("s_wrMix", "ArrowRight", 4); await key("s_wrGram", "ArrowRight", 4); await key("s_wrMax", "ArrowLeft", 8);
  const vals = await p.evaluate(() => ["wrMax", "wrLen", "wrMix", "wrGram"].map(k => D.set[k]));
  const shown = await p.$$eval(".wrs .sv", a => a.map(x => x.textContent));
  ok(JSON.stringify(vals) == "[12,10,60,70]" && shown.join("|") == "12|10 frasi|60%|70 su 100", "Scrittura 2: cursori con il valore visibile: " + vals + " · " + shown.join(" | "));
  await p.fill("#wrtheme", "una giornata al mercato"); await p.press("#wrtheme", "Tab"); await p.waitForTimeout(150);
  const order = await p.evaluate(() => { const h = document.querySelector("main").innerHTML; return ["s_wrMax", "s_wrLen", "s_wrMix", "s_wrGram", "wrtheme"].every(k => h.indexOf(k) < h.indexOf("Crea contenuti")) });
  ok(order, "Scrittura 2: cursori e tema prima del pulsante «Crea contenuti»");
  await p.locator("#s_wrMax").scrollIntoViewIfNeeded(); await snap("01-cursori");
  await p.click("text=Crea contenuti secondo le mie difficoltà"); await p.waitForSelector("#wrmsg");
  let m = await msg();
  ok(m.includes("Lunghezza: 10 frasi") && m.includes("Circa il 60%") && m.includes("70 su 100") && m.includes("Tema: una giornata al mercato.") && await p.evaluate(() => WR.P.length) == 11, "Scrittura 2: il messaggio segue cursori e tema");
  await key("s_wrLen", "ArrowLeft", 4); await p.waitForTimeout(150);
  ok((await p.inputValue("#wrmsg")).includes("Lunghezza: 6 frasi"), "Scrittura 2: cambiando un cursore il messaggio si aggiorna subito");
  /* 2. tipo di esercizio: regola grammaticale */
  await p.selectOption("#wrtype", "regola"); await p.waitForTimeout(150);
  await p.fill("#wrrule", "了 per le azioni compiute"); await p.press("#wrrule", "Tab"); await p.waitForTimeout(150);
  m = await msg();
  ok(m.includes("«Frasi con regola grammaticale»") && m.includes("Regola grammaticale da usare in tutte le frasi: 了 per le azioni compiute."), "Scrittura 2: tipo «Frasi con regola grammaticale» con la regola scelta");
  await p.locator("#wrtype").scrollIntoViewIfNeeded(); await snap("02-scelta-tipo");
  /* 3. istruzioni modificate e salvate; poi formato cambiato: bloccato */
  await p.click("summary:has-text('Istruzioni per')");
  const t0 = await p.inputValue("#wrpt");
  await p.fill("#wrpt", t0.replace("Frasi brevi e naturali.", "Frasi brevi e naturali, sulla vita all'università.")); await p.click("text=Salva istruzioni"); await p.waitForTimeout(150);
  ok(await p.evaluate(() => D.prompts.length == 1 && WR.msg.includes("sulla vita all'università")) && await p.locator("summary:has-text('personalizzate')").count() == 1, "Scrittura 2: istruzioni del tipo salvate e usate nel messaggio");
  await p.click("summary:has-text('Istruzioni per')"); await p.locator("#wrpt").scrollIntoViewIfNeeded(); await snap("03-istruzioni-modificate");
  await p.fill("#wrpt", (await p.inputValue("#wrpt")).replace("PINYIN:\n", "")); await p.click("text=Salva istruzioni"); await p.waitForTimeout(150);
  ok(await p.locator("[role=alert]:has-text('il formato della risposta è fisso')").count() == 1 && await p.evaluate(() => D.prompts[0].text.includes("PINYIN:")), "Scrittura 2: istruzioni senza PINYIN bloccate con un messaggio chiaro");
  await p.waitForTimeout(2600); await p.locator("[role=alert]").scrollIntoViewIfNeeded(); await snap("04-formato-bloccato");
  await p.click("button:has-text('Ripristina default')"); await p.waitForTimeout(150);
  ok(await p.evaluate(() => D.prompts.length == 0 && D.del["prompt:regola"] > 0), "Scrittura 2: Ripristina default");
  await p.waitForTimeout(2600); /* il messaggio di conferma sparisce prima dei prossimi screenshot */
  /* 4. testo da pinyin, frase per frase, con il pad vero */
  await p.selectOption("#wrtype", "pinyin"); await p.waitForTimeout(150);
  await p.fill("#wrin", SCR2T); await p.click("button:has-text('Inizia esercizio')"); await p.waitForSelector("#padc");
  ok(await p.locator("main:has-text('Dàrén hǎo.')").count() == 1 && !(await p.textContent("main")).includes("大人好"), "Scrittura 2: si vede solo il pinyin della frase, non i caratteri");
  const draw = async (lines) => { await p.locator("#padc").scrollIntoViewIfNeeded(); const c = await p.locator("#padc").boundingBox();
    for (const L of lines) { await p.mouse.move(c.x + L[0][0] * c.width, c.y + L[0][1] * c.height); await p.mouse.down();
      for (const [x, y] of L.slice(1)) await p.mouse.move(c.x + x * c.width, c.y + y * c.height, { steps: 6 }); await p.mouse.up() } };
  await draw([[[.2, .38], [.8, .36]], [[.5, .15], [.49, .45], [.38, .68], [.2, .85]], [[.52, .48], [.65, .68], [.83, .85]]]);
  await p.locator(".wxq").scrollIntoViewIfNeeded(); await snap("05-esercizio-pinyin-frase");
  await p.click("button:has-text('Carattere successivo')"); await p.waitForFunction(() => PAD && PAD.i == 1, null, { timeout: 15000 });
  await draw([[[.5, .15], [.45, .5], [.2, .85]], [[.5, .45], [.82, .85]]]);
  await p.click("button:has-text('Carattere successivo')"); await p.waitForFunction(() => PAD && PAD.i == 2, null, { timeout: 15000 });
  ok(!(await p.textContent("main")).match(/✓|✗|corrett|errat/), "Scrittura 2: durante la frase nessun esito né carattere giusto");
  await p.click("button:has-text('Avanti')"); await p.waitForTimeout(150);
  ok(await p.locator("main:has-text('Wǒ hē chá.')").count() == 1 && await p.locator("main:has-text('frase 2 di 3')").count() == 1, "Scrittura 2: «Avanti» passa alla frase 2");
  await p.fill("#padtxt", "我喝茶"); await p.click("button:has-text('Carattere successivo')"); await p.waitForTimeout(100);
  await snap("06-frase-scritta");
  await p.click("button:has-text('Avanti')"); await p.waitForTimeout(150);
  await p.fill("#padtxt", "他是学土"); await p.click("button:has-text('Carattere successivo')"); await p.waitForTimeout(100);
  await p.click("button:has-text('Vai al confronto')"); await p.waitForTimeout(200);
  const out = await p.evaluate(() => WX.out.map(o => [o.got, o.v.join(","), o.ok]));
  ok(out[0][1].startsWith("ok,") && out[0][1].endsWith("miss") && out[0][2] == 0 && out[1][2] == 1 && out[2][0] == "他是学土" && out[2][2] == 0, "Scrittura 2: 大 riconosciuto dal pad vero, 好 non scritto, frase 2 giusta, frase 3 sbagliata: " + JSON.stringify(out));
  ok(await p.locator("text=Confronto finale · 1 su 3 frasi fatte corrette").count() == 1 && await p.locator(".wxc:has-text('大人好')").count() == 1 && await p.locator(".wx-no:has-text('土')").count() == 1, "Scrittura 2: confronto con caratteri giusti, riconosciuti ed esiti");
  await snap("07-confronto-finale", true);
  await p.click("text=Salva risultato in archivio"); await p.waitForTimeout(150);
  const w = await p.evaluate(() => D.writes[0]);
  ok(w.type == "pinyin" && w.runs.length == 1 && w.runs[0].ok == 1 && w.runs[0].n == 3, "Scrittura 2: risultato salvato in archivio con l'esito");
  await p.click("button:has-text('Chiudi')"); await p.waitForTimeout(150);
  ok(await p.locator(".item:has-text('esercizio 1/3')").count() == 1, "Scrittura 2: l'archivio mostra l'esito");
  await p.locator(".item:has-text('esercizio 1/3')").scrollIntoViewIfNeeded(); await snap("08-archivio-con-esito");
  /* «Termina ora»: correzione solo sulle frasi fatte, parte non fatta segnalata */
  await p.click(".item:has-text('esercizio 1/3')"); await p.click("text=Inizia esercizio"); await p.waitForSelector("#padc");
  await p.fill("#padtxt", "大人好"); await p.click("button:has-text('Carattere successivo')"); await p.waitForTimeout(80);
  await p.click("button:has-text('Avanti')"); await p.waitForTimeout(120);
  await p.click("button:has-text('Termina ora')"); await p.waitForTimeout(150);
  ok(await p.locator("text=Confronto finale · 1 su 1 frase fatta corretta").count() == 1 && await p.locator("main:has-text('Non fatte: 2 di 3')").count() == 1 && await p.locator(".box:has-text('Parte non fatta') .wxr").count() == 2, "Scrittura 2: «Termina ora» corregge solo la frase fatta e segnala le 2 non fatte");
  await p.waitForTimeout(2600); await snap("12-termina-ora", true);
  await p.click("button:has-text('Chiudi')"); await p.waitForTimeout(100); await p.evaluate(() => wrOpen(null)); await p.waitForTimeout(100);
  /* 5. traduzione: si vede l'italiano, soluzione nascosta, pad facoltativo su una frase */
  await p.selectOption("#wrtype", "traduzione"); await p.waitForTimeout(150);
  await p.fill("#wrin", SCR2T.replace("Il tè del pomeriggio", "Traduci in cinese")); await p.click("text=Salva in archivio"); await p.waitForTimeout(150);
  await p.click(".item:has-text('Traduci in cinese')"); await p.waitForTimeout(150);
  ok(await p.locator("main:has-text('Io bevo il tè.')").count() == 1 && await p.locator("details:has-text('Soluzione')").first().evaluate(e => !e.open), "Scrittura 2: traduzione con l'italiano e la soluzione chiusa");
  await p.click("button[aria-label='Scrivi la frase 2']"); await p.waitForSelector("#padc");
  await p.fill("#padtxt", "我喝茶"); await p.click(".pad button:has-text('Controlla')"); await p.waitForTimeout(100);
  ok(await p.locator(".pad:has-text('Esito: corretto')").count() == 1, "Scrittura 2: pad facoltativo sulla frase, esito subito");
  await p.waitForTimeout(2600); await snap("09-traduzione-pad-su-una-frase", true);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Scrittura 2 390: nessuno scorrimento orizzontale");
  await p.close();
  /* computer, tema scuro: esercizio dall'archivio */
  const d2 = scrSeed(now); d2.schemaVersion = 16; d2.writes = [w]; d2.prompts = [];
  const q = await open(b, d2, { viewport: { width: 1280, height: 800 }, scheme: "dark", dpr: 2 });
  await q.evaluate(() => go("wr")); await q.click(".item:has-text('Il tè del pomeriggio')"); await q.click("text=Inizia esercizio"); await q.waitForSelector("#padc");
  await q.screenshot({ path: path.join(SCR2, "10-computer-scuro-esercizio.png") });
  for (const t of ["大人好", "我喝茶", "他是学生"]) { await q.fill("#padtxt", t); await q.click("button:has-text('Carattere successivo')"); await q.waitForTimeout(80); await q.click(".btns button.pri:has-text('Avanti'), .btns button.pri:has-text('Vai al confronto')"); await q.waitForTimeout(120) }
  ok(await q.locator("text=Confronto finale · 3 su 3 frasi fatte corrette").count() == 1 && await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Scrittura 2 1280 scuro: esercizio dall'archivio fino al confronto");
  await q.screenshot({ path: path.join(SCR2, "11-computer-scuro-confronto.png"), fullPage: true });
  await q.close();
}
/* Fase A: pannello dei toni. Interruttore, pannello sotto (telefono) o a destra (tablet, orizzontale), toni disegnati con il mouse,
   Verifica, swipe sulla barra delle modalità, lettere + tono, tastiera simulata (altezza visibile ridotta), Statistiche, frasi. Screenshot. */
const TNS = path.join(ROOT, "docs", "screenshots", "fase-a");
async function drawTone(p, t) {
  await p.locator("#tnc").scrollIntoViewIfNeeded();
  const r = await p.locator("#tnc").boundingBox(), cx = r.x + r.width / 2, cy = r.y + r.height / 2, s = Math.min(r.width, r.height) * .35;
  const P = { 1: [[-s, 0], [s, 0]], 2: [[-s, s], [s, -s]], 4: [[-s, -s], [s, s]], 3: [[-s, -s], [0, s], [s, -s]], 5: [[0, 0]] }[t];
  await p.mouse.move(cx + P[0][0], cy + P[0][1]); await p.mouse.down();
  for (const q of P.slice(1)) await p.mouse.move(cx + q[0], cy + q[1], { steps: 10 });
  await p.mouse.up(); await p.waitForTimeout(550);
}
const tnSeed = now => { const d = scrSeed(now); d.writes = [{ id: "w1", ts: now, type: "pinyin", title: "Il tè del pomeriggio", text: SCR2T, words: [], prompt: "", runs: [] }]; return d };
async function blockToni(b) {
  fs.mkdirSync(TNS, { recursive: true });
  const now = Date.now(), p = await open(b, tnSeed(now), { dpr: 2 });
  const snap = (n, q = p) => q.screenshot({ path: path.join(TNS, n + ".png") });
  await p.evaluate(() => go("wr")); await p.waitForTimeout(200);
  const box = p.locator(".box:has-text('Pannello dei toni')");
  ok(await p.evaluate(() => D.set.wrPanel === false) && await box.locator("text=Esercizio toni sulle parole").count() == 0 && await p.locator("text=Modalità del pannello").count() == 0, "Toni: interruttore spento di default, nessun esercizio dei toni");
  await box.scrollIntoViewIfNeeded(); await snap("01-interruttore-spento");
  await box.locator("label.ck").click(); await p.waitForTimeout(200);
  const on = [await p.evaluate(() => D.set.wrPanel), await box.locator("text=Esercizio toni sulle parole").count(), await p.locator("#s_tnMode").count()];
  ok(on[0] && on[1] == 1 && on[2] == 1, "Toni: interruttore acceso, esercizio e modalità " + JSON.stringify(on));
  await box.scrollIntoViewIfNeeded(); await snap("02-interruttore-acceso");
  const srs0 = await p.evaluate(() => JSON.stringify(D.srs));
  await p.click("text=Esercizio toni sulle parole"); await p.waitForSelector("#tnc");
  const L = await p.evaluate(() => { const w = document.querySelector(".tnw").getBoundingClientRect(), c = document.querySelector(".tncard").getBoundingClientRect(), q = document.querySelector(".tnp").getBoundingClientRect(); return { H: innerHeight, W: innerWidth, w: [w.top, w.height], c: [c.top, c.bottom], q: [q.top, q.bottom, q.height], sc: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth, ov: getComputedStyle(document.querySelector(".tnw")).overflow } });
  ok(L.w[0] == 0 && Math.abs(L.w[1] - L.H) < 2 && L.c[1] <= L.q[0] + 1 && Math.abs(L.q[1] - L.H) < 2 && L.q[2] > L.H * .28 && L.q[2] < L.H * .4 && L.ov == "hidden" && L.sw <= L.W, "Toni 390: pannello in basso, circa un terzo dello schermo, carta sopra, niente scorrimento: " + JSON.stringify(L));
  await snap("03-telefono-pannello-in-basso");
  /* toni giusti disegnati con il mouse sulle sillabe della prima parola */
  const sy = await p.evaluate(() => TN.items[0].sy.map(x => x.t));
  await drawTone(p, sy[0]);
  ok(await p.evaluate(t => TN.tones[0] == t, sy[0]), "Toni: tono " + sy[0] + " disegnato con il mouse e riconosciuto");
  await snap("04-tono-disegnato");
  for (let j = 1; j < sy.length; j++) await drawTone(p, sy[j]);
  await p.click("button:has-text('Verifica')"); await p.waitForTimeout(150);
  ok(await p.locator("text=✓ Toni corretti").count() == 1, "Toni: Verifica giusta su " + JSON.stringify(sy));
  await snap("05-verifica-giusta");
  await p.click("button:has-text('Avanti')"); await p.waitForTimeout(150);
  const sy2 = await p.evaluate(() => TN.items[1].sy.map(x => x.t)), wrong = sy2[0] == 1 ? 4 : 1;
  await drawTone(p, wrong); await p.click("button:has-text('Verifica')"); await p.waitForTimeout(150);
  ok(await p.locator(".tncard:has-text('✗ atteso')").count() == 1, "Toni: tono sbagliato, si vede il tono atteso");
  await snap("06-verifica-sbagliata");
  ok(await p.evaluate(() => D.log.filter(l => l.k == "t").length) == sy.length + sy2.length && await p.evaluate(() => JSON.stringify(D.srs)) == srs0, "Toni: esiti nel registro k:\"t\", D.srs invariato");
  await p.click("button:has-text('Avanti')"); await p.waitForTimeout(150);
  /* swipe sulla barra delle modalità (verso sinistra = successiva) */
  const bar = await p.locator(".tnbar").boundingBox();
  await p.mouse.move(bar.x + bar.width * .8, bar.y + bar.height / 2); await p.mouse.down(); await p.mouse.move(bar.x + bar.width * .2, bar.y + bar.height / 2, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(200);
  ok(await p.evaluate(() => D.set.tnMode) == "lettere" && await p.locator(".tnbar:has-text('Lettere + tono')").count() == 1 && await p.locator("#tnin").count() == 1, "Toni: swipe sulla barra → «Lettere + tono»");
  await snap("07-swipe-lettere-tono");
  const it = await p.evaluate(() => ({ b: TN.items[TN.i].sy.map(x => x.b).join(""), t: TN.items[TN.i].sy.map(x => x.t) }));
  await p.fill("#tnin", it.b.replace(/ü/g, "v")); await p.waitForTimeout(100);
  for (let j = 0; j < it.t.length; j++) { await p.click(`.tns >> nth=${j}`); await drawTone(p, it.t[j]) }
  ok(await p.evaluate(() => TN.tones.length) == it.t.length, "Toni: lettere con la tastiera e toni disegnati: " + it.b);
  await snap("08-lettere-e-tono");
  await p.click("button:has-text('Verifica')"); await p.waitForTimeout(150);
  ok(await p.locator("text=✓ Toni corretti").count() == 1, "Toni: «Lettere + tono» verificato");
  await p.click("button:has-text('Avanti')"); await p.waitForTimeout(150);
  await p.click("button[aria-label='Modalità successiva']"); await p.waitForTimeout(150);
  ok(await p.evaluate(() => D.set.tnMode) == "solo", "Toni: pulsante › (mouse) torna a «Solo tono»");
  await p.click("button[aria-label='Modalità precedente']"); await p.waitForTimeout(150);
  /* tastiera virtuale simulata: l'altezza visibile scende a 420 px */
  await p.focus("#tnin"); await p.evaluate(() => document.documentElement.style.setProperty("--vvh", "420px")); await p.waitForTimeout(100); await p.evaluate(() => tnKb()); await p.waitForTimeout(150);
  const K = await p.evaluate(() => { const q = document.querySelector(".tnp").getBoundingClientRect(), i = document.querySelector("#tnin").getBoundingClientRect(); return [q.top, q.bottom, i.bottom, i.top] });
  ok(K[1] <= 421 && K[2] <= K[0] && K[3] >= 0, "Toni: con la tastiera aperta il pannello si riduce e non copre il campo: " + K.map(Math.round));
  await snap("09-tastiera-simulata");
  await p.evaluate(() => document.documentElement.style.removeProperty("--vvh"));
  await p.click("button[aria-label=\"Chiudi l'esercizio\"]"); await p.waitForTimeout(150);
  /* frasi del testo in archivio */
  await p.evaluate(() => wrOpen("w1")); await p.click("button:has-text('Esercizio toni')"); await p.waitForSelector("#tnc");
  ok(await p.locator(".tncard:has-text('frase 1 di 3')").count() == 1 && await p.locator(".tncard:has-text('大人好')").count() == 1, "Toni: esercizio sulle frasi del testo");
  await p.click("button[aria-label=\"Chiudi l'esercizio\"]"); await p.waitForTimeout(150);
  /* ripasso infinito: nessun pannello */
  await p.evaluate(() => go("free")); await p.waitForTimeout(200);
  ok(await p.locator(".tnw").count() == 0, "Toni: il Ripasso infinito resta com'era");
  await p.evaluate(() => go("stats")); await p.waitForTimeout(300);
  const tb = p.locator(".box:has(b:text-is('Toni'))");
  ok(await tb.locator("text=neutro").count() >= 1 && await tb.locator("text=Esporta toni (CSV)").count() == 1, "Toni: Statistiche con tasso e tentativi per tono");
  await tb.scrollIntoViewIfNeeded(); await snap("10-statistiche-toni");
  const [dl] = await Promise.all([p.waitForEvent("download"), tb.locator("text=Esporta toni (CSV)").click()]);
  const csv = fs.readFileSync(await dl.path(), "utf8");
  ok(csv.startsWith("data,parola,carattere,sillaba,tono_atteso,tono_riconosciuto,esito,modalita,esercizio") && csv.split("\n").length > 3, "Toni: esportazione CSV");
  await p.close();
  /* tablet e telefono in orizzontale: pannello a destra; senza dati: «Nessun dato ancora» */
  for (const [n, vp, sc] of [["11-tablet-pannello-a-destra", { width: 1024, height: 768 }, "light"], ["12-telefono-orizzontale", { width: 844, height: 390 }, "light"], ["13-computer-scuro", { width: 1280, height: 800 }, "dark"]]) {
    const d = tnSeed(now); d.set.wrPanel = true;
    const q = await open(b, d, { viewport: vp, scheme: sc, dpr: 2 });
    if (n.startsWith("11")) { await q.evaluate(() => go("stats")); await q.waitForTimeout(300); ok(await q.locator(".box:has(b:text-is('Toni')):has-text('Nessun dato ancora')").count() == 1, "Toni: Statistiche senza dati = «Nessun dato ancora»") }
    await q.evaluate(() => { go("wr"); tnStart("carte") }); await q.waitForSelector("#tnc");
    const s0 = await q.evaluate(() => TN.items[0].sy[0].t); await drawTone(q, s0);
    const R = await q.evaluate(() => { const c = document.querySelector(".tncard").getBoundingClientRect(), r = document.querySelector(".tnp").getBoundingClientRect(); return [c.right, r.left, r.top, r.bottom, innerHeight, document.documentElement.scrollWidth <= innerWidth] });
    ok(R[0] <= R[1] + 1 && R[2] == 0 && Math.abs(R[3] - R[4]) < 2 && R[5] && await q.evaluate(t => TN.tones[0] == t, s0), "Toni " + vp.width + "×" + vp.height + ": pannello a destra, carta a sinistra, tono riconosciuto: " + R.map(x => Math.round(+x)));
    await q.screenshot({ path: path.join(TNS, n + ".png") }); await q.close();
  }
}
/* Scrittura con i toni (Fase 2 sul pannello della Fase A): cursori, tipo, formato bloccato, esercizio da pinyin frase per frase con
   caratteri e poi toni (Solo tono e Lettere + tono), confronto finale, archivio; tablet e computer scuro. Screenshot. */
const SF2 = path.join(ROOT, "docs", "screenshots", "fase-2");
async function blockScrToni(b) {
  fs.mkdirSync(SF2, { recursive: true });
  const now = Date.now(), d0 = tnSeed(now); d0.set.wrPanel = true;
  const p = await open(b, d0, { dpr: 2 }), snap = (n, full, q = p) => q.screenshot({ path: path.join(SF2, n + ".png"), fullPage: !!full });
  await p.evaluate(() => go("wr")); await p.waitForTimeout(200);
  /* 1. cursori */
  const m0 = await p.evaluate(() => WR.msg);
  await p.focus("#s_wrLen"); await p.keyboard.press("ArrowRight"); await p.waitForTimeout(150);
  ok(await p.locator(".wrs .sv").first().count() == 1 && await p.evaluate(() => D.set.wrLen) == 9, "Scrittura toni: cursore con il valore, 9 frasi");
  await p.locator(".wrs").first().scrollIntoViewIfNeeded(); await snap("01-cursori");
  /* 2. tipo */
  await p.selectOption("#wrtype", "regola"); await p.waitForTimeout(150);
  ok(await p.locator("#wrrule").count() == 1, "Scrittura toni: tipo «Frasi con regola grammaticale» con la regola");
  await p.fill("#wrrule", "了 per le azioni compiute"); await p.locator("#wrtype").scrollIntoViewIfNeeded(); await snap("02-scelta-tipo");
  await p.selectOption("#wrtype", "pinyin"); await p.waitForTimeout(150);
  /* 3. istruzioni modificate senza PINYIN: bloccate */
  await p.click("summary:has-text('Istruzioni per')"); await p.waitForTimeout(100);
  const pt = await p.inputValue("#wrpt");
  await p.fill("#wrpt", "Scrivi un racconto al mercato.\n\n" + pt.split("\n").filter(l => !l.startsWith("PINYIN:")).join("\n").replace(/^Tipo di esercizio[^\n]*\n/, ""));
  await p.click("button:has-text('Salva istruzioni')"); await p.waitForTimeout(150);
  ok(await p.locator("[role=alert]:has-text('formato della risposta è fisso')").count() == 1 && await p.evaluate(() => D.prompts.length) == 0, "Scrittura toni: istruzioni senza PINYIN bloccate");
  await p.waitForTimeout(2600); await p.locator("#wrpt").scrollIntoViewIfNeeded(); await snap("03-istruzioni-formato-bloccato");
  await p.click("button:has-text('Ripristina default')"); await p.waitForTimeout(150);
  /* 4. esercizio da pinyin: frase senza segni, caratteri, poi toni */
  await p.evaluate(() => wrOpen("w1")); await p.click("text=Inizia esercizio"); await p.waitForSelector("#padc");
  ok(await p.locator(".wxq:text-is('Daren hao.')").count() == 1 && await p.locator("main:has-text('大人好')").count() == 0, "Scrittura toni: pinyin senza segni e senza caratteri");
  await snap("04-frase-pinyin-senza-toni");
  const chars = async t => { await p.fill("#padtxt", t); await p.click("button:has-text('Carattere successivo')"); await p.waitForTimeout(100) };
  await chars("大人好"); await snap("05-frase-caratteri-scritti");
  await p.click(".btns button.pri:has-text('Avanti')"); await p.waitForSelector("#tnc");
  ok(await p.locator(".tncard:has-text('ora i toni')").count() == 1 && await p.locator(".tncard:has-text('大人好')").count() == 0 && await p.locator("button:has-text('Verifica')").count() == 0, "Scrittura toni: dopo i caratteri, i toni della stessa frase");
  for (const t of [4, 2, 3]) await drawTone(p, t);
  ok(JSON.stringify(await p.evaluate(() => TN.tones)) == "[4,2,3]", "Scrittura toni: toni dà rén hǎo disegnati con il mouse");
  await snap("06-frase-toni");
  await p.click(".btns button.pri:has-text('Avanti')"); await p.waitForSelector("#padc");
  await chars("我喝茶"); await p.click(".btns button.pri:has-text('Avanti')"); await p.waitForSelector("#tnc");
  await p.click("button[aria-label='Modalità successiva']"); await p.waitForTimeout(150);
  await p.fill("#tnin", "wo he cha"); await p.waitForTimeout(100);
  for (const [j, t] of [[0, 3], [1, 1], [2, 2]]) { await p.click(`.tns >> nth=${j}`); await drawTone(p, t) }
  ok(await p.locator(".tns:text-is('chá')").count() == 1, "Scrittura toni: «Lettere + tono» nella frase");
  await snap("07-frase-lettere-e-tono");
  await p.click(".btns button.pri:has-text('Avanti')"); await p.waitForSelector("#padc");
  await chars("他是学土"); await p.click(".btns button.pri:has-text('Vai al confronto')"); await p.waitForSelector("#tnc");
  await p.click("button[aria-label='Modalità precedente']"); await p.waitForTimeout(150);
  for (const t of [4, 4, 2, 5]) await drawTone(p, t);
  await p.click(".btns button.pri:has-text('Vai al confronto')"); await p.waitForTimeout(200);
  const L = await p.evaluate(() => [D.log.filter(l => l.k == "c").length, D.log.filter(l => l.k == "c" && !l.ok).length, D.log.filter(l => l.k == "t").length, D.log.filter(l => l.k == "t" && !l.ok).length]);
  ok(await p.locator("text=Confronto finale · 2 su 3 frasi fatte corrette").count() == 1 && JSON.stringify(L) == "[10,1,10,1]", "Scrittura toni: confronto (frasi 1 e 2 corrette) e registro separato caratteri/toni: " + JSON.stringify(L));
  ok(await p.locator(".wxc:has-text('toni 3/4')").count() == 1 && await p.locator(".wx-no:text-is('tà')").count() == 1, "Scrittura toni: toni giusti e disegnati nel confronto");
  await snap("08-confronto-finale", true);
  await p.click("text=Salva risultato in archivio"); await p.waitForTimeout(150);
  ok(await p.evaluate(() => D.writes[0].runs[0].items.map(x => x.tok + "/" + x.tn).join(" ")) == "3/3 3/3 3/4", "Scrittura toni: esito salvato con i toni");
  await p.click("button:has-text('Chiudi')"); await p.waitForTimeout(150); await p.evaluate(() => wrOpen(null)); await p.waitForTimeout(2600);
  await p.locator(".item:has-text('esercizio 2/3')").scrollIntoViewIfNeeded(); await snap("09-archivio-con-esito");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Scrittura toni 390: nessuno scorrimento orizzontale");
  await p.close();
  for (const [n, vp, sc] of [["10-tablet-toni-pannello-a-destra", { width: 1024, height: 768 }, "light"], ["11-computer-scuro-confronto", { width: 1280, height: 800 }, "dark"]]) {
    const d = tnSeed(now); d.set.wrPanel = true;
    const q = await open(b, d, { viewport: vp, scheme: sc, dpr: 2 });
    await q.evaluate(() => { go("wr"); wrOpen("w1") }); await q.click("text=Inizia esercizio"); await q.waitForSelector("#padc");
    await q.fill("#padtxt", "大人好"); await q.click("button:has-text('Carattere successivo')"); await q.click(".btns button.pri:has-text('Avanti')"); await q.waitForSelector("#tnc");
    for (const t of [4, 2, 3]) await drawTone(q, t);
    if (n.startsWith("10")) {
      const R = await q.evaluate(() => [document.querySelector(".tncard").getBoundingClientRect().right, document.querySelector(".tnp").getBoundingClientRect().left]);
      ok(R[0] <= R[1] + 1, "Scrittura toni 1024: pannello a destra");
      await q.screenshot({ path: path.join(SF2, n + ".png") });
    } else {
      await q.click(".btns button:has-text('Termina ora')"); await q.waitForTimeout(200);
      ok(await q.locator("text=Confronto finale · 1 su 1 frase fatta corretta").count() == 1 && await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Scrittura toni 1280 scuro: «Termina ora» durante i toni");
      await q.screenshot({ path: path.join(SF2, n + ".png"), fullPage: true });
    }
    await q.close();
  }
}
/* Fase 4.4: pad di scrittura nella carta Produzione. Si disegna 大 con il mouse (tre tratti, in ordine) e si controlla
   il riconoscimento reale nel browser; poi un carattere sbagliato (人) mostra quello giusto. Screenshot. */
async function blockPad(b) {
  for (const [vw, vh] of [[390, 844], [1280, 800]]) for (const scheme of ["light", "dark"]) {
    const tag = vw + "-" + scheme, now = Date.now();
    const d = { schemaVersion: 14, cards: [{ id: "p1", src: "esterno", zh: "大", py: "dà", it: "grande", cats: [], tags: [] }],
      srs: { p1: { reps: 3, lapses: 0, S: 9, D: 5, due: now + 9 * DAY, last: now - 3 * DAY, first: now - 20 * DAY, lg: 3, cons: 0, eerr: 0 },
        "p1:production": { reps: 2, lapses: 0, S: 3, D: 5, due: now - 6e4, last: now - 4 * DAY, first: now - 10 * DAY, lg: 3, cons: 0, eerr: 0 } },
      log: [], sents: [], notes: [], dict: [], set: { hskAuto: false, skills: ["recognition", "production"] } };
    const p = await open(b, d, { viewport: { width: vw, height: vh }, scheme });
    await p.click("button:has-text('Inizia ripasso')"); await p.waitForSelector("#card[data-sk=production]");
    await p.click("button:has-text('✍ Scrivi')"); await p.waitForSelector("#padc"); await p.waitForFunction(() => !!HZT, null, { timeout: 15000 });
    const draw = async (lines) => { await p.locator("#padc").scrollIntoViewIfNeeded(); const c = await p.locator("#padc").boundingBox();
      for (const L of lines) { await p.mouse.move(c.x + L[0][0] * c.width, c.y + L[0][1] * c.height); await p.mouse.down();
        for (const [x, y] of L.slice(1)) await p.mouse.move(c.x + x * c.width, c.y + y * c.height, { steps: 6 }); await p.mouse.up() } };
    const DA = [[[.2, .38], [.8, .36]], [[.5, .15], [.49, .45], [.38, .68], [.2, .85]], [[.52, .48], [.65, .68], [.83, .85]]];
    await draw(DA);
    if (vw == 390) await shot(p, "f4-pad-" + tag);
    await p.click("button:has-text('Controlla')"); await p.waitForSelector(".pad >> text=Esito", { timeout: 15000 });
    const r = await p.evaluate(() => ({ v: PAD.res[0].v, top: PAD.res[0].top, sug: PAD.sug, flip }));
    ok(r.v == "ok" && r.sug == 3 && r.flip == 1, "Pad " + tag + ": 大 disegnato con il mouse riconosciuto, suggerita Good, carta girata: " + JSON.stringify(r));
    ok(await p.locator(".rate .g3.sug").count() == 1 && await p.evaluate(() => D.log.length) == 0, "Pad " + tag + ": pulsante suggerito evidenziato, nulla registrato prima della conferma");
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Pad " + tag + ": nessuno scorrimento orizzontale");
    await p.locator(".pad").scrollIntoViewIfNeeded(); await shot(p, "f4-pad-esito-" + tag);
    if (vw == 390 && scheme == "light") {
      await p.evaluate(() => { flip = 0; padOpen() }); await p.waitForSelector("#padc");
      await draw([[[.5, .15], [.45, .5], [.2, .85]], [[.5, .45], [.82, .85]]]);
      await p.click("button:has-text('Controlla')"); await p.waitForSelector(".pad >> text=Esito", { timeout: 15000 });
      const w = await p.evaluate(() => ({ v: PAD.res[0].v, top: PAD.res[0].top, sug: PAD.sug }));
      ok(w.v != "ok" && w.sug == 1 && await p.locator(".pad >> text=Il riconoscitore ha letto").count() == 1, "Pad: 人 al posto di 大 → errato, Again suggerito, candidati mostrati: " + JSON.stringify(w));
      await shot(p, "f4-pad-errato-" + tag);
      await p.click(".rate .g3"); await p.waitForTimeout(200);
      ok(await p.evaluate(() => D.log.length == 1 && D.log[0].g == 3), "Pad: la valutazione resta di chi studia (Good scelto nonostante il suggerimento)");
    }
    await p.close();
  }
}
const SKS = ["recognition", "production", "pinyin", "listening"];

/* Immagini: solo parole concrete, riquadro fisso, pulsanti piccoli, «Cerca immagine» con candidati filtrati per titolo, Togli */
async function blockImg(b) {
  const now = Date.now(), d = concrete(seed(now));
  d.set = { skills: ["recognition"] }; d.cards[1].it = "concludersi"; d.cards[2].it = "modi di dire";
  IMGLOG.length = 0;
  const p = await open(b, d);
  await p.waitForTimeout(3600); /* precaricamento dopo 3 secondi */
  ok(IMGLOG.length > 0 && !IMGLOG.some(q => /concludersi|modi di dire|你|他/.test(q)), "Img: nessuna ricerca automatica per le parole astratte: " + IMGLOG.filter(q => /你|他/.test(q)).join());
  await p.click("text=Inizia ripasso");
  for (let i = 0; i < 5 && await p.evaluate(() => !imgConcrete(cur)); i++) { await p.evaluate(() => ans(3)); await p.waitForTimeout(100) }
  await p.keyboard.press("Space"); await p.waitForTimeout(400);
  const img = p.locator("#card figure.imgb img");
  ok(await img.count() == 1 && /upload\.wikimedia\.org/.test(await img.getAttribute("src")), "Img: immagine automatica sul retro");
  ok(/Autore 1 · CC BY-SA 4\.0/.test(await p.textContent("#card figcaption")), "Img: autore e licenza sotto l'immagine");
  const sz = await p.evaluate(() => { const b = document.querySelector(".imgt button"), s = getComputedStyle(b), i = b.querySelector("svg").getBoundingClientRect();
    const z = document.querySelector("#card .zh"), fs = [...document.querySelectorAll("#card *")].filter(e => e != z && e.childNodes[0] && e.childNodes[0].nodeType == 3).map(e => parseFloat(getComputedStyle(e).fontSize));
    const f = document.querySelector("#card .imgf").getBoundingClientRect(), c = document.querySelector("#card").getBoundingClientRect();
    return { h: b.getBoundingClientRect().height, f: s.fontSize, i: i.width, zh: parseFloat(getComputedStyle(z).fontSize), altri: Math.max(...fs), sopra: z.getBoundingClientRect().bottom <= document.querySelector("#card figure").getBoundingClientRect().top,
      box: [Math.round(f.width), Math.round(f.height), Math.round(c.width)] } });
  ok(sz.h == 28 && sz.f == "12px" && sz.i == 14, "Img: pulsanti 28 px, testo 12 px, icona 14 px: " + JSON.stringify(sz));
  ok(sz.zh > sz.altri && sz.sopra, "Img: il carattere è il testo più grande e sta sopra l'immagine (" + sz.zh + " px contro " + sz.altri + " px)");
  ok(sz.box[0] <= 180 && sz.box[1] <= 140 && sz.box[0] < sz.box[2] * 0.7, "Img: riquadro fisso al massimo 180 × 140, mai a tutta larghezza: " + sz.box.join("×"));
  ok(await p.locator(".imgt button:has-text('Cambia'), .imgt button:has-text('Tieni')").count() == 0, "Img: niente più Cambia e Tieni");
  /* Cerca immagine: candidati con la parola nel titolo; si salva solo quello scelto */
  const n0 = IMGLOG.length;
  await p.click(".imgt button:has-text('Cerca immagine')"); await p.waitForTimeout(400);
  const cands = await p.$$eval(".imgdlg .imgc img", a => a.map(i => i.getAttribute("src")));
  ok(cands.length == 3 && cands.every(s => !/Altro/.test(s)) && await p.evaluate(() => flip) == 1, "Img: Cerca immagine mostra 3 candidati filtrati per titolo, la carta resta girata: " + cands.length);
  ok(IMGLOG.length > n0 && await p.evaluate(() => !cur.imgPref), "Img: la ricerca da sola non salva nulla");
  await p.keyboard.press("Escape"); await p.waitForTimeout(150);
  ok(await p.locator(".imgdlg").count() == 0 && await p.evaluate(() => V == "home" && flip == 1 && !cur.imgPref), "Img: Esc chiude la finestra senza salvare e senza cambiare vista");
  await p.click(".imgt button:has-text('Cerca immagine')"); await p.waitForTimeout(400);
  await p.locator(".imgdlg .imgc button").nth(1).click(); await p.waitForTimeout(200);
  ok(await p.locator(".imgdlg").count() == 0 && await p.evaluate(() => cur.imgPref) == cands[1] && (await p.locator("#card figure.imgb img").getAttribute("src")) == cands[1],
    "Img: il candidato scelto diventa l'immagine della parola");
  ok(await p.evaluate(() => JSON.parse(dataGet()).cards.find(c => c.id == cur.id).imgPref) == cands[1], "Img: scelta salvata sul dispositivo");
  /* Fase 4: prima il carattere cinese, poi l'inglese; nessun risultato → messaggio; caricamento a mano con la precedenza */
  ok(IMGLOG.slice(n0).length > 0 && IMGLOG.slice(n0).every(q => /[㐀-鿿]/.test(q)), "Img: Cerca immagine parte dal carattere cinese: " + IMGLOG.slice(n0).join());
  /* C: approfondimento e scheda usano lo stesso componente */
  const zh = await p.evaluate(() => cur.zh);
  await p.evaluate(w => dpOpen(w), zh); await p.waitForTimeout(400);
  ok(await p.locator("#dpbig figure.imgb img").count() == 1, "Img: immagine sotto la parola grande nell'approfondimento");
  ok(await p.locator("#dplist .thumb").count() > 0, "Img: miniature nella lista dei risultati");
  await p.evaluate(() => dpClose());
  await p.evaluate(() => sheetOpen(cur.id)); await p.waitForTimeout(300);
  ok(await p.locator("#shb figure.imgb img").count() == 1 && /CC BY-SA/.test(await p.textContent("#shb figcaption")), "Img: immagine e attribuzione nella scheda parola");
  await p.evaluate(() => sheetClose());
  /* Togli: niente immagine, resta «Cerca immagine» */
  await p.click("#card .imgt button:has-text('Togli')"); await p.waitForTimeout(200);
  ok(await p.locator("#card figure").count() == 0 && await p.locator("#card .imgt button:has-text('Cerca immagine')").count() == 1, "Img: Togli toglie l'immagine, resta Cerca immagine");
  /* Fase 4: nessun risultato → messaggio; caricamento a mano dalla finestra */
  await p.route(/commons\.wikimedia\.org/, r => { const q = new URL(r.request().url()).searchParams; IMGLOG.push(q.get("gsrsearch") + "@" + q.get("gsroffset"));
    r.fulfill({ status: 200, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: "{}" }) });
  const n1 = IMGLOG.length;
  await p.click(".imgt button:has-text('Cerca immagine')"); await p.waitForTimeout(500);
  const msg = await p.textContent("#imgst"), rq = IMGLOG.slice(n1);
  ok(/Nessuna immagine trovata per «.+» né per «.+»\. .*carica un'immagine tua/.test(msg) && rq.length == 2 && /[㐀-鿿]/.test(rq[0]) && /^[a-z ]+ filetype:bitmap@0$/.test(rq[1]),
    "Img: senza risultati prova carattere e poi inglese, mai l'italiano, e lo dice: " + msg + " " + rq.join());
  await p.setInputFiles(".imgdlg input[type=file]", require("path").join(__dirname, "../../icon-192.png")); await p.waitForTimeout(600);
  ok(await p.locator(".imgdlg").count() == 0 && await p.evaluate(() => /^data:image\/jpeg/.test(cur.img)) && /^data:image\/jpeg/.test(await p.locator("#card figure img").first().getAttribute("src")),
    "Img: l'immagine caricata a mano diventa quella della parola, prima della ricerca");
  /* E: impostazioni */
  await p.evaluate(() => { REV = 0; go("set"); document.querySelectorAll("details[data-sec]").forEach(d => d.open = true) }); await p.waitForTimeout(200);
  const r = p.locator("#s_imgOffline");
  ok(await r.count() == 1 && (await r.getAttribute("aria-valuetext")) == "10 immagini", "Img: cursore «Immagini da preparare offline», 10 consigliato");
  await r.focus(); await p.keyboard.press("ArrowRight");
  ok(await p.evaluate(() => D.set.imgOffline) == 15, "Img: il cursore va a passi di 5");
  await p.click("text=Immagini automatiche >> xpath=.. >> input[type=checkbox]");
  ok(await p.evaluate(() => D.set.imgAuto) == 0, "Img: immagini automatiche spente");
  await p.close();
}

/* Blocco D: da un server HTTP locale l'app si installa, poi si apre offline e mostra APP_VERSION */
/* Server HTTP locale con i file del repository (il service worker non funziona da file://) */
async function serve() {
  const http = require("http"), MIME = { ".html": "text/html", ".js": "application/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname).replace(/^\/$/, "/index.html"));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end() }
    r.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(r => srv.listen(0, r));
  return { srv, url: `http://127.0.0.1:${srv.address().port}/index.html` };
}
async function blockD(b) {
  const { srv, url } = await serve();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage(), logs = [];
  p.on("console", m => { logs.push(m.text()); if (m.type() == "error") errs.push("D: " + m.text()) });
  p.on("pageerror", e => errs.push("D pageerror: " + e.message));
  await routeCdn(p);
  await p.goto(url);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload(); await p.waitForTimeout(500);
  const ver = await p.evaluate(() => APP_VERSION);
  ok(logs.some(l => l == "Hanzi SRS " + ver), "D: APP_VERSION in console: " + ver);
  ok(await p.evaluate(() => !!navigator.serviceWorker.controller), "D: pagina controllata dal service worker");
  const keys = await p.evaluate(() => caches.keys());
  ok(keys.includes("hanzisrs-" + ver), "D: cache con il numero di versione: " + keys.join(","));
  await ctx.setOffline(true);
  await p.reload(); await p.waitForTimeout(800);
  const st = await p.evaluate(() => [typeof FSRS, typeof pinyinPro, typeof XLSX, typeof supabase, !!document.querySelector("main").innerHTML]);
  ok(st.join() == "object,object,object,object,true", "D: offline l'app si apre con tutte le librerie: " + st.join());
  await p.evaluate(() => { go("set"); document.querySelectorAll("details[data-sec]").forEach(d => d.open = true) });
  ok((await p.textContent("#appv")) == ver, "D: versione visibile in Impostazioni");
  await p.click("text=Controlla aggiornamenti");
  ok(/non raggiungibile/.test(await p.textContent("#toast")), "D: offline il controllo aggiornamenti lo dice senza cancellare la cache");
  ok((await p.evaluate(() => caches.keys())).length == 1, "D: cache intatta");
  await ctx.setOffline(false);
  await p.click("text=Controlla aggiornamenti"); await p.waitForTimeout(300);
  ok(/già l'ultima versione/.test(await p.textContent("#toast")), "D: online, stessa versione: «Hai già l'ultima versione»");
  await shot(p, "d-versione");
  await ctx.close(); srv.close();
}

/* Screenshot delle parti con immagini: telefono e computer, chiaro e scuro; controllo di testi tagliati e scorrimenti */
async function shotsImg(b) {
  const bad = [];
  const check = (p, sel) => p.evaluate(sel => { const out = [], root = document.querySelector(sel);
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("pagina più larga dello schermo");
    if (root && root.scrollWidth > root.clientWidth + 1) out.push("scorrimento orizzontale in " + sel);
    (root || document).querySelectorAll("button, h2, h3, label, figcaption, .sktag").forEach(e => { if (e.offsetParent && e.scrollWidth > e.clientWidth + 1) out.push("tagliato: " + e.textContent.trim().slice(0, 30)) });
    document.querySelectorAll("#dplist .item").forEach(e => { if (e.offsetParent && e.scrollWidth > e.clientWidth + 1) out.push("riga dell'approfondimento più larga della colonna") });
    (root || document).querySelectorAll(".imgt button").forEach(e => { if (e.offsetParent && e.getBoundingClientRect().height > 30) out.push("pulsante immagine troppo grande") });
    return out }, sel);
  for (const [vw, vh] of [[390, 844], [1280, 800]]) for (const scheme of ["light", "dark"]) {
    const d = concrete(seed(Date.now())); d.set = { skills: ["recognition"] };
    const p = await open(b, d, { viewport: { width: vw, height: vh }, scheme }), tag = vw + "-" + scheme;
    const step = async (name, sel) => { await p.waitForTimeout(500); await shot(p, "img-" + name + "-" + tag); (await check(p, sel)).forEach(x => bad.push(`${tag} ${name}: ${x}`)) };
    await p.click("text=Inizia ripasso"); await p.keyboard.press("Space");
    await step("retro", "main");
    await p.click("#card .imgt button:has-text('Cerca immagine')"); await step("cerca", ".imgdlg>div"); await p.keyboard.press("Escape");
    await p.evaluate(() => dpOpen(cur.zh)); await step("approfondimento", "#dp"); await p.evaluate(() => dpClose());
    await p.evaluate(() => sheetOpen(cur.id)); await step("scheda", "#shb"); await p.evaluate(() => sheetClose());
    await p.evaluate(() => { REV = 0; go("set"); document.querySelectorAll("details[data-sec]").forEach(d => d.open = true) }); await p.evaluate(() => document.querySelector("#s_imgOffline").scrollIntoView({ block: "center" }));
    await step("impostazioni", "main");
    await p.close();
  }
  ok(bad.length == 0, "Img: 20 screenshot senza testi tagliati, scorrimenti orizzontali o pulsanti troppo grandi" + (bad.length ? ":\n  " + bad.join("\n  ") : ""));
}

/* Immagini offline: precaricamento nella cache del service worker, uso offline, cache che sopravvive a una nuova versione */
async function blockImgSW(b) {
  const { srv, url } = await serve();
  const d = concrete(seed(Date.now())); d.set = { skills: ["recognition"], imgOffline: 5 };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
  p.on("console", m => { if (m.type() == "error") errs.push("ImgSW: " + m.text()) });
  p.on("pageerror", e => errs.push("ImgSW pageerror: " + e.message));
  await ctx.route(/supabase\.co/, r => r.abort());
  await ctx.route(/commons\.wikimedia\.org/, r => { const q = new URL(r.request().url()).searchParams; r.fulfill({ status: 200, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "application/json", body: JSON.stringify(q.get("gsroffset") == "0" ? commons(q.get("gsrsearch")) : {}) }) });
  await ctx.route(/upload\.wikimedia\.org/, r => r.fulfill({ status: 200, headers: { "Access-Control-Allow-Origin": "*" }, contentType: "image/png", body: PNG }));
  await p.addInitScript(d => { if (!localStorage.getItem("hanzisrs.v1")) localStorage.setItem("hanzisrs.v1", d) }, JSON.stringify(d));
  await p.goto(url); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload();
  const n = () => p.evaluate(async () => (await caches.has("hanzisrs-imgs-v1")) ? (await (await caches.open("hanzisrs-imgs-v1")).keys()).length : 0);
  for (let i = 0; i < 40 && await n() < 5; i++) await p.waitForTimeout(250);
  ok(await n() == 5, "ImgSW: dopo l'apertura della home 5 immagini pronte offline (impostazione 5)");
  const ver = await p.evaluate(() => APP_VERSION);
  /* da qui la rete per le immagini non risponde più: quello che si vede arriva dalla cache */
  await ctx.unroute(/upload\.wikimedia\.org/); await ctx.route(/upload\.wikimedia\.org/, r => r.abort());
  await ctx.setOffline(true);
  await p.reload(); await p.waitForTimeout(500);
  await p.click("text=Inizia ripasso"); await p.keyboard.press("Space"); await p.waitForTimeout(800);
  ok(await p.evaluate(() => { const i = document.querySelector("#card figure img"); return !!i && i.complete && i.naturalWidth > 0 }), "ImgSW: offline l'immagine del retro si vede dalla cache");
  await ctx.setOffline(false);
  /* una nuova versione del service worker cancella la cache dell'app vecchia, non quella delle immagini */
  await p.evaluate(() => navigator.serviceWorker.register("sw.js?v=prova-nuova"));
  for (let i = 0; i < 40 && !(await p.evaluate(() => caches.has("hanzisrs-prova-nuova")) && !(await p.evaluate(v => caches.has("hanzisrs-" + v), ver))); i++) await p.waitForTimeout(250);
  const keys = await p.evaluate(() => caches.keys());
  ok(keys.includes("hanzisrs-prova-nuova") && !keys.includes("hanzisrs-" + ver), "ImgSW: nuova attivazione, cache dell'app aggiornata: " + keys.join(","));
  ok(await n() == 5, "ImgSW: la cache immagini sopravvive alla nuova attivazione");
  await p.evaluate(() => imgClear()); await p.waitForTimeout(200);
  ok(!(await p.evaluate(() => caches.has("hanzisrs-imgs-v1"))), "ImgSW: Svuota cache immagini");
  await ctx.close(); srv.close();
}

/* Tappa 2 / Fase 6: Bozze arrivate da Interactive Hanzi (data e ora, categoria, tag, inglese provvisorio, nessun doppione) */
async function blockT2(b) {
  for (const [vw, vh] of [[390, 844], [1280, 800]]) {
    const p = await open(b, Object.assign(seed(Date.now()), { schemaVersion: 13 }), { viewport: { width: vw, height: vh } });
    await p.evaluate(() => {
      const row = (id, characters, pinyin, hz) => ({ id, characters, pinyin, created_at: "2026-12-02T09:30:00Z", extra: { hanzi: hz } });
      const items = [row("a", "银行", "yínháng", { py: "yínháng", enProv: "bank", tags: ["HSK3"], cat: "Vocaboli" }), row("b", "公园", "gōngyuán", { py: "gōngyuán", it: "", enProv: "park" })];
      ihImport(items, [{ lexical_item_id: "a", created_at: "2026-12-02T09:30:00Z" }]);
      ihImport(items, []);
      save(); go("drafts");
    });
    await p.waitForTimeout(200);
    const r = await p.evaluate(() => ({ n: drafts().length, txt: document.querySelector("main").innerText, sw: document.documentElement.scrollWidth, w: innerWidth }));
    ok(r.n == 2 && /银行/.test(r.txt) && /公园/.test(r.txt), "T2 " + vw + ": due bozze arrivate, nessun doppione al secondo arrivo");
    ok(/creata il 02\/12\/2026/.test(r.txt) && /inglese provvisorio: bank/.test(r.txt) && /Vocaboli · HSK3/.test(r.txt), "T2 " + vw + ": data, inglese provvisorio, categoria e tag nell'elenco");
    ok(r.sw <= r.w, "T2 " + vw + ": nessuno scorrimento orizzontale");
    await shot(p, "t2-bozze-" + vw);
    await p.close();
  }
}
/* Fasi B + C: pannello dei toni nel ripasso e nel Ripasso infinito, scrittura obbligatoria (carattere visibile → pinyin e toni;
   traduzione visibile → carattere nel pannello, poi toni), valutazione suggerita confermata, swipe sulla barra e sulla carta,
   statistiche «Scrittura e toni». Telefono, tablet orizzontale, computer in tema scuro. Screenshot in docs/screenshots/fase-b-c/ */
const RTS = path.join(ROOT, "docs", "screenshots", "fase-b-c");
function rtSeed(now, set) {
  const S = (due, D) => ({ reps: 3, lapses: 0, S: 4, D: D || 5, due, last: now - 4 * DAY, first: now - 20 * DAY, lg: 3, cons: 0, eerr: 0 });
  return { schemaVersion: 18, cards: [{ id: "n1", src: "esterno", zh: "你好", py: "nǐ hǎo", it: "ciao", cats: ["HSK 1"], tags: [] }, { id: "p1", src: "esterno", zh: "大", py: "dà", it: "grande", cats: ["HSK 1"], tags: [] }],
    srs: { n1: S(now - 9e4), p1: S(now + 9 * DAY), "p1:production": S(now - 6e4) }, log: [], sents: [], notes: [], dict: [], set: Object.assign({ hskAuto: false, skills: ["recognition", "production"] }, set) };
}
const DA = [[[.2, .38], [.8, .36]], [[.5, .15], [.49, .45], [.38, .68], [.2, .85]], [[.52, .48], [.65, .68], [.83, .85]]];
/* tratti in un quadrato al centro del pannello (il pannello del ripasso è più largo che alto) */
async function padDraw(p, lines) { const c = await p.locator("#padc").boundingBox(), s = Math.min(c.width, c.height), X = c.x + (c.width - s) / 2, Y = c.y + (c.height - s) / 2;
  for (const L of lines) { await p.mouse.move(X + L[0][0] * s, Y + L[0][1] * s); await p.mouse.down();
    for (const [x, y] of L.slice(1)) await p.mouse.move(X + x * s, Y + y * s, { steps: 6 }); await p.mouse.up() } }
/* swipe dal centro dell'elemento; sulla carta dal bordo sinistro (al centro c'è il pulsante dell'audio, che non avvia il gesto) */
async function swipe(p, sel, dx, dy) { const r = await p.locator(sel).boundingBox(), x = r.x + (sel.includes("#card") ? 14 : r.width / 2), y = r.y + r.height / 2;
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx, y + dy, { steps: 12 }); await p.mouse.up(); await p.waitForTimeout(200) }
const RTB = path.join(ROOT, "docs", "screenshots", "fase-b");
/* 人 in un quadrato: due tratti */
const REN = [[[.5, .12], [.47, .45], [.35, .7], [.18, .88]], [[.5, .42], [.66, .66], [.85, .88]]];
async function blockRipToni(b) {
  fs.mkdirSync(RTB, { recursive: true });
  const snap = async (p, n) => { await p.evaluate(() => { const t = document.getElementById("toast"); if (t) t.style.display = "none"; }); return p.screenshot({ path: path.join(RTB, n + ".png") }); };
  const card = p => p.evaluate(() => { const r = document.querySelector("#card").getBoundingClientRect(); return { h: Math.round(r.height), w: Math.round(r.width), b: r.bottom } });
  /* 1. interruttore spento di default; migrazione v18 → versione attuale con backup */
  let now = Date.now(), p = await open(b, rtSeed(now), { dpr: 2 });
  const mg = await p.evaluate(() => ({ v: D.schemaVersion, bk: bkKeys().filter(k => k.startsWith("hanzisrs.backup-v" + SCHEMA + "-")).length, s: SCHEMA, a: D.set.rvDraw, w: D.set.rvWrite }));
  ok(mg.v == mg.s && mg.bk == 1 && !mg.a && !mg.w, "Disegna i toni: migrazione v18 → versione attuale con backup, interruttori spenti " + JSON.stringify(mg));
  await p.click("button:has-text('Inizia ripasso')"); await p.waitForSelector("#card");
  if (await p.evaluate(() => CURSK != "recognition")) await p.evaluate(() => ans(3));
  await p.waitForSelector("#card[data-sk=recognition]");
  const off = await p.evaluate(() => { const s = document.querySelector(".rvsw"), c = document.querySelector("#card"), r = document.querySelector(".rate");
    return { on: s.querySelector("input").checked, between: c.getBoundingClientRect().bottom <= s.getBoundingClientRect().top && s.getBoundingClientRect().bottom <= r.getBoundingClientRect().top, panel: !!document.querySelector(".rvp") } });
  ok(!off.on && off.between && !off.panel && await p.locator("main small:has-text('Tocca la carta per girarla')").count() == 1, "Disegna i toni: spento, tra la carta e i pulsanti di valutazione, ripasso come prima " + JSON.stringify(off));
  const c0 = await card(p);
  await snap(p, "01-interruttore-spento");
  /* 2. acceso: la carta si rimpicciolisce con un'animazione, la guida dei gesti si chiude */
  await p.click(".rvsw"); await p.waitForTimeout(120);
  const an = await p.evaluate(() => document.querySelector("#card").getAnimations().map(a => a.animationName));
  await snap(p, "02-interruttore-acceso-animazione");
  await p.waitForTimeout(500);
  ok(an.includes("rvin") && await p.evaluate(() => !!D.set.rvDraw && document.querySelector(".rvsw input").checked), "Disegna i toni: acceso, animazione della carta " + an.join());
  ok(await p.locator("#card .rvp #tnc").count() == 1 && await p.locator("#card .zh").evaluate(e => parseFloat(getComputedStyle(e).fontSize)) < 80, "Disegna i toni: pannello dentro la carta, sotto il carattere rimpicciolito");
  ok(await p.locator("details.gst summary:has-text('Funzionamento gestures')").count() == 1 && !(await p.locator("details.gst").evaluate(e => e.open)), "Disegna i toni: guida dei gesti ridotta a «Funzionamento gestures»");
  await p.click("details.gst summary"); await p.waitForTimeout(100);
  ok(await p.locator("details.gst >> text=punto = tono neutro").isVisible(), "Disegna i toni: la guida si riapre e include il punto = neutro");
  await p.locator("details.gst").scrollIntoViewIfNeeded(); await snap(p, "03-funzionamento-gestures");
  await p.click("details.gst summary"); await p.evaluate(() => scrollTo(0, 0));
  /* 3. toni: disegno, tastiera, verifica */
  await drawTone(p, 3);
  ok(await p.locator(".tns").first().textContent() == "ˇ", "Disegna i toni: sillaba nascosta, segno del tono disegnato");
  await p.click(".rvp button:has-text('Tastiera')");
  ok(await p.locator(".rvp #tnin").count() == 1 && await p.locator(".rvp button:has-text('Disegna toni')").count() == 1 && await p.locator("#tnc").count() == 0, "Disegna i toni: «Tastiera» apre il campo del pinyin, il pulsante diventa «Disegna toni»");
  await p.fill("#tnin", "nihao");
  await snap(p, "04-modalita-tastiera");
  await p.click(".rvp button:has-text('Disegna toni')");
  ok(await p.locator(".rvp #tnc").count() == 1 && (await p.locator(".tns").allTextContents()).join() == "nǐ,hao", "Disegna i toni: «Disegna toni» torna al disegno con le sillabe scritte");
  await p.locator(".tns").nth(1).click(); await drawTone(p, 3);
  const srs0 = await p.evaluate(() => JSON.stringify(D.srs));
  await p.click(".rvp button:has-text('Verifica')"); await p.waitForTimeout(200);
  const v = await p.evaluate(() => ({ sug: TN.sug, flip, t: D.log.filter(l => l.k == "t").map(l => l.x + l.m + l.ok), s: D.log.filter(l => l.k == "s").length }));
  ok((v.sug == 3 || v.sug == 4) && v.flip == 1 && v.t.join() == "ripassolettere1,ripassolettere1" && v.s == 0 && await p.evaluate(s => JSON.stringify(D.srs) == s, srs0), "Disegna i toni: Verifica → Bene (o Facile se veloce) suggerito, carta girata, toni nel registro, FSRS fermo " + JSON.stringify(v));
  ok(await p.locator("#card .rvp >> text=Toni corretti").count() == 1 && await p.locator(`.rate .g${v.sug}.sug`).count() == 1, "Disegna i toni: esito dentro la carta, valutazione suggerita evidenziata");
  await snap(p, "05-verifica-suggerimento");
  /* scorciatoia da tastiera: conferma con il tasto di «Bene» */
  const k3 = await p.evaluate(() => D.set.keys[3]);
  await p.keyboard.press(k3); await p.waitForTimeout(200);
  ok(await p.evaluate(s => D.log.filter(l => l.k == "s").map(l => l.g).join() == "3" && JSON.stringify(D.srs) != s, srs0), "Disegna i toni: la scorciatoia da tastiera conferma (" + k3 + "), FSRS aggiornato");
  await p.close();
  /* 4. modalità carattere: parola di due caratteri in Produzione, frecce, verifica, poi i toni */
  now = Date.now();
  const d2 = rtSeed(now, { rvDraw: true }); d2.cards = [];d2.cards.push({ id: "dr", src: "esterno", zh: "大人", py: "dàrén", it: "adulto", cats: ["HSK 1"], tags: [] });
  const S2 = due => ({ reps: 3, lapses: 0, S: 4, D: 5, due, last: now - 4 * DAY, first: now - 20 * DAY, lg: 3, cons: 0, eerr: 0 });
  d2.srs = { dr: S2(now + 9 * DAY), "dr:production": S2(now - 9e4) };
  p = await open(b, d2, { dpr: 2 });
  await p.click("button:has-text('Inizia ripasso')"); await p.waitForSelector("#card .rvp #padc"); await p.waitForFunction(() => !!HZT, null, { timeout: 15000 });
  const box1 = await p.locator(".rvpa").boundingBox();
  ok(await p.locator(".rvp >> text=Carattere 1 di 2").count() == 1 && await p.locator(".rva.r").count() == 1 && await p.locator(".rva.l").count() == 0 && await p.locator("#card >> text=adulto").count() >= 1, "Carattere: si vede la traduzione, «Carattere 1 di 2», freccia a destra");
  await padDraw(p, DA);
  await snap(p, "06-carattere-freccia-destra");
  await p.click(".rva.r"); await p.waitForTimeout(100);
  ok(await p.locator(".rvp >> text=Carattere 2 di 2").count() == 1 && await p.locator(".rva.l").count() == 1 && await p.locator(".rva.r").count() == 0, "Carattere: freccia a destra → secondo carattere, freccia a sinistra");
  await padDraw(p, REN);
  await snap(p, "07-carattere-freccia-sinistra");
  await p.click(".rva.l"); await p.waitForTimeout(100);
  ok(await p.evaluate(() => PAD.i == 0 && PAD.S.length == 3 && D.log.length == 0), "Carattere: freccia a sinistra → primo carattere con i suoi tratti, nessun esito prima della verifica");
  await p.click(".rva.r"); await p.waitForTimeout(100);
  await p.click(".rvp button:has-text('Verifica')"); await p.waitForSelector(".rvp #tnc");
  const ce = await p.evaluate(() => D.log.filter(l => l.k == "c").map(l => [l.id, l.zh, l.x, Array.isArray(l.bs)].join(":")));
  const box2 = await p.locator(".rvpa").boundingBox();
  ok(ce.join() == "dr:大:ripasso:true,dr:人:ripasso:true", "Carattere: verifica carattere per carattere, un evento k:\"c\" ciascuno " + ce.join());
  ok(Math.abs(box1.width - box2.width) < 2 && Math.abs(box1.height - box2.height) < 2 && await p.locator(".rvp >> text=Ora i toni").count() == 1, "Carattere → toni: stesso riquadro, stesse proporzioni " + [box1.width, box1.height, box2.width, box2.height].map(Math.round).join("×"));
  await drawTone(p, 4); await drawTone(p, 2);
  await p.click(".rvp button:has-text('Verifica')"); await p.waitForTimeout(200);
  const cw = await p.evaluate(() => ({ sug: TN.sug, ch: TN.ch.map(r => r.v), flip }));
  ok(cw.flip == 1 && cw.sug >= 1 && await p.locator("#card .rvp >> text=Parola").count() == 1 && await p.locator("#card .rvp p:has-text('1.')").count() == 1 && await p.locator("#card .rvp p:has-text('2.')").count() == 1, "Carattere: esito di tutta la parola alla fine, valutazione suggerita " + JSON.stringify(cw));
  await snap(p, "08-carattere-verifica");
  await p.close();
  /* 5. Ripasso infinito: interruttore e pannello, mai D.srs */
  p = await open(b, rtSeed(Date.now(), { rvDraw: true }), { dpr: 2 });
  await p.evaluate(() => { FRF.sk = "recognition"; frOpen() }); await p.waitForSelector("#card");
  await p.evaluate(() => { for (let k = 0; k < 20 && FRF.cur.c.id != "n1"; k++) frNext() }); await p.waitForSelector("#card[data-word=n1] .rvp #tnc");
  ok(await p.locator(".rvsw input:checked").count() == 1 && await p.locator(".rate button[onclick='frAns(3)']").count() == 1, "Ripasso infinito: interruttore acceso e pannello nella carta");
  const srs1 = await p.evaluate(() => JSON.stringify(D.srs));
  await drawTone(p, 3); await drawTone(p, 4);
  await p.click(".rvp button:has-text('Verifica')"); await p.waitForTimeout(200);
  const fi = await p.evaluate(() => ({ sug: TN.sug, t: D.log.filter(l => l.k == "t" && l.x == "infinito").map(l => l.e + ">" + l.g) }));
  ok(fi.sug == 2 && fi.t.join() == "3>3,3>4" && await p.locator(".rate .g2.sug").count() == 1, "Ripasso infinito: un tono sbagliato → Difficile suggerito, toni nel registro (x:infinito) " + JSON.stringify(fi));
  await snap(p, "09-ripasso-infinito");
  await p.click(".rate .g2"); await p.waitForTimeout(150);
  ok(await p.evaluate(s => JSON.stringify(D.srs) == s && D.log.some(l => l.k == "i"), srs1), "Ripasso infinito: D.srs mai toccato");
  await p.close();
  /* 6. scrittura obbligatoria nel nuovo pannello: carattere visibile → lettere (tastiera già aperta) e toni */
  p = await open(b, rtSeed(Date.now(), { rvWrite: true }), { dpr: 2 });
  await p.click("button:has-text('Inizia ripasso')"); await p.waitForSelector("#card .rvp");
  if (await p.evaluate(() => CURSK != "recognition")) { await p.evaluate(() => { RVX = padCard().k; ans(3) }); await p.waitForSelector("#card[data-sk=recognition] .rvp") }
  ok(await p.locator(".rvsw:has-text('scrittura obbligatoria') input:checked").count() == 1 && await p.locator("#card .zh:has-text('你好')").count() == 1 && await p.locator(".rvp #tnin").count() == 1, "Obbligatoria: pannello aperto da solo nella carta, carattere visibile, tastiera per le lettere");
  await p.fill("#tnin", "nihao"); await p.click(".rvp button:has-text('Disegna toni')");
  await p.locator(".tns").first().click(); await drawTone(p, 3); await drawTone(p, 2);
  await p.click(".rvp button:has-text('Verifica')"); await p.waitForTimeout(150);
  ok(await p.evaluate(() => TN.sug == 2 && D.log.filter(l => l.k == "t" && l.x == "obbligatoria" && l.m == "lettere").length == 2), "Obbligatoria: un tono sbagliato → Difficile suggerito, toni nel registro");
  await snap(p, "10-scrittura-obbligatoria");
  await p.close();
  /* 7. telefono (altezze), tablet e computer scuro */
  const sizes = [[390, 844, "light", "11-telefono"], [1024, 768, "light", "12-tablet"], [1280, 800, "dark", "13-computer-scuro"]];
  for (const [vw, vh, sc, n] of sizes) {
    p = await open(b, rtSeed(Date.now(), { rvDraw: true }), { viewport: { width: vw, height: vh }, scheme: sc, dpr: vw < 500 ? 2 : 1 });
    await p.click("button:has-text('Inizia ripasso')"); await p.waitForSelector("#card .rvp");
    if (await p.locator("#padc").count()) { await p.waitForFunction(() => !!HZT, null, { timeout: 15000 }); await padDraw(p, DA) } else await drawTone(p, 3);
    const r = await p.evaluate(() => { const c = document.querySelector("#card").getBoundingClientRect(), a = document.querySelector(".rvpa").getBoundingClientRect(), q = document.querySelector(".rate").getBoundingClientRect();
      return { W: innerWidth, sw: document.documentElement.scrollWidth, inside: a.left >= c.left && a.right <= c.right && a.bottom <= c.bottom, pa: [Math.round(a.width), Math.round(a.height)], rate: Math.round(q.bottom), H: innerHeight } });
    ok(r.sw <= r.W && r.inside && r.pa[1] >= 120, "Disegna i toni " + vw + ": pannello dentro la carta, nessuno scorrimento orizzontale " + JSON.stringify(r));
    await snap(p, n); await p.close();
  }
  /* 8. statistiche «Scrittura e toni» (Fasi B + C, screenshot nella cartella di allora) */
  const snapC = (p, n) => p.screenshot({ path: path.join(RTS, n + ".png") });
  now = Date.now();
  const d = rtSeed(now); d.schemaVersion = 19;
  const T = (i, zh, e, g, x) => ({ k: "t", t: now - (i % 20) * DAY - i * 1000, id: "n1", zh, sy: zh == "你" ? "ni" : "hao", e, g, ok: e == g ? 1 : 0, m: "solo", x, ms: 0 });
  for (let i = 0; i < 40; i++) d.log.push(T(i, i % 2 ? "好" : "你", 3, i % 5 == 0 ? 2 : 3, ["ripasso", "infinito", "obbligatoria", "carte"][i % 4]));
  for (let i = 0; i < 24; i++) d.log.push({ k: "c", t: now - (i % 15) * DAY - i * 999, id: "p1", zh: "大", got: i % 4 ? "大" : "人", v: i % 4 ? "ok" : "no", ok: i % 4 ? 1 : 0, x: "obbligatoria", ms: 0, bs: i % 4 ? [] : [3] });
  p = await open(b, d, { dpr: 2 });
  const log0 = await p.evaluate(() => JSON.stringify(D.log));
  await p.evaluate(() => go("stats")); await p.click("button:has-text('Scrittura e toni')"); await p.waitForTimeout(150);
  const t = await p.evaluate(() => document.querySelector("main").innerText);
  ok(/Toni e caratteri a confronto/.test(t) && /Successo per tipo di esercizio/.test(t) && /Andamento nel tempo/.test(t) && /Caratteri con errori ricorrenti/.test(t) && /Tratti più difficili/.test(t) && /tratto 3/.test(t) && /Punti di forza/.test(t), "Statistiche: tutti i riquadri con dati di prova");
  await snapC(p, "14-statistiche-telefono");
  await p.selectOption("select[aria-label='Tipo']", "c"); await p.click("button:has-text('Mesi')"); await p.waitForTimeout(100);
  await p.locator(".box:has-text('Andamento nel tempo')").evaluate(e => e.scrollIntoView()); await snapC(p, "15-statistiche-andamento-filtri");
  ok(await p.evaluate(l => JSON.stringify(D.log) == l, log0), "Statistiche: il registro non cambia");
  await p.close();
  p = await open(b, rtSeed(Date.now()), { viewport: { width: 1280, height: 800 } });
  await p.evaluate(() => { ST.v = "sc"; go("stats") }); await p.waitForTimeout(100);
  ok(await p.locator("text=Nessun dato ancora").count() == 6, "Statistiche: senza dati «Nessun dato ancora» in ogni riquadro");
  await snapC(p, "16-statistiche-senza-dati-computer"); await p.close();
}
/* Archivio in IndexedDB (schema v20): spostamento automatico da localStorage con backup, immagine grande caricata a mano,
   molti testi (più di quanto entra in localStorage), riavvio, spazio usato nelle Impostazioni, backup JSON e reimportazione */
const IDS = path.join(ROOT, "docs", "screenshots", "indexeddb");
/* Riassunto di quello che non deve perdersi (parole, immagini, ripasso, registro = statistiche, testi) */
const IDSUM = "o=>JSON.stringify({c:o.cards.map(c=>[c.id,c.zh,c.it,c.img?c.img.length:0]),s:o.srs,l:o.log.map(e=>e.t+e.k+e.id),w:(o.writes||[]).map(w=>[w.id,w.title,w.text.length])})";
function idbSeed(now) {
  const d = concrete(seed(now)); d.schemaVersion = 19; d.set = { hskAuto: false };
  for (let i = 0; i < 400; i++) d.log.push({ t: now - i * 36e5, k: "s", id: "c" + (i % 10), sk: "recognition", g: 3, ok: 1, n: 0 });
  d.writes = [];
  for (let i = 0; i < 30; i++) d.writes.push({ id: "wr" + i, ts: now - i * DAY, type: "libero", title: "Testo " + i, text: "我喝茶。".repeat(50), words: ["茶"], prompt: "", runs: [], u: now - i * DAY });
  return d;
}
/* Riavvio dell'app: la pagina si chiude e se ne apre un'altra nello stesso profilo del browser (stessi dati) */
async function restart(p) {
  const ctx = p.context(); await p.close();
  const q = await ctx.newPage();
  q.on("console", m => { if (m.type() == "error" || m.type() == "warning") errs.push(m.type() + ": " + m.text()) });
  q.on("pageerror", e => errs.push("pageerror: " + e.message));
  await routeCdn(q); await q.addInitScript(FAKE_VOICE);
  await q.goto("file://" + path.join(ROOT, "index.html")); await q.waitForTimeout(800);
  return q;
}
async function blockIdb(b) {
  fs.mkdirSync(IDS, { recursive: true });
  const snap = (p, n) => p.screenshot({ path: path.join(IDS, n + ".png") });
  const sumOf = p => p.evaluate(f => (0, eval)(f)(D), IDSUM);
  const d0 = idbSeed(Date.now()), s0 = (0, eval)(IDSUM)(d0);
  /* 1. primo avvio: spostamento da localStorage a IndexedDB con backup prima */
  let p = await open(b, d0, { dpr: 2 });
  const t1 = await p.textContent("#toast");
  await snap(p, "02-migrazione-completata");
  const m = await p.evaluate(() => ({ db: !!STDB, ls: JSON.parse(localStorage.getItem("hanzisrs.v1")), bk: bkKeys(), v: D.schemaVersion, s: SCHEMA, blocked: !!D.migrationBlocked }));
  ok(/Dati spostati nell'archivio del browser/.test(t1) && m.db && m.ls.store == "idb" && !m.ls.cards && m.v == m.s && !m.blocked,
    "IndexedDB: dati spostati al primo avvio, in localStorage solo le impostazioni: " + t1);
  const bk = m.bk.find(k => k.startsWith("hanzisrs.backup-prima-di-indexeddb-"));
  ok(bk && m.bk.some(k => k.startsWith("hanzisrs.backup-v" + m.s + "-")), "IndexedDB: backup completo prima dello spostamento e della migrazione " + m.bk.join());
  ok(await sumOf(p) == s0, "IndexedDB: nessuna parola, statistica (registro) o testo perso nello spostamento");
  ok(await p.evaluate(async ([k, f, s]) => (0, eval)(f)(JSON.parse(await stRead(k))) == s, [bk, IDSUM, s0]), "IndexedDB: il backup di prima dello spostamento contiene i dati di partenza");
  /* 2. immagine grande (foto 4000 × 3000) caricata a mano */
  const big = Buffer.from(await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 4000; c.height = 3000; const x = c.getContext("2d"), im = x.createImageData(4000, 3000);
    for (let i = 0; i < im.data.length; i++) { const q = i >> 2, X = q % 4000, Y = q / 4000 | 0; im.data[i] = i % 4 == 3 ? 255 : [X / 16, Y / 12, 255 - X / 16][i % 4] * .8 + Math.random() * 50 } x.putImageData(im, 0, 0); return c.toDataURL("image/jpeg", .95).split(",")[1] }), "base64");
  const bigF = path.join(SHOTS, "foto-grande.jpg"); fs.writeFileSync(bigF, big);
  const cid = await p.evaluate(() => { imgSearch(D.cards[0].id); return D.cards[0].id }); await p.waitForTimeout(400);
  await p.setInputFiles(".imgdlg input[type=file]", bigF); await p.waitForTimeout(1500);
  const img = await p.evaluate(id => D.cards.find(c => c.id == id).img, cid);
  ok(big.length > 3e6 && /^data:image\/jpeg/.test(img || "") && await p.locator(".imgdlg").count() == 0, "IndexedDB: immagine grande (" + (big.length / 1048576).toFixed(1) + " MB) caricata e ridotta");
  /* 3. molti testi: più di quanto localStorage può tenere */
  const w = await p.evaluate(async () => { const now = Date.now();
    for (let i = 0; i < 400; i++) D.writes.push({ id: "big" + i, ts: now - i, type: "libero", title: "Lungo " + i, text: ("我每天早上喝茶，然后去学校学习中文。" + i).repeat(1100), words: ["茶"], prompt: "", runs: [] });
    save(); const fl = await stFlush(), raw = dataGet(); let full = false;
    try { localStorage.setItem("hanzisrs.prova", raw) } catch (e) { full = true } localStorage.removeItem("hanzisrs.prova");
    return { fl, n: raw.length, full, t: document.querySelector("#toast").textContent } });
  ok(w.fl && w.n > 7e6 && w.full && !/sospeso|non riuscito/.test(w.t), "IndexedDB: 430 testi salvati (" + (w.n / 1e6).toFixed(1) + " milioni di caratteri, in localStorage non entrerebbero)");
  const s1 = await sumOf(p);
  /* 4. riavvio */
  p = await restart(p);
  const r = await p.evaluate(id => ({ db: !!STDB, n: D.writes.length, img: D.cards.find(c => c.id == id).img, t: document.querySelector("#toast") && document.querySelector("#toast").textContent }), cid);
  ok(r.db && r.n == 430 && r.img == img && !r.t, "IndexedDB: dopo il riavvio testi e immagine ci sono, nessun nuovo spostamento");
  ok(await sumOf(p) == s1, "IndexedDB: dopo il riavvio parole, registro e testi uguali");
  await p.evaluate(id => sheetOpen(id), cid);
  await p.waitForTimeout(400);
  const shown = await p.evaluate(src => [...document.images].some(i => i.src == src && i.getBoundingClientRect().width > 0), img);
  ok(shown, "IndexedDB: l'immagine si vede dopo il riavvio");
  await snap(p, "03-immagine-dopo-riavvio");
  /* 5. Impostazioni: archivio, persistenza, spazio usato */
  await p.evaluate(() => { sheetClose(); go("set"); document.querySelector("details[data-sec=dati]").open = true; document.querySelector("#stinfo").scrollIntoView({ block: "center" }) });
  await p.waitForFunction(() => /MB/.test(document.querySelector("#stinfo").textContent), null, { timeout: 5000 });
  const si = await p.textContent("#stinfo");
  ok(/Archivio: IndexedDB/.test(si) && /Persistenza: (concessa|non concessa)/.test(si) && /Spazio usato: [\d.,]+ MB/.test(si), "IndexedDB: Impostazioni mostrano archivio, persistenza e spazio usato: " + si);
  await snap(p, "01-impostazioni-spazio-usato");
  /* 6. backup JSON scaricato e reimportato */
  await p.evaluate(() => go("lib")); await p.waitForTimeout(200);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("button:has-text('Backup JSON')")]);
  const bf = await dl.path(), bj = JSON.parse(fs.readFileSync(bf, "utf8"));
  ok((0, eval)(IDSUM)(bj) == s1, "IndexedDB: il backup JSON contiene tutto (testi, immagine, registro)");
  await p.evaluate(() => { D.cards.splice(0, 3); D.writes.length = 5; D.log.length = 10; save() });
  await p.evaluate(() => stFlush());
  await p.setInputFiles(".box input[type=file][accept^='.csv']", bf); await p.waitForTimeout(500);
  await p.click(".dlg button:has-text('Ripristina'), button:has-text('Ripristina')"); await p.waitForTimeout(800);
  ok(await sumOf(p) == s1 && await p.evaluate(() => bkKeys().some(k => k.startsWith("hanzisrs.backup-prima-del-ripristino-"))), "IndexedDB: backup reimportato, copia dei dati di prima conservata");
  p = await restart(p);
  ok(await sumOf(p) == s1, "IndexedDB: dopo la reimportazione e il riavvio i dati sono quelli del backup");
  /* 7. il backup di prima dello spostamento si scarica dalle Impostazioni */
  await p.evaluate(() => { go("set"); document.querySelector("details[data-sec=dati]").open = true }); await p.waitForTimeout(200);
  const [d2] = await Promise.all([p.waitForEvent("download"), p.click(`.row:has-text('${bk}') button:has-text('Scarica')`)]);
  ok((0, eval)(IDSUM)(JSON.parse(fs.readFileSync(await d2.path(), "utf8"))) == s0, "IndexedDB: backup di prima dello spostamento scaricabile dalle Impostazioni");
  fs.unlinkSync(bigF);
  await p.close();
  /* 8. spostamento non riuscito (l'archivio rifiuta le scritture): si resta sui dati di prima, messaggio che resta fino a OK */
  const d1 = idbSeed(Date.now());
  p = await open(b, d1, { init: () => { IDBObjectStore.prototype.put = function () { throw new DOMException("Spazio esaurito", "QuotaExceededError") } } });
  const f = await p.evaluate(() => ({ db: STDB, ls: JSON.parse(localStorage.getItem("hanzisrs.v1")), dlg: document.body.innerText, n: D.cards.length }));
  ok(!f.db && f.ls.cards && f.ls.cards.length == d1.cards.length && f.n == d1.cards.length && /Spostamento dei dati nel nuovo archivio del browser non riuscito: l'app continua con i dati di prima/.test(f.dlg),
    "IndexedDB: spostamento non riuscito → dati di prima in localStorage, l'app li usa, messaggio chiaro");
  await snap(p, "04-spostamento-non-riuscito");
  await p.click("button:text-is('OK')");
  ok(await sumOf(p) == (0, eval)(IDSUM)(d1), "IndexedDB: dopo lo spostamento non riuscito nessun dato perso");
  await p.close();
}

/* Statistiche → caselle cliccabili con l'elenco dei vocaboli (ordinamento, filtri, scheda, elenco vuoto) e pannello di scrittura
   più grande nella carta (altezza ≥ 40% in verticale, larghezza ≥ 45% in orizzontale), frecce tra i caratteri con i tratti conservati.
   Screenshot in docs/screenshots/statistiche-pannello/ (01 e 10 «prima» sono presi una volta dalla versione di main, vedi il resoconto) */
const SPS = path.join(ROOT, "docs", "screenshots", "statistiche-pannello");
function spSeed(now) {
  const C = [["s1", "猫", "māo", "gatto", ["HSK 3.0/2", "Animali"], ["casa"]], ["s2", "狗", "gǒu", "cane", ["HSK 3.0/2", "Animali"], []], ["s3", "水", "shuǐ", "acqua", ["HSK 3.0/1"], []],
    ["s4", "茶", "chá", "tè", ["HSK 3.0/1", "Cibo"], ["casa"]], ["s5", "你好", "nǐ hǎo", "ciao", ["HSK 3.0/1", "Saluti"], []], ["s6", "谢谢", "xièxie", "grazie", ["HSK 3.0/1", "Saluti"], []],
    ["s7", "电脑", "diànnǎo", "computer", ["HSK 3.0/1"], ["lavoro"]], ["s8", "学生", "xuésheng", "studente", ["HSK 3.0/1"], ["scuola"]], ["s9", "龙", "lóng", "drago", ["Mitologia"], []]]
    .map(([id, zh, py, it, cats, tags]) => ({ id, src: "esterno", zh, py, it, cats, tags, img: null, ex: "", exPy: "", exIt: "" }));
  const S = (o) => Object.assign({ reps: 3, lapses: 0, S: 5, D: 5, due: now + 3 * DAY, last: now - 3 * DAY, first: now - 30 * DAY, lg: 3, cons: 0, eerr: 0 }, o);
  const srs = { s3: S({ due: now - DAY, D: 4 }), s4: S({ D: 6, lapses: 1, last: now - DAY }), s5: S({ S: 40, D: 2, cons: now - 3 * DAY, last: now - 10 * DAY }), s6: S({ S: 30, D: 3, cons: now - 20 * DAY }),
    s7: S({ lg: 1, D: 8.4, lapses: 3, eerr: 1, last: now - 2 * DAY }), s8: S({ D: 5.5, last: now - DAY }), s9: S({ S: 50, D: 3.2, cons: now - 40 * DAY, last: now - 15 * DAY }) };
  const t = (d, h) => now - d * DAY - h * 6e4;
  const log = [{ t: t(0, 5), id: "s3", k: "s", g: 3, ok: 1, sk: "recognition", ms: 3000 }, { t: t(1, 5), id: "s4", k: "s", g: 1, ok: 0, sk: "recognition", ms: 4000 },
    { t: t(2, 5), id: "s7", k: "s", g: 1, ok: 0, sk: "recognition", ms: 5000 }, { t: t(10, 5), id: "s5", k: "s", g: 4, ok: 1, sk: "recognition", ms: 2000 },
    { t: t(1, 9), id: "s8", k: "s", g: 3, ok: 1, sk: "recognition", ms: 3000 }, { t: t(0, 9), id: "s5", k: "e", ok: 1, sk: "production", ms: 6000 },
    { t: t(1, 12), id: "s6", k: "e", ok: 0, sk: "production", ms: 6000 }, { t: t(0, 14), id: "s5", k: "c", zh: "你", got: "你", v: "ok", ok: 1, x: "ripasso", ms: 2000 },
    { t: t(0, 15), id: "s7", k: "t", zh: "电", sy: "dian", e: 4, g: 4, ok: 1, m: "solo", x: "ripasso", ms: 1500 }];
  return { schemaVersion: 21, cards: C, srs, log, sents: [], notes: [], dict: [], set: { hskAuto: false, skills: ["recognition", "production"] } };
}
async function blockStatPan(b) {
  fs.mkdirSync(SPS, { recursive: true });
  const snap = async (p, n, full) => { await p.evaluate(() => { const t = document.getElementById("toast"); if (t) t.style.display = "none" }); return p.screenshot({ path: path.join(SPS, n + ".png"), fullPage: !!full }) };
  const head = p => p.locator("main .box b").first().textContent();
  const zhs = p => p.locator("main .item .zh").allTextContents();
  let p = await open(b, spSeed(Date.now()), { dpr: 2 });
  await p.evaluate(() => go("stats")); await p.waitForSelector(".stk"); await p.waitForFunction(() => !!HSK, null, { timeout: 15000 });
  ok(await p.locator(".s3 .stk").count() == 13, "Statistiche: tredici caselle cliccabili (con «saltate per ora») nella tab Andamento");
  await snap(p, "02-statistiche-caselle-cliccabili");
  /* tocco su ogni casella: elenco con lo stesso numero (caselle di stato) o con i vocaboli del registro nel periodo */
  const want = { tot: 9, new: 2, learn: 3, cons: 3, due: 1, rec: 1, srs: 3, ex: 1, fg: 2, a7: 1, a30: 2, st: 6 };
  const got = {};
  for (const k of Object.keys(want)) {
    await p.click(`.stk[onclick="dlOpen('${k}')"]`); await p.waitForSelector("text=← Statistiche");
    const h = await head(p), n = await p.locator("main .item").count();
    got[k] = n + (new RegExp(" · " + n + " vocabol").test(h) ? "" : "!");
    if (k == "learn") await snap(p, "03-elenco-dopo-il-tocco");
    if (k == "st") { ok(await p.locator("main .item small.mu").count() == n && await p.locator("text=Giorni della serie attuale").count() == 1, "Statistiche: giorni di serie → parole studiate nei giorni della serie, con le date"); await snap(p, "04-giorni-di-serie") }
    await p.click("text=← Statistiche"); await p.waitForSelector(".stk");
  }
  ok(Object.keys(want).every(k => got[k] == want[k]), "Statistiche: tocco su ogni casella, elenco con i vocaboli giusti " + JSON.stringify(got));
  /* ordinamento */
  await p.click(`.stk[onclick="dlOpen('tot')"]`); await p.waitForSelector("text=← Statistiche");
  await p.selectOption("select[aria-label='Ordina per']", "py");
  const py = await p.locator("main .item").evaluateAll(E => E.map(e => e.querySelector("span:nth-child(2)").innerText.split("\n")[0]));
  ok((await zhs(p)).join("") == "茶电脑狗龙猫你好水谢谢学生", "Elenco: ordinato per pinyin " + py.join(" "));
  await p.click("button[aria-label=\"Inverti l'ordine\"]");
  ok((await zhs(p)).join("") == "学生谢谢水你好猫龙狗电脑茶", "Elenco: ordine invertito");
  await p.click("button[aria-label=\"Inverti l'ordine\"]");
  await p.selectOption("select[aria-label='Ordina per']", "err");
  ok((await zhs(p))[0] == "电脑" && (await zhs(p))[1] == "茶", "Elenco: ordinato per numero di errori");
  await p.selectOption("select[aria-label='Ordina per']", "dif");
  ok((await zhs(p))[0] == "电脑", "Elenco: ordinato per difficoltà FSRS");
  await p.selectOption("select[aria-label='Ordina per']", "last");
  ok((await zhs(p)).slice(-2).sort().join() == "狗,猫", "Elenco: ordinato per ultimo ripasso, le parole mai ripassate in fondo");
  await p.selectOption("select[aria-label='Ordina per']", "it");
  ok((await zhs(p)).join("") == "水狗你好电脑龙猫谢谢学生茶", "Elenco: ordinato per traduzione");
  await snap(p, "05-ordinamento-per-traduzione");
  /* filtri: barra comune (blocco f) */
  await fltPick(p, "Livello HSK", "1"); await fltPick(p, "Tag", "casa");
  ok((await zhs(p)).join("") == "茶" && await p.locator(".fb.on").allTextContents().then(a => a.join("|")) == "HSK 1 ▾|casa ▾", "Filtri: HSK 1 + tag casa (livello dalla lista HSK 3.0), filtri attivi visibili");
  await snap(p, "06-filtri-applicati");
  await p.click("button:has-text('Azzera filtri')");
  ok(await p.locator(".fb.on").count() == 0 && await p.locator("main .item").count() == 9, "Filtri: «Azzera filtri» li toglie tutti");
  await fltPick(p, "Categoria", "Animali");
  ok((await zhs(p)).join("") == "狗猫", "Filtri: categoria");
  await p.click("button:has-text('Azzera filtri')");
  for (const [y, w] of [["voc", 6], ["scr", 1], ["ton", 1]]) { await fltPick(p, "Tipo di apprendimento", y); ok(await p.locator("main .item").count() == w, "Filtri: tipo di apprendimento " + y + " → " + w); await p.click("button:has-text('Azzera filtri')") }
  /* scheda del vocabolo */
  await p.click("main .item:has-text('电脑')"); await p.waitForTimeout(300);
  ok(await p.locator("#shb").isVisible() && /电脑/.test(await p.locator("#shb").innerText()), "Elenco: il tocco su un vocabolo apre la sua scheda");
  await snap(p, "07-scheda-dal-elenco");
  await p.keyboard.press("Escape"); await p.evaluate(() => sheetClose()); await p.waitForTimeout(200);
  /* elenco vuoto: nessun dato inventato */
  await p.click("text=← Statistiche"); await p.selectOption("select[aria-label=Periodo]", "1");
  await p.click(`.stk[onclick="dlOpen('fg')"]`); await p.waitForSelector("text=← Statistiche");
  ok(await p.locator("text=Nessun vocabolo in questa categoria.").count() == 1 && await p.locator("main .item").count() == 0, "Elenco vuoto: «Nessun vocabolo in questa categoria»");
  await snap(p, "08-elenco-vuoto");
  ok(await p.evaluate(() => D.log.length) == 9, "Statistiche: il registro non cambia");
  await p.close();
  /* tablet e computer scuro: elenco senza scorrimento orizzontale */
  for (const [vw, vh, sc, n] of [[1024, 768, "light", "09-elenco-tablet"], [1280, 800, "dark", "09b-elenco-computer-scuro"]]) {
    p = await open(b, spSeed(Date.now()), { viewport: { width: vw, height: vh }, scheme: sc });
    await p.evaluate(() => go("stats")); await p.waitForFunction(() => !!HSK, null, { timeout: 15000 }); await p.click(`.stk[onclick="dlOpen('tot')"]`); await fltPick(p, "Livello HSK", "1");
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && await p.locator("main .item").count() == 6, "Elenco " + vw + ": filtro HSK 1, nessuno scorrimento orizzontale");
    await snap(p, n); await p.close();
  }
  /* pannello di scrittura più grande, frecce tra i caratteri */
  const seed = () => { const now = Date.now(), d = rtSeed(now, { rvDraw: true }); d.schemaVersion = 21;
    d.cards = [{ id: "dr", src: "esterno", zh: "大人", py: "dàrén", it: "adulto", cats: ["HSK 1"], tags: [] }];
    const S2 = due => ({ reps: 3, lapses: 0, S: 4, D: 5, due, last: now - 4 * DAY, first: now - 20 * DAY, lg: 3, cons: 0, eerr: 0 });
    d.srs = { dr: S2(now + 9 * DAY), "dr:production": S2(now - 9e4) }; return d };
  const sizes = [[390, 844, "light", "11-pannello-dopo-telefono"], [844, 390, "light", "15-telefono-orizzontale"], [768, 1024, "light", "16-tablet-verticale"], [1024, 768, "light", "17-tablet-orizzontale"], [1280, 800, "dark", "18-computer-scuro"]];
  for (const [vw, vh, sc, n] of sizes) {
    p = await open(b, seed(), { viewport: { width: vw, height: vh }, scheme: sc, dpr: vw < 900 ? 2 : 1 });
    await p.click("button:has-text('Inizia ripasso')"); await p.waitForSelector("#card .rvp #padc"); await p.waitForFunction(() => !!HZT, null, { timeout: 15000 });
    const r = await p.evaluate(() => { const c = document.querySelector("#card").getBoundingClientRect(), a = document.querySelector(".rvpa").getBoundingClientRect(), it = document.querySelector("#card .it, #card .rvf"), z = document.querySelector("#card .rvf");
      return { W: innerWidth, H: innerHeight, sw: document.documentElement.scrollWidth, inside: a.left >= c.left - .5 && a.right <= c.right + .5 && a.bottom <= c.bottom + .5, pa: [Math.round(a.width), Math.round(a.height)],
        fs: Math.min(...[...z.querySelectorAll("*")].filter(e => e.childNodes.length && [...e.childNodes].some(x => x.nodeType == 3 && x.textContent.trim())).map(e => parseFloat(getComputedStyle(e).fontSize))), land: innerWidth > innerHeight } });
    const big = r.land && vw >= 700 ? r.pa[0] >= .45 * r.W : r.pa[1] >= .4 * r.H - 1;
    ok(big && r.inside && r.sw <= r.W && r.fs >= 12, `Pannello ${vw}×${vh}: ${r.land && vw >= 700 ? "larghezza ≥ 45%" : "altezza ≥ 40%"} dello schermo, dentro la carta, testo della carta leggibile (≥ ${r.fs}px), nessuno scorrimento orizzontale ` + JSON.stringify(r));
    if (vw == 390) {
      await padDraw(p, DA);
      await snap(p, n);
      ok(await p.locator(".rva.r").count() == 1 && await p.locator(".rva.l").count() == 0, "Frecce: sul primo carattere solo la freccia a destra");
      await p.click(".rva.r"); await p.waitForTimeout(120);
      ok(await p.locator(".rvp >> text=Carattere 2 di 2").count() == 1 && await p.locator(".rva.l").count() == 1 && await p.locator(".rva.r").count() == 0 && await p.evaluate(() => PAD.S.length == 0), "Frecce: avanti → secondo carattere vuoto, freccia a sinistra");
      await padDraw(p, REN);
      await snap(p, "12-freccia-avanti-secondo-carattere");
      await p.click(".rva.l"); await p.waitForTimeout(120);
      ok(await p.evaluate(() => PAD.i == 0 && PAD.S.length == 3 && PAD.SS[1].length == 2), "Frecce: indietro → il primo carattere ha ancora i suoi tratti, il secondo è conservato");
      await snap(p, "13-freccia-indietro-tratti-conservati");
      await p.click(".rvp button:has-text('Pulisci')");
      await p.click(".rva.r"); await p.waitForTimeout(120);
      ok(await p.evaluate(() => PAD.i == 1 && PAD.S.length == 2 && PAD.SS[0].length == 0), "Pulisci: cancella solo il carattere in corso");
      await p.click(".rvp button:has-text('Verifica')"); await p.waitForSelector(".rvp #tnc");
      const b2 = await p.locator(".rvpa").boundingBox();
      ok(Math.round(b2.height) == r.pa[1] && Math.round(b2.width) == r.pa[0], "Pannello: toni con lo stesso riquadro dei caratteri");
      await snap(p, "14-pannello-toni-telefono");
    } else await snap(p, n);
    await p.close();
  }
}
/* Barra dei filtri comune: ripasso classico, Ripasso infinito (con la modalità di selezione), Scrittura, liste delle Statistiche.
   Telefono 390 e computer 1280 scuro. Screenshot in docs/screenshots/ripasso-filtri/ */
const RFS = path.join(ROOT, "docs", "screenshots", "ripasso-filtri");
/* Sceglie una voce di un gruppo della barra (apre il menu se è chiuso) */
async function fltPick(p, g, v) {
  if (await p.locator(`.fbp[aria-label="${g}"]`).count() == 0) await p.click(`.fbar button[aria-label^="${g}:"]`);
  await p.click(`.fbp input[data-v="${v}"]`); await p.waitForTimeout(60);
}
function rfSeed(now) {
  const d = spSeed(now); d.schemaVersion = 22;
  d.cards.push({ id: "s10", src: "esterno", zh: "我每天早上喝茶", py: "wǒ měitiān zǎoshang hē chá", it: "ogni mattina bevo il tè", cats: ["Frasi utili"], tags: ["casa"], img: null, ex: "", exPy: "", exIt: "" });
  return d;
}
async function blockFlt(b) {
  fs.mkdirSync(RFS, { recursive: true });
  const snap = async (p, n, full) => { await p.evaluate(() => { const t = document.getElementById("toast"); if (t) t.style.display = "none" }); return p.screenshot({ path: path.join(RFS, n + ".png"), fullPage: !!full }) };
  /* una riga: tutti i pulsanti alla stessa altezza, nessuno scorrimento orizzontale della pagina */
  const row = p => p.evaluate(() => { const B = [...document.querySelectorAll(".fbr > button")].map(e => Math.round(e.getBoundingClientRect().top));
    return B.length > 0 && B.every(t => t == B[0]) && document.documentElement.scrollWidth <= innerWidth });
  let p = await open(b, rfSeed(Date.now()), { dpr: 2 });
  await p.waitForFunction(() => !!HSK || HSKERR, null, { timeout: 15000 }).catch(() => {});
  /* 1. ripasso classico: riepilogo, menu chiuso */
  ok(await p.locator(".fbar").count() == 1 && await p.locator(".fbp").count() == 0 && await row(p), "Barra (telefono): nella Home, chiusa, su una riga");
  ok(await p.locator(".fbar button[aria-label^='Modalità di selezione']").count() == 0, "Barra: il ripasso classico non mostra la modalità di selezione");
  await snap(p, "01-telefono-home-barra-chiusa");
  await p.click(".fbar button[aria-label^='Stato di apprendimento:']");
  const lab = await p.locator(".fbp label").allTextContents();
  ok(lab.length == 5 && lab.some(t => /da ripassare\s*1$/.test(t.trim())), "Barra: il menu «Stato» si apre col tocco e mostra i conteggi " + lab.map(t => t.trim()).join(" | "));
  await snap(p, "02-telefono-menu-stato-aperto");
  await p.click(".fbp input[data-v=due]"); await p.waitForTimeout(60);
  ok(await p.locator(".fb.on").textContent() == "da ripassare ▾" && await p.locator("text=✕ Azzera filtri").count() == 1 && /1 carta da fare/.test(await p.locator(".hero").innerText()), "Barra: filtro «da ripassare» attivo e visibile, la coda del giorno ha solo la parola da ripassare");
  await p.click(".fbp button:has-text('Chiudi')");
  await snap(p, "03-telefono-filtro-attivo-home");
  await p.click("button:has-text('Inizia ripasso')"); await p.waitForSelector("#card");
  ok(await p.locator("#card").getAttribute("data-word") == "s3" && await p.locator(".fbar").count() == 1, "Ripasso classico: barra sopra la carta, carta del filtro (水)");
  await snap(p, "04-telefono-ripasso-classico");
  await p.click("button:has-text('Azzera filtri')");
  ok(await p.locator(".fb.on").count() == 0, "Ripasso classico: «Azzera filtri»");
  /* 2. Ripasso infinito: modalità di selezione e filtri combinati */
  await p.evaluate(() => { REV = 0; frOpen() }); await p.waitForSelector("#card.inf");
  ok(await p.locator(".fbar button[aria-label^='Modalità di selezione: Selezione: personalizzata']").count() == 1 && await row(p), "Ripasso infinito: gruppo «Selezione», personalizzata di default, barra su una riga");
  await p.click(".fbar button[aria-label^='Modalità di selezione']");
  await snap(p, "05-telefono-infinito-modalita");
  await p.click(".fbp input[name=infm] >> nth=1"); await p.waitForTimeout(60);
  for (let i = 0; i < 4; i++) { await p.click("#card .rvf, #card"); await p.click(".rate .g3"); await p.waitForTimeout(40) }
  ok(await p.evaluate(() => D.set.infMode) == "rnd" && await p.locator(".infg").textContent() == "a caso", "Ripasso infinito: «Casuale» scelta, carte a caso");
  await p.click(".fbp button:has-text('Chiudi')"); await p.evaluate(() => { scrollTo(0, 0); $("main").scrollTop = 0 });
  await snap(p, "06-telefono-infinito-casuale");
  await fltPick(p, "Livello HSK", "1"); await fltPick(p, "Tag", "casa"); await p.click(".fbp button:has-text('Chiudi')");
  const ids = new Set();
  for (let i = 0; i < 5; i++) { ids.add(await p.locator("#card").getAttribute("data-word")); await p.click(".rate .g3"); await p.waitForTimeout(40) }
  ok([...ids].join() == "s4" && await p.locator(".fb.on").count() == 2, "Ripasso infinito: HSK 1 + tag casa → solo 茶, due filtri attivi");
  await snap(p, "07-telefono-infinito-filtri-combinati");
  /* la modalità e i filtri restano dopo un riavvio */
  await p.evaluate(() => stFlush()); await p.reload(); await p.waitForSelector("main");
  await p.evaluate(() => frOpen()); await p.waitForSelector("#card.inf");
  ok(await p.evaluate(() => D.set.infMode) == "rnd" && await p.locator(".fb.on").count() == 2, "Ripasso infinito: modalità e filtri ricordati dopo il riavvio");
  /* 3. Scrittura */
  await p.evaluate(() => go("wr")); await p.waitForSelector(".fbar");
  const wr = await p.evaluate(() => wrPick().map(x => x.c.id));
  ok(await row(p) && wr.every(id => id == "s4"), "Scrittura: barra su una riga, parole da esercitare solo dai filtri " + wr.join());
  await snap(p, "08-telefono-scrittura");
  /* 4. liste delle Statistiche: lo stesso filtro */
  await p.evaluate(() => go("stats")); await p.waitForSelector(".stk"); await p.click(`.stk[onclick="dlOpen('tot')"]`); await p.waitForSelector("text=← Statistiche");
  ok(await p.locator("main .item").count() == 1 && await row(p), "Statistiche: l'elenco usa lo stesso filtro (1 vocabolo)");
  await fltPick(p, "Tipo di contenuto", "Frasi");
  ok(await p.locator("main .item").count() == 0 && await p.locator("text=con questi filtri").count() == 1, "Statistiche: tipo di contenuto «frasi» + HSK 1 → nessun vocabolo");
  await p.click("button:has-text('Azzera filtri')"); await fltPick(p, "Tipo di contenuto", "Frasi");
  ok(await p.locator("main .item").count() == 1 && await p.locator("main .item .zh").textContent() == "我每天早上喝茶", "Statistiche: tipo di contenuto «frasi»");
  await snap(p, "09-telefono-statistiche-contenuto-frasi");
  await p.close();
  /* computer, tema scuro */
  p = await open(b, rfSeed(Date.now()), { viewport: { width: 1280, height: 800 }, scheme: "dark" });
  await p.click(".fbar button[aria-label^='Livello HSK:']");
  ok(await row(p) && await p.locator(".fbp label").count() >= 2, "Barra (computer): una riga, menu HSK aperto");
  await snap(p, "10-computer-home-menu-hsk");
  await p.click(".fbp input[data-v='1']"); await p.click(".fbp button:has-text('Chiudi')");
  await p.click("button:has-text('Inizia ripasso')"); await p.waitForSelector("#card");
  await snap(p, "11-computer-ripasso-classico");
  await p.evaluate(() => { REV = 0; frOpen() }); await p.waitForSelector("#card.inf");
  await p.click(".fbar button[aria-label^='Modalità di selezione']");
  ok(await row(p), "Ripasso infinito (computer): barra su una riga con la modalità");
  await snap(p, "12-computer-infinito-modalita");
  await p.evaluate(() => go("wr")); await p.waitForSelector(".fbar");
  await p.click(".fbar button[aria-label^='Stato di apprendimento:']");
  await snap(p, "13-computer-scrittura-menu-stato");
  await p.evaluate(() => go("stats")); await p.waitForSelector(".stk"); await p.click(`.stk[onclick="dlOpen('tot')"]`); await p.waitForSelector("text=← Statistiche");
  ok(await row(p) && await p.locator("main .item").count() == 6, "Statistiche (computer): filtro HSK 1 → 6 vocaboli");
  await snap(p, "14-computer-statistiche");
  await p.close();
}
/* «Salta per ora» (ripasso classico, scrittura obbligatoria, Ripasso infinito, Scrittura: parole e frasi), casella «saltate per ora»
   nelle Statistiche e «Richiedi il pinyin negli esercizi di produzione». Screenshot in docs/screenshots/ripasso-filtri/ (dal 15) */
function skSeed(now, set) {
  const d = rfSeed(now); d.schemaVersion = 23; Object.assign(d.set, { skills: ["recognition", "listening"], newPerDay: 0 }, set);
  d.srs["s3:listening"] = { reps: 3, lapses: 0, S: 4, D: 5, due: now - 6e4, last: now - 4 * DAY, first: now - 20 * DAY, lg: 3, cons: 0, eerr: 0 };
  return d;
}
const SKTXT = "TITOLO: Prova\nTESTO:\n1. 我喝水。\n2. 你好。\nPINYIN:\n1. wǒ hē shuǐ.\n2. nǐ hǎo.\nTRADUZIONE:\n1. bevo acqua\n2. ciao";
async function blockSkip(b) {
  fs.mkdirSync(RFS, { recursive: true });
  const snap = async (p, n, full) => { await p.evaluate(() => { const t = document.getElementById("toast"); if (t) t.style.display = "none" }); return p.screenshot({ path: path.join(RFS, n + ".png"), fullPage: !!full }) };
  const top = p => p.evaluate(() => { scrollTo(0, 0); $("main").scrollTop = 0 });
  const q = p => p.evaluate(() => queue().map(x => x.c.id + ":" + x.sk));
  let p = await open(b, skSeed(Date.now()), { dpr: 2 });
  /* 1. ripasso classico */
  await p.click("button:has-text('Inizia ripasso')"); await p.waitForSelector("#card");
  const k1 = await p.evaluate(() => cur.id + ":" + CURSK), srs0 = await p.evaluate(() => JSON.stringify(D.srs));
  ok(await p.locator(".acts button:has-text('Salta per ora')").count() == 1, "Ripasso classico: pulsante «Salta per ora»");
  await p.click(".acts button:has-text('Salta per ora')"); await p.waitForTimeout(150);
  ok(await p.locator("#toast").innerText().then(t => /torna domani/.test(t)) && await p.evaluate(() => cur.id + ":" + CURSK) != k1 && !(await q(p)).includes(k1), "Ripasso classico: carta saltata, avviso «torna domani», non è più nella sessione");
  ok(await p.evaluate(() => JSON.stringify(D.srs)) == srs0 && await p.evaluate(() => D.log.filter(l => l.k == "p").length) == 1, "Ripasso classico: FSRS invariato, un evento «saltata» nel registro");
  await snap(p, "15-telefono-salta-ripasso-classico");
  await p.evaluate(() => stFlush()); await p.reload(); await p.waitForSelector("main"); await p.waitForTimeout(300);
  ok(!(await q(p)).includes(k1), "Ripasso classico: dopo un riavvio la carta saltata resta fuori fino a domani");
  /* 2. Ripasso infinito */
  await p.evaluate(() => frOpen()); await p.waitForSelector("#card.inf");
  const k2 = await p.evaluate(() => infKey(FRF.cur));
  await p.click(".acts button:has-text('Salta per ora')"); await p.waitForTimeout(100);
  const seen = new Set(); for (let i = 0; i < 12; i++) { seen.add(await p.evaluate(() => infKey(FRF.cur))); await p.click(".rate .g3"); await p.waitForTimeout(30) }
  ok(!seen.has(k2) && await p.evaluate(() => D.log.at(-13).x) == "infinito", "Ripasso infinito: la carta saltata non torna nel mazzo");
  await top(p); await snap(p, "16-telefono-salta-infinito");
  /* 3. Scrittura: esercizio toni sulle parole e frasi */
  await p.evaluate(() => { setVal("wrPanel", true); go("wr") }); await p.waitForSelector("text=Esercizio toni sulle parole");
  await p.click("button:has-text('Esercizio toni sulle parole')"); await p.waitForSelector(".tnw");
  const w1 = await p.evaluate(() => TN.items[0].id);
  await p.click(".tnw button:has-text('Salta per ora')"); await p.waitForTimeout(100);
  ok(await p.evaluate(() => TN.i == 1 || TN.end) && !(await p.evaluate(() => wrPick().map(x => x.c.id))).includes(w1), "Scrittura: parola saltata nell'esercizio toni, fuori dalle parole da esercitare fino a domani");
  await snap(p, "17-telefono-salta-scrittura-parole");
  await p.evaluate(t => { TN = null; wxStart(t, "py") }, SKTXT.replace(/\\n/g, "\n")); await p.waitForSelector("text=frase 1 di 2");
  await p.click("button:has-text('Salta per ora')"); await p.waitForSelector("text=frase 2 di 2");
  await p.evaluate(() => { PAD.kb = 1; PAD.txt = "你好"; PAD.res = [{ ch: "你好", typed: "你好", v: "ok" }] });
  await p.click("button:has-text('Vai al confronto')"); await p.waitForTimeout(150);
  if (await p.locator(".tnw").count()) { await p.click("button:has-text('Vai al confronto')"); await p.waitForTimeout(150) }
  ok(await p.locator("text=⏭ saltata").count() == 1 && await p.locator("text=Saltate: 1").count() == 1, "Scrittura: frase saltata segnata nel confronto, fuori dal punteggio");
  await top(p); await snap(p, "18-telefono-salta-scrittura-frase");
  /* 4. scrittura obbligatoria */
  await p.evaluate(() => { WX = null; setVal("rvWrite", true); go("home"); REV = 1; render() }); await p.waitForSelector("#card .rvp");
  await p.click(".acts button:has-text('Salta per ora')"); await p.waitForTimeout(100);
  ok(await p.evaluate(() => D.log.filter(l => l.k == "p").at(-1).x) == "obbligatoria", "Scrittura obbligatoria: «Salta per ora» registrato come obbligatoria");
  await top(p); await snap(p, "19-telefono-salta-scrittura-obbligatoria");
  /* 5. Statistiche: casella e elenco con le date */
  await p.evaluate(() => { REV = 0; go("stats") }); await p.waitForSelector(".stk");
  const n = await p.evaluate(() => new Set(D.log.filter(l => l.k == "p" && D.cards.some(c => c.id == l.id)).map(l => l.id)).size);
  ok(await p.locator(`.stk[onclick="dlOpen('sa')"]`).innerText().then(t => t.startsWith(String(n))) && await p.locator("text=risposte nel periodo").innerText().then(t => !/NaN/.test(t)), "Statistiche: casella «saltate per ora» = " + n + " parole, nessun NaN nel tempo");
  await p.click(`.stk[onclick="dlOpen('sa')"]`); await p.waitForSelector("text=← Statistiche");
  ok(await p.locator("main .item").count() == n && await p.locator("main .item small.mu").count() == n, "Statistiche: elenco delle parole saltate con la data");
  await snap(p, "20-telefono-statistiche-saltate");
  /* 6. pinyin richiesto: impostazione e carta Ascolto */
  await p.evaluate(() => { go("set"); document.querySelector("details[data-sec=rip]").open = true }); await p.waitForTimeout(200);
  const row = p.locator(".srow:has-text('Richiedi il pinyin negli esercizi di produzione')");
  ok(await row.count() == 1 && await p.evaluate(() => !D.set.pyReq && D.set.pyReqT.join() == "listening,pinyin"), "Impostazioni: «Richiedi il pinyin» spento, tutti i tipi insieme di default");
  await row.scrollIntoViewIfNeeded(); await snap(p, "21-telefono-impostazione-pinyin");
  await p.close();
  p = await open(b, skSeed(Date.now(), { pyReq: true }), { dpr: 2 });
  await p.click("button:has-text('Inizia ripasso')"); await p.waitForSelector("#card");
  for (let i = 0; i < 4 && await p.evaluate(() => CURSK) != "listening"; i++) { await p.click(".acts button:has-text('Salta per ora')"); await p.waitForTimeout(80) }
  ok(await p.evaluate(() => CURSK == "listening" && !!TN && TN.step == "ch" && TN.lock == "lettere") && await p.locator(".rvsw:has-text('pinyin richiesto')").count() == 1, "Pinyin richiesto: carta Ascolto con il pannello aperto da solo, prima il carattere");
  await top(p); await snap(p, "22-telefono-ascolto-pinyin-richiesto-carattere");
  await p.click(".rvp button:has-text('Tastiera')"); await p.fill("#padtxt", "水"); await p.click(".rvp button:has-text('Verifica')"); await p.waitForSelector("#tnin");
  ok(await p.evaluate(() => tnM()) == "lettere", "Pinyin richiesto: poi lettere del pinyin e toni");
  await p.fill("#tnin", "shui"); await p.waitForTimeout(100);
  await top(p); await snap(p, "23-telefono-ascolto-pinyin-lettere");
  await p.close();
  /* computer scuro */
  p = await open(b, skSeed(Date.now(), { pyReq: true }), { viewport: { width: 1280, height: 800 }, scheme: "dark" });
  await p.click("button:has-text('Inizia ripasso')"); await p.waitForSelector("#card");
  for (let i = 0; i < 4 && await p.evaluate(() => CURSK) != "listening"; i++) { await p.click(".acts button:has-text('Salta per ora')"); await p.waitForTimeout(80) }
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && CURSK == "listening" && !!TN), "Computer: carta Ascolto con il pannello, nessuno scorrimento orizzontale");
  await snap(p, "24-computer-ascolto-pinyin-richiesto");
  await p.evaluate(() => { REV = 0; go("stats") }); await p.waitForSelector(".stk"); await p.click(`.stk[onclick="dlOpen('sa')"]`); await p.waitForSelector("text=← Statistiche");
  await snap(p, "25-computer-statistiche-saltate");
  await p.close();
}
(async () => {
  const b = await chromium.launch();
  const only = process.argv[2];
  process.on("unhandledRejection", e => { console.log(checks.join("\n")); console.log(errs.join("\n")); console.log(e.message.split("\n")[0]); process.exit(1) });
  for (const [k, f] of Object.entries({ E: blockDup, N: blockBack, C: blockCat, U: blockSnd, A: blockA, F: blockF, G: blockG, H: blockH, I: blockI, J: blockJ, B: blockB, D: blockD, K: blockImg, S: shotsImg, W: blockImgSW, Z: blockZ, Y: blockHsk, T: blockTxt, P: blockIh, Q: blockT2, R: blockInf, M: blockPad, X: blockScr, V: blockScr2, O: blockToni, L: blockScrToni, b: blockRipToni, i: blockIdb, s: blockStatPan, f: blockFlt, k: blockSkip })) if (!only || only.includes(k)) await f(b);
  ok(errs.length == 0, "console senza errori" + (errs.length ? ":\n" + errs.join("\n") : ""));
  console.log(checks.join("\n"));
  await b.close();
})();
