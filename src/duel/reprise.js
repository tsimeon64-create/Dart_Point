// ── LES RÉSULTATS PAS ENCORE PARTIS : QUAND LES RENVOYER ───────────────────────
// Un match fini sans réseau est rangé sur le téléphone (dp_fin_…, voir finDuel.js). On réessaie à
// l'ouverture de l'appli, au retour du réseau, au retour sur l'appli, et chaque minute tant qu'il en reste.
// Pareil pour une contestation coupée en route (dp_conteste_…, voir contester.js) : les DRIX se rendent tout seuls.
// Et pour un speedrun du jour terminé sans réseau (dp_sr_fin_…, voir speedrun/partie.js).
import { contestationsEnAttente, terminerContestations } from "./contester.js";
import { finsEnAttente, reprendreFins } from "./finDuel.js";
import { texteDuree } from "../refonte/defisJour.js";
import { JEUX } from "../speedrun/jeux.js";
import { enAttente, reprendreSpeedruns } from "../speedrun/partie.js";

// `annoncer(texte)` : le joueur est ailleurs dans l'appli, on lui dit que son match a fini par partir.
export const surveillerFins = (annoncer) => {
  const passer = async () => {
    if (document.hidden || navigator.onLine === false) return;
    if (finsEnAttente().length) for (const { noms, scores } of await reprendreFins()) annoncer(`Match enregistré : ${noms[0]} ${scores[0]} – ${scores[1]} ${noms[1]}`);
    if (contestationsEnAttente().length && await terminerContestations()) annoncer("Match contesté : tout est remis en ordre.");
    if (enAttente().length) for (const e of await reprendreSpeedruns()) annoncer(`${JEUX[e.cle].nom} enregistré : ${texteDuree(e.corps.temps_ms)}, +5 DRIX`);
  };
  const debut = setTimeout(passer, 3000), minute = setInterval(passer, 60000);   // l'accueil d'abord
  window.addEventListener("online", passer); document.addEventListener("visibilitychange", passer);
  return () => { clearTimeout(debut); clearInterval(minute); window.removeEventListener("online", passer); document.removeEventListener("visibilitychange", passer); };
};
