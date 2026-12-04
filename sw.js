/* Service worker di Hanzi SRS.
   La versione arriva dall'indirizzo di registrazione (sw.js?v=APP_VERSION): ogni versione ha la sua cache.
   index.html: rete prima, cache come ripiego. Librerie in vendor/, icone e manifest: cache prima. */
const V = new URL(self.location).searchParams.get("v") || "0", CACHE = "hanzisrs-" + V;
const CORE = ["./", "index.html", "manifest.json", "icon.svg", "icon-192.png", "icon-512.png",
  "vendor/ts-fsrs.umd.js", "vendor/supabase.js", "vendor/xlsx.full.min.js", "vendor/pinyin-pro.js", "vendor/cedict-words.js"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("hanzisrs-") && k != CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method != "GET" || u.origin != self.location.origin) return;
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
