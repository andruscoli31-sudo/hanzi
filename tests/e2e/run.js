/* Test Playwright: apre index.html in Chromium headless, controlla la console e il comportamento.
   Uso: node e2e/run.js  (dalla cartella tests/) */
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs");
const ROOT = path.resolve(__dirname, "../.."), SHOTS = path.join(__dirname, "..", "shots");
fs.mkdirSync(SHOTS, { recursive: true });
const DAY = 864e5;

/* Le librerie da CDN vengono servite dalle copie locali (vendor/ o node_modules dei test) */
const NM = path.join(__dirname, "..", "node_modules");
const LIBS = [[/ts-fsrs/, "ts-fsrs/dist/index.umd.js"], [/seedrandom/, "seedrandom/seedrandom.min.js"]];
async function routeCdn(page) {
  await page.route(/^https?:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)\//, r => {
    const m = LIBS.find(x => x[0].test(r.request().url()));
    if (m) return r.fulfill({ path: path.join(NM, m[1]), contentType: "application/javascript" });
    r.fulfill({ body: "", contentType: "application/javascript" });
  });
  await page.route(/supabase\.co/, r => r.abort());
}
/* Voce cinese finta, così la versione Ascolto è attiva */
const FAKE_VOICE = `(()=>{const s=window.speechSynthesis;if(!s)return;s.getVoices=()=>[{lang:"zh-CN",name:"finta"}];s.speak=()=>{};window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}}})()`;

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

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = [];
  p.on("console", m => { if (m.type() == "error" || m.type() == "warning") errs.push(m.type() + ": " + m.text()) });
  p.on("pageerror", e => errs.push("pageerror: " + e.message));
  await routeCdn(p);
  await p.addInitScript(FAKE_VOICE);
  const now = Date.now();
  await p.addInitScript(d => { if (!localStorage.getItem("hanzisrs.v1")) localStorage.setItem("hanzisrs.v1", d) }, JSON.stringify(seed(now)));
  await p.goto("file://" + path.join(ROOT, "index.html"));
  await p.waitForTimeout(800);
  ok(await p.evaluate(() => fsrsReady()), "FSRS caricato");

  /* Blocco A: le prime 10 carte mostrano più di un tipo di fronte */
  const seen = [];
  for (let i = 0; i < 10; i++) {
    const sk = await p.getAttribute("#card", "data-sk");
    const id = await p.evaluate(() => cur && cur.id);
    seen.push(id + ":" + sk);
    if (i < 4) {
      await p.screenshot({ path: path.join(SHOTS, `a-${i}-${sk}-fronte.png`) });
      await p.keyboard.press("Space");
      await p.screenshot({ path: path.join(SHOTS, `a-${i}-${sk}-retro.png`) });
    }
    await p.keyboard.press("ArrowRight");
    await p.waitForTimeout(50);
  }
  const kinds = new Set(seen.map(x => x.split(":")[1]));
  ok(kinds.size > 1, "prime 10 carte, tipi di fronte: " + [...kinds].join(", "));
  const ids = seen.map(x => x.split(":")[0]);
  ok(ids.every((x, i) => ids.slice(Math.max(0, i - 3), i).indexOf(x) < 0), "stessa parola mai a meno di 4 voci: " + ids.join(" "));
  const log = await p.evaluate(() => D.log.map(l => l.sk));
  ok(log.length == 10, "10 valutazioni registrate");

  /* Tutte le viste si aprono senza errori */
  for (const v of ["home", "ex", "stats", "lib", "set", "dict", "sents"]) { await p.evaluate(v => go(v), v); await p.waitForTimeout(100) }
  await p.evaluate(() => { go("ex"); setCat("quiz") });
  ok(await p.evaluate(() => !!Q), "Quiz raggiungibile da Allenamento");
  await p.screenshot({ path: path.join(SHOTS, "a-quiz.png") });
  await p.evaluate(() => go("set"));
  await p.screenshot({ path: path.join(SHOTS, "a-impostazioni.png"), fullPage: true });

  ok(errs.length == 0, "console senza errori" + (errs.length ? ":\n" + errs.join("\n") : ""));
  console.log(checks.join("\n"));
  await b.close();
})();
