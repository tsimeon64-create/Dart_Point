// ── ASSEMBLER LE FIL : matchs, publications, paliers, présences ────────────────
// Fichier pur (tests/comptoir.test.mjs). Un élément : { id, type, date, data, carte? }.
// `id` = l'identifiant qui porte les j'aime et les commentaires : il ne change JAMAIS.
import { duelDepuisLigne, estVisible, lireCarte } from "./modeles.js";
import { JOUR, joursDepuis } from "../profil/formats.js";
import { DRIX_DEPART, GRADES } from "../classement/grades.js";

export const enMs = (d) => { if (d === null || d === undefined || d === "") return null; const n = typeof d === "number" ? d : /^\d+$/.test(d) ? Number(d) : Date.parse(d); return Number.isFinite(n) ? n : null; };
export const estFabriquee = (id) => String(id || "").startsWith("__syn");   // annonce sans publication en base

// Les seuils des neuf grades, et quelques chiffres ronds.
export const PALIERS = [...new Set([...GRADES.map((g) => g.min).filter(Boolean), 800, 1000, 1200, 1800, 2000, 3000])].sort((a, b) => a - b);
const palierFranchi = (m) => {
  const avant = m.drix_avant || 1000, apres = m.drix_apres || 1000;
  const haut = PALIERS.filter((t) => t > avant && t <= apres), bas = PALIERS.filter((t) => t <= avant && t > apres && !(t === DRIX_DEPART && avant === DRIX_DEPART));   // tout le monde part de 1 000 : ce n'est pas une chute
  return haut.length ? { sens: "haut", palier: haut[haut.length - 1] } : bas.length ? { sens: "bas", palier: bas[0] } : null;
};

export const elementPost = (p) => {
  const date = enMs(p?.date), carte = p && lireCarte(p.contenu);
  return date && estVisible(carte) ? { id: p.id, type: "post", date, data: p, carte } : null;
};
export const elementDuel = (l, drix = {}) => {
  const date = enMs(l?.date); if (!date) return null;
  const { d, ids } = duelDepuisLigne(l, drix);
  return { id: l.id, type: "match", date, data: { id: l.id, joueur_id: ids[0], joueur_pseudo: d.winner.nom, date }, carte: { genre: "duel", d, ids } };
};
export const elementMouvement = (m) => {
  const date = enMs(m?.date);
  // Une annulation rend des DRIX et une nouvelle saison remet à 1 000 : ce ne sont pas des paliers.
  if (!date || m.resultat === "annule" || m.resultat === "saison") return null;
  if (m.adversaire_pseudo === "Comptage de finish" && !m.duel_id) return { id: m.id, type: "entrainement", date, data: m };
  const p = palierFranchi(m);
  return p && { id: m.id, type: "palier", date, data: { ...m, ...p } };
};
export const elementPresence = (p) => {
  const date = enMs(p?.heure) || enMs(p?.date_jour && p?.heure ? `${p.date_jour}T${p.heure}` : p?.date_jour);
  return date ? { id: p.id, type: "presence", date, data: p } : null;
};

// Une ligne `duels` déjà racontée par une publication ne doit pas faire une seconde carte.
// Les anciennes publications n'ont pas de duel_id : on compare alors les DEUX joueurs et l'heure.
// (Avant, une publication cachait tout match du même joueur dans les dix minutes.)
export const creerMemoireDuels = () => {
  const ids = new Set(), anciens = [];
  return {
    noter: (e) => {
      if (e.carte?.genre !== "duel" || e.type !== "post" || e.carte.d.bot) return;   // un match contre un bot n'est pas dans `duels`
      if (e.carte.d.duel_id) ids.add(String(e.carte.d.duel_id));
      else anciens.push({ date: e.date, noms: [e.carte.d.winner.nom, e.carte.d.loser.nom].sort().join("|") });
    },
    connu: (l) => ids.has(String(l.id)) || anciens.some((a) => a.noms === [l.challenger_pseudo, l.defie_pseudo].sort().join("|") && Math.abs(a.date - (enMs(l.date) || 0)) < 600000),
  };
};

export const ranger = (elements) => {
  const vus = new Set();
  return elements.filter((e) => e && !vus.has(String(e.id)) && vus.add(String(e.id)))
    .sort((a, b) => b.date - a.date || (String(a.id) < String(b.id) ? 1 : -1));   // à égalité, un ordre stable
};

// ── Ce qui s'affiche : doublé du même joueur, puis un titre par jour ───────────
// Deux défis le MÊME jour, par le même joueur : une seule carte, mais deux publications qui
// gardent chacune ses j'aime, ses commentaires et sa récompense.
export const regrouper = (elements) => {
  const deja = new Map(), sortie = [];
  for (const e of elements) {
    const c = e.carte;
    if (c?.genre !== "defi" || !c.jour || !e.data.joueur_id) { sortie.push(e); continue; }
    const cle = `${e.data.joueur_id}|${c.jour}`, avant = deja.get(cle);
    if (avant && avant.parts.every((p) => p.carte.jeu !== c.jeu)) avant.parts.push(e);
    else { const g = { ...e, type: "defis", parts: [e] }; deja.set(cle, g); sortie.push(g); }
  }
  const ordre = { finish: 0, scoreur: 1 };
  return sortie.map((e) => (e.parts?.length > 1 ? { ...e, parts: [...e.parts].sort((a, b) => ordre[a.carte.jeu] - ordre[b.carte.jeu]) } : e));
};

export const jourEcrit = (t, maintenant = Date.now()) => {
  const j = joursDepuis(t, maintenant);
  if (j === 0) return "Aujourd'hui";
  if (j === 1) return "Hier";
  const d = new Date(t), an = d.getFullYear() !== new Date(maintenant).getFullYear();
  const s = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", ...(an ? { year: "numeric" } : {}) });
  return s[0].toUpperCase() + s.slice(1);
};
export const parJour = (elements, maintenant = Date.now()) => {
  const jours = [];
  for (const e of elements) {
    const titre = jourEcrit(e.date, maintenant);
    if (jours[jours.length - 1]?.titre !== titre) jours.push({ titre, elements: [] });
    jours[jours.length - 1].elements.push(e);
  }
  return jours;
};

// « 12 min », « 16 h », « 3 j », puis la date.
export const ilYA = (t, maintenant = Date.now()) => {
  const min = Math.floor((maintenant - t) / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `${min} min`;
  if (min < 1440) return `${Math.floor(min / 60)} h`;
  if (maintenant - t < 7 * JOUR) return `${Math.floor(min / 1440)} j`;
  return new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short", ...(new Date(t).getFullYear() !== new Date(maintenant).getFullYear() ? { year: "numeric" } : {}) });
};
// « Défi du 24 déc. · Publié aujourd'hui » : la carte paraît le lendemain du défi.
export const dateDefi = (carte, date, maintenant = Date.now()) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(carte.jour || ""), j = joursDepuis(date, maintenant);
  const publie = `publié ${j === 0 ? "aujourd'hui" : j === 1 ? "hier" : `le ${new Date(date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`}`;
  if (!m) return publie[0].toUpperCase() + publie.slice(1);
  return `${new Date(m[3], m[2] - 1, m[1]).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} · ${publie}`;
};
