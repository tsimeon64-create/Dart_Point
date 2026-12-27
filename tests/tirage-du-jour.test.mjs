// Le nouveau tirage des speedruns : lancer avec node tests/tirage-du-jour.test.mjs
import assert from "node:assert/strict";
import { PREMIER_JOUR, nouveauTirage } from "../src/tirageDuJour.js";
import { sortiesDuJour } from "../src/speedrun/finish.js";
import { voleesDuJour } from "../src/speedrun/scoreur.js";
import { decaler } from "../src/speedrun/jeux.js";

let ok = 0;
const test = (nom, f) => { f(); ok++; console.log("  ✓", nom); };
const jours = Array.from({ length: 1500 }, (_, i) => decaler(PREMIER_JOUR, i));
const F = jours.map(sortiesDuJour), V = jours.map(voleesDuJour);
const compte = (l) => l.reduce((o, x) => ({ ...o, [x]: (o[x] || 0) + 1 }), {});

test("les jours passés gardent leurs exercices", () => {
  assert.ok(!nouveauTirage("2026-12-27")); assert.ok(nouveauTirage("2026-12-28")); assert.ok(nouveauTirage("2027-01-01"));
  assert.deepEqual(sortiesDuJour("2026-12-27"), [34, 86, 136, 102, 146]);
  assert.deepEqual(sortiesDuJour("2026-11-16").length, 5); assert.equal(voleesDuJour("2026-12-27")[0].label, "20·20·18");
});
test("le premier exercice n'est jamais le même deux jours de suite, dès le 28 décembre", () => {
  let f = sortiesDuJour("2026-12-27")[0], v = voleesDuJour("2026-12-27")[0].label;
  jours.forEach((j, i) => { assert.notEqual(F[i][0], f, j); assert.notEqual(V[i][0].label, v, j); f = F[i][0]; v = V[i][0].label; });
});
test("chaque premier exercice revient aussi souvent que les autres", () => {
  for (const l of [F.map((s) => s[0]), V.map((x) => x[0].label)]) { const c = Object.values(compte(l)); assert.ok(c.length > 20, "assez de choix"); assert.ok(Math.max(...c) - Math.min(...c) <= 1); }
});
test("les autres places changent aussi d'un jour à l'autre", () => {
  for (const k of [1, 2, 3, 4]) { const l = F.map((s) => s[k]), memes = l.filter((x, i) => i && x === l[i - 1]).length; assert.ok(memes < 1500 * 0.06, `place ${k + 1} : ${memes}`); }
  const suites = V.map((v) => v.map((x) => x.label).join()); assert.equal(new Set(suites).size, suites.length);
});
test("règles inchangées : 5 sorties différentes (1, 2, 3, 3, 3 fléchettes), et 501 tombe pile à 0", () => {
  F.forEach((s, i) => { assert.equal(new Set(s).size, 5, jours[i]); assert.ok(s[0] <= 50 && s[0] % 2 === 0, jours[i]); });
  V.forEach((v, i) => { assert.equal(v.reduce((t, x) => t + x.score, 0), 501, jours[i]); assert.ok(v.length >= 4 && v.length <= 25, `${jours[i]} ${v.length}`); });
});
// Figés : si ce test casse, deux joueurs du même jour n'auraient plus les mêmes exercices.
test("les exercices du 28 au 31 décembre 2026", () => {
  assert.deepEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"].map((j) => [sortiesDuJour(j).join(" "), voleesDuJour(j).map((x) => x.score).join(" ")]), [["2 70 160 127 112","99 11 85 121 73 112"],["20 90 130 145 126","113 7 62 100 55 164"],["22 94 113 138 123","55 26 97 39 32 81 64 107"],["14 80 106 130 155","50 81 65 45 22 85 153"]]);
});
console.log(`tirage du jour — OK : ${ok}`);
