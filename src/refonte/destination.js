// ── CONNEXION AU BON MOMENT, PUIS RETOUR À LA DESTINATION ──────────────────────
// Un visiteur qui ouvre une page de membre voit « Connecte-toi », et retrouve CETTE page une
// fois connecté. La destination tient le temps de la session, même si l'appli se recharge.
const CLE = "dp_apres_connexion";
const DUREE = 30 * 60 * 1000;

const PAGES = new Set(["defi", "defi-ami", "mon-profil", "profil-stats", "profil-amis", "profil-badges",
  "profil-historique", "reglages", "modifier-profil", "scoreur-bot", "scoreur-doublette"]);
const PREFIXES = ["scoreur-bot-", "scoreur-online-new-", "scoreur-online-play-", "scoreur-duel-", "duel-"];
export const pageReservee = (p) => PAGES.has(p) || PREFIXES.some((x) => String(p).startsWith(x));

export const pageConnexion = (p) => p === "connexion" || p === "inscription";

export const retenirDestination = (page) => {
  if (!page || pageConnexion(page)) return;
  try { sessionStorage.setItem(CLE, JSON.stringify({ page, ts: Date.now() })); } catch { /* retour à l'accueil */ }
};
export const oublierDestination = () => { try { sessionStorage.removeItem(CLE); } catch { /* rien */ } };
export const lireDestination = () => {
  try {
    const d = JSON.parse(sessionStorage.getItem(CLE) || "null");
    return d && typeof d.page === "string" && Date.now() - d.ts < DUREE && !pageConnexion(d.page) ? d.page : null;
  } catch { return null; }
};

// Utilisable depuis n'importe quel écran (App expose déjà window.setPageGlobal).
export const demanderConnexion = (destination, inscription = false) => {
  retenirDestination(destination);
  window.setPageGlobal?.(inscription ? "inscription" : "connexion");
};
