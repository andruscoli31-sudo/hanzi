/* Blocco K: immagine automatica sul retro (Wikimedia Commons) */
const test = require("node:test"), assert = require("node:assert");
const { makeApp, card, data } = require("../harness");
const NOW = Date.UTC(2026, 11, 3, 10);

test("query immagine: cinese + prima parola italiana, senza parentesi", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto (animale); felino" })]) });
  assert.equal(app.run('imgQueryOf(D.cards[0])'), "猫 gatto");
});

test("retro: mostra l'immagine automatica, il fronte mai", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", py: "māo", it: "gatto", autoImg: "https://upload.example/cat.jpg" })]) });
  const back = app.run('cardFace(D.cards[0],"recognition",true)');
  const front = app.run('cardFace(D.cards[0],"recognition",false)');
  assert.match(back, /src="https:\/\/upload\.example\/cat\.jpg"/);
  assert.match(back, /↻ Cambia immagine/);
  assert.doesNotMatch(front, /upload\.example/);
});

test("immagine caricata a mano: ha la precedenza, nessun pulsante ↻", () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto", img: "data:image/png;base64,AAAA", autoImg: "https://upload.example/cat.jpg" })]) });
  const back = app.run('cardFace(D.cards[0],"recognition",true)');
  assert.match(back, /data:image\/png;base64,AAAA/);
  assert.doesNotMatch(back, /Cambia immagine/);
});

test("ricerca: primo risultato valido, SVG scartati, nessun dato perso", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto" })]) });
  app.run(`fetch=async()=>({ok:true,json:async()=>({query:{pages:{
    1:{index:1,imageinfo:[{url:"https://u/x.svg"}]},
    2:{index:2,imageinfo:[{thumburl:"https://u/cat.jpg"}]}}}})})`);
  const src = await app.run('resolveCardBackImg(D.cards[0])');
  assert.equal(src, "https://u/cat.jpg");
  assert.equal(app.run('D.cards[0].autoImg'), "https://u/cat.jpg");
  assert.equal(app.run('D.cards[0].zh'), "猫");
});

test("errore di rete: nessun imgNoMatch, si riprova più tardi", async () => {
  const app = makeApp({ now: NOW, data: data([card({ id: "k1", zh: "猫", it: "gatto" })]) });
  app.run('fetch=async()=>{throw new Error("offline")}');
  await assert.rejects(app.run('resolveCardBackImg(D.cards[0])'));
  assert.equal(app.run('D.cards[0].imgNoMatch'), undefined);
  assert.equal(app.run('D.cards[0].autoImg'), undefined);
});
