// V9 Tournois : les scénarios de l'audit (8 doublettes, 501, 2 cibles, 19 résultats) et les cas limites.
import assert from "node:assert/strict";
import { piloter, viennentDeJouer, ordreProbable, suiteDe, caseVide, nomDuMatch, sourceDe, estJouable } from "../src/tournoi/pilotage.js";
import { enregistrerScore, consequences, scoresPossibles, scoreValide, propagerByes, statsDepuisMatchs, avecDelai } from "../src/tournoi/saisie.js";
import { palmares, detailPoints, texteResultats, avantCloture } from "../src/tournoi/resultats.js";
import { compterInscrits, direInscrits, direEquipes, estIncomplete } from "../src/tournoi/comptes.js";
import { rankGroup } from "../src/barrage.js";
import { genConsolanteMatchs, genPouleMatchs, seedPoolAware } from "../src/tournoi/regles.js";
import { creerBase, joueurs, poules, tableau, trouver, vuDe, nom, POULES, DEMIS, SUITE, TOURNOI } from "./tournoi-fixture.mjs";

let ok = 0; const rates = [];
const test = async (titre, faire) => { try { await faire(); ok++; } catch (e) { rates.push(titre); console.error(`✗ ${titre}\n   ${e.message.split("\n").slice(0, 12).join("\n   ")}`); } };
const paire = (m) => [m.joueur1_id, m.joueur2_id].sort().join("-");
const conseils = (b, live = null, nbCibles = 2) => piloter({ matchs: b.matchs, candidats: b.matchs.filter((m) => m.phase === "poules"), nbCibles, live, parPoule: true, nom });
const conseilsTab = (b, live = null, nbCibles = 2) => piloter({ matchs: b.matchs, candidats: b.matchs.filter((m) => !["poules", "barrage"].includes(m.phase)), nbCibles, live, nom });
const jouer = async (b, [a, c, sa, sc]) => { const m = trouver(b.matchs, a, c); assert.ok(m, `pas de match ${a}-${c}`); const [s1, s2] = vuDe(m, a, sa, sc); const r = await enregistrerScore(b.db, { match: { ...m }, score1: s1, score2: s2 }); assert.equal(r.etat, "ok"); return r; };
const jouerPoules = async (b) => { for (const r of POULES) await jouer(b, r); };
const finDePoules = async () => {
  const b = creerBase(poules()); await jouerPoules(b);
  const rang = [1, 2].map((g) => rankGroup(b.joueurs.filter((j) => j.groupe === g), [], b.matchs).map((j) => j.id));
  const tete = seedPoolAware([0, 1].flatMap((r) => rang.map((p) => ({ ...b.joueurs.find((j) => j.id === p[r]), poolRank: r + 1 }))), 4);
  return { b, rang, tete };
};
const jusquAuTableau = async () => {
  const { b, rang } = await finDePoules(), e = (id) => b.joueurs.find((j) => j.id === id);
  b.matchs.push(...tableau(["Aigles", "Lynx", "Dragons", "Cobras"].map(e), [rang[0][2], rang[1][2], rang[1][3], rang[0][3]].map(e)));
  b.tournoi.statut = "eliminatoires"; return b;
};
const toutJouer = async () => { const b = await jusquAuTableau(); for (const r of [...DEMIS, ...SUITE]) await jouer(b, r); return b; };

await test("au départ : 12 matchs restants, 2 conseillés, un par poule, 2 cibles libres", () => {
  const p = conseils(creerBase(poules()));
  assert.equal(p.restants.length, 12); assert.equal(p.ciblesLibres, 2);
  assert.deepEqual(p.conseilles.map((c) => c.match.groupe), [1, 2]);
  assert.match(p.conseilles[0].raison, /n'ont pas encore joué/);
});
await test("après Aigles – Requins : Cobras – Tigres, jamais Aigles – Cobras", async () => {
  const b = creerBase(poules()); await jouer(b, POULES[0]);
  const p = conseils(b), a = p.conseilles.find((c) => c.match.groupe === 1);
  assert.equal(paire(a.match), "Cobras-Tigres"); assert.equal(p.restants.length, 11); assert.equal(p.conseilles.length, 2);
  assert.deepEqual(viennentDeJouer(b.matchs).sort(), ["Aigles", "Requins"]);
  assert.match(p.attente(trouver(b.matchs, "Aigles", "Cobras")).raison, /Cobras – Tigres passe avant/);
});
await test("un match en cours occupe sa cible et sa poule : pas de second conseil dans la même poule", () => {
  const b = creerBase(poules()), m = trouver(b.matchs, "Aigles", "Requins"), live = { pairs: new Set(["Aigles|Requins"]), occ: new Set(["Aigles", "Requins"]) }, p = conseils(b, live);
  assert.equal(p.ciblesLibres, 1); assert.equal(p.enCours.length, 1); assert.deepEqual(p.conseilles.map((c) => c.match.groupe), [2]);
  assert.equal(p.attente(m).etat, "en_cours"); assert.equal(p.attente(trouver(b.matchs, "Aigles", "Cobras")).possible, false);
  const autre = p.attente(trouver(b.matchs, "Cobras", "Tigres")); assert.equal(autre.possible, true); assert.match(autre.raison, /cible de la poule A est occupée/);
});
await test("jamais plus de conseils que de cibles, ni deux fois la même équipe", async () => {
  for (const cibles of [1, 2, 3, 5]) {
    const b = creerBase(poules());
    for (const r of POULES) {
      const p = conseils(b, null, cibles), eq = p.conseilles.flatMap((c) => [c.match.joueur1_id, c.match.joueur2_id]);
      assert.ok(p.conseilles.length <= Math.min(cibles, 2)); assert.equal(new Set(eq).size, eq.length); await jouer(b, r);
    }
    assert.equal(conseils(b, null, cibles).conseilles.length, 0);
  }
});
await test("une seule cible : la poule commencée la garde, l'autre attend et on dit pourquoi", async () => {
  const b = creerBase(poules()); await jouer(b, POULES[0]);
  const p = conseils(b, null, 1); assert.deepEqual(p.conseilles.map((c) => c.match.groupe), [1]);
  assert.match(p.attente(trouver(b.matchs, "Loups", "Lynx")).raison, /poule B attend une cible/);
});
await test("en suivant le conseil dans une poule de 4 : enchaîner est rare, et toujours expliqué", async () => {
  const b = creerBase(poules()); let precedent = [], enchaine = 0;
  for (let i = 0; i < 6; i++) {
    const c = conseils(b).conseilles.find((x) => x.match.groupe === 1), eq = [c.match.joueur1_id, c.match.joueur2_id], las = eq.filter((id) => precedent.includes(id));
    if (las.length) { enchaine++; assert.match(c.raison, /vien(t|nent) de jouer/); } else assert.doesNotMatch(c.raison, /vien(t|nent) de jouer/);
    await enregistrerScore(b.db, { match: { ...c.match }, score1: 2, score2: 0 }); precedent = eq;
  }
  assert.ok(enchaine <= 2, `${enchaine} enchaînements`);
});
await test("poule de 5 ou 6 : personne n'enchaîne tant qu'un autre match est possible", async () => {
  for (const n of [5, 6, 7]) {
    const js = Array.from({ length: n }, (_, i) => ({ id: `E${i}`, nom: `E${i}`, groupe: 1, ordre: i + 1 })), b = creerBase(genPouleMatchs(js, 1, "t1", 2).map((m, i) => ({ ...m, id: `p${i}` })), js);
    let precedent = [];
    while (b.matchs.some(estJouable)) {
      const p = conseils(b, null, 1), c = p.conseilles[0], eq = [c.match.joueur1_id, c.match.joueur2_id];
      const reposables = b.matchs.filter(estJouable).some((m) => ![m.joueur1_id, m.joueur2_id].some((id) => precedent.includes(id)));
      if (reposables) assert.ok(!eq.some((id) => precedent.includes(id)), `poule de ${n}`);
      await enregistrerScore(b.db, { match: { ...c.match }, score1: 2, score2: 1 }); precedent = eq;
    }
  }
});
await test("classement après chaque match, qualifiés : Aigles, Cobras, Dragons, Lynx", async () => {
  const { b, rang, tete } = await finDePoules();
  assert.deepEqual(rang[0].slice(0, 2), ["Aigles", "Cobras"]); assert.deepEqual(rang[1].slice(0, 2), ["Dragons", "Lynx"]);
  assert.deepEqual([paire({ joueur1_id: tete[0].id, joueur2_id: tete[1].id }), paire({ joueur1_id: tete[2].id, joueur2_id: tete[3].id })].sort(), ["Aigles-Lynx", "Cobras-Dragons"]);
  assert.equal(b.joueurs.find((j) => j.id === "Aigles").points, 6);
});
await test("tableau : tout le monde se repose pareil, le tableau principal passe avant la consolante", async () => {
  const b = await jusquAuTableau(), p = conseilsTab(b);
  assert.deepEqual(p.conseilles.map((c) => paire(c.match)).sort(), ["Aigles-Lynx", "Cobras-Dragons"]);
  assert.equal(p.jouables.length, 4); assert.equal(p.attente(trouver(b.matchs, "Requins", "Tigres")).possible, true);
});
await test("une seule cible : la seconde demi-finale passe avant les deux matchs de consolante", async () => {
  const b = await jusquAuTableau(); await jouer(b, DEMIS[0]);
  assert.deepEqual(conseilsTab(b, null, 1).conseilles.map((c) => paire(c.match)), ["Cobras-Dragons"]);
});
await test("les 19 résultats : podium, consolante, MVP et points de l'audit", async () => {
  const b = await toutJouer(), p = palmares(b);
  assert.equal(b.matchs.length, 19); assert.equal(p.joues, 19); assert.equal(p.restants.length, 0);
  assert.equal(p.champion.nom, "Dragons"); assert.deepEqual(p.finale.score, [5, 3]); assert.equal(p.finaliste.nom, "Aigles"); assert.equal(p.troisieme.nom, "Cobras"); assert.deepEqual(p.petite.score, [2, 1]);
  assert.equal(p.consolante.gagnant.nom, "Requins"); assert.equal(p.mvp.equipe.nom, "Dragons"); assert.equal(p.mvp.victoires, 5); assert.equal(p.mvp.moyenne, null); assert.match(p.mvp.pourquoi, /à la main/);
  assert.deepEqual(p.classement.slice(0, 4).map((c) => [c.equipe.nom, c.points]), [["Dragons", 10], ["Aigles", 9], ["Cobras", 7], ["Requins", 6]]);
  p.classement.forEach((c) => assert.equal(c.detail.reduce((s, l) => s + l.total, 0), c.points));
  assert.match(texteResultats(TOURNOI, p), /Champions : Dragons \(5 - 3 face à Aigles\)/);
  assert.equal(avantCloture(b.matchs).fini, true);
});
await test("poules et tableau : le barème recalculé donne les mêmes points que l'ancien calcul", async () => {
  const b = await toutJouer(), anciens = Object.fromEntries(joueurs().map((j) => [j.id, 0]));
  b.matchs.forEach((m) => { const g = m.gagnant_id, p = g === m.joueur1_id ? m.joueur2_id : m.joueur1_id, sp = g === m.joueur1_id ? m.score2 : m.score1; anciens[g] += 2; if (m.phase !== "poules" && sp > 0) anciens[p] += 1; });
  b.joueurs.forEach((j) => assert.equal(j.points, anciens[j.id], j.nom));
});
await test("double envoi du même score : une seule victoire comptée", async () => {
  const b = creerBase(poules()), m = { ...trouver(b.matchs, "Aigles", "Requins") }, [s1, s2] = vuDe(m, "Aigles", 2, 1);
  const r = await Promise.all([1, 2].map(() => enregistrerScore(b.db, { match: m, score1: s1, score2: s2 })));
  assert.deepEqual(r.map((x) => x.etat), ["ok", "ok"]); assert.equal(b.joueurs.find((j) => j.id === "Aigles").victoires, 1);
});
await test("deux téléphones, deux scores différents : le second voit un conflit, rien n'est écrasé", async () => {
  const b = creerBase(poules()), vu = { ...trouver(b.matchs, "Aigles", "Requins") };
  await enregistrerScore(b.db, { match: vu, score1: 2, score2: 1 });
  const r = await enregistrerScore(b.db, { match: vu, score1: 0, score2: 2 });
  assert.equal(r.etat, "conflit"); assert.deepEqual([r.match.score1, r.match.score2], [2, 1]); assert.deepEqual([b.matchs[0].score1, b.matchs[0].score2].length, 2);
  const force = await enregistrerScore(b.db, { match: vu, vu: r.match, score1: 0, score2: 2 }); assert.equal(force.etat, "ok");
  assert.equal(b.joueurs.find((j) => j.id === vu.joueur2_id).victoires, 1); assert.equal(b.joueurs.find((j) => j.id === vu.joueur1_id).victoires, 0);
});
await test("le score arrive juste avant le nôtre, entre la lecture et l'écriture : conflit aussi", async () => {
  const b = creerBase(poules()), vu = { ...trouver(b.matchs, "Aigles", "Requins") };
  b.avant = async () => { b.avant = async () => { b.avant = null; const m = b.matchs.find((x) => x.id === vu.id); Object.assign(m, { statut: "termine", score1: 2, score2: 0, gagnant_id: m.joueur1_id }); }; };
  assert.equal((await enregistrerScore(b.db, { match: vu, score1: 1, score2: 2 })).etat, "conflit");
});
await test("coupure réseau à n'importe quel moment : réessayer finit le travail, sans rien compter deux fois", async () => {
  const modele = await toutJouer(), attendu = JSON.stringify(modele.joueurs.map((j) => [j.id, j.points, j.victoires, j.defaites, j.manches_pour]));
  for (const [i, r] of [...DEMIS, ...SUITE].entries()) for (let coupe = 0; coupe < 14; coupe++) {
    const b = await jusquAuTableau(), suite = [...DEMIS, ...SUITE]; for (const x of suite.slice(0, i)) await jouer(b, x);
    const m = { ...trouver(b.matchs, r[0], r[1]) }, [s1, s2] = vuDe(m, r[0], r[2], r[3]);
    b.couper = coupe; let coupee = false; try { await enregistrerScore(b.db, { match: m, score1: s1, score2: s2 }); } catch { coupee = true; }
    b.couper = Infinity; if (coupee) assert.equal((await enregistrerScore(b.db, { match: m, score1: s1, score2: s2 })).etat, "ok");
    for (const x of suite.slice(i + 1)) await jouer(b, x);
    assert.equal(JSON.stringify(b.joueurs.map((j) => [j.id, j.points, j.victoires, j.defaites, j.manches_pour])), attendu, `match ${i}, coupure ${coupe}`);
  }
});
await test("deux demi-finales validées à la même seconde : la finale et la petite finale deviennent jouables", async () => {
  const b = await jusquAuTableau(), envois = DEMIS.map(([a, c, sa, sc]) => { const m = { ...trouver(b.matchs, a, c) }, [s1, s2] = vuDe(m, a, sa, sc); return enregistrerScore(b.db, { match: m, score1: s1, score2: s2 }); });
  await Promise.all(envois);
  for (const phase of ["finale", "petite_finale"]) { const m = b.matchs.find((x) => x.phase === phase); assert.ok(m.joueur1_id && m.joueur2_id); assert.equal(m.statut, "en_attente", phase); }
});
await test("corriger une demi-finale : la suite est annoncée, puis remplacée", async () => {
  const b = await jusquAuTableau(); for (const r of DEMIS) await jouer(b, r);
  const m = b.matchs.find((x) => x.phase === "demi" && [x.joueur1_id, x.joueur2_id].includes("Aigles")), [s1, s2] = vuDe(m, "Aigles", 1, 3);
  const c = consequences({ match: m, score1: s1, score2: s2, matchs: b.matchs, joueurs: b.joueurs });
  assert.equal(c.bloque, null); assert.ok(c.lignes.some((l) => /Grande finale : Lynx remplace Aigles/.test(l))); assert.ok(c.lignes.some((l) => /Petite finale : Aigles remplace Lynx/.test(l)));
  assert.equal((await enregistrerScore(b.db, { match: { ...m }, score1: s1, score2: s2 })).etat, "ok");
  assert.equal(paire(b.matchs.find((x) => x.phase === "finale")), "Dragons-Lynx"); assert.equal(paire(b.matchs.find((x) => x.phase === "petite_finale")), "Aigles-Cobras");
});
await test("corriger une demi-finale après la petite finale : refusé, rien n'est écrit", async () => {
  const b = await jusquAuTableau(); for (const r of [...DEMIS, SUITE[0]]) await jouer(b, r);
  const m = { ...b.matchs.find((x) => x.phase === "demi" && [x.joueur1_id, x.joueur2_id].includes("Aigles")) }, [s1, s2] = vuDe(m, "Aigles", 1, 3), avant = JSON.stringify([b.matchs, b.joueurs]);
  assert.match(consequences({ match: m, score1: s1, score2: s2, matchs: b.matchs, joueurs: b.joueurs }).bloque, /Petite finale a déjà été jouée/);
  assert.equal((await enregistrerScore(b.db, { match: m, score1: s1, score2: s2 })).etat, "bloque"); assert.equal(JSON.stringify([b.matchs, b.joueurs]), avant);
  // Même vainqueur, autre score : permis, et les points suivent.
  const [t1, t2] = vuDe(m, "Aigles", 3, 0); assert.equal((await enregistrerScore(b.db, { match: m, score1: t1, score2: t2 })).etat, "ok"); assert.equal(b.joueurs.find((j) => j.id === "Lynx").points, 4 + 1);
});
await test("la suite se joue en ce moment : la correction qui change le vainqueur attend", async () => {
  const b = await jusquAuTableau(); for (const r of DEMIS) await jouer(b, r);
  const m = b.matchs.find((x) => x.phase === "demi" && [x.joueur1_id, x.joueur2_id].includes("Aigles")), [s1, s2] = vuDe(m, "Aigles", 0, 3);
  assert.match(consequences({ match: m, score1: s1, score2: s2, matchs: b.matchs, joueurs: b.joueurs, live: { pairs: new Set(["Aigles|Dragons"]) } }).bloque, /se joue en ce moment/);
});
await test("corriger un match de poule : le nouveau classement est annoncé avant d'écrire", async () => {
  const b = creerBase(poules()); await jouerPoules(b);
  const m = b.matchs.find((x) => paire(x) === "Cobras-Requins"), [s1, s2] = vuDe(m, "Requins", 2, 0), c = consequences({ match: m, score1: s1, score2: s2, matchs: b.matchs, joueurs: b.joueurs });
  assert.ok(c.lignes.some((l) => /Aigles puis Requins en tête, au lieu de Aigles puis Cobras/.test(l)), c.lignes.join("|"));
  const date = m.date_fin; await enregistrerScore(b.db, { match: { ...m }, score1: s1, score2: s2 }); assert.equal(b.matchs.find((x) => x.id === m.id).date_fin, date);
  assert.deepEqual(rankGroup(b.joueurs.filter((j) => j.groupe === 1), [], b.matchs).slice(0, 2).map((j) => j.id), ["Aigles", "Requins"]);
});
await test("poule corrigée après le lancement du tableau : les points du tableau ne sont pas effacés", async () => {
  const b = await jusquAuTableau(); await jouer(b, DEMIS[0]); const m = { ...b.matchs.find((x) => paire(x) === "Cobras-Requins") };
  const r = await enregistrerScore(b.db, { match: m, score1: m.score1 === 2 ? 2 : 0, score2: m.score2 === 2 ? 2 : 0 }); assert.equal(r.tableauLance, true); assert.equal(b.joueurs.find((j) => j.id === "Aigles").victoires, 4);
});
await test("l'équipe du match a changé, ou le match a disparu : rien n'est écrit", async () => {
  const b = await jusquAuTableau(); for (const r of DEMIS) await jouer(b, r);
  const f = b.matchs.find((x) => x.phase === "finale"), avant = { ...f }; f.joueur1_id = "Lynx";
  assert.equal((await enregistrerScore(b.db, { match: avant, score1: 5, score2: 1 })).etat, "change"); assert.equal(f.statut, "en_attente");
  b.matchs = b.matchs.filter((x) => x.id !== f.id); assert.equal((await enregistrerScore(b.db, { match: avant, score1: 5, score2: 1 })).etat, "annule");
});
await test("consolante à 3 équipes : l'exempt avance, une fois, et n'est pas un match joué", async () => {
  const js = joueurs().slice(0, 3), b = creerBase(genConsolanteMatchs(js, "t1", 2).map((m, i) => ({ ...m, id: `c${i}` })), js); b.tournoi.statut = "eliminatoires";
  await propagerByes(b.db, "t1"); const avant = JSON.stringify(b.matchs); await propagerByes(b.db, "t1"); assert.equal(JSON.stringify(b.matchs), avant);
  const m = b.matchs.find(estJouable); await enregistrerScore(b.db, { match: { ...m }, score1: 2, score2: 0 });
  const f = b.matchs.find((x) => x.round_bracket === 2); assert.ok(f.joueur1_id && f.joueur2_id); assert.equal(f.statut, "en_attente"); assert.equal(palmares(b).joues, 1);
});
await test("cases vides : on dit d'où viendra l'équipe", async () => {
  const b = await jusquAuTableau(), f = b.matchs.find((m) => m.phase === "finale"), p = b.matchs.find((m) => m.phase === "petite_finale");
  assert.equal(caseVide(f, 1, b.matchs, nom), "Vainqueur d'Aigles – Lynx"); assert.match(caseVide(p, 2, b.matchs, nom), /^Perdant de /);
  assert.equal(nomDuMatch(f, b.matchs), "Grande finale"); assert.equal(nomDuMatch(p, b.matchs), "Petite finale"); assert.equal(sourceDe(f, 2, b.matchs).position_bracket, 1);
  const demi = suiteDe("Aigles", { matchs: b.matchs, pilotage: conseilsTab(b), nom }); assert.equal(demi.etat, "conseille"); assert.equal(demi.contre, "Lynx");
  await jouer(b, DEMIS[0]); const s = suiteDe("Aigles", { matchs: b.matchs, pilotage: conseilsTab(b), nom }); assert.equal(s.etat, "attente"); assert.match(s.contre, /Vainqueur de (Dragons – Cobras|Cobras – Dragons)/);
});
await test("ordre probable d'une poule : tous les matchs, une seule fois", () => { const m = poules().filter((x) => x.groupe === 1), o = ordreProbable(m); assert.equal(new Set(o.map((x) => x.id)).size, 6); });
await test("sans petite finale : pas de troisième, deux demi-finalistes", async () => {
  const b = await jusquAuTableau(); b.matchs = b.matchs.filter((m) => m.phase !== "petite_finale"); for (const r of [...DEMIS, SUITE[4]]) await jouer(b, r);
  const p = palmares(b); assert.equal(p.troisieme, null); assert.deepEqual(p.demiFinalistes.map((j) => j.nom).sort(), ["Cobras", "Lynx"]); assert.equal(p.petitePrevue, false);
  assert.doesNotMatch(texteResultats(TOURNOI, p), /Troisième/);
  const c = avantCloture(b.matchs); assert.equal(c.fini, false); assert.equal(c.finaleJouee, true); assert.equal(c.reste.length, 3); assert.equal(c.jouables.length, 2); assert.equal(c.aVenir.length, 1);
});
await test("clôture avant la fin : pas de champion inventé ni de MVP sans victoire", async () => {
  const b = creerBase(poules()), p = palmares(b); assert.equal(p.champion, null); assert.equal(p.mvp, null); assert.equal(p.consolante, null); assert.equal(p.joues, 0);
});
await test("MVP au scoreur : meilleure moyenne, et on dit sur combien de matchs", async () => {
  const b = await toutJouer(); b.matchs.slice(0, 3).forEach((m) => { m.moy_j1 = 50; }); const p = palmares({ ...b, stats: { Aigles: { moy: 61.24, best: 70, finish: 80, nb180: 1 }, Dragons: { moy: 0 } } });
  assert.equal(p.mvp.equipe.nom, "Aigles"); assert.match(p.mvp.pourquoi, /61,2, sur les matchs joués au scoreur \(3 sur 19\)/); assert.equal(p.classement.find((c) => c.equipe.nom === "Dragons").moyenne, null);
});
await test("vieux tournoi aux points différents : on montre les points gardés, sans détail inventé", async () => { const b = await toutJouer(); b.joueurs[0].points = 42; const c = palmares(b).classement.find((x) => x.equipe.id === b.joueurs[0].id); assert.equal(c.points, 42); assert.equal(c.detail, null); });
await test("scores possibles : un seul vainqueur, qui atteint le nombre de manches", () => {
  assert.deepEqual(scoresPossibles(2), [[2, 0], [2, 1], [1, 2], [0, 2]]); assert.equal(scoresPossibles(5).length, 10); scoresPossibles(5).forEach(([a, b]) => assert.ok(scoreValide(a, b, 5)));
  for (const [a, b] of [[2, 2], [1, 1], [3, 0], [0, 0], [-1, 2], [1.5, 2]]) assert.equal(scoreValide(a, b, 2), false); assert.deepEqual(scoresPossibles(1), [[1, 0], [0, 1]]);
});
await test("inscrits : 0, 1 et 8 équipes, singulier, retrait, incomplètes, compte en double", () => {
  const d = (l) => direInscrits(compterInscrits(l, "doublette")), js = joueurs();
  assert.equal(d([]), "Aucun inscrit"); assert.equal(d(js.slice(0, 1)), "1 doublette · 2 joueurs"); assert.equal(d(js), "8 doublettes · 16 joueurs"); assert.equal(d(js.slice(1)), "7 doublettes · 14 joueurs");
  const seule = { id: "x", nom: "Zoé", membres: [{ nom: "Zoé" }, { nom: " " }] }, c = compterInscrits([...js, seule], "doublette"); assert.equal(c.personnes, 17); assert.equal(c.completes, 8); assert.deepEqual(c.incompletes, [seule]);
  assert.equal(estIncomplete({ nom: "Ana & Bob" }, true), false); assert.equal(estIncomplete({ nom: "Ana" }, true), true); assert.equal(estIncomplete({ nom: "Ana" }, false), false);
  assert.equal(direInscrits(compterInscrits([{ nom: "Ana" }], "simple")), "1 joueur"); assert.equal(direEquipes(2, false), "2 joueurs");
  assert.equal(compterInscrits([{ membres: [{ nom: "A", id: 1 }, { nom: "B", id: 2 }] }, { membres: [{ nom: "A", id: 1 }, { nom: "C" }] }], "doublette").personnes, 3);
});
await test("un exempt et un barrage ne comptent dans aucun point", () => {
  const s = statsDepuisMatchs(["a", "b"], [{ phase: "demi", statut: "termine", joueur1_id: "a", joueur2_id: null, gagnant_id: "a", score1: 0, score2: 0 }, { phase: "barrage", statut: "termine", joueur1_id: "a", joueur2_id: "b", gagnant_id: "a", score1: 1, score2: 0 }]);
  assert.equal(s.a.points, 0); assert.equal(s.a.victoires, 0); assert.deepEqual(detailPoints("a", []), { lignes: [], total: 0 });
});
await test("sans réponse du réseau, on rend la main", async () => { await assert.rejects(avecDelai(new Promise(() => {}), 20), /delai/); assert.equal(await avecDelai(Promise.resolve(3), 20), 3); });
await test("ancien tournoi « optimisé » : au plus un match par cible, équipes différentes", async () => {
  const b = creerBase(poules()), p = piloter({ matchs: b.matchs, candidats: b.matchs, nbCibles: 3, nom }), eq = p.conseilles.flatMap((c) => [c.match.joueur1_id, c.match.joueur2_id]);
  assert.equal(p.conseilles.length, 3); assert.equal(new Set(eq).size, 6);
});

console.log(`tournoi V9 — OK : ${ok}  ratés : ${rates.length}`);
if (rates.length) process.exit(1);
