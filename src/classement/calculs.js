// ── LE CLASSEMENT DRIX : QUI EST CLASSÉ, À QUELLE PLACE, ET CE QUI A BOUGÉ ─────
// Que du calcul : aucune lecture ici (voir lectures.js), pour que les tests tournent sans réseau.
import { DRIX_DEPART } from "./grades.js";

export const SEMAINE = 7 * 86400000;
const num = (x) => Number(x) || 0;

// ── Saisons ────────────────────────────────────────────────────────────────────
// De début septembre à fin août. Une saison porte le numéro de l'année où elle se termine :
// septembre 2026 → août 2027 = 2027, écrite « 2026-2027 ». La toute première (janvier → septembre
// 2026) est archivée sous 2026 et s'écrit « 2026 ». La clôture se fait par SQL (saison_2_cloture.sql).
export const numeroSaison = (d = new Date()) => (d.getMonth() >= 8 ? d.getFullYear() + 1 : d.getFullYear());
export const libelleSaison = (n) => (Number(n) <= 2026 ? String(n) : `${Number(n) - 1}-${n}`);

// ── Qui est classé ─────────────────────────────────────────────────────────────
// La règle de la clôture officielle, mot pour mot : au moins un vrai match classé de la saison (non
// annulé), OU des DRIX qui ont quitté 1 000. Comptes supprimés et compte de test écartés.
const COMPTES_TEST = new Set(["Toto"]);
export const visible = (j) => !!j && !j.anonymise && !COMPTES_TEST.has(j.pseudo);
export const estClasse = (j, matchs) => visible(j) && (num(j.drix ?? DRIX_DEPART) !== DRIX_DEPART || matchs.has(j.id));

const estDuel = (m) => m.duel_id !== null && m.duel_id !== undefined;
// Un match annulé (contestation, geste d'un administrateur) n'a jamais existé : ni la ligne de la
// victoire, ni celle de la défaite, ni leur remboursement ne comptent.
export const sansAnnules = (mouvements) => {
  const annules = new Set(mouvements.filter((m) => m.resultat === "annule" && estDuel(m)).map((m) => m.duel_id));
  return mouvements.filter((m) => m.resultat !== "saison" && !(estDuel(m) && annules.has(m.duel_id)));
};
const estMatch = (m) => estDuel(m) && (m.resultat === "victoire" || m.resultat === "defaite");
export const joueursAvecMatch = (mouvements) => new Set(sansAnnules(mouvements).filter(estMatch).map((m) => m.joueur_id));

// Le serveur trie déjà par DRIX puis par pseudo : on garde son ordre pour les égalités, on remet
// seulement à sa place une valeur absente (elle vaut 1 000).
export const ordonner = (joueurs) => [...joueurs].sort((a, b) => num(b.drix ?? DRIX_DEPART) - num(a.drix ?? DRIX_DEPART));
// Le même ordre, recalculé pour un autre jour. Deux joueurs à égalité ont deux places qui se suivent.
const parOrdre = (a, b) => b.drix - a.drix || a.pseudo.localeCompare(b.pseudo, "fr") || (a.id < b.id ? -1 : 1);

// ── Le classement complet ──────────────────────────────────────────────────────
// joueurs : { id, pseudo, drix, bar_slug, asso_slug, anonymise } dans l'ordre du serveur.
// mouvements : ceux de la saison, dans n'importe quel ordre. debut : début de la saison, 0 si inconnu.
// Une doublette 2v2 change le score SANS écrire de mouvement. On la voit quand le score d'avant un
// match n'est plus celui d'après le match précédent. Entre deux matchs de la semaine : elle compte dans
// l'écart en 7 jours. À cheval sur le repère : on ne sait pas la dater, donc pas de place comparée.
const traces = (mouvements, debut, limite) => {
  const par = {};
  mouvements.forEach((m) => { if (m.resultat !== "saison" && num(m.date) >= debut) (par[m.joueur_id] ||= []).push(m); });
  return (id, drix) => {
    const l = (par[id] || []).sort((a, b) => num(a.date) - num(b.date));
    if (l.some((m) => m.drix_avant === null || m.drix_avant === undefined)) return { cache: 0, flou: false };
    const i = l.findIndex((m) => num(m.date) > limite), avant = i < 0 ? l : l.slice(0, i), semaine = i < 0 ? [] : l.slice(i), dernier = avant[avant.length - 1];
    const connu = dernier ? num(dernier.drix_avant) + num(dernier.variation) : DRIX_DEPART;
    if (!semaine.length) return { cache: 0, flou: drix !== connu };
    return { cache: drix - semaine.reduce((s, m) => s + num(m.variation), num(semaine[0].drix_avant)), flou: num(semaine[0].drix_avant) !== connu };
  };
};
export const composer = ({ joueurs, mouvements, debut = 0, maintenant = Date.now() }) => {
  const vrais = sansAnnules(mouvements).filter((m) => num(m.date) >= debut).sort((a, b) => num(b.date) - num(a.date));
  const limite = maintenant - SEMAINE, repere = debut <= limite;   // saison trop jeune : rien à comparer
  const suivi = {};
  vrais.forEach((m) => {
    const s = suivi[m.joueur_id] ||= { matchs: 0, victoires: 0, defaites: 0, serie: null, finie: false, semaine: 0, bouge: false, avant: false };
    if (num(m.date) > limite) { s.semaine += num(m.variation); s.bouge = true; }
    if (!estMatch(m)) return;
    if (num(m.date) <= limite) s.avant = true;
    s.matchs++; if (m.resultat === "victoire") s.victoires++; else s.defaites++;
    if (s.finie) return;
    if (!s.serie) s.serie = { gagne: m.resultat === "victoire", n: 1 };
    else if (s.serie.gagne === (m.resultat === "victoire")) s.serie.n++;
    else s.finie = true;
  });
  const trace = traces(mouvements, debut, limite);
  const avecMatch = new Set(Object.keys(suivi).filter((id) => suivi[id].matchs > 0));
  const fiche = (j) => {
    const s = suivi[j.id], drix = num(j.drix ?? DRIX_DEPART), { cache, flou } = trace(j.id, drix), gain = (s?.semaine || 0) + cache, hier = drix - gain;
    return {
      id: j.id, pseudo: String(j.pseudo ?? ""), drix, bar_slug: j.bar_slug || null, asso_slug: j.asso_slug || null,
      matchs: s?.matchs || 0, victoires: s?.victoires || 0, defaites: s?.defaites || 0, serie: s?.serie || null,
      // Écart en 7 jours : seulement s'il s'est passé quelque chose, et si la saison a plus de 7 jours.
      semaine: repere && (s?.bouge || cache) ? gain : null, gain, flou,   // `gain` : le même, connu aussi la première semaine
      // Score d'il y a 7 jours, si le joueur était déjà classé ce jour-là. Sinon rien à comparer.
      hier: repere && (hier !== DRIX_DEPART || s?.avant) ? hier : null,
    };
  };
  const classes = [], autres = [];
  ordonner(joueurs).filter(visible).forEach((j) => (estClasse(j, avecMatch) ? classes : autres).push(fiche(j)));
  classes.forEach((j, i) => { j.rang = i + 1; });
  // La clôture peut être lancée quelques jours avant le 1ᵉʳ septembre : la saison est celle du mois d'après.
  const depart = numeroSaison(new Date(debut ? debut + 31 * 86400000 : maintenant));
  return { classes, autres, debut, saison: depart, finie: numeroSaison(new Date(maintenant)) > depart, repere };
};

// ── Périmètres (les filtres) ───────────────────────────────────────────────────
export const FILTRES = [
  { cle: "national",  nom: "National",  quoi: "Tous les joueurs classés de France" },
  { cle: "amis",      nom: "Mes amis",  quoi: "Toi et tes amis" },
  { cle: "asso",      nom: "Mon asso",  quoi: "Les joueurs de ton association" },
  { cle: "bar",       nom: "Mon bar",   quoi: "Les joueurs de ton bar" },
  { cle: "feu",       nom: "En feu",    quoi: "Ceux qui gagnent le plus de DRIX en 7 jours" },
  { cle: "chasseurs", nom: "Chasseurs", quoi: "Les joueurs derrière toi qui sont en train de monter" },
];
export const MAX_CHASSEURS = 12;
const enSerie = (j) => !!j.serie?.gagne && j.serie.n >= 2;

// Combien de places gagnées (+) ou perdues (−) en 7 jours DANS ce groupe : on refait le classement
// d'il y a 7 jours avec ceux qui étaient classés ce jour-là.
const placesGagnees = (liste) => {
  const avant = liste.filter((j) => j.hier !== null).sort((a, b) => parOrdre({ ...a, drix: a.hier }, { ...b, drix: b.hier }));
  const place = new Map(avant.map((j, i) => [j.id, i + 1]));
  return liste.map((j) => ({ ...j, places: place.has(j.id) && !j.flou ? place.get(j.id) - j.rang : null }));
};
const numeroter = (liste) => liste.map((j, i) => ({ ...j, national: j.rang, rang: i + 1 }));

// Rend { cle, liste, podium, autres } : la liste porte la place de chacun DANS le périmètre.
// `podium` : faux quand la liste est un choix de joueurs et pas un classement (les chasseurs).
export const perimetre = (tout, cle, { moi = null, amis = [] } = {}) => {
  const { classes, autres } = tout, groupe = (garde) => ({ cle, liste: placesGagnees(numeroter(classes.filter(garde))), podium: true, autres: autres.filter(garde) });
  if (cle === "amis") { const ids = new Set([moi?.id, ...amis].filter(Boolean)); return groupe((j) => ids.has(j.id)); }
  if (cle === "asso") return groupe((j) => !!moi?.asso_slug && j.asso_slug === moi.asso_slug);
  if (cle === "bar") return groupe((j) => !!moi?.bar_slug && j.bar_slug === moi.bar_slug);
  if (cle === "feu") {
    const feu = classes.filter((j) => j.gain > 0).sort((a, b) => b.gain - a.gain || a.rang - b.rang);
    return { cle, liste: numeroter(feu).map((j) => ({ ...j, semaine: j.gain, places: null })), podium: true, autres: [] };
  }
  if (cle === "chasseurs") {
    const national = placesGagnees(numeroter(classes)), i = national.findIndex((j) => j.id === moi?.id);
    return { cle, liste: i < 0 ? [] : national.slice(i + 1).filter((j) => j.gain > 0 || enSerie(j)).slice(0, MAX_CHASSEURS), podium: false, autres: [] };
  }
  return groupe(() => true);
};

// ── Ce qu'on montre ────────────────────────────────────────────────────────────
// Moi au milieu, `n` voisins de chaque côté ; près d'un bout, on complète de l'autre côté.
export const autourDe = (liste, id, n = 2) => {
  const i = liste.findIndex((j) => j.id === id), taille = 2 * n + 1;
  if (i < 0) return [];
  const debut = Math.max(0, Math.min(i - n, liste.length - taille));
  return liste.slice(debut, debut + taille);
};

// « Hélène » se trouve en tapant « helene ».
export const simplifier = (texte) => String(texte ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
export const chercher = (joueurs, texte) => { const t = simplifier(texte); return t ? joueurs.filter((j) => simplifier(j.pseudo).includes(t)) : []; };

// L'objectif contre le voisin. Les DRIX sont des nombres entiers : pour passer devant, il faut UN
// point de plus que lui. Jamais de nombre de victoires : il dépend de l'adversaire.
export const objectif = (liste, id) => {
  const i = liste.findIndex((j) => j.id === id);
  if (i < 0) return null;
  const moi = liste[i], devant = liste[i - 1] || null, derriere = liste[i + 1] || null;
  if (!devant) return derriere ? { type: "tete", egalite: derriere.drix === moi.drix, avance: moi.drix - derriere.drix, voisin: derriere } : { type: "seul" };
  return { type: "devant", egalite: devant.drix === moi.drix, manque: devant.drix - moi.drix + 1, voisin: devant, derriere };
};

// La place dans 7 jours si CHACUN refaisait la même semaine. Rien sans semaine de référence.
export const projection = (liste, id) => {
  const moi = liste.find((j) => j.id === id);
  if (!moi || moi.semaine === null) return null;
  return [...liste].sort((a, b) => parOrdre({ ...a, drix: a.drix + num(a.semaine) }, { ...b, drix: b.drix + num(b.semaine) })).findIndex((j) => j.id === id) + 1;
};

// ── Palmarès de la saison en cours ─────────────────────────────────────────────
export const palmares = ({ classes, debut }, mouvements) => {
  const meilleur = (garde, valeur) => classes.filter(garde).reduce((m, j) => (!m || valeur(j) > m.valeur ? { joueur: j, valeur: valeur(j) } : m), null);
  const par = new Map(classes.map((j) => [j.id, j]));
  const gain = sansAnnules(mouvements).filter((m) => estMatch(m) && num(m.date) >= debut && num(m.variation) > 0 && par.has(m.joueur_id))
    .reduce((m, x) => (!m || num(x.variation) > m.valeur ? { joueur: par.get(x.joueur_id), valeur: num(x.variation) } : m), null);
  return {
    premier: classes[0] ? { joueur: classes[0], valeur: classes[0].drix } : null,
    progression: meilleur((j) => j.gain > 0, (j) => j.gain),
    serie: meilleur(enSerie, (j) => j.serie.n),
    gain, actif: meilleur((j) => j.matchs > 0, (j) => j.matchs),
  };
};

// Les saisons archivées, de la plus récente à la plus ancienne : [{ saison, lignes }].
export const parSaison = (archives) => {
  const m = new Map();
  archives.forEach((h) => { const s = Number(h.saison); if (Number.isFinite(s)) m.set(s, [...(m.get(s) || []), h]); });
  return [...m.entries()].sort((a, b) => b[0] - a[0]).map(([saison, l]) => ({ saison, lignes: l.sort((a, b) => num(a.classement) - num(b.classement)) }));
};
