// ── CE QUE LE SCOREUR ÉCRIT À L'ÉCRAN (sans React) ─────────────────────────────
// Tout est relu dans l'état de la partie, rien n'est gardé à part : les phrases restent donc justes
// après une annulation, une correction ou une partie reprise.
import { derniereVolee } from "../regles.js";

// Les quatre raccourcis communs : même place pour tout le monde, sur un téléphone partagé.
export const COMMUNS = [60, 80, 100, 140];
// Les scores que CE joueur marque le plus (raccourcisScores.js), sans répéter les communs. Le 180 reste.
export const favorisDe = (rangee) => (rangee || []).filter((v) => !COMMUNS.includes(v));

// La dernière volée jouée, dite en entier. Un bust donne sa raison, et le reste retrouvé.
export const derniereDite = (historique, joueurs) => {
  const d = derniereVolee(historique, joueurs);
  if (!d || !d.bust) return d;
  const { score: reste, scorePrecedent: val } = joueurs[d.joueur];
  const cause = val == null ? "" : val === reste ? ` : ${val} sans finir sur un double` : val === reste - 1 ? ` : ${val} laissait 1` : ` : ${val} pour ${reste} restants`;
  return { ...d, raison: `Bust${cause}. Reste ${reste}.` };
};

// Entre deux manches : tant que personne n'a rejoué, on dit qui a gagné et qui commence.
export const entreDeuxManches = ({ joueurs, mancheStart, mancheEnCours, historique, actifIdx }) => {
  if (!mancheEnCours || joueurs.some((j, i) => j.flechettes !== (mancheStart?.flechettes?.[i] ?? j.flechettes))) return null;
  const d = derniereVolee(historique, joueurs);
  if (!d || d.bust) return null;
  const autre = joueurs.length === 2 ? joueurs[1 - d.joueur] : null;
  return { gagnant: d.nom, score: autre ? `${joueurs[d.joueur].manchesGagnees} – ${autre.manchesGagnees}` : null, suivant: joueurs[actifIdx].nom, manche: mancheEnCours + 1 };
};

// Passages au pas de tir d'un joueur dans la manche qui finit : ses volées et ses busts (un bust n'est pas dans `tours`).
// Écrit dans le détail de la manche, car une volée nulle ou un bust en 1 fléchette ne se retrouve pas en divisant par 3.
// Un brouillon d'avant la V6.3 ne dit pas combien de busts datent des manches d'avant : on ne dit rien plutôt qu'un faux nombre.
export const passagesDe = (j, i, depart, numManche = 0) =>
  (depart.busts || !numManche ? j.tours.length - (depart.nbtours[i] || 0) + (j.busts || 0) - (depart.busts?.[i] || 0) : undefined);

// Personne n'a lancé : on peut encore changer celui qui commence.
export const rienJoue = ({ joueurs, mancheEnCours, historique }) => mancheEnCours === 0 && !historique.length && joueurs.every((j) => !j.flechettes);
