// Calculs partagés par « Mon profil », la fiche d'un autre joueur et la page Stats.
// Lancer : node tests/profil.test.mjs   (valeurs inventées, aucun accès réseau)
import assert from "node:assert/strict";
import { accord, compte, delai, nombre, pourcent, rangEcrit, signe, JOUR } from "../src/profil/formats.js";
import * as S from "../src/profil/statsJoueur.js";
import { lireCoach, scoreJoueur, styleDeJeu } from "../src/profil/coach.js";
import { courbeDrix, courbeMoyenne, periodeDrix, periodeMoyenne } from "../src/profil/courbe.js";
import { fermerFenetre, inscrireFenetre } from "../src/profil/memoire.js";
import { filtrerDuels } from "../src/stats/calculs.js";
import { idDeLien, lienProfil, lireQrProfil, pageDeLien, versMoi } from "../src/profil/liens.js";

let n = 0;
const test = (nom, f) => { f(); n++; console.log("ok -", nom); };
const plat = (s) => String(s).replace(/[\u202f\u00a0]/g, " ");
const T = new Date(2026, 11, 25, 15, 0).getTime();   // vendredi 25 décembre 2026, 15 h
const MOI = "11111111-1111-4111-8111-111111111111", LUI = "22222222-2222-4222-8222-222222222222", TIERS = "33333333-3333-4333-8333-333333333333";

// Une manche gagnée par `w` ; mêmes champs que duels.manches_detail.
const manche = (w, l, o = {}) => ({ winner: w, loser: l, winner_volees: 10, loser_volees: 9, winner_moy: 50.1, loser_moy: 40, winner_finish: 40,
  winner_180: 0, winner_140plus: 0, winner_100plus: 0, winner_80plus: 0, winner_60plus: 0, winner_26: 0, loser_180: 0, loser_140plus: 0, loser_100plus: 0, loser_80plus: 0, loser_60plus: 0, loser_26: 0,
  winner_checkout_attempts: 2, loser_checkout_attempts: 1, ...o });
let suite = 0;
const duel = (o = {}) => {
  const { gagne = true, adv = LUI, advNom = "Lui", moiNom = "Moi", jours = 1, mm = 2, lm = 1, manches = null, inverse = false, ...reste } = o;
  const [a, b] = inverse ? [adv, MOI] : [MOI, adv];
  const sMoi = gagne ? mm : lm, sLui = gagne ? lm : mm;
  return { id: `d${String(++suite).padStart(4, "0")}`, statut: "termine", type: "drix", mode: "501", manches: mm, date: T - jours * JOUR,
    challenger_id: a, defie_id: b, challenger_pseudo: inverse ? advNom : moiNom, defie_pseudo: inverse ? moiNom : advNom,
    gagnant_id: gagne ? MOI : adv, score_challenger: inverse ? 40 : 50, score_defie: inverse ? 50 : 40,
    score_manches_challenger: inverse ? sLui : sMoi, score_manches_defie: inverse ? sMoi : sLui, manches_detail: manches, ...reste };
};
const stats = (duels, o = {}) => S.calculerStats({ duels, id: MOI, pseudo: "Moi", maintenant: T, ...o });

test("nombres à la française, sans NaN ni infini", () => {
  assert.equal(plat(nombre(1146)), "1 146"); assert.equal(plat(nombre(48.2, 1)), "48,2"); assert.equal(plat(pourcent(53)), "53 %");
  for (const x of [null, undefined, NaN, Infinity, ""]) assert.equal(nombre(x), "—");
  assert.equal(pourcent(NaN), "—"); assert.equal(plat(signe(18)), "+18"); assert.equal(plat(signe(-1250)), "−1 250"); assert.equal(signe(0), "0"); assert.equal(signe(-0.04, 1), "0,0");
});
test("accords : 0 et 1 au singulier", () => {
  assert.deepEqual([0, 1, 2].map((x) => compte(x, "match")), ["0 match", "1 match", "2 matchs"]);
  assert.equal(accord(1, "ami"), "ami"); assert.equal(compte(1, "badge"), "1 badge"); assert.equal(compte(1, "victoire"), "1 victoire");
  assert.equal(rangEcrit(1), "1ᵉʳ"); assert.equal(rangEcrit(14), "14ᵉ");
});
test("délais réels", () => {
  assert.equal(delai(T - 40 * JOUR, T), "il y a 40 jours"); assert.equal(delai(T, T), "aujourd'hui"); assert.equal(delai(T - JOUR, T), "hier");
  assert.equal(delai(T - 100 * JOUR, T), "il y a 3 mois"); assert.equal(delai(T - 800 * JOUR, T), "il y a 2 ans"); assert.equal(delai(null, T), null);
});
test("15 matchs, 8 victoires, 7 défaites = 53 %, et les matchs ne sont pas les 38 manches", () => {
  // 8 victoires et 7 défaites ; 8 matchs en 3 manches (2-1) et 7 en 2 manches (2-0) = 38 manches
  const l = Array.from({ length: 15 }, (_, i) => duel({ gagne: i < 8, jours: i + 1, lm: i < 8 ? 1 : 0 }));
  const s = stats(l);
  assert.deepEqual([s.matchs, s.victoires, s.defaites, s.tauxVictoire, s.manches.jouees], [15, 8, 7, 53, 38]);
  assert.equal(S.taux(23, 40), 58);   // 57,5 : on divise en dernier
});
test("moyenne par volée pondérée et moyenne par match ne se confondent pas", () => {
  const l = [duel({ jours: 1, mm: 1, lm: 0, score_challenger: 60, manches: [manche("Moi", "Lui", { winner_moy: 60, winner_volees: 5 })] }),
    duel({ jours: 2, mm: 1, lm: 0, score_challenger: 30, manches: [manche("Moi", "Lui", { winner_moy: 30, winner_volees: 15 })] })];
  const s = stats(l);
  assert.deepEqual(s.moyVolee, { valeur: 37.5, sur: 2, unite: "manche" });   // (60×5 + 30×15) ÷ 20
  assert.deepEqual(s.moyMatch.tous, { valeur: 45, matchs: 2, mesures: 2 });              // (60 + 30) ÷ 2
});
test("sans détail des manches : repli sur les matchs, et c'est dit", () => assert.deepEqual(stats([duel()]).moyVolee, { valeur: 50, sur: 1, unite: "match" }));
test("0 match : aucune valeur inventée", () => {
  const s = stats([]);
  assert.deepEqual([s.matchs, s.tauxVictoire, s.moyVolee, s.dernier, s.fermeture.taux, s.fermeture.meilleur, s.regularite.indice, s.decisive.taux], [0, null, null, null, null, null, null, null]);
  assert.ok(!/NaN|Infinity/.test(JSON.stringify(s)));
  const c = lireCoach(s, MOI);
  assert.deepEqual([c.pret, c.force, c.priorite, c.objectif], [false, null, null, null]); assert.equal(styleDeJeu(s), null);
});
test("un match au Cricket (sans moyenne) : pas de NaN", () => {
  const s = stats([duel({ mode: "Cricket", score_challenger: null, score_defie: null, manches_detail: null, mm: 1, lm: 0 })]);
  assert.deepEqual([s.matchs, s.tauxVictoire, s.moyVolee], [1, 100, null]); assert.ok(!/NaN/.test(JSON.stringify(s)));
});
test("cinq derniers du plus ancien au plus récent, bilan séparé sur dix", () => {
  const l = Array.from({ length: 12 }, (_, i) => duel({ gagne: i % 2 === 0, jours: i + 1 }));
  const s = stats(l);
  assert.deepEqual(s.cinq.map((v) => v.date), [5, 4, 3, 2, 1].map((j) => T - j * JOUR)); assert.equal(s.cinq.length, 5);
  assert.deepEqual([s.dix.matchs, s.dix.victoires, s.dix.defaites, s.dix.taux], [10, 5, 5, 50]);
  assert.equal(stats(l.slice(0, 3)).dix.matchs, 3);
});
test("les volées de 100 et plus comptent les 140 et les 180", () => {
  const s = stats([duel({ manches: [manche("Moi", "Lui", { winner_180: 1, winner_140plus: 2, winner_100plus: 3, winner_volees: 20, winner_26: 5 })] })]);
  assert.deepEqual([s.scoring.cent, s.scoring.tauxCent, s.scoring.tauxCentQuarante, s.scoring.taux26], [6, 30, 15, 25]);
});
test("réussite en fermeture : manches conclues ÷ volées à portée", () => {
  const s = stats([duel({ manches: [manche("Moi", "Lui", { winner_checkout_attempts: 3 }), manche("Lui", "Moi", { loser_checkout_attempts: 5 }), manche("Moi", "Lui", { winner_checkout_attempts: 2, winner_finish: 121 })] })]);
  assert.deepEqual([s.fermeture.essais, s.fermeture.conclues, s.fermeture.taux, s.fermeture.meilleur, s.fermeture.centEtPlus], [10, 2, 20, 121, 1]);
});
test("manche décisive : seulement si le perdant était à une manche du but", () => {
  const l = [duel({ mm: 3, lm: 0 }), duel({ mm: 3, lm: 2 }), duel({ mm: 2, lm: 1, gagne: false }), duel({ mm: 2, lm: 1 }), duel({ mm: 1, lm: 0 })];
  assert.deepEqual(stats(l).decisive, { jouees: 3, gagnees: 2, perdues: 1, taux: 67 });
});
test("changement de pseudo : le finish et les manches d'avant restent à lui", () => {
  const s = S.calculerStats({ duels: [duel({ moiNom: "AncienNom", manches: [manche("AncienNom", "Lui", { winner_finish: 170 })] })], id: MOI, pseudo: "NouveauNom", maintenant: T });
  assert.equal(s.fermeture.meilleur, 170); assert.equal(s.manches.gagnees, 1);
});
test("rivaux regroupés par identifiant, pas par pseudo", () => {
  const s = stats([duel({ advNom: "Zed2", jours: 1 }), duel({ advNom: "Zed", jours: 9, gagne: false }), duel({ adv: TIERS, advNom: "Zed", jours: 3 })]);
  assert.equal(s.rivaux.affrontes, 2); assert.deepEqual([s.rivaux.principal.pseudo, s.rivaux.principal.matchs], ["Zed2", 2]);
});
test("D4, D16 et D20 à égalité : les trois sont citées, avec le total observé", () => {
  const x = S.sortiesFrequentes({ 4: 3, 16: 3, 20: 3, 8: 1 });
  assert.deepEqual([x.titre, plat(x.texte), x.total], ["Sorties les plus fréquentes", "D4, D16 et D20, 3 chacune", 10]);
  assert.deepEqual([S.sortiesFrequentes({ B: 2, 5: 1 }).titre, S.sortiesFrequentes({ B: 2, 5: 1 }).texte], ["Sortie la plus fréquente", "Bull, 2 fois"]);
  assert.equal(S.sortiesFrequentes({}), null); assert.equal(S.sortiesFrequentes(null), null);
});
test("période : la première qui contient quelque chose", () => {
  const mvt = (j) => ({ date: T - j * JOUR, drix_avant: 1000, drix_apres: 1010 });
  assert.equal(periodeDrix([mvt(2)], T), "7j"); assert.equal(periodeDrix([mvt(20)], T), "30j"); assert.equal(periodeDrix([mvt(40)], T), "365j"); assert.equal(periodeDrix([mvt(500)], T), "tout"); assert.equal(periodeDrix([], T), "tout");
  const m = (j, v = 40) => ({ t: T - j * JOUR, v });
  assert.equal(periodeMoyenne([m(1), m(2)], T), "7j"); assert.equal(periodeMoyenne([m(1), m(20)], T), "30j"); assert.equal(periodeMoyenne([m(1), m(1)], T), "tout");
});
test("« 30 jours » = aujourd'hui et les 29 jours d'avant, en entier, comme la période de « Mes statistiques »", () => {
  const le = (jour, heure, o = {}) => duel({ mm: 1, lm: 0, date: new Date(2026, 11, 25 - jour, heure).getTime(), ...o }), fin = (x) => [manche("Moi", "Lui", { winner_finish: x })];
  const l = [le(0, 14, { score_challenger: 60 }), le(6, 0), le(7, 23), le(29, 0, { manches: fin(90) }), le(30, 23, { score_challenger: 40, manches: fin(120) }), le(59, 0, { score_challenger: 20 }), le(60, 23, { score_challenger: 1 })];
  const s = stats(l), m = s.moyMatch;
  assert.deepEqual([m.semaine.matchs, m.mois.matchs, filtrerDuels({ officiels: l, periode: "30j", maintenant: T }).duels.length], [3, 4, 4]);   // sept fois 24 h pour la semaine, comme la courbe du DRIX ; il y a 30 jours à 23 h : moins de 30 × 24 h, mais le 31e jour
  assert.deepEqual([s.fermeture.meilleur, s.fermeture.meilleur30, s.fermeture.essais, s.fermeture.essais30], [120, 90, 4, 2]);
  assert.equal(m.progression30, m.mois.valeur - 30);   // les 30 jours d'avant : 40 et 20, sans le match du 61e jour
});
test("courbes : bornes, variation, une seule valeur", () => {
  const c = courbeDrix([{ date: T - 3 * JOUR, drix_avant: 1100, drix_apres: 1120 }, { date: T - JOUR, drix_avant: 1120, drix_apres: 1146 }], 1146, "7j", T);
  assert.deepEqual([c.variation, c.nb, c.points[0].v, c.points.at(-1).v], [46, 2, 1100, 1146]); assert.ok(c.bas <= 1100 && c.haut >= 1146);
  assert.equal(courbeDrix([], 1000, "7j", T), null); assert.equal(courbeMoyenne([{ t: T, v: 50 }], "7j", T), null);
  const m = courbeMoyenne([{ t: T - 2 * JOUR, v: 40 }, { t: T - 2 * JOUR, v: 60 }, { t: T, v: 45 }], "7j", T);
  assert.deepEqual([m.points.map((p) => p.v), m.nb, m.variation], [[50, 45], 3, -5]);
});
test("rang, écart, progression", () => {
  assert.equal(plat(S.texteRang({ position: 14, total: 181 })), "14ᵉ sur 181"); assert.equal(S.texteRang(null), "Non classé"); assert.equal(S.texteRang({ position: null, total: 181 }), "Non classé");
  assert.equal(plat(S.texteEcart(1146, 1000)), "Il te devance de 146 DRIX"); assert.equal(plat(S.texteEcart(1000, 1146)), "Tu le devances de 146 DRIX"); assert.equal(S.texteEcart(1000, 1000), "Même DRIX");
  assert.equal(S.texteEcart(1000, null), null); assert.equal(S.texteEcart(undefined, 1000), null);
  assert.equal(plat(S.texteProgression({ restant: 154, prochain: { titre: "Expert" } })), "Encore 154 DRIX pour passer Expert"); assert.equal(S.texteProgression({ pct: 100, prochain: null }), "Grade maximal atteint");
  assert.deepEqual([S.borne(-5), S.borne(140), S.borne(NaN), S.borne(23)], [0, 100, 0, 23]);
});
test("face-à-face : seulement nos matchs, dans les deux sens", () => {
  const l = [duel({ jours: 1 }), duel({ jours: 2, gagne: false, inverse: true }), duel({ jours: 3, adv: TIERS }), duel({ jours: 4, mm: 3, lm: 0 }), duel({ jours: 0, statut: "accepte", gagnant_id: null })];
  const f = S.faceAFace(l, MOI, LUI);
  assert.deepEqual([f.matchs, f.victoires, f.defaites, f.maMoyenne, f.saMoyenne, `${f.plusLarge.moi}-${f.plusLarge.lui}`], [3, 2, 1, 50, 40, "3-0"]);
  assert.equal(S.faceAFace(l, MOI, "44444444-4444-4444-8444-444444444444").matchs, 0);
  assert.equal(S.defisEnCours(l, MOI, LUI).length, 1); assert.equal(S.defisEnCours(l, MOI, TIERS).length, 0);
});
test("enjeu d'un match classé : même règle que le calcul officiel", () => {
  assert.deepEqual(S.enjeuDrix(1000, 1000, 1), { gain: 16, perte: 16 }); assert.deepEqual(S.enjeuDrix(1000, 1000, 3), { gain: 48, perte: 48 });
  assert.deepEqual(S.enjeuDrix(1600, 1000, 1), { gain: 7, perte: 31 });
});
test("dangerosité : la somme des morceaux redonne le calcul officiel", () => {
  // Copie de référence de scoreDanger (AppJoueurs.jsx), alignée sur la vue SQL : ne pas la « corriger » ici.
  const officiel = ({ winRate, formePct, drix, avgReel, checkoutPct, n180 }) => Math.min(100, Math.round(winRate * 0.30 + formePct * 20 + Math.min(20, Math.max(0, (drix - 900) / 50)) + (avgReel != null ? Math.min(15, Math.max(0, (avgReel - 30) / 3)) : 0) + (checkoutPct != null ? Math.min(10, checkoutPct / 10) : 0) + Math.min(5, n180)));
  for (const x of [{ winRate: 53, formePct: 0.6, drix: 1146, avgReel: 48, checkoutPct: 33, n180: 2 }, { winRate: 100, formePct: 1, drix: 4000, avgReel: 120, checkoutPct: 100, n180: 50 }, { winRate: 0, formePct: 0, drix: 500, avgReel: null, checkoutPct: null, n180: 0 }])
    assert.equal(S.composantesDanger(x).total, officiel(x));
});
test("variation d'un match annulé : on garde celle du match, pas le remboursement", () => assert.deepEqual(S.variationsParDuel([{ duel_id: 1, variation: -18, resultat: "annule" }, { duel_id: 1, variation: 18, resultat: "victoire" }, { duel_id: null, variation: 5 }]), { 1: 18 }));
test("coach : échantillon minimum, une priorité, un exercice qui existe", () => {
  const faible = Array.from({ length: 6 }, (_, i) => duel({ jours: i + 1, manches: [manche("Moi", "Lui", { winner_checkout_attempts: 5 })], mm: 1, lm: 0 }));
  const c = lireCoach(stats(faible), MOI);
  assert.equal(c.priorite.cle, "fermeture"); assert.equal(c.exercice.page, "horloge-double"); assert.match(plat(c.objectif), /^Dépasser 20 % de réussite en fermeture/);
  assert.equal(lireCoach(stats(faible.slice(0, 1)), MOI).priorite, null);   // 5 essais seulement : on ne conclut pas
  const v26 = Array.from({ length: 6 }, (_, i) => duel({ jours: i + 1, manches: [manche("Moi", "Lui", { winner_26: 4, winner_checkout_attempts: 1 })], mm: 1, lm: 0 }));
  const c26 = lireCoach(stats(v26), MOI);
  assert.equal(c26.priorite.cle, "volees26"); assert.equal(c26.exercice.page, "double-down"); assert.match(plat(c26.objectif), /^Descendre sous 40 %/);
  const bon = Array.from({ length: 6 }, (_, i) => duel({ jours: i + 1, manches: [manche("Moi", "Lui", { winner_checkout_attempts: 1 })], mm: 1, lm: 0 }));
  const cb = lireCoach(stats(bon), MOI);
  assert.equal(cb.priorite, null); assert.equal(cb.exercice.nom, "Choisir un entraînement"); assert.equal(cb.force.cle, "fermeture");
});
test("score joueur et note : calcul d'origine", () => {
  assert.deepEqual(scoreJoueur({ winRate: 53, moyenneMatch: 48.2, checkoutPct: 33, meilleurFinish: 80, serie: { type: "victoires", enCours: 2 }, parties: 15 }), { score: 50, note: "C" });
  assert.equal(scoreJoueur({}).score, 1);
});
test("ma fiche publique mène à mon espace, par l'identifiant", () => {
  assert.equal(versMoi(`profil-joueur-${MOI}`, MOI), "mon-profil"); assert.equal(versMoi(`profil-joueur-${LUI}`, MOI), `profil-joueur-${LUI}`);
  assert.equal(versMoi(`profil-joueur-${MOI}`, null), `profil-joueur-${MOI}`); assert.equal(versMoi("drix", MOI), "drix"); assert.equal(versMoi("profil-joueur-undefined", undefined), "profil-joueur-undefined");
});
test("QR : le lien et les anciens codes sont lus, rien d'autre", () => {
  const l = lienProfil(MOI, "https://exemple.test");
  assert.equal(l, `https://exemple.test/#j=${MOI}`); assert.deepEqual(lireQrProfil(l), { id: MOI, pseudo: null }); assert.equal(idDeLien(`#j=${MOI}`), MOI);
  assert.deepEqual(lireQrProfil(JSON.stringify({ app: "dartpoint", v: 1, id: MOI, pseudo: "Moi" })), { id: MOI, pseudo: "Moi" });
  for (const x of ["bonjour", "{}", "null", "https://exemple.test/#t=123456", "https://exemple.test/#j=pasunid", JSON.stringify({ app: "autre", id: MOI })]) assert.equal(lireQrProfil(x), null);
});
// ── Défauts trouvés à la relecture croisée du 25/12/2026 ──
test("match en ligne : une mesure jamais notée n'est ni un zéro ni un diviseur", () => {
  // Le mode en ligne n'enregistre ni les 60+, 80+ et 26, ni les 100+ et 140+ du perdant.
  const enLigne = (g) => ({ winner: g ? "Moi" : "Lui", loser: g ? "Lui" : "Moi", winner_volees: 10, loser_volees: 10, winner_moy: 50, loser_moy: 40, winner_180: 0, winner_140plus: 1, winner_100plus: 2, loser_180: 1 });
  const s = stats([duel({ manches: [enLigne(true), enLigne(false)] })]).scoring;
  assert.deepEqual([s.n60, s.n80, s.n26, s.taux26], [null, null, null, null]);
  assert.deepEqual([s.n180, s.cent, s.voleesCent, s.tauxCent], [1, 3, 10, 30]);   // la manche perdue ne compte pas dans le taux
  const mixte = stats([duel({ manches: [enLigne(true), manche("Moi", "Lui", { winner_26: 2 })] })]).scoring;
  assert.deepEqual([mixte.n26, mixte.volees26, mixte.taux26], [2, 10, 20]);
});
test("records de DRIX : ni match annulé, ni geste de l'administrateur", () => {
  const m = (variation, o = {}) => ({ variation, date: T - 2 * JOUR, drix_avant: 1000, drix_apres: 1000 + variation, resultat: variation > 0 ? "victoire" : "defaite", ...o });
  const d = S.statsDrix([m(-96, { duel_id: 1 }), m(96, { duel_id: 1, resultat: "annule", date: T - JOUR }), m(16, { duel_id: 2 }), m(200, { adversaire_pseudo: "Admin" })], { drix: 1216, maintenant: T });
  assert.deepEqual([d.meilleurGain, d.pirePerte, d.pireJour], [16, null, null]);
});
test("nouvelle saison : le retour à 1 000 n'est pas une perte", () => {
  const l = [{ date: T - 120 * JOUR, drix_avant: 1784, drix_apres: 1800, variation: 16 }, { date: T - 110 * JOUR, drix_avant: 1800, drix_apres: 1000, variation: -800, resultat: "saison" }, { date: T - 2 * JOUR, drix_avant: 1000, drix_apres: 1016, variation: 16 }];
  const semaine = courbeDrix(l, 1016, "7j", T), an = courbeDrix(l, 1016, "365j", T);
  assert.deepEqual([semaine.variation, semaine.saison, semaine.points[0].v], [16, false, 1000]);
  assert.deepEqual([an.variation, an.saison, an.nb, an.points.map((p) => p.v)], [32, true, 2, [1784, 1800, 1800, 1000, 1016, 1016]]);
  assert.equal(periodeDrix(l.slice(0, 2), T), "365j", "la remise n'est pas un match");
  // Saison ouverte par une doublette (score changé sans ligne) : le premier match part de 1 028.
  const d = [l[0], l[1], { date: T - 10 * JOUR, drix_avant: 1028, drix_apres: 1044, variation: 16 }]; ["365j", "tout"].forEach((p) => assert.equal(courbeDrix(d, 1044, p, T).variation, 60)); assert.equal(courbeDrix(l.slice(0, 2), 1028, "365j", T).variation, 44);
});
test("inactif depuis 40 jours, tous ses matchs le même mois : sa courbe s'affiche, jour par jour", () => {
  const l = [41, 42, 43, 44].map((j) => ({ t: T - j * JOUR, v: 40 + j / 10 }));
  const p = periodeMoyenne(l, T), c = courbeMoyenne(l, p, T);
  assert.equal(p, "365j"); assert.deepEqual([c.points.length, c.unite, c.nb], [4, "jour", 4]);
  assert.equal(courbeMoyenne([...l, { t: T - 80 * JOUR, v: 30 }], "365j", T).unite, "mois");
});
test("coach : jamais d'objectif impossible, jamais de diagnostic sur un seul match", () => {
  const cricket = Array.from({ length: 5 }, (_, i) => duel({ jours: i + 1, mode: "Cricket", score_challenger: null, score_defie: null, mm: 1, lm: 0 }));
  assert.equal(lireCoach(stats(cricket), MOI).objectif, null);   // et pas « Dépasser 100 % de victoires »
  const debutant = Array.from({ length: 3 }, (_, i) => duel({ jours: i + 1, mm: 1, lm: 0, manches: [manche("Moi", "Lui", { winner_volees: 12, winner_checkout_attempts: 1 })] }));
  assert.equal(lireCoach(stats(debutant), MOI).objectif, null);  // et pas « Descendre sous 0 % »
  const seul = lireCoach(stats([duel({ manches: [manche("Moi", "Lui", { winner_volees: 35, winner_26: 2 })] })]), MOI);
  assert.deepEqual([seul.pret, seul.force, seul.priorite], [false, null, null]);
});
test("« 12 fois 180 », jamais « 12 180 »", () => {
  const l = [10, 60, 15, 55, 20, 40].map((moy, i) => duel({ jours: i + 1, mm: 1, lm: 0, gagne: i % 2 === 0, manches: [i % 2 === 0 ? manche("Moi", "Lui", { winner_180: 2, winner_moy: moy, winner_checkout_attempts: 0 }) : manche("Lui", "Moi", { loser_180: 2, loser_moy: moy, loser_checkout_attempts: 0 })] }));
  assert.equal(plat(lireCoach(stats(l), MOI).force.fait), "12 fois 180 en 6 manches");
  assert.equal(S.composantesDanger({ n180: 3 }).lignes.at(-1).detail, "3 fois 180");
});
test("lien partagé : profil, tournoi, ou rien", () => {
  assert.equal(pageDeLien(`#j=${MOI}`), `profil-joueur-${MOI}`); assert.equal(pageDeLien("#t=abc"), "tournoi-potes-abc");
  for (const x of ["", "#t=", "#j=1", "#autre", null]) assert.equal(pageDeLien(x), null);
});
test("« Retour » ferme la dernière fenêtre ouverte, puis laisse passer", () => {
  const vus = [], a = inscrireFenetre(() => vus.push("a")), b = inscrireFenetre(() => vus.push("b"));
  assert.equal(fermerFenetre(), true); b(); assert.equal(fermerFenetre(), true); a();
  assert.equal(fermerFenetre(), false); assert.deepEqual(vus, ["b", "a"]);
});

test("le Cricket n'a pas de moyenne : il n'est pas compté dans « 52 de moyenne sur 1 match »", () => {
  const l = [duel({ jours: 0, manches: null, score_challenger: 52 }), ...[0, 0, 0].map(() => duel({ jours: 0, mode: "Cricket", score_challenger: null, score_defie: null, mm: 1, lm: 0 }))];
  assert.deepEqual(stats(l).moyMatch.jour, { valeur: 52, matchs: 4, mesures: 1 });
});
test("coach : « 1 gagnée sur 5 », « 0 gagnée sur 5 », et un conseil qui ne contredit pas le point fort", () => {
  const cas = (nb) => Array.from({ length: 5 }, (_, i) => duel({ jours: i + 1, gagne: true, mm: 2, lm: 1, manches: (i < nb ? [1, 0, 1] : [0, 1, 1]).map((g) => (g ? manche("Moi", "Lui", { winner_checkout_attempts: 0 }) : manche("Lui", "Moi", { loser_checkout_attempts: 0 }))) }));
  for (const [nb, phrase] of [[1, "1 gagnée sur 5"], [0, "0 gagnée sur 5"]]) { const c = lireCoach(stats(cas(nb)), MOI); assert.deepEqual([c.priorite.nom, plat(c.priorite.fait)], ["Première manche", phrase]); }
});
test("l'accord suit le chiffre affiché : « +2,0 points », « +1,9 point »", () => {
  const ecrit = (v) => plat(`${signe(v, 1)} ${accord(Number(v.toFixed(1)), "point")}`);
  assert.deepEqual([1.96, -1.97, 1.94, 0.4].map(ecrit), ["+2,0 points", "−2,0 points", "+1,9 point", "+0,4 point"]);
});

test("écart de la courbe : une doublette compte, et retomber pile sur 1 000 n'est pas une remise", () => {
  const m = (j, avant, v) => ({ date: T - j * JOUR, drix_avant: avant, drix_apres: avant + v, variation: v });
  assert.equal(courbeDrix([m(3, 1100, 10), m(1, 1142, 8)], 1150, "7j", T).variation, 50); assert.equal(courbeDrix([m(3, 1100, 10)], 1142, "7j", T).variation, 42);
  const c = courbeDrix([m(4, 1000, 16), m(1, 1000, 16)], 1016, "7j", T); assert.deepEqual([c.variation, c.saison], [16, false]); assert.equal(courbeDrix([m(3, 1000, 16)], 1000, "7j", T).variation, 0);
  assert.equal(courbeDrix([m(20, 1100, 10)], 1110, "7j", T).variation, 0);
});
console.log(`\n${n} contrôles passés`);
