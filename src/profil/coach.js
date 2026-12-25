// ── MON COACH : une force, une priorité, un objectif, un bouton ────────────────
// Mêmes seuils que l'ancienne analyse du profil, mais à un seul endroit et avec un nombre
// minimum d'observations : avant, un débutant à 0 match recevait un « point faible ».
import { compte, nombre, pourcent } from "./formats.js";

export const MATCHS_MIN = 5, MANCHES_MIN = 5, VOLEES_MIN = 30, FERMETURES_MIN = 6;

// Ce que l'écran écrit : point fort, point à travailler, puis la mesure en toutes lettres
// (`p` : « tes » pour moi, « ses » pour un autre joueur).
const TEXTES = {
  fermeture: { force: "à la fermeture", travail: "les doubles", phrase: (s) => `${pourcent(s.fermeture.taux)} de fermetures réussies (${nombre(s.fermeture.conclues)}\u00a0sur\u00a0${nombre(s.fermeture.essais)})` },
  scoring: { force: ": le scoring", travail: "le scoring", phrase: (s) => `${nombre(s.moyVolee.valeur, 1)} de moyenne par volée` },
  maximums: { force: ": les 180", travail: "les 180", phrase: (s) => `${nombre(s.scoring.n180)} fois 180 en ${compte(s.scoring.manches180, "manche")}` },
  volees26: { force: ": les volées à 26", travail: "les volées à 26", phrase: (s, p) => `${pourcent(s.scoring.taux26)} de ${p} volées font 26` },
  regularite: { force: ": la régularité", travail: "la régularité", phrase: (s) => `Indice de régularité ${nombre(s.regularite.indice)} sur 100` },
  premiere: { force: "dès la première manche", travail: "la première manche", phrase: (s) => `${compte(s.premiere.gagnees, "première manche gagnée", "premières manches gagnées")} sur ${nombre(s.premiere.jouees)}` },
  decisive: { force: "sous pression", travail: "les manches décisives", phrase: (s) => `${compte(s.decisive.gagnees, "manche décisive gagnée", "manches décisives gagnées")} sur ${nombre(s.decisive.jouees)}` },
  victoires: { force: ": les victoires", travail: "le taux de victoire", phrase: (s) => `${pourcent(s.tauxVictoire)} de victoires sur ${compte(s.matchs, "match")}` },
};

// Les mesures assez observées pour en dire quelque chose. `marge` de 0 à 1 : distance au seuil.
const mesures = (s) => {
  const l = [];
  const ajoute = (m) => { const t = TEXTES[m.cle]; l.push({ ...m, enForce: t.force, aTravailler: t.travail, phrase: t.phrase(s, "tes"), phraseAutre: t.phrase(s, "ses") }); };
  const f = s.fermeture, sc = s.scoring, moy = s.moyVolee;
  if (f.essais >= FERMETURES_MIN) ajoute({ cle: "fermeture", nom: "Fermeture", valeur: f.taux, bon: 45, faible: 35,
    fait: `${pourcent(f.taux)} de réussite (${nombre(f.conclues)} sur ${nombre(f.essais)})`, objectif: `${pourcent(f.taux)} de réussite en fermeture` });
  if (moy && moy.sur >= MANCHES_MIN) ajoute({ cle: "scoring", nom: "Scoring", valeur: moy.valeur, bon: 50, faible: null,
    fait: `${nombre(moy.valeur, 1)} de moyenne par volée`, objectif: `${nombre(moy.valeur, 1)} de moyenne par volée` });
  if (sc.n180 >= 3) ajoute({ cle: "maximums", nom: "Les 180", valeur: Math.min(100, 50 + sc.n180), bon: 50, faible: null,
    fait: `${nombre(sc.n180)} fois 180 en ${compte(sc.manches180, "manche")}` });
  if (sc.taux26 != null && sc.volees26 >= VOLEES_MIN) ajoute({ cle: "volees26", nom: "Volées à 26", valeur: sc.taux26, bon: null, faible: 12, inverse: true,
    fait: `${pourcent(sc.taux26)} de tes volées`, faitAutre: `${pourcent(sc.taux26)} de ses volées`, objectif: `${pourcent(sc.taux26)} de volées à 26` });
  if (s.regularite.indice != null && s.regularite.manches >= MANCHES_MIN) ajoute({ cle: "regularite", nom: "Régularité", valeur: s.regularite.indice, bon: 60, faible: 40,
    fait: `indice ${nombre(s.regularite.indice)} sur 100, sur ${compte(s.regularite.manches, "manche")}`, objectif: `un indice de régularité de ${nombre(s.regularite.indice)}` });
  if (s.premiere.taux != null) ajoute({ cle: "premiere", nom: "Première manche", valeur: s.premiere.taux, bon: 55, faible: 40,
    fait: `${compte(s.premiere.gagnees, "gagnée")} sur ${nombre(s.premiere.jouees)}`, objectif: `${pourcent(s.premiere.taux)} de premières manches gagnées` });
  if (s.decisive.taux != null) ajoute({ cle: "decisive", nom: "Manches décisives", valeur: s.decisive.taux, bon: 55, faible: 40,
    fait: `${compte(s.decisive.gagnees, "gagnée")} sur ${nombre(s.decisive.jouees)}`, objectif: `${pourcent(s.decisive.taux)} de manches décisives gagnées` });
  if (s.matchs >= MATCHS_MIN) ajoute({ cle: "victoires", nom: "Taux de victoire", valeur: s.tauxVictoire, bon: 58, faible: 42, general: true,
    fait: `${pourcent(s.tauxVictoire)} sur ${compte(s.matchs, "match")}`, objectif: `${pourcent(s.tauxVictoire)} de victoires` });
  return l;
};

// Une route qui existe vraiment et qui fait travailler ce point. Jamais les Speedrun (une tentative
// par jour, publiée au Comptoir) ni la Chasse aux DRIX (peut en retirer). Voir AppHorlogeDouble…
const EXERCICES = {
  fermeture: { nom: "Travailler mes doubles", page: () => "horloge-double", note: "Horloge Double : touche chaque double, à ton rythme." },
  volees26: { nom: "Viser juste sous pression", page: () => "double-down", note: "Double Down : une cible imposée par manche." },
  regularite: { nom: "Viser juste sous pression", page: () => "double-down", note: "Double Down : une cible imposée par manche." },
  scoring: { nom: "Jouer contre mon bot", page: (id) => `scoreur-bot-${id}`, note: "Ton bot joue à ton niveau : dépasse ta moyenne." },
  premiere: { nom: "Bien démarrer contre mon bot", page: (id) => `scoreur-bot-${id}`, note: "Ton bot joue à ton niveau : gagne la première manche." },
  decisive: { nom: "Tenir la pression contre mon bot", page: (id) => `scoreur-bot-${id}`, note: "Choisis un match en plusieurs manches gagnantes." },
};
const LIBRE = { nom: "Choisir un entraînement", page: () => "jeux-flechettes", note: null, libre: true };

const CONSEIL = {
  fermeture: "Reste au contact : sa fermeture te laisse des occasions.",
  volees26: "Reste régulier : ses volées à 26 t'ouvrent des portes.",
  regularite: "Profite de ses manches en dessous de sa moyenne.",
  premiere: "Attaque dès la première manche.",
  decisive: "Accroche-toi jusqu'à la manche décisive.",
  victoires: "Joue ton jeu : aucun point faible précis ne se détache dans le sien.",
};

export const lireCoach = (s, id) => {
  const l = mesures(s);
  const force = l.filter((m) => m.bon != null && m.valeur >= m.bon)
    .sort((a, b) => (b.valeur - b.bon) / (100 - b.bon) - (a.valeur - a.bon) / (100 - a.bon))[0] || null;
  const recul = (m) => (m.inverse ? Math.min(1, (m.valeur - m.faible) / m.faible) : (m.faible - m.valeur) / m.faible);
  const priorite = l.filter((m) => m.faible != null && (m.inverse ? m.valeur >= m.faible : m.valeur < m.faible))
    // Un point précis passe avant « taux de victoire » : on ne travaille pas un taux, on travaille un geste.
    .sort((a, b) => (a.general ? 1 : 0) - (b.general ? 1 : 0) || recul(b) - recul(a))[0] || null;
  // Aucune règle de l'appli ne fixe un chiffre à atteindre : l'objectif se mesure donc au joueur lui-même.
  // Sans priorité, seule la moyenne sert de repère : elle peut toujours monter (« dépasser 100 % de
  // victoires » ou « descendre sous 0 % » n'auraient aucun sens).
  const repere = priorite || l.find((m) => m.cle === "scoring") || null;
  return {
    pret: s.matchs >= MATCHS_MIN && l.length > 0, force, priorite,
    objectif: repere ? `${repere.inverse ? "Descendre sous" : "Dépasser"} ${repere.objectif} sur tes prochains matchs.` : null,
    exercice: (() => { const e = (priorite && EXERCICES[priorite.cle]) || LIBRE; return { ...e, page: e.page(id) }; })(),
    conseil: priorite ? CONSEIL[priorite.cle] : "Aucun point faible net : joue ton jeu.",
  };
};

// ── Style de jeu (détail de l'analyse). « Clutch » est retiré : il répétait « Manches décisives ». ──
export const styleDeJeu = (s) => {
  const f = s.fermeture, moy = s.moyVolee?.valeur ?? null, wr = s.tauxVictoire ?? 0, r = s.regularite;
  if (s.matchs < MATCHS_MIN) return null;
  if (f.essais >= FERMETURES_MIN && f.taux >= 50 && wr >= 52) return { nom: "Le Finisher", texte: "conclut une grande part de ses occasions" };
  if (moy != null && moy >= 55 && s.scoring.n180 >= 5) return { nom: "Le Bulldozer", texte: "marque lourd à chaque volée" };
  if (r.indice != null && r.manches >= MANCHES_MIN && r.indice >= 65 && wr >= 48) return { nom: "Le Métronome", texte: "joue presque toujours au même niveau" };
  if (wr >= 60 && s.matchs >= 20) return { nom: "Le Champion", texte: "gagne la majorité de ses matchs" };
  if (s.scoring.volees26 >= VOLEES_MIN && s.scoring.taux26 >= 14) return { nom: "Le Flambeur", texte: "alterne grosses volées et volées à 26" };
  if (s.serie.type === "victoires" && s.serie.enCours >= 3) return { nom: "En série", texte: `${compte(s.serie.enCours, "victoire")} de suite` };
  return { nom: "Le Combattant", texte: "profil polyvalent" };
};

// ── Score joueur et note : calcul d'origine, inchangé (compteurs de stats_joueurs) ─────────────
export const scoreJoueur = ({ winRate = 0, moyenneMatch = null, checkoutPct = null, meilleurFinish = 0, serie = null, parties = 0 }) => {
  const avg = moyenneMatch != null ? Math.max(0, Math.min(1, (moyenneMatch - 25) / 35)) : 0;
  const fin = checkoutPct != null ? Math.min(1, checkoutPct / 55) : (meilleurFinish > 0 ? Math.min(1, meilleurFinish / 130) : 0);
  const str = serie?.type === "victoires" ? Math.min(1, serie.enCours / 8) : 0;
  const score = Math.max(1, Math.min(100, Math.round((winRate / 100) * 35 + avg * 25 + fin * 15 + str * 10 + Math.min(1, parties / 60) * 15)));
  const NOTES = [[92, "S"], [85, "A"], [78, "A-"], [70, "B+"], [62, "B"], [54, "C+"], [46, "C"], [38, "D"]];
  return { score, note: (NOTES.find(([min]) => score >= min) || [0, "E"])[1] };
};
