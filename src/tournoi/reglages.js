// ── LES RÉGLAGES D'UN TOURNOI ─────────────────────────────────────────────────
// Ce que l'assistant affiche et ce qu'il lance sortent des mêmes fonctions : l'écran ne peut pas promettre
// autre chose que ce qui sera créé. Les calculs de base restent dans src/tournoiConfig.js.
import { calculatePoolMatchCount, calculateQualifiedCount, computeConsolationCount, consolationByeCount, estimateBracketDuration, getNextBracketSize, recommanderQualifies, resoudrePoules, roundsForBracket } from "../tournoiConfig.js";
import { pluriel } from "./comptes.js";

// Durée moyenne d'un match à élimination par manches entre amis, mesurée sur les vrais tournois.
export const MINUTES = 25;
export const MANCHES = { seizieme: 2, huitieme: 2, quart: 2, demi: 3, finale: 5, petite_finale: 2, consolante: 2 };
const DU = { seizieme: "les 16es de finale", huitieme: "les 8es de finale", quart: "les quarts de finale", demi: "les demi-finales", finale: "la finale" };
const EN = { seizieme: "en 16es de finale", huitieme: "en 8es de finale", quart: "en quarts de finale", demi: "en demi-finales", finale: "en finale" };
export const COURT = { seizieme: "16es", huitieme: "8es", quart: "Quarts", demi: "Demies", finale: "Finale" };
export const departEn = (taille) => EN[roundsForBracket(taille)[0]] || "au 1er tour";

// Un exempt, c'est du jargon : on dit de quoi il est dispensé.
export const direExempts = (nb, taille, unite) => {
  const tours = roundsForBracket(Math.max(2, taille)), memeNom = tours[1] && tours[0] === tours[1];   // tableau de 64 : deux tours nommés « 16es »
  const premier = memeNom ? "le 1er tour" : DU[tours[0]], suivant = memeNom ? "au 2e tour" : EN[tours[1]];
  if (!nb) return `Tout le monde joue ${premier} du tableau.`;
  return `${pluriel(nb, unite)} ${nb > 1 ? "ne jouent" : "ne joue"} pas ${premier} et ${nb > 1 ? "passent" : "passe"} directement ${suivant || "au bout"}, faute d'adversaire.`;
};
// Une poule reste sur sa cible du début à la fin : la soirée finit quand la cible la plus chargée a fini.
export const dureePoules = (groupes, cibles) => {
  const charge = new Array(Math.max(1, Math.min(cibles, groupes.length))).fill(0);
  groupes.map((n) => (n * (n - 1)) / 2).sort((a, b) => b - a).forEach((m) => { charge[charge.indexOf(Math.min(...charge))] += m; });
  return Math.max(...charge) * MINUTES;
};

export const reglagePoules = (config, inscrits) => {
  const r = resoudrePoules(config, inscrits), { groups: groupes } = r, manches = config.manches || 2, cibles = config.availableTargets || 2;
  const qualifies = calculateQualifiedCount(groupes, r.qualifiersPerPool), taille = getNextBracketSize(qualifies), conso = computeConsolationCount(groupes, r.qualifiersPerPool, 2);
  const petites = groupes.length ? Math.min(...groupes) : 0, grandes = groupes.length ? Math.max(...groupes) : 0;
  return {
    nbPoules: r.poolCount, groupes, min: Math.max(1, r.min), max: Math.max(1, r.max), conseil: r.recommended?.poolCount || null, plusPetite: petites, inegales: petites !== grandes,
    titre: petites === grandes ? `${pluriel(groupes.length, "poule")} de ${petites}` : `${pluriel(groupes.length, "poule")} de ${petites} à ${grandes}`,
    parPoule: r.qualifiersPerPool, voulu: r.qualifiersPerPoolVoulu, qualifies, taille, exempts: taille - qualifies, conseilQualifies: recommanderQualifies(groupes), manches, cibles,
    matchs: calculatePoolMatchCount(groupes), garantis: Math.max(0, petites - 1), duree: dureePoules(groupes, cibles), dePoules2: groupes.filter((g) => g < 3).length,
    // Le tableau se règle après les poules : on annonce sa durée avec les réglages proposés, en le disant.
    suite: { duree: estimateBracketDuration({ qualifiedCount: qualifies, bracketSize: taille, availableTargets: cibles, manchesMap: MANCHES, averageMatchDuration: MINUTES, petiteFinale: taille >= 4, consolante: conso >= 2, consolationTeams: conso }), petiteFinale: taille >= 4, consolante: conso >= 2 },
    valide: inscrits >= 2 && groupes.length > 0 && petites >= 2 && r.qualifiersPerPool < petites,
  };
};
export const consequence = (groupes, q) => { const n = calculateQualifiedCount(groupes, q), taille = getNextBracketSize(n); return { qualifies: n, taille, exempts: taille - n }; };

export const reglageTableau = (config, { qualifies, parPoule, groupes, cibles }) => {
  const mini = getNextBracketSize(qualifies), tailles = qualifies >= mini ? [mini, mini * 2] : [mini];   // doubler créerait des cases vides des deux côtés
  const taille = tailles.includes(config.bracketSize) ? config.bracketSize : mini, nbConso = config.nbConso || 2, repeches = computeConsolationCount(groupes, parPoule, nbConso);
  // Il faut deux vrais perdants en demie : un exempt en demi-finale, et la petite finale n'a plus d'affiche (genBracketMatchs ne la crée pas).
  const petitePossible = taille > 4 || (taille === 4 && qualifies === 4);
  const petiteFinale = config.petiteFinale !== false && petitePossible, consolante = config.consolante !== false && repeches >= 2, manchesMap = { ...MANCHES, ...config.manchesMap }, nbCibles = config.finalTargets || cibles;
  const tours = [...new Set(roundsForBracket(taille)), ...(petiteFinale ? ["petite_finale"] : []), ...(consolante ? ["consolante"] : [])];
  return {
    qualifies, taille, tailles, exempts: taille - qualifies, petitePossible, petiteFinale, consoPossible: repeches >= 2, consolante, nbConso, repeches, exemptsConso: consolationByeCount(repeches), manchesMap, cibles: nbCibles, tours,
    matchs: Math.max(0, qualifies - 1) + (petiteFinale ? 1 : 0) + (consolante ? repeches - 1 : 0), valide: qualifies >= 2,
    duree: estimateBracketDuration({ qualifiedCount: qualifies, bracketSize: taille, availableTargets: nbCibles, manchesMap, averageMatchDuration: MINUTES, petiteFinale, consolante, consolationTeams: repeches }),
  };
};
export { computeConsolationCount };
