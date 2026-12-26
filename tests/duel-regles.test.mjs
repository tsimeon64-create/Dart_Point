// Règles de saisie du scoreur V6.3 : node tests/duel-regles.test.mjs
import assert from "node:assert/strict";
import { derniereVolee, doubleConseille, finitPossible, flechettesPossibles, moyenneMaxi, previsionReste, routeEcrite, voleePossible } from "../src/duel/regles.js";
import { couleurPlace, ordrePlaces, placeDe, vraiDuel } from "../src/duel/places.js";

let n = 0; const ok = (nom, f) => { f(); n++; console.log("  ✓", nom); };

ok("les 9 volées impossibles, et elles seules", () => {
  const non = []; for (let i = 0; i <= 180; i++) if (!voleePossible(i)) non.push(i);
  assert.deepEqual(non, [163, 166, 169, 172, 173, 175, 176, 178, 179]);
  assert.equal(voleePossible(181), false); assert.equal(voleePossible(-1), false); assert.equal(voleePossible(60.5), false);
});
ok("501 moins 60 = 441", () => assert.deepEqual(previsionReste(501, "60"), { val: 60, etat: "score", reste: 441 }));
ok("0 tapé n'est pas une saisie vide", () => { assert.equal(previsionReste(501, ""), null); assert.deepEqual(previsionReste(501, "0"), { val: 0, etat: "score", reste: 501 }); });
ok("179 : refusé et expliqué", () => { const p = previsionReste(501, "179"); assert.equal(p.etat, "refus"); assert.match(p.raison, /179 est impossible/); });
ok("au-dessus de 180 : refusé et expliqué", () => assert.match(previsionReste(501, "999").raison, /180 est le maximum/));
ok("reste 1 : bust, le reste ne change pas", () => { const p = previsionReste(41, "40"); assert.equal(p.etat, "bust"); assert.equal(p.reste, 41); assert.match(p.raison, /resterait 1/); });
ok("dépassement : bust", () => assert.equal(previsionReste(40, "60").etat, "bust"));
ok("D20 depuis 40 : sortie, en 1, 2 ou 3 fléchettes", () => { assert.equal(previsionReste(40, "40").etat, "sortie"); assert.deepEqual(flechettesPossibles(40), [1, 2, 3]); });
ok("101 : jamais en une fléchette", () => assert.deepEqual(flechettesPossibles(101), [2, 3]));
ok("121 : seulement en trois (la faute du 03/10)", () => assert.deepEqual(flechettesPossibles(121), [3]));
ok("170 finit, 169 et 159 non", () => { assert.equal(finitPossible(170), true); assert.equal(finitPossible(169), false); assert.equal(previsionReste(159, "159").etat, "refus"); });
ok("sortie simple : 60 en une fléchette, 1 aussi", () => { assert.deepEqual(flechettesPossibles(60, false), [1, 2, 3]); assert.deepEqual(flechettesPossibles(1, false), [1, 2, 3]); assert.deepEqual(flechettesPossibles(61, false), [2, 3]); assert.deepEqual(flechettesPossibles(180, false), [3]); });
ok("route : T20 · 1 · D20 à 101, rien en sortie simple", () => { assert.equal(routeEcrite(101), "T20 · 1 · D20"); assert.equal(routeEcrite(101, 3, false), null); assert.equal(routeEcrite(7), "3 · D2"); });
ok("double conseillé", () => { assert.equal(doubleConseille(101), "20"); assert.equal(doubleConseille(50), "B"); assert.equal(doubleConseille(169), null); });
ok("dernière volée : le joueur, ses points, le bust, et rien tant que la volée attend", () => {
  const av = [{ nom: "Maéva", tours: [60] }, { nom: "Thomas", tours: [] }];
  assert.equal(derniereVolee([], av), null);
  assert.deepEqual(derniereVolee([{ actifIdx: 0, joueurs: av }], [{ nom: "Maéva", tours: [60, 80] }, av[1]]), { joueur: 0, nom: "Maéva", bust: false, points: 80 });
  assert.deepEqual(derniereVolee([{ actifIdx: 0, joueurs: av }], [{ nom: "Maéva", tours: [60, 0] }, av[1]]).points, 0);
  assert.equal(derniereVolee([{ actifIdx: 0, joueurs: av }], [{ nom: "Maéva", tours: [60], busts: 1 }, av[1]]).bust, true);
  assert.equal(derniereVolee([{ actifIdx: 0, joueurs: av }], av), null);
});
ok("moyenne maximale d'une manche", () => { assert.equal(moyenneMaxi("501"), 167); assert.equal(moyenneMaxi(301), 150.5); assert.ok(180.6 > moyenneMaxi("301")); });
ok("places : l'adversaire à gauche dans un vrai duel, l'ordre annoncé ailleurs", () => {
  const vrai = { id: "00000000-0000-4000-8000-000000000001", challenger_id: "a", defie_id: "b" };
  assert.deepEqual(ordrePlaces(vrai), [1, 0]); assert.equal(placeDe(vrai, 0), 1);
  assert.deepEqual(ordrePlaces({ challenger_pseudo: "THO / ALE" }), [0, 1]);
  assert.deepEqual(ordrePlaces({ id: "potes-12", challenger_id: "a", defie_id: "b", challenger_compte_id: null }), [0, 1]);
  assert.deepEqual(ordrePlaces(null, 4), [0, 1, 2, 3]); assert.equal(vraiDuel(null), false);
  assert.equal(couleurPlace(0), "#FF851B"); assert.equal(couleurPlace(1), "#5AA9FF");
});
console.log(`${n} contrôles passés`);
