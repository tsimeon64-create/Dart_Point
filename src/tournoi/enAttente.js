// ── LES RÉSULTATS GARDÉS SUR LE TÉLÉPHONE ─────────────────────────────────────
// Le scoreur efface son brouillon dès la fin du match. Le résultat est donc écrit ici AVANT de partir vers
// le serveur : fermer l'appli sans réseau ne le perd plus, le tournoi le renvoie à la prochaine ouverture.
import { dbTP } from "./base.js";
import { chezMoi } from "./donnees.js";
import { avecDelai, enregistrerScore } from "./saisie.js";

const CLE = "dp_tp_fins", lire = () => { try { const l = JSON.parse(chezMoi.lire(CLE) || "[]"); return Array.isArray(l) ? l.filter((x) => x?.match?.id) : []; } catch { return []; } };
export const finsGardees = (tid) => lire().filter((x) => x.match.tournoi_id === tid);
export const oublierFin = (id) => { const l = lire().filter((x) => x.match.id !== id); chezMoi.ecrire(CLE, l.length ? JSON.stringify(l) : null); };
export const garderFin = (fin) => { try { localStorage.setItem(CLE, JSON.stringify([...lire().filter((x) => x.match.id !== fin.match.id), fin])); return true; } catch { return false; } };
// Le renvoi regarde d'abord ce que la base contient : un résultat déjà arrivé n'est pas compté deux fois.
// En cas de désaccord (« conflit »), la fin reste gardée : c'est à quelqu'un de choisir.
export const envoyerFin = async (fin, vu = fin.match) => {
  const r = await avecDelai(enregistrerScore(dbTP, { match: fin.match, score1: fin.score1, score2: fin.score2, extra: fin.extra, vu }));
  if (r.etat !== "conflit") oublierFin(fin.match.id);
  return r;
};
