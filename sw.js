/* Service worker di Hanzi SRS.
   La versione arriva dall'indirizzo di registrazione (sw.js?v=APP_VERSION): ogni versione ha la sua cache.
   index.html: rete prima, cache come ripiego. Librerie in vendor/, icone e manifest: cache prima.
   Immagini di upload.wikimedia.org: cache prima, nella cache IMGC che non dipende dalla versione e non si cancella
   all'attivazione (la riempie e la limita index.html, vedi imgPrefetch). */
const V = new URL(self.location).searchParams.get("v") || "0", CACHE = "hanzisrs-" + V, IMGC = "hanzisrs-imgs-v1";
const CORE = ["./", "index.html", "manifest.json", "icon.svg", "icon-192.png", "icon-512.png",
  "vendor/ts-fsrs.umd.js", "vendor/supabase.js", "vendor/xlsx.full.min.js", "vendor/pinyin-pro.js", "vendor/cedict-words.js", "vendor/hsk30.js", "vendor/hanzi-strokes.js"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("hanzisrs-") && k != CACHE && k != IMGC).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method != "GET") return;
  if (u.hostname == "upload.wikimedia.org") {
    /* richiesta CORS per avere una risposta leggibile (e piccola in cache); se il server non la consente, rete normale senza cache */
    e.respondWith(caches.open(IMGC).then(c => c.match(r.url, { ignoreVary: true }).then(hit => hit || fetch(r.url, { mode: "cors", credentials: "omit" })
      .then(res => { if (res.ok) c.put(r.url, res.clone()); return res }, () => fetch(r)))));
    return;
  }
  if (u.origin != self.location.origin) return;
  if (u.searchParams.has("check")) return; /* controllo aggiornamenti: solo rete */
  if (r.mode == "navigate" || u.pathname.endsWith("/index.html")) {
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put("index.html", cp)); return res })
      .catch(() => caches.match("index.html")));
    return;
  }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => hit || fetch(r).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)) }
    return res;
  })));
});
