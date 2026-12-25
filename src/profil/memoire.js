// ── MÉMOIRE DES ÉCRANS : retrouver son onglet, ses filtres et sa place ─────────
// L'appli recrée chaque écran à chaque changement de page. Ici, on garde ce qu'il faut pour le
// remettre comme il était quand on y REVIENT ; une ouverture normale repart de zéro.
// Rien n'est écrit sur le téléphone, et tout est effacé à la déconnexion.
import { useCallback, useState } from "react";

const MAX = 40;
const ecrans = new Map();   // page → { y, etats }
const fiche = (page) => {
  if (!ecrans.has(page)) {
    if (ecrans.size >= MAX) ecrans.delete(ecrans.keys().next().value);
    ecrans.set(page, { y: 0, etats: {} });
  }
  return ecrans.get(page);
};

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
  arreter = () => {
    vue.disconnect(); clearTimeout(fin); GESTES.forEach((g) => window.removeEventListener(g, lacher));
    arreter = null;
  };
  const lacher = () => arreter?.();
  GESTES.forEach((g) => window.addEventListener(g, lacher, { passive: true }));
  vue.observe(document.body);
};
