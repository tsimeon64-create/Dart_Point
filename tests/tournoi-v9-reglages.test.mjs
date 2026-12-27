// V9 Tournois : ce que l'assistant annonce est ce qui est créé, pour toutes les tailles de tournoi.
import assert from "node:assert/strict";
import { direExempts, dureePoules, reglagePoules, reglageTableau } from "../src/tournoi/reglages.js";
import { lancerPoules, lancerTableau, nbPoulesDe, pouleDe } from "../src/tournoi/organiser.js";
import { enregistrerScore } from "../src/tournoi/saisie.js";
import { estExempt } from "../src/tournoi/pilotage.js";
import { creerBase, TOURNOI } from "./tournoi-fixture.mjs";

let ok = 0; const rates = [];
const test = async (titre, faire) => { try { await faire(); ok++; } catch (e) { rates.push(titre); console.error(`✗ ${titre}\n   ${e.message}`); } };
const inscrits = (n) => Array.from({ length: n }, (_, i) => ({ id: `e${i}`, tournoi_id: TOURNOI.id, nom: `E${i}`, groupe: 1, ordre: i, points: 0, victoires: 0, defaites: 0, manches_pour: 0, manches_contre: 0 }));
const reels = (l) => l.filter((m) => m.statut !== "vide" && !estExempt(m));
// La plus forte est toujours la plus petite : pas d'égalité, donc pas de barrage dans ces essais.
const jouerTout = async (b) => { for (const m of b.matchs.filter((x) => x.phase === "poules")) { const g = Number(m.joueur1_id.slice(1)) < Number(m.joueur2_id.slice(1)); await enregistrerScore(b.db, { match: { ...m }, score1: g ? 2 : 0, score2: g ? 0 : 2 }); } };

for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 16, 20, 24]) for (const q of [1, 2, 3]) await test(`${n} inscrits, ${q} qualifié(s) voulu(s)`, async () => {
  const r = reglagePoules({ qualifiersPerPool: q, qualifiersPerPoolVoulu: q }, n);
  assert.equal(r.groupes.reduce((a, b) => a + b, 0), n, "tout le monde a une poule"); assert.ok(r.valide, "lançable"); assert.ok(r.parPoule < r.plusPetite, "il reste au moins une place non qualifiée");
  const b = creerBase([], inscrits(n), { ...TOURNOI, statut: "attente" });
  const x = await lancerPoules(b.db, { tournoi: b.tournoi, joueurs: b.joueurs, reglage: { nbPoules: r.nbPoules, manches: r.manches, nbCibles: r.cibles, nbQualifies: r.parPoule } });
  assert.equal(x.etat, "ok"); assert.equal(b.matchs.length, r.matchs, "nombre de matchs de poule");
  const parEquipe = b.joueurs.map((j) => b.matchs.filter((m) => [m.joueur1_id, m.joueur2_id].includes(j.id)).length);
  assert.equal(Math.min(...parEquipe), r.garantis, "matchs garantis"); assert.equal(nbPoulesDe(b.joueurs), r.nbPoules);
  await jouerTout(b);
  const groupes = Array.from({ length: r.nbPoules }, (_, i) => pouleDe(b.joueurs, i + 1).length), contexte = { qualifies: r.qualifies, parPoule: r.parPoule, groupes, cibles: 2 };
  for (const config of [{}, { petiteFinale: false }, { consolante: false }, { nbConso: 3 }, { bracketSize: 2 * r.taille }, { bracketSize: 999 }]) {
    const t = reglageTableau(config, contexte); if (!t.valide) continue;
    const copie = creerBase(b.matchs.map((m) => ({ ...m })), b.joueurs.map((j) => ({ ...j })), { ...b.tournoi, statut: "poules" });
    const y = await lancerTableau(copie.db, { tournoi: copie.tournoi, nbQual: r.parPoule, reglage: { bracketSize: t.taille, manchesMap: t.manchesMap, petiteFinale: t.petiteFinale, consolante: t.consolante, nbConso: t.nbConso, finalTargets: t.cibles } });
    assert.equal(y.etat, "ok"); const cree = copie.matchs.filter((m) => m.phase !== "poules");
    assert.equal(reels(cree).length, t.matchs, `matchs du tableau ${JSON.stringify(config)}`);
    assert.equal(cree.some((m) => m.phase === "petite_finale"), t.petiteFinale, "petite finale"); assert.equal(cree.some((m) => m.phase === "consolante"), t.consolante, "consolante");
    for (const m of reels(cree)) if (t.manchesMap[m.phase]) assert.equal(m.manches_max, t.manchesMap[m.phase], `manches ${m.phase}`);
  }
});
await test("petite finale : annoncée seulement s'il y a deux perdants en demie", () => {
  const p = (qualifies, taille) => reglageTableau({ bracketSize: taille }, { qualifies, parPoule: 1, groupes: Array(qualifies).fill(4), cibles: 2 }).petitePossible;
  assert.deepEqual([p(2, 2), p(2, 4), p(3, 4), p(4, 4), p(4, 8), p(5, 8), p(8, 8)], [false, false, false, true, true, true, true]);
});
await test("durées : 2 cibles 2 h 30, 1 cible 5 h, cibles en trop sans effet", () => { assert.equal(dureePoules([4, 4], 2), 150); assert.equal(dureePoules([4, 4], 1), 300); assert.equal(dureePoules([4, 4], 9), 150); assert.equal(reglagePoules({}, 8).suite.duree, 175); });
await test("trop de qualifiés pour la plus petite poule : ramené, jamais impossible", () => { for (let n = 2; n <= 40; n++) for (let p = 1; p <= 12; p++) { const r = reglagePoules({ poolCount: p, poolCountChoisi: true, qualifiersPerPool: 3, qualifiersPerPoolVoulu: 3 }, n); assert.ok(r.valide && r.parPoule >= 1 && r.nbPoules >= r.min && r.nbPoules <= r.max, `${n} inscrits, ${p} poules`); } });
await test("changer le nombre d'inscrits garde un réglage lançable", () => { const c = { poolCount: 5, poolCountChoisi: true, qualifiersPerPool: 2, qualifiersPerPoolVoulu: 2 }; for (const n of [20, 11, 6, 3, 2]) assert.ok(reglagePoules(c, n).valide, String(n)); });
await test("exempts : singulier, pluriel, aucun", () => { assert.match(direExempts(0, 4, "équipe"), /Tout le monde joue les demi-finales/); assert.match(direExempts(1, 8, "joueur"), /^1 joueur ne joue pas les quarts de finale et passe directement en demi-finales/); assert.match(direExempts(2, 8, "équipe"), /^2 équipes ne jouent pas/); });
console.log(`Réglages du tournoi : ${ok} OK, ${rates.length} ratés`); process.exit(rates.length ? 1 : 0);
