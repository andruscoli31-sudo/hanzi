/* Blocco E: ogni gestore dell'interfaccia richiama funzioni esistenti; niente funzioni mai richiamate; niente chiavi abbandonate */
const test = require("node:test"), assert = require("node:assert");
const fs = require("fs"), path = require("path");
const { makeApp, data, card, ROOT } = require("../harness");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join("\n");
const KW = new Set("if for while switch return typeof function catch new await async void delete".split(" "));
const BUILTIN = new Set("Math JSON String Number Date Object Array Boolean Promise parseInt parseFloat isNaN isFinite encodeURIComponent decodeURIComponent setTimeout clearTimeout alert".split(" "));

test("ogni onclick/onchange/oninput/... richiama una funzione che esiste", () => {
  const app = makeApp({ data: data([card()]) });
  const handlers = [...html.matchAll(/\bon(?:click|change|input|keydown|keyup|pointerdown|dragover|drop|submit|blur|focus)=(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/g)].map(m => m[1] ?? m[2] ?? m[3]);
  assert.ok(handlers.length > 100, "gestori trovati: " + handlers.length);
  const names = new Set();
  for (const h of handlers) {
    const code = h.replace(/\$\{[^}]*\}/g, "0").replace(/&quot;[^&]*&quot;/g, "0").replace(/'[^']*'|"[^"]*"/g, "0");
    for (const m of code.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)) if (!KW.has(m[1]) && !BUILTIN.has(m[1])) names.add(m[1]);
  }
  const missing = [...names].filter(n => app.run("typeof " + n) != "function");
  assert.deepEqual(missing, [], "funzioni inesistenti richiamate dall'interfaccia");
});

test("nessuna funzione definita e mai richiamata", () => {
  const defs = new Set([...js.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)/g)].map(m => m[1])
    .concat([...js.matchAll(/(?:const|let|var|,)\s*([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/g)].map(m => m[1])));
  const src = html.replace(/\.\.\./g, "   ");
  const unused = [...defs].filter(n => (src.match(new RegExp("(?<![\\w$.])" + n.replace(/\$/g, "\\$") + "(?![\\w$])", "g")) || []).length <= 1);
  assert.deepEqual(unused, []);
});

test("nessuna traccia dei sistemi rimossi", () => {
  for (const w of ["D.attempts", "skillSrs", "skillsOn", "reviewOld", "schedCompare", "okConfirm", "apOpen", "dictEditor", "cdn.jsdelivr", "cdnjs"]) assert.ok(!html.includes(w), w);
});

test("ripristino di un backup: chiede conferma e prima salva una copia", async () => {
  const app = makeApp({ data: data([card({ id: "mio" })]) });
  app.run(`askDlg=()=>Promise.resolve(false)`);
  await app.run(`restoreBackup({cards:[{id:"altro",zh:"大",py:"dà",it:"grande",cats:[],tags:[]}]})`);
  assert.equal(app.D().cards[0].id, "mio", "Annulla: niente cambia");
  app.run(`askDlg=()=>Promise.resolve(true)`);
  await app.run(`restoreBackup({cards:[{id:"altro",zh:"大",py:"dà",it:"grande",cats:[],tags:[]}]})`);
  assert.deepEqual(app.D().cards.map(c => c.id), ["altro"]);
  const k = Object.keys(app.store).find(k => k.startsWith("hanzisrs.backup-prima-del-ripristino-"));
  assert.deepEqual(JSON.parse(app.store[k]).cards.map(c => c.id), ["mio"]);
});

test("dati locali illeggibili: copia conservata, non persi in silenzio", () => {
  const app = makeApp({ storage: { "hanzisrs.v1": "{rotto" } });
  const k = Object.keys(app.store).find(k => k.startsWith("hanzisrs.backup-illeggibile-"));
  assert.equal(app.store[k], "{rotto");
});

test("importazione: le righe scartate sono segnalate con il motivo", async () => {
  const app = makeApp({ data: data([]) });
  app.run(`askDlg=(h)=>{globalThis.__seen=h;return Promise.resolve(false)}`);
  await app.run(`dictAdd("学校;xuéxiào;scuola;scuola\\nriga senza cinese;x;y;z\\n老师;lǎoshī;;insegnante")`);
  assert.equal(app.D().dict.length, 2);
  assert.match(app.ctx.__seen, /1 riga non importata/);
  assert.match(app.ctx.__seen, /riga senza cinese/);
});
