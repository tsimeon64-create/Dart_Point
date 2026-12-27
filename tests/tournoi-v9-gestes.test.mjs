// V9 Tournois : s'inscrire, lancer, revenir en arrière, rejouer. Coupures et doubles appuis compris.
import assert from "node:assert/strict";
import { inscrire, ligneDe, modifierEquipe, retirer, verifierEquipe } from "../src/tournoi/inscription.js";
import { creerBarrages, croisements, egalites, lancerPoules, lancerTableau, nomRevanche, qualifier, rejouer, revenirInscriptions, revenirPoules, tailleTableau } from "../src/tournoi/organiser.js";
import { enregistrerScore } from "../src/tournoi/saisie.js";
import { lireLive, dansTableau } from "../src/tournoi/pilotage.js";
import { creerBase, joueurs, poules, trouver, vuDe, POULES, TOURNOI } from "./tournoi-fixture.mjs";

let ok = 0; const rates = [];
const test = async (titre, faire) => { try { await faire(); ok++; } catch (e) { rates.push(titre); console.error(`✗ ${titre}\n   ${e.message.split("\n").slice(0, 10).join("\n   ")}`); } };
const eq = (nom, a, b, compte = null) => ({ nom, compte, membres: [{ nom: a, id: compte }, { nom: b, id: null }] });
const solo = (nom, id = null) => ({ membres: [{ nom, id }] });
const salon = (js = []) => creerBase([], js, { ...TOURNOI, statut: "attente" });
const jouer = async (b, a, c, sa, sc) => { const m = trouver(b.matchs, a, c), [score1, score2] = vuDe(m, a, sa, sc); return enregistrerScore(b.db, { match: { ...m }, score1, score2 }); };
const REGLAGE = { nbPoules: 2, manches: 2, nbCibles: 2, nbQualifies: 2 };

await test("nom d'équipe facultatif, pour l'organisateur comme pour un invité", () => {
  assert.equal(ligneDe(eq("", "Léa", "Max"), true).nom, "Léa & Max");
  assert.equal(ligneDe(eq("  Les   Loups ", "Léa", "Max"), true).nom, "Les Loups");
  assert.deepEqual(ligneDe(solo("Zoé", "u1"), false), { nom: "Zoé", membres: null, joueur_id: "u1" });
});
await test("les erreurs disent quel champ corriger", () => {
  const js = [{ id: "a", nom: "Loups", joueur_id: "u1", membres: [{ nom: "Léa", id: "u1" }, { nom: "Max", id: "u2" }] }];
  assert.equal(verifierEquipe(eq("", "", "Max"), js, true).champ, "j1");
  assert.equal(verifierEquipe(eq("", "Tom", ""), js, true).champ, "j2");
  assert.equal(verifierEquipe(eq("", "Tom", "tom "), js, true).champ, "j2");
  assert.equal(verifierEquipe(eq("loups", "Tom", "Zoé"), js, true).champ, "nom");
  const binome = { nom: "X", membres: [{ nom: "Tom", id: null }, { nom: "Max", id: "u2" }] };
  assert.deepEqual(verifierEquipe(binome, js, true), { champ: "j2", texte: "Max joue déjà dans l'équipe « Loups »." });
  assert.equal(verifierEquipe(binome, js, true, "a"), null, "modifier sa propre équipe reste permis");
  assert.equal(verifierEquipe(eq("", "Tom", "Zoé"), js, true), null);
});
await test("en simple : deux invités du même nom refusés, un compte garde son pseudo", () => {
  const js = [{ id: "a", nom: "Max", joueur_id: null, membres: null }];
  assert.equal(verifierEquipe(solo("max"), js, false).champ, "j1");
  assert.equal(verifierEquipe(solo("Max", "u9"), js, false), null);
  assert.equal(verifierEquipe(solo("Max", "u9"), [{ id: "b", nom: "Max", joueur_id: "u9" }], false).champ, "j1");
});
await test("inscription refusée quand le tournoi vient d'être lancé", async () => {
  const b = salon(); b.tournoi.statut = "poules";
  assert.deepEqual(await inscrire(b.db, { tournoiId: "t1", equipe: eq("", "Léa", "Max"), doublette: true }), { etat: "ferme", statut: "poules" });
  assert.equal(b.joueurs.length, 0);
});
await test("réponse perdue puis réessai : l'équipe n'est là qu'une fois", async () => {
  const b = salon(), demande = { tournoiId: "t1", equipe: eq("", "Léa", "Max"), doublette: true }, ajouter = b.db.addJoueur;
  b.db.addJoueur = async (d) => { await ajouter(d); b.db.addJoueur = ajouter; throw new TypeError("Failed to fetch"); };
  await assert.rejects(inscrire(b.db, demande));
  assert.equal((await inscrire(b.db, { ...demande, reprise: true })).etat, "ok");
  assert.equal(b.joueurs.length, 1);
});
await test("le serveur refuse la photo : l'équipe est inscrite sans elle", async () => {
  const b = salon(), ajouter = b.db.addJoueur; b.db.addJoueur = (d) => (d.photo ? Promise.reject(Object.assign(new Error("colonne"), { status: 400 })) : ajouter(d));
  const r = await inscrire(b.db, { tournoiId: "t1", equipe: eq("", "Léa", "Max"), doublette: true, photo: "data:x" });
  assert.equal(r.etat, "ok"); assert.equal(r.sansPhoto, true); assert.equal(b.joueurs[0].membres.length, 2);
});
await test("deux téléphones inscrivent la même équipe : le deuxième l'apprend", async () => {
  const b = salon(), d = { tournoiId: "t1", equipe: eq("", "Léa", "Max"), doublette: true };
  await inscrire(b.db, d); const r = await inscrire(b.db, d);
  assert.equal(r.etat, "erreur"); assert.equal(b.joueurs.length, 1);
});
await test("compléter une équipe, et ne plus rien retirer une fois lancé", async () => {
  const b = salon([{ id: "a", nom: "Loups", joueur_id: null, membres: [{ nom: "Léa", id: null }] }]);
  assert.equal((await modifierEquipe(b.db, { tournoiId: "t1", id: "a", equipe: eq("Loups", "Léa", "Max"), doublette: true })).etat, "ok");
  assert.equal(b.joueurs[0].membres[1].nom, "Max");
  b.tournoi.statut = "poules"; assert.equal((await retirer(b.db, { tournoiId: "t1", id: "a" })).etat, "ferme"); assert.equal(b.joueurs.length, 1);
});

const inscrits = () => joueurs().map((j) => ({ ...j, groupe: 1 }));
await test("lancer les poules : 8 équipes, 2 poules de 4, 12 matchs, réglages gardés", async () => {
  const b = salon(inscrits()), r = await lancerPoules(b.db, { tournoi: b.tournoi, joueurs: b.joueurs, reglage: { ...REGLAGE, nbQualifies: 1, nbCibles: 3 } });
  assert.deepEqual(r, { etat: "ok", qualifGarde: true });
  assert.equal(b.matchs.length, 12); assert.deepEqual([1, 2].map((g) => b.joueurs.filter((j) => j.groupe === g).length), [4, 4]);
  assert.deepEqual([b.tournoi.statut, b.tournoi.nb_cibles, b.tournoi.nb_qualifies, b.tournoi.cibles_mode], ["poules", 3, 1, "par_poule"]);
});
await test("deux appuis sur « Lancer » : un seul tirage", async () => {
  const b = salon(inscrits()), d = { tournoi: b.tournoi, joueurs: b.joueurs, reglage: REGLAGE };
  const r = await Promise.all([lancerPoules(b.db, d), lancerPoules(b.db, d)]);
  assert.deepEqual(r.map((x) => x.etat).sort(), ["deja", "ok"]); assert.equal(b.matchs.length, 12);
});
await test("coupure pendant le tirage : les inscriptions rouvrent, aucun match à moitié créé", async () => {
  const b = salon(inscrits()), ajouter = b.db.addMatchs; b.db.addMatchs = async () => { throw new TypeError("Failed to fetch"); };
  await assert.rejects(lancerPoules(b.db, { tournoi: b.tournoi, joueurs: b.joueurs, reglage: REGLAGE }));
  assert.equal(b.tournoi.statut, "attente"); assert.equal(b.matchs.length, 0);
  // Réponse perdue mais matchs créés : on continue, on ne retire pas deux fois.
  b.db.addMatchs = async (l) => { await ajouter(l); throw new TypeError("Failed to fetch"); };
  assert.equal((await lancerPoules(b.db, { tournoi: b.tournoi, joueurs: b.joueurs, reglage: REGLAGE })).etat, "ok"); assert.equal(b.matchs.length, 12);
});
const finies = async () => { const b = creerBase(poules()); for (const r of POULES) await jouer(b, ...r); return b; };
await test("lancer le tableau : les bons croisements, petite finale et consolante", async () => {
  const b = await finies(), q = qualifier({ joueurs: b.joueurs, matchs: b.matchs, nbQual: 2 });
  assert.deepEqual(q.tete.map((j) => j.id), ["Aigles", "Cobras", "Dragons", "Lynx"]); assert.deepEqual(q.conso.map((j) => j.id).slice(0, 2).sort(), ["Loups", "Requins"]);
  const paires = croisements({ joueurs: b.joueurs, matchs: b.matchs, nbQual: 2, taille: 4 }).map((p) => p.map((j) => j.id).sort().join("-")).sort();
  const r = await lancerTableau(b.db, { tournoi: b.tournoi, nbQual: 2, reglage: { bracketSize: 4, petiteFinale: true, consolante: true, nbConso: 2, manchesMap: { demi: 3, finale: 5, petite_finale: 2, consolante: 2 } } });
  assert.equal(r.etat, "ok"); assert.equal(b.tournoi.statut, "eliminatoires");
  assert.deepEqual(b.matchs.filter((m) => m.phase === "demi").map((m) => [m.joueur1_id, m.joueur2_id].sort().join("-")).sort(), paires, "l'aperçu montre les vrais croisements");
  assert.equal(b.matchs.filter(dansTableau).length, 7); assert.equal(b.matchs.find((m) => m.phase === "finale").manches_max, 5);
});
await test("tableau : une poule pas finie ou une égalité bloquent, un restant de lancement coupé est nettoyé", async () => {
  const b = await finies(), d = { tournoi: b.tournoi, nbQual: 2, reglage: { bracketSize: 4, petiteFinale: true } };
  b.matchs.find((m) => m.phase === "poules").statut = "en_attente"; assert.equal((await lancerTableau(b.db, d)).etat, "poules");
  b.matchs.find((m) => m.phase === "poules").statut = "termine";
  const ajouter = b.db.addMatchs; b.db.addMatchs = async (l) => { await ajouter(l); b.db.addMatchs = ajouter; throw new TypeError("Failed to fetch"); };
  await assert.rejects(lancerTableau(b.db, d)); assert.equal(b.matchs.filter(dansTableau).length, 4);
  assert.equal((await lancerTableau(b.db, d)).etat, "ok"); assert.equal(b.matchs.filter(dansTableau).length, 4, "pas de tableau en double");
  assert.equal((await lancerTableau(b.db, d)).etat, "deja");
});
await test("égalité parfaite à trois : barrages 701 créés une seule fois", async () => {
  const js = joueurs().filter((j) => ["Aigles", "Requins", "Cobras"].includes(j.id)), b = creerBase(poules().filter((m) => js.some((j) => j.id === m.joueur1_id) && js.some((j) => j.id === m.joueur2_id)), js);
  await jouer(b, "Aigles", "Requins", 2, 0); await jouer(b, "Requins", "Cobras", 2, 0); await jouer(b, "Cobras", "Aigles", 2, 0);
  const e = egalites({ joueurs: b.joueurs, matchs: b.matchs, nbQual: 1 }); assert.ok(e.aCreer.length > 0);
  const n = await creerBarrages(b.db, { tournoi: b.tournoi, nbQual: 1 }); assert.equal(n, e.aCreer.length);
  assert.equal(await creerBarrages(b.db, { tournoi: b.tournoi, nbQual: 1 }), 0);
  assert.equal((await lancerTableau(b.db, { tournoi: b.tournoi, nbQual: 1, reglage: {} })).etat, "barrages");
});
await test("revenir aux poules garde les scores de poule, revenir aux inscriptions garde les équipes", async () => {
  const b = await finies(); await lancerTableau(b.db, { tournoi: b.tournoi, nbQual: 2, reglage: { bracketSize: 4 } });
  const demi = b.matchs.find((m) => m.phase === "demi"); await enregistrerScore(b.db, { match: { ...demi }, score1: demi.manches_max, score2: 0 });
  await revenirPoules(b.db, { tournoi: b.tournoi });
  assert.equal(b.tournoi.statut, "poules"); assert.equal(b.matchs.length, 12); assert.equal(b.joueurs.find((j) => j.id === "Aigles").victoires, 3);
  await revenirInscriptions(b.db, { tournoi: b.tournoi });
  assert.equal(b.tournoi.statut, "attente"); assert.equal(b.matchs.length, 0); assert.equal(b.joueurs.length, 8); assert.ok(b.joueurs.every((j) => j.points === 0));
});
await test("revanche : mêmes équipes, mêmes réglages, nom qui ne s'allonge pas", async () => {
  assert.deepEqual([nomRevanche("Vendredi"), nomRevanche("Vendredi (replay)"), nomRevanche("Vendredi (replay) (replay)"), nomRevanche("Vendredi (revanche)"), nomRevanche("Vendredi (revanche 2)")], ["Vendredi (revanche)", "Vendredi (revanche 2)", "Vendredi (revanche 3)", "Vendredi (revanche 2)", "Vendredi (revanche 3)"]);
  const b = creerBase([]); const t = await rejouer(b.db, { tournoi: b.tournoi, joueurs: b.joueurs.slice(0, 2), photos: { Aigles: "data:x" }, auteur: { id: "u1", pseudo: "Léa" } });
  assert.deepEqual([t.format, t.mode, t.nb_cibles, t.statut, t.createur_id], ["doublette", "501", 2, "attente", "u1"]);
  const copies = b.joueurs.filter((j) => j.tournoi_id === "t2"); assert.equal(copies.length, 2); assert.equal(copies.find((j) => j.nom === "Aigles").photo, "data:x"); assert.equal(copies[0].membres.length, 2);
});
await test("taille du tableau : jamais trop petite, jamais plus du double", () => { assert.deepEqual([tailleTableau(4, 6), tailleTableau(16, 6), tailleTableau(8, 6), tailleTableau(null, 4)], [8, 8, 8, 4]); });
await test("un scoreur oublié sur un match déjà saisi ne bloque plus ses équipes", () => {
  const l = [{ id: 1, joueur1_id: "a", joueur2_id: "b", statut: "termine", phase: "poules" }, { id: 2, joueur1_id: "c", joueur2_id: "d", statut: "en_attente", phase: "poules" }];
  const live = lireLive([{ joueur1_id: "b", joueur2_id: "a" }, { joueur1_id: "d", joueur2_id: "c" }], l);
  assert.deepEqual([[...live.pairs], [...live.occ].sort()], [["c|d"], ["c", "d"]]);
  assert.deepEqual([...lireLive([{ joueur1_id: "a", joueur2_id: "b" }], [...l, { id: 3, joueur1_id: "b", joueur2_id: "a", statut: "en_attente", phase: "finale" }]).pairs], ["a|b"]);
});
console.log(`Gestes du tournoi : ${ok} OK, ${rates.length} ratés`); if (rates.length) process.exit(1);
