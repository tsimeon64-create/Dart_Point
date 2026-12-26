// ── LES GRADES DRIX : LA SEULE DÉFINITION DE L'APPLI ───────────────────────────
// Classement, profils, accueil, Comptoir, direct et aide lisent tous cette liste.
// `min` est compris : à 1 100 tout rond, on est Confirmé. `cle` = nom du fichier dans public/grades.
// À ne pas confondre avec le niveau d'activité (l'XP) ni avec la place au classement.
export const GRADES = [
  { cle: "debutant",    titre: "Débutant",    min: 0,    color: "#64748b" },
  { cle: "amateur",     titre: "Amateur",     min: 900,  color: "#60a5fa" },
  { cle: "confirme",    titre: "Confirmé",    min: 1100, color: "#22c55e" },
  { cle: "expert",      titre: "Expert",      min: 1300, color: "#f59e0b" },
  { cle: "elite",       titre: "Élite",       min: 1500, color: "#a78bfa" },
  { cle: "legende",     titre: "Légende",     min: 1700, color: "#f97316" },
  { cle: "master-bull", titre: "Master Bull", min: 2500, color: "#ef4444" },
  { cle: "titan",       titre: "Titan",       min: 3200, color: "#dc2626" },
  { cle: "mythique",    titre: "Mythique",    min: 4000, color: "#fbbf24" },
];
export const DRIX_DEPART = 1000;   // un nouveau compte, et tout le monde au début d'une saison

// Une valeur absente vaut 1 000, comme en base. Zéro reste zéro.
const valeur = (drix) => (drix === null || drix === undefined || drix === "" || !Number.isFinite(Number(drix)) ? DRIX_DEPART : Number(drix));

export const gradeDe = (drix) => {
  const d = valeur(drix);
  return GRADES.reduce((g, x) => (d >= x.min ? x : g), GRADES[0]);
};

// Le chemin vers le grade suivant. Arrondi vers le bas : 100 % n'est jamais affiché avant d'y être.
export const progressionDe = (drix) => {
  const d = valeur(drix), i = GRADES.indexOf(gradeDe(d)), prochain = GRADES[i + 1] || null;
  if (!prochain) return { pct: 100, restant: 0, prochain: null };
  const pct = Math.floor(((d - GRADES[i].min) * 100) / (prochain.min - GRADES[i].min));
  return { pct: Math.max(0, Math.min(100, pct)), restant: prochain.min - d, prochain };
};
export const GRADE_MAX = "Grade maximal atteint";
