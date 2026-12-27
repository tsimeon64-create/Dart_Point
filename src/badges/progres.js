// ── OÙ EN EST UN BADGE : ses chiffres, les plus proches, le jour où il a été gagné ──
// Rien n'est inventé : sans compteur sûr, pas de chiffre ; sans trace du jour, pas de date.
import { ALL_BADGES, computeBadgeValues } from "./regles.js";

const DEPART_DRIX = 1000;   // tout le monde commence à 1 000 : la barre d'un record part de là
const S = (un, plusieurs = `${un}s`) => [un, plusieurs];

// cle : le compteur de computeBadgeValues. unite : ce qu'on compte. cumul : ne redescend jamais, donc « bientôt gagné » a un sens.
// note : ce que le compteur compte vraiment, quand la condition écrite ne le dit pas.
const COMPTEURS = {
  s_180_: { cle: "nb180", unite: S("fois 180", "fois 180"), cumul: true },
  s_100_: { cle: "nb100", unite: S("volée"), cumul: true, note: "Le compteur prend les volées de 100 à 139 points." },
  s_140_: { cle: "nb140", unite: S("volée"), cumul: true, note: "Le compteur prend les volées de 140 à 179 points." },
  f_100_: { cle: "nbFinishes100", unite: S("sortie"), cumul: true },
  d_win: { cle: "victoires", unite: S("victoire"), cumul: true },
  d_serie: { cle: "meilleureSerieW", unite: S("victoire d'affilée", "victoires d'affilée"), record: "Ta meilleure série" },
  p_: { cle: "parties", unite: S("partie"), cumul: true },
  a26_: { cle: "nb26", unite: S("fois 26", "fois 26"), cumul: true },
  dr_: { cle: "maxDrix", unite: S("DRIX", "DRIX"), cumul: true, record: "Ton record" },
  soc_: { cle: "nbAmis", unite: S("ami"), cumul: true },
  str_: { cle: "streakJours", unite: S("jour d'affilée", "jours d'affilée"), record: "Ta série en cours", note: "Les jours doivent se suivre : un jour sans duel et la série repart de zéro." },
};
// Badges à faire une fois, ou sans compteur : une précision, jamais de chiffre.
const DOUBLETTE = "Les parties en doublette ne sont pas encore comptées pour ce badge.";
const NOTES = {
  d_giant: "L'appli le reconnaît à une victoire qui rapporte au moins 24 DRIX.",
  dbl_1: DOUBLETTE, dbl_10: DOUBLETTE, dbl_50: DOUBLETTE,
};
const SANS_CHIFFRE = new Set(["s_180_1", "d_win1", "soc_1", "soc_trn", "soc_wtrn"]);   // « 0 sur 1 » n'apprend rien
const compteur = (id) => (SANS_CHIFFRE.has(id) ? null : COMPTEURS[Object.keys(COMPTEURS).find((k) => id.startsWith(k))] || null);

export const noteDe = (b) => NOTES[b.id] || compteur(b.id)?.note || null;

// { n, sur, part (0 à 1), unite, record, cumul }, ou null si aucun compteur fiable.
export const progresDe = (b, valeurs) => {
  const c = compteur(b.id), n = c && valeurs ? Number(valeurs[c.cle]) : NaN;
  if (!Number.isFinite(n)) return null;
  const drix = b.id.startsWith("dr_"), sur = drix ? Number(b.id.slice(3)) : b.seuil, de = drix ? DEPART_DRIX : 0;
  return { n: Math.max(0, n), sur, part: Math.min(1, Math.max(0, (n - de) / (sur - de))), unite: c.unite, record: c.record || null, cumul: !!c.cumul };
};

// Les badges les plus proches : seulement des compteurs qui montent toujours, et déjà commencés.
export const plusProches = (valeurs, acquis, combien = 3) => {
  const faits = new Set(acquis);
  return ALL_BADGES.filter((b) => !faits.has(b.id)).map((b) => ({ b, p: progresDe(b, valeurs) }))
    .filter(({ p }) => p?.cumul && p.part > 0 && p.part < 1)
    .sort((x, y) => y.p.part - x.p.part || (x.p.sur - x.p.n) - (y.p.sur - y.p.n)).slice(0, combien);
};

// ── Le jour où la condition a été remplie ──────────────────────────────────────
const parDate = (duels) => (duels || []).filter((d) => d?.statut === "termine" && d.date).sort((a, b) => a.date - b.date);
// Le compteur ne fait que monter avec les matchs : on cherche le premier match où le badge est gagné.
const premierMatch = (liste, gagne) => {
  if (!liste.length || !gagne(liste)) return null;
  let bas = 1, haut = liste.length;
  while (bas < haut) { const m = (bas + haut) >> 1; if (gagne(liste.slice(0, m))) haut = m; else bas = m + 1; }
  return liste[bas - 1].date;
};
const jour = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const LUS_DANS_LES_MATCHS = /^(s_|f_|d_serie|a26_)/;

// Une date en millisecondes, une question à poser à la base ({ chemin }), ou null : on ne sait pas.
export const jourDuBadge = (b, { joueur, duels, valeurs }) => {
  const liste = parDate(duels), id = joueur.id;
  if (LUS_DANS_LES_MATCHS.test(b.id)) return premierMatch(liste, (l) => b.val(computeBadgeValues(joueur, null, l, [], [])) >= b.seuil);
  if (/^(d_first|d_win|p_)/.test(b.id)) {
    // Ces compteurs-là sont tenus à part des matchs : on ne date que si les deux racontent la même histoire.
    // Pour un tout premier match, il suffit qu'aucun ne manque.
    const victoire = b.id.startsWith("d_win"), l = victoire ? liste.filter((d) => d.gagnant_id === id) : liste, n = Number(victoire ? valeurs?.victoires : valeurs?.parties);
    return l.length === n || (b.seuil === 1 && l.length > n) ? l[b.seuil - 1]?.date ?? null : null;
  }
  if (b.id.startsWith("str_")) {
    let suite = 0, avant = null;
    for (const d of liste) {
      const j = jour(d.date);
      if (j === avant) continue;
      suite = avant !== null && (j - avant) / 86400000 <= 1 ? suite + 1 : 1; avant = j;   // même règle que regles.js
      if (suite >= b.seuil) return d.date;
    }
    return null;
  }
  const premier = (filtre) => ({ chemin: `drix_mouvements?joueur_id=eq.${id}&${filtre}&order=date.asc&limit=1&select=date` });
  if (b.id.startsWith("dr_")) return premier(`or=(resultat.is.null,resultat.neq.saison)&drix_apres=gte.${b.id.slice(3)}`);
  if (b.id === "d_giant") return premier("resultat=eq.victoire&variation=gte.24");
  return null;   // amis, tournois, doublettes : la base ne garde pas le jour
};
