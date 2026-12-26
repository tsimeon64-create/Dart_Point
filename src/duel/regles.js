// ── RÈGLES DE SAISIE D'UN 501 / 301 / 701 (sans React, sans réseau) ────────────
// Le moteur reste dans Scoreur (AppJeux.jsx) : ici, seulement ce qui se calcule. Rien n'est inventé :
// une volée refusée est une volée que trois fléchettes ne peuvent pas faire.
import { doublesPossiblesFinish } from "../voleeFlechettes.js";
import { ecrireSortie, sortieConseillee } from "../direct/finition.js";

const UNE = (() => { const s = new Set([25, 50]); for (let i = 1; i <= 20; i++) [i, 2 * i, 3 * i].forEach((x) => s.add(x)); return s; })();
const plus = (a) => { const s = new Set(); a.forEach((x) => UNE.forEach((y) => s.add(x + y))); return s; };
const EN = { 1: UNE, 2: plus(UNE) }; EN[3] = plus(EN[2]);   // totaux possibles sans fléchette ratée
const NOMBRES = [1, 2, 3];

// Trois fléchettes, ratés compris : 163, 166, 169, 172, 173, 175, 176, 178 et 179 n'existent pas.
export const voleePossible = (n) => Number.isInteger(n) && n >= 0 && (n === 0 || NOMBRES.some((k) => EN[k].has(n)));

// En combien de fléchettes cette volée a-t-elle pu finir la manche (les premières ont pu rater) ? [] = impossible.
export const flechettesPossibles = (val, doubleOut = true) =>
  NOMBRES.filter((n) => (doubleOut ? doublesPossiblesFinish(val, n).size > 0 : NOMBRES.some((k) => k <= n && EN[k].has(val))));
export const finitPossible = (reste, doubleOut = true) => flechettesPossibles(reste, doubleOut).length > 0;

// La saisie en cours, dite avant de valider. `saisie` : le texte tapé (« » = rien, « 0 » = zéro tapé).
export const previsionReste = (reste, saisie, doubleOut = true) => {
  if (saisie === "" || saisie == null) return null;
  const val = Number(saisie), apres = reste - val;
  if (!Number.isInteger(val) || val < 0) return { val, etat: "refus", raison: "Ce score n'est pas un nombre." };
  if (val > 180) return { val, etat: "refus", raison: "180 est le maximum avec trois fléchettes." };
  if (!voleePossible(val)) return { val, etat: "refus", raison: `${val} est impossible avec trois fléchettes.` };
  if (apres === 0 && !finitPossible(val, doubleOut)) {
    // `nulle` : la seule façon d'être arrivé là, c'est une volée qui ne compte pas. On le propose, on ne bloque pas.
    return { val, etat: "refus", nulle: true, raison: `${val} ne peut pas finir ${doubleOut ? "sur un double " : ""}en trois fléchettes. Sans double, c'est une volée nulle.` };
  }
  if (apres < 0) return { val, etat: "bust", reste, raison: `Bust : ${val} dépasse les ${reste} restants. Le reste ne change pas.` };
  if (apres === 1) return { val, etat: "bust", reste, raison: `Bust : il resterait 1${doubleOut ? ", impossible à finir" : ""}. Le reste ne change pas.` };
  return { val, etat: apres === 0 ? "sortie" : "score", reste: apres };
};

// « T20 · 1 · D20 ». En sortie simple, aucune route en double n'est imposée : on n'en propose pas.
export const routeDe = (reste, flechettes = 3, doubleOut = true) => (doubleOut ? sortieConseillee(reste, flechettes) : null);
export const routeEcrite = (reste, flechettes, doubleOut) => { const r = routeDe(reste, flechettes, doubleOut); return r ? ecrireSortie(r) : null; };
// Le double sur lequel finit la route conseillée, en clé « 1 »…« 20 » ou « B ». Une idée, jamais un choix fait à la place du joueur.
export const doubleConseille = (val) => { const d = sortieConseillee(val, 3)?.at(-1); return !d ? null : d === "Bull" ? "B" : d.slice(1); };
export const nomDouble = (cle) => (cle == null ? null : cle === "B" ? "Bull" : `D${cle}`);
export const enToutesLettres = (cle) => (cle === "B" ? "Double bull" : `Double ${cle}`);

// Qui vient de jouer, et combien ? La photo est prise AVANT la volée : elle dit le joueur, l'état actuel dit le score.
// `scorePrecedent` ne convient pas : il garde la valeur tapée après un bust, et disparaît à chaque manche.
export const derniereVolee = (historique, joueurs) => {
  const photo = historique?.[historique.length - 1], i = photo?.actifIdx, avant = photo?.joueurs?.[i], apres = joueurs?.[i];
  if (!avant || !apres) return null;
  const bust = (apres.busts || 0) > (avant.busts || 0);
  if (!bust && (apres.tours?.length || 0) <= (avant.tours?.length || 0)) return null;   // photo prise, volée pas encore jouée
  return { joueur: i, nom: apres.nom, bust, points: bust ? null : apres.tours.at(-1) };
};

// ── Ce qu'une manche peut valoir, au mieux ─────────────────────────────────────
// 501 en 9 fléchettes, 301 en 6, 701 en 12. Au-dessus, le nombre de fléchettes saisi est faux.
const AU_MIEUX = { 301: 6, 501: 9, 701: 12 };
export const flechettesMini = (mode) => AU_MIEUX[Number(mode)] || null;
export const moyenneMaxi = (mode) => { const n = flechettesMini(mode); return n ? (Number(mode) * 3) / n : 180; };
