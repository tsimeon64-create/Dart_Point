// Les 43 badges : leur image, leur règle, leur progression et leur date.
// Lancer : node tests/badges.test.mjs   (valeurs inventées, aucun accès réseau)
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { ALL_BADGES, BADGE_CATS, computeBadgeValues } from "../src/badges/regles.js";
import { jourDuBadge, noteDe, plusProches, progresDe } from "../src/badges/progres.js";

let n = 0;
const test = (nom, f) => { f(); n++; console.log("ok -", nom); };
const B = (id) => ALL_BADGES.find((b) => b.id === id), moi = { id: "moi", pseudo: "Moi", drix: 1100 }, H = 3600000, J = 24 * H;
const T0 = new Date(2026, 2, 2, 20).getTime();
const duel = (date, o = {}) => ({ statut: "termine", date, challenger_id: "moi", challenger_pseudo: "Moi", defie_id: "lui", defie_pseudo: "Lui", gagnant_id: o.perdu ? "lui" : "moi", manches_detail: [{ winner: o.perdu ? "Lui" : "Moi", loser: o.perdu ? "Moi" : "Lui", ...o.m }] });
const V = (duels, stats = {}, amis = [], extremes = null, joueur = moi) => computeBadgeValues(joueur, stats, duels, [], amis, 0, 0, 0, 0, extremes);

test("43 badges, 9 familles, identifiants uniques", () => {
  assert.equal(ALL_BADGES.length, 43); assert.equal(BADGE_CATS.length, 9); assert.equal(new Set(ALL_BADGES.map((b) => b.id)).size, 43);
  assert.deepEqual(BADGE_CATS.map((c) => ALL_BADGES.filter((b) => b.cat === c.id).length), [7, 4, 9, 4, 4, 3, 6, 3, 3]);
});
test("chaque badge a son image WebP, avec transparence, toutes différentes", () => {
  const vues = new Set();
  for (const b of ALL_BADGES) {
    const f = `public/badges/${b.id}.webp`; assert.ok(existsSync(f), f);
    const o = readFileSync(f); assert.equal(o.toString("latin1", 0, 4) + o.toString("latin1", 8, 12), "RIFFWEBP", f);
    assert.ok(o.includes("ALPH") || (o.toString("latin1", 12, 16) === "VP8X" && (o[20] & 16)), `transparence : ${f}`);
    assert.ok(o.length < 80000, `trop lourd : ${f}`); vues.add(o.toString("base64"));
  }
  assert.equal(vues.size, 43);
});
test("Confirmé et Élite : leurs propres seuils, sur le record et pas sur le grade du jour", () => {
  assert.equal(B("dr_1500").nom, "Confirmé"); assert.equal(B("dr_2000").nom, "Élite");
  const v = V([], {}, [], { maxDrix: 1512, giantKill: false }, { ...moi, drix: 1040 });   // redescendu à 1 040 depuis
  assert.equal(B("dr_1500").val(v), 1); assert.equal(B("dr_2000").val(v), 0);
  const p = progresDe(B("dr_2000"), v); assert.deepEqual([p.n, p.sur, p.record], [1512, 2000, "Ton record"]); assert.ok(Math.abs(p.part - .512) < 1e-9);
});
test("progression : vraie valeur, ou rien quand on ne sait pas", () => {
  const v = V([duel(T0, { m: { winner_180: 3 } })], { parties: 24, victoires: 9 });
  assert.deepEqual([progresDe(B("s_180_10"), v).n, progresDe(B("p_50"), v).n, progresDe(B("d_win10"), v).n], [3, 24, 9]);
  for (const id of ["dbl_1", "dbl_10", "dbl_50", "d_giant", "f_bigfish", "f_67", "soc_trn", "soc_wtrn", "s_180_1", "d_win1", "d_first"]) assert.equal(progresDe(B(id), v), null, id);
  assert.equal(progresDe(B("p_50"), null), null);
  for (const b of ALL_BADGES) { const p = progresDe(b, v); if (p) assert.ok(p.part >= 0 && p.part <= 1 && p.unite.length === 2, b.id); }
  assert.match(noteDe(B("dbl_10")), /pas encore comptées/); assert.match(noteDe(B("d_giant")), /24 DRIX/);
});
test("la progression et la règle disent la même chose, pour chaque seuil", () => {
  for (const b of ALL_BADGES) for (const x of [0, 1, 2, 4, 5, 6, 9, 10, 11, 29, 30, 49, 50, 99, 100, 101, 500, 1199, 1200, 1499, 1500, 1999, 2000]) {
    const v = { nb180: x, nb140: x, nb100: x, nb26: x, nbFinishes100: x, plusGrosFinish: x, victoires: x, parties: x, meilleureSerieW: x, maxDrix: x, streakJours: x, nbAmis: x, nbTournois: x, nbTournoisGagnes: x, nbDoublettes: 0, nbWinsDoublette: 0 };
    const p = progresDe(b, v); if (p) assert.equal(p.n >= p.sur, b.val(v) >= b.seuil, `${b.id} à ${x}`);
  }
});
test("les plus proches : seulement ce qui monte toujours, commencé et pas fini", () => {
  const v = { ...V([duel(T0)], { parties: 48, victoires: 9 }), meilleureSerieW: 4, streakJours: 6, nb180: 0, maxDrix: 1190 };
  const l = plusProches(v, ["d_first", "p_10"]);
  assert.deepEqual(l.map((x) => x.b.id), ["p_50", "dr_1200", "d_win10"]);
  assert.ok(!plusProches(v, [], 43).some((x) => /^(str_|d_serie|dbl_|s_180_)/.test(x.b.id)));
  assert.deepEqual(plusProches(V([], {}, [], null, { ...moi, drix: 1000 }), []), []);
  assert.deepEqual(plusProches(v, ALL_BADGES.map((b) => b.id)), []);
});
test("date : le match où la condition est remplie, même si la liste arrive à l'envers", () => {
  const l = [duel(T0 + 3 * J, { m: { winner_180: 4 } }), duel(T0 + 2 * J, { m: { winner_180: 4 } }), duel(T0 + J, { perdu: true, m: { loser_180: 1 } }), duel(T0, { m: { winner_finish: 67, winner_180: 1 } })];
  const c = { joueur: moi, duels: l, valeurs: V(l, { parties: 4, victoires: 3 }) };
  assert.equal(jourDuBadge(B("s_180_1"), c), T0); assert.equal(jourDuBadge(B("s_180_10"), c), T0 + 3 * J); assert.equal(jourDuBadge(B("f_67"), c), T0);
  assert.equal(jourDuBadge(B("s_180_50"), c), null); assert.equal(jourDuBadge(B("f_bigfish"), c), null);
  assert.equal(jourDuBadge(B("d_first"), c), T0); assert.equal(jourDuBadge(B("d_win1"), c), T0); assert.equal(jourDuBadge(B("d_serie3"), c), null);
});
test("date : jamais inventée quand le compteur et les matchs ne racontent pas la même chose", () => {
  const l = [duel(T0), duel(T0 + J)], c = { joueur: moi, duels: l, valeurs: V(l, { parties: 7, victoires: 2 }) };   // 5 matchs effacés depuis
  assert.equal(jourDuBadge(B("d_first"), c), null); assert.equal(jourDuBadge(B("d_win1"), c), T0);
  const d = { ...c, valeurs: V([...l, duel(T0 + 2 * J)], { parties: 1, victoires: 2 }) }; assert.equal(jourDuBadge(B("d_first"), d), T0, "aucun match ne manque"); assert.equal(jourDuBadge(B("p_10"), d), null);
  for (const id of ["soc_1", "soc_5", "soc_trn", "soc_wtrn", "dbl_1"]) assert.equal(jourDuBadge(B(id), c), null, id);
  assert.equal(jourDuBadge(B("s_180_1"), { joueur: moi, duels: [], valeurs: V([]) }), null);
});
test("date : un match contesté ou annulé ne compte pas", () => {
  const l = [{ ...duel(T0, { m: { winner_180: 1 } }), statut: "conteste" }, duel(T0 + J, { m: { winner_180: 1 } })];
  assert.equal(jourDuBadge(B("s_180_1"), { joueur: moi, duels: l, valeurs: V(l) }), T0 + J);
});
test("date d'un record de DRIX : une question à la base, sans les lignes de saison", () => {
  const c = { joueur: moi, duels: [], valeurs: V([]) }, q = jourDuBadge(B("dr_1200"), c).chemin;
  assert.match(q, /^drix_mouvements\?joueur_id=eq\.moi&/); assert.match(q, /resultat\.neq\.saison/); assert.match(q, /drix_apres=gte\.1200/); assert.match(q, /order=date\.asc&limit=1/);
  assert.match(jourDuBadge(B("d_giant"), c).chemin, /resultat=eq\.victoire&variation=gte\.24/);
});
test("Régulier : des jours qui se suivent, deux matchs le même jour ne comptent qu'une fois", () => {
  const l = [0, 1, 2, 3, 4, 5].flatMap((j) => [duel(T0 + j * J), duel(T0 + j * J + H)]), c = (x) => ({ joueur: moi, duels: x, valeurs: V(x) });
  assert.equal(jourDuBadge(B("str_7"), c(l)), null); assert.equal(jourDuBadge(B("str_7"), c([...l, duel(T0 + 6 * J)])), T0 + 6 * J);
  assert.equal(jourDuBadge(B("str_7"), c([...l, duel(T0 + 7 * J)])), null, "un jour sauté : la série repart");
});
console.log(`\n${n} tests passés`);
