// ── LES CHIFFRES D'UN JOUEUR, À UN SEUL ENDROIT ────────────────────────────────
// « Mon profil », la fiche d'un autre joueur et la page Stats lisent TOUS ces fonctions : deux
// écrans ne peuvent plus afficher deux chiffres différents pour la même personne.
// Fichier pur (ni React, ni réseau) : testé par tests/profil.test.mjs.
//
// Définitions retenues :
//  - un MATCH = un duel terminé avec un vainqueur, joué depuis la dernière remise à zéro des stats ;
//  - une MANCHE = une ligne de `manches_detail` (absent des vieux matchs et du Cricket) ;
//  - MOY. / VOLÉE = tous les points ÷ toutes les volées de trois fléchettes (une manche longue
//    pèse plus qu'une manche courte) — même calcul que la dangerosité et la liste des bots ;
//  - MOYENNE PAR MATCH = moyenne simple des moyennes de chaque match (page Stats seulement) ;
//  - RÉUSSITE EN FERMETURE = manches gagnées ÷ volées commencées à un score finissable. Ce ne
//    sont pas des fléchettes au double : on ne sait pas combien ont été lancées ;
//  - MANCHE ÉCARTÉE = une moyenne qu'aucun joueur ne peut faire (nombre de fléchettes mal saisi) : elle
//    ne compte ni dans les records ni dans la moyenne d'un match. Moy. / volée ne change pas : la vue
//    SQL des bots fait le même calcul.
import { mancheGagneePar, pseudoDansDuel, trierDuelsRecents } from "../moyenneRecente.js";
import { GRADE_MAX } from "../classement/grades.js";
import { moyenneMaxi } from "../duel/regles.js";
import { voleesPour } from "../statsMatch.js";
import { JOUR, compte, debutJour, nombre, rangEcrit } from "./formats.js";

const num = (v) => Number(v) || 0;
const memeId = (a, b) => a != null && b != null && String(a) === String(b);
export const taux = (n, total) => (total > 0 ? Math.round((n * 100) / total) : null);

// Corrige les scores de manches abîmés par un ancien bug (score du perdant = score du gagnant).
export const manchesDuel = (d) => {
  let sc = d.score_manches_challenger ?? 0, sd = d.score_manches_defie ?? 0;
  if (sc === sd && sc > 0 && d.gagnant_id) { if (memeId(d.gagnant_id, d.challenger_id)) sd = 0; else sc = 0; }
  return { sc, sd };
};

// Gagner un 501 demande 9 fléchettes au moins (167 de moyenne), un 301 en demande 6 (150,5). Une manche
// perdue peut s'arrêter après une seule volée : sa limite est donc 180.
export const moyennePossible = (moy, mode, gagne) => num(moy) <= (gagne ? moyenneMaxi(mode) : 180) + 0.005;   // écrite au centième

// Un duel vu par le joueur `id`. `ecartees` : rang des manches impossibles (null = match sans détail).
export const vueDuel = (d, id, pseudo = "") => {
  const chal = memeId(d.challenger_id, id), gagne = memeId(d.gagnant_id, id);
  const { sc, sd } = manchesDuel(d);
  const monPseudo = (chal ? d.challenger_pseudo : d.defie_pseudo) || "", manches = Array.isArray(d.manches_detail) ? d.manches_detail : [];
  const lire = (m, c) => m[`${mancheGagneePar(m, monPseudo || pseudo, pseudo) ? "winner" : "loser"}_${c}`];
  let moy = parseFloat(chal ? d.score_challenger : d.score_defie);
  const ecartees = manches.flatMap((m, i) => (m && !moyennePossible(lire(m, "moy"), d.mode, mancheGagneePar(m, monPseudo || pseudo, pseudo)) ? [i] : []));
  if (ecartees.length) {   // la moyenne enregistrée contient la manche fausse : on la refait avec les autres
    let somme = 0, poids = 0;
    manches.forEach((m, i) => { if (!m || ecartees.includes(i) || !(num(lire(m, "moy")) > 0)) return; const v = Math.max(1, num(lire(m, "volees"))); somme += num(lire(m, "moy")) * v; poids += v; });
    moy = poids ? somme / poids : NaN;
  } else if (!manches.length && !moyennePossible(moy, d.mode, gagne)) { moy = NaN; ecartees.push(null); }
  return {
    id: d.id, duel: d, date: Number(d.date) || null, gagne,
    advId: chal ? d.defie_id : d.challenger_id, advPseudo: (chal ? d.defie_pseudo : d.challenger_pseudo) || "Joueur",
    monPseudo, moi: chal ? sc : sd, lui: chal ? sd : sc, moy: Number.isFinite(moy) && moy > 0 ? moy : null, manches, ecartees,
  };
};

export const matchsTermines = (duels) => trierDuelsRecents((duels || []).filter((d) => d?.statut === "termine" && d.gagnant_id));

// « 501 · premier à 3 », « Cricket »
export const formatDuel = (d) => {
  const n = num(d.manches) || 1;
  return `${d.mode || "501"} · ${n > 1 ? `premier à ${n}` : "1 manche"}`;
};

const cleJour = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
const cleMois = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}`; };
const moyenne = (l) => { const v = l.filter((x) => x != null && x > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const maxi = (l) => (l.length ? Math.max(...l) : null);
const JOURS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

const seriesDe = (vues) => {   // vues : du plus récent au plus ancien
  let n = 0;
  const type = vues.length ? (vues[0].gagne ? "victoires" : "defaites") : null;
  for (const v of vues) { if ((v.gagne ? "victoires" : "defaites") !== type) break; n++; }
  let mv = 0, md = 0, cv = 0, cd = 0;
  for (const v of [...vues].reverse()) {
    if (v.gagne) { cv++; cd = 0; mv = Math.max(mv, cv); } else { cd++; cv = 0; md = Math.max(md, cd); }
  }
  return { type, enCours: n, meilleureVictoires: mv, pireDefaites: md };
};

// Tous les chiffres d'un joueur. `duels` : déjà filtrés depuis sa remise à zéro.
export const calculerStats = ({ duels = [], id, pseudo = "", maintenant = Date.now() }) => {
  const vues = matchsTermines(duels).map((d) => vueDuel(d, id, pseudo));
  const matchs = vues.length;
  const victoires = vues.filter((v) => v.gagne).length;
  // « 30 jours » : en jours entiers, comme la période de « Mes statistiques ». « 7 jours » : sept fois 24 heures,
  // comme la courbe du DRIX et le Classement, affichés juste à côté.
  const depuis = (jours) => { const de = jours === 60 ? debutJour(maintenant, 59) : debutPeriode(jours, maintenant); return (v) => (v.date || 0) >= de; };
  const sept = depuis(7), trente = depuis(30), soixante = depuis(60);

  // Une mesure absente d'une manche (match en ligne, vieille manche) n'est pas un zéro : cette
  // manche ne compte alors ni dans le total de la mesure, ni dans les volées qui la divisent.
  const CHAMPS = { n180: "180", n140: "140plus", n100: "100plus", n80: "80plus", n60: "60plus", n26: "26" };
  const s = {}, connues = {}, base = {};   // total, manches où elle est notée, volées de ces manches
  Object.keys(CHAMPS).forEach((c) => { s[c] = 0; connues[c] = 0; base[c] = 0; });
  let cent = 0, centQuarante = 0;
  let detaillees = 0, gagnees = 0, volees = 0, points = 0, flechettes = 0, flechettesExactes = true;
  let poids = 0, somme = 0, meilleurScore = 0;
  let essais = 0, conclues = 0, essais30 = 0, conclues30 = 0;
  let premieres = 0, premieresGagnees = 0, decG = 0, decP = 0, revenant = 0, remontee = 0, manches = 0;
  let record180 = 0, record100 = 0, recordFinishs = 0;
  const moysManche = [], finishs = [];
  const rivaux = new Map(), parJour = new Map(), parMois = new Map();

  for (const v of vues) {
    const { duel: d } = v;
    const monP = pseudoDansDuel(d, id, pseudo);
    const recent = trente(v);
    let d180 = 0, d100 = 0, dFin = 0, mene = 0, subi = 0, deficit = 0;
    v.manches.forEach((m, i) => {
      if (!m) return;
      const g = mancheGagneePar(m, monP, pseudo);
      const lire = (c) => m[`${g ? "winner" : "loser"}_${c}`];
      const vol = num(lire("volees")), moy = num(lire("moy")), fl = lire("flech"), credible = !v.ecartees.includes(i);
      // « N volées » = les passages au pas de tir, comme sur l'écran de fin. `vol`, arrondi, ne sert plus qu'aux poids.
      const jouees = voleesPour(num(fl), vol, num(lire("passages")));
      detaillees++;
      if (g) { gagnees++; mene++; } else { subi++; deficit = Math.max(deficit, subi - mene); }
      if (i === 0) { premieres++; if (g) premieresGagnees++; }
      // Mêmes poids que analyserJoueur (AppJoueurs.jsx) et que la vue SQL des bots.
      if (moy > 0) { if (credible) moysManche.push(moy); somme += moy * Math.max(1, vol); poids += Math.max(1, vol); }
      volees += jouees; points += credible && num(fl) > 0 ? (moy * num(fl)) / 3 : moy * vol;
      for (const [c, champ] of Object.entries(CHAMPS)) if (lire(champ) != null) { s[c] += num(lire(champ)); connues[c]++; base[c] += jouees; }
      if (lire("140plus") != null) centQuarante += num(lire("180")) + num(lire("140plus"));
      if (lire("100plus") != null) cent += num(lire("180")) + num(lire("140plus")) + num(lire("100plus"));
      d180 += num(lire("180")); d100 += num(lire("180")) + num(lire("140plus")) + num(lire("100plus"));
      meilleurScore = Math.max(meilleurScore, num(lire("max")));
      if (fl != null) flechettes += num(fl); else { flechettes += vol * 3; if (vol) flechettesExactes = false; }
      const att = num(lire("checkout_attempts"));
      if (att > 0) { essais += att; if (g) conclues++; if (recent) { essais30 += att; if (g) conclues30++; } }
      if (g && num(m.winner_finish) > 0) { finishs.push({ valeur: num(m.winner_finish), date: v.date }); dFin++; }
    });
    record180 = Math.max(record180, d180); record100 = Math.max(record100, d100); recordFinishs = Math.max(recordFinishs, dFin);
    manches += v.moi + v.lui || v.manches.length;
    // Manche décisive : le perdant du match était à UNE manche de le gagner (3-2, 2-1… jamais 3-0).
    const cible = Math.max(v.moi, v.lui);
    if (cible > 1 && Math.min(v.moi, v.lui) === cible - 1) { if (v.gagne) decG++; else decP++; }
    if (v.gagne && v.manches.length) {
      if (!mancheGagneePar(v.manches[0], monP, pseudo)) revenant++;
      remontee = Math.max(remontee, deficit);
    }
    const cle = String(v.advId ?? v.advPseudo);
    const r = rivaux.get(cle) || { id: v.advId, pseudo: v.advPseudo, matchs: 0, victoires: 0, defaites: 0 };   // 1er vu = pseudo le plus récent
    r.matchs++; if (v.gagne) r.victoires++; else r.defaites++;
    rivaux.set(cle, r);
    if (v.date) {
      parJour.set(cleJour(v.date), [...(parJour.get(cleJour(v.date)) || []), v.moy]);
      const m = parMois.get(cleMois(v.date)) || { date: v.date, moys: [] };
      m.moys.push(v.moy); parMois.set(cleMois(v.date), m);
    }
  }

  const moys = vues.map((v) => v.moy).filter((x) => x != null);
  const parMatch = (filtre) => { const l = vues.filter(filtre); return { valeur: moyenne(l.map((v) => v.moy)), matchs: l.length, mesures: l.filter((v) => v.moy != null).length }; };   // un Cricket n'a pas de moyenne
  const moyVolee = poids > 0 ? { valeur: somme / poids, sur: detaillees, unite: "manche" }
    : moys.length ? { valeur: moyenne(moys), sur: moys.length, unite: "match" } : null;

  const moyM = moyenne(moysManche);
  const ecart = moysManche.length > 1 ? Math.sqrt(moysManche.reduce((a, x) => a + (x - moyM) ** 2, 0) / moysManche.length) : null;
  const dix = vues.slice(0, 10), v10 = dix.filter((v) => v.gagne).length;
  const moy10 = moyenne(dix.map((v) => v.moy)), moyTous = moyenne(moys);
  const m30 = moyenne(vues.filter(trente).map((v) => v.moy));
  const mAvant = moyenne(vues.filter((v) => soixante(v) && !trente(v)).map((v) => v.moy));
  const listeRivaux = [...rivaux.values()];
  const plus = (cle) => listeRivaux.filter((r) => r[cle] > 0).sort((a, b) => b[cle] - a[cle] || b.matchs - a.matchs)[0] || null;
  const moisListe = [...parMois.values()].map((m) => ({ date: m.date, valeur: moyenne(m.moys) })).filter((m) => m.valeur != null);

  const datees = vues.filter((v) => v.date);
  const semaine = new Array(7).fill(0), heures = new Array(24).fill(0);
  datees.forEach((v) => { const t = new Date(v.date); semaine[t.getDay()]++; heures[t.getHours()]++; });
  let debut = null, avant = null, session = 0;
  for (const { date } of [...datees].reverse()) { if (avant == null || date - avant > 90 * 60000) debut = date; session = Math.max(session, date - debut); avant = date; }
  let suite = 0;
  const j0 = new Date(maintenant); j0.setHours(12, 0, 0, 0);
  if (!parJour.has(cleJour(j0))) j0.setDate(j0.getDate() - 1);
  while (parJour.has(cleJour(j0))) { suite++; j0.setDate(j0.getDate() - 1); }

  const vu = (c, v) => (connues[c] ? v : null);
  const gros = finishs.reduce((m, f) => (!m || f.valeur > m.valeur ? f : m), null);
  return {
    id, vues, matchs, victoires, defaites: matchs - victoires, tauxVictoire: taux(victoires, matchs),
    dernier: vues[0] || null,
    cinq: vues.slice(0, 5).reverse(),                       // du plus ancien au plus récent
    dix: { matchs: dix.length, victoires: v10, defaites: dix.length - v10, taux: taux(v10, dix.length),
      tendance: moy10 != null && moyTous != null && matchs > dix.length ? Math.round(((moy10 - moyTous) / moyTous) * 100) : null },
    serie: seriesDe(vues),
    manches: { jouees: manches, detaillees, gagnees, revenant, remontee },
    ecartees: vues.flatMap((v) => v.ecartees.map((manche) => ({ vue: v, manche }))),
    moyVolee,
    moyMatch: { tous: parMatch(() => true), jour: parMatch((v) => v.date && cleJour(v.date) === cleJour(maintenant)), semaine: parMatch(sept), mois: parMatch(trente),
      meilleurMatch: maxi(moys), meilleureManche: maxi(moysManche),
      meilleurJour: maxi([...parJour.values()].map(moyenne).filter((x) => x != null)),
      meilleurMois: moisListe.sort((a, b) => b.valeur - a.valeur)[0] || null,
      progression30: m30 != null && mAvant != null ? m30 - mAvant : null,
      paliers: [60, 70, 80, 100].map((p) => [p, moys.filter((x) => x >= p).length]).filter(([, n]) => n > 0) },
    points30: vues.filter((v) => v.date && v.moy != null).map((v) => ({ t: v.date, v: v.moy })),
    scoring: { ...Object.fromEntries(Object.keys(CHAMPS).map((c) => [c, vu(c, s[c])])), volees, points: Math.round(points), flechettes, flechettesExactes, meilleurScore,
      cent: vu("n100", cent), voleesCent: base.n100, tauxCent: vu("n100", taux(cent, base.n100)),
      tauxCentQuarante: vu("n140", taux(centQuarante, base.n140)), voleesCentQuarante: base.n140,
      taux26: vu("n26", taux(s.n26, base.n26)), volees26: base.n26, manches180: connues.n180, parManche180: vu("n180", s.n180 / connues.n180), record180, record100 },
    fermeture: { essais, conclues, taux: taux(conclues, essais), taux30: taux(conclues30, essais30), essais30,
      meilleur: gros?.valeur ?? null, meilleurDate: gros?.date ?? null, total: finishs.length,
      moyen: finishs.length ? Math.round(finishs.reduce((a, f) => a + f.valeur, 0) / finishs.length) : null,
      centEtPlus: finishs.filter((f) => f.valeur >= 100).length, recordMatch: recordFinishs,
      meilleur30: maxi(finishs.filter(trente).map((f) => f.valeur)) },
    regularite: { indice: ecart == null ? null : Math.max(0, Math.min(100, Math.round(100 - ecart * 4))), ecart, manches: moysManche.length },
    premiere: { jouees: premieres, gagnees: premieresGagnees, taux: premieres >= 4 ? taux(premieresGagnees, premieres) : null },
    decisive: { jouees: decG + decP, gagnees: decG, perdues: decP, taux: decG + decP >= 3 ? taux(decG, decG + decP) : null },
    rivaux: { liste: listeRivaux, principal: plus("matchs"), bourreau: plus("defaites"), prefere: plus("victoires"),
      affrontes: listeRivaux.length, battus: listeRivaux.filter((r) => r.victoires).length,
      jamaisPerdu: listeRivaux.filter((r) => r.matchs >= 5 && !r.defaites).length },
    activite: { tempsMin: Math.round((volees * 22) / 60),   // environ 22 secondes par volée
      jour: datees.length ? JOURS[semaine.indexOf(Math.max(...semaine))] : null,
      heure: datees.length ? heures.indexOf(Math.max(...heures)) : null,
      sessionMin: Math.round(session / 60000), joursDeSuite: suite },
  };
};

// ── DRIX : mouvements depuis la remise à zéro (hors lignes « saison ») ─────────
export const statsDrix = (mouvements, { drix = 1000, tous = mouvements } = {}) => {
  const l = (mouvements || []).filter((m) => m && m.resultat !== "saison");
  // Un match annulé et son remboursement ne sont ni un gain ni une perte. Et « en un match » veut
  // dire en un match : pas un geste de l'administrateur ni une récompense de Speedrun.
  const annules = new Set(l.filter((m) => m.resultat === "annule" && m.duel_id != null).map((m) => m.duel_id));
  const vrais = l.filter((m) => m.duel_id == null || !annules.has(m.duel_id));
  const cumul = (cle) => { const m = new Map(); vrais.forEach((x) => { if (x.date) m.set(cle(x.date), (m.get(cle(x.date)) || 0) + num(x.variation)); }); return [...m.values()]; };
  const jours = cumul(cleJour), mois = cumul(cleMois), vars = vrais.filter((m) => m.duel_id != null).map((m) => num(m.variation));
  const pos = (x) => (x > 0 ? x : null), neg = (x) => (x < 0 ? x : null);
  return {
    record: Math.max(num(drix), ...(tous || []).filter((m) => m?.resultat !== "saison").map((m) => Math.max(num(m.drix_apres), num(m.drix_avant)))),
    meilleurGain: pos(maxi(vars) ?? 0), pirePerte: neg(vars.length ? Math.min(...vars) : 0),
    meilleurJour: pos(maxi(jours) ?? 0), pireJour: neg(jours.length ? Math.min(...jours) : 0), meilleurMois: pos(maxi(mois) ?? 0),
  };
};
export const variationsParDuel = (mouvements) => {
  const m = {};
  (mouvements || []).forEach((x) => { if (x?.duel_id != null && x.resultat !== "annule") m[x.duel_id] = num(x.variation); });
  return m;
};

// ── Doubles de sortie (compteur { "1":n … "20":n, "B":n } rempli au scoreur) ────
// Ce ne sont QUE des sorties réussies : on ne peut pas en déduire les doubles les moins réussis.
export const sortiesFrequentes = (compteur) => {
  const liste = Object.entries(compteur || {}).filter(([, n]) => num(n) > 0)
    .map(([k, n]) => ({ cle: k, nom: k === "B" ? "Bull" : `D${k}`, n: num(n) }))
    .sort((a, b) => b.n - a.n || (Number(a.cle) || 99) - (Number(b.cle) || 99));
  if (!liste.length) return null;
  const total = liste.reduce((a, x) => a + x.n, 0);
  const premiers = liste.filter((x) => x.n === liste[0].n), noms = premiers.map((x) => x.nom);
  const ecrit = noms.length > 1 ? `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}` : noms[0];
  return {
    liste, total, premiers, titre: premiers.length > 1 ? "Sorties les plus fréquentes" : "Sortie la plus fréquente",
    texte: premiers.length > 1 ? `${ecrit}, ${nombre(premiers[0].n)} chacune` : `${ecrit}, ${nombre(premiers[0].n)} fois`,
  };
};

// ── Période affichée : la première qui contient quelque chose ──────────────────
export const PERIODES = [
  { cle: "7j", nom: "7 jours", jours: 7 }, { cle: "30j", nom: "Mois", jours: 30 },
  { cle: "365j", nom: "Année", jours: 365 }, { cle: "tout", nom: "Tout", jours: null },
];
export const debutPeriode = (jours, maintenant) => (jours === 30 ? debutJour(maintenant, 29) : maintenant - jours * JOUR);
export const premierePeriode = (points, { des = "7j", maintenant = Date.now(), assez = (l) => l.length > 0 } = {}) => {
  const suite = PERIODES.slice(PERIODES.findIndex((p) => p.cle === des));
  const dans = (p) => (points || []).filter((x) => p.jours == null || num(x.t ?? x.date) >= debutPeriode(p.jours, maintenant));
  return (suite.find((p) => assez(dans(p), p)) || suite.find((p) => dans(p).length > 0) || PERIODES[PERIODES.length - 1]).cle;
};

// ── Rang, écart et progression ─────────────────────────────────────────────────
export const texteRang = (rang) => {
  if (!rang?.position) return "Non classé";
  return `${rangEcrit(rang.position)} sur ${nombre(rang.total)}`;
};
export const texteEcart = (leSien, leMien) => {
  if (leSien == null || leMien == null || !Number.isFinite(Number(leSien)) || !Number.isFinite(Number(leMien))) return null;
  const e = Number(leSien) - Number(leMien);
  return e === 0 ? "Même DRIX" : e > 0 ? `Il te devance de ${nombre(e)} DRIX` : `Tu le devances de ${nombre(-e)} DRIX`;
};
// `p` = progressionDe(drix) : { pct, restant, prochain }
export const texteProgression = (p) => (p?.prochain
  ? `Encore ${nombre(p.restant)} DRIX pour passer ${p.prochain.titre}` : GRADE_MAX);
export const borne = (pct) => Math.max(0, Math.min(100, Number(pct) || 0));

// ── Face-à-face : les matchs entre deux joueurs, sur tout l'historique ─────────
// La remise à zéro des stats de l'un ne doit pas effacer les duels de l'autre.
export const faceAFace = (duels, moiId, luiId) => {
  const vues = matchsTermines(duels).filter((d) => (memeId(d.challenger_id, moiId) && memeId(d.defie_id, luiId))
    || (memeId(d.challenger_id, luiId) && memeId(d.defie_id, moiId))).map((d) => vueDuel(d, moiId));
  const v = vues.filter((x) => x.gagne).length;
  const large = vues.filter((x) => x.gagne && x.moi > x.lui).sort((a, b) => (b.moi - b.lui) - (a.moi - a.lui))[0] || null;
  return {
    vues, matchs: vues.length, victoires: v, defaites: vues.length - v,
    maMoyenne: moyenne(vues.map((x) => x.moy)),
    saMoyenne: moyenne(vues.map((x) => vueDuel(x.duel, luiId).moy)),
    plusLarge: large, ids: vues.map((x) => x.id),
  };
};

// Mon bilan contre chaque adversaire, sur tout l'historique (liste d'amis).
export const bilansContre = (duels, id) => {
  const m = new Map();
  matchsTermines(duels).forEach((d) => {
    const v = vueDuel(d, id), k = String(v.advId), r = m.get(k) || { id: v.advId, matchs: 0, victoires: 0, defaites: 0 };
    r.matchs++; if (v.gagne) r.victoires++; else r.defaites++;
    m.set(k, r);
  });
  return [...m.values()];
};

// ── Défis non terminés entre deux joueurs (match créé, pas encore joué) ────────
export const defisEnCours = (duels, moiId, luiId) => (duels || []).filter((d) => d?.statut === "accepte"
  && ((memeId(d.challenger_id, moiId) && memeId(d.defie_id, luiId)) || (memeId(d.challenger_id, luiId) && memeId(d.defie_id, moiId))));

// Enjeu d'un match classé, comme appliquerDrixDuel : K = 32 × manches, au moins 7 par manche.
export const enjeuDrix = (leMien, leSien, manches = 1) => {
  const n = Math.max(1, num(manches) || 1), ea = 1 / (1 + 10 ** ((leSien - leMien) / 400));
  return { gain: Math.max(7 * n, Math.round(32 * n * (1 - ea))), perte: Math.max(7 * n, Math.round(32 * n * ea)) };
};

// ── Dangerosité expliquée : les morceaux de scoreDanger (AppJoueurs.jsx) ───────
// ⚠️ Le calcul officiel reste scoreDanger (aligné sur la vue SQL des bots). Ici on le détaille :
// la somme des morceaux doit toujours redonner son résultat (vérifié par les tests).
export const composantesDanger = ({ winRate = 0, formePct = 0, drix = 1000, avgReel = null, checkoutPct = null, n180 = 0 }) => {
  const c = [
    { nom: "Taux de victoire", points: winRate * 0.3, max: 30, detail: `${nombre(winRate)} %` },
    { nom: "Dix derniers matchs", points: formePct * 20, max: 20, detail: `${nombre(formePct * 100)} % gagnés` },
    { nom: "Niveau DRIX", points: Math.min(20, Math.max(0, (drix - 900) / 50)), max: 20, detail: `${nombre(drix)} DRIX` },
    { nom: "Moyenne par volée", points: avgReel != null ? Math.min(15, Math.max(0, (avgReel - 30) / 3)) : 0, max: 15, detail: avgReel != null ? `${nombre(avgReel)} points` : "pas encore connue" },
    { nom: "Réussite en fermeture", points: checkoutPct != null ? Math.min(10, checkoutPct / 10) : 0, max: 10, detail: checkoutPct != null ? `${nombre(checkoutPct)} %` : "pas encore connue" },
    { nom: "180 réalisés", points: Math.min(5, n180), max: 5, detail: `${nombre(n180)} fois 180` },
  ];
  return { lignes: c, total: Math.min(100, Math.round(c.reduce((a, x) => a + x.points, 0))) };
};
