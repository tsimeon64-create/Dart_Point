// ── CE QUE LE BILAN RACONTE ────────────────────────────────────────────────────
// Fichier PUR : node tests/speedrun-regles.test.mjs. Part de la ligne de la base, ou du résultat encore sur
// le téléphone : les deux ont la même forme. Les temps restent au millième ; seul l'affichage les coupe.
import { SOLUTIONS } from "./finish.js";
import { DEPART, PENALITE, impacts, voleesDuJour } from "./scoreur.js";

const plusLente = (l) => { const t = l.map((x) => x.ms ?? -1), m = Math.max(...t); return l.length > 1 && m > 0 ? t.indexOf(m) : -1; };
const point = (s) => s.split(/[ ·]/).join(" · ");

const detailsFinish = (splits) => splits.map((s, i) => {
  const ta = s.darts?.length ? s.darts.join(" · ") : null, ref = SOLUTIONS[s.finish] ? point(SOLUTIONS[s.finish]) : null;
  // Avant la V8, les fléchettes tapées n'étaient pas gardées : on ne prête pas la solution au joueur.
  return { n: i + 1, avant: s.finish, ta, autre: ref !== ta ? ref : null, ms: s.timeMs ?? null, fautes: s.mistakes || 0 };
});
// `volees` : les scores seuls avant la V8, tout le détail depuis. Les impacts viennent alors du défi de ce jour.
const detailsScoreur = (volees, jour) => {
  const duJour = jour ? voleesDuJour(jour) : [];   // entraînement libre : pas de jour
  let avant = DEPART;
  return volees.map((v, i) => {
    const score = Number(v?.score ?? v), label = v?.label ?? (duJour[i]?.score === score ? duJour[i].label : null), d = { n: i + 1, avant, impacts: label ? impacts(label) : null, score, apres: avant - score, ms: v?.timeMs ?? null, reponses: v?.fautes || [] };
    avant = d.apres;
    return { ...d, fautes: d.reponses.length };
  });
};

export const bilanDe = (cle, jour, l) => {
  const officiel = Number(l.temps_ms), erreurs = Number(l.erreurs) || 0, penalites = cle === "scoreur" ? erreurs * PENALITE : 0, brut = officiel - penalites;
  const details = cle === "finish" ? detailsFinish(Array.isArray(l.splits) ? l.splits : []) : detailsScoreur(Array.isArray(l.volees) ? l.volees : [], jour);
  // Le Finish compte aussi le court affichage après chaque bonne réponse : on le dit, sinon l'addition semble fausse.
  const passages = cle === "finish" && details.length ? Math.max(0, officiel - details.reduce((t, d) => t + (d.ms || 0), 0)) : 0;
  return { cle, jour, officiel, brut, penalites, erreurs, details, passages, nb: details.length || Number(l.nb_volees) || 0, lente: plusLente(details) };
};

// Un record est battu seulement par un temps enregistré, et s'il y avait un temps à battre.
// `avant` : mon meilleur temps des autres jours ; null = aucun ; undefined = pas lu.
export const recordDe = (avant, temps, confirme = true) => ({
  meilleur: confirme && temps > 0 ? Math.min(temps, avant ?? Infinity) : avant ?? null,
  battu: !!(confirme && temps > 0 && avant > 0 && temps < avant), premier: confirme && temps > 0 && avant === null, avant: avant ?? null,
});
