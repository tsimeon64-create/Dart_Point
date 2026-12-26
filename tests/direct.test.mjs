// Le direct : un match regardé, rejoué depuis ses volées (src/direct/*).
// Lancer : node tests/direct.test.mjs   (volées inventées, aucun accès réseau)
import assert from "node:assert/strict";
import { etatDuMatch, lireFormat, premierEnLigne } from "../src/direct/etat.js";
import { ecrireSortie, sortieConseillee } from "../src/direct/finition.js";
import { moments, phrase } from "../src/direct/recit.js";
import { directsVisibles, dureeEcrite, filtrer, libelleFormat, peutVoir, trier } from "../src/direct/selection.js";
import { estFinissable, normaliserVolees } from "../src/botFleche.js";
import { reduceGameOnline } from "../src/onlineGame.js";
import { creerFlechette, verdictApresFlechette } from "../src/voleeFlechettes.js";

let n = 0;
const test = (nom, f) => { f(); n++; console.log("ok -", nom); };
const T = 1766600000000, H = 3600000;

// ── Un faux scoreur : il écrit les mêmes lignes que l'appli (AppJeux.jsx et ScoreurOnlinePlay) ──
const G = "11111111-1111-4111-8111-111111111111", L = "22222222-2222-4222-8222-222222222222";
const PAIR = "00000000-aaaa-4aaa-8aaa-aaaaaaaaaaaa", IMPAIR = "00000001-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const scoreur = ({ mode = "501", aGagner = 2, premier = 0, enLigne = false, bot = null, id = "S1", noms = ["Gimli64", "Lukanini"] } = {}) => {
  const photos = [], depart = parseInt(mode, 10), vide = { moy: 0, volees: 0, total_pts: 0, nb180: 0, reste: depart, max_finish: 0, busts: 0 };
  const m = {
    session: { id, mode, format: `Bo${2 * aGagner - 1}`, joueur1_id: G, joueur2_id: L, joueur1_pseudo: noms[0], joueur2_pseudo: noms[1], joueur1_drix: 1240, joueur2_drix: 1180,
      debut: T, statut: "en_cours", score1: 0, score2: 0, stats_j1: vide, stats_j2: vide, ...(bot === null ? {} : { bot_side: bot + 1 }), ...(enLigne ? { en_ligne: true } : {}) },
    volees: [], t: T, tour: premier, manche: 0, numeros: [0, 0], global: 0,
    j: [0, 1].map(() => ({ reste: depart, manches: 0, pts: 0, flech: 0, tours: [], busts: 0, n180: 0, max: 0 })),
    // flechettes = nombre réel (fin en 1, 2 ou 3 ; au scoreur, un zéro ou un bust aussi) ; perdue = la ligne n'arrive jamais en base
    joue(score, { flechettes = 3, perdue = false } = {}) {
      photos.push(structuredClone({ j: m.j, tour: m.tour, manche: m.manche, numeros: m.numeros, volees: m.volees }));
      const i = m.tour, j = m.j[i], reste = j.reste - score, bust = reste < 0 || reste === 1, fin = reste === 0;
      const avant = j.reste; m.t += 20000;
      j.flech += fin || (!enLigne && (bust || score === 0)) ? flechettes : 3;
      if (bust) { j.busts++; if (enLigne) j.tours.push(0); } else { j.tours.push(score); j.pts += score; j.reste = reste; if (score === 180) j.n180++; }
      if (fin) { j.manches++; j.max = Math.max(j.max, score); }
      m.numeros[i]++;
      const ligne = { id: 1000 + m.global, session_id: id, joueur_id: [G, L][i], numero_volee: enLigne ? m.global : m.numeros[i], date: m.t,
        ...(enLigne ? { score, reste: fin ? flechettes : bust ? avant : reste } : { score: bust ? -1 : score, reste: bust ? avant : reste }) };
      m.global++;
      if (i !== bot && !perdue) m.volees.push(ligne);
      m.session = { ...m.session, [`score${i + 1}`]: j.manches, [`stats_j${i + 1}`]: { moy: j.flech ? Math.round(j.pts / j.flech * 3 * 10) / 10 : 0, volees: j.tours.length, flech: j.flech, total_pts: j.pts, nb180: j.n180, reste: j.reste, max_finish: enLigne ? 0 : j.max, busts: j.busts } };
      if (fin) { m.manche++; if (j.manches >= aGagner) { m.session = { ...m.session, statut: "termine" }; m.tour = null; return m; } m.j.forEach((x) => { x.reste = depart; }); m.tour = (premier + m.manche) % 2; } else m.tour = 1 - i;
      return m;
    },
    suite(...scores) { scores.forEach((s) => (Array.isArray(s) ? m.joue(s[0], { flechettes: s[1] }) : m.joue(s))); return m; },
    // « Retour » au scoreur : la ligne est effacée, mais la session garde ses vieux chiffres.
    retour: () => Object.assign(m, photos.pop()),
    // Partie coupée puis reprise : une NOUVELLE session, sans les volées d'avant.
    reprendre: () => {
      id = `${id}b`; m.volees = []; m.numeros = [0, 0]; m.j.forEach((x) => { x.busts = 0; x.max = 0; });
      m.session = { ...m.session, id, debut: m.t, score1: 0, score2: 0, stats_j1: vide, stats_j2: vide };
      return m;
    },
    etat: (o = {}) => etatDuMatch({ session: m.session, volees: m.volees, maintenant: m.t, ...o }),
  };
  return m;
};
const lu = (e) => ({ score: e.joueurs.map((j) => j.manches).join("–"), restes: e.joueurs.map((j) => j.reste).join("/"), tour: e.auTour, manche: e.manche.texte });
const stat = (e, cle) => e.joueurs.map((j) => j.stats[cle]);
// Aucun NaN, aucun infini, aucun « undefined », et les comptes des stats sont ceux des volées.
const sain = (e) => {
  (function voir(x, ou) {
    assert.ok(x !== undefined && !(typeof x === "number" && !Number.isFinite(x)), `valeur illisible : ${ou}`);
    if (x && typeof x === "object") Object.entries(x).forEach(([k, v]) => voir(v, `${ou}.${k}`));
  })(e, "etat");
  assert.equal(e.volees.length, e.manches.reduce((s, m) => s + m.volees.length, 0));
  e.joueurs.forEach((j, i) => { if (j.stats.complet) assert.deepEqual([j.stats.volees, j.stats.busts, j.stats.points],
    [e.volees.filter((v) => v.joueur === i).length, e.volees.filter((v) => v.joueur === i && v.bust).length, e.volees.filter((v) => v.joueur === i).reduce((s, v) => s + v.marque, 0)]); });
  const textes = [phrase(e), ...moments(e).map((m) => m.texte)];
  for (const t of textes) assert.doesNotMatch(t, /undefined|null|NaN|domine|équilibr|%|balle de match|\b1 pts\b/i);
  assert.equal(new Set(moments(e).map((m) => m.id)).size, moments(e).length);
  return e;
};
// La séquence du cahier : G commence. Manche 1 pour G, puis 14 contre 15.
const cahier = (o = {}) => scoreur(o).suite(100, 60, 100, 60, 100, 60, 100, 60, 60, 60, [41, 2]).suite(100, 100, 100, 100, 100, 100, 100, 100, 87, 86);
// Manche 2 : L part à 501 et fait 100×4 puis 87 → 14 ; G 100×4 puis 86 → 15.
const DEUX_ENCODAGES = [["scoreur", {}], ["en ligne", { enLigne: true, id: PAIR }]];

for (const [nom, o] of DEUX_ENCODAGES) {
  test(`${nom} : 1–0, 14 contre 15, volée de 1, 14 partout, bust, 1–1, manche décisive à 71 contre 79`, () => {
    const m = scoreur(o);
    assert.deepEqual(lu(sain(m.suite(100, 60, 100, 60, 100, 60, 100, 60, 60, 60, [41, 2]).etat())), { score: "1–0", restes: "501/501", tour: 1, manche: "Manche 2" });
    assert.equal(phrase(m.etat()), "Gimli64 termine à 41 et mène 1–0. À Lukanini de commencer la manche 2.");
    m.suite(100, 100, 100, 100, 100, 100, 100, 100, 86, 87);   // L : 15, G : 14
    assert.deepEqual(lu(sain(m.etat())), { score: "1–0", restes: "14/15", tour: 1, manche: "Manche 2" });
    assert.deepEqual(m.etat().chances, { joueur: 1, reste: 15, sortie: ["7", "D4"], match: false });
    m.joue(1);
    let e = sain(m.etat());
    assert.deepEqual(lu(e), { score: "1–0", restes: "14/14", tour: 0, manche: "Manche 2" });
    assert.deepEqual([e.derniere.score, e.derniere.marque, e.derniere.resteAvant, e.derniere.reste], [1, 1, 15, 14]);
    assert.deepEqual(e.chances, { joueur: 0, reste: 14, sortie: ["D7"], match: true });   // 1–0, premier à 2 : c'est bien LE MATCH
    assert.equal(phrase(e), "Lukanini marque 1 pt : 14 partout. Gimli64 peut gagner le match sur cette volée.");
    m.joue(20);   // bust de G
    e = sain(m.etat());
    assert.deepEqual(lu(e), { score: "1–0", restes: "14/14", tour: 1, manche: "Manche 2" });
    assert.deepEqual([e.derniere.bust, e.derniere.marque, e.derniere.reste], [true, 0, 14]);
    assert.equal(e.derniere.score, o.enLigne ? 20 : null);   // le scoreur n'enregistre pas le total tapé
    assert.equal(phrase(e), "Bust de Gimli64, qui reste à 14. Lukanini peut égaliser sur cette volée.");
    m.joue(14, { flechettes: 1 });
    e = sain(m.etat());
    assert.deepEqual(lu(e), { score: "1–1", restes: "501/501", tour: 0, manche: "Manche décisive" });
    assert.equal(phrase(e), "Lukanini termine à 14 et égalise à 1–1. La manche 3 décidera du match.");
    assert.deepEqual(e.manches.map((x) => [x.numero, x.gagnant, x.finition, x.terminee]), [[1, 0, 41, true], [2, 1, 14, true]]);
    m.suite(100, 100, 100, 100, 100, 100, 130, 122);
    e = sain(m.etat());
    assert.deepEqual(lu(e), { score: "1–1", restes: "71/79", tour: 0, manche: "Manche décisive" });
    assert.deepEqual(e.chances, { joueur: 0, reste: 71, sortie: ["T13", "D16"], match: true });
    assert.equal(phrase(e), "Lukanini marque 122 pts, reste 79. Manche décisive : Gimli64 peut gagner le match sur cette volée.");
    assert.deepEqual([e.etape, e.resultat, stat(e, "busts")], ["en_cours", null, [1, 0]]);
    m.joue(71, { flechettes: 2 });
    e = sain(m.etat());
    assert.deepEqual([e.etape, e.resultat, e.auTour, e.chances], ["fini", { gagnant: 0, score: [2, 1], raison: "victoire" }, null, null]);
    assert.deepEqual(e.joueurs.map((j) => j.reste), [0, 79]);
    assert.equal(phrase(e), "Gimli64 termine à 71 et gagne le match 2–1.");
    assert.equal(moments(e)[0].texte, "Gimli64 gagne la manche 3 et le match sur une finition à 71");
  });

  test(`${nom} : 14 contre 15 dans l'autre sens, restes et tour`, () => {
    assert.deepEqual(lu(sain(cahier(o).etat())), { score: "1–0", restes: "15/14", tour: 1, manche: "Manche 2" });
  });

  test(`${nom} : 3 busts, puis le 3e est corrigé → stats, moments et phrase d'accord`, () => {
    const m = cahier(o).suite(20, 20, 20, 20, 20, 20);   // chacun buste trois fois
    let e = sain(m.etat());
    assert.deepEqual(stat(e, "busts"), [3, 3]);
    assert.deepEqual(moments(e).slice(0, 2).map((x) => [x.texte, x.nombre, x.volees.length]), [["3 busts de Gimli64", 3, 3], ["3 busts de Lukanini", 3, 3]]);
    assert.equal(phrase(e), "3 busts de Gimli64, qui reste à 15. Lukanini peut égaliser sur cette volée.");
    // « Retour » : la ligne est effacée, la session n'est PAS corrigée (c'est ce que fait le scoreur).
    e = sain(m.etat({ volees: m.volees.slice(0, -1) }));
    assert.deepEqual(stat(e, "busts"), [2, 3]);
    assert.deepEqual([e.auTour, e.joueurs[0].reste, e.partiel], [0, 15, false]);
    assert.equal(moments(e).find((x) => x.joueur === 0).texte, "2 busts de Gimli64");
    // Ou la ligne est CHANGÉE : même id, il a en fait marqué 5.
    const derniere = m.volees[m.volees.length - 1];
    e = sain(m.etat({ volees: [...m.volees, { ...derniere, score: 5, reste: 10 }] }));
    assert.deepEqual([stat(e, "busts"), e.joueurs[0].reste, e.volees.length], [[2, 3], 10, m.volees.length]);
  });

  test(`${nom} : manche gagnée puis annulée → le score redescend, même si la session dit encore 1–0`, () => {
    const m = scoreur(o).suite(100, 60, 100, 60, 100, 60, 100, 60, 60, 60, 41);
    const e = sain(m.etat({ volees: m.volees.slice(0, -1) }));
    assert.equal(m.session.score1, 1);
    assert.deepEqual(lu(e), { score: "0–0", restes: "41/201", tour: 0, manche: "Manche 1" });
    assert.deepEqual([e.manches.length, e.manches[0].terminee, e.partiel], [1, false, false]);
  });

  test(`${nom} : 180, 140+, seuils cumulatifs, finitions`, () => {
    const m = scoreur({ ...o, aGagner: 1 }).suite(180, 60, 140, 100, 61, 26, 0, 26, [120, 3]);
    const e = sain(m.etat());
    assert.deepEqual(["s180", "s140", "s100", "s60", "meilleure"].map((k) => stat(e, k)), [[1, 0], [2, 0], [3, 1], [4, 2], [180, 100]]);
    assert.deepEqual(e.joueurs[0].stats.finitions, { reussies: 1, tentees: 2, meilleure: 120 });   // 120 avant le zéro, puis avant la fin
    assert.deepEqual([e.joueurs[1].stats.finitions.reussies, e.joueurs[1].stats.finitions.meilleure], [0, null]);
    assert.deepEqual(moments(e).map((x) => [x.type, x.texte]), [["finition", "Gimli64 gagne le match sur une finition à 120"], ["140", "Gimli64 marque 140 pts"], ["180", "180 de Gimli64"]]);
    assert.deepEqual([e.manche.texte, e.manche.decisive, phrase(e)], ["Une seule manche", false, "Gimli64 termine à 120 et gagne le match."]);
    assert.deepEqual([e.joueurs[0].stats.volees, e.joueurs[0].stats.points, e.joueurs[0].stats.moyenne, e.joueurs[0].stats.first9], [5, 501, 100.2, 127]);
    assert.deepEqual(e.manches[0].moyennes, [100.2, 53]);
  });

  test(`${nom} : 301, départ alterné même si l'autre gagne la manche`, () => {
    const m = scoreur({ ...o, mode: "301" });
    assert.deepEqual([m.etat().joueurs.map((j) => j.reste), m.etat().depart, m.etat().etape], [[301, 301], 301, "attente"]);
    m.suite(60, 180, 60, 121);   // G a commencé, L gagne : L commence quand même la manche 2
    assert.deepEqual(lu(sain(m.etat())), { score: "0–1", restes: "301/301", tour: 1, manche: "Manche 2" });
    m.suite(60, 180, 60, 121);
    assert.deepEqual(lu(sain(m.etat())), { score: "1–1", restes: "301/301", tour: 0, manche: "Manche décisive" });
  });

  test(`${nom} : volées dans le désordre, doublons, événement en retard`, () => {
    const m = cahier(o).suite(1, 20, 13), attendu = m.etat(), melange = [...m.volees].sort((a, b) => (a.id * 7919) % 101 - (b.id * 7919) % 101);
    assert.deepEqual(m.etat({ volees: melange }), attendu);
    assert.deepEqual(m.etat({ volees: [...melange, ...m.volees.slice(3, 9), m.volees[4]] }), attendu);                          // relues deux fois
    assert.deepEqual(m.etat({ volees: [...m.volees.map((v) => ({ ...v })), ...m.volees.map((v) => ({ ...v }))] }), attendu);
    // Envoyée deux fois : autre id, même joueur et même numéro.
    const e = sain(m.etat({ volees: [...m.volees, { ...m.volees[5], id: 9999 }] }));
    assert.deepEqual([lu(e), stat(e, "volees")], [lu(attendu), stat(attendu, "volees")]);
    // La 6e volée n'est pas encore arrivée : le reste et le tour sont déjà justes, l'historique est dit partiel.
    const retard = sain(m.etat({ volees: m.volees.filter((_, i) => i !== 5) }));
    assert.deepEqual([lu(retard), retard.partiel, retard.joueurs.map((j) => j.stats.complet)], [lu(attendu), true, [true, false]]);
    assert.deepEqual(m.etat({ volees: [...m.volees.filter((_, i) => i !== 5), m.volees[5]] }), attendu);                          // elle arrive
  });

  test(`${nom} : la volée finale d'une manche manque`, () => {
    const m = scoreur(o).suite(100, 60, 100, 60, 100, 60, 100, 60, 60, 60).joue(41, { perdue: true });
    // Rien ne la distingue d'un « Retour » : on reste sur le dernier état prouvé par les volées.
    assert.deepEqual([lu(sain(m.etat())).restes, m.etat().resultat], ["41/201", null]);
    // Dès la volée suivante, la manche est comptée et attribuée grâce au score de la session.
    m.suite(100, 45);
    const e = sain(m.etat());
    assert.deepEqual(lu(e), { score: "1–0", restes: "456/401", tour: 1, manche: "Manche 2" });
    assert.deepEqual(e.manches.map((x) => [x.gagnant, x.terminee, x.finition]), [[0, true, null], [null, false, null]]);
    assert.deepEqual(e.joueurs.map((j) => j.stats.complet), [false, true]);
    assert.equal(moments(e)[0].texte, "Gimli64 gagne la manche 1");
  });

  test(`${nom} : la volée qui gagne le match manque, le score de la session le prouve`, () => {
    const m = cahier(o).suite(0, 0, 0).joue(15, { perdue: true }), e = sain(m.etat());
    assert.deepEqual([e.etape, e.resultat, e.joueurs.map((j) => j.reste)], ["fini", { gagnant: 0, score: [2, 0], raison: "victoire" }, [0, 14]]);
    assert.deepEqual([e.manches[1].gagnant, e.manches[1].terminee, e.joueurs[0].stats.complet], [0, true, false]);
    assert.equal(phrase(e), "Gimli64 gagne le match 2–0.");
  });

  test(`${nom} : coupure en plein match → interrompu, aucun vainqueur`, () => {
    const m = cahier(o);
    for (const statut of ["termine", "abandonne"]) {
      const e = sain(m.etat({ session: { ...m.session, statut } }));
      assert.deepEqual([e.etape, e.resultat, e.auTour, e.chances, lu(e).score], ["interrompu", null, null, null, "1–0"]);
      assert.equal(phrase(e), "Retransmission interrompue. Gimli64 menait 1–0.");
    }
    // Téléphone éteint : la session reste « en cours », mais plus rien n'arrive.
    assert.equal(m.etat({ maintenant: m.t + H }).etape, "en_cours");
    assert.equal(m.etat({ maintenant: m.t + 3 * H }).etape, "interrompu");
  });

  test(`${nom} : pseudo identique chez les deux joueurs`, () => {
    const m = cahier({ ...o, noms: ["Max", "Max"] }).suite(20, 20), e = sain(m.etat());
    assert.deepEqual([lu(e).score, lu(e).restes, stat(e, "busts")], ["1–0", "15/14", [1, 1]]);
    assert.equal(phrase(e), "Bust de Max (joueur 1), qui reste à 15. Max (joueur 2) peut égaliser sur cette volée.");
    const duel = { statut: "termine", challenger_id: L, defie_id: G, gagnant_id: G, gagnant_pseudo: "Max", score_manches_challenger: 0, score_manches_defie: 2, manches_detail: [{ winner: "Max", loser: "Max" }, { winner: "Max", loser: "Max" }] };
    assert.deepEqual(sain(m.etat({ duel, session: { ...m.session, statut: "termine" } })).resultat, { gagnant: 0, score: [2, 0], raison: "victoire" });
  });

  test(`${nom} : ligne illisible (score null) → ni zéro ni bust inventé`, () => {
    const m = cahier(o), i = 4, abimees = m.volees.map((v, k) => (k === i ? { ...v, score: null } : v)), e = sain(m.etat({ volees: [...abimees, null, {}, { joueur_id: "inconnu", score: 60, reste: 1 }, { ...m.volees[2], id: 77, session_id: "autre-match", numero_volee: 90 }] }));
    assert.deepEqual([lu(e), e.partiel, stat(e, "busts"), e.joueurs[0].stats.complet, e.joueurs[1].stats.complet], [lu(m.etat()), true, [0, 0], false, true]);
    assert.equal(e.volees.length, m.volees.length - 1);
    // Tout illisible, ou reste absent.
    sain(m.etat({ volees: m.volees.map((v) => ({ ...v, score: null, reste: null, date: null })) }));
    assert.deepEqual(lu(sain(m.etat({ volees: m.volees.map((v) => ({ ...v, reste: null })) }))), lu(m.etat()));
  });

  test(`${nom} : session sans volées`, () => {
    const neuf = scoreur(o), e = sain(neuf.etat({ volees: [] }));
    assert.deepEqual([e.etape, lu(e).restes, e.derniere, e.volees, e.manches, stat(e, "moyenne"), stat(e, "volees"), e.partiel], ["attente", "501/501", null, [], [], [null, null], [0, 0], false]);
    assert.equal(e.auTour, o.enLigne ? 0 : null);   // au scoreur, le gagnant de la bulle n'est pas enregistré
    // Match entamé dont les volées ne sont pas lues : le score disponible est gardé, rien n'est « vierge ».
    const m = cahier(o).suite(1, 20, 13).suite(100, 100, 100, 100, 100, 100, 130, 122);
    for (const volees of [null, []]) {
      const x = sain(m.etat({ volees }));
      assert.deepEqual([x.etape, lu(x), x.partiel, x.derniere], ["en_cours", { score: "1–1", restes: "71/79", tour: null, manche: "Manche décisive" }, true, null]);
      assert.deepEqual([stat(x, "moyenne"), stat(x, "s60"), stat(x, "first9")], [stat(m.etat(), "moyenne"), [null, null], [null, null]]);
    }
    const fin = m.joue(71);
    assert.deepEqual([fin.etat({ volees: null }).etape, lu(fin.etat({ volees: null })).restes], ["fini", "0/79"]);
    assert.equal(etatDuMatch({ session: null }), null);
    assert.equal(sain(etatDuMatch({ session: { id: "x" } })).etape, "en_cours");
  });
}

test("reste de la session périmé juste après une manche : on repart de 501", () => {
  const m = scoreur().suite(100, 60, 100, 60, 100, 60, 100, 60, 60, 60, 41);
  assert.deepEqual([m.session.stats_j1.reste, m.session.stats_j2.reste], [0, 201]);
  assert.deepEqual(m.etat({ volees: null }).joueurs.map((j) => j.reste), [501, 501]);
});

test("partie reprise après une coupure : score et numéros de manche de la session, pas de victoire inventée", () => {
  const m = cahier(), avant = m.volees.length;
  m.suite(1, 5, 0);
  const e = sain(m.etat({ volees: m.volees.slice(avant) }));
  assert.deepEqual([lu(e), e.partiel, e.manches.map((x) => x.numero), e.volees[0].manche], [{ score: "1–0", restes: "10/13", tour: 0, manche: "Manche 2" }, true, [2], 2]);
  assert.deepEqual([e.joueurs[0].stats.complet, stat(e, "s60"), stat(e, "moyenne")], [false, [null, null], [m.session.stats_j1.moy, m.session.stats_j2.moy]]);
  m.joue(10, { flechettes: 1 });
  const f = sain(m.etat({ volees: m.volees.slice(avant) }));
  assert.deepEqual([f.etape, f.resultat.score, f.manches[0].gagnant, f.joueurs.map((j) => j.reste), moments(f)[0].texte], ["fini", [2, 0], 0, [0, 13], "Gimli64 gagne la manche 2 et le match sur une finition à 10"]);
  // Et l'ANCIENNE session, elle : le duel s'est fini ailleurs, sa dernière manche n'est à personne.
  const vieille = cahier(), duel = { statut: "termine", challenger_id: G, defie_id: L, gagnant_id: L, score_manches_challenger: 1, score_manches_defie: 2 };
  const v = sain(vieille.etat({ duel, session: { ...vieille.session, statut: "termine" } }));
  assert.deepEqual([v.resultat, v.manches[1].gagnant, v.manches[1].terminee, v.joueurs.map((j) => j.stats.complet)], [{ gagnant: 1, score: [1, 2], raison: "victoire" }, null, false, [false, false]]);
});

test("la dernière volée d'un joueur manque alors que l'autre a déjà rejoué : son reste vient de la session", () => {
  for (const [, o] of DEUX_ENCODAGES) {
    const m = scoreur(o).suite(60, 100, 60, 100, 60), e = sain(m.etat({ volees: m.volees.filter((_, i) => i !== 3) }));
    assert.deepEqual([lu(e).restes, e.auTour, e.joueurs[1].stats.complet, e.joueurs[1].stats.s100], ["321/301", 1, false, null]);
    // Sans la session non plus : on ne sait pas, et on ne l'invente pas.
    const f = sain(m.etat({ volees: m.volees.filter((_, i) => i !== 3), session: { ...m.session, stats_j2: null } }));
    assert.deepEqual([f.joueurs[1].reste, f.joueurs[1].resteConnu, f.chances], [null, false, null]);
  }
  // Partie reprise en pleine manche : tant que l'autre n'a pas rejoué, son reste est inconnu.
  const m = cahier(), avant = m.volees.length, vide = scoreur().session.stats_j1;
  m.session = { ...m.session, score1: 0, stats_j1: vide }; m.joue(1);
  const e = sain(m.etat({ volees: m.volees.slice(avant) }));
  assert.deepEqual([e.joueurs.map((j) => j.reste), e.joueurs.map((j) => j.resteConnu), e.partiel], [[null, 13], [false, true], true]);
});

test("horloges décalées : en ligne c'est le numéro qui range, au scoreur l'ordre de chaque joueur tient bon", () => {
  const o = cahier({ enLigne: true, id: PAIR }).suite(1, 20), l = cahier();
  const e = sain(o.etat({ volees: o.volees.map((v) => (v.joueur_id === L ? { ...v, date: v.date - 5 * 60000 } : v)) }));   // le téléphone de L retarde de 5 min
  assert.deepEqual([lu(e), e.joueurs, e.volees.map((v) => v.id), phrase(e)], [lu(o.etat()), o.etat().joueurs, o.volees.map((v) => v.id), phrase(o.etat())]);
  assert.deepEqual(lu(sain(l.etat({ volees: l.volees.map((v, i) => (i === 7 ? { ...v, date: v.date - 90000 } : v)) }))), lu(l.etat()));                     // l'heure du téléphone est recalée en plein match
});

test("deux lectures qui ne tombent pas au même instant : les volées font foi", () => {
  const m = cahier(), avant = m.session;
  m.joue(14);
  assert.deepEqual(lu(sain(m.etat({ session: avant }))), { score: "1–1", restes: "501/501", tour: 0, manche: "Manche décisive" });
  assert.deepEqual(lu(sain(m.etat({ volees: m.volees.slice(0, -1) }))), { score: "1–0", restes: "15/14", tour: 1, manche: "Manche 2" });
});

test("volées annulées mais restées en base : retirées, comme le fait le bot", () => {
  const V = (joueur_id, numero_volee, score, reste, k) => ({ id: k, session_id: "S1", joueur_id, numero_volee, score, reste, date: T + k }), base = scoreur();
  const lire = (...vs) => sain(base.etat({ volees: vs, session: { ...base.session, stats_j1: {}, stats_j2: {} }, maintenant: T + 99 }));
  // 1re volée tapée 100 au lieu de 60 ; puis 45 au lieu de 85 au 2e tour.
  let e = lire(V(G, 1, 100, 401, 1), V(G, 2, 60, 441, 2), V(L, 1, 60, 441, 3), V(G, 3, 45, 396, 4), V(G, 4, 85, 356, 5));
  assert.deepEqual([lu(e).restes, e.volees.map((v) => v.marque), e.partiel, e.manches.length, e.auTour], ["356/441", [60, 60, 85], false, 1, 1]);
  // Fermeture annulée : 41 tapé, puis corrigé en 21.
  e = lire(V(G, 1, 180, 321, 1), V(L, 1, 60, 441, 2), V(G, 2, 180, 141, 3), V(L, 2, 60, 381, 4), V(G, 3, 141, 0, 5), V(G, 4, 41, 100, 6));
  assert.deepEqual([lu(e).score, lu(e).restes, e.manches.length, e.auTour], ["0–0", "100/381", 1, 1]);
});

test("contre un bot : ses volées n'existent pas, son score et son reste viennent de la session", () => {
  const m = scoreur({ bot: 1, noms: ["Gimli64", "Patox"] }).suite(100, 60, 100, 60);
  let e = sain(m.etat());
  assert.deepEqual([e.bot, lu(e).restes, e.auTour, e.chances, e.partiel, e.joueurs.map((j) => j.stats.complet)], [1, "301/381", null, null, false, [true, false]]);
  assert.deepEqual([e.joueurs[1].stats.volees, e.joueurs[1].stats.moyenne, e.joueurs[1].stats.busts, e.joueurs[1].stats.s140, e.joueurs[1].stats.first9], [2, 60, 0, null, null]);
  m.suite(26, 180, 26, 180);   // le bot arrive à 21
  m.suite(26, [21, 2]);        // et gagne la manche 1 : rien dans les volées
  e = sain(m.etat());
  assert.deepEqual([lu(e), e.manches[0].gagnant, e.manches[0].terminee, moments(e)[0].texte], [{ score: "0–1", restes: "501/501", tour: null, manche: "Manche 2" }, 1, true, "Patox gagne la manche 1"]);
  m.joue(100);                 // le bot commence la manche 2, avant toute volée du joueur
  assert.deepEqual([lu(sain(m.etat())), m.etat().partiel], [{ score: "0–1", restes: "501/401", tour: null, manche: "Manche 2" }, false]);
  m.suite(180, 60, 180, 60, [141, 3]);
  e = sain(m.etat());
  assert.deepEqual([lu(e), e.manches.map((x) => x.gagnant), e.joueurs[0].stats.complet, e.joueurs[0].stats.finitions.meilleure], [{ score: "1–1", restes: "501/501", tour: null, manche: "Manche décisive" }, [1, 0], true, 141]);
  m.suite(26, 180, 26, 180, 26, [141, 3]);
  e = sain(m.etat());
  assert.deepEqual([e.etape, e.resultat.gagnant, e.manches[2].gagnant, e.joueurs.map((j) => j.reste), phrase(e)], ["fini", 1, 1, [423, 0], "Patox gagne le match 2–1."]);
  // Le bot a commencé, le joueur n'a encore rien lancé : ce n'est plus « en attente ».
  const b = scoreur({ bot: 0 }).suite(100);
  assert.deepEqual([b.etat().etape, lu(sain(b.etat())).restes, b.etat().partiel], ["en_cours", "401/501", false]);
  // Bot à gauche.
  const g = scoreur({ bot: 0, premier: 1 }).suite(100, 60);
  assert.deepEqual([g.etat().bot, lu(sain(g.etat())).restes, g.etat().auTour], [0, "441/401", null]);
});

test("Cricket : score et manches, aucun chiffre emprunté au 501", () => {
  const e = sain(etatDuMatch({ session: { ...scoreur().session, mode: "Cricket", score1: 1 }, volees: [{ id: 1, session_id: "S1", joueur_id: G, numero_volee: 1, score: 60, reste: 0, date: T }], maintenant: T }));
  assert.deepEqual([e.depart, e.etape, lu(e), e.volees.length, e.chances, e.joueurs[0].stats.moyenne, e.joueurs[0].stats.volees], [null, "en_cours", { score: "1–0", restes: "/", tour: null, manche: "Manche 2" }, 0, null, null, null]);
  assert.equal(phrase(e), "Gimli64 mène 1–0.");
});

test("pas de détail des fléchettes : detail null, moyenne de manche inconnue plutôt que fausse", () => {
  // Deux manches gagnées par G, en 1 et 3 fléchettes : on sait le total, pas la répartition.
  const m = scoreur({ aGagner: 3 }).suite(180, 60, 180, 60, [141, 3]).suite(60, 180, 60, 180, 60, 101, 60, [40, 1]);
  const e = sain(m.etat());
  assert.ok(e.volees.every((v) => v.detail === null && v.flechettes === null));
  assert.deepEqual(e.manches.map((x) => x.moyennes), [[null, 60], [null, 60]]);
  assert.equal(e.joueurs[0].stats.moyenne, m.session.stats_j1.moy);
  // Une seule fin : le total suffit.
  assert.deepEqual(scoreur({ aGagner: 2 }).suite(180, 60, 180, 60, 101, 60, [40, 1]).etat().manches[0].moyennes, [150.3, 60]);
  assert.deepEqual(scoreur({ aGagner: 2 }).suite(180, 60, 180, 60, 101, 60, [40, 1]).etat().manches[0].flechettes, [10, 9]);
  // Après le match, le duel donne les fléchettes de chaque manche.
  m.suite(180, 60, 180, 60, 141);
  const duel = { statut: "termine", challenger_id: G, defie_id: L, gagnant_id: G, score_manches_challenger: 3, score_manches_defie: 0,
    manches_detail: [[9, 6], [10, 12], [9, 6]].map(([w, l]) => ({ winner: "Gimli64", loser: "Lukanini", winner_flech: w, loser_flech: l })) };
  assert.deepEqual(sain(m.etat({ duel })).manches.map((x) => x.moyennes), [[167, 60], [150.3, 60], [167, 60]]);
  // En ligne, la fin dit son nombre de fléchettes.
  const o = scoreur({ enLigne: true, id: PAIR, aGagner: 3 }).suite(180, 60, 180, 60, 141).suite(60, 180, 60, 180, 60, 101, 60, [40, 1]).etat();
  assert.deepEqual([o.manches[1].moyennes, o.derniere.flechettes], [[150.3, 60], 1]);
});

test("vainqueur prouvé par le duel ou la rencontre, jamais deviné", () => {
  const m = cahier(), session = { ...m.session, statut: "termine" }, duel = (d) => ({ challenger_id: G, defie_id: L, ...d });
  const r = (o) => { const e = sain(m.etat({ session, ...o })); return [e.etape, e.resultat]; };
  assert.deepEqual(r({ duel: duel({ statut: "accepte" }) }), ["interrompu", null]);
  assert.deepEqual(r({ duel: duel({ statut: "abandonne", gagnant_id: null }) }), ["interrompu", null]);
  assert.deepEqual(r({ duel: duel({ statut: "abandonne", gagnant_id: L }) }), ["fini", { gagnant: 1, score: [1, 0], raison: "abandon" }]);
  assert.equal(phrase(m.etat({ session, duel: duel({ statut: "abandonne", gagnant_id: L }) })), "Lukanini gagne par abandon. Score à l'arrêt : 1–0.");
  assert.deepEqual(r({ duel: duel({ statut: "termine", gagnant_id: G, score_manches_challenger: 2, score_manches_defie: 0 }) }), ["fini", { gagnant: 0, score: [2, 0], raison: "victoire" }]);
  assert.deepEqual(r({ duel: duel({ statut: "annule_admin", gagnant_id: G }) }), ["fini", { gagnant: null, score: [1, 0], raison: "annulation" }]);
  assert.deepEqual(r({ duel: duel({ statut: "termine", gagnant_id: null, score_manches_challenger: 1, score_manches_defie: 1 }) }), ["fini", { gagnant: null, score: [1, 1], raison: "egalite" }]);
  assert.deepEqual(r({ duel: { statut: "termine", challenger_id: "x", defie_id: L, gagnant_id: L } }), ["interrompu", null]);   // pas ce match
  // Tournoi : ids d'inscription, côtés inversés possibles, DRIX inconnu.
  const t = m.etat({ session, rencontre: { statut: "termine", joueur1_id: L, joueur2_id: G, gagnant_id: L, score1: 2, score2: 1 } });
  assert.deepEqual([t.resultat, t.joueurs[0].drix], [{ gagnant: 1, score: [1, 2], raison: "victoire" }, null]);
});

test("en ligne : le premier lanceur est celui de l'appli, et le DRIX écrit par défaut n'est pas montré", () => {
  assert.deepEqual([premierEnLigne(PAIR), premierEnLigne(IMPAIR), premierEnLigne("")], [0, 1, 0]);
  const e = scoreur({ enLigne: true, id: IMPAIR, premier: 1 }).etat();
  assert.deepEqual([e.auTour, phrase(e), e.joueurs[0].drix], [1, "Lukanini lance en premier.", null]);
  assert.equal(scoreur().etat().joueurs[0].drix, 1240);
  assert.equal(phrase(scoreur().etat()), "En attente de la première volée.");
});

test("400 matchs au hasard, à chaque volée : le même état que le scoreur, et que le moteur en ligne", () => {
  let graine = 7; const hasard = (max) => { graine = (graine * 48271) % 2147483647; return graine % max; };
  for (let k = 0; k < 400; k++) {
    const enLigne = k % 2 === 1, premier = hasard(2), aGagner = 1 + hasard(3), mode = hasard(2) ? "501" : "301", id = enLigne ? (premier ? IMPAIR : PAIR) : "S1";
    const m = scoreur({ enLigne, premier, aGagner, mode, id });
    for (let c = 0; c < 200 && m.tour !== null; c++) {
      const reste = m.j[m.tour].reste, fin = estFinissable(reste) && hasard(3) === 0;
      m.joue(fin ? reste : hasard(9) === 0 ? 0 : hasard(30) === 0 ? 180 : hasard(140), { flechettes: fin ? 1 + hasard(3) : 3 });
      const e = sain(m.etat()), suite = m.j.map((j) => j.reste);
      assert.deepEqual([e.joueurs.map((j) => j.manches), e.auTour, stat(e, "busts"), stat(e, "points"), stat(e, "s180"), stat(e, "volees")],
        [m.j.map((j) => j.manches), m.tour, m.j.map((j) => j.busts), m.j.map((j) => j.pts), m.j.map((j) => j.n180), m.j.map((j) => j.tours.length + (enLigne ? 0 : j.busts))]);
      assert.deepEqual([e.joueurs.map((j) => j.reste), e.partiel, e.etape], [suite, false, m.tour === null ? "fini" : "en_cours"]);
      e.joueurs.forEach((j, i) => { if (j.stats.volees) assert.equal(j.stats.moyenne, m.session[`stats_j${i + 1}`].moy); });
      if (enLigne) {
        const r = reduceGameOnline(m.volees, { startScore: Number(mode), manchesToWin: aGagner, starterId: [G, L][premierEnLigne(id)], players: [G, L] });
        assert.deepEqual([[G, L].map((j) => r.players[j].manches), [G, L].map((j) => r.players[j].busts), r.winnerId], [e.joueurs.map((j) => j.manches), stat(e, "busts"), e.resultat ? [G, L][e.resultat.gagnant] : null]);
        if (!r.winnerId) assert.deepEqual([[G, L].map((j) => r.players[j].reste), r.turn, r.manche], [e.joueurs.map((j) => j.reste), [G, L][e.auTour], e.manche.numero]);
      }
      // Mêmes busts et mêmes fins que la lecture qui sert à calibrer les bots.
      const autre = [G, L].flatMap((j) => normaliserVolees(m.volees.filter((v) => v.joueur_id === j)));
      assert.deepEqual([autre.filter((v) => v.score === -1).length, autre.filter((v) => v.reste === 0).length], [stat(e, "busts")[0] + stat(e, "busts")[1], e.manches.filter((x) => x.terminee).length]);
      // Une volée quelconque manque : jamais de vainqueur inventé, jamais de valeur illisible, le reste se recale.
      const sans = m.volees.filter((_, x) => x !== hasard(m.volees.length)), p = sain(m.etat({ volees: sans }));
      if (m.tour !== null) assert.equal(p.resultat, null); else assert.equal(p.resultat.gagnant, e.resultat.gagnant);
      // Tout dans le désordre et en double : rien ne change.
      if (c % 5 === 0) assert.deepEqual(m.etat({ volees: [...m.volees, ...m.volees].sort(() => hasard(3) - 1) }), e);
    }
  }
});

test("sorties : les 162 restes finissables, somme exacte et double à la fin, en 1, 2 ou 3 fléchettes", () => {
  const fleche = (s) => (s === "Bull" ? creerFlechette(25, 2) : s[0] === "T" ? creerFlechette(+s.slice(1), 3) : s[0] === "D" ? creerFlechette(+s.slice(1), 2) : creerFlechette(+s, 1));
  const simples = [...Array.from({ length: 20 }, (_, i) => [i + 1, 2 * (i + 1), 3 * (i + 1)]).flat(), 25, 50], doubles = [...Array.from({ length: 20 }, (_, i) => 2 * (i + 1)), 50];
  const enUn = new Set(doubles), enDeux = new Set([...enUn, ...doubles.flatMap((d) => simples.map((s) => s + d))]);
  let bons = 0;
  for (let r = -5; r <= 200; r++) {
    const s = sortieConseillee(r);
    assert.equal(!!s, estFinissable(r), `reste ${r}`);
    if (s) { bons++; assert.ok(s.length <= 3); assert.equal(verdictApresFlechette(r, s.map(fleche), true), "finish", `reste ${r}`); }
    for (const [f, possibles] of [[2, enDeux], [1, enUn]]) {
      const x = sortieConseillee(r, f);
      assert.equal(!!x, possibles.has(r), `reste ${r} en ${f}`);
      if (x) { assert.ok(x.length <= f); assert.equal(verdictApresFlechette(r, x.map(fleche), true), "finish"); }
    }
  }
  assert.equal(bons, 162);
  for (const r of [159, 162, 163, 165, 166, 168, 169, 171, 180, 501, 1, 0, null, undefined, "", NaN, 40.5]) assert.equal(sortieConseillee(r), null);
  assert.deepEqual([sortieConseillee(14), sortieConseillee(15), sortieConseillee(15, 1), sortieConseillee(170), sortieConseillee(40, 0)], [["D7"], ["7", "D4"], null, ["T20", "T20", "Bull"], null]);
  assert.deepEqual([ecrireSortie(["T20", "D8"]), ecrireSortie(null)], ["T20 · D8", ""]);
});
test("sortie impossible : aucune chance annoncée à 159", () => {
  const e = scoreur().suite(180, 60, 162, 60).etat();
  assert.deepEqual([e.joueurs[0].reste, e.auTour, e.chances, e.joueurs[0].peutFinir], [159, 0, null, false]);
});

test("moments : une volée valable coupe la série de busts, celle de l'adversaire non", () => {
  const m = cahier().suite(20, 20, 1, 20, 20, 0, 1, 20);   // L : bust, 1, bust, 1 ; G : bust, bust, 0, bust
  const l = moments(sain(m.etat()));
  assert.deepEqual(l.filter((x) => x.type === "bust").map((x) => [x.texte, x.manche]), [["Bust de Gimli64", 2], ["Bust de Lukanini", 2], ["2 busts de Gimli64", 2], ["Bust de Lukanini", 2]]);
  assert.equal(l[l.length - 1].texte, "Gimli64 gagne la manche 1 sur une finition à 41");
  assert.equal(l.filter((x) => x.type === "bust").reduce((s, x) => s + x.nombre, 0), stat(m.etat(), "busts")[0] + stat(m.etat(), "busts")[1]);
  assert.equal(moments(scoreur({ noms: ["Émile", "Bob"] }).suite(180).etat())[0].texte, "180 d'Émile");
});
test("phrases du quotidien : accords, zéro, score, tour", () => {
  const m = scoreur();
  assert.equal(phrase(m.joue(60).etat()), "Gimli64 marque 60 pts, reste 441. À Lukanini de jouer.");
  assert.equal(phrase(m.joue(0).etat()), "Lukanini ne marque pas et reste à 501. À Gimli64 de jouer.");
  assert.equal(phrase(m.joue(180).etat()), "180 de Gimli64, reste 261. À Lukanini de jouer.");
  assert.equal(phrase(m.etat({ volees: null })), "Match en cours.");
  assert.equal(phrase(cahier().suite(14, 100, 60, 100).etat()), "Gimli64 marque 100 pts, reste 301. Manche décisive : Gimli64 a 301 points à fermer, Lukanini 441.");
});

test("formats écrits en français", () => {
  assert.deepEqual(["Bo1", "Bo3", "Bo5", null, "?"].map(lireFormat).map((f) => [f.manches, f.texte]), [[1, "Une seule manche"], [2, "Premier à 2 manches"], [3, "Premier à 3 manches"], [null, "Format inconnu"], [null, "Format inconnu"]]);
  assert.deepEqual([{ mode: "501", format: "Bo3" }, { mode: "301", format: "Bo1" }, { mode: "Cricket" }].map(libelleFormat), ["501 · Premier à 2 manches", "301 · Une seule manche", "Cricket"]);
  assert.deepEqual([0, 30000, 12 * 60000, 65 * 60000].map((d) => dureeEcrite(T, T + d)), ["depuis moins d'une minute", "depuis moins d'une minute", "depuis 12 min", "depuis 1 h 05"]);
  assert.equal(dureeEcrite(null, T), "");
});

const S = (id, a, b, o = {}) => ({ id, joueur1_id: a, joueur2_id: b, statut: "en_cours", mode: "501", format: "Bo3", debut: T - 10 * 60000, score1: 0, score2: 0, joueur1_drix: 1000, joueur2_drix: 1000, ...o });
test("directs visibles : moi et mes amis, moins de 2 h, sans doublon, bots pour leur seul joueur", () => {
  const amis = new Set(["ami", 7]), voir = (l, o = {}) => directsVisibles(l, { moi: "moi", amis, maintenant: T, ...o }).map((s) => s.id);
  assert.deepEqual(voir([S("a", "ami", "x"), S("b", "x", "y"), S("c", "z", "moi", { debut: T - 60000 }), S("d", "7", "w", { debut: T - 5 * 60000 })]), ["c", "d", "a"]);
  assert.deepEqual(voir([S("a", "ami", "x", { statut: "termine" }), S("b", "ami", "x", { debut: T - 2 * H }), S("c", "ami", "x", { debut: T - 2 * H + 1 })]), ["c"]);
  assert.deepEqual(voir([S("bot moi", "moi", "ami", { bot_side: 2 }), S("bot ami", "ami", "x", { bot_side: 2 }), S("ami simulé", "z", "ami", { bot_side: 2 }), S("moi simulé", "z", "moi", { bot_side: 2 })]), ["bot moi"]);
  const s = S("a", "ami", "x");
  assert.deepEqual(voir([s, { ...s }, S("vieille", "x", "ami", { debut: T - H })]), ["a"]);   // lue deux fois, et ancienne session d'une partie reprise
  assert.deepEqual([voir([s], { moi: null }), voir(null), voir([null, {}]), voir([S("v", "", "")], { amis: [""] })], [[], [], [], []]);
  assert.deepEqual(directsVisibles([s], { moi: "x", amis: null, maintenant: T }).length, 1);
});
test("accès : visiteur, ami, inconnu, tournoi", () => {
  const s = S("a", "ami", "x"), amis = new Set(["ami"]);
  assert.deepEqual([peutVoir(s, { moi: null, amis }), peutVoir(s, { moi: null, amis, tournoi: true }), peutVoir(s, { moi: "moi", amis }), peutVoir(s, { moi: "moi", amis: new Set() }), peutVoir(s, { moi: "x", amis: new Set() }), peutVoir(s, { moi: "moi", amis: new Set(), tournoi: true }), peutVoir(null, { moi: "moi" })], [false, true, true, false, true, true, false]);
});

// ── Relecture du 26/12 : un test par défaut trouvé en rejouant des milliers de parties ──
test("moyenne d'une manche : un zéro ou un bust en moins de 3 fléchettes compte juste, ou ne s'affiche pas", () => {
  const m = scoreur().suite(180, 60, 180, 60, [0, 1], 60, [141, 3]);   // 10 fléchettes pour 501
  assert.equal(m.etat().manches[0].moyennes[0], 150.3);
  m.suite(60, 100, 60, [0, 2]);   // un 2e zéro court : dans quelle manche ? la base ne le dit pas
  assert.deepEqual([m.etat().manches.map((x) => x.moyennes[0]), m.etat().joueurs[0].stats.moyenne], [[null, null], 120.2]);
  assert.equal(scoreur({ enLigne: true, id: PAIR }).suite(180, 60, 180, 60, 0, 60, [141, 3]).etat().manches[0].moyennes[0], 125.3);   // en ligne, toujours 3
});
test("contre un bot : il gagne après une seule volée de l'humain, qui n'est pas effacée", () => {
  const e = sain(scoreur({ mode: "301", bot: 1, premier: 1 }).suite(180, 60, 121, 100).etat());
  assert.deepEqual([lu(e).score, lu(e).manche, e.joueurs[0].reste, e.manches.map((x) => x.gagnant)], ["0–1", "Manche 2", 201, [1, null]]);
  assert.deepEqual([e.joueurs[0].stats.volees, e.joueurs[0].stats.points], [2, 160]);
});
test("contre un bot : « Retour » sur la volée qui avait laissé le bot gagner, puis la bonne", () => {
  const m = scoreur({ mode: "301", bot: 1 }).suite(100, 100, 101, 100, 60, 101);   // l'humain a tapé 60 au lieu de 100, le bot ferme
  assert.equal(lu(m.etat()).score, "0–1");
  m.retour(); m.retour();
  let e = sain(m.etat());
  assert.deepEqual([lu(e).score, e.joueurs[0].reste, e.joueurs[1].reste, e.manches.length], ["0–0", 100, null, 1]);   // le reste du bot : inconnu jusqu'à sa volée
  m.joue(100, { flechettes: 2 }); e = sain(m.etat());
  assert.deepEqual([lu(e).score, lu(e).manche], ["1–0", "Manche 2"]);
});
test("« Retour » jusqu'au départ : le match attend, sans vieux chiffres", () => {
  const m = scoreur().suite(100, 60); m.retour(); m.retour();
  const e = sain(m.etat());
  assert.deepEqual([e.etape, e.partiel, e.joueurs.map((j) => [j.reste, j.manches, j.stats.points])], ["attente", false, [[501, 0, 0], [501, 0, 0]]]);
});
test("manche annulée par « Retour » : elle ne revient pas dans le score final", () => {
  const m = scoreur().suite(180, 60, 180, 60, [141, 3], 180, 180, 180, 180, 100, 100, [41, 2]);   // G a tapé 100 au lieu de fermer à 141, L égalise
  assert.equal(lu(m.etat()).score, "1–1"); m.retour(); m.retour();
  assert.deepEqual([lu(m.etat()).score, m.etat().joueurs[0].reste], ["1–0", 141]);
  const e = sain(m.joue(141).etat());   // la session dit toujours 1 manche pour L
  assert.deepEqual([m.session.score2, e.resultat, e.manches.length], [1, { gagnant: 0, score: [2, 0], raison: "victoire" }, 2]);
});
test("première volée d'une manche jamais arrivée : le match n'est pas dit complet", () => {
  const m = scoreur().suite(180, 60, 180, 60, [141, 3]);
  m.joue(100, { perdue: true }).suite(60, 100);   // L devait commencer la manche 2 : sa 1re volée s'est perdue
  const e = m.etat();
  assert.deepEqual([e.partiel, e.joueurs[1].stats.complet, e.joueurs[1].reste, e.auTour], [true, false, 301, 0]);
  const f = scoreur().suite(180, 60, 180, 60, [141, 3]); f.joue(100, { perdue: true }).joue(60);
  assert.deepEqual([f.etat().joueurs[1].reste, f.etat().partiel], [401, true]);   // la session, elle, connaît son reste
});
test("partie coupée puis reprise : ce qui manque est dit, aucun faux zéro", () => {
  const m = scoreur().suite(100, 60, 100, 60, 20).reprendre().joue(60);   // L relance le premier
  let e = m.etat();
  assert.deepEqual([e.partiel, stat(e, "complet"), stat(e, "volees"), stat(e, "points"), e.joueurs[1].reste], [true, [false, false], [null, 3], [null, 180], 321]);
  assert.deepEqual(stat(e, "busts"), [null, null]);   // le compteur de busts est reparti de zéro : inconnu
  e = m.joue(100).etat();
  assert.deepEqual([stat(e, "complet"), stat(e, "volees"), e.joueurs.map((j) => j.reste), e.auTour], [[false, false], [4, 3], [181, 321], 1]);
});
test("partie reprise, puis une fermeture annulée par « Retour » : la manche n'est plus comptée", () => {
  const m = scoreur({ aGagner: 3 }).suite(180, 60, 180, 60).reprendre().joue(141);
  assert.equal(lu(m.etat()).score, "1–0"); m.retour(); m.suite(100, 60);
  assert.deepEqual([lu(m.etat()).score, m.etat().joueurs.map((j) => j.reste)], ["0–0", [41, 321]]);
  m.joue(41); assert.equal(lu(m.etat()).score, "1–0"); m.retour();   // la session garde 1 manche et un reste à 0
  assert.deepEqual([m.session.score1, m.session.stats_j1.reste, lu(m.etat()).score, m.etat().joueurs[0].reste], [1, 0, "0–0", 41]);
});
test("duel abandonné à 0–0 dans la base : le score affiché vient des volées", () => {
  const m = scoreur({ id: "S1" }).suite(180, 60, 180, 60, [141, 3]);
  const e = m.etat({ duel: { id: "d", challenger_id: G, defie_id: L, gagnant_id: L, statut: "abandonne", score_manches_challenger: 0, score_manches_defie: 0 } });
  assert.deepEqual([e.resultat.raison, e.resultat.gagnant, e.joueurs.map((j) => j.manches)], ["abandon", 1, [1, 0]]);
});
test("liste (score seul) : le reste de la manche d'avant n'est pas montré comme celui de maintenant", () => {
  const seul = (m) => etatDuMatch({ session: m.session, volees: null, maintenant: m.t }).joueurs.map((j) => j.reste);
  const m = scoreur({ mode: "701" }).suite(180, 180, 180, 180, 180, 180, 0, [161, 3]);   // L gagne, G était à 161
  assert.deepEqual([m.session.stats_j1.reste, seul(m)], [161, [701, 701]]);
  m.joue(60);   // L relance : la session dit toujours 161 pour G, qui peut avoir rejoué ou non → « — »
  assert.deepEqual([seul(m), m.etat().joueurs.map((j) => j.reste)], [[null, 641], [701, 641]]);
  m.joue(100); assert.deepEqual(seul(m), [601, 641]);
  // En ligne, le reste du gagnant est déjà revenu au départ dans la session.
  const l = scoreur({ enLigne: true, id: PAIR }).suite(180, 180, 180, 180, [141, 3]); l.session.stats_j1 = { ...l.session.stats_j1, reste: 501 };
  assert.deepEqual([l.session.stats_j2.reste, seul(l)], [141, [501, 501]]);
  assert.deepEqual(seul(scoreur().suite(100, 180, 100, 180)), [301, 141]);   // 1re manche : aucun doute, tout s'affiche
});
test("filtres et tris, sans toucher à la liste reçue", () => {
  const l = [S("a", "1", "2", { score1: 2, joueur1_drix: 1500 }), S("b", "3", "4", { mode: "301", debut: T, score1: 1, score2: 1 }), S("c", "5", "6", { debut: T - 1 }), S("d", "7", "8", { en_ligne: true, debut: T - 2 })], copie = JSON.stringify(l);
  assert.deepEqual(["tous", "501", "301", "Cricket", undefined].map((m) => filtrer(l, m).length), [4, 3, 1, 0, 4]);
  assert.deepEqual(["recent", "serre", "drix"].map((t) => trier(l, t).map((s) => s.id).join("")), ["bcda", "bcda", "abcd"]);
  assert.equal(JSON.stringify(l), copie);
});

console.log("Partie coupée puis reprise au scoreur");
await test("le vrai score tout de suite, jamais « en attente » ; busts et volées d'avant comptés", () => {
  const st = (volees, pts, reste, busts = 0) => ({ moy: volees + busts ? Math.round((pts / (volees + busts)) * 10) / 10 : 0, volees, flech: (volees + busts) * 3, total_pts: pts, nb180: 0, reste, max_finish: 0, busts, reprise: true });
  const voir = (a, b, volees, scores = [0, 0]) => { const e = sain(etatDuMatch({ session: { id: "S1", mode: "501", format: "Bo3", joueur1_id: G, joueur2_id: L, joueur1_pseudo: "Gimli64", joueur2_pseudo: "Lukanini", debut: T, statut: "en_cours", score1: scores[0], score2: scores[1], stats_j1: a, stats_j2: b },
    volees: volees.map(([joueur_id, score, reste], i) => ({ id: i + 1, session_id: "S1", joueur_id, numero_volee: volees.slice(0, i + 1).filter((v) => v[0] === joueur_id).length, score, reste, date: T + i + 1 })), maintenant: T + 60000 })); return e; };
  const restes = (e) => [e.etape, ...e.joueurs.map((j) => j.reste)];
  assert.deepEqual(restes(voir(st(1, 100, 401), st(0, 0, 501), [])), ["en_cours", 401, 501], "une seule volée avant la coupure");
  assert.deepEqual(restes(voir(st(1, 180, 321), st(1, 60, 441), [])), ["en_cours", 321, 441]);
  assert.deepEqual(restes(voir(st(1, 100, 401), st(1, 60, 441), [[L, 60, 441]])), ["en_cours", 401, 441], "l'adversaire relance le premier");
  assert.deepEqual(restes(voir(st(4, 601, 401), st(4, 225, 456), [[L, 45, 456]], [1, 0])), ["en_cours", 401, 456], "à la deuxième manche");
  const b = voir(st(2, 360, 141, 1), st(3, 180, 321), []); assert.deepEqual([b.joueurs[0].stats.busts, b.joueurs[0].stats.volees, b.joueurs[0].stats.complet], [1, 3, false]);
});

console.log(`\n${n} tests réussis`);
