// ── LES CALCULS PROPRES À « MES STATISTIQUES » ─────────────────────────────────
// Fichier pur, testé par tests/stats.test.mjs. Les chiffres eux-mêmes viennent de calculerStats
// (profil/statsJoueur.js), appelée sur la période choisie : une seule source par indicateur. Ici, il y a
// seulement ce que calculerStats ne sait pas dire : quelle période, quel mode, et DANS QUEL match.
import { mancheGagneePar } from "../moyenneRecente.js";
import { matchsTermines, taux } from "../profil/statsJoueur.js";
import { echelle } from "../profil/courbe.js";
import { MATCHS_MIN, lireCoach } from "../profil/coach.js";
import { compte, dateCourte, dateLongue, nombre, pourcent } from "../profil/formats.js";

const num = (v) => Number(v) || 0;

// ── Mode ───────────────────────────────────────────────────────────────────────
// 501 et 301 se comptent en points par volée : ils peuvent être lus ensemble. Le Cricket, jamais.
export const ENSEMBLE = "x01";
export const modeDe = (d) => String(d?.mode || "501");
export const estCricket = (mode) => /cricket/i.test(mode);
const duMode = (mode) => (d) => (mode === ENSEMBLE ? !estCricket(modeDe(d)) : modeDe(d) === mode);
export const choixModes = (duels) => {
  const rang = (m) => (estCricket(m) ? 9e9 : m === "501" ? 0 : Number(m) || 9e8);
  const joues = [...new Set(matchsTermines(duels).map(modeDe))].sort((a, b) => rang(a) - rang(b)), chiffres = joues.filter((m) => !estCricket(m));
  return [...(chiffres.length > 1 ? [[ENSEMBLE, chiffres.join(" + ")]] : []), ...joues.map((m) => [m, m])];
};
// Un mode qui n'est plus joué (remise à zéro) laisse la place au premier de la liste.
export const modeActif = (voulu, choix) => (choix.find(([m]) => m === voulu) || choix[0] || [ENSEMBLE, "501"])[0];

// ── Période ────────────────────────────────────────────────────────────────────
export const PERIODES = [["10", "10 derniers matchs"], ["30j", "30 jours"], ["saison", "Saison"], ["tout", "Tout"]];
const TAILLE = 10;
// Le début du jour, `n` jours avant : « 30 jours » = aujourd'hui et les 29 jours d'avant, en entier.
const debutJour = (t, n = 0) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d.getTime(); };

// `officiels` : terminés, depuis la remise à zéro. `precedents` : la période d'avant, de même taille, ou
// null quand elle est incomplète. Le mode est filtré AVANT de couper à 10.
export const filtrerDuels = ({ officiels, periode, mode = ENSEMBLE, debutSaison = 0, resetAt = 0, maintenant = Date.now() }) => {
  const tous = matchsTermines(officiels), l = tous.filter(duMode(mode));
  const dans = (de, a = Infinity) => l.filter((d) => num(d.date) >= de && num(d.date) < a);
  const bornes = (duels) => ({ duels, debut: num(duels.at(-1)?.date) || null, fin: num(duels[0]?.date) || null });
  if (periode === "10") {
    const avant = l.slice(TAILLE, 2 * TAILLE);
    return { ...bornes(l.slice(0, TAILLE)), precedents: avant.length === TAILLE ? bornes(avant) : null };
  }
  if (periode === "30j") {
    const de = debutJour(maintenant, 29), avant = debutJour(maintenant, 59), duels = dans(avant, de);
    // Il jouait déjà avant ces 30 jours-là : sinon on comparerait à une période commencée en route.
    const complete = duels.length > 0 && tous.some((d) => d.date && num(d.date) <= avant);
    return { duels: dans(de), debut: de, fin: maintenant, precedents: complete ? { duels, debut: avant, fin: de - 1 } : null };
  }
  if (periode === "saison") { const de = Math.max(num(debutSaison), num(resetAt)); return { duels: dans(de), debut: de, fin: maintenant, precedents: null }; }
  return { ...bornes(l), precedents: null };
};

// « du 3 nov. au 25 déc. 2026 »
export const entre = (de, a) => {
  if (!de || !a) return "dates inconnues";
  const premier = (t) => dateCourte(t).replace(/^1 /, "1er "), debut = premier(de), fin = premier(a), an = ` ${new Date(a).getFullYear()}`;
  return debut === fin ? `le ${fin}` : `du ${debut.endsWith(an) ? debut.slice(0, -an.length) : debut} au ${fin}`;
};
const jourLong = (t) => dateLongue(t).replace(/^1 /, "1er ");   // une saison commence souvent un 1er
// Ce que couvre la période, en dates. « Tout » s'arrête à la remise à zéro : il faut le dire.
export const datesEcrites = (periode, f, { debutSaison = 0, resetAt = 0 } = {}) => {
  const reset = resetAt > 0 && `depuis ta remise à zéro du ${jourLong(resetAt)}`;
  if (periode === "saison") return reset && resetAt > debutSaison ? reset : `depuis le ${jourLong(debutSaison)}`;
  if (periode === "tout") return reset || (f.debut ? `depuis le ${jourLong(f.debut)}` : "depuis le début");
  return f.debut ? entre(f.debut, f.fin) : "aucun match";
};
export const periodeEcrite = (periode, nb) => (periode !== "10" ? `${PERIODES.find(([c]) => c === periode)[1]} · ${compte(nb, "match")}`
  : nb === TAILLE ? "10 derniers matchs" : `Derniers matchs · ${compte(nb, "match")}`);

// ── Mes manches ────────────────────────────────────────────────────────────────
const mesManches = (v, pseudo) => v.manches.flatMap((m, i) => {
  if (!m) return [];
  const gagnee = mancheGagneePar(m, v.monPseudo || pseudo, pseudo), cote = gagnee ? "winner" : "loser";
  return [{ i, m, gagnee, credible: !v.ecartees.includes(i), lire: (c) => m[`${cote}_${c}`] }];
});
const toutes = (vues, pseudo) => vues.flatMap((v) => mesManches(v, pseudo).map((x) => ({ ...x, v })));

// Moyenne à 3 fléchettes : les vrais points (score de départ, moins ce qui restait) sur les fléchettes
// vraiment lancées. Seulement là où elles ont été comptées, et sans les manches écartées.
export const moyenneExacte = (vues, pseudo = "") => {
  let points = 0, flechettes = 0, manches = 0;
  toutes(vues, pseudo).forEach(({ v, m, gagnee, credible, lire }) => {
    const depart = Number(modeDe(v.duel)), fl = num(lire("flech")), reste = gagnee ? 0 : m.reste_loser;
    if (!credible || !depart || !(fl > 0) || reste == null) return;
    points += depart - num(reste); flechettes += fl; manches++;
  });
  return manches ? { valeur: (3 * points) / flechettes, points, flechettes, manches } : null;
};
// On additionne points et fléchettes de toutes les manches mesurées : jamais une moyenne de moyennes.
export const neufPremieres = (vues, pseudo = "") => {
  let points = 0, flechettes = 0, manches = 0;
  toutes(vues, pseudo).forEach(({ credible, lire }) => { if (!credible || !(num(lire("f9_flech")) > 0)) return; points += num(lire("f9_pts")); flechettes += num(lire("f9_flech")); manches++; });
  return manches ? { valeur: (3 * points) / flechettes, manches } : null;
};

// ── Scores par volée, en tranches qui ne se recouvrent pas ─────────────────────
const TRANCHES = [["bas", "0 à 59"], ["60plus", "60 à 79"], ["80plus", "80 à 99"], ["100plus", "100 à 139"], ["140plus", "140 à 179"], ["180", "180"]];
// « 0 à 59 » n'est pas enregistré : c'est ce qui reste, volées nulles comprises. Une manche où une seule des
// autres tranches manque (match en ligne) est laissée de côté : son absence serait lue comme des petits scores.
export const tranches = (vues, pseudo = "") => {
  const n = Object.fromEntries(TRANCHES.map(([c]) => [c, 0])); let volees = 0, mesurees = 0, sans = 0;
  toutes(vues, pseudo).forEach(({ lire }) => {
    const vol = num(lire("volees")), champs = TRANCHES.slice(1).map(([c]) => c);
    if (!vol) return;
    if (champs.some((c) => lire(c) == null)) { sans++; return; }
    const total = champs.reduce((a, c) => { n[c] += num(lire(c)); return a + num(lire(c)); }, 0);
    n.bas += Math.max(0, vol - total); volees += Math.max(vol, total); mesurees++;
  });
  return mesurees ? { liste: TRANCHES.map(([cle, nom]) => ({ cle, nom, n: n[cle], pct: taux(n[cle], volees) })), volees, manches: mesurees, sans } : null;
};

// ── Records, chacun avec son match ─────────────────────────────────────────────
const moyenne = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const groupes = (vues, cle) => {
  const g = {};
  vues.forEach((v) => { if (v.date && v.moy != null) (g[cle(new Date(v.date))] ||= []).push(v); });
  return Object.values(g).map((l) => ({ valeur: moyenne(l.map((v) => v.moy)), date: l.at(-1).date, matchs: l.length, vue: l.length === 1 ? l[0] : null }));
};
// Le premier match à l'avoir fait garde le record ; `fois` dit combien de matchs l'ont atteint.
const sommet = (l) => {
  const haut = l.reduce((a, x) => (x.valeur > 0 && (!a || x.valeur >= a.valeur) ? x : a), null);   // du plus récent au plus ancien
  return haut && { ...haut, fois: new Set(l.filter((x) => x.valeur === haut.valeur).map((x) => x.vue?.id ?? x.date)).size };
};
export const records = (vues, pseudo = "") => {
  const m = toutes(vues, pseudo), parMatch = (f) => sommet(vues.map((vue) => ({ vue, valeur: f(mesManches(vue, pseudo), vue) })));
  const somme = (l, champs) => l.reduce((a, x) => a + champs.reduce((b, c) => b + num(x.lire(c)), 0), 0);
  const parManche = (garde, champ) => sommet(m.filter(garde).map((x) => ({ vue: x.v, manche: x.i, valeur: num(x.lire(champ)) })));
  return {
    match: parMatch((_, v) => v.moy || 0),
    manche: parManche((x) => x.credible, "moy"),
    volee: parManche(() => true, "max"),
    sortie: parManche((x) => x.gagnee, "finish"),
    maximums: parMatch((l) => somme(l, ["180"])),
    cent: parMatch((l) => somme(l, ["180", "140plus", "100plus"])),
    sorties: parMatch((l) => l.filter((x) => x.gagnee && num(x.m.winner_finish) > 0).length),
    remontee: parMatch((l, v) => { let ecart = 0, pire = 0; l.forEach((x) => { ecart += x.gagnee ? -1 : 1; pire = Math.max(pire, ecart); }); return v.gagne ? pire : 0; }),
    jour: sommet(groupes(vues, (d) => d.toDateString())),
    mois: sommet(groupes(vues, (d) => `${d.getFullYear()}-${d.getMonth()}`)),
  };
};

// ── Sorties datées : seulement quand le scoreur a noté le double de la manche ──
export const sortiesDatees = (vues, pseudo = "") => {
  const compte = {}; let connues = 0, total = 0;
  toutes(vues, pseudo).forEach(({ m, gagnee }) => { if (!gagnee) return; total++; if (m.winner_dbl) { connues++; compte[m.winner_dbl] = (compte[m.winner_dbl] || 0) + 1; } });
  return { compte, connues, total };
};

// ── Adversaires ────────────────────────────────────────────────────────────────
export const bilanRivaux = (vues) => {
  const par = {};
  vues.forEach((v) => { const r = (par[v.advId ?? `?${v.advPseudo}`] ||= { cle: String(v.advId ?? `?${v.advPseudo}`), id: v.advId, pseudo: v.advPseudo, vues: [], victoires: 0, defaites: 0 }); r.vues.push(v); if (v.gagne) r.victoires++; else r.defaites++; });
  return Object.values(par).sort((a, b) => b.vues.length - a.vues.length || num(b.vues[0].date) - num(a.vues[0].date));
};
// Tous ceux qui partagent la première place : un seul nom serait un choix au hasard.
export const enTete = (liste, valeur, mini = 1) => { const n = Math.max(0, ...liste.map(valeur)); return n >= mini ? { n, liste: liste.filter((r) => valeur(r) === n) } : null; };

// ── Courbe : un point par match, jamais un point inventé ───────────────────────
export const FENETRE = 5;
export const MESURES = {
  drix: { nom: "DRIX", decimales: 0, unite: "DRIX", dit: "Ton DRIX juste après chaque match classé." },
  volee: { nom: "Points par volée", decimales: 1, unite: "points par volée", dit: "Tes points par volée dans chaque match, sans les manches écartées." },
  sortie: { nom: "Réussite en finition", decimales: 0, unite: "%", dit: `Sorties réussies sur volées à portée de sortie, calculées sur les ${FENETRE} matchs qui finissent à ce point.` },
  victoires: { nom: "Victoires", decimales: 0, unite: "%", dit: `Pourcentage de victoires sur les ${FENETRE} matchs qui finissent à ce point.` },
  neuf: { nom: "9 premières fléchettes", decimales: 1, unite: "points par volée", dit: "Moyenne à 3 fléchettes sur les 9 premières de chaque manche." },
};
const bilanFinition = (vues, pseudo) => { let essais = 0, conclues = 0; toutes(vues, pseudo).forEach(({ gagnee, lire }) => { const a = num(lire("checkout_attempts")); if (a > 0) { essais += a; if (gagnee) conclues++; } }); return { essais, conclues }; };

// `vues` : la période, du plus récent au plus ancien. `avant` : la même liste sans limite de période, pour
// que la fenêtre de 5 matchs du premier point soit pleine. `mouvements` : ceux du joueur, saisons comprises.
export const pointsCourbe = (mesure, { vues, avant = vues, mouvements = [], pseudo = "" }) => {
  const parDuel = {}, saisons = [];
  mouvements.forEach((m) => { if (m.resultat === "saison") saisons.push(num(m.date)); else if (m.duel_id != null && m.resultat !== "annule") parDuel[m.duel_id] = m; });
  const mesurer = {
    drix: (v) => { const m = parDuel[v.id]; return m?.drix_apres == null ? null : { v: num(m.drix_apres), variation: num(m.variation) }; },
    volee: (v) => (v.moy == null ? null : { v: v.moy }),
    neuf: (v) => { const n = neufPremieres([v], pseudo); return n && { v: n.valeur, sur: n.manches }; },
    victoires: (v, l) => { const g = l.filter((x) => x.gagne).length; return { v: (g * 100) / l.length, bons: g, sur: l.length }; },
    sortie: (v, l) => { const b = bilanFinition(l, pseudo); return b.essais ? { v: (b.conclues * 100) / b.essais, bons: b.conclues, sur: b.essais } : null; },
  }[mesure];
  const rang = new Map(avant.map((v, i) => [v.id, i]));
  let passe = null;
  return [...vues].reverse().flatMap((vue, i) => {
    const k = rang.get(vue.id) ?? 0, r = mesurer(vue, avant.slice(k, k + FENETRE));
    if (!r) return [];
    // La remise à 1 000 d'une nouvelle saison n'est pas une chute : la ligne s'arrête et repart.
    const coupure = mesure === "drix" && passe != null && saisons.some((t) => t > passe && t <= num(vue.date));
    passe = num(vue.date);
    return [{ ...r, n: i + 1, vue, coupure }];
  });
};
export const echelleDe = (mesure, points) => {
  const l = points.map((p) => p.v), pct = MESURES[mesure].unite === "%";
  const e = mesure === "drix" ? echelle(l, [10, 20, 25, 50, 100, 200, 250, 500, 1000], 20) : echelle(l, [1, 2, 5, 10, 20, 25, 50], pct ? 10 : 5, 0);
  return pct && e.haut > 100 ? { ...e, haut: 100, traits: e.traits.filter((t) => t <= 100) } : e;
};

// ── Comparer deux périodes de même taille ──────────────────────────────────────
// Une mesure absente d'un côté ne donne pas d'écart, plutôt qu'un faux « +12 ».
export const ecarts = (s, avant) => {
  const e = (a, b) => (a == null || b == null ? null : a - b);
  return avant && { volee: e(s.moyVolee?.valeur, avant.moyVolee?.valeur), victoires: e(s.tauxVictoire, avant.tauxVictoire), sortie: e(s.fermeture.taux, avant.fermeture.taux) };
};

// ── Objectif de finition : une proposition, que le joueur change ───────────────
export const OBJECTIF = 15;
export const objectifPropose = (pct) => (pct == null || pct < OBJECTIF ? OBJECTIF : Math.min(100, (Math.floor(pct / 5) + 1) * 5));

// ── Mon coach : ce qui est mesuré, un exercice, un bouton ──────────────────────
// Le choix du point à travailler reste celui de lireCoach, comme sur « Mon profil ». Ici on écrit la fraction
// qui le prouve. Aucun double n'est jamais dit faible : on ne connaît que les réussites.
const TITRES = { fermeture: "Travaille tes doubles", volees26: "Moins de volées à 26", regularite: "Gagne en régularité", premiere: "Démarre plus fort", decisive: "Tiens la pression", victoires: "Continue à t'entraîner" };
const LIBRE = { nom: "Choisir un entraînement", page: "jeux-flechettes", note: null };
export const conseilDe = (s, id) => {
  const c = lireCoach(s, id), p = c.pret ? c.priorite : null, f = s.fermeture, sc = s.scoring;
  if (!c.pret) return { cle: null, titre: "Encore un peu de patience", fait: `Il faut au moins ${MATCHS_MIN} matchs pour un conseil solide. Ici, j'en vois ${nombre(s.matchs)}.`, exercice: LIBRE };
  if (!p) return { cle: null, titre: "Rien d'urgent à corriger", fait: c.force ? `Ton point fort : ${c.force.phrase}.` : "Aucun point faible ne ressort de ces matchs.", exercice: c.exercice };
  const fait = { fermeture: `${compte(f.conclues, "sortie réussie", "sorties réussies")} sur ${nombre(f.essais)} volées jouées à portée de sortie (${pourcent(f.taux)})`,
    volees26: `${compte(sc.n26, "volée")} à 26 sur ${nombre(sc.volees26)} (${pourcent(sc.taux26)})` }[p.cle] || p.phrase;
  return { cle: p.cle, titre: TITRES[p.cle], fait: `${fait}.`, exercice: p.cle === "fermeture" ? { ...c.exercice, nom: "M'entraîner", note: "Fais 10 minutes d'Horloge Double : touche chaque double, à ton rythme." } : c.exercice };
};
