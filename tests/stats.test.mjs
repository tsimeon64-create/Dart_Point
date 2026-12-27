// Calculs de « Mes statistiques ». Lancer : node tests/stats.test.mjs   (valeurs inventées, aucun accès réseau)
import assert from "node:assert/strict";
import { calculerStats, moyennePossible, sortiesFrequentes, vueDuel } from "../src/profil/statsJoueur.js";
import { JOUR, dateCourte } from "../src/profil/formats.js";
import * as C from "../src/stats/calculs.js";
import { bilanMatch } from "../src/duel/bilan.js";

let n = 0;
const test = (nom, f) => { f(); n++; console.log("ok -", nom); };
const T = new Date(2026, 11, 26, 15, 0).getTime();
const MOI = "11111111-1111-4111-8111-111111111111", RIVAL = "22222222-2222-4222-8222-222222222222";
const manche = (gagnee, o = {}, adv = "Rival") => {
  const c = gagnee ? "winner" : "loser", x = gagnee ? "loser" : "winner";
  const moi = { volees: 10, moy: 40, 180: 0, "140plus": 0, "100plus": 1, "80plus": 1, "60plus": 2, 26: 1, max: 100, flech: 30, checkout_attempts: 4, ...o.moi };
  const m = { winner: gagnee ? "Moi" : adv, loser: gagnee ? adv : "Moi", winner_finish: gagnee ? 40 : 32, reste_loser: 80, ...o.manche };
  Object.entries(moi).forEach(([k, v]) => { if (v !== undefined) m[`${c}_${k}`] = v; });
  Object.entries({ volees: 9, moy: 45, checkout_attempts: 1, ...o.lui }).forEach(([k, v]) => { m[`${x}_${k}`] = v; });
  return m;
};
let suite = 0;
const duel = ({ gagne = true, jours = 1, date, manches = [manche(gagne)], adv = RIVAL, advNom = "Rival", ...o } = {}) => ({
  id: `d${String(++suite).padStart(4, "0")}`, statut: "termine", type: "drix", mode: "501", manches: 1, date: date ?? T - jours * JOUR, challenger_id: MOI, defie_id: adv, challenger_pseudo: "Moi", defie_pseudo: advNom,
  gagnant_id: gagne ? MOI : adv || "x", score_challenger: 40, score_defie: 45, score_manches_challenger: gagne ? 1 : 0, score_manches_defie: gagne ? 0 : 1, manches_detail: manches, ...o });
const stats = (duels) => calculerStats({ duels, id: MOI, pseudo: "Moi", maintenant: T });
const vues = (duels) => stats(duels).vues;
const filtrer = (officiels, periode, o = {}) => C.filtrerDuels({ officiels, periode, maintenant: T, ...o });
const serie = (nb, o = {}) => Array.from({ length: nb }, (_, i) => duel({ jours: i + 1, ...o }));

// ── Les observations de l'audit, refaites avec des matchs inventés qui donnent les mêmes totaux ──
// 38 manches, 449 volées, 17 297 points, 156 volées à portée de sortie, 19 conclues, 8 victoires et 7 défaites.
const audit = () => {
  const vol = Array.from({ length: 38 }, (_, i) => (i < 31 ? 12 : 11)), pts = 17297 - 361.2;   // la manche impossible vaut 180,6 × 2
  vol[0] = 2; vol[1] = 449 - vol.reduce((a, b, i) => (i === 1 ? a : a + b), 0);
  const reste = vol.slice(1).reduce((a, b) => a + b, 0), moy = pts / reste; let k = 0, essais = 156;
  const uneManche = (gagnee) => {
    const i = k++, a = i === 37 ? essais : i === 0 ? 0 : i < 9 ? 5 : 4; essais -= a;
    if (i === 0) return manche(true, { moi: { volees: 2, moy: 180.6, flech: 5, 180: 1, "140plus": 0, "100plus": 1, "80plus": 0, "60plus": 0, 26: 0, max: 180, checkout_attempts: 0 }, manche: { winner_finish: 121 } });
    return manche(gagnee, { moi: { volees: vol[i], moy, flech: vol[i] * 3, checkout_attempts: a } });
  };
  // Le 301 impossible (1 manche), puis 7 victoires et 7 défaites : 20 manches gagnées en tout, dont 19 avec une tentative.
  const l = [duel({ jours: 84, mode: "301", manches: [uneManche(true)], score_challenger: 180.6 })];
  const plan = [["V", "GG"], ["D", "PP"], ["V", "GPG"], ["D", "GPP"], ["V", "GG"], ["D", "PGP"], ["V", "GPG"], ["D", "GPP"], ["V", "GPG"], ["D", "PP"], ["V", "GPG"], ["D", "PGP"], ["V", "GG"], ["D", "PGP"]];
  plan.forEach(([r, m], i) => l.push(duel({ gagne: r === "V", jours: 10 + i, manches: [...m].map((x) => uneManche(x === "G")), score_challenger: 38.6,
    score_manches_challenger: [...m].filter((x) => x === "G").length, score_manches_defie: [...m].filter((x) => x === "P").length })));
  return l;
};
test("audit : 17 297 points en 449 volées = 38,5 points par volée", () => {
  const s = stats(audit());
  assert.deepEqual([s.scoring.points, s.scoring.volees, s.manches.detaillees], [17297, 449, 38]); assert.equal(s.moyVolee.valeur.toFixed(1), "38.5"); assert.equal(s.moyVolee.valeur.toFixed(4), (17297 / 449).toFixed(4));
});
test("audit : 19 sorties sur 156 volées à portée = 12 %, 8 victoires et 7 défaites = 53 %", () => {
  const s = stats(audit()); assert.deepEqual([s.fermeture.conclues, s.fermeture.essais, s.fermeture.taux], [19, 156, 12]); assert.deepEqual([s.matchs, s.victoires, s.defaites, s.tauxVictoire], [15, 8, 7, 53]);
});
test("audit : le 301 en 5 fléchettes sort des records et de la moyenne par match, pas des points par volée", () => {
  const l = audit(), s = stats(l), r = C.records(s.vues, "Moi");
  assert.equal(s.ecartees.length, 1); assert.deepEqual([s.ecartees[0].vue.duel.mode, s.ecartees[0].manche], ["301", 0]); assert.equal(s.ecartees[0].vue.moy, null);
  assert.ok(s.moyMatch.meilleurMatch < 50 && s.moyMatch.meilleureManche < 50 && r.match.valeur < 50 && r.manche.valeur < 50); assert.equal(s.moyMatch.tous.mesures, 14);
  assert.equal(s.fermeture.meilleur, 121); assert.equal(r.sortie.valeur, 121); assert.deepEqual([r.volee.valeur, r.maximums.valeur], [180, 1]);   // le finish et le 180 sont réels
  assert.equal(C.moyenneExacte(s.vues, "Moi").flechettes, 447 * 3);   // ses 5 fléchettes sont fausses : hors du calcul exact
});
test("limite d'une manche : 167 en 501, 150,5 en 301, 180 pour une manche perdue", () => {
  assert.deepEqual([moyennePossible(167, "501", true), moyennePossible(167.01, "501", true), moyennePossible(150.5, 301, true), moyennePossible(150.6, "301", true)], [true, false, true, false]);
  assert.deepEqual([moyennePossible(180, "301", false), moyennePossible(180.6, "301", false), moyennePossible(null, "501", true), moyennePossible(undefined, "Cricket", true)], [true, false, true, true]);
});
test("match à moitié faux : sa moyenne est refaite avec les autres manches ; sans détail, elle est écartée", () => {
  const v = vueDuel(duel({ mode: "301", manches: [manche(true, { moi: { moy: 200, volees: 2 } }), manche(false, { moi: { moy: 40, volees: 6 } }), manche(true, { moi: { moy: 60, volees: 2 } })], score_challenger: 90 }), MOI, "Moi");
  assert.deepEqual([v.moy, v.ecartees], [45, [0]]);   // (40 × 6 + 60 × 2) ÷ 8
  const nu = vueDuel(duel({ mode: "301", manches: null, score_challenger: 180.6 }), MOI, "Moi"); assert.deepEqual([nu.moy, nu.ecartees], [null, [null]]);
  assert.equal(vueDuel(duel({ manches: null, score_challenger: 62 }), MOI).moy, 62);
});
test("D4, D16 et D20 à 3 : trois ex æquo, aucun favori unique", () => {
  const s = sortiesFrequentes({ 20: 3, 16: 3, 4: 3, 8: 1 }); assert.deepEqual(s.premiers.map((x) => x.nom), ["D4", "D16", "D20"]); assert.equal(s.total, 10); assert.equal(s.titre, "Sorties les plus fréquentes");
});

// ── Mode ──
test("modes : 501 et 301 ensemble par défaut, Cricket à part, filtre absent si un seul mode", () => {
  const l = [duel(), duel({ mode: 301 }), duel({ mode: "Cricket", manches: null, score_challenger: null })];
  assert.deepEqual(C.choixModes(l), [["x01", "501 + 301"], ["501", "501"], ["301", "301"], ["Cricket", "Cricket"]]); assert.equal(C.modeActif(null, C.choixModes(l)), "x01");
  assert.deepEqual([filtrer(l, "tout").duels.length, filtrer(l, "tout", { mode: "301" }).duels.length, filtrer(l, "tout", { mode: "Cricket" }).duels.length], [2, 1, 1]);
  assert.deepEqual(C.choixModes([duel()]), [["501", "501"]]); assert.equal(C.modeActif("x01", C.choixModes([duel()])), "501");
});
test("Cricket seul : c'est le mode affiché, sans moyenne ni tranche ni point de courbe inventés", () => {
  const l = [1, 2, 3].map((j) => duel({ mode: "Cricket", jours: j, manches: null, score_challenger: null })), choix = C.choixModes(l), v = vues(l);
  assert.deepEqual([choix.length, C.modeActif(null, choix), filtrer(l, "10", { mode: "Cricket" }).duels.length], [1, "Cricket", 3]);
  assert.deepEqual([stats(l).moyVolee, C.moyenneExacte(v), C.neufPremieres(v), C.tranches(v), C.records(v).match], [null, null, null, null, null]);
  assert.equal(C.pointsCourbe("volee", { vues: v }).length, 0); assert.equal(C.pointsCourbe("sortie", { vues: v }).length, 0); assert.equal(C.pointsCourbe("victoires", { vues: v }).length, 3);
});

// ── Périodes ──
test("10 derniers : le mode est filtré avant de couper, abandons et contestations exclus", () => {
  const l = [...serie(12), ...Array.from({ length: 6 }, (_, i) => duel({ mode: "Cricket", jours: i / 10 })), duel({ jours: 0, statut: "abandonne" }), duel({ jours: 0, statut: "conteste" }), duel({ jours: 0, gagnant_id: null })];
  const f = filtrer(l, "10"); assert.equal(f.duels.length, 10); assert.ok(f.duels.every((d) => d.mode === "501")); assert.deepEqual([f.fin, f.debut], [T - JOUR, T - 10 * JOUR]);
});
test("période d'avant : même taille ou rien", () => {
  assert.equal(filtrer(serie(16), "10").precedents, null); assert.equal(filtrer(serie(19), "10").precedents, null);
  const p = filtrer(serie(20), "10").precedents; assert.deepEqual([p.duels.length, p.fin, p.debut], [10, T - 11 * JOUR, T - 20 * JOUR]);
  assert.equal(filtrer(serie(30), "saison", { debutSaison: T - 20 * JOUR }).precedents, null); assert.equal(filtrer(serie(30), "tout").precedents, null);
});
test("30 jours : aujourd'hui et les 29 jours d'avant, au jour près", () => {
  const debut = new Date(2026, 10, 27).getTime(), l = [duel({ date: debut }), duel({ date: debut - 1 }), duel({ jours: 0 })], f = filtrer(l, "30j");
  assert.equal(f.duels.length, 2); assert.equal(f.debut, debut); assert.equal(dateCourte(f.debut), "27 nov. 2026"); assert.equal(f.precedents, null, "il ne jouait pas encore avant ces 30 jours-là");
  const p = filtrer([...l, duel({ jours: 70 })], "30j").precedents; assert.equal(p.duels.length, 1); assert.deepEqual([dateCourte(p.debut), dateCourte(p.fin)], ["28 oct. 2026", "26 nov. 2026"]);
  assert.equal(filtrer([duel({ jours: 0 }), duel({ jours: 70 })], "30j").precedents, null, "aucun match dans la période d'avant");
});
test("saison : à partir du début de saison, ou de la remise à zéro si elle est plus récente", () => {
  const l = serie(30), debut = T - 12 * JOUR; assert.equal(filtrer(l, "saison", { debutSaison: debut }).duels.length, 12);
  const f = filtrer(l, "saison", { debutSaison: debut, resetAt: T - 5 * JOUR }); assert.deepEqual([f.duels.length, f.debut], [5, T - 5 * JOUR]);
});
test("changer de période vite : chaque résultat ne dépend que de son filtre", () => {
  const l = [...serie(25), ...serie(4, { mode: "301" })], avant = JSON.stringify(l), lire = (p, m) => filtrer(l, p, { mode: m }).duels.map((d) => d.id).join();
  const seul = ["10", "30j", "tout"].map((p) => lire(p, "x01")); lire("tout", "301"); lire("10", "501"); assert.deepEqual(["10", "30j", "tout"].map((p) => lire(p, "x01")), seul); assert.equal(JSON.stringify(l), avant, "la liste n'est pas modifiée");
});
test("nouveau profil : rien, sans NaN", () => {
  const f = filtrer([], "10"); assert.deepEqual([f.duels, f.debut, f.fin, f.precedents], [[], null, null, null]); assert.deepEqual(C.choixModes([]), []); assert.equal(C.modeActif(null, []), "x01");
  assert.deepEqual([C.moyenneExacte([]), C.neufPremieres([]), C.tranches([]), C.records([]).jour, C.enTete([], (r) => r.n)], [null, null, null, null, null]); assert.deepEqual(C.pointsCourbe("drix", { vues: [] }), []);
});

// ── Mesures ──
test("moyenne à 3 fléchettes : vrais points sur vraies fléchettes, manche perdue comprise", () => {
  const v = vues([duel({ manches: [manche(true, { moi: { flech: 23 } }), manche(false, { moi: { flech: 21 }, manche: { reste_loser: 141 } }), manche(true, { moi: { flech: undefined } })] })]), m = C.moyenneExacte(v, "Moi");
  assert.deepEqual([m.points, m.flechettes, m.manches], [501 + 360, 44, 2]); assert.equal(m.valeur, (3 * 861) / 44);
  assert.equal(C.moyenneExacte(vues([duel({ manches: [manche(false, { manche: { reste_loser: undefined } })] })]), "Moi"), null);
});
test("9 premières fléchettes : on additionne, on ne fait pas une moyenne de moyennes", () => {
  const m = C.neufPremieres(vues([duel({ manches: [manche(true, { moi: { f9_pts: 180, f9_flech: 9 } }), manche(true, { moi: { f9_pts: 100, f9_flech: 6 } }), manche(true)] })]), "Moi"); assert.deepEqual(m, { valeur: 56, manches: 2 });
});
test("tranches : exclusives, « 0 à 59 » par différence, manche mal mesurée laissée de côté", () => {
  const enLigne = manche(true, { moi: { "80plus": undefined, "60plus": undefined } }), t = C.tranches(vues([duel({ manches: [manche(true), manche(false, { moi: { 180: 2, volees: 12, flech: 36 } }), enLigne] })]), "Moi");
  assert.deepEqual(t.liste.map((x) => x.n), [6 + 6, 4, 2, 2, 0, 2]); assert.deepEqual([t.volees, t.manches, t.sans], [22, 2, 1]); assert.equal(t.liste.reduce((a, x) => a + x.n, 0), t.volees);
  assert.equal(C.tranches(vues([duel({ manches: [enLigne] })]), "Moi"), null);
  assert.equal(C.tranches(vues([duel({ manches: [manche(true, { moi: { volees: 3, flech: 9 } })] })]), "Moi").liste[0].n, 0, "jamais négatif");
});
// ── Un même match, trois écrans : la fin du match, sa fiche, « Mes statistiques » ──
// Volées jouées à la suite, joueur contre joueur : 60 = une volée de 3 fléchettes, [40, 1] = une sortie dès la
// 1re, [0, 2, "bust"] = une volée perdue. Même détail de manche que buildMancheDetail (AppJeux.jsx).
const jouer = (volees, { premier = 1, passages = true, depart = 501 } = {}) => {
  const j = ["Moi", "Rival"].map((nom) => ({ nom, tours: [], flechettes: 0, totalPoints: 0, busts: 0, manchesGagnees: 0 })), manches = []; let gagnantIdx = null, actif = 0, ici = [];
  const neuve = () => { ici = j.map(() => ({ tours: [], fl: 0, busts: 0, reste: depart })); }; neuve();
  for (const x of volees) {
    assert.equal(gagnantIdx, null, "le match est déjà fini"); const [v, fl = 3, bust] = [x].flat(), p = ici[actif], g = j[actif]; p.fl += fl; g.flechettes += fl;
    if (bust) { p.busts++; g.busts++; } else { p.tours.push(v); g.tours.push(v); g.totalPoints += v; p.reste -= v; }
    if (p.reste) { actif = 1 - actif; continue; }
    const m = { winner: g.nom, loser: j[1 - actif].nom, reste_loser: ici[1 - actif].reste, winner_finish: v, winner_dbl: null };
    [[p, "winner"], [ici[1 - actif], "loser"]].forEach(([c, cote]) => {
      const nb = (a, b) => c.tours.filter((t) => t >= a && t <= b).length, pts = c.tours.reduce((a, b) => a + b, 0);
      const champs = { volees: Math.round(c.fl / 3), flech: c.fl, moy: c.fl ? Math.round((pts / c.fl) * 300) / 100 : 0, 180: nb(180, 180), "140plus": nb(140, 179), "100plus": nb(100, 139), "80plus": nb(80, 99), "60plus": nb(60, 79), 26: nb(26, 26), max: Math.max(0, ...c.tours), checkout_attempts: 0, ...(passages ? { passages: c.tours.length + c.busts } : {}) };
      Object.entries(champs).forEach(([k, x2]) => { m[`${cote}_${k}`] = x2; });
    });
    manches.push(m); g.manchesGagnees++; neuve(); if (g.manchesGagnees === premier) gagnantIdx = actif; else actif = manches.length % 2;
  }
  return { noms: ["Moi", "Rival"], joueurs: j, manches, gagnantIdx, scores: j.map((x) => x.manchesGagnees), moyennes: j.map((x) => (3 * x.totalPoints) / x.flechettes) };
};
const totaux = (m) => [0, 1].map((i) => {
  const d = duel({ gagne: m.gagnantIdx === 0, manches: m.manches, score_challenger: m.moyennes[0], score_defie: m.moyennes[1], score_manches_challenger: m.scores[0], score_manches_defie: m.scores[1] });
  const s = calculerStats({ duels: [d], id: [MOI, RIVAL][i], pseudo: m.noms[i], maintenant: T }), t = C.tranches(s.vues, m.noms[i]), x = C.moyenneExacte(s.vues, m.noms[i]);
  const de = (f) => [f.volees, f.flechettes, Math.round(f.points)];
  return { fin: de(bilanMatch(m).stats[i]), relu: de(bilanMatch({ ...m, joueurs: null }).stats[i]), stats: de(s.scoring), exact: [t.volees, x.flechettes, x.points], tranches: t.liste.map((l) => l.n), somme: t.liste.reduce((a, l) => a + l.n, 0), bas: m.joueurs[i].tours.filter((v) => v < 60).length + m.joueurs[i].busts, s };
});
const NUL = [0, 3], RATE = [0, 3, "bust"];
const MATCHS = {
  "sortie dès la 1re fléchette": [[100, 60, 100, 60, 81, 60, 100, 60, 80, 60, [40, 1]]],
  "sortie à la 2e": [[100, 60, 100, 60, 81, 60, 100, 60, 80, 60, [40, 2]]],
  "sortie à la 3e": [[100, 60, 100, 60, 81, 60, 100, 60, 80, 60, 40]],
  "volée nulle et bust de 3 fléchettes": [[180, 60, 180, 26, NUL, 100, 101, RATE, RATE, 140, [40, 2]]],
  "gagné par l'autre": [[60, 180, 60, 180, 45, 101, RATE, [40, 1]]],
  "premier à 2, quatre sorties courtes": [[180, 60, 180, 60, 101, 60, [40, 1], /* 2 */ 140, 60, 140, 60, 140, 60, 41, 60, [40, 2], /* 3 */ 180, 26, 180, 26, 101, 26, [40, 1]], { premier: 2 }],
};
test("même match : volées, fléchettes et points identiques à la fin du match, dans sa fiche et dans les stats", () => {
  for (const passages of [true, false]) for (const [nom, [volees, o]] of Object.entries(MATCHS)) totaux(jouer(volees, { ...o, passages })).forEach((x, i) => {
    const ou = `${nom}, joueur ${i}, passages ${passages}`;
    assert.deepEqual(x.stats, x.fin, `calculerStats : ${ou}`); assert.deepEqual(x.relu, x.fin, `match relu : ${ou}`); assert.deepEqual(x.exact, x.fin, `tranches et moyenne exacte : ${ou}`);
    assert.deepEqual([x.somme, x.tranches[0]], [x.fin[0], x.bas], `somme des tranches, « 0 à 59 » : ${ou}`);
  });
});
test("un bust en 1 ou 2 fléchettes : exact avec « passages » ; sans ce champ, la fiche et les stats disent encore la même chose", () => {
  const volees = [180, 60, 180, 60, 101, 60, [0, 1, "bust"], 60, [0, 2, "bust"], 60, [0, 1, "bust"], 60, [40, 1]];
  const [avec] = totaux(jouer(volees)), [sans] = totaux(jouer(volees, { passages: false }));
  assert.deepEqual([avec.fin, avec.relu, avec.stats, avec.exact, avec.somme, avec.tranches[0]], [[7, 14, 501], [7, 14, 501], [7, 14, 501], [7, 14, 501], 7, 4]);
  assert.deepEqual([sans.relu, sans.stats, sans.exact, sans.somme], [[5, 14, 501], [5, 14, 501], [5, 14, 501], 5]);   // un vieux match : 14 fléchettes = 5 volées au moins
});
test("compter les vraies volées ne change pas les points par volée : mêmes poids que la vue SQL des bots", () => {
  const m = jouer(...[MATCHS["premier à 2, quatre sorties courtes"]][0]), [{ s }] = totaux(m); let points = 0, poids = 0;
  m.manches.forEach((x) => { const c = x.winner === "Moi" ? "winner" : "loser"; points += x[`${c}_moy`] * x[`${c}_volees`]; poids += x[`${c}_volees`]; });
  assert.equal(s.moyVolee.valeur, points / poids); assert.notEqual(s.scoring.volees, poids);
});
test("records : mêmes valeurs que calculerStats, avec le bon match, et la première fois en cas d'égalité", () => {
  const l = [duel({ jours: 1, score_challenger: 50 }), duel({ jours: 5, score_challenger: 62, manches: [manche(false), manche(true, { moi: { moy: 71, 180: 2 } }), manche(true)] }), duel({ jours: 9, score_challenger: 62 }), duel({ jours: 9, score_challenger: 30, gagne: false })];
  const s = stats(l), r = C.records(s.vues, "Moi");
  assert.deepEqual([r.match.valeur, r.match.vue.id, r.match.fois], [62, l[2].id, 2]); assert.deepEqual([r.manche.valeur, r.manche.vue.id, r.manche.manche], [71, l[1].id, 1]);
  assert.deepEqual([r.match.valeur, r.manche.valeur, r.maximums.valeur, r.cent.valeur, r.sorties.valeur, r.remontee.valeur, r.volee.valeur, r.jour.valeur, r.mois.valeur],
    [s.moyMatch.meilleurMatch, s.moyMatch.meilleureManche, s.scoring.record180, s.scoring.record100, s.fermeture.recordMatch, s.manches.remontee, s.scoring.meilleurScore, s.moyMatch.meilleurJour, s.moyMatch.meilleurMois.valeur]);
  assert.deepEqual([r.jour.matchs, r.jour.vue.id], [1, l[1].id]); assert.deepEqual([r.mois.matchs, r.mois.vue], [4, null]);
});
test("adversaires : victoires et défaites comptées, 5 rencontres dont 3 défaites, mêmes chiffres que calculerStats", () => {
  const l = [..."VDDVD"].map((x, i) => duel({ gagne: x === "V", jours: i + 1 })).concat(duel({ adv: null, advNom: "Compte effacé", jours: 0 })), s = stats(l), r = C.bilanRivaux(s.vues);
  assert.deepEqual([r[0].pseudo, r[0].vues.length, r[0].victoires, r[0].defaites], ["Rival", 5, 2, 3]); assert.deepEqual([r[1].id, r[1].vues.length], [null, 1]);
  assert.deepEqual(r.map((x) => [x.victoires, x.defaites]).sort(), s.rivaux.liste.map((x) => [x.victoires, x.defaites]).sort());
});
test("rival principal : les ex æquo ensemble, et personne à une seule rencontre", () => {
  const r = [{ n: 3 }, { n: 3 }, { n: 1 }]; assert.equal(C.enTete(r, (x) => x.n, 2).liste.length, 2); assert.equal(C.enTete([{ n: 1 }], (x) => x.n, 2), null);
});
test("sorties datées : seulement les doubles notés, l'inconnu n'est pas compté", () => {
  const dbl = (x) => manche(true, { manche: { winner_dbl: x } });
  assert.deepEqual(C.sortiesDatees(vues([duel({ manches: [dbl("16"), dbl("16"), dbl("B"), dbl(null), manche(false, { manche: { winner_dbl: "20" } })] })]), "Moi"), { compte: { 16: 2, B: 1 }, connues: 3, total: 4 });
});

// ── Courbe ──
test("courbe DRIX : le DRIX écrit après chaque match, pas de point pour un amical, coupure à la nouvelle saison", () => {
  const l = [duel({ jours: 40 }), duel({ jours: 20 }), duel({ jours: 10, type: "amical" }), duel({ jours: 5 })], v = vues(l);
  const mouvements = [{ duel_id: l[0].id, drix_apres: 1200, variation: 10, date: l[0].date, resultat: "victoire" }, { duel_id: null, resultat: "saison", drix_apres: 1000, date: T - 30 * JOUR }, { duel_id: l[1].id, drix_apres: 1016, variation: 16, date: l[1].date, resultat: "victoire" }, { duel_id: l[3].id, drix_apres: 1044, variation: 12, date: l[3].date, resultat: "victoire" }, { duel_id: l[3].id, drix_apres: 1000, variation: -12, date: l[3].date, resultat: "annule" }];
  const p = C.pointsCourbe("drix", { vues: v, mouvements }); assert.deepEqual(p.map((x) => [x.n, x.v, x.variation, x.coupure]), [[1, 1200, 10, false], [2, 1016, 16, true], [4, 1044, 12, false]]);
});
test("courbe : pourcentages sur 5 matchs, en remontant avant la période, avec leur fraction", () => {
  const l = [..."VVDDDVD"].map((x, i) => duel({ gagne: x === "V", jours: i + 1 })), tout = vues(l), p = C.pointsCourbe("victoires", { vues: tout.slice(0, 2), avant: tout });
  assert.deepEqual(p.map((x) => [x.v, x.sur]), [[40, 5], [40, 5]]);
  const debut = C.pointsCourbe("victoires", { vues: tout }); assert.deepEqual([debut[0].sur, debut[0].v, debut.at(-1).n], [1, 0, 7]);
  const s = C.pointsCourbe("sortie", { vues: tout }).at(-1); assert.deepEqual([s.bons, s.sur, s.v], [2, 20, 10]);
});
test("un seul match : un seul point, une échelle lisible", () => {
  const p = C.pointsCourbe("volee", { vues: vues([duel()]) }); assert.equal(p.length, 1); const e = C.echelleDe("volee", p); assert.ok(e.bas < 40 && e.haut > 40 && e.traits.length > 1);
  assert.deepEqual([C.echelleDe("victoires", [{ v: 100 }]).haut, C.echelleDe("victoires", [{ v: 0 }]).bas], [100, 0]);
});
test("comparaison : une mesure absente d'un côté ne donne pas d'écart", () => {
  const a = stats(serie(3)), b = stats(serie(3, { gagne: false, manches: null, score_challenger: null })); assert.deepEqual(C.ecarts(a, b), { volee: null, victoires: 100, sortie: null }); assert.equal(C.ecarts(a, null), null);
});
test("objectif de finition : 15 % proposé, plus haut quand il est déjà dépassé", () => assert.deepEqual([null, 0, 12, 15, 33, 100].map(C.objectifPropose), [15, 15, 15, 20, 35, 100]));
const plat = (x) => String(x).replace(/[\u202f\u00a0]/g, " ");
test("dates écrites : période, remise à zéro, saison", () => {
  assert.equal(C.entre(new Date(2026, 10, 3), new Date(2026, 11, 25)), "du 3 nov. au 25 déc. 2026"); assert.equal(C.entre(new Date(2025, 11, 3), new Date(2026, 0, 5)), "du 3 déc. 2025 au 5 janv. 2026"); assert.equal(C.entre(T, T), "le 26 déc. 2026"); assert.equal(C.entre(null, T), "dates inconnues");
  const debutSaison = new Date(2026, 8, 1).getTime(), resetAt = new Date(2026, 8, 8).getTime(), f = filtrer(serie(3), "tout");
  assert.equal(C.datesEcrites("saison", f, { debutSaison }), "depuis le 1er septembre 2026"); assert.equal(C.datesEcrites("saison", f, { debutSaison, resetAt }), "depuis ta remise à zéro du 8 septembre 2026");
  assert.equal(C.datesEcrites("saison", f, { debutSaison: resetAt, resetAt: debutSaison }), "depuis le 8 septembre 2026"); assert.equal(C.datesEcrites("tout", f, { resetAt }), "depuis ta remise à zéro du 8 septembre 2026"); assert.equal(C.datesEcrites("tout", f), "depuis le 23 décembre 2026");
  assert.deepEqual([C.periodeEcrite("10", 10), C.periodeEcrite("10", 1), C.periodeEcrite("saison", 15), C.periodeEcrite("30j", 0)].map(plat), ["10 derniers matchs", "Derniers matchs · 1 match", "Saison · 15 matchs", "30 jours · 0 match"]);
});
test("coach : la fraction exacte, un exercice qui existe, et rien quand il y a trop peu de matchs", () => {
  const c = C.conseilDe(stats(audit()), MOI); assert.deepEqual([c.cle, c.titre, plat(c.fait), c.exercice.page], ["fermeture", "Travaille tes doubles", "19 sorties réussies sur 156 volées jouées à portée de sortie (12 %).", "horloge-double"]);
  const peu = C.conseilDe(stats(serie(2)), MOI); assert.equal(peu.cle, null); assert.match(peu.fait, /au moins 5 matchs.*j'en vois 2/); assert.equal(peu.exercice.page, "jeux-flechettes");
  assert.doesNotMatch(JSON.stringify(c), /D\d|faible|mental|peur|nerveu/);
});
console.log(`\n${n} contrôles passés`);
