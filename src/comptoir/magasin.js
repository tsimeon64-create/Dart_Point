// Un petit état partagé hors de React : plusieurs écrans l'écoutent, un seul le remplit.
import { useSyncExternalStore } from "react";
export const creerMagasin = (depart) => {
  let etat = depart; const ecoute = new Set();
  return {
    lire: () => etat,
    poser: (f) => { const n = typeof f === "function" ? f(etat) : f; if (n !== etat) { etat = n; ecoute.forEach((g) => g()); } },
    abonner: (g) => { ecoute.add(g); return () => ecoute.delete(g); },
  };
};
export const useMagasin = (m, choisir = (x) => x) => useSyncExternalStore(m.abonner, () => choisir(m.lire()), () => choisir(m.lire()));
