// ── LECTURES DU CLASSEMENT ─────────────────────────────────────────────────────
// Ce fichier ne fait QUE lire. Une panne remonte toujours : jamais de faux « 0 classé ».
import { parPaquets, sb, sbToutes } from "../base.js";
import { composer, estClasse, joueursAvecMatch, ordonner, visible } from "./calculs.js";
import { FENETRE, cartesDoublettes } from "./doublettes.js";
import { DRIX_DEPART } from "./grades.js";

const JOUEURS = "joueurs?order=drix.desc,pseudo.asc,id.asc&select=id,pseudo,drix,bar_slug,asso_slug,anonymise";   // sans photo : 40 Ko chacune
const COLONNES = "select=id,joueur_id,variation,resultat,date,duel_id,drix_avant";
const HORS_SAISON = "or=(resultat.is.null,resultat.neq.saison)";   // la remise à 1 000 n'est pas un résultat
const RECOUVREMENT = 86400000;   // une ligne porte l'heure du téléphone qui l'écrit : on relit toujours la dernière journée

// Début de la saison en cours = la dernière remise à 1 000 (ligne « saison », écrite par la clôture).
export const lireDebut = () => sb("drix_mouvements?resultat=eq.saison&order=date.desc&limit=1&select=date").then((r) => Number(r?.[0]?.date) || 0);

// Les mouvements de la saison pèsent ~350 Ko : lus une fois, puis seulement les nouveaux.
let garde = null;   // { debut, par: Map(id → mouvement), jusqua }
export const oublierClassement = () => { garde = null; tiroir = null; };
const lireMouvementsSaison = async (debut) => {
  const suite = garde?.debut === debut ? garde : null, depuis = suite ? Math.max(debut, suite.jusqua - RECOUVREMENT) : debut;
  const l = await sbToutes(`drix_mouvements?${HORS_SAISON}${depuis ? `&date=gte.${depuis}` : ""}&order=date.desc,id.desc&${COLONNES}`);
  const par = new Map(suite?.par);
  l.forEach((m) => par.set(m.id, m));
  garde = { debut, par, jusqua: Math.min(Date.now(), l.reduce((a, m) => Math.max(a, Number(m.date) || 0), suite?.jusqua || 0)) };
  return [...par.values()];
};

// Les cartes des doublettes du mois (0 à quelques-unes). En panne : null, et personne n'invente de place.
let tiroir = null;
export const lireCartes = () => {
  if (!tiroir || Date.now() - tiroir.t > 15000) {
    const depuis = Date.now() - FENETRE;
    const p = sbToutes(`wall_posts?date=gte.${depuis}&contenu=like.${encodeURIComponent("👥 Doublette 2v2")}*&order=date.desc,id.desc&select=id,date,contenu`)
      .then((l) => ({ cartes: cartesDoublettes(l), luDepuis: depuis }), () => { tiroir = null; return { cartes: null, luDepuis: depuis }; });
    tiroir = { t: Date.now(), p };
  }
  return tiroir.p;
};

export const lireClassement = async () => {
  const [joueurs, [debut, mouvements], lues] = await Promise.all([sbToutes(JOUEURS), lireDebut().then(async (d) => [d, await lireMouvementsSaison(d)]), lireCartes()]);
  return { ...composer({ joueurs, mouvements, debut, ...lues }), mouvements, luA: Date.now() };
};

export const lireAmis = (id) => sb(`amis?or=(joueur_id.eq.${id},ami_id.eq.${id})&statut=eq.accepte&select=joueur_id,ami_id`)
  .then((l) => (l || []).map((a) => (a.joueur_id === id ? a.ami_id : a.joueur_id)));

export const lireArchives = () => sbToutes("drix_historique?order=saison.desc,classement.asc,id.asc&select=id,saison,classement,joueur_id,joueur_pseudo,score_final,asso_slug,parties,victoires");

// Mes dix derniers mouvements, remise à 1 000 comprise (elle est dite comme telle à l'écran).
export const lireDerniers = (id) => sb(`drix_mouvements?joueur_id=eq.${id}&order=date.desc,id.desc&limit=10&select=id,date,variation,drix_avant,drix_apres,resultat,adversaire_pseudo,duel_id`).then((l) => l || []);

// ── La place d'un joueur, pour sa fiche : la même que dans le Classement ───────
// Sans relire toute la saison : seuls les joueurs à 1 000 tout rond ont besoin qu'on cherche un match.
let place = null;
export const lireClasses = () => {
  if (!place || Date.now() - place.t > 30000) {
    const p = Promise.all([sbToutes(JOUEURS), lireDebut()]).then(async ([joueurs, debut]) => {
      const vus = joueurs.filter(visible), douteux = vus.filter((j) => (j.drix ?? DRIX_DEPART) === DRIX_DEPART).map((j) => j.id);
      const lire = (qui) => sbToutes(`drix_mouvements?${qui}&duel_id=not.is.null${debut ? `&date=gte.${debut}` : ""}&order=date.desc,id.desc&select=id,joueur_id,resultat,duel_id`);
      // Les annulations de TOUS : une Rivalité annulée n'a de ligne « annule » que chez qui avait gagné.
      const [l, annules] = await Promise.all([parPaquets(douteux, (ids) => lire(`joueur_id=in.(${ids})&${HORS_SAISON}`)), lire("resultat=eq.annule")]);
      const matchs = joueursAvecMatch([...l, ...annules]);
      return ordonner(vus).filter((j) => estClasse(j, matchs)).map((j) => String(j.id));
    });
    place = { t: Date.now(), p };
    p.catch(() => { place = null; });
  }
  return place.p;
};
export const oublierPlaces = () => { place = null; };
export const lireRang = async (id) => {
  const ids = await lireClasses(), i = ids.indexOf(String(id));
  return { position: i >= 0 ? i + 1 : null, total: ids.length };
};
