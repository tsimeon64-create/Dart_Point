// ── ÉCRITURE DES NOMBRES, DES DATES ET DES ACCORDS (français) ──────────────────
export const JOUR = 86400000;
export const VIDE = "—";

const fini = (n) => n !== null && n !== undefined && n !== "" && Number.isFinite(Number(n));

// 1146 → « 1 146 » ; 48.2 avec 1 décimale → « 48,2 » ; valeur absente, NaN ou infinie → « — ».
export const nombre = (n, decimales = 0) => (fini(n)
  ? Number(n).toLocaleString("fr-FR", { minimumFractionDigits: decimales, maximumFractionDigits: decimales }) : VIDE);
export const pourcent = (n) => (fini(n) ? `${nombre(n)} %` : VIDE);
export const signe = (n, decimales = 0) => {
  if (!fini(n)) return VIDE;
  const arrondi = Number(Number(n).toFixed(decimales));
  return `${arrondi > 0 ? "+" : arrondi < 0 ? "−" : ""}${nombre(Math.abs(arrondi), decimales)}`;
};

// « 0 match », « 1 match », « 2 matchs ». En français, zéro reste au singulier.
export const accord = (n, un, plusieurs = `${un}s`) => (Math.abs(Number(n) || 0) >= 2 ? plusieurs : un);
export const compte = (n, un, plusieurs) => `${nombre(n)} ${accord(n, un, plusieurs)}`;

export const rangEcrit = (position) => (position === 1 ? "1ᵉʳ" : `${nombre(position)}ᵉ`);

export const dateCourte = (t) => (t ? new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "date inconnue");
export const dateLongue = (t) => (t ? new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "date inconnue");

// Le début du jour, `n` jours avant : « 30 jours » = aujourd'hui et les 29 jours d'avant, en entier.
export const debutJour = (t, n = 0) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d.getTime(); };
export const joursDepuis = (t, maintenant = Date.now()) => Math.max(0, Math.round((debutJour(maintenant) - debutJour(t)) / JOUR));

// Le vrai délai : « aujourd'hui », « hier », « il y a 40 jours », « il y a 3 mois ».
export const delai = (t, maintenant = Date.now()) => {
  if (!t) return null;
  const j = joursDepuis(t, maintenant);
  if (j === 0) return "aujourd'hui";
  if (j === 1) return "hier";
  if (j <= 60) return `il y a ${j} jours`;
  const mois = Math.floor(j / 30.44);
  if (mois < 12) return `il y a ${mois} mois`;
  const ans = Math.floor(j / 365.25) || 1;
  return `il y a ${compte(ans, "an")}`;
};

export const duree = (min) => (min >= 60 ? `${nombre(Math.floor(min / 60))} h ${String(Math.round(min % 60)).padStart(2, "0")}` : `${Math.round(min)} min`);
