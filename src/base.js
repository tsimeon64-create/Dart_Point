// ── LA BASE : lire, écrire, et parler au Comptoir sécurisé ─────────────────────
// Sorti de App.jsx pour que le Comptoir et le direct s'en servent sans boucle d'imports.
export const SB_URL = "https://secuyejzngzhnnuweuwm.supabase.co";
export const SB_KEY = "sb_publishable_kx6R8ywhyheCFwYMlYwSdA_L9MfqWyC";
const ENTETES = { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" };

export const sb = async (path, opts = {}) => {
  const { prefer, headers, ...reste } = opts;
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
    ...reste,
    headers: { ...ENTETES, Prefer: prefer || "return=representation", ...headers },
  });
  if (!res.ok) { const e = new Error(await res.text()); e.status = res.status; throw e; }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
};

// ⚠️ Le serveur renvoie AU PLUS 1000 lignes par demande, sans prévenir (même avec
// limit=3000). Pour une liste qui peut dépasser 1000 : la lire page par page.
// `chemin` DOIT contenir un `order=` stable (ex. date.desc,id.desc), et ni limit ni offset.
export const sbToutes = async (chemin, { max = 20000, lire = sb } = {}) => {
  const PAGE = 1000;
  const toutes = [];
  for (let offset = 0; offset < max; offset += PAGE) {
    const page = await lire(`${chemin}&limit=${PAGE}&offset=${offset}`);
    if (!Array.isArray(page)) break;
    toutes.push(...page);
    if (page.length < PAGE) break;
  }
  // Une ligne ajoutée entre deux pages décale tout d'un cran : la dernière ligne d'une page
  // revient en tête de la suivante. On retire ces doublons (d'où `id` dans les select).
  const vus = new Set();
  return toutes.filter((l) => { if (l?.id == null) return true; if (vus.has(l.id)) return false; vus.add(l.id); return true; });
};

// Une longue liste d'identifiants : par paquets de 60, sinon l'adresse devient trop longue.
export const parPaquets = async (ids, lire, taille = 60) => {
  const uniques = [...new Set(ids.filter(Boolean))], paquets = [];
  for (let i = 0; i < uniques.length; i += taille) paquets.push(uniques.slice(i, i + taille));
  return (await Promise.all(paquets.map((p) => lire(p.join(","))))).flat().filter(Boolean);
};

// ── SESSION D'ÉCRITURE ─────────────────────────────────────────────────────────
// Une session permet d'ÉCRIRE (publier, commenter, aimer) seulement si elle porte un jeton.
// Le jeton dure 30 jours : l'appli peut afficher un joueur connecté dont le jeton est mort.
export const sessionPeutEcrire = () => {
  try { return !!localStorage.getItem("dp_token"); } catch { return false; }
};
// Le serveur a refusé le jeton : on l'oublie, et tous les écrans ouverts l'apprennent en même
// temps (une seule invitation à se reconnecter, et le texte en cours reste là).
const jetonRefuse = () => {
  try { localStorage.removeItem("dp_token"); } catch { /* stockage indisponible */ }
  try { window.dispatchEvent(new Event("dp-session")); } catch { /* hors navigateur */ }
};
export const estSessionExpiree = (e) => e?.status === 401;

// ── COMPTOIR SÉCURISÉ ──────────────────────────────────────────────────────────
// Commentaires, j'aime et publications passent par la fonction Edge `wall`, qui déduit l'auteur
// du JETON : un téléphone ne peut écrire qu'en SON nom. ⚠️ Plus de « chemin de secours » direct :
// la base le refuse depuis août 2026, et il cachait la vraie cause (session expirée).
export const callWall = async (action, payload = {}) => {
  let token = "";
  try { token = localStorage.getItem("dp_token") || ""; } catch { /* stockage indisponible */ }
  const res = await fetch(`${SB_URL}/functions/v1/wall`, {
    method: "POST", headers: ENTETES, body: JSON.stringify({ action, token, ...payload }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    if (res.status === 401) jetonRefuse();
    const e = new Error(data?.error || `wall ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return data;
};
