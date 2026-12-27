// ── ENREGISTRER UN SCORE ──────────────────────────────────────────────────────
// Un seul chemin pour la fenêtre « Saisir le score » ET pour le scoreur (avant : deux copies du même
// code, qui avaient déjà divergé). La base est passée en paramètre, pour pouvoir tout essayer sans réseau.
//
// Les trois règles :
//   1) on relit TOUJOURS le match juste avant d'écrire, et on n'écrase jamais un résultat que l'écran
//      n'avait pas montré : dans ce cas on rend « conflit », et c'est la personne qui décide ;
//   2) chaque étape peut être rejouée sans rien compter deux fois. Après une coupure, réessayer
//      termine le travail (points, case suivante) au lieu de le recommencer ;
//   3) les points se déduisent des matchs, jamais d'un « ancienne valeur + 2 ».
import { rankGroup } from "../barrage.js";
import { deNom } from "./comptes.js";
import { ciblesAvancement } from "./regles.js";
import { caseVide, dansTableau, estFini, lettre, nomDuMatch, seJoue, vraiMatch } from "./pilotage.js";

const autreDe = (m, id) => (m.joueur1_id === id ? m.joueur2_id : m.joueur1_id);
export const gagnantDe = (m, s1, s2) => (s1 > s2 ? m.joueur1_id : m.joueur2_id);
// Un seul vainqueur, qui atteint pile le nombre de manches demandé.
export const scoreValide = (s1, s2, max) => Number.isInteger(s1) && Number.isInteger(s2) && Math.max(s1, s2) === max && Math.min(s1, s2) >= 0 && Math.min(s1, s2) < max;
// Tous les résultats possibles, du plus net au plus serré, puis l'inverse : 2-0, 2-1, 1-2, 0-2.
export const scoresPossibles = (max) => [...Array.from({ length: max }, (_, k) => [max, k]), ...Array.from({ length: max }, (_, k) => [max - 1 - k, max])];

// Les compteurs d'une équipe, recalculés depuis ses matchs. Barème du mode, inchangé :
// poule : victoire 2, défaite 0 ; tableau, petite finale et consolante : victoire 2, défaite 1 si au
// moins une manche est gagnée ; barrage 701 : rien, il ne sert qu'à départager.
export const statsDepuisMatchs = (ids, matchs, garder = () => true) => {
  const st = Object.fromEntries(ids.map((id) => [id, { victoires: 0, defaites: 0, points: 0, manches_pour: 0, manches_contre: 0 }]));
  matchs.filter((m) => m.phase !== "barrage" && estFini(m) && m.gagnant_id && garder(m)).forEach((m) => {
    [[m.joueur1_id, m.score1 || 0, m.score2 || 0], [m.joueur2_id, m.score2 || 0, m.score1 || 0]].forEach(([id, pour, contre]) => {
      const s = st[id]; if (!s) return;
      s.manches_pour += pour; s.manches_contre += contre;
      if (m.gagnant_id === id) { s.victoires++; s.points += 2; } else { s.defaites++; if (dansTableau(m) && pour > 0) s.points += 1; }
    });
  });
  return st;
};
export const enPoules = (m) => m.phase === "poules";

// ── CE QUE LE SCORE VA CHANGER ────────────────────────────────────────────────
// Montré AVANT une correction. `bloque` : la correction est refusée, avec la raison.
export const consequences = ({ match, score1, score2, matchs, joueurs, nbQual = 2, live = null }) => {
  const nom = (id) => joueurs.find((j) => j.id === id)?.nom || "?", max = match.manches_max || 2;
  if (match.statut !== "termine" || !scoreValide(score1, score2, max)) return { lignes: [], bloque: null, change: false };
  const gagnant = gagnantDe(match, score1, score2), inverse = gagnant !== match.gagnant_id;
  if (score1 === match.score1 && score2 === match.score2 && !inverse) return { lignes: [], bloque: null, change: false };
  const lignes = [], corriges = matchs.map((m) => (m.id === match.id ? { ...m, score1, score2, gagnant_id: gagnant } : m));
  if (match.phase === "poules") {
    const g = match.groupe, equipe = joueurs.filter((j) => j.groupe === g), ids = equipe.map((j) => j.id);
    const premiers = (liste) => { const st = statsDepuisMatchs(ids, liste, enPoules); return rankGroup(equipe.map((j) => ({ ...j, ...st[j.id] })), liste.filter((m) => m.phase === "barrage" && m.groupe === g), liste).slice(0, nbQual).map((j) => j.nom); };
    const avant = premiers(matchs), apres = premiers(corriges);
    lignes.push(inverse ? `Le vainqueur change : ${nom(gagnant)} à la place ${deNom(nom(match.gagnant_id))}.` : "Le vainqueur ne change pas.");
    lignes.push(`Le classement de la poule ${lettre(g)} est recalculé${avant.join() !== apres.join() ? ` : ${apres.join(" puis ")} en tête, au lieu de ${avant.join(" puis ")}` : ", sans changer les places qualificatives"}.`);
    const barrages = matchs.filter((m) => m.phase === "barrage" && m.groupe === g).length;
    if (barrages) lignes.push(`Le${barrages > 1 ? "s" : ""} barrage${barrages > 1 ? "s" : ""} 701 de cette poule ${barrages > 1 ? "sont gardés" : "est gardé"} : vérifie qu'${barrages > 1 ? "ils servent" : "il sert"} encore.`);
    return { lignes, bloque: null, change: true };
  }
  if (match.phase === "barrage") return { lignes: [inverse ? `Le départage change : ${nom(gagnant)} passe devant ${nom(match.gagnant_id)}.` : "Le départage ne change pas."], bloque: null, change: true };
  if (!inverse) return { lignes: ["Le vainqueur ne change pas : le tableau reste le même.", "Les points des deux côtés sont recalculés."], bloque: null, change: true };
  const suites = ciblesAvancement(match, gagnant, matchs).filter((c) => c.target);
  const joue = suites.find((c) => c.target.statut === "termine");
  if (joue) return { lignes: [], change: true, bloque: `${nomDuMatch(joue.target, matchs)} a déjà été jouée avec ce résultat. Tu peux corriger le score, mais pas changer le vainqueur. Pour refaire le tableau, l'organisateur peut revenir aux poules : les matchs du tableau seront alors à rejouer.` };
  const direct = suites.find((c) => vraiMatch(c.target) && seJoue(c.target, live));
  if (direct) return { lignes: [], change: true, bloque: `${nomDuMatch(direct.target, matchs)} se joue en ce moment avec ce résultat. Attends la fin, ou arrête ce match d'abord.` };
  lignes.push(`Le vainqueur change : ${nom(gagnant)} à la place ${deNom(nom(match.gagnant_id))}.`);
  suites.forEach((c) => lignes.push(`${nomDuMatch(c.target, matchs)} : ${nom(c.val)} remplace ${nom(autreDe(match, c.val))}.`));
  lignes.push("Les points des deux côtés sont recalculés.");
  return { lignes, bloque: null, change: true };
};

// ── AVANCER DANS LE TABLEAU ───────────────────────────────────────────────────
// Écrit une équipe dans une case, puis regarde ce que la base contient VRAIMENT : si l'autre case a été
// remplie entre-temps par un autre téléphone, le match devient jouable (avant, il pouvait rester bloqué).
const placer = async (db, c) => {
  if (!c.target || c.val == null) return;
  const autre = c.slotJ1 ? c.target.joueur2_id : c.target.joueur1_id;
  const lignes = await db.modifierMatch(c.target.id, { ...(c.slotJ1 ? { joueur1_id: c.val } : { joueur2_id: c.val }), statut: autre ? "en_attente" : "attente_avancement" }, "statut=neq.termine");
  const vu = lignes?.[0];
  if (vu && vraiMatch(vu) && vu.statut !== "en_attente") await db.modifierMatch(vu.id, { statut: "en_attente" }, "statut=eq.attente_avancement");
};
export const avancer = async (db, match, gagnant, matchs) => { for (const c of ciblesAvancement(match, gagnant, matchs)) await placer(db, c); };

// Fait avancer tous les exempts, jusqu'à ce qu'il n'en reste plus. Relit les matchs à chaque étape ;
// peut être relancé sans risque (au lancement, et en réparation à l'ouverture).
export const propagerByes = async (db, tournoiId) => {
  for (let tour = 0; tour < 64; tour++) {
    const matchs = (await db.getMatchs(tournoiId)) || [];
    let m = matchs.find((x) => String(x.statut || "").startsWith("bye") && x.gagnant_id), gagnant = m?.gagnant_id;
    // Vieilles consolantes : une case seule, sans second match pour la remplir un jour.
    if (!m) {
      m = matchs.find((x) => x.phase === "consolante" && x.statut !== "termine" && (x.round_bracket || 0) > 1 && !vraiMatch(x) && (x.joueur1_id || x.joueur2_id)
        && matchs.filter((y) => y.phase === "consolante" && y.round_bracket === x.round_bracket - 1 && Math.floor((y.position_bracket || 0) / 2) === x.position_bracket).length < 2);
      gagnant = m && (m.joueur1_id || m.joueur2_id);
    }
    if (!m || !gagnant) return;
    await avancer(db, m, gagnant, matchs);
    await db.updateMatch(m.id, { statut: "termine", gagnant_id: gagnant });
  }
};

// ── ENREGISTRER ───────────────────────────────────────────────────────────────
// `match` = tel qu'on l'a affiché (`vu` si on accepte de remplacer ce qu'un autre téléphone a écrit).
// Rend { etat } : "ok" (avec `deja` si le même score y était), "conflit" (avec le match actuel),
// "bloque" (la suite est jouée), "change" (les équipes du match ont changé), "annule" (match supprimé).
// Une coupure réseau remonte en erreur : la saisie reste à l'écran, et réessayer reprend où ça s'est arrêté.
const memeScore = (m, s1, s2, g) => m.score1 === s1 && m.score2 === s2 && m.gagnant_id === g;
export const enregistrerScore = async (db, { match, score1, score2, vu = match, extra = null }) => {
  const id = match.id, tid = match.tournoi_id;
  let matchs = await db.getMatchs(tid), m = matchs.find((x) => x.id === id);
  if (!m) return { etat: "annule" };
  if (m.joueur1_id !== match.joueur1_id || m.joueur2_id !== match.joueur2_id) return { etat: "change", match: m };
  const gagnant = gagnantDe(m, score1, score2), fini = m.statut === "termine", tableau = dansTableau(m) && (m.round_bracket || 0) > 0;
  const deja = fini && memeScore(m, score1, score2, gagnant);
  let suites = [];
  if (!deja) {
    if (fini && !(vu.statut === "termine" && memeScore(m, vu.score1, vu.score2, vu.gagnant_id))) return { etat: "conflit", match: m };
    if (fini && tableau && m.gagnant_id !== gagnant) {
      suites = ciblesAvancement(m, gagnant, matchs).filter((c) => c.target);
      if (suites.some((c) => c.target.statut === "termine")) return { etat: "bloque", match: m };
    }
    // Écriture conditionnelle : elle n'aboutit que si le match est encore dans l'état qu'on vient de lire.
    // Une correction garde la date de fin d'origine : elle ne change pas qui se repose depuis longtemps.
    const garde = fini ? `statut=eq.termine&score1=eq.${m.score1}&score2=eq.${m.score2}&gagnant_id=eq.${m.gagnant_id}` : "statut=neq.termine";
    const ecrit = await db.modifierMatch(id, { score1, score2, gagnant_id: gagnant, statut: "termine", ...(fini ? {} : { date_fin: new Date().toISOString() }) }, garde);
    if (!ecrit?.length) {
      const relu = (await db.getMatchs(tid)).find((x) => x.id === id);
      if (!relu) return { etat: "annule" };
      if (!memeScore(relu, score1, score2, gagnant) || relu.statut !== "termine") return { etat: "conflit", match: relu };
    }
  }
  // Moyennes et manches détaillées (scoreur seulement) : à part, car une colonne absente ferait échouer tout l'envoi.
  if (extra && Object.keys(extra).length) db.updateMatch(id, extra).catch(() => {});

  // La suite se déduit de ce que la base contient maintenant : la rejouer ne compte rien deux fois.
  matchs = await db.getMatchs(tid); m = matchs.find((x) => x.id === id) || m;
  let tableauLance = false;
  if (m.phase === "poules") {
    // Une fois le tableau lancé, un recalcul « poules seules » effacerait les victoires du tableau.
    tableauLance = matchs.some((x) => dansTableau(x)) || ["eliminatoires", "termine"].includes((await db.getTournoi(tid).catch(() => null))?.statut);
    if (!tableauLance) {
      const joueurs = await db.getJoueurs(tid), st = statsDepuisMatchs(joueurs.map((j) => j.id), matchs, enPoules);
      await Promise.all(joueurs.map((j) => db.updateJoueur(j.id, st[j.id])));
    }
  } else if (m.phase !== "barrage") {
    // Les deux équipes du match seulement : deux matchs enregistrés en même temps ne se gênent pas.
    const ids = [m.joueur1_id, m.joueur2_id], st = statsDepuisMatchs(ids, matchs);
    await Promise.all(ids.map((x) => db.updateJoueur(x, st[x])));
  }
  if (tableau) {
    // Première saisie, inversion ou réparation après une coupure : même geste. On ne touche qu'aux cases qui
    // ne portent pas encore la bonne équipe, et jamais à un match déjà joué.
    const attendues = ciblesAvancement(m, gagnant, matchs).filter((c) => c.target && c.target.statut !== "termine" && (c.slotJ1 ? c.target.joueur1_id : c.target.joueur2_id) !== c.val);
    for (const c of attendues) await placer(db, c);
    if (attendues.length && m.phase === "consolante") await propagerByes(db, tid);
  }
  return { etat: "ok", deja, tableauLance, match: m };
};

// Sans réponse au bout de 15 s (réseau du club), on rend la main : la saisie est gardée, et le prochain
// essai regardera d'abord si le premier envoi est finalement arrivé.
export const avecDelai = (promesse, ms = 15000) => { let t; return Promise.race([promesse, new Promise((_, ko) => { t = setTimeout(() => ko(new Error("delai")), ms); })]).finally(() => clearTimeout(t)); };
export const direSuite = (match, matchs, nom) => (dansTableau(match) && match.phase !== "finale" && match.phase !== "petite_finale" ? ciblesAvancement(match, match.gagnant_id, matchs).filter((c) => c.target).map((c) => `${nom(c.val)} : ${nomDuMatch(c.target, matchs).toLowerCase()}${vraiMatch(c.target) ? "" : `, contre ${caseVide(c.target, c.slotJ1 ? 2 : 1, matchs, nom).toLowerCase()}`}`) : []);
