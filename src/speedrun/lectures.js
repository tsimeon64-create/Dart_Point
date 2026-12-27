// ── LIRE LE CLASSEMENT ET LES RECORDS ──────────────────────────────────────────
import { sb, sbToutes } from "../base.js";
import { trierClassement } from "../classementSpeedrun.js";
import { JEUX } from "./jeux.js";
import { voleesDuJour } from "./scoreur.js";

// Le tri est celui du serveur : le temps au millième, puis le premier parti. L'affichage ne le change jamais.
export const lireClassement = async (cle, jour) => trierClassement(await sbToutes(`${JEUX[cle].table}?date_jour=eq.${jour}&select=id,joueur_id,joueur_pseudo,temps_ms,erreurs,statut,rewarded&order=temps_ms.asc,id.asc`));

// Le Scoreur a de 4 à 12 volées selon le jour : on ne compare que des jours de même longueur, sinon le record
// du jour le plus court serait imbattable.
export const nbVolees = (cle, jour) => (cle === "scoreur" ? voleesDuJour(jour).length : null);
export const lireRecord = async (cle, joueurId, jour) => {
  const nb = nbVolees(cle, jour);
  const l = await sb(`${JEUX[cle].table}?joueur_id=eq.${joueurId}&statut=eq.termine&temps_ms=gt.0&date_jour=neq.${jour}${nb ? `&nb_volees=eq.${nb}` : ""}&select=temps_ms,date_jour&order=temps_ms.asc,id.asc&limit=1`);
  if (!Array.isArray(l)) throw new Error("record illisible");
  return l[0]?.temps_ms ?? null;
};
// Une lecture secondaire ratée ne bloque rien : undefined, et l'écran n'en parle pas.
export const sinon = (promesse) => Promise.resolve(promesse).catch(() => undefined);
