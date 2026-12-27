// ── QUI JOUE MAINTENANT ? ─────────────────────────────────────────────────────
// Le conseil de l'appli à l'organisateur, recalculé à chaque affichage : après un score, une
// correction ou un changement de cibles, il est donc toujours à jour. Rien n'est écrit en base.
//
// La règle, dans l'ordre :
//   1) jamais une équipe déjà occupée, jamais deux fois la même équipe, au plus un match par cible libre ;
//   2) en poules, une poule reste sur sa cible : au plus un match conseillé par poule, et les poules
//      commencées passent avant celles qui attendent une cible ;
//   3) on évite de faire enchaîner deux matchs à une équipe ;
//   4) puis les équipes qui attendent depuis le plus longtemps ;
//   5) puis celles qui ont le moins joué ;
//   6) puis un ordre fixe (tableau principal, petite finale, consolante, grande finale).
// C'est un CONSEIL : l'organisateur peut lancer n'importe quel match dont les deux équipes sont libres.
import { deNom } from "./comptes.js";
import { MAIN_PHASES } from "./regles.js";

export const vraiMatch = (m) => m.joueur1_id != null && m.joueur2_id != null;
// Un exempt qu'on a fait avancer est « termine » en base, mais il n'a pas d'adversaire : ce n'est pas un match joué.
export const estFini = (m) => m.statut === "termine" && vraiMatch(m);
export const estExempt = (m) => (String(m.statut || "").startsWith("bye") || m.statut === "termine") && !vraiMatch(m);
export const dansTableau = (m) => m.phase !== "poules" && m.phase !== "barrage";
// Deux équipes connues et pas de résultat : jouable, même si le statut est resté sur « attente_avancement »
// (deux téléphones qui valident les deux demies à la même seconde).
export const estJouable = (m) => vraiMatch(m) && m.statut !== "termine" && m.statut !== "vide" && !String(m.statut || "").startsWith("bye");
export const cleMatch = (m) => [String(m.joueur1_id), String(m.joueur2_id)].sort().join("|");
export const seJoue = (m, live) => !!live?.pairs?.has(cleMatch(m));
export const lettre = (g) => String.fromCharCode(65 + (((g || 1) - 1) % 26));

const parFin = (a, b) => (new Date(a.date_fin || 0) - new Date(b.date_fin || 0)) || ((a.position_bracket || 0) - (b.position_bracket || 0));
const equipes = (m) => [m.joueur1_id, m.joueur2_id];

// Où en est chaque équipe dans une liste de matchs finis, du plus ancien au plus récent.
// repos 0 = elle était dans le dernier match ; jamais joué = plus de repos que tout le monde.
const suivi = (finis) => {
  const dernier = {}, joues = {};
  finis.forEach((m, i) => equipes(m).forEach((id) => { dernier[id] = i; joues[id] = (joues[id] || 0) + 1; }));
  return {
    jamais: (id) => dernier[id] === undefined,
    repos: (id) => (dernier[id] === undefined ? finis.length + 1 : finis.length - 1 - dernier[id]),
    joues: (id) => joues[id] || 0,
  };
};

const rangFixe = (m) => [m.phase === "finale" ? 3 : m.phase === "consolante" ? 2 : m.phase === "petite_finale" ? 1 : 0, m.groupe || 0, m.round_bracket || 0, m.position_bracket || 0];
const comparer = (s, recents, total) => (a, b) => {
  const [a1, a2] = equipes(a).map(s.repos), [b1, b2] = equipes(b).map(s.repos);
  const enchaine = (x, y) => (Math.min(x, y) < recents ? 1 : 0);
  const joue = (m) => total.joues(m.joueur1_id) + total.joues(m.joueur2_id);
  const ecart = enchaine(a1, a2) - enchaine(b1, b2) || Math.max(b1, b2) - Math.max(a1, a2) || Math.min(b1, b2) - Math.min(a1, a2) || joue(a) - joue(b);
  if (ecart) return ecart;
  const ra = rangFixe(a), rb = rangFixe(b), i = ra.findIndex((v, k) => v !== rb[k]);
  return i < 0 ? 0 : ra[i] - rb[i];
};

// Le détail de `suivi` pour un match : la liste qui compte est celle de sa poule, ou celle de la phase finale.
const historique = (m, finis) => (dansTableau(m) ? finis.filter(dansTableau) : finis.filter((x) => !dansTableau(x) && x.groupe === m.groupe));

const ecrireRaison = (m, s, recents, nom, seul) => {
  const [a, b] = equipes(m), neufs = [a, b].filter(s.jamais), las = [a, b].filter((id) => s.repos(id) < recents);
  if (las.length) return `${las.map(nom).join(" et ")} ${las.length > 1 ? "viennent" : "vient"} de jouer : ${seul ? "c'est le dernier match possible" : "aucun match possible n'évite d'enchaîner"}.`;
  if (neufs.length === 2) return `${nom(a)} et ${nom(b)} n'ont pas encore joué${dansTableau(m) ? " dans cette phase" : ""}.`;
  if (neufs.length) return `${nom(neufs[0])} n'a pas encore joué${dansTableau(m) ? " dans cette phase" : ""}.`;
  const [long, n] = s.repos(a) >= s.repos(b) ? [a, s.repos(a)] : [b, s.repos(b)];
  return `${nom(long)} n'a pas joué depuis ${n} match${n > 1 ? "s" : ""}.`;
};

// `live` = { pairs, occ } : les matchs dont un scoreur est ouvert, et les équipes occupées.
// `parPoule` : une poule = une cible (tous les tournois depuis septembre 2026).
export const piloter = ({ matchs, candidats, nbCibles = 1, live = null, parPoule = false, nom = String }) => {
  const restants = candidats.filter(estJouable), finis = matchs.filter(estFini).sort(parFin), total = suivi(finis);
  const enCours = restants.filter((m) => seJoue(m, live)), idsEnCours = new Set(enCours.map((m) => m.id));
  const occupees = new Set([...(live?.occ || [])].map(String)); enCours.forEach((m) => equipes(m).forEach((id) => occupees.add(String(id))));
  const occupee = (id) => occupees.has(String(id));
  const jouables = restants.filter((m) => !idsEnCours.has(m.id) && !equipes(m).some(occupee));
  const ciblesLibres = Math.max(0, nbCibles - enCours.length);
  const recents = (m) => (dansTableau(m) ? Math.max(1, nbCibles) : 1);
  const meilleur = (liste) => { if (!liste.length) return null; const s = suivi(historique(liste[0], finis)); return [...liste].sort(comparer(s, recents(liste[0]), total))[0]; };

  const choisis = [], pris = new Set(), groupesPris = new Set(parPoule ? enCours.filter((m) => !dansTableau(m)).map((m) => m.groupe) : []);
  if (parPoule) {
    const groupes = [...new Set(jouables.map((m) => m.groupe))].filter((g) => !groupesPris.has(g)).map((g) => {
      const joues = finis.filter((m) => !dansTableau(m) && m.groupe === g);
      return { g, commencee: joues.length > 0, fin: joues.length ? new Date(joues[joues.length - 1].date_fin || 0).getTime() : 0, reste: restants.filter((m) => m.groupe === g).length };
    }).sort((a, b) => Number(b.commencee) - Number(a.commencee) || (a.commencee ? a.fin - b.fin : b.reste - a.reste) || a.g - b.g);
    for (const { g } of groupes) { if (choisis.length >= ciblesLibres) break; choisis.push(meilleur(jouables.filter((m) => m.groupe === g))); }
    choisis.sort((a, b) => (a.groupe || 0) - (b.groupe || 0));
  } else {
    for (;;) {
      if (choisis.length >= ciblesLibres) break;
      const libres = jouables.filter((m) => !equipes(m).some((id) => pris.has(String(id))));
      // Poules et barrages (anciens tournois) se comparent sur toute la phase ; le tableau aussi.
      const m = libres.length ? [...libres].sort(comparer(suivi(dansTableau(libres[0]) ? finis.filter(dansTableau) : finis.filter((x) => !dansTableau(x))), Math.max(1, nbCibles), total))[0] : null;
      if (!m) break;
      choisis.push(m); equipes(m).forEach((id) => pris.add(String(id)));
    }
  }

  const conseilles = choisis.map((m) => {
    const h = parPoule || dansTableau(m) ? historique(m, finis) : finis.filter((x) => !dansTableau(x));
    const pareils = jouables.filter((x) => (parPoule && !dansTableau(m) ? x.groupe === m.groupe : true));
    return { match: m, raison: ecrireRaison(m, suivi(h), parPoule || dansTableau(m) ? recents(m) : Math.max(1, nbCibles), nom, pareils.length === 1) };
  });
  const idsConseilles = new Set(choisis.map((m) => m.id));

  // Pourquoi un match n'est pas conseillé, et s'il reste possible de le lancer à la place.
  const attente = (m) => {
    if (idsEnCours.has(m.id)) return { etat: "en_cours", possible: false, raison: "Le match se joue en ce moment." };
    const conseil = conseilles.find((c) => c.match.id === m.id);
    if (conseil) return { etat: "conseille", possible: true, raison: conseil.raison };
    const prise = equipes(m).find(occupee);
    if (prise !== undefined) return { etat: "attente", possible: false, raison: `${nom(prise)} joue en ce moment.` };
    const devant = choisis.find((c) => equipes(c).some((id) => equipes(m).includes(id)));
    if (devant) return { etat: "jouable", possible: true, raison: `Le match conseillé ${nom(devant.joueur1_id)} – ${nom(devant.joueur2_id)} passe avant.` };
    if (parPoule && groupesPris.has(m.groupe) && !dansTableau(m)) return { etat: "jouable", possible: true, raison: `La cible de la poule ${lettre(m.groupe)} est occupée.` };
    if (!ciblesLibres) return { etat: "jouable", possible: true, raison: "Aucune cible libre pour l'instant." };
    const memePoule = parPoule && !dansTableau(m) && choisis.find((c) => c.groupe === m.groupe);
    if (memePoule) return { etat: "jouable", possible: true, raison: `Le match conseillé ${nom(memePoule.joueur1_id)} – ${nom(memePoule.joueur2_id)} passe avant dans cette poule.` };
    if (parPoule && !dansTableau(m)) return { etat: "jouable", possible: true, raison: `La poule ${lettre(m.groupe)} attend une cible.` };
    return { etat: "jouable", possible: true, raison: choisis.length ? "D'autres attendent depuis plus longtemps." : "Aucune cible libre pour l'instant." };
  };
  return { restants, enCours, jouables, ciblesLibres, conseilles, idsConseilles, attente, occupee };
};

// L'ordre probable des matchs d'une poule, si on suit toujours le conseil. Jamais une promesse :
// chaque score peut le changer.
export const ordreProbable = (matchsPoule) => {
  const finis = matchsPoule.filter(estFini).sort(parFin), reste = matchsPoule.filter(estJouable), ordre = [];
  while (reste.length) {
    const s = suivi(finis), m = [...reste].sort(comparer(s, 1, s))[0];
    ordre.push(m); finis.push(m); reste.splice(reste.indexOf(m), 1);
  }
  return ordre;
};

// Les équipes du dernier match fini de chaque poule encore en jeu : celles qu'on évite de rappeler tout de suite.
export const viennentDeJouer = (matchs) => {
  const parGroupe = new Map();
  matchs.filter((m) => m.phase === "poules" && estFini(m)).sort(parFin).forEach((m) => parGroupe.set(m.groupe, m));
  return [...parGroupe.values()].filter((m) => matchs.some((x) => x.phase === "poules" && x.groupe === m.groupe && estJouable(x))).flatMap(equipes);
};

// Les scoreurs ouverts en ce moment → qui joue. Un scoreur oublié sur un match dont le score a été saisi à la
// main ne compte pas : avant, il gardait ses deux équipes « occupées » pendant 45 minutes.
export const lireLive = (sessions, matchs) => {
  const pairs = new Set(), occ = new Set(), ouvertes = new Set(matchs.filter(estJouable).map(cleMatch)), connues = new Set(matchs.filter(vraiMatch).map(cleMatch));
  (sessions || []).forEach((s) => {
    const deux = s.joueur1_id != null && s.joueur2_id != null, c = deux && [String(s.joueur1_id), String(s.joueur2_id)].sort().join("|");
    if (deux && connues.has(c) && !ouvertes.has(c)) return;
    if (deux) pairs.add(c);
    [s.joueur1_id, s.joueur2_id].forEach((id) => { if (id != null) occ.add(String(id)); });
  });
  return { pairs, occ };
};

// ── LE TABLEAU : D'OÙ VIENT UNE CASE VIDE ─────────────────────────────────────
const TOUR = { seizieme: "16e", huitieme: "8e", quart: "quart", demi: "demi-finale" };
export const nomDuMatch = (m, matchs) => {
  if (m.phase === "finale") return "Grande finale";
  if (m.phase === "petite_finale") return "Petite finale";
  if (m.phase === "consolante") {
    const dernier = Math.max(...matchs.filter((x) => x.phase === "consolante").map((x) => x.round_bracket || 0));
    return m.round_bracket === dernier ? "Finale de la consolante" : `Consolante, tour ${m.round_bracket}`;
  }
  const mot = TOUR[m.phase] || "match", n = matchs.filter((x) => x.phase === m.phase && x.round_bracket === m.round_bracket).length;
  return `${mot[0].toUpperCase()}${mot.slice(1)}${["seizieme", "huitieme"].includes(m.phase) ? " de finale" : ""}${n > 1 ? ` ${(m.position_bracket || 0) + 1}` : ""}`;
};
// Le match qui remplit la case `place` (1 ou 2) de `m`.
export const sourceDe = (m, place, matchs) => {
  if (m.phase === "petite_finale") return matchs.find((x) => x.phase === "demi" && x.position_bracket === place - 1) || null;
  const memeTableau = m.phase === "consolante" ? (x) => x.phase === "consolante" : (x) => MAIN_PHASES.includes(x.phase);
  return matchs.find((x) => memeTableau(x) && x.round_bracket === m.round_bracket - 1 && x.position_bracket === (m.position_bracket || 0) * 2 + place - 1) || null;
};
export const caseVide = (m, place, matchs, nom) => {
  const s = sourceDe(m, place, matchs), qui = m.phase === "petite_finale" ? "Perdant" : "Vainqueur";
  if (!s) return "À définir";
  if (vraiMatch(s)) return `${qui} ${deNom(nom(s.joueur1_id))} – ${nom(s.joueur2_id)}`;
  const t = nomDuMatch(s, matchs); return `${qui} : ${t[0].toLowerCase()}${t.slice(1)}`;
};

// ── LA SUITE D'UNE ÉQUIPE ─────────────────────────────────────────────────────
// Son prochain adversaire connu, sans jamais promettre une heure ni une pause.
export const suiteDe = (id, { matchs, pilotage, nom }) => {
  const moi = (m) => equipes(m).includes(id), autre = (m) => nom(m.joueur1_id === id ? m.joueur2_id : m.joueur1_id);
  const direct = pilotage.enCours.find(moi); if (direct) return { etat: "en_cours", match: direct, contre: autre(direct) };
  const conseil = pilotage.conseilles.find((c) => moi(c.match)); if (conseil) return { etat: "conseille", match: conseil.match, contre: autre(conseil.match) };
  const mien = pilotage.restants.filter(moi);
  if (mien.length) {
    const g = mien[0].groupe, m = dansTableau(mien[0]) ? mien[0] : ordreProbable(matchs.filter((x) => x.phase === mien[0].phase && x.groupe === g)).find(moi) || mien[0];
    return { etat: "a_venir", match: m, contre: autre(m) };
  }
  const casee = matchs.find((m) => dansTableau(m) && m.statut !== "termine" && !vraiMatch(m) && moi(m) && !String(m.statut).startsWith("bye"));
  if (casee) return { etat: "attente", match: casee, contre: caseVide(casee, casee.joueur1_id === id ? 2 : 1, matchs, nom) };
  return null;
};
