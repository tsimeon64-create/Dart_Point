// ── LIRE LES MATCHS REGARDÉS ───────────────────────────────────────────────────
// Un spectateur ne fait que LIRE : aucune écriture dans live_sessions ni live_volees.
// Chaque fonction reçoit `lire` (sb par défaut) : les tests passent une fausse base.
// → node tests/direct-lectures.test.mjs
import { parPaquets, sb, sbToutes } from "../base.js";
import { lireAmis } from "../comptoir/lectures.js";
import { SILENCE_MAX } from "./etat.js";
import { peutVoir } from "./selection.js";

// Lien à partager : l'identifiant du match, rien de la session du joueur.
export const lienDirect = (id, origine = globalThis.location?.origin ?? "") => `${origine}/#d=${id}`;

// Dernier match ouvert : la liste propose « Reprendre le direct » tant qu'il est encore là.
let vu = null;
export const retenirVu = (id) => { vu = id; };
export const dernierVu = () => vu;

// La base répond 400 pour une colonne qu'elle n'a pas encore : ce n'est pas une panne de réseau.
const colonneAbsente = (repli) => (e) => { if (e?.status === 400) return repli(); throw e; };
const rien = () => null;

// ── Une seule demande à la fois, en pause quand l'appli est cachée ─────────────
// `passer` rend le délai avant la suivante (null : on s'arrête là). Une demande remplacée est
// annulée et son `actuel()` devient faux : sa réponse en retard ne doit plus rien écrire.
export const PATIENCE = 15000;   // après une mise en veille, une demande peut rester pendue pour toujours
export const creerBoucle = (passer) => {
  let enRoute = null, minuterie = null, active = false;
  const cachee = () => globalThis.document?.visibilityState === "hidden";
  const attendre = () => { clearTimeout(minuterie); minuterie = null; };
  const annuler = () => { attendre(); enRoute?.abort(); enRoute = null; };
  const lancer = async (options) => {
    annuler();
    const c = enRoute = new AbortController(), limite = setTimeout(() => c.abort(), PATIENCE);
    const delai = await passer({ ...options, signal: c.signal, actuel: () => enRoute === c }).finally(() => clearTimeout(limite));
    if (enRoute !== c) return;
    enRoute = null;
    if (active && delai !== null && !cachee()) minuterie = setTimeout(lancer, delai);
  };
  const retour = () => { if (cachee()) attendre(); else lancer(); };
  return {
    lancer,
    demarrer: () => {
      if (!active) { active = true; globalThis.document?.addEventListener("visibilitychange", retour); globalThis.addEventListener?.("online", retour); }
      return lancer();
    },
    arreter: () => { active = false; annuler(); globalThis.document?.removeEventListener("visibilitychange", retour); globalThis.removeEventListener?.("online", retour); },
  };
};

// ── Mes amis ───────────────────────────────────────────────────────────────────
// Partagés par la liste et le match ouvert, relus toutes les 2 minutes : quand une amitié
// s'arrête, le direct aussi. Une panne remonte : « aucun ami » serait faux.
let cercle = { moi: null, amis: null, le: 0 };
export const mesAmis = async (moi, lire = sb, frais = false) => {
  if (!frais && cercle.moi === moi && Date.now() - cercle.le < 120000) return cercle.amis;
  const amis = new Set(await lireAmis(moi, lire));
  cercle = { moi, amis, le: Date.now() };
  return amis;
};

// Dans un duel, le scoreur montre l'adversaire à gauche (orange) et celui qui a lancé le duel à droite
// (bleu) : voir src/duel/places.js. La session, elle, range le lanceur en premier. On la retourne à la
// lecture, une fois pour toutes : celui qui regarde voit chacun à la même place que dans la salle.
export const commeAuScoreur = (s) => (!s?.duel_id || s.en_ligne || s.bot_side ? s : {
  ...s, joueur1_id: s.joueur2_id, joueur2_id: s.joueur1_id, joueur1_pseudo: s.joueur2_pseudo, joueur2_pseudo: s.joueur1_pseudo,
  joueur1_drix: s.joueur2_drix, joueur2_drix: s.joueur1_drix, score1: s.score2, score2: s.score1, stats_j1: s.stats_j2, stats_j2: s.stats_j1,
});

// ── La liste ───────────────────────────────────────────────────────────────────
// Par paquets : chaque identifiant est écrit deux fois dans l'adresse, 200 amis ne passeraient pas.
export const lireDirects = async (ids, maintenant, lire = sb) => (await parPaquets(ids, (l) => lire(
  `live_sessions?statut=eq.en_cours&debut=gt.${maintenant - SILENCE_MAX}&or=(joueur1_id.in.(${l}),joueur2_id.in.(${l}))&order=debut.desc,id.desc&select=*`))).map(commeAuScoreur);

// Une partie en ligne n'a pas de duel_id : c'est elle qui porte l'identifiant du duel.
export const duelDe = (s) => s.duel_id || (s.en_ligne ? s.id : null);
// Amical, DRIX ou rivalité : seul le duel le sait. Lu une fois par duel, gardé dans `connus`.
export const lireTypes = async (sessions, connus, lire = sb) => {
  const ids = sessions.map(duelDe).filter((x) => x && !connus.has(x));
  const l = await parPaquets(ids, (p) => lire(`duels?id=in.(${p})&select=id,type`));
  ids.forEach((x) => connus.set(x, null));
  l.forEach((d) => connus.set(d.id, d.type || null));
  return ids.length > 0;
};

// ── Un match ───────────────────────────────────────────────────────────────────
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const lireSession = async (id, lire = sb) => (UUID.test(id) ? commeAuScoreur((await lire(`live_sessions?id=eq.${id}&select=*`))?.[0] ?? null) : null);
export const lireVolees = (id, lire = sb) => sbToutes(`live_volees?session_id=eq.${id}&order=date.asc,id.asc&select=id,joueur_id,numero_volee,score,reste,date`, { lire });
// Celles de tous les matchs de la liste, en une demande : à qui le tour, et le vrai score après un « Retour ».
export const lireVoleesDe = (ids, lire = sb) => parPaquets(ids, (l) => sbToutes(`live_volees?session_id=in.(${l})&order=date.asc,id.asc&select=id,session_id,joueur_id,numero_volee,score,reste,date`, { lire }));
// ⚠️ Sans joueur_photo : elle est recopiée dans CHAQUE message (~40 Ko), et on relit toutes les 5 secondes.
export const lireMessages = (id, lire = sb) => {
  const chemin = `live_comments?session_id=eq.${id}&order=date.asc`;
  return sbToutes(`${chemin}&select=id,joueur_id,joueur_pseudo,contenu,date`, { lire }).catch(colonneAbsente(() => sbToutes(`${chemin}&select=*`, { lire })));
};
export const lireReactions = (id, lire = sb) => sbToutes(`live_reactions?session_id=eq.${id}&order=type.asc,joueur_id.asc&select=*`, { lire });

// Dans un tournoi entre potes, les joueurs d'une session sont des INSCRIPTIONS.
// → { [inscription]: identifiant du compte, ou null sans compte } ; vide si ce n'est pas un tournoi.
export const lireInscrits = async (ids, lire = sb) => {
  const vrais = ids.filter(Boolean).join(","), demander = (colonnes) => lire(`tournois_potes_joueurs?id=in.(${vrais})&select=${colonnes}`);
  const l = vrais ? await demander("id,joueur_id,membres").catch(colonneAbsente(() => demander("id,joueur_id"))).catch(colonneAbsente(rien)) : null;
  // Une équipe de doublette n'a pas de compte unique : joueur_id n'est que celui qui l'a inscrite.
  return Object.fromEntries((l || []).map((x) => [x.id, x.membres?.length ? null : x.joueur_id || null]));
};

// Le résultat officiel : le duel, ou la rencontre du tournoi. Demandé seulement quand ça ne joue
// plus : « terminé » est aussi écrit quand on ferme l'appli en plein match.
export const lireResultat = async (session, tournoi, lire = sb) => {
  if (tournoi) return { duel: null, rencontre: (await lire(`tournois_potes_matchs?session_id=eq.${session.id}&select=*`).catch(colonneAbsente(rien)))?.[0] ?? null };
  const id = duelDe(session);
  return { rencontre: null, duel: (id && (await lire(`duels?id=eq.${id}&select=id,statut,gagnant_id,challenger_id,defie_id,score_manches_challenger,score_manches_defie,manches_detail`))?.[0]) || null };
};

// Une partie coupée puis reprise continue dans une NOUVELLE session. Mêmes joueurs, commencée après,
// toujours en cours. Un match contre un bot n'est pas la suite d'un vrai match contre le même ami.
export const lireSuite = async (session, { moi, amis, tournoi = false, maintenant }, lire = sb) => {
  const { id, joueur1_id: a, joueur2_id: b, debut } = session;
  if (!a || !b) return null;
  const l = await lire(`live_sessions?statut=eq.en_cours&debut=gt.${Math.max(Number(debut) || 0, maintenant - SILENCE_MAX)}&or=(and(joueur1_id.eq.${a},joueur2_id.eq.${b}),and(joueur1_id.eq.${b},joueur2_id.eq.${a}))&order=debut.desc,id.desc&limit=5&select=*`);
  return (l || []).find((s) => s.id !== id && !s.bot_side === !session.bot_side && peutVoir(s, { moi, amis, tournoi }))?.id ?? null;
};
