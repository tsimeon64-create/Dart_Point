// ── CE QUE MONTRE L'ÉCRAN DE FIN : LES CHIFFRES DES DEUX JOUEURS ───────────────
// Fichier PUR. Le match vient de finir : on a toutes les volées (`joueurs`). Il a été relu dans la
// base : il ne reste que le détail des manches. Mêmes calculs que la fiche de stats (statsMatch.js).
import { calculerStatsMatch, statsDepuisManches } from "../statsMatch.js";
import { sansHomonymes } from "./calculs.js";

const total180 = (stats) => stats.reduce((n, s) => n + (s.p180 || 0), 0);
// Un fait vérifiable, ou rien : jamais d'avis sur le mental d'un joueur.
const faitDe = ({ scores, gagnantIdx: g, stats }) => {
  const n180 = total180(stats), perdues = Math.max(...scores.filter((_, i) => i !== g)), ecart = scores[g] - perdues;
  if (n180 > 0) return `${n180} × 180 dans ce match.`;
  if (scores[g] >= 2 && ecart === 1) return "Match très serré : tout s'est joué dans la dernière manche.";
  if (scores[g] >= 2 && perdues === 0) return "Aucune manche concédée.";
  return null;
};

// noms, scores, moyennes : dans l'ordre du moteur (0 = challenger). Rend les mêmes indices.
export const bilanMatch = ({ noms, joueurs = null, manches = [], gagnantIdx = 0, scores, moyennes = [], premierALaBulle = 0 }) => {
  const vus = joueurs || noms.map((nom, i) => ({ nom, manchesGagnees: scores[i] }));
  const net = vus.length === 2 ? sansHomonymes(vus, manches, gagnantIdx) : { joueurs: vus, manches };
  // Deux joueurs du même nom : le second devient « Alex (2) », sinon la fiche de stats les confondrait.
  const affiches = net.joueurs === vus ? noms : [noms[0], `${noms[1]} (2)`], de = (n) => (net.joueurs === vus || n == null ? n : affiches[Number(n)]);
  const detail = net.joueurs === vus ? manches : net.manches.map((m) => ({ ...m, winner: de(m.winner), loser: de(m.loser) }));
  const gens = net.joueurs.map((j, i) => ({ ...j, nom: affiches[i] }));
  const lues = joueurs ? calculerStatsMatch({ joueurs: gens, manches: detail, premierALaBulle }) : statsDepuisManches(detail, affiches);
  // Un vieux match sans détail garde au moins sa moyenne, rangée avec le duel.
  const stats = lues.map((s, i) => (s.moyenne > 0 ? s : { ...s, moyenne: Number(moyennes[i]) || null }));
  const derniere = manches[manches.length - 1], points = Number(derniere?.winner_finish) || joueurs?.[gagnantIdx]?.tours?.at(-1) || null;
  return {
    noms: affiches, manches: detail, stats, fait: faitDe({ scores, gagnantIdx, stats }),
    // « B » = le bull. Double inconnu : on ne le devine pas, on n'écrit que les points.
    sortie: points ? { points, double: derniere?.winner_dbl ?? null, derniere: scores.reduce((a, b) => a + b, 0) > 1 } : null,
  };
};

// Trois joueurs ou plus : le vainqueur d'abord, puis les manches gagnées, puis la moyenne.
export const classer = (stats, scores, gagnantIdx) => stats.map((_, i) => i).sort((a, b) =>
  ((b === gagnantIdx) - (a === gagnantIdx)) || ((scores[b] || 0) - (scores[a] || 0)) || ((stats[b].moyenne || 0) - (stats[a].moyenne || 0)));

// Peut-on encore contester ? Le perdant d'un match classé, 24 h, sauf s'il l'a déjà accepté.
export const contestable = ({ type, mode, date, conteste, duel = null }, maintenant = Date.now()) => type !== "amical" && String(mode).toLowerCase() !== "cricket"
  && !conteste && !!date && maintenant - date < 86400000 && !(duel?.valide_challenger && duel?.valide_defie);

// Une partie libre partagée au Comptoir : la carte que lit src/comptoir/modeles.js (format : partageComptoir.jsx).
export const cartePartie = ({ noms, joueurs, manches = [], gagnantIdx, premierALaBulle = 0, mode, aGagner = 1, doubleOut = true }) => {
  const scores = joueurs.map((j) => j.manchesGagnees || 0), stats = calculerStatsMatch({ joueurs, manches, premierALaBulle }), ordre = classer(stats, scores, gagnantIdx);
  const meilleure = Math.max(0, ...stats.map((s) => s.meilleureVolee)), n180 = total180(stats), finish = manches.reduce((m, x) => Math.max(m, x?.winner_finish || 0), 0);
  return {
    jeu: "x01", titre: String(mode || "501"), details: `Premier à ${aGagner} manche${aGagner > 1 ? "s" : ""} · ${doubleOut ? "Double out" : "Simple out"}`,
    classement: ordre.map((i) => ({
      nom: noms[i], score: scores[i], unite: `manche${scores[i] > 1 ? "s" : ""}`, gagnant: i === gagnantIdx,
      detail: `moy ${stats[i].moyenne.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} · ${stats[i].flechettes} fléch.`,
    })),
    faits: [meilleure > 0 && { label: "Meilleure volée", valeur: String(meilleure) }, n180 > 0 && { label: "180", valeur: `${n180}×` }, finish > 0 && { label: "Plus gros finish", valeur: String(finish) }].filter(Boolean),
    // À deux, la fiche de stats complète : premierALaBulle est un indice dans la liste passée, donc dans l'ordre du classement.
    ...(ordre.length === 2 && manches.length ? { manches, stats: calculerStatsMatch({ joueurs: ordre.map((i) => joueurs[i]), manches, premierALaBulle: Math.max(0, ordre.indexOf(premierALaBulle)) }) } : {}),
  };
};
