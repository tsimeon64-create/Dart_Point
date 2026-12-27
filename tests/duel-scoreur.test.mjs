// Ce que le scoreur V6.3 écrit à l'écran : node tests/duel-scoreur.test.mjs
import assert from "node:assert/strict";
import { COMMUNS, derniereDite, entreDeuxManches, favorisDe, passagesDe, rienJoue } from "../src/duel/scoreur/etat.js";
import { voleesPour } from "../src/statsMatch.js";
import { previsionReste } from "../src/duel/regles.js";
import { RACCOURCIS_DEFAUT } from "../src/raccourcisScores.js";

let n = 0; const ok = (nom, f) => { f(); n++; console.log("  ✓", nom); };
const J = (nom, o = {}) => ({ nom, score: 501, manchesGagnees: 0, tours: [], flechettes: 0, totalPoints: 0, scorePrecedent: null, ...o });

ok("favoris : jamais un raccourci commun, le 180 toujours là", () => {
  assert.deepEqual(COMMUNS, [60, 80, 100, 140]);
  assert.deepEqual(favorisDe(RACCOURCIS_DEFAUT), [26, 45, 81, 121, 180]);
  assert.deepEqual(favorisDe([60, 80, 100, 140, 180]), [180]); assert.deepEqual(favorisDe(null), []);
});
ok("dernière volée : 80, puis 0 (un zéro n'est pas une absence)", () => {
  const av = [J("Maéva"), J("Thomas")];
  assert.equal(derniereDite([{ actifIdx: 0, joueurs: av }], [J("Maéva", { tours: [80] }), av[1]]).points, 80);
  assert.equal(derniereDite([{ actifIdx: 0, joueurs: av }], [J("Maéva", { tours: [0] }), av[1]]).points, 0);
  assert.equal(derniereDite([], av), null);
});
ok("bust : la raison et le reste retrouvé", () => {
  const dire = (score, val) => { const av = [J("Maéva", { score }), J("Thomas")]; return derniereDite([{ actifIdx: 0, joueurs: av }], [J("Maéva", { score, busts: 1, scorePrecedent: val }), av[1]]).raison; };
  assert.equal(dire(40, 60), "Bust : 60 pour 40 restants. Reste 40.");
  assert.equal(dire(40, 39), "Bust : 39 laissait 1. Reste 40.");
  assert.equal(dire(40, 40), "Bust : 40 sans finir sur un double. Reste 40.");
});
ok("entre deux manches : le gagnant, le score, le prochain lanceur, puis plus rien dès la première volée", () => {
  const avant = [J("Maéva", { score: 40, tours: [180], flechettes: 3 }), J("Thomas", { tours: [60], flechettes: 3 })];
  const apres = [J("Maéva", { manchesGagnees: 1, tours: [180, 40], flechettes: 4 }), J("Thomas", { tours: [60], flechettes: 3 })];
  const etat = { joueurs: apres, mancheStart: { flechettes: [4, 3] }, mancheEnCours: 1, historique: [{ actifIdx: 0, joueurs: avant }], actifIdx: 1 };
  assert.deepEqual(entreDeuxManches(etat), { gagnant: "Maéva", score: "1 – 0", suivant: "Thomas", manche: 2 });
  const joue = [apres[0], J("Thomas", { tours: [60, 60], flechettes: 6, score: 441 })];
  assert.equal(entreDeuxManches({ ...etat, joueurs: joue, historique: [...etat.historique, { actifIdx: 1, joueurs: apres }], actifIdx: 0 }), null);
  assert.equal(entreDeuxManches({ ...etat, mancheEnCours: 0 }), null);
});
ok("à trois joueurs : pas de score à deux chiffres", () => {
  const av = [J("A", { score: 40 }), J("B"), J("C")], ap = [J("A", { manchesGagnees: 1, tours: [40], flechettes: 1 }), J("B"), J("C")];
  assert.equal(entreDeuxManches({ joueurs: ap, mancheStart: { flechettes: [1, 0, 0] }, mancheEnCours: 1, historique: [{ actifIdx: 0, joueurs: av }], actifIdx: 1 }).score, null);
});
ok("changer celui qui commence : seulement si rien n'est joué", () => {
  const joueurs = [J("Maéva"), J("Thomas")];
  assert.equal(rienJoue({ joueurs, mancheEnCours: 0, historique: [] }), true);
  assert.equal(rienJoue({ joueurs, mancheEnCours: 0, historique: [{}] }), false);
  assert.equal(rienJoue({ joueurs: [J("Maéva", { flechettes: 3 }), joueurs[1]], mancheEnCours: 0, historique: [] }), false);
});
ok("passages d'une manche : volées nulles et busts comptés, ceux des manches d'avant exclus", () => {
  // Manche 1 : 0 en 1 fléchette, 180, bust en 3, 121. Manche 2 : 60, bust en 2 fléchettes, 45.
  const un = J("Maéva", { tours: [0, 180, 121], busts: 1, flechettes: 10 }), deux = J("Maéva", { tours: [0, 180, 121, 60, 45], busts: 2, flechettes: 18 });
  assert.equal(passagesDe(un, 0, { nbtours: [0, 0], busts: [0, 0] }), 4);
  assert.equal(passagesDe(deux, 0, { nbtours: [3, 2], busts: [1, 0] }, 1), 3);
  assert.equal(passagesDe(deux, 1, { nbtours: [3, 2], busts: [1, 0] }, 1), 5, "chacun sa place");
  assert.equal(voleesPour(5, 2, passagesDe(J("Maéva", { tours: [0, 0, 60], flechettes: 5 }), 0, { nbtours: [0], busts: [0] })), 3, "5 fléchettes en 3 passages, pas 2");
});
ok("brouillon d'avant la V6.3 (busts non rangés) : exact à la première manche, rien d'inventé ensuite", () => {
  const j = J("Maéva", { tours: [60, 60, 60], busts: 2 });
  assert.equal(passagesDe(j, 0, { nbtours: [0, 0] }, 0), 5);
  assert.equal(passagesDe(j, 0, { nbtours: [1, 0] }, 1), undefined);
  assert.equal(voleesPour(9, 3, passagesDe(j, 0, { nbtours: [1, 0] }, 1)), 3, "les chiffres d'avant servent encore");
});
ok("159 restants : refusé avec la volée nulle proposée ; 179 : refusé tout court", () => {
  assert.equal(previsionReste(159, "159").nulle, true); assert.match(previsionReste(159, "159").raison, /Sans double, c'est une volée nulle/);
  assert.equal(previsionReste(501, "179").nulle, undefined);
});
ok("reste 1 : la raison ne parle du double que s'il est obligatoire", () => {
  assert.match(previsionReste(41, "40").raison, /impossible à finir/); assert.doesNotMatch(previsionReste(41, "40", false).raison, /impossible/);
});
console.log(`${n} contrôles passés`);
