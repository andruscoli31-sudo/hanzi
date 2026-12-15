/* Harness Node: esegue lo <script> di index.html in un contesto vm con stub minimi
   di document, localStorage, speechSynthesis e un orologio controllabile. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.resolve(__dirname, "..");
const DAY = 864e5;


function appScript() {
  const h = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  return [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join("\n");
}

function el(tag) {
  const o = {
    tagName: (tag || "div").toUpperCase(), style: { setProperty() {}, removeProperty() {} }, dataset: {}, children: [], innerHTML: "", textContent: "", value: "",
    classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    appendChild(c) { this.children.push(c); return c }, remove() {}, addEventListener() {}, removeEventListener() {},
    querySelector: () => el(), querySelectorAll: () => [], setPointerCapture() {}, focus() {}, select() {}, click() {},
    setAttribute() {}, removeAttribute() {}, getAttribute: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 })
  };
  return o;
}

function makeStorage(init) {
  const s = {};
  const def = (k, v) => Object.defineProperty(s, k, { value: v, enumerable: false, configurable: true });
  def("getItem", k => Object.prototype.hasOwnProperty.call(s, k) ? s[k] : null);
  def("setItem", (k, v) => { s[k] = String(v) });
  def("removeItem", k => { delete s[k] });
  def("clear", () => Object.keys(s).forEach(k => delete s[k]));
  Object.assign(s, init || {});
  return s;
}

/* IndexedDB finto (scritto per questi test): un solo archivio chiave → valore, asincrono con le microtask
   (setTimeout è fermo). db = {data: Map condivisa tra i "riavvii", failPut(k), failOpen} */
function fakeIDB(db) {
  db.data = db.data || new Map();
  const later = f => Promise.resolve().then(f);
  const req = () => ({ onsuccess: null, onerror: null, result: undefined, error: null });
  const tx = () => {
    let n = 0, err = null, done = false;
    const t = { oncomplete: null, onerror: null, onabort: null, error: null };
    const end = () => later(() => later(() => { if (done || n) return; done = true; if (err) { t.error = err; (t.onerror || t.onabort || (() => {}))() } else t.oncomplete && t.oncomplete() }));
    const op = f => { const r = req(); n++; later(() => { try { r.result = f(); r.onsuccess && r.onsuccess() } catch (e) { r.error = err = e; r.onerror && r.onerror() } n--; end() }); return r };
    const st = {
      get: k => op(() => db.data.has(k) ? db.data.get(k) : undefined),
      getAllKeys: () => op(() => [...db.data.keys()]),
      put: (v, k) => op(() => { if (db.failPut && db.failPut(k, v)) throw new Error("QuotaExceededError"); db.data.set(k, v) }),
      delete: k => op(() => { db.data.delete(k) })
    };
    t.objectStore = () => st; end();
    return t;
  };
  return {
    open() {
      const r = req();
      later(() => { if (db.failOpen) { r.error = new Error("open"); return r.onerror && r.onerror() }
        r.result = { transaction: tx, createObjectStore() {} }; if (!db.made) { db.made = 1; r.onupgradeneeded && r.onupgradeneeded() } r.onsuccess && r.onsuccess() });
      return r;
    }
  };
}

/* Crea un'istanza dell'app.
   opts.data: oggetto D da mettere in localStorage; opts.now: timestamp iniziale; opts.voices: voci del dispositivo;
   opts.idb: IndexedDB finto (fakeIDB), senza resta solo localStorage; opts.nav: navigator */
function makeApp(opts = {}) {
  const store = makeStorage(opts.storage);
  if (opts.data) store.setItem("hanzisrs.v1", JSON.stringify(opts.data));
  if (opts.failBackup) { const set = store.setItem; Object.defineProperty(store, "setItem", { value: (k, v) => { if (k.startsWith("hanzisrs.backup-")) throw new Error("QuotaExceeded"); set(k, v) }, enumerable: false }) }
  const cache = {};
  const document = {
    body: el("body"), head: el("head"), documentElement: el("html"),
    querySelector: s => cache[s] || (cache[s] = el()),
    querySelectorAll: () => [], getElementById: id => cache["#" + id] || (cache["#" + id] = el()),
    createElement: t => el(t), addEventListener() {}
  };
  const ctx = {
    console, document, localStorage: store, navigator: opts.nav || {}, URL: { createObjectURL: () => "blob:", revokeObjectURL() {} },
    Blob: function () {}, Image: function () {}, FileReader: function () {},
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    innerHeight: 844, innerWidth: 390, location: { origin: "http://x", pathname: "/" },
    __now: opts.now || Date.UTC(2026, 11, 3, 10), __voices: opts.voices || [],
    SpeechSynthesisUtterance: function (t) { this.text = t }
  };
  ctx.speechSynthesis = { getVoices: () => ctx.__voices, cancel() {}, speak(u) { ctx.__spoken = (ctx.__spoken || []).concat(u.text) } };
  if (opts.idb) ctx.indexedDB = fakeIDB(opts.idb);
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  /* opts.server: Supabase finto condiviso tra più "dispositivi" ({row, fail, writes, session}) */
  if (opts.server) {
    const srv = opts.server, cp = o => o == null ? o : JSON.parse(JSON.stringify(o));
    const client = {
      auth: { getSession: () => Promise.resolve({ data: { session: srv.session || null } }), onAuthStateChange() {}, signOut: () => Promise.resolve({}) },
      from: table => ({
        select: () => table == "user_data"
          ? { eq: () => ({ maybeSingle: () => srv.fail ? Promise.reject(new Error("offline")) : Promise.resolve({ data: cp(srv.row), error: null }) }) }
          /* lexical_items / drafts (opts.server.tables): sola lettura, righe non cancellate */
          : { is: () => srv.fail ? Promise.reject(new Error("offline")) : Promise.resolve({ data: cp((srv.tables || {})[table] || []), error: null }), eq: () => ({ is: () => Promise.resolve({ data: cp((srv.tables || {})[table] || []), error: null }) }) },
        upsert: row => { if (srv.fail) return Promise.resolve({ error: { message: "offline" } }); srv.writes = (srv.writes || 0) + 1; srv.row = cp(row); return Promise.resolve({ error: null }) }
      })
    };
    ctx.supabase = { createClient: () => client };
  }
  vm.createContext(ctx);
  vm.runInContext(`(()=>{const RD=Date;class FD extends RD{constructor(...a){a.length?super(...a):super(globalThis.__now)}static now(){return globalThis.__now}}globalThis.Date=FD})()`, ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "vendor", "ts-fsrs.umd.js"), "utf8"), ctx);
  /* pinyin-pro e la lista di parole CC-CEDICT, come nel browser (opts.noWords: senza lista) */
  vm.runInContext(fs.readFileSync(path.join(ROOT, "vendor", "pinyin-pro.js"), "utf8"), ctx);
  if (!opts.noWords) vm.runInContext(fs.readFileSync(path.join(ROOT, "vendor", "cedict-words.js"), "utf8"), ctx);
  if (opts.noSegmenter) vm.runInContext("Intl.Segmenter=undefined", ctx);
  vm.runInContext(appScript(), ctx, { filename: "index.html" });
  const run = code => vm.runInContext(code, ctx);
  return {
    ctx, store, run, main: () => cache["main"] ? cache["main"].innerHTML : "",
    setNow: t => { ctx.__now = t }, D: () => run("D"),
    /* attende che le promesse in corso (sincronizzazione) finiscano */
    idle: async () => { for (let i = 0; i < 30; i++) await new Promise(r => setImmediate(r)) }
  };
}

/* Carta finta */
let N = 0;
function card(o = {}) {
  N++;
  return Object.assign({ id: "w" + N, src: "esterno", zh: "字" + N, py: "zì", it: "parola " + N, cats: ["HSK 1"], tags: [], img: null, ex: "", exPy: "", exIt: "", added: 1e12 + N }, o);
}
/* Scheda di ripasso già studiata */
function st(first, last, due, o = {}) {
  return Object.assign({ reps: 2, lapses: 0, S: 5, D: 5, due, last, first, lg: 3, cons: 0, eerr: 0 }, o);
}
function data(cards, srs = {}, extra = {}) {
  return Object.assign({ schemaVersion: 5, cards, srs, log: [], sents: [], notes: [], dict: [], set: {} }, extra);
}

module.exports = { makeApp, card, st, data, DAY, ROOT };
