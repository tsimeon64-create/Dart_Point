// ── DERNIÈRE PARTIE LIBRE (« Rejouer » de la page « Choisis ton jeu ») ─────────
// On garde les RÉGLAGES de la dernière partie libre lancée sur ce téléphone, jamais les scores :
// « Rejouer » repart toujours de zéro. Jeux pris en charge : 501 / 301, Cricket et Le Capital.
// Les duels DRIX, les parties contre un bot et les tournois n'y entrent pas : les relancer
// créerait un vrai match en base ou demande un adversaire à recharger.
const CLE = "dp_derniere_partie";
const VERSION = 1;

const texte = (v) => typeof v === "string";
const entier = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const nomCourt = (v) => String(v ?? "").slice(0, 60);

// Un jeu inconnu, un champ abîmé ou un nombre de joueurs impossible → null : le bouton
// « Rejouer » ne s'affiche pas, plutôt que de lancer une partie cassée.
export const validerPartie = (p) => {
  if (!p || typeof p !== "object" || p.v !== VERSION) return null;
  if (p.jeu === "x01") {
    if (p.mode !== "501" && p.mode !== "301") return null;
    if (!entier(p.manches, 1, 5) || typeof p.doubleOut !== "boolean") return null;
    if (!Array.isArray(p.noms) || p.noms.length < 2 || p.noms.length > 6 || !p.noms.every(texte)) return null;
    return p;
  }
  if (p.jeu === "cricket") {
    const c = p.config;
    if (!c || typeof c.points !== "boolean" || typeof c.cutThroat !== "boolean" || typeof c.random !== "boolean") return null;
    if (c.format !== "firstTo" && c.format !== "bestOf") return null;
    if (!entier(c.sets, 1, 9) || !entier(c.legs, 1, 9)) return null;
    if (!Array.isArray(c.joueurs) || c.joueurs.length < 2 || c.joueurs.length > 8) return null;
    if (!c.joueurs.every((j) => j && j.id != null && texte(j.pseudo))) return null;
    return p;
  }
  if (p.jeu === "capital") {
    if (!Array.isArray(p.noms) || p.noms.length < 1 || p.noms.length > 8) return null;
    if (!p.noms.every((n) => texte(n) && n.trim())) return null;
    return p;
  }
  return null;
};

const enregistrer = (partie, joueurId) => {
  try {
    localStorage.setItem(CLE, JSON.stringify({ ...partie, v: VERSION, joueurId: joueurId || null }));
  } catch { /* stockage indisponible : pas de « Rejouer », rien d'autre ne casse */ }
};

export const retenirX01 = ({ mode, manches, doubleOut, noms }, joueurId) =>
  enregistrer({ jeu: "x01", mode: String(mode), manches, doubleOut: doubleOut !== false, noms: (noms || []).map(nomCourt) }, joueurId);

// Les photos (base64 entier) ne sont pas gardées : le scoreur sait s'en passer.
export const retenirCricket = (c, joueurId) =>
  enregistrer({ jeu: "cricket", config: {
    points: !!c.points, cutThroat: !!c.cutThroat, format: c.format, sets: c.sets, legs: c.legs, random: !!c.random,
    joueurs: (c.joueurs || []).map((j) => ({ id: j.id, pseudo: nomCourt(j.pseudo) })),
  } }, joueurId);

export const retenirCapital = (noms, joueurId) =>
  enregistrer({ jeu: "capital", noms: (noms || []).map(nomCourt) }, joueurId);

// `joueurId` : la partie d'un autre compte (téléphone partagé) n'est pas proposée.
export const lireDernierePartie = (joueurId) => {
  try {
    const p = validerPartie(JSON.parse(localStorage.getItem(CLE) || "null"));
    return p && (p.joueurId || null) === (joueurId || null) ? p : null;
  } catch { return null; }
};

export const libellePartie = (p) => {
  if (p?.jeu === "x01") return `${p.mode} · ${p.doubleOut ? "Double out" : "Simple out"}`;
  if (p?.jeu === "cricket") return `Cricket · ${p.config.joueurs.length} joueurs`;
  if (p?.jeu === "capital") return `Le Capital · ${p.noms.length} joueur${p.noms.length > 1 ? "s" : ""}`;
  return "";
};

export const pageRejouer = (p) =>
  ({ x01: "scoreur-rejouer", cricket: "cricket-rejouer", capital: "capital-rejouer" })[p?.jeu] || null;
