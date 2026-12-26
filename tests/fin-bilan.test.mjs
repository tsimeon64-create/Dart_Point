// Ce que montre l'écran de fin (src/duel/bilan.js) : node tests/fin-bilan.test.mjs
import assert from "node:assert/strict";
import { bilanMatch, cartePartie, classer, contestable } from "../src/duel/bilan.js";
let n = 0; const test = (nom, f) => { f(); n++; console.log("  ✓", nom); };

const joueur = (nom, tours, o = {}) => ({ nom, manchesGagnees: 0, tours, flechettes: tours.length * 3, totalPoints: tours.reduce((a, b) => a + b, 0), busts: 0, ...o });
const manche = (w, l, o = {}) => ({ winner: w, loser: l, winner_flech: 18, loser_flech: 15, winner_volees: 6, loser_volees: 5, winner_moy: 83.5, loser_moy: 80, winner_max: 101, loser_max: 80, winner_finish: 101, ...o });
// L'exemple de DUEL.md : Thomas a défié Maéva, elle gagne 1 à 0 sur une sortie à 101.
const MATCH = () => ({ noms: ["Thomas", "Maéva"], gagnantIdx: 1, scores: [0, 1], moyennes: [80, 83.5], premierALaBulle: 1, manches: [manche("Maéva", "Thomas", { winner_dbl: "20" })],
  joueurs: [joueur("Thomas", [80, 80, 80, 80, 80]), joueur("Maéva", [80, 80, 80, 80, 80, 101], { manchesGagnees: 1 })] });
const vu = (s) => [s.moyenne, s.flechettes, s.volees, s.meilleureVolee];

test("juste après le match : moyenne, fléchettes, volées, meilleure volée, dans l'ordre du moteur", () => {
  const b = bilanMatch(MATCH()); assert.deepEqual(b.noms, ["Thomas", "Maéva"]); assert.deepEqual(b.stats.map(vu), [[80, 15, 5, 80], [83.5, 18, 6, 101]]);
});
test("le même match relu en base donne les mêmes chiffres", () => assert.deepEqual(bilanMatch({ ...MATCH(), joueurs: null }).stats.map(vu), [[80, 15, 5, 80], [83.5, 18, 6, 101]]));
test("un vieux match sans détail garde sa moyenne et ne s'invente pas de fléchettes", () => {
  const b = bilanMatch({ ...MATCH(), joueurs: null, manches: [] }); assert.deepEqual(b.stats.map((s) => s.moyenne), [80, 83.5]); assert.ok(b.stats.every((s) => !s.flechettes)); assert.equal(b.sortie, null);
});
test("sortie : points et double ; double inconnu → seulement les points ; bull", () => {
  assert.deepEqual(bilanMatch(MATCH()).sortie, { points: 101, double: "20", derniere: false });
  for (const [d, attendu] of [[null, null], [undefined, null], ["B", "B"]]) { const m = MATCH(); m.manches[0].winner_dbl = d; assert.equal(bilanMatch(m).sortie.double, attendu); }
});
test("sortie d'un match en plusieurs manches : c'est la dernière, et on le dit", () => {
  const m = MATCH(); m.scores = [1, 2]; m.manches = [manche("Thomas", "Maéva", { winner_finish: 170 }), manche("Maéva", "Thomas"), manche("Maéva", "Thomas", { winner_finish: 32, winner_dbl: "16" })]; assert.deepEqual(bilanMatch({ ...m, joueurs: null }).sortie, { points: 32, double: "16", derniere: true });
});
test("deux joueurs du même nom : chacun ses chiffres, le second s'appelle « Alex (2) »", () => {
  const m = MATCH(); m.noms = ["Alex", "Alex"]; m.joueurs.forEach((j) => { j.nom = "Alex"; }); Object.assign(m.manches[0], { winner: "Alex", loser: "Alex" });
  const b = bilanMatch(m); assert.deepEqual(b.noms, ["Alex", "Alex (2)"]); assert.deepEqual(b.stats.map(vu), [[80, 15, 5, 80], [83.5, 18, 6, 101]]); assert.deepEqual([b.manches[0].winner, b.manches[0].loser], ["Alex (2)", "Alex"]);
});
test("un fait vérifiable ou rien", () => {
  assert.equal(bilanMatch(MATCH()).fait, null);
  const f = (scores, gagnantIdx, plus = {}) => bilanMatch({ ...MATCH(), joueurs: null, scores, gagnantIdx, manches: [manche("Maéva", "Thomas", plus)] }).fait;
  assert.match(f([2, 3], 1), /dernière manche/); assert.match(f([0, 2], 1), /Aucune manche concédée/); assert.match(f([0, 2], 1, { winner_180: 2 }), /^2 × 180/); assert.equal(f([1, 3], 1), null);
});
test("trois joueurs ou plus : le vainqueur d'abord, puis les manches, puis la moyenne", () => {
  const s = [{ moyenne: 60 }, { moyenne: 40 }, { moyenne: 55 }, { moyenne: 70 }]; assert.deepEqual(classer(s, [1, 2, 1, 0], 1), [1, 0, 2, 3]); assert.deepEqual(classer(s, [0, 0, 1, 0], 2), [2, 3, 0, 1]);
});
test("contester : un match classé, 24 h, ni Cricket ni amical, pas déjà accepté", () => {
  const T = 1e12, r = (o) => contestable({ type: "drix", mode: "501", date: T - 3600e3, conteste: false, ...o }, T);
  assert.equal(r(), true); assert.equal(r({ type: "rivalite" }), true); assert.equal(r({ type: "amical" }), false); assert.equal(r({ mode: "Cricket" }), false); assert.equal(r({ date: T - 86400000 }), false); assert.equal(r({ date: null }), false); assert.equal(r({ conteste: true }), false);
  assert.equal(r({ duel: { valide_challenger: true, valide_defie: true } }), false); assert.equal(r({ duel: { valide_challenger: false, valide_defie: true } }), true);
});
test("partie libre au Comptoir : vainqueur en tête, bons chiffres, stats rangées dans le même ordre", () => {
  const { noms, joueurs, manches, gagnantIdx } = MATCH(), c = cartePartie({ noms, joueurs, manches, gagnantIdx, premierALaBulle: 1, mode: "501", aGagner: 1 });
  assert.equal(c.titre, "501"); assert.equal(c.details, "Premier à 1 manche · Double out"); assert.deepEqual(c.classement.map((x) => [x.nom, x.score, x.gagnant]), [["Maéva", 1, true], ["Thomas", 0, false]]); assert.equal(c.classement[0].detail, "moy 83,5 · 18 fléch.");
  assert.deepEqual(c.faits, [{ label: "Meilleure volée", valeur: "101" }, { label: "Plus gros finish", valeur: "101" }]); assert.deepEqual(c.stats.map((s) => s.nom), ["Maéva", "Thomas"]);
});
test("partie libre à trois : le troisième gagne, pas de fiche de stats à deux", () => {
  const js = [joueur("A", [60]), joueur("B", [45]), joueur("C", [100, 100], { manchesGagnees: 1 })], c = cartePartie({ noms: ["A", "B", "C"], joueurs: js, manches: [manche("C", "A")], gagnantIdx: 2, mode: "301", doubleOut: false });
  assert.deepEqual(c.classement.map((x) => x.nom), ["C", "A", "B"]); assert.equal(c.details, "Premier à 1 manche · Simple out"); assert.equal(c.stats, undefined);
});
console.log(`fin-bilan : ${n} tests OK`);
