import { useCallback, useEffect, useRef, useState } from "react";
import { lireMesDefis, nbFaits } from "./defisJour";

// État des défis du jour du joueur : { etat: "visiteur" | "charge" | "ok" | "erreur", mes, faits, recharger }.
// Relu à l'ouverture de l'écran et au retour sur l'appli (la journée a pu changer entre-temps).
export const useDefisDuJour = (joueurId, lire) => {
  const [r, setR] = useState({ etat: joueurId ? "charge" : "visiteur", mes: null });
  const demande = useRef(0);   // une réponse arrivée après un changement de joueur est ignorée
  const recharger = useCallback(() => {
    const n = ++demande.current, garder = (f) => (v) => { if (n === demande.current) f(v); };
    if (!joueurId) { setR({ etat: "visiteur", mes: null }); return; }
    lireMesDefis(lire, joueurId)
      .then(garder((mes) => setR({ etat: "ok", mes })))
      .catch(garder(() => setR((avant) => (avant.etat === "ok" ? avant : { etat: "erreur", mes: null }))));
  }, [joueurId, lire]);
  useEffect(() => {
    recharger();
    const visible = () => { if (document.visibilityState === "visible") recharger(); };
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [recharger]);
  return { ...r, faits: nbFaits(r.mes), recharger };
};
