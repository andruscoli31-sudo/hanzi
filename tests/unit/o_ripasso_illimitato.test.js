/* Ripasso illimitato: fuori da algoritmo, registro e statistiche */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, st, data, DAY } = require("../harness");
const NOW = Date.UTC(2026, 11, 12, 18), ZH = [{ lang: "zh-CN" }];

test("sfogliare il ripasso illimitato non cambia schede, registro né statistiche", () => {
  const a = card(), b = card(), old = NOW - 3 * DAY, fut = NOW + 5 * DAY;
  const app = makeApp({ now: NOW, voices: ZH, data: data([a, b], { [a.id]: st(old, old, fut) }) });
  const before = app.run("JSON.stringify({srs:D.srs,log:D.log})");
  app.run("frOpen(); render(); frNext(1); frNext(1); frBuild(); render()");
  assert.equal(app.run("JSON.stringify({srs:D.srs,log:D.log})"), before, "nessuna scrittura su D.srs né D.log");
});

test("filtri: categoria e modalità restringono il mazzo; «Tutte» include le quattro versioni", () => {
  const a = card({ cats: ["luoghi"] }), b = card({ cats: ["cibo"] });
  const app = makeApp({ now: NOW, voices: ZH, data: data([a, b], {}) });
  app.run("FRF.cats=['luoghi'];FRF.sk='all';frBuild()");
  assert.equal(app.run("FRF.list.length"), 4, "una parola × quattro versioni");
  app.run("FRF.cats=[];FRF.sk='production';frBuild()");
  assert.equal(app.run("FRF.list.every(x=>x.sk=='production')"), true);
  assert.equal(app.run("FRF.list.length"), 2);
});

test("ripasso programmato invariato: la coda non cambia dopo aver usato il ripasso illimitato", () => {
  const a = card(), old = NOW - 3 * DAY, fut = NOW + 5 * DAY;
  const app = makeApp({ now: NOW, voices: ZH, data: data([a], { [a.id]: st(old, old, fut) }) });
  const q0 = app.run("JSON.stringify(queue().map(x=>x.c.id+'|'+x.sk))");
  app.run("frOpen(); frBuild(); frNext(1); render()");
  assert.equal(app.run("JSON.stringify(queue().map(x=>x.c.id+'|'+x.sk))"), q0);
});
