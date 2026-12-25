// Tests de la logique de la refonte (src/refonte) — lancer : node --test tests/refonte.test.mjs
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const stockage = () => { const m = new globalThis.Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() }; };
globalThis.localStorage = stockage(); globalThis.sessionStorage = stockage();
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

const DP = await import("../src/refonte/dernierePartie.js");
const DJ = await import("../src/refonte/defisJour.js");
const DE = await import("../src/refonte/destination.js");
const HI = await import("../src/refonte/historique.js");

test("Rejouer : les réglages sont repris tels quels, sans aucun score", () => {
  DP.retenirX01({ mode: 501, manches: 3, doubleOut: false, noms: ["Lou", "Max"], score: 40 }, "j1");
  const p = DP.lireDernierePartie("j1");
  assert.deepEqual(p, { jeu: "x01", mode: "501", manches: 3, doubleOut: false, noms: ["Lou", "Max"], v: 1, joueurId: "j1" });
  assert.equal(DP.libellePartie(p), "501 · Simple out"); assert.equal(DP.pageRejouer(p), "scoreur-rejouer");
});
test("Rejouer : la partie d'un autre compte n'est pas proposée", () => {
  DP.retenirCapital(["Lou"], "j1");
  assert.equal(DP.lireDernierePartie("j2"), null); assert.equal(DP.lireDernierePartie(null), null); assert.ok(DP.lireDernierePartie("j1"));
});
test("Rejouer : une configuration abîmée est refusée", () => {
  const bon = { v: 1, jeu: "x01", mode: "301", manches: 1, doubleOut: true, noms: ["a", "b"] };
  assert.ok(DP.validerPartie(bon));
  for (const faux of [null, 3, {}, { ...bon, v: 2 }, { ...bon, mode: "701" }, { ...bon, manches: 0 }, { ...bon, manches: "2" }, { ...bon, doubleOut: 1 }, { ...bon, noms: ["a"] }, { ...bon, noms: [1, 2] }, { ...bon, jeu: "duel" }])
    assert.equal(DP.validerPartie(faux), null);
  localStorage.setItem("dp_derniere_partie", "{"); assert.equal(DP.lireDernierePartie(null), null);
});
test("Rejouer : Cricket ne garde pas les photos", () => {
  DP.retenirCricket({ points: true, cutThroat: false, format: "firstTo", sets: 1, legs: 3, random: false, joueurs: [{ id: 1, pseudo: "A", photo: "x".repeat(9999) }, { id: 2, pseudo: "B" }] }, null);
  assert.ok(localStorage.getItem("dp_derniere_partie").length < 400); assert.equal(DP.libellePartie(DP.lireDernierePartie(null)), "Cricket · 2 joueurs");
});

test("défis du jour : le Finish suit l'heure UTC, le Scoreur l'heure du téléphone", () => {
  const d = new Date(2026, 11, 25, 0, 30);
  assert.equal(DJ.jourFinish(d), d.toISOString().slice(0, 10)); assert.equal(DJ.jourScoreur(d), "2026-12-25");
});
test("défis du jour : une tentative abandonnée compte, une panne ne donne pas 0/2", async () => {
  const lire = async (q) => (q.startsWith("chrono_finish") ? [{ statut: "abandonne", temps_ms: 0 }] : []);
  const mes = await DJ.lireMesDefis(lire, "j1"); assert.equal(DJ.nbFaits(mes), 1);
  await assert.rejects(DJ.lireMesDefis(async () => null, "j1")); await assert.rejects(DJ.lireMesDefis(async () => { throw new Error("réseau"); }, "j1"));
});
test("défis du jour : pluriel et temps", () => {
  assert.equal(DJ.texteRestants(0), "2 défis à relever"); assert.equal(DJ.texteRestants(1), "1 défi à relever"); assert.equal(DJ.texteRestants(2), "Tous relevés aujourd'hui");
  assert.equal(DJ.texteTemps(25140), "25,1 s"); assert.equal(DJ.texteTemps(65040), "1 min 05,0 s"); assert.equal(DJ.texteTemps(0), "—"); assert.equal(DJ.texteTemps(null), "—");
});

test("destination : reprise après connexion, jamais une page de connexion, oubliée après 30 min", () => {
  DE.retenirDestination("defi"); assert.equal(DE.lireDestination(), "defi");
  DE.retenirDestination("connexion"); assert.equal(DE.lireDestination(), "defi");
  sessionStorage.setItem("dp_apres_connexion", JSON.stringify({ page: "defi", ts: Date.now() - 31 * 60e3 })); assert.equal(DE.lireDestination(), null);
  assert.ok(DE.pageReservee("defi")); assert.ok(DE.pageReservee("scoreur-duel-12")); assert.ok(!DE.pageReservee("scoreur-501")); assert.ok(!DE.pageReservee("cricket"));
});

test("historique : revenir sur ses pas dépile, un onglet remplace, « Retour » saute les jeux finis", () => {
  assert.deepEqual(HI.empiler(["home", "jeux"], "cricket"), ["home", "jeux", "cricket"]);
  assert.deepEqual(HI.empiler(["home", "jeux", "cricket"], "jeux"), ["home", "jeux"]);
  assert.deepEqual(HI.empiler(["home"], "home"), ["home"]);
  assert.deepEqual(HI.remplacer(["home", "jeux"], "jeux-sans"), ["home", "jeux-sans"]);
  assert.deepEqual(HI.reculer(["home", "jeux", "cricket", "defi"], (p) => p === "cricket"), ["home", "jeux"]);
  assert.deepEqual(HI.reculer(["home"], () => false), ["home"]);
  assert.equal(HI.empiler(Array.from({ length: 80 }, (_, i) => "p" + i), "x").length, 60);
});
