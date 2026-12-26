// ── ADRESSES D'UN PROFIL : fiche publique, « moi », QR code et lien partagé ────
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PREFIXE = "profil-joueur-";

export const pageJoueur = (id) => PREFIXE + id;
export const idDePage = (page) => (String(page).startsWith(PREFIXE) ? String(page).slice(PREFIXE.length) : null);

// Ma propre fiche publique → mon espace. On compare les identifiants, jamais les pseudos.
export const versMoi = (page, monId) => (monId != null && idDePage(page) === String(monId) ? "mon-profil" : page);

const PAGES_PROFIL = new Set(["mon-profil", "profil-stats", "profil-amis", "profil-badges", "profil-historique", "reglages", "modifier-profil"]);
export const estPageProfil = (page) => PAGES_PROFIL.has(page) || idDePage(page) != null;

// Lien partagé (QR code) : l'identifiant public, rien de la session.
export const lienProfil = (id, origine) => `${origine}/#j=${id}`;
export const idDeLien = (texte) => {
  const m = String(texte || "").match(/#j=([0-9a-f-]{36})(?:$|[&?#])/i);
  return m && UUID.test(m[1]) ? m[1].toLowerCase() : null;
};

// Page demandée par la fin d'une adresse partagée : profil (#j=), tournoi entre potes (#t=) ou
// match en direct (#d=). Le lien ne donne aucun droit de plus : l'écran vérifie qui peut regarder.
export const pageDeLien = (fragment) => {
  const f = String(fragment || "");
  if (f.startsWith("#t=")) return f.length > 3 ? `tournoi-potes-${f.slice(3)}` : null;
  const match = f.match(/^#d=([0-9a-f-]{36})$/i);
  if (match && UUID.test(match[1])) return `direct-${match[1].toLowerCase()}`;
  const id = idDeLien(f);
  return id ? pageJoueur(id) : null;
};

// Ce que lit le scanner : le nouveau QR (lien) ET les anciens, déjà imprimés ou enregistrés
// (JSON { app:"dartpoint", id, pseudo }). `pseudo` est null avec un lien : à relire par l'id.
export const lireQrProfil = (texte) => {
  const id = idDeLien(texte);
  if (id) return { id, pseudo: null };
  try {
    const d = JSON.parse(texte);
    return d && d.app === "dartpoint" && d.id ? { id: String(d.id), pseudo: d.pseudo || null } : null;
  } catch { return null; }
};
