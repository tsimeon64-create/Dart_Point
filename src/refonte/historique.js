// ── HISTORIQUE DES PAGES (bouton « Retour » de l'écran et du téléphone) ────────
const MAX = 60;

// Aller vers `p`. Si `p` est la page d'où l'on vient, c'est un RETOUR : on dépile, au lieu
// d'empiler (sinon le retour du téléphone faisait revenir dans le jeu qu'on venait de quitter).
export const empiler = (h, p) => {
  if (h[h.length - 1] === p) return h;
  if (h.length > 1 && h[h.length - 2] === p) return h.slice(0, -1);
  return [...h.slice(-(MAX - 1)), p];
};

// Changer d'onglet : la page courante est remplacée, « Retour » quitte donc l'écran.
export const remplacer = (h, p) => {
  const base = h.slice(0, -1);
  return base[base.length - 1] === p ? base : [...base, p];
};

// Revenir en arrière en sautant les pages refusées (jeux terminés, connexion).
export const reculer = (h, refuser) => {
  let n = h.slice(0, -1);
  while (n.length > 1 && refuser(n[n.length - 1])) n = n.slice(0, -1);
  return n.length && !refuser(n[n.length - 1]) ? n : ["home"];
};
