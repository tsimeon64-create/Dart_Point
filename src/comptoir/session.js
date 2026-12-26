// ── PUIS-JE ÉCRIRE ? ───────────────────────────────────────────────────────────
// Un joueur peut être affiché connecté avec un jeton expiré. Tous les écrans posent la même
// question ici : une seule invitation à se reconnecter, et rien de ce qui est écrit ne se perd.
import { useSyncExternalStore } from "react";
import { sessionPeutEcrire } from "../base.js";
import { demanderConnexion } from "../refonte/destination.js";
import { confirmer } from "../uiConfirm.jsx";

const abonner = (f) => { window.addEventListener("dp-session", f); window.addEventListener("storage", f); return () => { window.removeEventListener("dp-session", f); window.removeEventListener("storage", f); }; };
export const usePeutEcrire = () => useSyncExternalStore(abonner, sessionPeutEcrire, () => false);

// Avant d'aimer, de commenter ou de publier. Rend true si on peut y aller.
export const verifierSession = async (joueur, pour, destination) => {
  if (joueur && sessionPeutEcrire()) return true;
  const oui = await confirmer(joueur ? `Reconnecte-toi pour ${pour}\nTa session a expiré. Retape ton mot de passe une fois : tu reviendras ici, et ton texte sera gardé.` : `Connecte-toi pour ${pour}\nTu reviendras ici juste après.`, { ok: joueur ? "Me reconnecter" : "Me connecter", annuler: "Plus tard" });
  if (oui) demanderConnexion(destination);
  return false;
};
