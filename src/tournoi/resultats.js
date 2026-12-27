// ── LE PALMARÈS ───────────────────────────────────────────────────────────────
// D'abord le résultat sportif (qui a gagné quoi), ensuite les points. Tout vient des matchs :
// une place qui n'a pas été jouée n'est pas inventée.
import { rankGroup } from "../barrage.js";
import { dansTableau, estFini, estJouable, vraiMatch } from "./pilotage.js";
import { enPoules, statsDepuisMatchs } from "./saisie.js";

const autreDe = (m, id) => (m.joueur1_id === id ? m.joueur2_id : m.joueur1_id);
// Le score vu par une équipe : « 5 – 3 » pour le vainqueur, quel que soit son côté dans le tableau.
export const scoreVu = (m, id) => (m.joueur1_id === id ? [m.score1 || 0, m.score2 || 0] : [m.score2 || 0, m.score1 || 0]);
const duel = (m, eq) => (m && estFini(m) && m.gagnant_id ? { match: m, gagnant: eq(m.gagnant_id), perdant: eq(autreDe(m, m.gagnant_id)), score: scoreVu(m, m.gagnant_id) } : null);

// Le détail des points d'une équipe, ligne par ligne. Barème réel du mode, rien d'autre.
export const detailPoints = (id, matchs) => {
  const pris = matchs.filter((m) => estFini(m) && m.gagnant_id && (m.joueur1_id === id || m.joueur2_id === id) && m.phase !== "barrage");
  const poules = pris.filter(enPoules), tableau = pris.filter(dansTableau), v = (l) => l.filter((m) => m.gagnant_id === id).length;
  const accroches = tableau.filter((m) => m.gagnant_id !== id && scoreVu(m, id)[0] > 0).length;
  const lignes = [["Victoires en poule", v(poules), 2], ["Victoires dans le tableau", v(tableau), 2], ["Défaites du tableau avec au moins une manche", accroches, 1]]
    .filter(([, n]) => n > 0).map(([titre, n, vaut]) => ({ titre, n, vaut, total: n * vaut }));
  return { lignes, total: lignes.reduce((s, l) => s + l.total, 0) };
};
export const BAREME = [["Victoire, en poule ou dans le tableau", "+2"], ["Défaite dans le tableau, avec au moins une manche gagnée", "+1"], ["Défaite en poule, ou sans gagner une manche", "0"], ["Barrage 701", "0, il sert seulement à départager"]];

// `stats` = moyennes du scoreur ({ [id]: { moy, … } }) ou null. Un score saisi à la main n'a pas de moyenne.
export const palmares = ({ joueurs, matchs, stats = null }) => {
  const eq = (id) => joueurs.find((j) => j.id === id) || null;
  const finale = duel(matchs.find((m) => m.phase === "finale"), eq), petite = duel(matchs.find((m) => m.phase === "petite_finale"), eq);
  const petitePrevue = matchs.some((m) => m.phase === "petite_finale");
  const demis = matchs.filter((m) => m.phase === "demi").map((m) => duel(m, eq)).filter(Boolean);
  const conso = matchs.filter((m) => m.phase === "consolante"), dernierTour = conso.length ? Math.max(...conso.map((m) => m.round_bracket || 0)) : 0;
  const consolante = duel(conso.find((m) => m.round_bracket === dernierTour), eq);
  const joues = matchs.filter((m) => estFini(m) && m.gagnant_id);

  const recalcul = statsDepuisMatchs(joueurs.map((j) => j.id), matchs), classement = rankGroup(joueurs, [], matchs).map((j) => {
    const d = detailPoints(j.id, matchs);
    // Vieux tournois : si les points gardés ne sont pas ceux du barème d'aujourd'hui, on montre les points gardés, sans détail.
    return { equipe: j, points: j.points || 0, victoires: j.victoires || 0, defaites: j.defaites || 0, detail: d.total === (j.points || 0) ? d.lignes : null, moyenne: stats?.[j.id]?.moy > 0 ? stats[j.id].moy : null };
  });

  const avecMoyenne = joueurs.filter((j) => stats?.[j.id]?.moy > 0);
  const mvp = avecMoyenne.length ? [...avecMoyenne].sort((a, b) => stats[b.id].moy - stats[a.id].moy || (b.victoires || 0) - (a.victoires || 0))[0] : [...joueurs].sort((a, b) => (b.victoires || 0) - (a.victoires || 0))[0];
  const auScoreur = joues.filter((m) => m.moy_j1 != null || m.moy_j2 != null).length;
  let choix = null;
  if (mvp && (mvp.victoires || 0) > 0) {
    const s = avecMoyenne.length ? stats[mvp.id] : null, v = mvp.victoires, egales = joueurs.filter((j) => (j.victoires || 0) === v && j.id !== mvp.id);
    choix = {
      equipe: mvp, victoires: v, moyenne: s ? s.moy : null, meilleure: s?.best > 0 ? s.best : null, finish: s?.finish > 0 ? s.finish : null, nb180: s?.nb180 || 0,
      pourquoi: s ? `La meilleure moyenne du tournoi : ${s.moy.toFixed(1).replace(".", ",")}${auScoreur && auScoreur < joues.length ? `, sur les matchs joués au scoreur (${auScoreur} sur ${joues.length})` : ", calculée au scoreur"}.`
        : `Le plus de victoires : ${v}${egales.length ? `, à égalité avec ${egales.map((j) => j.nom).join(" et ")}` : ""}. Aucun match n'a de moyenne : les scores ont été saisis à la main.`,
    };
  }
  const restants = matchs.filter((m) => m.statut !== "termine" && m.statut !== "vide" && !String(m.statut || "").startsWith("bye"));
  return {
    champion: finale?.gagnant || null, finaliste: finale?.perdant || null, finale,
    troisieme: petite?.gagnant || null, quatrieme: petite?.perdant || null, petite,
    // Sans petite finale jouée, il n'y a pas de troisième : les deux perdants des demies sont ex æquo.
    demiFinalistes: !petite && demis.length === 2 ? demis.map((d) => d.perdant).filter(Boolean) : [], petitePrevue,
    consolante, consolantePrevue: conso.length > 0, mvp: choix, classement, recalcul, joues: joues.length, restants, auScoreur,
  };
};
// Le texte à partager : ce qui a été joué, sans lien inventé ni place non disputée.
export const texteResultats = (tournoi, p) => [
  `Tournoi « ${tournoi.nom} »`,
  p.champion && `Champions : ${p.champion.nom}${p.finale ? ` (${p.finale.score.join(" - ")} face à ${p.finaliste?.nom || "?"})` : ""}`,
  p.finaliste && `Finalistes : ${p.finaliste.nom}`,
  p.troisieme && `Troisièmes : ${p.troisieme.nom}`,
  p.demiFinalistes.length === 2 && `Demi-finalistes : ${p.demiFinalistes.map((j) => j.nom).join(" et ")}`,
  p.consolante && `Consolante : ${p.consolante.gagnant?.nom}`,
  p.mvp && `MVP : ${p.mvp.equipe.nom}`,
  `${p.joues} match${p.joues > 1 ? "s" : ""} joué${p.joues > 1 ? "s" : ""}`,
].filter(Boolean).join("\n");

// ── AVANT DE CLÔTURER ─────────────────────────────────────────────────────────
// `fini` : tous les matchs qui comptent sont joués, un seul bouton suffit. Sinon, la liste de ce qui
// serait perdu : la clôture anticipée reste possible, mais à part et confirmée.
export const avantCloture = (matchs) => {
  const tableau = matchs.filter(dansTableau), reste = tableau.filter((m) => m.statut !== "termine" && m.statut !== "vide" && !String(m.statut || "").startsWith("bye"));
  return { fini: tableau.length > 0 && !reste.length, reste, jouables: reste.filter(estJouable), aVenir: reste.filter((m) => !vraiMatch(m)), finaleJouee: tableau.some((m) => m.phase === "finale" && estFini(m)) };
};
