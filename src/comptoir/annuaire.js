// ── QUI EST QUI : pseudo, photo et identifiant des joueurs affichés ────────────
// Une photo pèse ~40 Ko : on ne la lit qu'une fois par joueur, et jamais avec chaque message.
import { parPaquets, sb } from "../base.js";
import { creerMagasin, useMagasin } from "./magasin.js";

const magasin = creerMagasin({ parId: {}, parNom: {} });
const enRoute = new Set();
const COLONNES = "select=id,pseudo,photo";

const ranger = (joueurs) => magasin.poser((e) => {
  const parId = { ...e.parId }, parNom = { ...e.parNom };
  joueurs.forEach((j) => { if (j?.id) { parId[j.id] = j; if (j.pseudo) parNom[j.pseudo] = j; } });
  return { parId, parNom };
});
export const connaitre = async ({ ids = [], noms = [] }, lire = sb) => {
  const e = magasin.lire(), aLire = (l, connus) => [...new Set(l.filter((x) => x && !(x in connus) && !enRoute.has(x)))];
  const i = aLire(ids, e.parId), n = aLire(noms.filter((x) => typeof x === "string"), e.parNom);
  if (!i.length && !n.length) return;
  [...i, ...n].forEach((x) => enRoute.add(x));
  try {
    const lots = await Promise.all([
      parPaquets(i, (l) => lire(`joueurs?id=in.(${l})&${COLONNES}`)),
      // Un pseudo peut contenir une virgule ou un guillemet : toujours entre guillemets, protégés.
      parPaquets(n.map((x) => encodeURIComponent(`"${x.replace(/[\\"]/g, "\\$&")}"`)), (l) => lire(`joueurs?pseudo=in.(${l})&${COLONNES}`), 30),
    ]);
    ranger(lots.flat());
  } catch { /* sans photo, les initiales s'affichent */ }
  finally { [...i, ...n].forEach((x) => enRoute.delete(x)); }
};
export const seConnaitre = (j) => { if (j?.id) ranger([{ id: j.id, pseudo: j.pseudo, photo: j.photo || null }]); };
export const useAnnuaire = () => useMagasin(magasin);
export const useJoueur = (id, nom) => useMagasin(magasin, (e) => e.parId[id] || (id ? null : e.parNom[nom]) || null);
