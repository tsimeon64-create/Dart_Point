// ── MÉMOIRE DES ÉCRANS : retrouver son onglet, ses filtres et sa place ─────────
// L'appli recrée chaque écran à chaque changement de page. Ici, on garde ce qu'il faut pour le
// remettre comme il était quand on y REVIENT ; une ouverture normale repart de zéro.
// Rien n'est écrit sur le téléphone, et tout est effacé à la déconnexion.
import { useCallback, useState } from "react";

const MAX = 40;
const ecrans = new Map();   // page → { y, etats }
export const etatGarde = (page, cle) => ecrans.get(page)?.etats[cle];   // lu depuis un autre écran
const fiche = (page) => {
  if (!ecrans.has(page)) {
    if (ecrans.size >= MAX) ecrans.delete(ecrans.keys().next().value);
    ecrans.set(page, { y: 0, etats: {} });
  }
  return ecrans.get(page);
};

// Écrit tout de suite, même si l'écran se ferme dans la foulée (« j'ouvre ce joueur »).
export const garderEtat = (page, cle, valeur) => { fiche(page).etats[cle] = valeur; };

export const quitterEcran = (page, y) => { fiche(page).y = Math.max(0, Math.round(y) || 0); };
export const ouvrirEcran = (page) => { ecrans.delete(page); };   // ouverture neuve
export const positionDe = (page) => ecrans.get(page)?.y || 0;
export const viderEcrans = () => { ecrans.clear(); arreter?.(); };

// Comme useState, mais l'écran le retrouve au retour.
export const useEtatEcran = (page, cle, defaut) => {
  const [v, setV] = useState(() => { const e = ecrans.get(page)?.etats; return e && cle in e ? e[cle] : defaut; });
  const poser = useCallback((x) => setV((avant) => {
    const n = typeof x === "function" ? x(avant) : x;
    fiche(page).etats[cle] = n;
    return n;
  }), [page, cle]);
  return [v, poser];
};

// Le défi Cricket en attente est gardé sur le téléphone. On l'oublie dès qu'on le quitte : sinon le
// prochain Cricket ouvert depuis les jeux repartait sur ce vieux défi. « Reprendre » le remet.
export const oublierDefiCricket = (duelId = null) => {
  try {
    if (duelId === null || JSON.parse(localStorage.getItem("dp_cricket_duel") || "null")?.duelId === duelId) localStorage.removeItem("dp_cricket_duel");
  } catch { /* stockage indisponible */ }
};

// Fenêtres ouvertes : le « Retour » du téléphone ferme la dernière, au lieu de quitter l'écran.
const fenetres = [];
export const inscrireFenetre = (fermer) => {
  fenetres.push(fermer);
  return () => { const i = fenetres.indexOf(fermer); if (i >= 0) fenetres.splice(i, 1); };
};
export const fermerFenetre = () => { const f = fenetres[fenetres.length - 1]; f?.(); return !!f; };

// Redescendre où l'on était. Les données arrivent après l'écran : on attend qu'il soit assez
// long, 3 secondes au plus, et on lâche tout de suite si le joueur touche l'écran.
let arreter = null;
const GESTES = ["wheel", "touchstart", "pointerdown", "keydown"];
export const remettrePosition = (y) => {
  arreter?.();
  try { window.scrollTo(0, 0); } catch { /* rien */ }
  if (!(y > 0) || typeof ResizeObserver === "undefined") return;
  const essai = () => { if (document.documentElement.scrollHeight - window.innerHeight >= y) window.scrollTo(0, y); };
  const vue = new ResizeObserver(essai);
  const fin = setTimeout(() => arreter?.(), 3000);
  const lacher = () => arreter?.();
  // Juste après l'événement en cours : la flèche qui vient de changer d'onglet remonte encore jusqu'à
  // la fenêtre, et passerait pour un geste du joueur.
  const pose = setTimeout(() => GESTES.forEach((g) => window.addEventListener(g, lacher, { passive: true })), 0);
  arreter = () => {
    vue.disconnect(); clearTimeout(fin); clearTimeout(pose); GESTES.forEach((g) => window.removeEventListener(g, lacher));
    arreter = null;
  };
  vue.observe(document.body);
};
