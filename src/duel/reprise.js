// ── LES RÉSULTATS PAS ENCORE PARTIS : QUAND LES RENVOYER ───────────────────────
// Un match fini sans réseau est rangé sur le téléphone (dp_fin_…, voir finDuel.js). On réessaie à
// l'ouverture de l'appli, au retour du réseau, au retour sur l'appli, et chaque minute tant qu'il en reste.
// Pareil pour une contestation coupée en route (dp_conteste_…, voir contester.js) : les DRIX se rendent tout seuls.
import { contestationsEnAttente, terminerContestations } from "./contester.js";
import { finsEnAttente, reprendreFins } from "./finDuel.js";

// `annoncer(texte)` : le joueur est ailleurs dans l'appli, on lui dit que son match a fini par partir.
export const surveillerFins = (annoncer) => {
  const passer = async () => {
    if (document.hidden || navigator.onLine === false) return;
    if (finsEnAttente().length) for (const { noms, scores } of await reprendreFins()) annoncer(`Match enregistré : ${noms[0]} ${scores[0]} – ${scores[1]} ${noms[1]}`);
    if (contestationsEnAttente().length && await terminerContestations()) annoncer("Match contesté : tout est remis en ordre.");
  };
  const debut = setTimeout(passer, 3000), minute = setInterval(passer, 60000);   // l'accueil d'abord
  window.addEventListener("online", passer); document.addEventListener("visibilitychange", passer);
  return () => { clearTimeout(debut); clearInterval(minute); window.removeEventListener("online", passer); document.removeEventListener("visibilitychange", passer); };
};
