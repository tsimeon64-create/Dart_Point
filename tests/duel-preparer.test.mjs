// Avant le match : choisir un adversaire, les enjeux, créer / modifier / annuler, contester, la rivalité.
// Lancer : node tests/duel-preparer.test.mjs (aucun réseau : la base est remplacée par une fausse)
import assert from "node:assert/strict";
import { aContester, bilanContestation, bilanEcrit, caseAValider, chances, cleSemaine, debutSemaine, effets, enjeuDoublette, enjeux, faceEcrite, formatEcrit, melanger, peutContester, recents,
  resteEcrit, resteSemaine, resultatEcrit, rivaliteJouee, semaineEcrite, tirerRivaux, trouver } from "../src/duel/preparer.js";
import { adversaireDePage, estPageDuel, estRivalite, pageDuel } from "../src/duel/pages.js";
import { bilansContre, faceAFace } from "../src/profil/statsJoueur.js";
import { pageReservee } from "../src/refonte/destination.js";

let n = 0;
const test = async (nom, f) => { await f(); n++; console.log("ok -", nom); };
const plat = (s) => String(s).replace(/[\u00a0\u202f]/g, " ");
const MOI = "11111111-1111-4111-8111-111111111111", LUI = "22222222-2222-4222-8222-222222222222", AUTRE = "33333333-3333-4333-8333-333333333333";
const H = 3600000, MAINTENANT = new Date(2026, 11, 26, 15, 0).getTime();
let num = 0;
const match = (o = {}) => ({ id: `d${++num}`, date: MAINTENANT - 2 * H, statut: "termine", type: "drix", mode: "501", manches: 2, challenger_id: MOI, challenger_pseudo: "Thomas", defie_id: LUI, defie_pseudo: "Maéva",
  gagnant_id: LUI, score_manches_challenger: 1, score_manches_defie: 2, valide_challenger: false, valide_defie: true, ...o });
const recu = (o = {}) => match({ challenger_id: LUI, challenger_pseudo: "Maéva", defie_id: MOI, defie_pseudo: "Thomas", score_manches_challenger: 2, score_manches_defie: 1, valide_challenger: true, valide_defie: false, ...o });

// ── Choisir ──
await test("la recherche ignore les accents et les majuscules, dans les deux sens", () => {
  const l = ["Zoé", "ZOE64", "Azoé", "Noël", "Francois", "François B", "Eden"].map((pseudo) => ({ pseudo }));
  assert.deepEqual(trouver(l, "zoe").map((j) => j.pseudo), ["Zoé", "ZOE64", "Azoé"]);   // ceux qui commencent ainsi d'abord
  assert.deepEqual(trouver(l, "NOËL").map((j) => j.pseudo), ["Noël"]);
  assert.deepEqual(trouver(l, "françois").map((j) => j.pseudo), ["Francois", "François B"]);
  assert.deepEqual(trouver(l, "  "), []); assert.deepEqual(trouver(l, "xyz"), []); assert.deepEqual(trouver([{ pseudo: null }], "a"), []);
});
await test("les récents : chaque adversaire une fois, le dernier match d'abord", () => {
  const l = [match({ date: 5 }), recu({ date: 9 }), match({ date: 7, defie_id: AUTRE, defie_pseudo: "Noa" }), match({ date: 20, statut: "accepte", gagnant_id: null, defie_id: "x" }), match({ date: 30, defie_id: null })];
  assert.deepEqual(recents(l, MOI).map((r) => [r.pseudo, r.date]), [["Maéva", 9], ["Noa", 7]]);
  assert.equal(recents(l, MOI, 1).length, 1); assert.deepEqual(recents(null, MOI), []); assert.deepEqual(recents([match({ defie_id: MOI })], MOI), []);
});
await test("le face-à-face s'écrit avec les noms, jamais « 7V - 2D »", () => {
  const l = [...Array(7)].map(() => match({ gagnant_id: MOI })).concat(match(), recu({ gagnant_id: LUI }));
  const f = faceAFace(l, MOI, LUI), t = { pseudo: "Thomas" }, m = { pseudo: "Maéva" };
  assert.equal(plat(faceEcrite(f, t, m)), "Thomas 7 victoires · Maéva 2");
  assert.equal(plat(faceEcrite(faceAFace([match({ gagnant_id: MOI })], MOI, LUI), t, m)), "Thomas 1 victoire · Maéva 0");
  assert.match(faceEcrite(faceAFace([], MOI, LUI), t, m), /^Aucun match entre Thomas et Maéva/);
  const b = (v, d) => plat(bilanEcrit({ matchs: v + d, victoires: v, defaites: d }, "Maéva"));
  assert.equal(b(7, 2), "Tu mènes 7 à 2"); assert.equal(b(1, 4), "Maéva mène 4 à 1"); assert.equal(b(2, 2), "2 partout entre vous"); assert.equal(bilanEcrit(undefined, "Maéva"), null);
  assert.equal(bilansContre(l, MOI)[0].victoires, 7);
});

// ── Régler ──
const e = (o) => enjeux({ type: "drix", mode: "501", manches: 1, moi: { drix: 1146 }, adversaire: { drix: 997 }, ...o });
await test("les enjeux de la maquette : 1 146 contre 997", () => {
  assert.deepEqual(e(), { moi: { gain: 10, perte: 22 }, lui: { gain: 22, perte: 10 } });
  assert.deepEqual(e({ adversaire: { drix: 1146 } }), { moi: { gain: 16, perte: 16 }, lui: { gain: 16, perte: 16 } });
});
await test("les enjeux : plancher de 7 par manche, Cricket en une manche", () => {
  assert.deepEqual(e({ moi: { drix: 1900 } }).moi, { gain: 7, perte: 32 });
  assert.deepEqual(e({ moi: { drix: 1900 }, manches: 3 }).moi, { gain: 21, perte: 95 });
  assert.deepEqual(e({ mode: "Cricket", manches: 5 }), e());
});
await test("les enjeux : rivalité +50 / 0, rien en amical, DRIX illisible = on le dit", () => {
  assert.deepEqual(e({ type: "rivalite", manches: 5 }), { moi: { gain: 50, perte: 0 }, lui: { gain: 50, perte: 0 } });
  assert.equal(e({ type: "amical" }), null);
  assert.deepEqual(e({ adversaire: { drix: null } }), { inconnu: true }); assert.deepEqual(e({ moi: { drix: undefined } }), { inconnu: true });
});
await test("les textes : format, effets réels en amical et au Cricket", () => {
  assert.equal(plat(formatEcrit("501", 1)), "501 · premier à 1 manche"); assert.equal(plat(formatEcrit("301", 3)), "301 · premier à 3 manches"); assert.equal(formatEcrit("Cricket", 1), "Cricket");
  assert.equal(effets({ type: "drix", mode: "501" }), null); assert.match(effets({ type: "amical", mode: "501" }), /compte quand même.*XP/);
  assert.match(effets({ type: "amical", mode: "Cricket" }), /pas d'XP/); assert.match(effets({ type: "drix", mode: "Cricket" }), /une manche/);
});
await test("doublette : moyenne des équipes, gain et perte opposés", () => {
  const d = enjeuDoublette([{ drix: 1200 }, { drix: 1000 }], [{ drix: 1000 }, { drix: 1200 }], 2);
  assert.deepEqual(d, { a: 1100, b: 1100, gain: 32, perte: 32 });
});

// ── Contester ──
const ok = (d) => peutContester(d, MOI, MAINTENANT);
await test("contester : le perdant peut, qu'il ait lancé le duel ou qu'il ait été défié", () => {
  assert.equal(ok(match()), true); assert.equal(ok(recu()), true);
  assert.equal(caseAValider(match(), MOI), "valide_challenger"); assert.equal(caseAValider(recu(), MOI), "valide_defie"); assert.equal(caseAValider(match(), AUTRE), null);
  assert.equal(plat(resultatEcrit(match(), MOI)), "Maéva a gagné 2 à 1 contre toi"); assert.equal(plat(resultatEcrit(recu(), MOI)), "Maéva a gagné 2 à 1 contre toi");
  assert.equal(plat(resultatEcrit(match({ score_manches_challenger: 1, score_manches_defie: 1 }), MOI)), "Maéva a gagné 1 à 0 contre toi");   // vieux score égal
});
await test("contester : interdit au gagnant, après 24 h, une deuxième fois, au Cricket, hors match terminé, à un autre joueur", () => {
  assert.equal(ok(match({ gagnant_id: MOI })), false); assert.equal(ok(recu({ gagnant_id: MOI })), false);
  assert.equal(ok(match({ date: MAINTENANT - 24 * H })), false); assert.equal(ok(match({ date: MAINTENANT - 24 * H + 1000 })), true); assert.equal(ok(match({ date: null })), false);
  assert.equal(ok(match({ valide_challenger: true })), false); assert.equal(ok(recu({ valide_defie: true })), false);
  for (const statut of ["conteste", "annule_admin", "abandonne", "accepte", "en_attente"]) assert.equal(ok(match({ statut })), false, statut);
  assert.equal(ok(match({ mode: "Cricket" })), false); assert.equal(ok(match({ gagnant_id: null })), false); assert.equal(peutContester(match(), AUTRE, MAINTENANT), false);
  assert.equal(aContester([match(), recu(), match({ gagnant_id: MOI }), match({ mode: "Cricket" })], MOI, MAINTENANT).length, 2);
});
await test("contester : le temps qui reste, et un compte rendu qui ne cache pas un échec", () => {
  assert.equal(plat(resteEcrit(match(), MAINTENANT)), "encore 22 h"); assert.equal(plat(resteEcrit(match({ date: MAINTENANT - 23.5 * H }), MAINTENANT)), "encore 30 min");
  assert.match(plat(bilanContestation({ ok: true, rendus: [{ pseudo: "Maéva", delta: 22, apres: 997 }, { pseudo: "Thomas", delta: -22, apres: 1146 }] })), /Maéva : −22, soit 997 DRIX\n• Thomas : \+22, soit 1 146 DRIX/);
  assert.match(bilanContestation({ ok: false, raison: "coupure" }), /n'ont pas pu être rendus[^]*coupure[^]*Préviens Thomas/);
  assert.match(bilanContestation({ ok: true, rendus: [], echecs: ["Maéva : panne"] }), /aucun DRIX n'a pu être rendu[^]*Maéva : panne/);
  assert.match(bilanContestation({ ok: true, sansEnjeu: true, statsFaites: true }), /amical[^]*retiré de vos statistiques/); assert.match(bilanContestation({ ok: true, aucunMouvement: true }), /Aucun mouvement/);
});

// ── Rivalité ──
// L'ancien mélange de l'appli, recopié : un téléphone pas à jour doit tirer les mêmes paires.
const ancien = (arr, seed) => { const a = [...arr]; let s = (seed >>> 0) || 1; for (let i = a.length - 1; i > 0; i--) { s = Math.imul(s ^ (s >>> 15), s | 1) >>> 0; s = (s ^ (s + Math.imul(s ^ (s >>> 7), s | 61))) >>> 0; s = (s ^ (s >>> 14)) >>> 0; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
await test("rivalité : même tirage que l'ancienne version, et chacun est le rival de son rival", () => {
  const membres = (k) => [...Array(k)].map((_, i) => ({ id: `j${String(i).padStart(2, "0")}` }));
  assert.deepEqual(melanger(membres(30), 202652), ancien(membres(30), 202652));
  for (const k of [2, 3, 8, 9]) for (const semaine of ["2026-W52", "2026-W53", "2027-W01"]) {
    const l = membres(k), de = (id) => tirerRivaux([...l].reverse(), id, semaine).map((r) => r.id);
    let doubles = 0;
    l.forEach((j) => { const r = de(j.id); assert.ok(r.length && !r.includes(j.id)); r.forEach((x) => assert.ok(de(x).includes(j.id), `${j.id} et ${x}`)); if (r.length === 2) doubles++; });
    assert.equal(doubles, k % 2);   // nombre impair : un seul joueur a deux rivaux
  }
  assert.deepEqual(tirerRivaux(membres(1), "j00", "2026-W52"), []); assert.deepEqual(tirerRivaux(membres(4), "absent", "2026-W52"), []);
});
await test("rivalité : la semaine va du lundi au dimanche soir", () => {
  const dimanche = new Date(2026, 11, 27, 22, 30), lundi = new Date(2026, 11, 28, 0, 5);
  assert.equal(cleSemaine(dimanche), "2026-W52"); assert.equal(cleSemaine(lundi), "2026-W53"); assert.equal(cleSemaine(new Date(2027, 0, 1)), "2026-W53"); assert.equal(cleSemaine(new Date(2027, 0, 4)), "2027-W01");
  assert.equal(plat(resteSemaine(dimanche.getTime())), "1 h 30 min");   // avant : « 7 j », tout le dimanche
  assert.equal(plat(resteSemaine(MAINTENANT)), "1 j 9 h"); assert.equal(plat(resteSemaine(new Date(2026, 11, 27, 23, 40).getTime())), "20 min");
  assert.equal(new Date(debutSemaine(dimanche.getTime())).getDate(), 21);
  assert.equal(plat(semaineEcrite(MAINTENANT)), "du 21 au 27 décembre"); assert.equal(plat(semaineEcrite(lundi.getTime())), "du 28 décembre au 3 janvier");
});
await test("rivalité : jouée cette semaine, gagnée ou perdue ; un match classé ne compte pas", () => {
  const r = (o) => rivaliteJouee([match({ type: "rivalite", ...o })], MOI, LUI, MAINTENANT);
  assert.equal(r({ gagnant_id: MOI }), "gagnee"); assert.equal(r({}), "perdue"); assert.equal(r({ type: "drix" }), null); assert.equal(r({ date: debutSemaine(MAINTENANT) - 1 }), null);
  assert.equal(r({ statut: "accepte", gagnant_id: null }), null); assert.equal(r({ statut: "conteste" }), null); assert.equal(rivaliteJouee([], MOI, LUI, MAINTENANT), null);
  assert.equal(chances(1000, 1000), 50); assert.equal(chances(1146, 997) + chances(997, 1146), 100);
});

// ── Adresses ──
await test("les adresses : « duel-<id> », rivalité, page de membre, sans confondre avec le match", () => {
  assert.equal(adversaireDePage(pageDuel(LUI)), LUI); assert.equal(adversaireDePage(pageDuel(LUI, true)), LUI);
  assert.equal(estRivalite(pageDuel(LUI)), false); assert.equal(estRivalite(pageDuel(LUI, true)), true);
  assert.equal(estPageDuel(`scoreur-duel-${LUI}`), false); assert.equal(adversaireDePage("duel-nimporte"), null); assert.equal(adversaireDePage(undefined), null);
  assert.equal(pageReservee(pageDuel(LUI)), true); assert.equal(pageReservee("drix"), false);
});

// ── Créer, modifier, annuler : une fausse base derrière le vrai code ──
const memoire = new Map();
globalThis.localStorage = { getItem: (k) => (memoire.has(k) ? memoire.get(k) : null), setItem: (k, v) => memoire.set(k, String(v)), removeItem: (k) => memoire.delete(k) };
let base, demandes, panne;
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url), chemin = u.pathname.split("/").pop(), methode = opts.method || "GET", corps = opts.body ? JSON.parse(opts.body) : null;
  demandes.push(`${methode} ${chemin}`);
  if (panne?.(methode, chemin)) return new Response(JSON.stringify({ message: "panne" }), { status: 503 });
  let l = base[chemin];
  if (methode === "POST") { l = [{ id: `neuf-${base.duels.length}`, ...corps }]; base.duels.push(l[0]); }
  else { u.searchParams.forEach((v, k) => { if (v.startsWith("eq.")) l = l.filter((x) => String(x[k]) === v.slice(3)); if (v.startsWith("in.(")) l = l.filter((x) => v.slice(4, -1).split(",").includes(String(x[k]))); }); if (methode === "PATCH") l.forEach((x) => Object.assign(x, corps)); }
  return new Response(JSON.stringify(l), { status: 200, headers: { "Content-Type": "application/json" } });
};
const { annulerDuel, creerDuel, inscrireDuel, modifierDuel, motif, reprendreDuel } = await import("../src/duel/creerDuel.js");
const neuf = () => { memoire.clear(); demandes = []; panne = null; base = { duels: [], joueurs: [{ id: MOI, drix: 1146 }, { id: LUI, drix: 997 }] }; };
const duo = { moi: { id: MOI, pseudo: "Thomas" }, adversaire: { id: LUI, pseudo: "Maéva" } };
await test("créer : un seul duel, prêt à jouer, et la bonne page", async () => {
  neuf();
  const { duel, page } = await creerDuel({ ...duo, mode: "501", manches: 3, type: "amical" });
  assert.equal(page, `scoreur-duel-${duel.id}`); assert.deepEqual(demandes, ["POST duels"]);
  const { id, date, ...l } = base.duels[0]; assert.ok(id && Date.now() - date < 5000);
  assert.deepEqual(l, { challenger_id: MOI, challenger_pseudo: "Thomas", defie_id: LUI, defie_pseudo: "Maéva", statut: "accepte", type: "amical", mode: "501", manches: 3, valide_challenger: false, valide_defie: false, score_manches_challenger: 0, score_manches_defie: 0 });
});
await test("créer au Cricket : une manche, les vrais DRIX mémorisés ; DRIX illisible = rien n'est créé", async () => {
  neuf();
  const { duel, page } = await creerDuel({ ...duo, mode: "Cricket", manches: 4, type: "drix" });
  assert.equal(page, "cricket-config"); assert.equal(duel.manches, 1);
  const m = JSON.parse(memoire.get("dp_cricket_duel")); assert.deepEqual([m.duelId, m.challengerDrix, m.defiDrix, m.type], [duel.id, 1146, 997, "drix"]);
  neuf(); base.joueurs.pop();
  await assert.rejects(creerDuel({ ...duo, mode: "Cricket", manches: 1, type: "drix" }), /DRIX illisible/); assert.equal(base.duels.length, 0);
});
await test("créer : une panne remonte à l'écran, et jouer contre soi-même est refusé", async () => {
  neuf(); panne = (m) => m === "POST";
  const err = await creerDuel({ ...duo, mode: "501", manches: 1, type: "drix" }).catch((x) => x);
  assert.ok(err instanceof Error); assert.equal(motif(err, "phrase de l'écran"), "phrase de l'écran");
  const soi = await creerDuel({ moi: duo.moi, adversaire: duo.moi, mode: "501", manches: 1, type: "drix" }).catch((x) => x);
  assert.match(motif(soi, ""), /contre toi-même/); assert.equal(base.duels.length, 0);
});
await test("l'invitation en ligne passe par la même porte, en attente et amicale", async () => {
  neuf(); await inscrireDuel({ ...duo, mode: "301", manches: 2, type: "amical", statut: "en_attente" });
  assert.deepEqual([base.duels[0].statut, base.duels[0].type, base.duels[0].mode, base.duels[0].manches], ["en_attente", "amical", "301", 2]);
});
await test("modifier : seulement un match encore ouvert ; passer au Cricket et en revenir", async () => {
  neuf(); const { duel } = await creerDuel({ ...duo, mode: "501", manches: 1, type: "drix" });
  const r = await modifierDuel({ duel, ...duo, mode: "Cricket", manches: 3, type: "amical" });
  assert.equal(r.page, "cricket-config"); assert.deepEqual([base.duels[0].mode, base.duels[0].manches, base.duels[0].type], ["Cricket", 1, "amical"]); assert.ok(memoire.has("dp_cricket_duel"));
  const retour = await modifierDuel({ duel: r.duel, ...duo, mode: "301", manches: 5, type: "drix" });
  assert.equal(retour.page, `scoreur-duel-${duel.id}`); assert.equal(retour.duel.manches, 5); assert.equal(memoire.has("dp_cricket_duel"), false);
  base.duels[0].statut = "termine";
  const err = await modifierDuel({ duel, ...duo, mode: "501", manches: 2, type: "drix" }).catch((x) => x);
  assert.equal(motif(err, ""), "Ce match a déjà commencé ou est terminé."); assert.equal(base.duels[0].manches, 5);
});
await test("annuler : le match ouvert devient « abandonné », son brouillon s'efface ; un match fini n'est pas touché", async () => {
  neuf(); const { duel } = await creerDuel({ ...duo, mode: "501", manches: 1, type: "drix" }); memoire.set(`dp_game_${duel.id}`, "{}");
  await annulerDuel(duel.id); assert.equal(base.duels[0].statut, "abandonne"); assert.equal(memoire.has(`dp_game_${duel.id}`), false);
  base.duels[0].statut = "termine"; memoire.set(`dp_game_${duel.id}`, "{}");
  await assert.rejects(annulerDuel(duel.id), /déjà commencé/); assert.equal(base.duels[0].statut, "termine"); assert.ok(memoire.has(`dp_game_${duel.id}`));
});
await test("reprendre : garde le brouillon, refuse un match déjà fini, remémorise le Cricket", async () => {
  neuf(); const { duel } = await creerDuel({ ...duo, mode: "501", manches: 1, type: "drix" }); memoire.set(`dp_game_${duel.id}`, "{}");
  assert.equal(await reprendreDuel(duel), `scoreur-duel-${duel.id}`); assert.ok(memoire.has(`dp_game_${duel.id}`));
  base.duels[0].gagnant_id = MOI; await assert.rejects(reprendreDuel(duel), /terminé/);
  neuf(); const c = (await creerDuel({ ...duo, mode: "Cricket", manches: 1, type: "drix" })).duel; memoire.clear(); base.joueurs[1].drix = 1010;
  assert.equal(await reprendreDuel(c), "cricket-config"); assert.equal(JSON.parse(memoire.get("dp_cricket_duel")).defiDrix, 1010);
});

console.log(`\n${n} tests passés`);
