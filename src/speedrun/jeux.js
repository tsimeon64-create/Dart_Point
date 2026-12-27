// ── LES DEUX SPEEDRUNS : LEUR FICHE, LEUR JOURNÉE ──────────────────────────────
// Fichier PUR : node tests/speedrun-regles.test.mjs
// ⚠️ Les deux jeux ne changent pas de jour au même moment. Le Finish suit l'heure universelle (en France, il
// change à 1 h l'hiver et à 2 h l'été), le Scoreur suit l'heure du téléphone (minuit). La base et la
// récompense du vainqueur comptent ainsi depuis le début : ici, on le DIT au joueur au lieu de le cacher.
import { jourFinish, jourScoreur } from "../refonte/defisJour.js";

export const JEUX = {
  finish: { cle: "finish", autre: "scoreur", nom: "Finish Speedrun", court: "Finish", table: "chrono_finish_scores", jour: jourFinish, page: "chrono-finish", classement: "classement-finish", image: "sr-chrono" },
  scoreur: { cle: "scoreur", autre: "finish", nom: "Scoreur Speedrun", court: "Scoreur", table: "chrono_scoreur_scores", jour: jourScoreur, page: "chrono-scoreur", classement: "classement-scoreur", image: "sr-calculatrice" },
};
export const PAGES_DEFIS = "defis-jour", PAGE_LIBRE = "speedrun-libre";
export const jeuDePage = (p) => Object.values(JEUX).find((j) => j.page === p)?.cle ?? null;
export const jeuDeClassement = (p) => Object.values(JEUX).find((j) => j.classement === p)?.cle ?? null;
export const estPageSpeedrun = (p) => p === PAGE_LIBRE || !!jeuDePage(p) || !!jeuDeClassement(p);

const morceaux = (jour) => jour.split("-").map(Number);
export const decaler = (jour, n) => { const [a, m, j] = morceaux(jour); return new Date(Date.UTC(a, m - 1, j + n)).toISOString().slice(0, 10); };
export const veille = (jour) => decaler(jour, -1);
// L'instant où le défi de ce jour se ferme, puis cette heure écrite pour ce téléphone : « minuit », « 1 h ».
export const finDuDefi = (cle, jour) => { const [a, m, j] = morceaux(jour); return cle === "finish" ? new Date(Date.UTC(a, m - 1, j + 1)) : new Date(a, m - 1, j + 1); };
export const heureDeFin = (cle, jour) => {
  const d = finDuDefi(cle, jour), h = d.getHours(), min = d.getMinutes();
  return !h && !min ? "minuit" : `${h} h${min ? ` ${String(min).padStart(2, "0")}` : ""}`;
};
export const jourFini = (cle, jour, maintenant = Date.now()) => maintenant >= finDuDefi(cle, jour).getTime();
export const dateEcrite = (jour, options = { day: "numeric", month: "long" }) => { const [a, m, j] = morceaux(jour); return new Date(a, m - 1, j).toLocaleDateString("fr-FR", options).replace(/^1 /, "1ᵉʳ "); };
