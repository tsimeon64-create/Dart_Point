// Les règles des deux speedruns : lancer avec node tests/speedrun-regles.test.mjs
import assert from "node:assert/strict";
import { VIDE, estJuste, existe, libelle, saisir, somme, sortiesDuJour, sortiesLibres, tirsDe, SOLUTIONS } from "../src/speedrun/finish.js";
import { impacts, reponseLue, taper, voleesDuJour, voleesLibres } from "../src/speedrun/scoreur.js";
import { bilanDe, recordDe } from "../src/speedrun/resume.js";
import { JEUX, dateEcrite, decaler, estPageSpeedrun, finDuDefi, heureDeFin, jeuDeClassement, jeuDePage, jourFini, veille } from "../src/speedrun/jeux.js";
import { texteDuree, texteTemps } from "../src/refonte/defisJour.js";

let ok = 0;
const test = (nom, f) => { f(); ok++; console.log("  ✓", nom); };
const T = (n) => ({ mult: 3, num: n }), D = (n) => ({ mult: 2, num: n }), S = (n) => ({ mult: 1, num: n });

test("27/12/2026 : les exercices relevés dans l'ancienne version", () => {
  assert.deepEqual(sortiesDuJour("2026-12-27"), [34, 86, 136, 102, 146]);
  const v = voleesDuJour("2026-12-27"); let r = 501;
  assert.deepEqual(v.map((x) => (r -= x.score)), [443, 436, 422, 362, 344, 309, 259, 146, 0]);
  assert.deepEqual(v.map((x) => x.label), ["20·20·18", "5·1·1", "5·1·8", "20·20·20", "5·5·8", "20·5·10", "20·10·20", "T19·T18·2", "T20·T18·D16"]);
});
test("trois ans de défis : 5 sorties jouables, et le Scoreur tombe toujours pile à 0", () => {
  for (let j = "2026-01-01"; j < "2029-01-01"; j = decaler(j, 1)) {
    const s = sortiesDuJour(j); assert.equal(s.length, 5, j); s.forEach((x) => assert.ok(SOLUTIONS[x], `${j} ${x}`));
    const v = voleesDuJour(j); assert.equal(v.reduce((t, x) => t + x.score, 0), 501, j); v.forEach((x) => assert.ok(x.label && impacts(x.label).length <= 3, j));
  }
});
test("toute combinaison juste est acceptée, dans son ordre", () => {
  assert.ok(estJuste(102, [T(20), S(2), D(20)])); assert.ok(estJuste(102, [T(20), S(10), D(16)])); assert.ok(estJuste(102, [S(2), T(20), D(20)]));
  assert.ok(estJuste(34, [D(17)])); assert.ok(estJuste(170, [T(20), T(20), D(25)])); assert.ok(estJuste(50, [D(25)]));
  assert.ok(!estJuste(102, [T(20), S(22), S(20)])); assert.ok(!estJuste(40, [S(20), S(20)])); assert.ok(!estJuste(102, [T(20), S(2), D(19)])); assert.ok(!estJuste(34, []));
});
test("pas de triple 25 ; le bull s'appelle Bull", () => {
  assert.ok(!existe({ mult: 3, num: 25 })); assert.equal(libelle(D(25)), "Bull"); assert.equal(libelle(S(25)), "25"); assert.equal(libelle(T(20)), "T20"); assert.equal(somme([T(20), S(2), D(20)]), 102);
});
test("saisie : le multiplicateur revient à Simple, une case pleine se remplace, un appui de trop ne change rien", () => {
  let s = saisir(VIDE, { type: "mult", valeur: 3 }); assert.equal(s.mult, 3);
  s = saisir(s, { type: "num", valeur: 20 }); assert.deepEqual([s.mult, s.actif, libelle(s.cases[0])], [1, 1, "T20"]);
  s = saisir(s, { type: "num", valeur: 2 }); s = saisir(saisir(s, { type: "mult", valeur: 2 }), { type: "num", valeur: 20 });
  assert.deepEqual([tirsDe(s).map(libelle), s.actif], [["T20", "2", "D20"], -1]);
  assert.equal(saisir(s, { type: "num", valeur: 5 }), s);
  s = saisir(s, { type: "case", valeur: 1 }); s = saisir(s, { type: "num", valeur: 10 }); assert.deepEqual([tirsDe(s).map(libelle), s.actif], [["T20", "10", "D20"], -1]);
  s = saisir(s, { type: "effacer" }); assert.deepEqual([tirsDe(s).map(libelle), s.actif], [["T20", "10"], 2]);
  s = saisir(saisir(s, { type: "case", valeur: 0 }), { type: "effacer" }); assert.deepEqual([s.cases.map((c) => c && libelle(c)), s.actif], [[null, "10", null], 0]);
  s = saisir(s, { type: "num", valeur: 1 }); assert.equal(s.actif, 2);
  assert.equal(saisir(saisir(VIDE, { type: "mult", valeur: 3 }), { type: "num", valeur: 25 }).cases[0], null);
  assert.deepEqual(saisir(VIDE, { type: "effacer" }).cases, [null, null, null]);
});
test("Scoreur : rien n'est pas zéro", () => {
  assert.equal(reponseLue(""), null); assert.equal(reponseLue("0"), 0); assert.equal(reponseLue("146"), 146);
  assert.equal(taper("", "0"), "0"); assert.equal(taper("0", "5"), "5"); assert.equal(taper("14", "6"), "146"); assert.equal(taper("146", "6"), "146");
});
test("entraînement libre : jamais les exercices du jour ni du lendemain", () => {
  const jours = ["2026-12-27", "2026-12-28"], interdits = jours.flatMap(sortiesDuJour), memes = jours.map((j) => JSON.stringify(voleesDuJour(j)));
  for (let i = 0; i < 300; i++) {
    const s = sortiesLibres(jours, Math.random); assert.equal(new Set(s).size, 5); s.forEach((x) => assert.ok(!interdits.includes(x) && SOLUTIONS[x]));
    const v = voleesLibres(jours, Math.random); assert.equal(v.reduce((t, x) => t + x.score, 0), 501); assert.ok(!memes.includes(JSON.stringify(v)));
  }
});
test("une seule écriture du temps, au dixième, sans arrondir vers le haut", () => {
  assert.equal(texteDuree(31691), "31,6 s"); assert.equal(texteTemps(31691), "31,6 s"); assert.equal(texteDuree(40929), "40,9 s"); assert.equal(texteDuree(0), "0,0 s"); assert.equal(texteTemps(0), "—");
  assert.equal(texteDuree(59999), "59,9 s"); assert.equal(texteDuree(60000), "1 min 00,0 s"); assert.equal(texteDuree(125040), "2 min 05,0 s");
});
test("bilan Finish : ma sortie, l'autre solution, la plus lente, le temps d'affichage", () => {
  const splits = [{ finish: 34, timeMs: 10482, mistakes: 0, darts: ["D17"] }, { finish: 86, timeMs: 11724, mistakes: 1, darts: ["T18", "D16"] }, { finish: 136, timeMs: 5009, mistakes: 0 }, { finish: 102, timeMs: 5044, mistakes: 0, darts: ["T20", "2", "D20"] }, { finish: 146, timeMs: 5670, mistakes: 0 }];
  const b = bilanDe("finish", "2026-12-27", { temps_ms: 40929, erreurs: 1, splits });
  assert.deepEqual([b.officiel, b.brut, b.penalites, b.passages, b.lente, b.nb], [40929, 40929, 0, 3000, 1, 5]);
  assert.equal(b.details[3].ta, "T20 · 2 · D20"); assert.equal(b.details[3].autre, "T20 · 10 · D16");
  assert.equal(b.details[2].ta, null, "fléchettes inconnues : jamais attribuées au joueur"); assert.ok(b.details[2].autre);
  assert.equal(b.details[0].autre, null, "la même sortie n'est pas une « autre solution »");
});
test("bilan Scoreur : les pénalités à part, chaque calcul, et les vieilles lignes sans détail", () => {
  const jour = "2026-12-27", v = voleesDuJour(jour);
  const b = bilanDe("scoreur", jour, { temps_ms: 34691, erreurs: 1, volees: v.map((x, i) => ({ ...x, timeMs: 1000 + i, fautes: i === 7 ? [147] : [] })) });
  assert.deepEqual([b.officiel, b.penalites, b.brut, b.lente], [34691, 3000, 31691, 8]);
  assert.deepEqual([b.details[7].avant, b.details[7].impacts, b.details[7].apres, b.details[7].reponses], [259, ["T19", "T18", "2"], 146, [147]]);
  assert.deepEqual([b.details[8].impacts, b.details[8].apres], [["T20", "T18", "D16"], 0]);
  const vieux = bilanDe("scoreur", jour, { temps_ms: 31691, erreurs: 0, volees: v.map((x) => x.score) });
  assert.deepEqual([vieux.lente, vieux.details[7].impacts, vieux.details[7].ms, vieux.details[8].apres], [-1, ["T19", "T18", "2"], null, 0]);
  assert.equal(bilanDe("scoreur", jour, { temps_ms: 0, erreurs: 0, volees: null }).nb, 0);
  assert.equal(bilanDe("scoreur", null, { temps_ms: 100, erreurs: 0, volees: v }).details[0].impacts.length, 3);
});
test("record : battu seulement s'il est enregistré et s'il y avait un temps à battre", () => {
  assert.ok(recordDe(41000, 40929).battu); assert.ok(!recordDe(40929, 40929).battu); assert.ok(!recordDe(null, 40929).battu); assert.ok(recordDe(null, 40929).premier);
  assert.ok(!recordDe(41000, 40929, false).battu); assert.equal(recordDe(30000, 40929).meilleur, 30000);
});
test("les jours : veille, date française, fermeture du défi", () => {
  assert.equal(veille("2027-01-01"), "2026-12-31"); assert.equal(veille("2028-03-01"), "2028-02-29"); assert.equal(dateEcrite("2026-12-27"), "27 décembre"); assert.equal(dateEcrite("2027-01-01"), "1ᵉʳ janvier");
  assert.equal(finDuDefi("finish", "2026-12-27").toISOString(), "2026-12-28T00:00:00.000Z"); assert.equal(heureDeFin("scoreur", "2026-12-27"), "minuit");
  const f = finDuDefi("scoreur", "2026-12-27"); assert.deepEqual([f.getDate(), f.getHours()], [28, 0]);
  assert.ok(!jourFini("finish", "2026-12-27", Date.parse("2026-12-27T23:59:59.999Z"))); assert.ok(jourFini("finish", "2026-12-27", Date.parse("2026-12-28T00:00:00Z")));
});
test("la France : minuit pour le Scoreur, 1 h l'hiver et 2 h l'été pour le Finish", () => {
  if (new Date(2026, 0, 1).getTimezoneOffset() !== -60) return;
  assert.equal(heureDeFin("finish", "2026-12-27"), "1 h"); assert.equal(heureDeFin("finish", "2026-07-14"), "2 h");
  const minuitTrente = new Date(2026, 11, 28, 0, 30); assert.deepEqual([JEUX.finish.jour(minuitTrente), JEUX.scoreur.jour(minuitTrente)], ["2026-12-27", "2026-12-28"]);
});
test("les pages", () => {
  assert.equal(jeuDePage("chrono-finish"), "finish"); assert.equal(jeuDeClassement("classement-scoreur"), "scoreur"); assert.equal(jeuDePage("drix"), null);
  assert.ok(estPageSpeedrun("speedrun-libre") && !estPageSpeedrun("defis-jour") && !estPageSpeedrun("home"));
});
console.log(`\n${ok} tests OK`);
