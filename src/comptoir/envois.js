// ── UN ENVOI EN COURS SURVIT À L'ÉCRAN ─────────────────────────────────────────
// Changer d'onglet recrée l'éditeur. Si le verrou vivait dans l'écran, le message en route
// reviendrait comme « pas envoyé » et partirait deux fois. Ici, il est rangé par joueur et par
// endroit, comme le brouillon.
import { creerMagasin, useMagasin } from "./magasin.js";

const m = creerMagasin({});
export const envoyerUneFois = async (cle, f) => {
  if (m.lire()[cle]) return;
  m.poser((e) => ({ ...e, [cle]: true }));
  try { await f(); } finally { m.poser((e) => ({ ...e, [cle]: false })); }
};
export const useEnvoiGarde = (joueurId, lieu) => {
  const cle = `${joueurId || ""}|${lieu}`, enCours = useMagasin(m, (e) => !!e[cle]);
  return [enCours, (f) => envoyerUneFois(cle, f)];
};
