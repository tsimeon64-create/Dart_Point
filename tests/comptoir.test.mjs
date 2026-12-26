// ── LE COMPTOIR : cartes, regroupement, fil paginé, j'aime, brouillons ─────────
// node tests/comptoir.test.mjs — aucune requête : tout passe par une fausse base en mémoire.
import assert from "node:assert/strict";
import { estVisible, lireCarte, modeleDuel, modelePartie, tempsEnMs } from "../src/comptoir/modeles.js";
import { dateDefi, elementMouvement, elementPresence, estFabriquee, ilYA, jourEcrit, parJour, ranger, regrouper } from "../src/comptoir/fil.js";
import { creerFilAmis, creerFilGeneral, dejaPublie, lireCible, lireVainqueurs, peutVoirCible } from "../src/comptoir/lectures.js";
import { creerReactions, reactionDe } from "../src/comptoir/avis.js";
import { creerControle } from "../src/comptoir/controle.js";
import { bilanDe, lireJoueurSemaine } from "../src/comptoir/semaine.js";
import { estComptoir, idDirect, lireComptoir, pageDirect, viseUneCarte } from "../src/comptoir/route.js";
import { garderBrouillon, lireBrouillon, oublierBrouillon } from "../src/comptoir/brouillons.js";
import { envoyerUneFois } from "../src/comptoir/envois.js";
import { taillePhoto } from "../src/comptoir/taillePhoto.js";

let ok = 0;
const test = async (nom, f) => { try { await f(); ok++; console.log("  ok  " + nom); } catch (e) { console.error("  KO  " + nom + "\n" + (e.stack || e)); process.exitCode = 1; } };
const rangement = new Map();
globalThis.sessionStorage = { getItem: (k) => rangement.get(k) ?? null, setItem: (k, v) => rangement.set(k, String(v)), removeItem: (k) => rangement.delete(k) };

// Fausse base : les filtres du serveur utilisés par le Comptoir, et rien d'autre (un filtre inconnu fait échouer).
const T0 = new Date(2026, 11, 25, 20, 0).getTime(), MIN = 60000, H = 60 * MIN, J = 24 * H;
const scinder = (t) => { const r = []; let p = 0, c = ""; for (const x of t) { if (x === "(") p++; if (x === ")") p--; if (x === "," && !p) { r.push(c); c = ""; } else c += x; } return [...r, c]; };
const teste = (l, champ, op) => {
  const v = l[champ] ?? null, i = op.indexOf("."), o = op.slice(0, i), a = op.slice(i + 1);
  if (o === "is") return v === null;
  if (v === null) return false;
  if (o === "in") return scinder(a.slice(1, -1)).map((x) => decodeURIComponent(x).replace(/^"|"$/g, "")).includes(String(v));
  const n = Number(a), c = Number.isFinite(n) && a !== "" ? Number(v) - n : String(v) < a ? -1 : String(v) > a ? 1 : 0;
  const r = { eq: c === 0, neq: c !== 0, gt: c > 0, gte: c >= 0, lt: c < 0, lte: c <= 0 }[o];
  assert.notEqual(r, undefined, `filtre inconnu : ${op}`);
  return r;
};
const base = (tables, { panne = () => false } = {}) => {
  const demandes = [];
  const lire = async (chemin) => {
    demandes.push(chemin);
    if (panne(chemin, demandes.length)) { const e = new Error("réseau"); e.status = 503; throw e; }
    const [table, q = ""] = chemin.split("?"), p = q.split("&").map((x) => [x.slice(0, x.indexOf("=")), x.slice(x.indexOf("=") + 1)]);
    let l = tables[table] || [], limite = 1000, saut = 0;
    for (const [c, v] of p) {
      if (c === "select") continue;
      if (c === "limit") { limite = Number(v); continue; }
      if (c === "offset") { saut = Number(v); continue; }
      if (c === "order") { const o = v.split(",").map((x) => x.split(".")); l = [...l].sort((a, b) => { for (const [k, s] of o) { const d = a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0; if (d) return s === "desc" ? -d : d; } return 0; }); continue; }
      l = l.filter(c === "or" ? (x) => scinder(v.slice(1, -1)).some((t) => { const i = t.indexOf("."); return teste(x, t.slice(0, i), t.slice(i + 1)); }) : (x) => teste(x, c, decodeURIComponent(v)));
    }
    return l.slice(saut, saut + Math.min(limite, 1000));
  };
  return { lire, demandes };
};
const moi = { id: "moi", pseudo: "Thomas64" }, horloge = () => T0;
const amis = [{ joueur_id: "moi", ami_id: "a1", statut: "accepte" }, { joueur_id: "a2", ami_id: "moi", statut: "accepte" }, { joueur_id: "moi", ami_id: "a3", statut: "en_attente" }];
const post = (id, joueur_id, contenu, date, plus = {}) => ({ id, joueur_id, joueur_pseudo: joueur_id, contenu, date, type: null, ...plus });
const carteDuel = (duel_id, g, p, plus = {}) => `__DUEL__|${JSON.stringify({ duel_id, mode: "501", winner: { nom: g, nbManches: 3, elo: 22, total: 24, bonusManches: 0, bonusVolees: 2 }, loser: { nom: p, nbManches: 1, elo: -18, total: -18 }, manches: [{ winner: g, loser: p, winner_finish: 38, winner_180: 1, loser_180: 1 }], ...plus })}`;

console.log("Cartes");
await test("les deux vainqueurs du jour, dans leurs deux formats", () => {
  const f = lireCarte("🏆 Finish Speedrun — Vainqueur du 13/11/2026\n👑 PATOX remporte le défi du jour en 20.9s !\n🥇 +5 DRIX");
  assert.deepEqual([f.genre, f.jeu, f.ms, f.drix, f.jour], ["defi", "finish", 20900, 5, "13/11/2026"]);
  assert.equal(lireCarte("🏆 Chrono Finish — Vainqueur du 01/05/2026\n👑 X remporte le défi du jour en 1m 05.3s !\n🥇 +20 DRIX").ms, 65300);
  const s = lireCarte('__CHRONO_SCOREUR__|{"type":"chrono_scoreur_vainqueur","temps_ms":26700,"drix":5,"date_jour":"2026-12-24"}\n\nPATOX gagne');
  assert.deepEqual([s.genre, s.jeu, s.ms, s.jour], ["defi", "scoreur", 26700, "24/12/2026"]);
  assert.equal(lireCarte('__CHRONO__|{"type":"VAINQUEUR","temps_label":"17.4s","date_label":"02/12/2026"}\n\ntexte').ms, 17400);
});
await test("un temps individuel reste caché, un message qui en parle reste visible", () => {
  assert.equal(estVisible(lireCarte("⏱ Finish Speedrun — Défi du 13/11/2026\n🎯 X a complété les 5 finishes en 40.0s !")), false);
  assert.equal(lireCarte("Mon Finish Speedrun du jour en 30s ! Trop content").genre, "texte");
});
await test("une carte abîmée ne casse rien", () => {
  for (const c of ["__DUEL__|{", "__DUEL__|null", '__DUEL__|{"winner":null}', "__PARTIE__|{}", "__BADGE__|12", "__CHRONO_SCOREUR__|", "__CHRONO__|x"]) assert.equal(estVisible(lireCarte(c)), false, c);
  assert.equal(lireCarte(null).genre, "texte"); assert.equal(lireCarte("📷").texte, "");
  assert.doesNotThrow(() => modeleDuel({ winner: {}, loser: {} })); assert.doesNotThrow(() => modelePartie({ classement: [null] }));
});
await test("un match DRIX : gains, sortie, 180 des deux joueurs", () => {
  const m = modeleDuel(lireCarte(carteDuel("d1", "Jules", "Zoé")).d);
  assert.deepEqual([m.type, m.gagnant.drix, m.perdant.drix, m.sortie, m.n180, m.format], ["drix", 24, -18, 38, 2, "Premier à 3 manches"]);
  assert.deepEqual(m.gagnant.detail, [["Résultat du match", 22], ["Grosses volées", 2]]);
});
await test("un bot : sans enjeu DRIX, XP au joueur, bot reconnu à son nom", () => {
  const m = modeleDuel({ botNom: "Camille (bot)", winner: { nom: "Tribs", nbManches: 5, xp: 30 }, loser: { nom: "Camille (bot)", nbManches: 0 } });
  assert.deepEqual([m.type, m.sansEnjeu, m.gagnant.xp, m.gagnant.bot, m.perdant.bot, m.perdant.manches], ["bot", true, 30, false, true, 0]);
});
await test("un zéro reste un zéro, une absence reste une absence", () => {
  const m = modeleDuel({ winner: { nom: "A", nbManches: 1 }, loser: { nom: "B", nbManches: 0, total: 0 } });
  assert.deepEqual([m.gagnant.drix, m.perdant.drix, m.perdant.manches, m.gagnant.moyenne, m.sortie], [null, 0, 0, null, null]);
});
await test("une partie partagée : égalité, solo, textes coupés", () => {
  const m = modelePartie({ jeu: "capital", titre: "Le Capital", classement: [{ nom: "A".repeat(60), score: 12, gagnant: true }, { nom: "B", score: "12", gagnant: true }], faits: [{ label: "Record", valeur: "180" }, { valeur: "" }] });
  assert.deepEqual([m.egalite, m.solo, m.joueurs[0].nom.length, m.faits.length], [true, false, 40, 1]);
});
await test("temps écrits de toutes les façons", () => assert.deepEqual(["17.4s", "1m 5.0s", "1:02.3", "bof", ""].map(tempsEnMs), [17400, 65000, 62300, null, null]));

console.log("Fil");
const defi = (id, jeu, jour, date, qui = "p") => ({ id, type: "post", date, data: { id, joueur_id: qui }, carte: { genre: "defi", jeu, jour, ms: 1 } });
await test("les deux défis du même jour font une carte, avec deux identités", () => {
  const g = regrouper([defi("s", "scoreur", "24/12/2026", 5), defi("x", "finish", "23/12/2026", 4), defi("f", "finish", "24/12/2026", 3)]);
  assert.equal(g.length, 2); assert.deepEqual(g[0].parts.map((p) => p.id), ["f", "s"]);
  assert.equal(regrouper([defi("a", "finish", "24/12/2026", 5, "p"), defi("b", "scoreur", "24/12/2026", 5, "q")]).length, 2, "deux vainqueurs différents");
  assert.equal(regrouper([defi("a", "finish", null, 5), defi("b", "scoreur", null, 5)]).length, 2, "jour inconnu : on ne devine pas");
});
await test("jours du calendrier, autour de minuit", () => {
  const minuit = new Date(2026, 11, 25, 0, 0).getTime();
  assert.equal(jourEcrit(minuit - 1000, minuit + 1000), "Hier"); assert.equal(jourEcrit(minuit, minuit + 1000), "Aujourd'hui");
  assert.equal(jourEcrit(new Date(2026, 11, 22, 9).getTime(), T0), "Mardi 22 décembre"); assert.match(jourEcrit(new Date(2025, 0, 3).getTime(), T0), /2025$/);
  assert.deepEqual(parJour([{ date: T0 }, { date: T0 - H }, { date: T0 - J }], T0).map((j) => [j.titre, j.elements.length]), [["Aujourd'hui", 2], ["Hier", 1]]);
});
await test("« Défi du 24 déc. · publié aujourd'hui »", () => assert.equal(dateDefi({ jour: "24/12/2026" }, T0 - 20 * H + 1000, T0), "24 déc. · publié aujourd'hui"));
await test("il y a combien de temps", () => assert.deepEqual([10, 12 * MIN, 16 * H, 3 * J].map((d) => ilYA(T0 - d, T0)), ["à l'instant", "12 min", "16 h", "3 j"]));
await test("ordre : du plus récent au plus ancien, puis par identifiant, sans doublon", () => assert.deepEqual(ranger([{ id: "a", date: 1 }, { id: "c", date: 2 }, { id: "b", date: 2 }, { id: "a", date: 1 }]).map((e) => e.id), ["c", "b", "a"]));
await test("paliers : ni annulation, ni remise de saison", () => {
  const m = { id: "m", date: T0, drix_avant: 1090, drix_apres: 1104 };
  assert.equal(elementMouvement(m).data.palier, 1100); assert.equal(elementMouvement({ ...m, resultat: "annule" }), null); assert.equal(elementMouvement({ ...m, resultat: "saison" }), null);
  assert.equal(elementMouvement({ ...m, drix_avant: 1104, drix_apres: 1090 }).data.sens, "bas"); assert.equal(elementMouvement({ ...m, drix_avant: 1101 }), null);
});
await test("paliers : les neuf grades, et une chute seulement quand on passe vraiment dessous", () => {
  const p = (a, b) => { const e = elementMouvement({ id: "m", date: T0, drix_avant: a, drix_apres: b }); return e && `${e.data.sens} ${e.data.palier}`; };
  assert.deepEqual([[1690, 1710], [3190, 3210], [3990, 4010]].map((x) => p(...x)), ["haut 1700", "haut 3200", "haut 4000"]);
  assert.deepEqual([p(1112, 1100), p(1100, 1088), p(1007, 1000), p(1000, 988), p(1000, 890)], [null, "bas 1100", null, null, "bas 900"]);
});
await test("présence : heure en nombre ou en texte", () => { assert.equal(elementPresence({ id: "p", heure: String(T0) }).date, T0); assert.equal(elementPresence({ id: "p", date_jour: "2026-12-25", heure: "20:00" }).date, Date.parse("2026-12-25T20:00")); assert.equal(elementPresence(undefined), null); });

console.log("Lecture du fil Amis");
await test("mes amis dans les deux sens, jamais une demande en attente ni un message public", async () => {
  const b = base({ amis, wall_posts: [post("1", "a1", "un", T0 - MIN), post("2", "a2", "deux", T0 - 2 * MIN), post("3", "a3", "trois", T0), post("4", "a1", "public", T0, { type: "public" }), post("5", "x", "inconnu", T0), post("6", "moi", "moi", T0 - 3 * MIN)] });
  const r = await creerFilAmis({ moi, lire: b.lire, horloge }).suite();
  assert.deepEqual(r.elements.map((e) => e.id), ["1", "2", "6"]); assert.equal(r.fini, true); assert.equal(r.partiel, false);
});
await test("300 publications, dont 200 cachées : tout sort, une fois, dans l'ordre", async () => {
  const wall_posts = Array.from({ length: 300 }, (_, i) => post(`p${String(i).padStart(3, "0")}`, i % 2 ? "a1" : "a2", i % 3 ? "⏱ Finish Speedrun — Défi du 1" : `message ${i}`, T0 - Math.floor(i / 2) * H));
  const duels = Array.from({ length: 90 }, (_, i) => ({ id: `d${i}`, challenger_id: "a1", defie_id: "z", challenger_pseudo: "a1", defie_pseudo: "z", gagnant_id: "z", statut: "termine", date: T0 - i * 2 * H, score_manches_challenger: 1, score_manches_defie: 2 }));
  const f = creerFilAmis({ moi, lire: base({ amis, wall_posts, duels }).lire, horloge }), sortis = [];
  for (let i = 0; i < 60; i++) { const r = await f.suite(); sortis.push(...r.elements); if (r.fini) break; }
  assert.equal(sortis.length, 190); assert.equal(new Set(sortis.map((e) => e.id)).size, 190);
  for (let i = 1; i < sortis.length; i++) assert.ok(sortis[i].date <= sortis[i - 1].date, `ordre cassé à ${i}`);
});
await test("un match publié ne paraît qu'une fois ; publié par un inconnu, il paraît quand même", async () => {
  const d = (id, g, plus = {}) => ({ id, challenger_id: "a1", defie_id: "z", challenger_pseudo: "Jules", defie_pseudo: "Zoé", gagnant_id: g, statut: "termine", date: T0 - H, score_manches_challenger: 3, score_manches_defie: 1, ...plus });
  const b = base({ amis, duels: [d("d1", "a1"), d("d2", "z"), d("d3", "a1", { date: T0 - 2 * H })], wall_posts: [post("c1", "a1", carteDuel("d1", "Jules", "Zoé"), T0 - H + 2000), post("c3", "a1", carteDuel(undefined, "Jules", "Zoé"), T0 - 2 * H + 3000), post("c2", "z", carteDuel("d2", "Zoé", "Jules"), T0 - H)] });
  const r = await creerFilAmis({ moi, lire: b.lire, horloge }).suite();
  assert.deepEqual(r.elements.map((e) => e.id), ["c1", "d2", "c3"]);
  assert.equal(r.elements[1].data.joueur_pseudo, "Zoé"); assert.equal(r.elements[1].data.joueur_id, "z");
});
await test("un match contesté est signalé", async () => {
  const b = base({ amis, duels: [{ id: "d1", statut: "conteste", date: T0 }], wall_posts: [post("c1", "a1", carteDuel("d1", "Jules", "Zoé"), T0 - H)] });
  assert.deepEqual((await creerFilAmis({ moi, lire: b.lire, horloge }).suite()).elements[0].conteste, { statut: "conteste", rendus: false });
});
await test("DRIX d'un match reconstruit, sans les lignes d'annulation", async () => {
  const b = base({ amis, duels: [{ id: "d1", challenger_id: "a1", defie_id: "z", challenger_pseudo: "J", defie_pseudo: "Z", gagnant_id: "a1", statut: "termine", date: T0 - H, score_manches_challenger: 2, score_manches_defie: 0 }], drix_mouvements: [{ id: "m1", duel_id: "d1", joueur_id: "a1", variation: 15, resultat: "victoire", date: T0 - H, drix_avant: 1010, drix_apres: 1025 }, { id: "m2", duel_id: "d1", joueur_id: "z", variation: 9, resultat: "annule", date: T0 - H }] });
  const m = modeleDuel((await creerFilAmis({ moi, lire: b.lire, horloge }).suite()).elements[0].carte.d);
  assert.deepEqual([m.gagnant.drix, m.perdant.drix], [15, null]);
});
await test("200 amis : aucune adresse trop longue", async () => {
  const beaucoup = Array.from({ length: 200 }, (_, i) => ({ joueur_id: "moi", ami_id: `${String(i).padStart(8, "0")}-aaaa-bbbb-cccc-dddddddddddd`, statut: "accepte" }));
  const b = base({ amis: beaucoup, wall_posts: beaucoup.map((x, i) => post(`p${i}`, x.ami_id, "salut", T0 - i * MIN)) });
  const f = creerFilAmis({ moi, lire: b.lire, horloge }); let n = 0;
  for (let i = 0; i < 40; i++) { const r = await f.suite(); n += r.elements.length; if (r.fini) break; }
  assert.equal(n, 200); assert.ok(Math.max(...b.demandes.map((x) => x.length)) < 7000);
});
await test("une table en panne : le reste s'affiche, et on le dit ; tout en panne : erreur", async () => {
  const t = { amis, wall_posts: [post("1", "a1", "un", T0 - MIN)] };
  const r = await creerFilAmis({ moi, lire: base(t, { panne: (c) => c.startsWith("duels") }).lire, horloge }).suite();
  assert.deepEqual([r.elements.length, r.partiel, r.fini], [1, true, false]);
  await assert.rejects(creerFilAmis({ moi, lire: base(t, { panne: (c) => !c.startsWith("amis") }).lire, horloge }).suite());
  await assert.rejects(creerFilAmis({ moi, lire: base(t, { panne: () => true }).lire, horloge }).suite());
});
await test("vainqueurs du jour : la vraie publication, sinon une carte fabriquée sans réaction", async () => {
  const hier = new Date(T0 - J).toISOString().slice(0, 10), fr = hier.split("-").reverse().join("/");
  const s = (id, ms) => ({ id, joueur_id: "px", joueur_pseudo: "PATOX", temps_ms: ms, statut: "termine", date_jour: hier });
  const b = base({ chrono_finish_scores: [s("1", 20900), s("2", 30000)], chrono_scoreur_scores: [s("3", 26700)], wall_posts: [post("vrai", "px", `🏆 Finish Speedrun — Vainqueur du ${fr}\n👑 PATOX remporte le défi du jour en 20.9s !\n🥇 +5 DRIX`, T0 - 10 * H)] });
  const l = await lireVainqueurs(T0, b.lire);
  assert.deepEqual([l[0].id, estFabriquee(l[1].id), l[1].carte.ms, l[1].carte.jour], ["vrai", true, 26700, fr]);
  assert.equal(regrouper(l).length, 1, "un doublé");
});
await test("Général : seulement les messages publics, tout l'historique par pages", async () => {
  const b = base({ wall_posts: Array.from({ length: 45 }, (_, i) => post(`g${i}`, "x", `m${i}`, T0 - i * H, { type: i % 5 ? "public" : null })) });
  const f = creerFilGeneral({ moi, lire: b.lire, horloge }); let n = 0; for (let i = 0; i < 9; i++) { const r = await f.suite(); n += r.elements.length; if (r.fini) break; }
  assert.equal(n, 36); assert.equal(await creerFilGeneral({ moi, lire: b.lire, horloge }).nouveautes(T0 - 3 * H), 2);
});

console.log("Une carte précise, et les droits");
await test("publication, match, mouvement ; absente ; en panne", async () => {
  const b = base({ wall_posts: [post("p1", "a1", "un", T0), post("p2", "x", "deux", T0, { type: "public" })], duels: [{ id: "d1", challenger_id: "a1", defie_id: "z", challenger_pseudo: "J", defie_pseudo: "Z", gagnant_id: "z", statut: "annule_admin", date: T0 }] });
  assert.equal((await lireCible("p1", b.lire)).fil, "amis"); assert.equal((await lireCible("p2", b.lire)).fil, "general");
  assert.deepEqual((await lireCible("d1", b.lire)).element.conteste, { statut: "annule_admin", rendus: false }); assert.equal(await lireCible("rien", b.lire), null); assert.equal(await lireCible("a,b)&x=1", b.lire), null);
  await assert.rejects(lireCible("p1", base({}, { panne: () => true }).lire));
});
await test("un lien ne montre pas la publication d'un inconnu à qui n'y a pas droit", async () => {
  const b = base({ amis, wall_comments: [{ id: "c", ref_id: "p4", joueur_id: "moi" }] }), c = (id, qui, texte = "x") => ({ fil: "amis", element: { id, data: { joueur_id: qui }, carte: lireCarte(texte) } });
  assert.equal(await peutVoirCible(c("p1", "a1"), moi, b.lire), true); assert.equal(await peutVoirCible(c("p2", "z"), moi, b.lire), false); assert.equal(await peutVoirCible(c("p1", "a1"), null, b.lire), false);
  assert.equal(await peutVoirCible(c("p4", "z"), moi, b.lire), true, "j'y ai commenté"); assert.equal(await peutVoirCible(c("p5", "z", carteDuel("d", "Zoé", "Thomas64")), moi, b.lire), true, "mon match");
  assert.equal(await peutVoirCible({ fil: "general", element: {} }, null, b.lire), true);
  const partagee = `__PARTIE__|${JSON.stringify({ v: 1, jeu: "x", titre: "Double Down", classement: [{ nom: "Zoé", score: 3 }], faits: [] })}`;
  assert.equal(await peutVoirCible(c("p6", "z", partagee), moi, b.lire), false, "une partie partagée par un inconnu : refusée, pas en panne"); assert.equal(await peutVoirCible(c("p4", "z", partagee), moi, b.lire), true);
});

console.log("J'aime et commentaires");
const reac = (tables, appeler) => creerReactions({ lire: base(tables).lire, appeler, connus: async () => {} });
await test("compteurs, mon j'aime, commentaires dans l'ordre", async () => {
  const r = reac({ wall_likes: [{ id: "1", ref_id: "p", joueur_id: "moi", date: 1 }, { id: "2", ref_id: "p", joueur_id: "x", date: 2 }], wall_comments: [{ id: "b", ref_id: "p", date: 2 }, { id: "a", ref_id: "p", date: 1 }] });
  await r.charger(["p", "q", "__syn_x"], "moi");
  const p = reactionDe(r.magasin.lire(), "p"); assert.deepEqual([p.n, p.moi, p.coms.map((c) => c.id)], [2, true, ["a", "b"]]); assert.equal(reactionDe(r.magasin.lire(), "q").n, 0);
});
await test("deux touchers rapprochés n'envoient qu'un j'aime", async () => {
  const envois = []; let finir; const r = reac({}, (a) => { envois.push(a); return new Promise((o) => { finir = o; }); });
  const un = r.aimer("p"); r.aimer("p"); finir({}); await un;
  assert.deepEqual(envois, ["like"]); assert.deepEqual([reactionDe(r.magasin.lire(), "p").n, reactionDe(r.magasin.lire(), "p").moi], [1, true]);
});
await test("j'aime refusé : retour en arrière", async () => { const r = reac({}, async () => { throw new Error("non"); }); await assert.rejects(r.aimer("p")); assert.deepEqual([reactionDe(r.magasin.lire(), "p").n, reactionDe(r.magasin.lire(), "p").moi], [0, false]); });
await test("une relecture pendant un j'aime ne l'efface pas", async () => {
  let finir; const r = reac({ wall_likes: [] }, () => new Promise((o) => { finir = o; }));
  const g = r.aimer("p"); await r.charger(["p"], "moi"); assert.equal(reactionDe(r.magasin.lire(), "p").moi, true); finir({}); await g; assert.equal(reactionDe(r.magasin.lire(), "p").n, 1);
});
await test("j'aime illisibles : on le dit jusqu'à ce qu'ils soient relus, et la lecture suivante les reprend", async () => {
  let panne = true; const b = base({ wall_likes: [{ id: "1", ref_id: "p", joueur_id: "x", date: 1 }] }, { panne: () => panne }), r = creerReactions({ lire: b.lire, appeler: async () => ({}), connus: async () => {} });
  await assert.rejects(r.charger(["p"], "moi")); assert.equal(r.magasin.lire().erreur, true); panne = false; await r.charger(["q"], "moi"); assert.deepEqual([reactionDe(r.magasin.lire(), "p").n, r.magasin.lire().erreur], [1, false]);
});
await test("commentaire : ajouté une fois, jamais de bulle vide", async () => {
  const r = reac({}, async (a, p) => ({ comment: { id: "c1", ref_id: p.refId, contenu: p.contenu } })); await r.commenter("p", "bravo"); await r.commenter("p", "bravo"); assert.equal(reactionDe(r.magasin.lire(), "p").coms.length, 1);
  await assert.rejects(reac({}, async () => ({})).commenter("p", "x"));
});

console.log("Contrôle du fil");
await test("deux demandes de suite en même temps n'en font qu'une ; une panne garde les cartes", async () => {
  let casse = false; const b = base({ wall_posts: Array.from({ length: 50 }, (_, i) => post(`g${i}`, "x", `m${i}`, T0 - i * H, { type: "public" })) }, { panne: (c) => casse && c.startsWith("wall_posts") });
  const c = creerControle({ genre: "general", moi, lire: b.lire, reactions: reac({}), horloge });
  await Promise.all([c.suite(), c.suite()]); assert.equal(c.magasin.lire().elements.length, 20);
  casse = true; await c.suite(); assert.deepEqual([c.magasin.lire().elements.length, c.magasin.lire().etat, c.magasin.lire().suivant], [20, "ok", "erreur"]);
  assert.equal(await c.rafraichir(), false); assert.equal(c.magasin.lire().elements.length, 20);
  casse = false; await c.suite(); await c.suite(); assert.equal(new Set(c.magasin.lire().elements.map((e) => e.id)).size, 50); assert.equal(c.magasin.lire().fini, true);
});
await test("première lecture en panne : une erreur, pas un fil vide", async () => { const c = creerControle({ genre: "amis", moi, lire: base({}, { panne: () => true }).lire, reactions: reac({}), horloge }); await c.suite(); assert.equal(c.magasin.lire().etat, "erreur"); });
await test("du neuf : on compte, sans bouger les cartes", async () => {
  const wall_posts = [post("1", "a1", "un", T0 - H)], c = creerControle({ genre: "amis", moi, lire: base({ amis, wall_posts }).lire, reactions: reac({}), horloge });
  await c.suite(); wall_posts.push(post("2", "a1", "deux", T0 + 1000), post("3", "a2", "⏱ Finish Speedrun — Défi du 1", T0 + 2000)); await c.guetter();
  assert.deepEqual([c.magasin.lire().neuves, c.magasin.lire().elements.length], [1, 1]);
  await c.rafraichir(); assert.deepEqual([c.magasin.lire().neuves, c.magasin.lire().elements[0].id], [0, "2"]);
});

console.log("Coupures de réseau");
await test("une coupure pendant « Voir la suite » ne montre pas deux fois le même match", async () => {
  const n = 120, duels = Array.from({ length: n }, (_, i) => ({ id: `d${i}`, challenger_id: "a1", defie_id: "z", challenger_pseudo: "Jules", defie_pseudo: "Zoé", gagnant_id: "a1", statut: "termine", date: T0 - i * H, score_manches_challenger: 3, score_manches_defie: 1 }));
  const wall_posts = duels.map((d, i) => post(`c${String(i).padStart(3, "0")}`, "a1", carteDuel(d.id, "Jules", "Zoé"), d.date + 2000));
  for (const coupee of ["wall_posts", ""]) {
    let casse = false; const sortis = [], f = creerFilAmis({ moi, lire: base({ amis, wall_posts, duels }, { panne: (c) => casse && c.startsWith(coupee) }).lire, horloge });
    for (let i = 0; i < 60; i++) { casse = i % 3 === 1; let r = null; try { r = await f.suite(); } catch { continue; } sortis.push(...r.elements); if (r.fini) break; }
    const matchs = sortis.map((e) => e.carte.d.duel_id); assert.equal(new Set(matchs).size, n); assert.equal(matchs.length, n, "un match, une carte"); assert.ok(sortis.every((e) => e.type === "post"));
  }
});
await test("publications en panne dès le départ : aucun match refait à leur place", async () => {
  const duels = [{ id: "d1", challenger_id: "a1", defie_id: "z", challenger_pseudo: "J", defie_pseudo: "Z", gagnant_id: "a1", statut: "termine", date: T0 - H }], presences = [{ id: "s", joueur_id: "a1", heure: T0 - H, bar_slug: "b" }];
  const r = await creerFilAmis({ moi, lire: base({ amis, duels, presences }, { panne: (c) => c.startsWith("wall_posts") }).lire, horloge }).suite();
  assert.deepEqual([r.elements.map((e) => e.id), r.partiel, r.fini], [["s"], true, false]);
});
await test("une carte déjà montrée ne laisse pas « Voir la suite » pour toujours", async () => {
  const hier = new Date(T0 - J).toISOString().slice(0, 10), fr = hier.split("-").reverse().join("/"); let casse = true;
  const t = { amis, chrono_finish_scores: [{ id: "1", joueur_id: "a1", joueur_pseudo: "J", temps_ms: 20900, statut: "termine", date_jour: hier }], wall_posts: [post("v", "a1", `🏆 Finish Speedrun — Vainqueur du ${fr}\n👑 J remporte le défi du jour en 20.9s !`, T0 - H)] };
  const f = creerFilAmis({ moi, lire: base(t, { panne: (c) => casse && c.startsWith("wall_posts?joueur_id=in") }).lire, horloge });
  assert.deepEqual((await f.suite()).elements.map((e) => e.id), ["v"]); casse = false;
  const r = await f.suite(); assert.deepEqual([r.elements.length, r.fini], [0, true]);
});
await test("un ami qui ne fait que les défis du jour : la première carte arrive tout de suite", async () => {
  const wall_posts = [...Array.from({ length: 400 }, (_, i) => post(`t${i}`, "a1", "⏱ Finish Speedrun — Défi du 1", T0 - i * MIN)), post("m", "a1", "salut", T0 - 30 * J)];
  assert.deepEqual((await creerFilAmis({ moi, lire: base({ amis, wall_posts }).lire, horloge }).suite()).elements.map((e) => e.id), ["m"]);
});
await test("« Actualiser » n'attend pas une lecture bloquée, et cinq touchers ne relisent qu'une fois", async () => {
  let bloque = true, lectures = 0; const b = base({ wall_posts: [post("g", "x", "m", T0 - H, { type: "public" })] });
  const lire = (c) => { if (!c.startsWith("wall_posts")) return b.lire(c); lectures++; return bloque ? new Promise(() => {}) : b.lire(c); };
  const c = creerControle({ genre: "general", moi, lire, reactions: reac({}), horloge }); c.suite(); bloque = false;
  const l = await Promise.all([1, 2, 3, 4, 5].map(() => c.rafraichir())); assert.deepEqual(l, Array(5).fill(true)); assert.equal(lectures, 2); assert.equal(c.magasin.lire().elements.length, 1);
});
await test("publier ou supprimer pendant « Actualiser » : l'écran le garde", async () => {
  const wall_posts = [post("a", "x", "m", T0 - H, { type: "public" }), post("b", "moi", "à supprimer", T0 - 2 * H, { type: "public" })]; let ouvrir = null; const b = base({ wall_posts });
  const lire = async (c) => { const l = await b.lire(c); if (ouvrir && c.startsWith("wall_posts")) await new Promise((o) => { ouvrir.push(o); }); return l; };
  const c = creerControle({ genre: "general", moi, lire, reactions: reac({}), horloge }); await c.suite();
  ouvrir = []; const p = c.rafraichir(); await new Promise((o) => setTimeout(o, 5));
  c.ajouter({ id: "neuve", type: "post", date: T0, data: {}, carte: { genre: "texte", texte: "x" } }); c.retirer("b"); ouvrir.forEach((o) => o()); await p;
  assert.deepEqual(c.magasin.lire().elements.map((e) => e.id), ["neuve", "a"]);
});
await test("j'aime touché avant l'arrivée des compteurs : le bon nombre", async () => {
  const wall_likes = [1, 2, 3, 4, 5].map((i) => ({ id: `${i}`, ref_id: "p", joueur_id: `x${i}`, date: i })); let finir;
  const r = reac({ wall_likes }, () => new Promise((o) => { finir = o; })); const lecture = r.charger(["p"], "moi"), g = r.aimer("p");
  assert.equal(reactionDe(r.magasin.lire(), "p").n, 1); await lecture; assert.deepEqual([reactionDe(r.magasin.lire(), "p").n, reactionDe(r.magasin.lire(), "p").moi], [6, true]); finir({}); await g;
  assert.equal(reactionDe(r.magasin.lire(), "p").n, 6);
  let lent; const b = base({ wall_likes }), entre = creerReactions({ lire: async (c) => { const l = await b.lire(c); if (c.startsWith("wall_comments")) await new Promise((o) => { lent = o; }); return l; }, appeler: async () => ({}), connus: async () => {} });
  const e = entre.charger(["p"], "moi"); await new Promise((o) => setTimeout(o, 5)); await entre.aimer("p"); lent(); await e; assert.deepEqual([reactionDe(entre.magasin.lire(), "p").n, reactionDe(entre.magasin.lire(), "p").moi], [6, true], "touché entre les deux réponses");
  const refuse = reac({ wall_likes }, async () => { await new Promise((o) => setTimeout(o, 5)); throw new Error("non"); }), l = refuse.charger(["p"], "moi"), h = refuse.aimer("p").catch(() => {}); await l; await h;
  assert.deepEqual([reactionDe(refuse.magasin.lire(), "p").n, reactionDe(refuse.magasin.lire(), "p").moi], [5, false]);
});
await test("un commentaire envoyé ou supprimé pendant la lecture n'est pas effacé par elle", async () => {
  const b = base({ wall_comments: [{ id: "vieux", ref_id: "p", joueur_id: "moi", date: 1 }] }); let ouvrir; const porte = new Promise((o) => { ouvrir = o; });
  const r = creerReactions({ lire: async (c) => { const l = await b.lire(c); await porte; return l; }, appeler: async (a) => (a === "addComment" ? { comment: { id: "neuf", ref_id: "p", contenu: "bravo" } } : {}), connus: async () => {} });
  const l = r.charger(["p"], "moi"); await r.commenter("p", "bravo"); await r.effacer("p", "vieux"); ouvrir(); await l;
  assert.deepEqual(reactionDe(r.magasin.lire(), "p").coms.map((c) => c.id), ["neuf"]);
});
await test("un même envoi ne part pas deux fois, même si l'écran a été recréé", async () => {
  let n = 0, finir; const f = () => { n++; return new Promise((o) => { finir = o; }); }; const un = envoyerUneFois("moi|a", f); envoyerUneFois("moi|a", f); envoyerUneFois("moi|b", async () => { n += 10; });
  assert.equal(n, 11); finir(); await un; const deux = envoyerUneFois("moi|a", f); assert.equal(n, 12); finir(); await deux;
  await assert.rejects(envoyerUneFois("moi|a", async () => { throw new Error("x"); })); envoyerUneFois("moi|a", async () => { n = 0; }); assert.equal(n, 0, "un échec libère l'envoi");
});

console.log("Vrai ou faux : ce que la carte raconte");
await test("contesté : les DRIX ne sont dits « rendus » que s'ils l'ont été, et aussi depuis la cloche", async () => {
  const b = base({ amis, duels: [{ id: "d1", statut: "conteste", date: T0 }], drix_mouvements: [{ id: "m", duel_id: "d1", joueur_id: "a1", resultat: "annule", variation: -24, date: T0 - J }], wall_posts: [post("c1", "a1", carteDuel("d1", "Jules", "Zoé"), T0 - H)] });
  assert.deepEqual((await lireCible("c1", b.lire)).element.conteste, { statut: "conteste", rendus: true });
});
await test("mon match reste le mien après un changement de pseudo, et personne d'autre n'y entre", async () => {
  const b = base({ amis, duels: [{ id: "d", challenger_id: "moi", defie_id: "z" }, { id: "e", challenger_id: "y", defie_id: "z" }] }), c = (duel) => ({ fil: "amis", element: { id: "p", data: { joueur_id: "z" }, carte: lireCarte(carteDuel(duel, "Zoé", "AncienNom")) } });
  assert.equal(await peutVoirCible(c("d"), { id: "moi", pseudo: "NouveauNom" }, b.lire), true); assert.equal(await peutVoirCible(c("e"), { id: "voleur", pseudo: "AncienNom" }, b.lire), false);
});
await test("les vainqueurs écrits par le serveur s'affichent aussi", () => {
  const f = lireCarte('__CHRONO__|{"type":"CHRONO_vainqueur","temps_ms":20900,"date_jour":"2026-12-24"}'), s = lireCarte('__CHRONO_SCOREUR__|{"type":"CHRONO_SCOREUR_vainqueur","temps_ms":26700,"date_jour":"2026-12-24"}');
  assert.deepEqual([f.genre, f.jeu, f.jour, s.genre, s.jeu, s.jour], ["defi", "finish", "24/12/2026", "defi", "scoreur", "24/12/2026"]); assert.equal(lireCarte('__CHRONO__|{"type":"temps"}').genre, "temps");
});
await test("juste après minuit, chaque défi cherche SON hier", async () => {
  const t = new Date(2026, 11, 25, 0, 30).getTime(), b = base({}); await lireVainqueurs(t, b.lire);
  assert.ok(b.demandes.some((x) => x.startsWith("chrono_scoreur_scores?date_jour=eq.2026-12-24"))); assert.ok(b.demandes.some((x) => x.startsWith(`chrono_finish_scores?date_jour=eq.${new Date(t - J).toISOString().slice(0, 10)}`)));
});
await test("une moyenne écrite sans décimale est recalculée depuis les manches", () => {
  const c = (moy, manches) => modeleDuel(lireCarte(carteDuel("d", "A", "B", { winner: { nom: "A", nbManches: 1, moy }, loser: { nom: "B", nbManches: 0, moy: 48 }, manches })).d);
  const m = c(52, [{ winner: "A", loser: "B", winner_flech: 29, winner_moy: 51.83, loser_flech: 27, loser_moy: 47.56 }]); assert.deepEqual([m.gagnant.moyenne, m.perdant.moyenne], [51.83, 47.56]);
  assert.equal(c(52, []).gagnant.moyenne, 52); assert.equal(c(51.4, [{ winner: "A", loser: "B", winner_flech: 29, winner_moy: 60 }]).gagnant.moyenne, 51.4);
});
await test("Général : un message déjà affiché n'est pas annoncé comme nouveau", async () => {
  const f = creerFilGeneral({ moi, lire: base({ wall_posts: [post("1", "x", "a", T0 - 2 * MIN, { type: "public" })] }).lire, horloge }); await f.suite(); assert.equal(await f.nouveautes(T0 - 5 * MIN), 0);
});
await test("dimensions d'une photo, lues au début du fichier", () => {
  const url = (genre, o) => `data:image/${genre};base64,${Buffer.from([...o, ...Array(40).fill(0)]).toString("base64")}`;
  assert.deepEqual(taillePhoto(url("jpeg", [0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, 0xff, 0xc0, 0, 17, 8, 3, 0xe8, 2, 0xee, 3])), { l: 750, h: 1000 });
  assert.deepEqual(taillePhoto(url("png", [0x89, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 1, 0x90, 0, 0, 1, 0x2c])), { l: 400, h: 300 });
  assert.deepEqual(taillePhoto(url("webp", [...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBPVP8X"), 10, 0, 0, 0, 0, 0, 0, 0, 0xe7, 3, 0, 0xed, 2, 0])), { l: 1000, h: 750 });
  assert.equal(taillePhoto(url("jpeg", [0xff, 0xd8, 0xff, 0xe1, 0, 8, ...Buffer.from("Exif"), 0, 0])), null, "peut-être couchée : on attend l'image"); ["https://x/y.jpg", null, "data:image/jpeg;base64,", "data:image/png;base64,AAAA"].forEach((x) => assert.equal(taillePhoto(x), null));
});

console.log("Le reste");
await test("une publication déjà partie est retrouvée avant un second envoi", async () => {
  const b = base({ wall_posts: [post("1", "moi", "salut", T0)] });
  const deja = (contenu, photo, x, plus = {}) => dejaPublie("moi", { contenu, photo, depuis: T0 - 5000, publique: false, ...plus }, x.lire);
  b.lire = base({ wall_posts: [post("1", "moi", "salut", T0), post("2", "moi", "📷", T0, { image_url: "data:A" })] }).lire;
  assert.equal(await deja("salut", "data:A", b), null, "la photo ajoutée n'est pas partie");
  assert.equal(await deja("📷", "data:B", b), null, "une autre photo"); assert.equal((await deja("📷", "data:A", b)).id, "2"); assert.equal(await deja("salut", null, b, { sauf: new Set(["1"]) }), null, "un second message identique, voulu");
  assert.equal((await deja("salut", null, b)).id, "1"); assert.equal(await deja("salut", null, b, { publique: true }), null); assert.equal(await deja("autre", null, b), null);
});
await test("brouillons : par compte et par onglet", () => {
  garderBrouillon("moi", "general", { texte: "", audience: "amis", garder: true }); assert.equal(lireBrouillon("moi", "general").audience, "amis", "« Mes amis » choisi dans Général est retenu"); garderBrouillon("moi", "general", { texte: "", audience: "general", garder: false }); assert.equal(lireBrouillon("moi", "general"), null);
  garderBrouillon("moi", "amis", { texte: "secret", photo: "data:image/x", audience: "amis" });
  assert.equal(lireBrouillon("moi", "amis").photo, "data:image/x"); assert.equal(lireBrouillon("moi", "general"), null); assert.equal(lireBrouillon("autre", "amis"), null); assert.equal(lireBrouillon(null, "amis"), null);
  assert.ok(![...rangement.values()].join().includes("data:image"), "la photo n'est pas écrite dans le stockage"); oublierBrouillon("moi", "amis"); assert.equal(lireBrouillon("moi", "amis"), null);
});
await test("joueur de la semaine : trois matchs, moyenne et victoires ; sinon la saison", async () => {
  const d = (id, a, b, g, jours) => ({ id, challenger_id: a, defie_id: b, gagnant_id: g, score_challenger: "50", score_defie: "40", statut: "termine", date: T0 - jours * J });
  const t = { joueurs: [{ id: "a", pseudo: "A", asso_slug: "club" }, { id: "b", pseudo: "B", asso_slug: "club" }, { id: "t", pseudo: "Toto", asso_slug: "club" }], associations: [{ slug: "club", nom: "Le Club" }], duels: [d("1", "a", "b", "a", 1), d("2", "a", "b", "a", 2), d("3", "a", "b", "b", 3)] };
  const m = await lireJoueurSemaine("club", { maintenant: T0, lire: base(t).lire }); assert.deepEqual([m.pseudo, m.periode, m.victoires, m.defaites, m.moyenne, m.club], ["A", "semaine", 2, 1, 50, "Le Club"]);
  t.duels = t.duels.map((x) => ({ ...x, date: x.date - 20 * J })); assert.equal((await lireJoueurSemaine("club", { maintenant: T0, lire: base(t).lire })).periode, "saison");
  await assert.rejects(lireJoueurSemaine("club", { maintenant: T0, lire: base(t, { panne: (c) => c.startsWith("duels") }).lire })); assert.equal(await lireJoueurSemaine(null), null); assert.equal(bilanDe([], "a").moyenne, null);
});
await test("adresses", () => {
  assert.deepEqual(lireComptoir("communaute"), { fil: "amis", refId: null }); assert.equal(lireComptoir("communaute-tournee").fil, "general"); assert.equal(lireComptoir("communaute-direct").fil, "direct"); assert.deepEqual(lireComptoir("communaute-ab-12"), { fil: "amis", refId: "ab-12" });
  assert.equal(lireComptoir("communautes"), null); assert.equal(estComptoir("home"), false); assert.equal(viseUneCarte("communaute-direct"), false); assert.equal(viseUneCarte("communaute-x"), true); assert.equal(idDirect(pageDirect("z-1")), "z-1"); assert.equal(idDirect("direct-"), null);
});
console.log(`\n${ok} tests réussis`);
