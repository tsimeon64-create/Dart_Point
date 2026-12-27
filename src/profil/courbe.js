// ── GÉOMÉTRIE DES COURBES (sans affichage) ─────────────────────────────────────
import { JOUR } from "./formats.js";
import { PERIODES, debutPeriode, premierePeriode } from "./statsJoueur.js";

const jours = (cle) => PERIODES.find((p) => p.cle === cle)?.jours ?? null;
const sansPoint = (s) => s.replace(".", "");
const ecrire = (t, o) => sansPoint(new Date(t).toLocaleDateString("fr-FR", o));
const debutJour = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const debutMois = (t) => { const d = new Date(t); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); };

export const echelle = (vals, pas, marge, plancher = -Infinity) => {
  let mini = Math.min(...vals), maxi = Math.max(...vals);
  if (mini === maxi) { mini -= marge; maxi += marge; }
  const p = pas.find((x) => x >= (maxi - mini) / 4) || pas[pas.length - 1];
  const bas = Math.max(plancher, Math.floor(mini / p) * p), haut = Math.ceil(maxi / p) * p;
  const traits = [];
  for (let v = bas; v <= haut + 0.001 && traits.length < 40; v += p) traits.push(v);
  return { bas, haut, traits };
};
const cinqDates = (debut, fin, format) => Array.from({ length: 5 }, (_, i) => { const t = debut + ((fin - debut) * i) / 4; return { t, nom: format(t) }; });
const reperesMois = (debut, fin) => {
  const mois = [];
  for (const d = new Date(debutMois(debut)); d.getTime() <= fin && mois.length < 400; d.setMonth(d.getMonth() + 1)) mois.push(d.getTime());
  const pas = Math.max(1, Math.ceil(mois.length / 6)), annee = mois.length > 13;
  return mois.filter((_, i) => i % pas === 0).map((t) => ({ t: t + 14 * JOUR, nom: ecrire(t, annee ? { month: "short", year: "2-digit" } : { month: "short" }) }));
};

// Le DRIX est un NIVEAU : on trace chaque valeur, du début de la période à aujourd'hui.
// L'écart affiché va du premier au dernier point de la courbe. Le retour à 1 000 du début de saison se
// voit sur la courbe, mais n'est pas une perte : avant, un joueur à 1 800 « perdait 784 DRIX ». On le
// reconnaît à sa ligne « saison », jamais au score : on peut retomber sur 1 000 en jouant.
export const estRemise = (m) => m.resultat === "saison";
// `doute` (voir classement/doublettes.js) : score de départ incertain, l'écart vaut alors null.
export const courbeDrix = (mouvements, actuel, periode, maintenant = Date.now(), doute = null) => {
  const l = (mouvements || []).filter((m) => m?.date).map((m) => { const v = m.drix_apres ?? m.drix_avant ?? actuel, v0 = m.drix_avant ?? m.drix_apres ?? actuel; return { t: Number(m.date), v, v0, remise: estRemise(m) }; }).sort((a, b) => a.t - b.t);
  if (!l.length) return null;
  const n = jours(periode), debut = n == null ? l[0].t : debutPeriode(n, maintenant), fin = Math.max(maintenant, l[l.length - 1].t);
  const avant = l.filter((p) => p.t < debut), dedans = l.filter((p) => p.t >= debut);
  const points = [{ t: debut, v: dedans.length ? dedans[0].v0 : (avant.at(-1) ?? l[0]).v }];
  dedans.forEach((p) => { if (p.remise) points.push({ t: p.t, v: p.v0 }); points.push(p); });   // la remise tombe d'un coup
  const remises = dedans.filter((p) => p.remise), rendu = remises.reduce((a, p) => a + p.v - p.v0, 0);
  points.push({ t: fin, v: actuel });
  const reperes = periode === "7j" ? Array.from({ length: 7 }, (_, i) => { const t = debutJour(maintenant) + JOUR / 2 - (6 - i) * JOUR; return { t, nom: ecrire(t, { weekday: "short" }) }; })
    : periode === "365j" ? reperesMois(debut, fin)
      : cinqDates(debut, fin, (t) => ecrire(t, periode === "30j" ? { day: "numeric", month: "numeric" } : fin - debut > 400 * JOUR ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" }));
  return { debut, fin, points, nb: dedans.length - remises.length, reperes, saison: remises.length > 0, variation: n != null && doute?.(debut) ? null : dedans.length ? Math.round(actuel - points[0].v - rendu) : 0, ...echelle(points.map((p) => p.v), [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000], 20) };
};

// La moyenne est un ÉCHANTILLON par match : un point par jour joué (semaine, mois) ou par mois
// (année, tout), sauf si tout tient dans un seul mois : on garde alors un point par jour. La fenêtre commence toujours à un début de jour ou de mois : sinon le premier
// point ne compterait qu'une partie de ses matchs et la variation pouvait changer de signe.
const parMois = (periode) => periode === "365j" || periode === "tout";
export const pointsMoyenne = (matchs, periode, maintenant = Date.now()) => {
  const l = (matchs || []).filter((m) => m?.t && m.v > 0).sort((a, b) => a.t - b.t);
  if (!l.length) return { points: [], nb: 0, debut: 0, fin: 0, unite: "jour" };
  const n = jours(periode), mois = parMois(periode);
  let debut;
  if (n == null) debut = debutMois(l[0].t);
  else if (mois) { const d = new Date(debutMois(maintenant)); d.setMonth(d.getMonth() - 11); debut = d.getTime(); }
  else debut = debutJour(maintenant - (n - 1) * JOUR);
  const fin = n == null ? Math.max(maintenant, l[l.length - 1].t) : maintenant;
  const grouper = (cle) => {
    const groupes = new Map();
    l.filter((m) => m.t >= debut && m.t <= fin).forEach((m) => { const k = cle(m.t), g = groupes.get(k) || { s: 0, n: 0, t: 0 }; g.s += m.v; g.n++; g.t += m.t; groupes.set(k, g); });
    return [...groupes.values()].map((g) => ({ t: g.t / g.n, v: g.s / g.n, n: g.n })).sort((a, b) => a.t - b.t);
  };
  const lesMois = mois ? grouper(debutMois) : [], points = lesMois.length >= 2 ? lesMois : grouper(debutJour);
  return { points, nb: points.reduce((a, p) => a + p.n, 0), debut, fin, unite: points === lesMois ? "mois" : "jour" };
};
export const courbeMoyenne = (matchs, periode, maintenant = Date.now()) => {
  const { points, nb, debut, fin, unite } = pointsMoyenne(matchs, periode, maintenant);
  if (points.length < 2) return null;
  const reperes = periode === "7j" ? Array.from({ length: 7 }, (_, i) => { const t = debut + i * JOUR + JOUR / 2; return { t, nom: ecrire(t, { weekday: "short" }) }; })
    : parMois(periode) ? reperesMois(debut, fin) : cinqDates(debut, fin, (t) => ecrire(t, { day: "numeric", month: "numeric" }));
  return { debut, fin, points, nb, reperes, unite, variation: points[points.length - 1].v - points[0].v, ...echelle(points.map((p) => p.v), [1, 2, 5, 10, 20, 25, 50, 100], 5, 0) };
};

// Période proposée à l'ouverture : la première qui a quelque chose à montrer.
export const periodeDrix = (mouvements, maintenant) => premierePeriode((mouvements || []).filter((m) => !estRemise(m)).map((m) => ({ t: m.date })), { des: "7j", maintenant });
export const periodeMoyenne = (matchs, maintenant = Date.now()) =>
  ["7j", "30j", "365j", "tout"].find((p) => pointsMoyenne(matchs, p, maintenant).points.length >= 2) || "tout";
