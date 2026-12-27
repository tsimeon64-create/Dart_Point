// ── LES GESTES DE L'ORGANISATEUR ──────────────────────────────────────────────
// Lancer les poules, lancer le tableau, revenir en arrière, rejouer. La base est passée en paramètre
// (essais sans réseau), et les écrans ne font qu'appeler ces fonctions puis montrer le résultat.
import { egalitesADepartager, rankGroup } from "../barrage.js";
import { dansTableau, estFini, lettre } from "./pilotage.js";
import { genBracketMatchs, genCode, genConsolanteMatchs, genPouleMatchs, melangerAleatoire, nextPow2, seedPoolAware } from "./regles.js";
import { enPoules, propagerByes, statsDepuisMatchs } from "./saisie.js";

const ZERO = { points: 0, victoires: 0, defaites: 0, manches_pour: 0, manches_contre: 0 };
export const nbPoulesDe = (joueurs) => Math.max(1, ...joueurs.map((j) => j.groupe || 1));
export const pouleDe = (joueurs, g) => joueurs.filter((j) => (j.groupe || 1) === g);
// Les compteurs « poules seules », recalculés depuis les matchs : ceux gardés en base comptent aussi le tableau.
export const avecStatsPoules = (joueurs, matchs) => { const st = statsDepuisMatchs(joueurs.map((j) => j.id), matchs, enPoules); return joueurs.map((j) => ({ ...j, ...st[j.id] })); };

// ── Lancer les poules ─────────────────────────────────────────────────────────
// { etat: "ok" (qualifGarde) | "deja" }. Une erreur remonte, et les inscriptions sont rouvertes si rien n'a été créé.
export const lancerPoules = async (db, { tournoi, joueurs, reglage }) => {
  const tid = tournoi.id, { nbPoules, manches = 2, nbCibles = 2, nbQualifies = 2, ciblesMode = "par_poule" } = reglage;
  // On ferme les inscriptions EN PREMIER : le tirage prend plusieurs secondes (une écriture par équipe), et
  // quelqu'un qui scannait le QR code pendant ce temps se retrouvait inscrit sans aucun match.
  const ferme = await db.modifierTournoi(tid, { statut: "poules" }, "statut=eq.attente");
  if (!ferme?.length) return { etat: "deja" };
  try {
    // Relecture : quelqu'un s'est peut-être inscrit une seconde avant la fermeture. Jamais de tirage sur une liste vide.
    const frais = await db.getJoueurs(tid).catch(() => null), inscrits = frais?.length >= 2 ? frais : joueurs;
    const nb = Math.max(1, Math.min(Math.round(nbPoules || 1), Math.floor(inscrits.length / 2))), melange = melangerAleatoire(inscrits);
    for (let i = 0; i < melange.length; i++) await db.updateJoueur(melange[i].id, { groupe: (i % nb) + 1, ordre: i });
    const places = await db.getJoueurs(tid);
    const nouveaux = Array.from({ length: nb }, (_, i) => genPouleMatchs(places.filter((j) => j.groupe === i + 1), i + 1, tid, manches)).flat();
    if (nouveaux.length) await db.addMatchs(nouveaux);
  } catch (e) {
    // La réponse a pu se perdre alors que les matchs sont bien créés : on regarde avant de rouvrir.
    const crees = await db.getMatchs(tid).then((l) => (l || []).some(enPoules), () => null);
    if (crees !== true) { if (crees === false) await db.updateTournoi(tid, { statut: "attente" }).catch(() => {}); throw e; }
  }
  // Colonnes facultatives, une par une : une colonne absente ferait échouer tout l'envoi.
  await db.updateTournoi(tid, { nb_cibles: nbCibles }).catch(() => {});
  await db.updateTournoi(tid, { cibles_mode: ciblesMode }).catch(() => {});
  // Le nombre de qualifiés, lui, doit être en base : sinon un autre téléphone repart sur 2.
  const qualifGarde = await db.updateTournoi(tid, { nb_qualifies: nbQualifies }).then(() => db.getTournoi(tid)).then((t) => t?.nb_qualifies === nbQualifies, () => false);
  return { etat: "ok", qualifGarde };
};

// ── Les égalités à départager ─────────────────────────────────────────────────
// Rend les barrages 701 encore à jouer ou à créer, poule par poule. Rien tant qu'une poule n'est pas finie.
export const egalites = ({ joueurs, matchs, nbQual }) => {
  const js = avecStatsPoules(joueurs, matchs), barrages = matchs.filter((m) => m.phase === "barrage"), total = matchs.filter(enPoules);
  if (!total.length || total.some((m) => !estFini(m))) return { reste: [], aCreer: [] };
  const reste = [];
  for (let g = 1; g <= nbPoulesDe(js); g++) { const l = pouleDe(js, g); if (l.length > 1) egalitesADepartager(l, barrages, nbQual, matchs).forEach(({ a, b, round }) => reste.push({ a: a.id, b: b.id, groupe: g, round: round || 0 })); }
  const existe = (p) => barrages.some((m) => (m.round_bracket || 0) === p.round && ((m.joueur1_id === p.a && m.joueur2_id === p.b) || (m.joueur1_id === p.b && m.joueur2_id === p.a)));
  return { reste, aCreer: reste.filter((p) => !existe(p)) };
};
export const creerBarrages = async (db, { tournoi, nbQual }) => {
  // Relu juste avant : deux téléphones qui appuient ensemble ne créent pas le même barrage deux fois.
  const [joueurs, matchs] = await Promise.all([db.getJoueurs(tournoi.id), db.getMatchs(tournoi.id)]), { aCreer } = egalites({ joueurs, matchs, nbQual });
  if (!aCreer.length) return 0;
  // Le numéro ne sert qu'à l'ordre d'affichage : on continue après le plus grand déjà utilisé.
  const base = Math.max(8999, ...matchs.filter((m) => m.phase === "barrage").map((m) => m.position_bracket || 0)) + 1;
  await db.addMatchs(aCreer.map((p, i) => ({ tournoi_id: tournoi.id, joueur1_id: p.a, joueur2_id: p.b, score1: 0, score2: 0, gagnant_id: null, phase: "barrage", groupe: p.groupe, statut: "en_attente", round_bracket: p.round, position_bracket: base + i, manches_max: 1 })));
  return aCreer.length;
};

// ── Le tableau ────────────────────────────────────────────────────────────────
// Qui est qualifié, qui est repêché, dans l'ordre des poules. Sert à l'aperçu ET au lancement.
export const qualifier = ({ joueurs, matchs, nbQual, nbConso = 2 }) => {
  const js = avecStatsPoules(joueurs, matchs), barrages = matchs.filter((m) => m.phase === "barrage"), tete = [], conso = [];
  for (let g = 1; g <= nbPoulesDe(js); g++) {
    const l = rankGroup(pouleDe(js, g), barrages, matchs);
    l.slice(0, nbQual).forEach((j, i) => tete.push({ ...j, poolRank: i + 1 }));
    l.slice(nbQual, nbQual + nbConso).forEach((j, i) => conso.push({ ...j, consoRank: nbQual + i + 1 }));
  }
  return { tete, conso: conso.sort((a, b) => a.consoRank - b.consoRank || b.victoires - a.victoires || (b.manches_pour - b.manches_contre) - (a.manches_pour - a.manches_contre)) };
};
// Jamais plus petit que le nombre de qualifiés (on en perdrait), jamais plus du double (des cases vides des deux côtés).
export const tailleTableau = (voulue, qualifies) => { const mini = nextPow2(Math.max(2, qualifies)); return !voulue || voulue < qualifies || qualifies < voulue / 2 ? mini : voulue; };
export const croisements = ({ joueurs, matchs, nbQual, taille }) => {
  const flat = seedPoolAware(qualifier({ joueurs, matchs, nbQual }).tete, taille), paires = [];
  for (let i = 0; i < flat.length; i += 2) paires.push([flat[i] || null, flat[i + 1] || null]);
  return paires;
};
export const lancerTableau = async (db, { tournoi, nbQual, reglage }) => {
  const tid = tournoi.id, { bracketSize, manchesMap = {}, consolante = false, petiteFinale = false, nbConso = 2 } = reglage;
  const [t, joueurs, avant] = await Promise.all([db.getTournoi(tid), db.getJoueurs(tid), db.getMatchs(tid)]);
  if (t?.statut !== "poules") return { etat: "deja" };
  // Restes d'un lancement coupé en route : un tableau sans tournoi en phase finale n'a jamais été joué.
  if (avant.some(dansTableau)) await db.deleteMatchsTableau(tid);
  const matchs = avant.filter((m) => !dansTableau(m));
  if (matchs.some((m) => enPoules(m) && !estFini(m))) return { etat: "poules" };
  const { reste } = egalites({ joueurs, matchs, nbQual });
  if (reste.length) return { etat: "barrages", nombre: reste.length, poules: [...new Set(reste.map((r) => lettre(r.groupe)))] };
  const { tete, conso } = qualifier({ joueurs, matchs, nbQual, nbConso });
  const nouveaux = genBracketMatchs(seedPoolAware(tete, tailleTableau(bracketSize, tete.length)), tid, manchesMap, { consolante, petiteFinale });
  if (consolante && conso.length >= 2) nouveaux.push(...genConsolanteMatchs(conso, tid, manchesMap.consolante || 2));
  if (nouveaux.length) await db.addMatchs(nouveaux);
  await propagerByes(db, tid);   // un exempt a déjà gagné : sans ça, son adversaire du tour suivant n'arrive jamais
  await db.updateTournoi(tid, { statut: "eliminatoires" });
  return { etat: "ok" };
};

// ── Revenir en arrière ────────────────────────────────────────────────────────
export const revenirInscriptions = async (db, { tournoi }) => {
  await db.deleteMatchs(tournoi.id);
  await Promise.all((await db.getJoueurs(tournoi.id)).map((j) => db.updateJoueur(j.id, { groupe: 0, ordre: 0, ...ZERO })));
  await db.updateTournoi(tournoi.id, { statut: "attente" });
};
export const revenirPoules = async (db, { tournoi }) => {
  await db.deleteMatchsTableau(tournoi.id);
  const [joueurs, matchs] = await Promise.all([db.getJoueurs(tournoi.id), db.getMatchs(tournoi.id)]), st = statsDepuisMatchs(joueurs.map((j) => j.id), matchs, enPoules);
  await Promise.all(joueurs.map((j) => db.updateJoueur(j.id, st[j.id])));
  await db.updateTournoi(tournoi.id, { statut: "poules" });
};

// ── Rejouer avec les mêmes équipes ────────────────────────────────────────────
// « Soirée (replay) » était en anglais, et s'allongeait à chaque fois.
export const nomRevanche = (nom) => {
  const m = String(nom).match(/^(.*?)((?:\s*\((?:replay|revanche(?: \d+)?)\))+)$/); if (!m) return `${nom} (revanche)`;
  const n = [...m[2].matchAll(/replay|revanche(?: (\d+))?/g)].reduce((s, x) => s + Number(x[1] || 1), 0);
  return `${m[1]} (revanche ${n + 1})`;
};
export const rejouer = async (db, { tournoi, joueurs, photos = {}, auteur = null }) => {
  const base = { nom: nomRevanche(tournoi.nom), createur_id: auteur?.id || tournoi.createur_id, createur_pseudo: auteur?.pseudo || tournoi.createur_pseudo, mode: tournoi.mode, statut: "attente", code: genCode(), date: new Date().toISOString() };
  const extra = { ...(tournoi.format && { format: tournoi.format }), ...(tournoi.nb_cibles > 0 && { nb_cibles: tournoi.nb_cibles }) };
  const nt = await db.createTournoi({ ...base, ...extra }).catch((e) => { if (!e?.status) throw e; return db.createTournoi(base); });
  if (!nt) throw new Error("Création échouée");
  const seul = (j, i) => ({ tournoi_id: nt.id, nom: j.nom, joueur_id: j.joueur_id ?? null, groupe: 1, ordre: i, ...ZERO });
  await Promise.all(joueurs.map(async (j, i) => {
    const b = seul(j, i), m = j.membres ? { ...b, membres: j.membres } : b;
    for (const essai of [photos[j.id] && { ...m, photo: photos[j.id] }, m, b].filter(Boolean)) { try { return await db.addJoueur(essai); } catch (e) { if (!e?.status) throw e; } }
    return null;
  }));
  return nt;
};
