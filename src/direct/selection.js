// ── QUELS MATCHS MONTRER, ET À QUI ─────────────────────────────────────────────
// Une seule population pour le badge « Direct », la bande du fil et la liste : ils ne peuvent plus
// annoncer des nombres différents. Fichier PUR, sur les lignes de live_sessions.
import { duree } from "../profil/formats.js";
import { SILENCE_MAX, lireFormat } from "./etat.js";

const cle = (x) => (x === null || x === undefined ? "" : String(x));
const nombre = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
const recent = (a, b) => nombre(b.debut) - nombre(a.debut) || (cle(a.id) < cle(b.id) ? -1 : 1);
const humainFaceAuBot = (s) => (Number(s.bot_side) === 1 ? cle(s.joueur2_id) : Number(s.bot_side) === 2 ? cle(s.joueur1_id) : null);

// Règle unique d'accès. Un match contre un bot n'est montré qu'à celui qui le joue : l'ami simulé, lui, ne joue pas.
export const peutVoir = (session, { moi, amis, tournoi = false } = {}) => {
  const id = cle(moi);
  if (!session) return false;
  if (tournoi) return true;   // comme la page du tournoi : ouverte à tous, même sans compte
  if (!id) return false;
  const humain = humainFaceAuBot(session);
  if (humain !== null) return humain === id;
  const cercle = new Set([id, ...[...(amis || [])].map(cle)]);
  return [session.joueur1_id, session.joueur2_id].some((x) => cle(x) !== "" && cercle.has(cle(x)));
};

export const directsVisibles = (sessions, { moi, amis, maintenant }) => {
  // Deux joueurs n'ont qu'un match à la fois : si l'appli a été coupée, l'ancienne session peut
  // rester « en cours » à côté de la reprise. On garde la plus récente.
  const vus = new Set();
  return (sessions || [])
    .filter((s) => s?.statut === "en_cours" && maintenant - (nombre(s.debut) || maintenant) < SILENCE_MAX && peutVoir(s, { moi, amis }))
    .sort(recent)
    .filter((s) => {
      const paire = `paire ${[cle(s.joueur1_id), cle(s.joueur2_id)].sort().join("|")}`, id = `id ${cle(s.id)}`;
      if (vus.has(paire) || vus.has(id)) return false;
      vus.add(paire); vus.add(id);
      return true;
    });
};

// mode : "tous", "501", "301", "Cricket"
export const filtrer = (matchs, mode) => {
  const voulu = cle(mode).toLowerCase();
  return !voulu || voulu === "tous" ? [...matchs] : matchs.filter((s) => cle(s.mode).toLowerCase() === voulu);
};

// En ligne, 1000 est écrit à la place du vrai DRIX : ces matchs passent après ceux dont on le connaît.
const niveau = (s) => (s.en_ligne ? -1 : nombre(s.joueur1_drix) + nombre(s.joueur2_drix));
export const trier = (matchs, tri) => [...matchs].sort((a, b) => {
  const ecart = (s) => Math.abs(nombre(s.score1) - nombre(s.score2)), jouees = (s) => nombre(s.score1) + nombre(s.score2);
  if (tri === "serre") return ecart(a) - ecart(b) || jouees(b) - jouees(a) || recent(a, b);
  if (tri === "drix") return niveau(b) - niveau(a) || recent(a, b);
  return recent(a, b);
});

// « 501 · Premier à 2 manches »
export const libelleFormat = (session) => {
  const { manches, texte } = lireFormat(session?.format);
  return [cle(session?.mode), manches !== null && texte].filter(Boolean).join(" · ");
};
// « depuis 12 min », « depuis 1 h 05 » ; "" si l'heure de début est inconnue.
export const dureeEcrite = (debut, maintenant) => {
  if (!nombre(debut)) return "";
  const min = Math.floor((maintenant - nombre(debut)) / 60000);
  return min < 1 ? "depuis moins d'une minute" : `depuis ${duree(min)}`;
};
