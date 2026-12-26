// ── BROUILLONS ─────────────────────────────────────────────────────────────────
// Un texte commencé survit à un changement d'onglet, à une reconnexion et à un rechargement.
// Il est rangé par JOUEUR et par endroit : un autre compte ne le voit jamais, et un message
// pour les amis ne devient pas public. Rien ne part tout seul.
// `garder` : retenir le choix même sans texte (« Mes amis » choisi dans Général).
const cle = (joueurId, lieu) => `dp_brouillon|${joueurId}|${lieu}`;
const photos = new Map();   // trop lourdes pour le stockage du téléphone : gardées tant que l'appli reste ouverte

export const lireBrouillon = (joueurId, lieu) => {
  if (!joueurId) return null;
  try {
    const d = JSON.parse(sessionStorage.getItem(cle(joueurId, lieu)) || "null");
    return d && { ...d, photo: photos.get(cle(joueurId, lieu)) || null };
  } catch { return null; }
};
export const garderBrouillon = (joueurId, lieu, { texte = "", photo = null, ...reste }) => {
  if (!joueurId) return;
  const c = cle(joueurId, lieu);
  if (!texte.trim() && !photo && !reste.garder) { oublierBrouillon(joueurId, lieu); return; }
  if (photo) photos.set(c, photo); else photos.delete(c);
  try { sessionStorage.setItem(c, JSON.stringify({ texte, avecPhoto: !!photo, ...reste })); } catch { /* stockage plein ou indisponible */ }
};
export const oublierBrouillon = (joueurId, lieu) => {
  photos.delete(cle(joueurId, lieu));
  try { sessionStorage.removeItem(cle(joueurId, lieu)); } catch { /* rien */ }
};
