import { useCallback, useEffect, useState } from "react";
import { lireMesDefis, nbFaits } from "./defisJour";

// État des défis du jour du joueur : { etat: "visiteur" | "charge" | "ok" | "erreur", mes, faits, recharger }.
// Relu à l'ouverture de l'écran et au retour sur l'appli (la journée a pu changer entre-temps).
export const useDefisDuJour = (joueurId, lire) => {
  const [r, setR] = useState({ etat: joueurId ? "charge" : "visiteur", mes: null });
  const recharger = useCallback(() => {
    if (!joueurId) { setR({ etat: "visiteur", mes: null }); return; }
    lireMesDefis(lire, joueurId)
      .then((mes) => setR({ etat: "ok", mes }))
      .catch(() => setR((avant) => (avant.etat === "ok" ? avant : { etat: "erreur", mes: null })));
  }, [joueurId, lire]);
  useEffect(() => {
    recharger();
    const visible = () => { if (document.visibilityState === "visible") recharger(); };
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [recharger]);
  return { ...r, faits: nbFaits(r.mes), recharger };
};
