// Créer un duel : jamais deux fois le même, même quand la réponse se perd. node tests/creer-duel.test.mjs
import assert from "node:assert/strict";
import { C, D, DUEL, JOUR, T, faireBase, reseau, unTelephone } from "./fausse-base.mjs";
import { creerDuel, dejaOuvert, motif } from "../src/duel/creerDuel.js";

let heure = T, n = 0; Date.now = () => heure;
const test = async (nom, f) => { heure = T; await f(); n++; console.log("  ✓", nom); };
const moi = { id: D, pseudo: "Maéva" }, adversaire = { id: C, pseudo: "Thomas" }, neufs = (t) => t.duels.filter((d) => d.id !== DUEL);
const scene = (retouche, panne) => { const t = faireBase((b) => { b.duels[0].statut = "abandonne"; retouche?.(b); }), r = reseau(t); if (panne) r.panne = panne; const tel = unTelephone(t, r.appel); return { t, r, tel, creer: (x) => tel.sur(() => creerDuel({ moi, adversaire, mode: "501", manches: 2, type: "drix", ...x })) }; };
const post = (quand) => { let une = true; return (_n, _c, o) => (une && o.method === "POST" ? ((une = false), quand) : false); };

await test("réponse perdue : le second essai reprend le duel déjà créé, avec les réglages du moment", async () => {
  const { t, creer } = scene(null, post("apres")), depuis = heure;
  await assert.rejects(creer()); assert.equal(neufs(t).length, 1); heure += 20000;
  const r = await creer({ depuis, mode: "301", manches: 3, type: "amical" });
  assert.equal(neufs(t).length, 1); assert.equal(r.duel.id, neufs(t)[0].id); assert.equal(r.page, `scoreur-duel-${r.duel.id}`);
  assert.deepEqual([neufs(t)[0].mode, neufs(t)[0].manches, neufs(t)[0].type], ["301", 3, "amical"]);
});
await test("demande jamais arrivée : le second essai crée le duel", async () => {
  const { t, creer } = scene(null, post("avant")), depuis = heure;
  await assert.rejects(creer()); assert.equal(neufs(t).length, 0); heure += 20000; await creer({ depuis }); assert.equal(neufs(t).length, 1);
});
await test("un second essai ne reprend ni un vieux duel, ni celui de l'autre, ni un duel fini", async () => {
  const autre = (o) => ({ id: `x${o.date}${o.statut}`, statut: "accepte", type: "drix", mode: "501", manches: 1, challenger_id: D, defie_id: C, gagnant_id: null, ...o });
  const { t, creer } = scene((b) => b.duels.push(autre({ date: T - 1 }), autre({ date: T + 1, challenger_id: C, defie_id: D }), autre({ date: T + 2, statut: "termine", gagnant_id: C })));
  heure = T + 5000; const r = await creer({ depuis: T }); assert.ok(r.duel.id.startsWith("auto-")); assert.equal(t.duels.length, 5);
});
await test("Cricket repris au second essai : le duel gardé pour l'écran suivant est le bon", async () => {
  const { t, tel, creer } = scene(null, post("apres")), depuis = heure; await assert.rejects(creer({ mode: "Cricket" }));
  await creer({ depuis, mode: "Cricket" }); const c = JSON.parse(tel.memoire.getItem("dp_cricket_duel")); assert.equal(neufs(t).length, 1); assert.deepEqual([c.duelId, c.challengerDrix, c.defiDrix], [neufs(t)[0].id, 997, 1146]);
});
await test("rivalité de la semaine déjà jouée, par l'un ou par l'autre : rien n'est créé, et on le dit", async () => {
  for (const x of [{ gagnant_id: C }, { gagnant_id: D }, { gagnant_id: C, challenger_id: D, defie_id: C }]) {
    const { t, creer } = scene((b) => Object.assign(b.duels[0], { type: "rivalite", statut: "termine", date: T - 60000, ...x }));
    await assert.rejects(creer({ type: "rivalite" }), (e) => motif(e, "?") === "Votre rivalité de la semaine est déjà jouée."); assert.equal(neufs(t).length, 0);
    await creer(); assert.equal(neufs(t).length, 1, "un match classé reste possible");
  }
});
await test("rivalité d'une autre semaine, contestée, ou contre quelqu'un d'autre : elle se joue", async () => {
  for (const x of [{ date: T - 8 * JOUR }, { statut: "conteste" }, { statut: "annule_admin" }, { challenger_id: "un-autre" }, { type: "drix" }]) {
    const { t, creer } = scene((b) => Object.assign(b.duels[0], { type: "rivalite", statut: "termine", gagnant_id: C, date: T - 60000, ...x })); await creer({ type: "rivalite" }); assert.equal(neufs(t).length, 1, JSON.stringify(x));
  }
});
await test("rivalité illisible (panne) : rien n'est créé", async () => {
  const { t, creer } = scene(null, (_n, c, o) => (o.method !== "POST" && c.startsWith("duels") ? "avant" : false)); await assert.rejects(creer({ type: "rivalite" })); assert.equal(neufs(t).length, 0);
});
await test("un match déjà ouvert se voit des deux côtés", async () => {
  const { t, tel } = scene((b) => { b.duels[0].statut = "accepte"; }); assert.equal(await tel.sur(() => dejaOuvert(C, D)), true); assert.equal(await tel.sur(() => dejaOuvert(D, C)), true); assert.equal(await tel.sur(() => dejaOuvert(D, "un-autre")), false); t.duels[0].statut = "termine"; assert.equal(await tel.sur(() => dejaOuvert(C, D)), false);
});
console.log(`${n} contrôles OK`);
