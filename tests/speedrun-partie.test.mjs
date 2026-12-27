// Départ, enregistrement et reprise d'un speedrun, sur une petite base qui répond comme la vraie :
// node tests/speedrun-partie.test.mjs
import assert from "node:assert/strict";
import { C, D, faireBase, reseau, serrure, telephone } from "./fausse-base.mjs";
import { abandonner, enAttente, enregistrer, gainInscrit, lireTentative, marquerVu, oublierDoute, partir, reprendreSpeedruns, resultatLocal, suivre, terminer } from "../src/speedrun/partie.js";

let ok = 0;
const test = async (nom, f) => { await f(); ok++; console.log("  ✓", nom); };
console.warn = () => {};
const JOUR = "2026-12-27", MIDI = Date.UTC(2026, 11, 27, 12), TABLE = { finish: "chrono_finish_scores", scoreur: "chrono_scoreur_scores" };
const THOMAS = { id: C, pseudo: "Thomas", photo: "t.jpg" };
const monde = (panne) => {
  const t = faireBase((x) => { x.chrono_finish_scores = []; x.chrono_scoreur_scores = []; }), r = reseau(t, panne), tel = telephone();
  let n = 0;
  // La vraie base numérote les tentatives et note l'heure de création.
  const appel = async (chemin, o = {}) => { if (o.method === "POST" && chemin.startsWith("chrono_")) o = { ...o, body: JSON.stringify({ id: ++n, created_at: new Date(heure.t).toISOString(), ...JSON.parse(o.body) }) }; return r.appel(chemin, o); };
  const heure = { t: MIDI }, verrous = serrure();
  return { t, r, tel, heure, opts: { appel, stockage: tel, pause: 0, delai: 400, horloge: () => heure.t, verrous } };
};
const FINISH = { temps_ms: 40929, erreurs: 1, etapes: [{ finish: 34, timeMs: 10482, mistakes: 0, darts: ["D17"] }, { finish: 86, timeMs: 11724, mistakes: 1, darts: ["T18", "D16"] }] };
const SCOREUR = { temps_ms: 34691, erreurs: 1, etapes: [{ score: 58, label: "20·20·18", timeMs: 3000, fautes: [] }, { score: 7, label: "5·1·1", timeMs: 2000, fautes: [437] }] };
const drix = (m, id = C) => m.t.joueurs.find((j) => j.id === id).drix, gains = (m) => m.t.drix_mouvements.filter((l) => l.adversaire_pseudo?.startsWith("⏱"));
const jouer = async (m, cle, res, jour = JOUR) => { const d = await partir(cle, THOMAS, jour, m.opts); oublierDoute(cle, C, jour, m.opts); return terminer(cle, THOMAS, jour, d.ligne, res, m.opts).envoi; };

await test("Finish : la ligne, les +5, l'historique et la carte, exactement comme avant", async () => {
  const m = monde(), d = await partir("finish", THOMAS, JOUR, m.opts);
  assert.deepEqual(m.t.chrono_finish_scores[0], { id: 1, created_at: new Date(MIDI).toISOString(), joueur_id: C, joueur_pseudo: "Thomas", date_jour: JOUR, statut: "abandonne", temps_ms: 0, erreurs: 0, rewarded: false, splits: [], finishes_ids: [] });
  const { e, envoi } = terminer("finish", THOMAS, JOUR, d.ligne, FINISH, m.opts);
  assert.equal(e.fini, false); assert.equal((await envoi).etat, "ok");
  const l = m.t.chrono_finish_scores[0]; assert.deepEqual([l.statut, l.temps_ms, l.erreurs, l.finishes_ids, l.splits[1].darts, l.rewarded], ["termine", 40929, 1, [34, 86], ["T18", "D16"], false]);
  assert.equal(drix(m), 1151); assert.equal(gains(m).length, 1);
  const { id, ...g } = gains(m)[0]; assert.match(id, /^[0-9a-f-]{36}$/); assert.deepEqual(g, { joueur_id: C, joueur_pseudo: "Thomas", adversaire_pseudo: "⏱ Finish Speedrun — Défi complété", variation: 5, drix_avant: 1146, drix_apres: 1151, resultat: "victoire", date: MIDI });
  assert.equal(m.t.wall_posts.length, 1); assert.equal(m.t.wall_posts[0].contenu, "⏱ Finish Speedrun — Défi du 27/12/2026\n🎯 Thomas a complété les 5 finishes en 40.9s !\n⚠️ 1 erreur\n💎 +5 DRIX");
});
await test("Scoreur : son format, son libellé, et pas de carte", async () => {
  const m = monde(); assert.equal((await jouer(m, "scoreur", SCOREUR)).etat, "ok");
  const l = m.t.chrono_scoreur_scores[0]; assert.deepEqual([l.statut, l.temps_ms, l.erreurs, l.nb_volees, l.score_initial, l.volees[1].fautes], ["termine", 34691, 1, 2, 501, [437]]);
  assert.equal(gains(m)[0].adversaire_pseudo, "⏱ Scoreur Speedrun — 🎯 Participation"); assert.equal(drix(m), 1151); assert.equal(m.t.wall_posts.length, 0);
});
await test("les deux défis à la suite : +10, et chacun sa ligne", async () => {
  const m = monde(); await Promise.all([jouer(m, "finish", FINISH), jouer(m, "scoreur", SCOREUR)]);
  assert.equal(drix(m), 1156); assert.equal(gains(m).length, 2);
});
await test("lecture ratée au départ : refus, rien n'est créé, la tentative est intacte", async () => {
  const m = monde(() => "avant"); await assert.rejects(partir("finish", THOMAS, JOUR, m.opts), (x) => x.sure === true); assert.equal(m.t.chrono_finish_scores.length, 0);
});
await test("déjà jouée, ou quittée : on ne repart pas", async () => {
  const m = monde(); await jouer(m, "finish", FINISH);
  assert.equal((await partir("finish", THOMAS, JOUR, m.opts)).deja.statut, "termine");
  const d = await partir("scoreur", THOMAS, JOUR, m.opts); oublierDoute("scoreur", C, JOUR, m.opts); await abandonner("scoreur", d.ligne, { temps_ms: 9000.4, erreurs: 1, nb: 2 }, m.opts);
  const l = m.t.chrono_scoreur_scores[0]; assert.deepEqual([l.statut, l.temps_ms, l.nb_volees, l.erreurs], ["abandonne", 9000, 2, 1]);
  assert.equal((await partir("scoreur", THOMAS, JOUR, m.opts)).deja.id, l.id); assert.equal(m.t.chrono_scoreur_scores.length, 1);
});
await test("quitter un Finish juste après GO, puis revenir aussitôt : la tentative reste prise", async () => {
  const m = monde(); await partir("finish", THOMAS, JOUR, m.opts); oublierDoute("finish", C, JOUR, m.opts);   // le décompte a commencé
  m.heure.t += 5000; assert.ok((await partir("finish", THOMAS, JOUR, m.opts)).deja);
});
await test("réponse du départ perdue : la tentative est retrouvée, jamais deux lignes", async () => {
  const m = monde((n, c, o) => (o.method === "POST" ? "apres" : false)); assert.deepEqual(await partir("finish", THOMAS, JOUR, m.opts), { ligne: 1 }); assert.equal(m.t.chrono_finish_scores.length, 1);
});
await test("tout coupe juste après le départ : au retour du réseau, la tentative jamais vue se joue", async () => {
  let coupe = false; const m = monde((n, c, o) => { if (o.method === "POST") { coupe = true; return "apres"; } return coupe ? "avant" : false; });
  await assert.rejects(partir("finish", THOMAS, JOUR, m.opts), (x) => x.sure === false);
  m.r.panne = () => false; m.heure.t += 60000; assert.deepEqual(await partir("finish", THOMAS, JOUR, m.opts), { ligne: 1 });
});
await test("le même doute, mais la ligne vient d'ailleurs et d'une autre heure : elle ne se rejoue pas", async () => {
  const m = monde((n, c, o) => (n > 1 ? "avant" : false)); await assert.rejects(partir("finish", THOMAS, JOUR, m.opts));
  m.r.panne = () => false; m.t.chrono_finish_scores.push({ id: 7, joueur_id: C, date_jour: JOUR, statut: "abandonne", temps_ms: 0, created_at: new Date(MIDI + 300000).toISOString() });
  assert.equal((await partir("finish", THOMAS, JOUR, m.opts)).deja.id, 7);
});
await test("deux téléphones partent en même temps : un seul joue", async () => {
  const m = monde(), tel2 = { ...m.opts, stockage: telephone() };
  const l = await Promise.all([partir("scoreur", THOMAS, JOUR, m.opts), partir("scoreur", THOMAS, JOUR, tel2)]);
  assert.equal(l.filter((x) => x.ligne).length, 1); assert.equal(l.filter((x) => x.deja).length, 1);
});
await test("une coupure à n'importe quel moment de l'envoi, avant ou après l'écriture : tout finit juste, une seule fois", async () => {
  for (const cle of ["finish", "scoreur"]) for (const quand of ["avant", "apres"]) for (let k = 1; k <= 12; k++) {
    const m = monde(), d = await partir(cle, THOMAS, JOUR, m.opts), depart = m.r.appels.length;
    m.r.panne = (n) => (n - depart >= k && n - depart < k + 4 ? quand : false);   // plus longue que les essais d'un même envoi
    await terminer(cle, THOMAS, JOUR, d.ligne, cle === "finish" ? FINISH : SCOREUR, m.opts).envoi;
    m.r.panne = () => false; await reprendreSpeedruns(m.opts); await reprendreSpeedruns(m.opts);
    const ou = `${cle} ${quand} ${k}`;
    assert.equal(drix(m), 1151, ou); assert.equal(gains(m).length, 1, ou); assert.equal(m.t[TABLE[cle]][0].temps_ms, cle === "finish" ? 40929 : 34691, ou); assert.equal(m.t.wall_posts.length, cle === "finish" ? 1 : 0, ou); assert.equal(enAttente(m.opts).length, 0, ou);
  }
});
await test("un match gagné pendant l'envoi : les deux gains tiennent", async () => {
  for (const quand of ["avant", "apres"]) {
    const m = monde(), d = await partir("finish", THOMAS, JOUR, m.opts); let fait = false;
    m.r.panne = (n, c, o, t) => { if (o.method === "PATCH" && c.startsWith("joueurs") && !fait) { fait = true; const j = t.joueurs[0], av = j.drix; if (quand === "avant") { j.drix += 20; t.drix_mouvements.push({ id: "match", joueur_id: C, variation: 20, drix_avant: av, drix_apres: av + 20, resultat: "victoire", date: MIDI + 1 }); } return quand === "avant" ? false : "apres"; } return false; };
    await terminer("finish", THOMAS, JOUR, d.ligne, FINISH, m.opts).envoi; m.r.panne = () => false; await reprendreSpeedruns(m.opts);
    assert.equal(drix(m), quand === "avant" ? 1171 : 1151, quand); assert.equal(gains(m).length, 1);
  }
});
await test("un joueur sans score garde le départ à 1 000", async () => {
  const m = monde(); m.t.joueurs[0].drix = null; await jouer(m, "scoreur", SCOREUR); assert.equal(drix(m), 1005);
});
await test("score illisible : rien n'est inventé, l'envoi attend", async () => {
  const m = monde(); m.t.joueurs.splice(0, 1); assert.equal((await jouer(m, "scoreur", SCOREUR)).etat, "echec"); assert.equal(gains(m).length, 0); assert.equal(enAttente(m.opts).length, 1);
});
await test("un autre temps est déjà enregistré : il reste, et pas de +5 en double", async () => {
  const m = monde(), d = await partir("finish", THOMAS, JOUR, m.opts); Object.assign(m.t.chrono_finish_scores[0], { statut: "termine", temps_ms: 38000 });
  const { e } = await terminer("finish", THOMAS, JOUR, d.ligne, FINISH, m.opts).envoi;
  assert.ok(e.autre && e.fini); assert.equal(m.t.chrono_finish_scores[0].temps_ms, 38000); assert.equal(drix(m), 1146);
});
await test("réessayer, rouvrir, deux onglets : un seul envoi", async () => {
  const m = monde(), d = await partir("finish", THOMAS, JOUR, m.opts), { e, envoi } = terminer("finish", THOMAS, JOUR, d.ligne, FINISH, m.opts);
  await Promise.all([envoi, enregistrer(e.nom, m.opts), terminer("finish", THOMAS, JOUR, d.ligne, { ...FINISH, temps_ms: 1 }, m.opts).envoi, reprendreSpeedruns(m.opts)]);
  await enregistrer(e.nom, m.opts); assert.equal(drix(m), 1151); assert.equal(gains(m).length, 1); assert.equal(resultatLocal("finish", C, JOUR, m.opts).corps.temps_ms, 40929);
});
await test("téléphone plein : le résultat part quand même", async () => {
  const m = monde(); m.tel.ecrire = () => { throw new Error("plein"); };
  const r = await jouer(m, "scoreur", SCOREUR, "2026-12-24"); assert.equal(r.etat, "ok"); assert.equal(drix(m), 1151);   // un autre jour : ce résultat reste en mémoire
});
await test("la reprise annonce une fois ; un écran ouvert l'affiche lui-même", async () => {
  const m = monde(), d = await partir("finish", THOMAS, JOUR, m.opts); m.r.panne = () => "avant"; const { e, envoi } = terminer("finish", THOMAS, JOUR, d.ligne, FINISH, m.opts); assert.equal((await envoi).etat, "echec");
  const vus = [], sortir = suivre(e.nom, (r) => vus.push(r.etat)); m.r.panne = () => false;
  assert.deepEqual(await reprendreSpeedruns(m.opts), []); assert.equal(vus[0], "envoi"); assert.equal(vus.at(-1), "ok"); sortir();
  const n = monde(), dn = await partir("scoreur", THOMAS, JOUR, n.opts); n.r.panne = () => "avant"; await terminer("scoreur", THOMAS, JOUR, dn.ligne, SCOREUR, n.opts).envoi; n.r.panne = () => false;
  const faits = await reprendreSpeedruns(n.opts); assert.equal(faits.length, 1); assert.ok(resultatLocal("scoreur", C, JOUR, n.opts).vu, "annoncé : le bilan ne le rejoue pas"); assert.deepEqual(await reprendreSpeedruns(n.opts), []);
});
await test("l'annonce des +5 ne se rejoue pas", async () => {
  const m = monde(), r = await jouer(m, "finish", FINISH); assert.equal(r.e.vu, false); marquerVu(r.e, m.opts); assert.equal(resultatLocal("finish", C, JOUR, m.opts).vu, true);
});
await test("les +5 se vérifient dans l'historique, même depuis un autre téléphone ; illisible n'est pas « absent »", async () => {
  const m = monde(); await jouer(m, "finish", FINISH); assert.equal(await gainInscrit("finish", C, JOUR, m.opts), true); assert.equal(await gainInscrit("scoreur", C, JOUR, m.opts), false); assert.equal(await gainInscrit("finish", D, JOUR, m.opts), false);
  m.r.panne = () => "avant"; assert.equal(await gainInscrit("finish", C, JOUR, m.opts), null);
});
await test("lire ma tentative : rien, abandonnée, terminée ; une panne lève une erreur", async () => {
  const m = monde(); assert.equal(await lireTentative("finish", C, JOUR, m.opts), null); await jouer(m, "finish", FINISH); assert.equal((await lireTentative("finish", C, JOUR, m.opts)).temps_ms, 40929);
  m.r.panne = () => "avant"; await assert.rejects(lireTentative("finish", C, JOUR, m.opts));
});
await test("les vieux résultats envoyés s'effacent, ceux qui attendent restent", async () => {
  const m = monde(), poser = (jour, fini) => m.tel.m.set(`dp_sr_fin_finish_${C}_${jour}`, JSON.stringify({ v: 1, nom: `dp_sr_fin_finish_${C}_${jour}`, cle: "finish", jour, ligne: 1, fini, date: 1 }));
  poser("2026-12-20", true); poser("2026-12-21", false); poser("2026-12-26", true); await jouer(m, "scoreur", SCOREUR);
  assert.deepEqual([...m.tel.m.keys()].filter((k) => k.includes("finish")).map((k) => k.slice(-10)), ["2026-12-21", "2026-12-26"]);
});
console.log(`\n${ok} tests OK`);
