// ── LIRE UNE PUBLICATION : de son texte brut à une carte ───────────────────────
// Fichier pur (tests/comptoir.test.mjs). Le vrai type d'une publication est caché au début de
// `contenu`. Un champ absent disparaît de la carte : jamais « ? », « undefined » ni faux zéro.
import { dateJourDepuisLabel } from "../classementSpeedrun.js";
import { texteTemps } from "../refonte/defisJour.js";
import { statsDepuisManches } from "../statsMatch.js";

export const PREFIXES = { duel: "__DUEL__|", partie: "__PARTIE__|", badge: "__BADGE__|", scoreur: "__CHRONO_SCOREUR__|", finish: "__CHRONO__|" };
const json = (t) => { try { const d = JSON.parse(t); return d && typeof d === "object" ? d : null; } catch { return null; } };
const entier = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };
const nb = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
export const couper = (v, n) => { const t = String(v ?? ""); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const jourFr = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? iso.split("-").reverse().join("/") : null);

// « 17.4s », « 1m 05.3s », « 1:02.3 » → millisecondes (les anciennes cartes n'ont que ce texte).
export const tempsEnMs = (t) => {
  const m = /^(?:(\d+)\s*(?:m|:)\s*)?(\d+)(?:[.,](\d))?\s*s?$/.exec(String(t || "").trim());
  return m ? ((Number(m[1] || 0) * 60 + Number(m[2])) * 10 + Number(m[3] || 0)) * 100 : null;
};

// L'appli et le serveur (daily-cron) n'écrivent pas ce mot pareil : « CHRONO_SCOREUR_vainqueur ».
const deVainqueur = (d) => /vainqueur$/i.test(d?.type || "");
const lireScoreur = (c) => {
  // Le JSON tient sur la première ligne ; un texte de secours peut suivre.
  const d = json(c.slice(PREFIXES.scoreur.length).split("\n")[0]);
  if (!deVainqueur(d)) return { genre: "illisible" };
  return { genre: "defi", jeu: "scoreur", ms: nb(d.temps_ms) || null, drix: nb(d.drix), jour: jourFr(d.date_jour) };
};
const lireFinish = (c) => {
  if (c.startsWith(PREFIXES.finish)) {
    const d = json(c.slice(PREFIXES.finish.length).split("\n")[0]);
    if (!d) return { genre: "illisible" };
    if (!deVainqueur(d)) return { genre: "temps" };
    return { genre: "defi", jeu: "finish", ms: nb(d.temps_ms) || tempsEnMs(d.temps_label), drix: nb(d.drix), jour: d.date_label || jourFr(d.date_jour) };
  }
  // ⚠️ Seulement si le texte COMMENCE ainsi : un joueur qui écrit « j'ai fait le Finish Speedrun »
  // voyait sa publication disparaître du fil.
  if (!/^\s*(?:⏱|🏆)\uFE0F?\s*(?:Chrono Finish|Finish Speedrun)\s*—/u.test(c)) return null;
  if (!/Vainqueur|remporte le défi/.test(c)) return { genre: "temps" };
  return {
    genre: "defi", jeu: "finish", ms: tempsEnMs(/ en ([\d:hms.,\s]+?)\s*!/.exec(c)?.[1]),
    drix: entier(/\+(\d+)\s+DRIX/.exec(c)?.[1]), jour: /du\s+(\d{2}\/\d{2}\/\d{4})/.exec(c)?.[1] || null,
  };
};
// « 👥 Doublette 2v2 — 501 · 2 manches » puis vainqueurs, perdants et DRIX, une ligne chacun.
const lireDoublette = (c) => {
  if (!c.startsWith("👥 Doublette 2v2 —")) return null;
  const l = c.split("\n"), g = /^🏆\s*(.+?)\s+remportent/u.exec(l[1] || ""), p = /^💀\s*(.+?)\s+s'inclinent/u.exec(l[2] || "");
  if (!g || !p) return null;
  const drix = /([+-]\d+) DRIX\s*\/\s*([+-]\d+) DRIX/.exec(l.slice(3).join(" "));
  return { genre: "doublette", format: l[0].split("—")[1].trim(), gagnants: g[1], perdants: p[1], drix: drix ? [Number(drix[1]), Number(drix[2])] : null };
};

export const lireCarte = (contenu) => {
  const c = String(contenu || "");
  if (c.startsWith(PREFIXES.duel)) { const d = json(c.slice(PREFIXES.duel.length)); return d?.winner && d?.loser ? { genre: "duel", d } : { genre: "illisible" }; }
  if (c.startsWith(PREFIXES.partie)) { const d = json(c.slice(PREFIXES.partie.length)); return Array.isArray(d?.classement) ? { genre: "partie", d } : { genre: "illisible" }; }
  if (c.startsWith(PREFIXES.badge)) { const b = json(c.slice(PREFIXES.badge.length)); return b?.nom ? { genre: "badge", badge: b } : { genre: "illisible" }; }
  if (c.startsWith(PREFIXES.scoreur)) return lireScoreur(c);
  return lireFinish(c) || lireDoublette(c) || { genre: "texte", texte: c.trim() === "📷" ? "" : c };
};
// Les temps individuels des Speedruns restent hors du fil : seuls les vainqueurs du jour s'affichent.
export const estVisible = (carte) => carte.genre !== "temps" && carte.genre !== "illisible";

export const NOM_DEFI = { finish: "Finish Speedrun", scoreur: "Scoreur Speedrun" };
export const tempsDefi = (carte) => (carte.ms ? texteTemps(carte.ms) : null);
export const jourDefi = (carte) => dateJourDepuisLabel(carte.jour);   // « 2026-12-24 », clé du classement en base

// ── Un match terminé, quelle que soit sa provenance ────────────────────────────
const RIVALITE = "rivalite", AMICAL = "amical", DRIX = "drix", BOT = "bot";
export const NOM_MATCH = { rivalite: "Rivalité", amical: "Amical", drix: "DRIX", bot: "Bot" };

const joueurDe = (x, { nom, bot }) => ({
  nom: x?.nom || "Joueur", manches: nb(x?.nbManches), moyenne: nb(x?.moy) || null, drix: nb(x?.total),
  detail: [["Résultat du match", nb(x?.elo)], ["Manches", nb(x?.bonusManches) || null], ["Grosses volées", nb(x?.bonusVolees) || null], ["Gros finish", nb(x?.bonusFinish) || null]].filter(([, v]) => v !== null),
  xp: nb(x?.xp) || 0, xpLignes: (Array.isArray(x?.xpLines) ? x.xpLines : []).filter((l) => l?.label && nb(l.xp)), photo: x?.photo || null, bot: bot && nom === x?.nom,
});
export const modeleDuel = (d) => {
  // Mon propre bot n'a pas toujours l'indicateur `bot` : son nom finit alors par « (bot) ».
  const deBot = !!d.bot || /\(bot\)$/.test(d.botNom || "");
  const scores = /(\d+)\s*-\s*(\d+)/.exec(d.headline || ""), cricket = /cricket/i.test(d.mode || "") || /cricket/i.test(d.headline || "");
  const manches = (Array.isArray(d.manches) ? d.manches : []).filter((m) => m && typeof m === "object");
  const cote = (x) => joueurDe(x, { nom: d.botNom, bot: deBot });
  const gagnant = cote(d.winner), perdant = cote(d.loser);
  // En ligne et contre un bot, la moyenne est écrite sans décimale : la vraie se lit dans les manches.
  const calcul = cricket ? [] : statsDepuisManches(manches, [gagnant.nom, perdant.nom]);
  [gagnant, perdant].forEach((j, i) => { if (Number.isInteger(j.moyenne)) j.moyenne = calcul[i]?.moyenne || j.moyenne; });
  gagnant.manches ??= entier(scores?.[1]); perdant.manches ??= entier(scores?.[2]);
  const type = deBot ? BOT : d.isRivalite ? RIVALITE : d.isAmical ? AMICAL : DRIX;
  const mode = cricket ? "Cricket" : /^\d+$/.test(d.mode || "") ? d.mode : d.mode || null;
  return {
    type, enLigne: !!d.isEnLigne, cricket, mode, duelId: d.duel_id || null, botNom: deBot ? d.botNom || null : null,
    // Le vainqueur atteint toujours le nombre de manches à gagner.
    format: gagnant.manches > 1 ? `Premier à ${gagnant.manches} manches` : gagnant.manches === 1 ? "Une manche" : null,
    gagnant, perdant, sansEnjeu: type === AMICAL || type === BOT, manches, stats: Array.isArray(d.stats) ? d.stats : null,
    sortie: Math.max(0, ...manches.map((m) => entier(m.winner_finish) || 0)) || null,
    // Tous les 180, ceux du perdant de la manche compris.
    n180: manches.reduce((s, m) => s + (entier(m.winner_180) || 0) + (entier(m.loser_180) || 0), 0),
  };
};
// Le même objet, à partir de la ligne `duels` : la publication appartient au VAINQUEUR, et le fil
// ne lit que celles des amis. Une seule carte pour un match, quel que soit celui qui a gagné.
export const duelDepuisLigne = (l, drix = {}) => {
  const a = l.gagnant_id ? l.gagnant_id === l.challenger_id : (l.score_manches_challenger ?? 0) >= (l.score_manches_defie ?? 0);
  const cote = (c) => ({ id: c ? l.challenger_id : l.defie_id, nom: c ? l.challenger_pseudo : l.defie_pseudo, nbManches: c ? l.score_manches_challenger : l.score_manches_defie, moy: nb(c ? l.score_challenger : l.score_defie), total: drix[c ? l.challenger_id : l.defie_id] ?? null });
  const g = cote(a), p = cote(!a);
  return { d: { duel_id: l.id, isAmical: l.type === AMICAL, isRivalite: l.type === RIVALITE, mode: l.mode || "501", winner: g, loser: p, manches: l.manches_detail }, ids: [g.id, p.id] };
};

// Ce qu'un joueur a partagé depuis un jeu. Les noms sont ceux tapés dans le jeu (invités compris).
export const NOM_JEU = { x01: "Partie libre", cricket: "Cricket", capital: "Le Capital", "double-down": "Double Down", "touche-coule": "Touché-Coulé", "horloge-double": "Horloge Double" };
export const modelePartie = (d) => {
  const joueurs = d.classement.slice(0, 8).map((c) => ({ nom: couper(c?.nom, 40) || "Joueur", score: couper(c?.score, 14), unite: couper(c?.unite, 14), detail: couper(c?.detail, 50), gagnant: !!c?.gagnant }));
  const manches = (Array.isArray(d.manches) ? d.manches : []).filter((m) => m && typeof m === "object");
  const x01 = d.jeu === "x01" || !NOM_JEU[d.jeu], gagnants = joueurs.filter((j) => j.gagnant).length;
  return {
    titre: x01 ? `Partie libre · ${couper(d.titre, 12) || "501"}` : couper(d.titre, 24) || NOM_JEU[d.jeu],
    jeu: d.jeu, details: couper(d.details, 60), joueurs, solo: joueurs.length === 1, egalite: gagnants > 1,
    faits: (Array.isArray(d.faits) ? d.faits : []).slice(0, 4).map((f) => [couper(f?.label, 24), couper(f?.valeur, 32)]).filter(([, v]) => v),
    // La fiche de stats a besoin des noms NON coupés : elle s'en sert pour retrouver les manches.
    stats: x01 && joueurs.length === 2 && manches.length ? { manches, stats: Array.isArray(d.stats) ? d.stats : null, noms: [0, 1].map((i) => String(d.classement[i]?.nom ?? "") || "Joueur") } : null,
  };
};
