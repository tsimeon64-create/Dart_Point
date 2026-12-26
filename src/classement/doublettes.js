// ── LES DOUBLETTES 2V2, REMISES DANS L'HISTORIQUE D'UN JOUEUR ──────────────────
// Jusqu'à la version 156, une doublette changeait le score de quatre joueurs SANS écrire de ligne dans
// drix_mouvements. Sa seule trace datée est sa carte du Comptoir (« A & B remportent… », « +28 DRIX /
// -28 DRIX »), avec des pseudos et pas d'identifiants. Depuis, elle écrit ses quatre lignes à la même
// heure que sa carte (ecrireDoublette.js) : la carte ne sert plus qu'aux anciennes, et aux lignes
// perdues. Le Classement, la courbe et les statistiques passent tous par ici.
import { lireCarte } from "../comptoir/modeles.js";
import { DRIX_DEPART } from "./grades.js";

export const FENETRE = 31 * 86400000;   // les cartes sont lues sur 31 jours : assez pour « 7 jours » et « Mois »
const num = (x) => Number(x) || 0;

// Une carte abîmée reste dans la liste, sans équipe : on sait qu'il s'est passé quelque chose.
export const cartesDoublettes = (posts) => (posts || []).flatMap((p) => {
  const c = lireCarte(p.contenu);
  return c.genre === "doublette" ? [{ date: num(p.date), equipes: c.drix ? [[c.gagnants, c.drix[0]], [c.perdants, c.drix[1]]] : [] }] : [];
});
// Un pseudo peut contenir « & » : on regarde le début ou la fin de l'équipe, on ne coupe pas.
const dans = (noms, pseudo) => noms.startsWith(`${pseudo.trimStart()} & `) || noms.endsWith(` & ${pseudo.trimEnd()}`);
const trouver = (cartes, pseudo) => (pseudo ? cartes.flatMap((carte) => carte.equipes.filter(([noms]) => dans(noms, String(pseudo))).map(([, variation]) => ({ carte, date: carte.date, variation }))) : []);
// La même heure, à la milliseconde, et aucun match à deux : c'est la ligne de cette carte.
export const heuresEcrites = (lignes) => (lignes || []).filter((m) => m.duel_id === null || m.duel_id === undefined).map((m) => num(m.date));
export const doublettesDe = (cartes, pseudo, lignes) => { const deja = new Set(heuresEcrites(lignes)); return trouver((cartes || []).filter((c) => !deja.has(c.date)), pseudo); };

// Rend les lignes de la plus vieille à la plus neuve, doublettes comprises, chacune avec son score
// d'avant et d'après. Une doublette n'est ajoutée que si elle explique un SAUT de score entre deux
// lignes : un pseudo repris par quelqu'un d'autre ne lui donne donc pas de points. `trous` : les
// moments où le score a bougé de `ecart` sans que les `cartes` trouvées suffisent à le dire.
export const completer = (mouvements, doublettes, drix, { debut = 0, luDepuis = Date.now() - FENETRE } = {}) => {
  const lignes = [], trous = [];
  let niveau = DRIX_DEPART, de = debut;
  const combler = (a, arrivee) => {
    if (niveau === null || arrivee === null) return;
    const ecart = arrivee - niveau, d = doublettes.filter((x) => x.date > de && x.date <= a).sort((x, y) => x.date - y.date), somme = d.reduce((s, x) => s + x.variation, 0);
    // Un saut plus grand que les cartes lues : le reste date d'avant la première carte lue.
    if (d.length && (somme === ecart || (ecart !== 0 && de < luDepuis))) {
      if (somme !== ecart) trous.push({ de, a: luDepuis, ecart: ecart - somme, cartes: [] });
      niveau = arrivee - somme;
      d.forEach(({ carte, date, variation }) => { lignes.push({ date, variation, drix_avant: niveau, drix_apres: niveau + variation, resultat: null, duel_id: null, carte }); niveau += variation; });
    } else if (ecart || d.length) trous.push({ de, a, ecart, cartes: d });
  };
  [...mouvements].sort((a, b) => num(a.date) - num(b.date)).forEach((m) => {
    const avant = m.drix_avant ?? null;
    combler(num(m.date), avant);
    lignes.push(m);
    niveau = m.drix_apres ?? (avant === null ? null : num(avant) + num(m.variation)); de = num(m.date);
  });
  combler(Infinity, drix);
  return { lignes, trous };
};
// Tout le parcours d'un joueur, remises à 1 000 comprises : pour la courbe et « Sur 7 jours ».
// doute(t) : son score a sauté autour de l'instant t et rien ne dit si c'était avant ou après.
// horsHistorique : il a joué des doublettes sans ligne, donc ses records tirés des seules lignes sont incomplets.
export const parcours = (mouvements, cartes, pseudo, drix, maintenant = Date.now()) => {
  const luDepuis = maintenant - FENETRE, { lignes, trous } = completer(mouvements || [], doublettesDe(cartes, pseudo, mouvements), drix, { luDepuis });
  return { lignes, doute: (t) => trous.some((x) => x.de < t && x.a > t && (!cartes || x.de >= luDepuis)), horsHistorique: trous.length > 0 || lignes.some((l) => l.carte) };
};
