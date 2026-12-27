// ── LE TIRAGE DES DEUX SPEEDRUNS DU JOUR, DEPUIS LE 28 DÉCEMBRE 2026 ───────────
// Fichier PUR, sans React ni réseau : node tests/tirage-du-jour.test.mjs
// Avant, deux dates voisines donnaient presque le même premier nombre : la première sortie du Finish restait la
// même pendant des semaines (34), et la première volée du Scoreur toute l'année (20·20·18).
// ⚠️ Le tirage est calculé par CHAQUE téléphone à partir de la date. Changer quoi que ce soit ici donnerait des
// exercices différents à deux joueurs du même classement : il faut alors une nouvelle date de départ.
export const PREMIER_JOUR = "2026-12-28";
export const nouveauTirage = (jour) => jour >= PREMIER_JOUR;   // les jours d'avant gardent leurs exercices

// Un hasard toujours pareil pour le même texte, et sans rapport d'un texte à l'autre.
export const hasardDe = (texte) => {
  let s = 2166136261;
  for (let i = 0; i < texte.length; i++) s = Math.imul(s ^ texte.charCodeAt(i), 16777619);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
};

const minuit = (jour) => { const [a, m, j] = jour.split("-").map(Number); return Date.UTC(a, m - 1, j); };
const melanger = (table, hasard) => {
  const l = [...table];
  for (let i = l.length - 1; i > 0; i--) { const k = Math.floor(hasard() * (i + 1)); [l[i], l[k]] = [l[k], l[i]]; }
  return l;
};
// Le premier exercice du jour : toute la table y passe, dans le désordre, avant qu'un exercice revienne.
// Jamais deux jours de suite le même, même quand on recommence un tour.
export const premierDuJour = (table, jeu, jour) => {
  const n = Math.round((minuit(jour) - minuit(PREMIER_JOUR)) / 86400000), nb = table.length, tour = Math.floor(n / nb);
  const ordre = (t) => melanger(table, hasardDe(`${jeu}, tour ${t}`)), l = ordre(tour);
  if (tour > 0 && l[0] === ordre(tour - 1)[nb - 1]) [l[0], l[1]] = [l[1], l[0]];
  return l[n % nb];
};
