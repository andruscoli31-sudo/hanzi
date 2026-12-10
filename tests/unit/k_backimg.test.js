/* Immagini automatiche (Wikimedia Commons): retro, approfondimento, scheda, precaricamento, sincronizzazione */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, data, st, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 3, 10);

/* Risposta finta di Commons: elenco di file {src, w, h, mime, a, l} */
const page = (files, more) => JSON.stringify({
  ...(more ? { continue: { gsroffset: 10 } } : {}),
  query: { pages: Object.fromEntries(files.map((f, i) => [i + 1, { index: i + 1, imageinfo: [{
    url: f.url || f.src, thumburl: f.src, mime: f.mime || "image/jpeg", width: f.w ?? 800, height: f.h ?? 600, descriptionurl: "https://commons.wikimedia.org/wiki/File:" + i,
    extmetadata: { Artist: { value: f.a || "<a href='x'>Mario Rossi</a>" }, LicenseShortName: { value: f.l || "CC BY-SA 4.0" } } }] }])) }
});
/* fetch finto: per ogni query e offset la pagina indicata; registra le richieste */
function fakeFetch(app, table) {
  app.ctx.__table = table; app.ctx.__req = [];
  app.run(`fetch=async u=>{const q=new Map(u.split("?")[1].split("&").map(s=>s.split("=").map(decodeURIComponent))),k=q.get("gsrsearch").replace(" filetype:bitmap","")+"@"+q.get("gsroffset");__req.push(k);
    const v=__table[k];if(v===undefined)return{ok:true,json:async()=>({})};if(v==="err")throw new Error("offline");if(v===500)return{ok:false,status:500};return{ok:true,json:async()=>JSON.parse(v)}}`);
}

test("query: cinese + prima parola italiana; le parole scritte a mano hanno la precedenza", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto (animale); felino" }), card({ id: "k2", zh: "猫", it: "gatto", imgQuery: "gatto nero" })]) });
  assert.equal(app.run("imgQueryOf(D.cards[0])"), "猫 gatto");
  assert.equal(app.run("imgQueryOf(D.cards[1])"), "gatto nero");
});

test("ricerca: SVG e file troppo piccoli scartati, autore e licenza salvati", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto" })]) });
  fakeFetch(app, { "猫 gatto@0": page([{ src: "https://u/a.svg.png", url: "https://u/a.svg" }, { src: "https://u/b.png", mime: "image/svg+xml" }, { src: "https://u/piccola.jpg", w: 120, h: 90 }, { src: "https://u/cat.jpg" }]) });
  assert.equal(await app.run("resolveCardBackImg(D.cards[0])"), "https://u/cat.jpg");
  const c = app.run("D.cards[0]");
  assert.equal(c.autoImg, "https://u/cat.jpg");
  assert.deepEqual(JSON.parse(JSON.stringify(c.imgMeta["https://u/cat.jpg"])), { a: "Mario Rossi", l: "CC BY-SA 4.0", d: "https://commons.wikimedia.org/wiki/File:3" });
  assert.equal(c.zh, "猫");
  const back = app.run('cardFace(D.cards[0],"recognition",true)');
  assert.match(back, /<figcaption>Mario Rossi · CC BY-SA 4\.0 · <a href="https:\/\/commons/);
});

test("ricerca: senza risultati con cinese + italiano si prova il solo cinese", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto" })]) });
  fakeFetch(app, { "猫 gatto@0": page([]), "猫@0": page([{ src: "https://u/solo.jpg" }]) });
  assert.equal(await app.run("resolveCardBackImg(D.cards[0])"), "https://u/solo.jpg");
  assert.deepEqual(app.ctx.__req, ["猫 gatto@0", "猫@0"]);
  assert.equal(app.run("D.cards[0]._imgOff"), 3);
});

test("retro: immagine automatica con Cambia, Tieni e Togli; il fronte non la mostra", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", py: "māo", it: "gatto", autoImg: "https://upload.example/cat.jpg" })]) });
  const back = app.run('cardFace(D.cards[0],"recognition",true)');
  assert.match(back, /src="https:\/\/upload\.example\/cat\.jpg"/);
  assert.match(back, /Cambia<\/button>.*Tieni<\/button>.*Togli<\/button>/);
  assert.doesNotMatch(app.run('cardFace(D.cards[0],"recognition",false)'), /upload\.example/);
});

test("Cambia: salta gli URL scartati, scarta quello attuale, non gira la carta", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto", autoImg: "https://u/1.jpg", _imgOff: 0, imgBlock: ["https://u/2.jpg"] })]) });
  fakeFetch(app, { "猫 gatto@0": page([{ src: "https://u/1.jpg" }, { src: "https://u/2.jpg" }, { src: "https://u/3.jpg" }]) });
  app.run("flip=1");
  await app.run("cycleBackImg('k1')");
  const c = app.run("D.cards[0]");
  assert.equal(c.autoImg, "https://u/3.jpg");
  assert.deepEqual([...c.imgBlock], ["https://u/2.jpg", "https://u/1.jpg"]);
  assert.equal(app.run("flip"), 1);
});

test("Cambia: finiti i risultati resta l'immagine attuale e compare un messaggio", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto", autoImg: "https://u/1.jpg" })]) });
  fakeFetch(app, { "猫 gatto@0": page([{ src: "https://u/1.jpg" }]), "猫@0": page([{ src: "https://u/1.jpg" }]) });
  await app.run("cycleBackImg('k1')");
  assert.equal(app.run("D.cards[0].autoImg"), "https://u/1.jpg");
  assert.equal(app.run("D.cards[0].imgBlock"), undefined);
  assert.match(app.run('document.querySelector("#toast").textContent'), /Non ci sono altre immagini/);
});

test("Cambia: pulsante disattivato durante la ricerca", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto", autoImg: "https://u/1.jpg" })]) });
  app.run("let __go;const __gate=new Promise(r=>__go=r);fetch=async()=>{await __gate;return{ok:true,json:async()=>({})}}");
  const btn = { disabled: false }; app.ctx.__btn = btn;
  const p = app.run("cycleBackImg('k1',__btn)");
  assert.equal(btn.disabled, true);
  assert.match(app.run('cardFace(D.cards[0],"recognition",true)'), /disabled onpointerdown[^>]*cycleBackImg/);
  app.run("__go()"); await p;
});

test("Tieni: l'immagine diventa preferita; se non si carica si ricade su quella automatica", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto", autoImg: "https://u/1.jpg", imgMeta: { "https://u/1.jpg": { a: "A", l: "CC0", d: "" } } })]) });
  app.run("imgKeep('k1')");
  assert.equal(app.run("D.cards[0].imgPref"), "https://u/1.jpg");
  fakeFetch(app, { "猫 gatto@0": page([{ src: "https://u/1.jpg" }, { src: "https://u/2.jpg" }]) });
  /* un'altra immagine automatica, ma la preferita resta quella mostrata, con la ricaduta pronta */
  app.run("D.cards[0].autoImg='https://u/2.jpg'");
  const back = app.run('cardFace(D.cards[0],"recognition",true)');
  assert.match(back, /src="https:\/\/u\/1\.jpg" alt="" data-alt="https:\/\/u\/2\.jpg"/);
  assert.match(back, /aria-pressed=true/);
  /* errore di caricamento: si mostra la ricaduta, la preferenza resta */
  const img = { dataset: { alt: "https://u/2.jpg", altcap: "" }, src: "https://u/1.jpg", style: {}, removeAttribute(k) { delete this.dataset.alt }, parentNode: { querySelector: () => null } };
  app.ctx.__img = img; app.run("imgFail(__img)");
  assert.equal(img.src, "https://u/2.jpg");
  assert.equal(app.run("D.cards[0].imgPref"), "https://u/1.jpg");
});

test("Togli: nessuna immagine automatica e nessuna nuova ricerca", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto", autoImg: "https://u/1.jpg" })]) });
  app.run("imgDrop('k1')");
  const c = app.run("D.cards[0]");
  assert.equal(c.autoImg, undefined); assert.equal(c.imgNoMatch, 1); assert.deepEqual([...c.imgBlock], ["https://u/1.jpg"]);
  fakeFetch(app, {});
  assert.equal(await app.run("resolveCardBackImg(D.cards[0])"), null);
  assert.equal(app.ctx.__req.length, 0);
});

test("immagine caricata a mano: ha la precedenza, nessun pulsante", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto", img: "data:image/png;base64,AAAA", autoImg: "https://upload.example/cat.jpg", imgPref: "https://upload.example/cat.jpg" })]) });
  const back = app.run('cardFace(D.cards[0],"recognition",true)');
  assert.match(back, /data:image\/png;base64,AAAA/);
  assert.doesNotMatch(back, /Cambia|upload\.example/);
});

test("errore di rete o del server: nessun imgNoMatch, si riprova alla prossima apertura", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto" }), card({ id: "k2", zh: "狗", it: "cane" })]) });
  fakeFetch(app, { "猫 gatto@0": "err", "狗 cane@0": 500 });
  await assert.rejects(app.run("resolveCardBackImg(D.cards[0])"));
  await assert.rejects(app.run("resolveCardBackImg(D.cards[1])"));
  for (const i of [0, 1]) { assert.equal(app.run(`D.cards[${i}].imgNoMatch`), undefined); assert.equal(app.run(`D.cards[${i}].autoImg`), undefined) }
  fakeFetch(app, { "猫 gatto@0": page([{ src: "https://u/cat.jpg" }]) });
  assert.equal(await app.run("resolveCardBackImg(D.cards[0])"), "https://u/cat.jpg");
});

test("nessun risultato: imgNoMatch, e nessuna nuova richiesta alla prossima apertura", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto" })]) });
  fakeFetch(app, { "猫 gatto@0": page([]), "猫@0": page([]) });
  assert.equal(await app.run("resolveCardBackImg(D.cards[0])"), null);
  assert.equal(app.run("D.cards[0].imgNoMatch"), 1);
  await app.run("resolveCardBackImg(D.cards[0])");
  assert.equal(app.ctx.__req.length, 2);
});

test("pulsanti delle immagini piccoli e in secondo piano: 28 px, testo 12 px, icona 14 px, solo variabili di colore", () => {
  const css = require("fs").readFileSync(require("path").join(require("../harness").ROOT, "index.html"), "utf8");
  const rule = sel => (css.match(new RegExp(sel.replace(/[.[\]=]/g, "\\$&") + "\\{([^}]*)\\}")) || [])[1] || "";
  const b = rule(".imgt button");
  assert.match(b, /min-height:28px/); assert.match(b, /height:28px/); assert.match(b, /font-size:12px/); assert.match(b, /color:var\(--mu\)/);
  assert.match(rule(".imgt svg.ic"), /width:14px;height:14px/);
  for (const s of [".imgb", ".imgb figcaption", ".imgt", ".imgt button", ".imgt button[aria-pressed=true]"]) assert.doesNotMatch(rule(s), /#[0-9a-f]{3,6}|rgb/i, s);
});

test("approfondimento: immagine sotto la parola grande, miniature con segnaposto nella lista", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto", autoImg: "https://u/cat.jpg", imgMeta: { "https://u/cat.jpg": { a: "Mario", l: "CC0", d: "" } } })], {}, { sents: [{ id: "s1", zh: "我的猫很好。", py: "", it: "" }] }) });
  app.run("dpOpen('猫')");
  const big = app.run('$("#dpbig").innerHTML'), list = app.run('$("#dplist").innerHTML');
  assert.match(big, /class=zh[^>]*>猫<\/div><figure class=imgb><img src="https:\/\/u\/cat\.jpg"/);
  assert.match(big, /Mario · CC0/);
  assert.doesNotMatch(big, /Cambia/);
  assert.match(list, /<img class=thumb src="https:\/\/u\/cat\.jpg"/);
  assert.match(list, /<span class=thumb aria-hidden=true>我<\/span>/);
});

test("scheda parola: stessa immagine, stessa attribuzione, stessi pulsanti", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto", autoImg: "https://u/cat.jpg", imgMeta: { "https://u/cat.jpg": { a: "Mario", l: "CC0", d: "" } } })]) });
  app.run("sheetOpen('k1')");
  const html = app.run('$("#shb").innerHTML');
  assert.ok(html.includes(app.run('imgBox(D.cards[0],true)')));
  assert.match(html, /Mario · CC0/);
});

test("impostazioni: dati vecchi senza le voci immagini prendono i valori consigliati, le altre restano", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1" })], {}, { schemaVersion: 10, set: { newPerDay: 7, theme: "dark", ro: { max: 9 } } }) });
  assert.equal(app.run("D.set.imgOffline"), 10);
  assert.equal(app.run("D.set.imgAuto"), 1);
  assert.equal(app.run("D.set.newPerDay"), 7); assert.equal(app.run("D.set.theme"), "dark"); assert.equal(app.run("D.set.ro.max"), 9);
  assert.equal(app.run("D.schemaVersion"), 10);
  const x = app.run('SE("imgOffline")');
  assert.deepEqual([x.min, x.max, x.step, x.def, x.t], [5, 30, 5, 10, "range"]);
  assert.equal(app.run('setValid(SE("imgOffline"),17)'), 15);
  assert.equal(app.run('setValid(SE("imgOffline"),99)'), 30);
  assert.match(app.run('setRow(SE("imgOffline"))'), /Più immagini restano pronte offline, ma occupano più spazio e più dati sulla prima sincronizzazione\./);
});

test("immagini automatiche spente: niente immagine automatica, niente ricerca; quella caricata a mano resta", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto", autoImg: "https://u/cat.jpg" }), card({ id: "k2", zh: "狗", it: "cane" }), card({ id: "k3", img: "data:image/png;base64,AAAA" })], {}, { set: { imgAuto: 0 } }) });
  fakeFetch(app, {});
  assert.doesNotMatch(app.run('cardFace(D.cards[0],"recognition",true)'), /figure/);
  assert.equal(await app.run("resolveCardBackImg(D.cards[1])"), null);
  app.run("imgEnsure(D.cards[1])");
  assert.equal(app.ctx.__req.length, 0);
  assert.match(app.run('cardFace(D.cards[2],"recognition",true)'), /data:image\/png;base64,AAAA/);
  assert.equal(app.run("D.cards[0].autoImg"), "https://u/cat.jpg");
});

/* Precaricamento: 15 carte in coda, cache e rete finte */
function prefApp(set = {}, nav = {}) {
  const cards = [], srs = {};
  for (let i = 0; i < 15; i++) { const id = "p" + i; cards.push(card({ id, zh: "字" + i, it: "w" + i })); srs[id] = st(NOW - 9 * DAY, NOW - 5 * DAY, NOW - (20 - i) * 6e4) }
  const app = makeApp({ now: NOW, data: data(cards, srs, { schemaVersion: 10, set: Object.assign({ skills: ["recognition"] }, set) }) });
  app.ctx.URL = URL; Object.assign(app.ctx.navigator, nav);
  const C = new Map(), S = app.ctx.__S = { adds: [], fetches: 0, active: 0, max: 0 };
  const open = name => { if (!C.has(name)) C.set(name, []); const a = C.get(name); return {
    match: async u => a.includes(typeof u == "string" ? u : u.url) ? {} : undefined,
    add: async req => { S.active++; S.max = Math.max(S.max, S.active); await new Promise(r => setImmediate(r)); S.active--; S.adds.push(req); a.push(req.url) },
    keys: async () => a.map(url => ({ url })),
    delete: async r => { const i = a.indexOf(r.url); if (i >= 0) a.splice(i, 1); return i >= 0 } } };
  app.ctx.caches = { open: async n => open(n), delete: async n => C.delete(n) };
  app.ctx.Request = function (u, o) { this.url = u; this.mode = o && o.mode };
  app.ctx.fetch = async u => { S.fetches++; const q = decodeURIComponent(u.split("gsrsearch=")[1].split("&")[0]).replace(" filetype:bitmap", "");
    return { ok: true, json: async () => JSON.parse(page([{ src: "https://upload.wikimedia.org/" + encodeURIComponent(q) + ".jpg" }])) } };
  return { app, C, S };
}
const firstIds = (app, n) => app.run(`[...new Set(queue().map(x=>x.c.id))].slice(0,${n})`);

test("precaricamento: le immagini delle prossime N carte in coda, al massimo due insieme, in modalità CORS", async () => {
  const { app, C, S } = prefApp({ imgOffline: 5 });
  await app.run("imgPrefetch()");
  assert.equal(S.adds.length, 5);
  assert.ok(S.max <= 2, "download insieme: " + S.max);
  assert.ok(S.adds.every(r => r.mode == "cors"));
  const ids = firstIds(app, 5);
  assert.deepEqual([...C.get("hanzisrs-imgs-v1")].sort(), ids.map(id => app.run(`imgShown(D.cards.find(c=>c.id=="${id}"))`)).sort());
});

test("precaricamento: limite della cache = N × 2; prima via le immagini di carte non più in coda, poi le più vecchie", async () => {
  const { app, C } = prefApp({ imgOffline: 5 });
  const old = Array.from({ length: 12 }, (_, i) => "https://upload.wikimedia.org/vecchia-" + i + ".jpg");
  await app.run("caches.open('hanzisrs-imgs-v1')"); C.set("hanzisrs-imgs-v1", old.slice());
  await app.run("imgPrefetch()");
  const left = C.get("hanzisrs-imgs-v1");
  assert.equal(left.length, 10);
  assert.deepEqual(left.slice(0, 5), old.slice(7));
  /* con la coda cambiata, le immagini delle carte uscite vanno via per prime */
  app.run("D.set.imgOffline=5;D.cards.slice(0,5).forEach(c=>c.arch=true)");
  await app.run("imgPrefetch()");
  const kept = firstIds(app, 5).map(id => app.run(`imgShown(D.cards.find(c=>c.id=="${id}"))`));
  assert.ok(kept.every(Boolean));
  const now2 = C.get("hanzisrs-imgs-v1");
  assert.equal(now2.length, 10);
  assert.ok(kept.every(u => now2.includes(u)));
});

test("precaricamento: si ferma con connessione lenta, offline o poco spazio", async () => {
  for (const nav of [{ connection: { effectiveType: "2g" } }, { connection: { effectiveType: "slow-2g" } }, { onLine: false },
    { storage: { estimate: async () => ({ quota: 2e9, usage: 2e9 - 1e6 }) } }]) {
    const { app, S } = prefApp({}, nav);
    await app.run("imgPrefetch()");
    assert.equal(S.adds.length + S.fetches, 0, JSON.stringify(nav));
  }
  const { app, S } = prefApp({ imgOffline: 5 }, { connection: { effectiveType: "4g" }, storage: { estimate: async () => ({ quota: 2e9, usage: 1e6 }) } });
  await app.run("imgPrefetch()");
  assert.equal(S.adds.length, 5);
});

test("precaricamento: niente con le immagini automatiche spente; Svuota cache immagini toglie solo la cache", async () => {
  const off = prefApp({ imgAuto: 0 });
  await off.app.run("imgPrefetch()");
  assert.equal(off.S.adds.length + off.S.fetches, 0);
  const { app, C } = prefApp({ imgOffline: 5 });
  await app.run("imgPrefetch()");
  const before = JSON.stringify(app.run("D.cards"));
  await app.run("imgClear()");
  assert.ok(!C.has("hanzisrs-imgs-v1"));
  assert.match(app.run('document.querySelector("#toast").textContent'), /Cache immagini svuotata/);
  assert.equal(JSON.stringify(app.run("D.cards")), before);
});

test("sw.js: cache immagini separata, esclusa dalla pulizia, cache prima per upload.wikimedia.org", () => {
  const sw = require("fs").readFileSync(require("path").join(require("../harness").ROOT, "sw.js"), "utf8");
  assert.match(sw, /IMGC = "hanzisrs-imgs-v1"/);
  assert.match(sw, /k != CACHE && k != IMGC/);
  assert.match(sw, /upload\.wikimedia\.org[\s\S]*mode: "cors"/);
  const html = require("fs").readFileSync(require("path").join(require("../harness").ROOT, "index.html"), "utf8");
  assert.match(html, /const IMGC="hanzisrs-imgs-v1"/);
});
