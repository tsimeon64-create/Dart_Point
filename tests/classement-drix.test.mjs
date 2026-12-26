// Classement DRIX : grades, places, égalités, filtres, saisons. node tests/classement-drix.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import { DRIX_DEPART, GRADES, GRADE_MAX, gradeDe, progressionDe } from "../src/classement/grades.js";
import { FILTRES, MAX_CHASSEURS, autourDe, chercher, composer, doublettes, estClasse, libelleSaison, numeroSaison, objectif, palmares, parSaison, perimetre, projection } from "../src/classement/calculs.js";
import { enjeuDrix } from "../src/profil/statsJoueur.js";

let n = 0; const test = (nom, f) => { f(); n++; console.log("  ✓", nom); };
const JOUR = 86400000, T = new Date(2026, 11, 26, 12).getTime(), DEBUT = new Date(2026, 8, 8).getTime();
const J = (id, drix, o = {}) => ({ id, pseudo: id.toUpperCase(), drix, bar_slug: null, asso_slug: null, anonymise: false, ...o });
let num = 0; const M = (joueur_id, jours, variation, o = {}) => ({ id: ++num, joueur_id, date: T - jours * JOUR, variation, resultat: variation > 0 ? "victoire" : "defaite", duel_id: `d${num}`, ...o });
const faire = (joueurs, mouvements = [], o = {}) => composer({ joueurs, mouvements, debut: DEBUT, maintenant: T, ...o });
const ids = (l) => l.map((j) => j.id).join("");
const nat = (t) => perimetre(t, "national").liste;

test("chaque seuil : juste avant, puis pile dessus", () => {
  assert.deepEqual(GRADES.map((g) => g.min), [0, 900, 1100, 1300, 1500, 1700, 2500, 3200, 4000]);
  assert.deepEqual(GRADES.map((g) => g.titre), ["Débutant", "Amateur", "Confirmé", "Expert", "Élite", "Légende", "Master Bull", "Titan", "Mythique"]);
  GRADES.forEach((g, i) => { assert.equal(gradeDe(g.min).cle, g.cle); if (i) assert.equal(gradeDe(g.min - 1).cle, GRADES[i - 1].cle); });
});
test("valeurs limites : zéro, négatif, absent, énorme", () => {
  assert.equal(gradeDe(0).titre, "Débutant"); assert.equal(gradeDe(-20).titre, "Débutant");
  [null, undefined, "", "abc"].forEach((x) => assert.equal(gradeDe(x).titre, "Amateur"));
  assert.equal(gradeDe(99999).titre, "Mythique"); assert.equal(gradeDe("1300").titre, "Expert");
});
test("la jauge : l'exemple du cahier des charges, jamais 100 % avant le grade, jamais hors de 0-100", () => {
  assert.deepEqual([progressionDe(1146).pct, progressionDe(1146).restant, progressionDe(1146).prochain.titre], [23, 154, "Expert"]);
  GRADES.slice(1).forEach((g) => { const p = progressionDe(g.min - 1); assert.ok(p.pct < 100 && p.pct > 95, `${g.titre} ${p.pct}`); assert.equal(p.restant, 1); assert.equal(p.prochain.cle, g.cle); });
  GRADES.slice(0, -1).forEach((g) => assert.equal(progressionDe(g.min).pct, 0));
  assert.deepEqual(progressionDe(4000), { pct: 100, restant: 0, prochain: null }); assert.equal(progressionDe(-50).pct, 0);
  assert.equal(GRADE_MAX, "Grade maximal atteint");
});
test("un blason en trois tailles pour chaque grade", () => {
  GRADES.forEach((g) => [64, 128, 256].forEach((t) => assert.ok(fs.existsSync(new URL(`../public/grades/${g.cle}-${t}.webp`, import.meta.url)), `${g.cle}-${t}`)));
});
test("aucun autre fichier ne redéfinit les grades", () => {
  const lire = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? lire(new URL(`${f.name}/`, d)) : /\.jsx?$/.test(f.name) ? [new URL(f.name, d)] : []));
  const fautifs = lire(new URL("../src/", import.meta.url)).filter((f) => !/classement\/grades\.js$/.test(f.pathname) && /Master Bull|getDrixTitre|getDrixProgression/.test(fs.readFileSync(f, "utf8")));
  assert.deepEqual(fautifs.map((f) => f.pathname.split("/src/")[1]), []);
});

test("qui est classé : un match, ou un score qui a quitté 1 000", () => {
  const t = faire([J("a", 1200), J("b", 1000), J("c", 1000), J("d", 990)], [M("b", 2, 14), M("b", 1, -14)]);
  assert.equal(ids(t.classes), "abd"); assert.equal(ids(t.autres), "c");
  assert.ok(estClasse(J("z", 1000), new Set(["z"]))); assert.ok(!estClasse(J("z", 1000), new Set()));
});
test("jamais classés : compte supprimé, compte de test", () => {
  const t = faire([J("a", 1200, { anonymise: true }), J("b", 1300, { pseudo: "Toto" }), J("c", 1100)]);
  assert.equal(ids(t.classes), "c"); assert.equal(t.autres.length, 0);
});
test("un match annulé n'a jamais existé", () => {
  const t = faire([J("a", 1000), J("b", 1010)], [M("a", 3, 16, { duel_id: "x" }), M("a", 2, -16, { duel_id: "x", resultat: "annule" }), M("b", 4, 10)]);
  assert.equal(ids(t.classes), "b"); assert.equal(ids(t.autres), "a");
  assert.equal(t.classes[0].semaine, 10); assert.equal(t.classes[0].matchs, 1);
});
test("les bonus sans match (speedrun) changent le score, pas le nombre de matchs ni la série", () => {
  const t = faire([J("a", 1021)], [M("a", 3, 16), M("a", 2, 5, { duel_id: null, resultat: null })]);
  assert.deepEqual([t.classes[0].matchs, t.classes[0].semaine, t.classes[0].serie], [1, 21, { gagne: true, n: 1 }]);
});
test("la saison d'avant ne compte plus", () => {
  const t = faire([J("a", 1000), J("b", 1016)], [M("a", 200, 30), M("a", 109, -300, { duel_id: null, resultat: "saison" }), M("b", 5, 16)]);
  assert.equal(ids(t.classes), "b"); assert.equal(t.classes[0].matchs, 1);
});

test("personne en double, personne d'oublié, rangs de 1 à n", () => {
  const l = Array.from({ length: 180 }, (_, i) => J(`j${i}`, 1500 - Math.floor(i / 3) * 5));
  const t = faire(l), liste = nat(t);
  assert.equal(liste.length + t.autres.length, 180); assert.equal(new Set(liste.map((j) => j.id)).size, liste.length);
  assert.deepEqual(liste.map((j) => j.rang), liste.map((_, i) => i + 1));
  const podium = liste.slice(0, 3), reste = liste.filter((j) => !podium.some((p) => p.id === j.id));
  assert.equal(podium.length + reste.length, liste.length); assert.equal(reste[0].rang, 4);
});
test("égalité : l'ordre du serveur est gardé, les rangs se suivent", () => {
  const l = nat(faire([J("a", 1200), J("b", 1146), J("c", 1146), J("d", 1100)]));
  assert.deepEqual(l.map((j) => [j.id, j.rang]), [["a", 1], ["b", 2], ["c", 3], ["d", 4]]);
});

test("autour de moi : deux voisins de chaque côté, complété à cinq aux deux bouts", () => {
  const l = nat(faire("abcdefgh".split("").map((x, i) => J(x, 1800 - i * 10))));
  assert.equal(ids(autourDe(l, "e")), "cdefg"); assert.equal(ids(autourDe(l, "a")), "abcde"); assert.equal(ids(autourDe(l, "b")), "abcde");
  assert.equal(ids(autourDe(l, "h")), "defgh"); assert.equal(ids(autourDe(l, "g")), "defgh"); assert.deepEqual(autourDe(l, "z"), []);
  assert.deepEqual(autourDe(l, "e").map((j) => j.rang), [3, 4, 5, 6, 7]);
  assert.equal(ids(autourDe(l.slice(0, 3), "b")), "abc"); assert.equal(ids(autourDe(l.slice(0, 1), "a")), "a");
});

test("objectif : un point de plus que le voisin, égalité, tête, tête partagée, tout seul", () => {
  const l = nat(faire([J("a", 1200), J("b", 1146), J("c", 1146), J("d", 1100)]));
  assert.deepEqual((({ type, egalite, manque, voisin, derriere }) => [type, egalite, manque, voisin.id, derriere.id])(objectif(l, "b")), ["devant", false, 55, "a", "c"]);
  const c = objectif(l, "c"); assert.deepEqual([c.egalite, c.manque, c.voisin.id, c.derriere.id], [true, 1, "b", "d"]);
  assert.equal(objectif(l, "d").derriere, null);
  const a = objectif(l, "a"); assert.deepEqual([a.type, a.egalite, a.avance, a.voisin.id], ["tete", false, 54, "b"]);
  const p = objectif(nat(faire([J("a", 1200), J("b", 1200)])), "a"); assert.deepEqual([p.type, p.egalite, p.avance], ["tete", true, 0]);
  assert.equal(objectif(nat(faire([J("a", 1200)])), "a").type, "seul"); assert.equal(objectif(l, "z"), null);
});

test("places en 7 jours : gagnées, perdues, et rien sans référence", () => {
  const t = faire([J("a", 1200), J("b", 1190), J("c", 1100), J("neuf", 1050)], [M("a", 30, 20), M("a", 2, 30), M("b", 30, 20), M("c", 30, 20), M("neuf", 3, 50)]);
  const l = Object.fromEntries(nat(t).map((j) => [j.id, j]));
  assert.deepEqual([l.a.places, l.a.semaine], [1, 30]); assert.deepEqual([l.b.places, l.b.semaine], [-1, null]);
  assert.equal(l.c.places, 0); assert.deepEqual([l.neuf.places, l.neuf.semaine], [null, 50]);
});
test("moins de 7 jours de saison : aucune comparaison inventée", () => {
  const debut = T - 3 * JOUR, t = faire([J("a", 1016), J("b", 984)], [M("a", 1, 16), M("b", 1, -16)], { debut });
  nat(t).forEach((j) => assert.deepEqual([j.semaine, j.places], [null, null])); assert.equal(projection(nat(t), "a"), null);
});
test("exactement 7 jours : le mouvement est d'avant, pas de la semaine", () => {
  const t = faire([J("a", 1016)], [M("a", 7, 16)]); assert.equal(t.classes[0].semaine, null); assert.equal(t.classes[0].hier, 1016);
});
const POST = (jours, gagnants, perdants, plus = 32, moins = -32) => ({ date: T - jours * JOUR, contenu: `👥 Doublette 2v2 — 501 · 2 manches\n🏆 ${gagnants} remportent la partie !\n💀 ${perdants} s'inclinent\n📈 +${plus} DRIX / ${moins} DRIX` });
test("doublette 2v2 (score changé sans mouvement) : lue sur sa carte, comptée dans l'écart et les places de chacun", () => {
  // Il y a 7 jours : X 1er (1 120), M 2e (1 100), Y 3e (1 050). M joue +10, gagne une doublette +32, puis −10. X l'a perdue.
  const joueurs = [J("m", 1132), J("x", 1088), J("y", 1050)], matchs = [M("m", 30, 100), M("x", 30, 120), M("y", 30, 50), M("m", 3, 10), M("m", 1, -10)];
  const t = faire(joueurs, [...matchs, ...doublettes([POST(2, "M & Inconnu", "X & Autre")], joueurs)]), l = nat(t);
  assert.deepEqual(l.map((j) => [j.id, j.semaine, j.places]), [["m", 32, 1], ["x", -32, -1], ["y", null, 0]]); assert.equal(ids(perimetre(t, "feu").liste), "m"); assert.equal(l[0].matchs, 3, "ce n'est pas un match classé à deux");
});
test("doublette : un pseudo avec « & », un invité inconnu, une carte illisible", () => {
  const joueurs = [J("a", 1000, { pseudo: "Tic & Tac" }), J("b", 1000, { pseudo: "Zoé" }), J("c", 1000, { pseudo: "Léo" })];
  assert.deepEqual(doublettes([POST(1, "Tic & Tac & Zoé", "Léo & Invité", 8, -8)], joueurs).map((m) => [m.joueur_id, m.variation]), [["a", 8], ["b", 8], ["c", -8]]);
  assert.deepEqual(doublettes([{ date: T, contenu: "👥 Doublette 2v2 — bizarre" }, { date: T, contenu: null }], joueurs), []);
});
test("doublette d'avant les 7 jours : le score d'aujourd'hui la contient déjà, aucun écart ajouté", () => {
  const [m, x] = nat(faire([J("m", 1132), J("x", 1120)], [M("m", 30, 100), M("x", 30, 120)])); assert.deepEqual([m.semaine, m.places, x.places], [null, 0, 0]);
});
test("un match annulé cette semaine : ni écart, ni place perdue", () => {
  const m = nat(faire([J("m", 1110), J("x", 1100)], [M("m", 30, 100), M("m", 3, 10), M("m", 2, 25, { duel_id: "k" }), M("m", 1, -25, { duel_id: "k", resultat: "annule" }), M("x", 30, 100)]))[0]; assert.deepEqual([m.semaine, m.places, m.matchs], [10, 0, 2]);
});
test("première semaine de saison : « En feu », « Chasseurs » et la progression se remplissent, sans place comparée", () => {
  const t = faire([J("a", 1050), J("b", 1016), J("c", 990)], [M("a", 2, 50), M("b", 1, 16), M("c", 1, -10)], { debut: T - 4 * JOUR });
  assert.equal(ids(perimetre(t, "feu").liste), "ab"); assert.equal(perimetre(t, "feu").liste[0].semaine, 50); assert.equal(ids(perimetre(t, "chasseurs", { moi: { id: "a" } }).liste), "b");
  assert.equal(palmares(t, []).progression.valeur, 50);
  assert.deepEqual(perimetre(faire([J("l", 1048), J("m", 1032), J("t", 1020)], [M("l", 1, 16), M("t", 1, 20)], { debut: T - 4 * JOUR }), "feu").liste.map((j) => [j.id, j.semaine]), [["l", 48], ["m", 32], ["t", 20]], "tout le monde vient de repartir de 1 000"); assert.deepEqual(nat(t).map((j) => [j.semaine, j.places]), [[null, null], [null, null], [null, null]]);
});
test("clôture lancée fin août : c'est bien la nouvelle saison, pas l'ancienne « terminée »", () => {
  const debut = new Date(2027, 7, 31, 23).getTime(); [[2027, 8, 20], [2028, 2, 1], [2028, 7, 31]].forEach(([a, m, j]) => { const t = composer({ joueurs: [], mouvements: [], debut, maintenant: new Date(a, m, j).getTime() }); assert.deepEqual([t.saison, t.finie], [2028, false]); });
  assert.equal(composer({ joueurs: [], mouvements: [], debut, maintenant: new Date(2028, 8, 1).getTime() }).finie, true);
});
test("projection : la même semaine pour tout le monde", () => {
  const l = nat(faire([J("a", 1200), J("b", 1190)], [M("a", 20, 5), M("b", 20, 5), M("b", 2, 30), M("a", 2, 5)]));
  assert.equal(projection(l, "b"), 1); assert.equal(projection(l, "a"), 2);
});

test("filtres : rangs du groupe, rang national gardé, moi compris dans « Mes amis »", () => {
  const l = [J("a", 1500), J("b", 1400, { asso_slug: "x" }), J("c", 1300, { asso_slug: "x", bar_slug: "y" }), J("d", 1200), J("e", 1000, { asso_slug: "x" })];
  const t = faire(l), moi = l[2];
  const asso = perimetre(t, "asso", { moi }); assert.deepEqual(asso.liste.map((j) => [j.id, j.rang, j.national]), [["b", 1, 2], ["c", 2, 3]]); assert.equal(ids(asso.autres), "e");
  assert.equal(ids(perimetre(t, "amis", { moi, amis: ["a", "inconnu"] }).liste), "ac"); assert.equal(ids(perimetre(t, "bar", { moi }).liste), "c");
  assert.equal(perimetre(t, "asso", { moi: { id: "a", asso_slug: null } }).liste.length, 0); assert.equal(FILTRES.length, 6);
});
test("en feu : seulement ceux qui ont gagné, du plus au moins ; chasseurs : derrière moi, 12 au plus", () => {
  const l = "abcd".split("").map((x, i) => J(x, 1500 - i * 50)), t = faire(l, [M("a", 2, -14), M("b", 2, 10), M("c", 2, 30), M("d", 1, 12)]);
  assert.deepEqual(perimetre(t, "feu").liste.map((j) => [j.id, j.rang, j.places]), [["c", 1, null], ["d", 2, null], ["b", 3, null]]);
  const ch = perimetre(t, "chasseurs", { moi: l[1] }); assert.deepEqual([ids(ch.liste), ch.podium, ch.liste[0].rang], ["cd", false, 3]);
  const beaucoup = Array.from({ length: 40 }, (_, i) => J(`j${i}`, 1500 - i)); assert.equal(perimetre(faire(beaucoup, beaucoup.map((j) => M(j.id, 2, 10))), "chasseurs", { moi: beaucoup[0] }).liste.length, MAX_CHASSEURS);
});
test("recherche : sans accent, sans majuscule, un morceau suffit, tous les résultats", () => {
  const l = [J("a", 1, { pseudo: "Hélène" }), J("b", 1, { pseudo: "Le Helicon" }), J("c", 1, { pseudo: "Max" })];
  assert.equal(ids(chercher(l, " helE ")), "a"); assert.equal(ids(chercher(l, "hel")), "ab"); assert.deepEqual(chercher(l, "  "), []);
});

test("saisons : numéro, écriture, fin de saison en attente de clôture", () => {
  assert.equal(numeroSaison(new Date(2026, 7, 31)), 2026); assert.equal(numeroSaison(new Date(2026, 8, 1)), 2027); assert.equal(numeroSaison(new Date(2027, 0, 1)), 2027);
  assert.equal(libelleSaison(2027), "2026-2027"); assert.equal(libelleSaison(2026), "2026");
  assert.deepEqual((({ saison, finie }) => [saison, finie])(faire([], [])), [2027, false]);
  assert.deepEqual((({ saison, finie }) => [saison, finie])(faire([], [], { maintenant: new Date(2027, 8, 3).getTime() })), [2027, true]);
});
test("palmarès et archives", () => {
  const t = faire([J("a", 1100), J("b", 1050)], [M("a", 40, 25), M("b", 3, 16), M("b", 2, 16)]), p = palmares(t, [M("a", 40, 25), M("b", 3, 16)]);
  assert.deepEqual([p.premier.joueur.id, p.progression.joueur.id, p.serie.valeur, p.gain.valeur, p.actif.joueur.id], ["a", "b", 2, 25, "b"]);
  const vide = palmares(faire([]), []); assert.ok(Object.values(vide).every((x) => x === null));
  const s = parSaison([{ saison: 2026, classement: 2, id: 1 }, { saison: 2027, classement: 1, id: 2 }, { saison: 2026, classement: 1, id: 3 }]); assert.deepEqual(s.map((x) => [x.saison, x.lignes.map((h) => h.id).join("")]), [[2027, "2"], [2026, "31"]]);
});
test("l'exemple de l'aide sort de la vraie formule", () => {
  const e = enjeuDrix(1200, 1450, 1); assert.deepEqual([e.gain, e.perte], [26, 7]);
  assert.ok(enjeuDrix(2500, 1000, 1).gain >= 7, "au moins 7 par manche"); assert.ok(enjeuDrix(2500, 1000, 3).gain >= 21); assert.equal(DRIX_DEPART, 1000);
});
// ── La place écrite sur une fiche = la place dans le Classement ──
{
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  const { lireClassement, lireRang } = await import("../src/classement/lectures.js");
  const joueurs = [J("p", 1621), J("n", 1000), J("z", 940)], base = [{ id: 1, joueur_id: "p", date: DEBUT, variation: 0, resultat: "saison", duel_id: null }, M("p", 9, 50, { duel_id: "r" }), M("n", 9, 0, { duel_id: "r", resultat: "defaite" }), M("p", 8, -50, { duel_id: "r", resultat: "annule" })];
  globalThis.fetch = async (u) => {
    const q = decodeURIComponent(String(u).split("/rest/v1/")[1]); let l = q.startsWith("joueurs") ? joueurs : q.startsWith("wall_posts") ? [] : base;
    if (/resultat=eq\.saison/.test(q)) l = l.filter((m) => m.resultat === "saison"); else if (/resultat=eq\.annule/.test(q)) l = l.filter((m) => m.resultat === "annule"); else if (/resultat\.neq\.saison/.test(q)) l = l.filter((m) => m.resultat !== "saison");
    const qui = q.match(/joueur_id=in\.\(([^)]*)\)/); if (qui) l = l.filter((m) => qui[1].split(",").includes(m.joueur_id));
    return new Response(JSON.stringify(l), { status: 200 });
  };
  const liste = nat(await lireClassement()), rangs = await Promise.all(joueurs.map((j) => lireRang(j.id)));
  test("Rivalité contestée : seul le gagnant a une ligne « annule », et pourtant même place partout", () => { assert.equal(ids(liste), "pz"); assert.deepEqual(rangs, [{ position: 1, total: 2 }, { position: null, total: 2 }, { position: 2, total: 2 }]); });
}
console.log(`classement-drix : ${n} tests OK`);
