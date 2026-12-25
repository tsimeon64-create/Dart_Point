// src/theme.js — Source de vérité des tokens Dart Point
// Importer C depuis ce fichier dans tous les composants

export const C = {
  // Fonds
  bg:           "#0B0B0F",
  bgCard:       "#17171F",
  bgElevated:   "#111116",
  bgNav:        "#0B0B0F",
  // Rétrocompat (anciens noms)
  card:         "#17171F",
  // Bordures
  border:       "#34343E",
  borderNav:    "#1a1a26",
  // Accent orange
  accent:       "#f97316",
  accentDark:   "#ea580c",
  accentGlow:   "#f9731625",
  accentTint:   "#f9731614",
  accentBorder: "#f9731630",
  // Texte
  text:         "#FFF3D9",
  muted:        "#C9C6C1",
  textNav:      "#c8ccd4",
  textLabel:    "#3d4758",
  // Sémantique
  green:        "#22c55e",
  greenBg:      "#14532d",
  greenLive:    "#4ade80",
  red:          "#ef4444",
  redBg:        "#7f1d1d",
  redLight:     "#f87171",
  yellow:       "#fbbf24",
  yellowDeep:   "#f59e0b",
  yellowBg:     "#78350f",
  purple:       "#a78bfa",
  purpleDark:   "#7c3aed",
  blue:         "#60a5fa",
  emerald:      "#34d399",
  // Podium
  gold:         "#fbbf24",
  goldDeep:     "#f59e0b",
  silver:       "#cbd5e1",
  bronze:       "#fb923c",
};

// Z-index scale
export const Z = {
  sticky:   10,
  navbar:   200,
  drawer:   500,
  dropdown: 300,
  modal:    1000,
  popup:    9998,
  toast:    10001,
};

// Numpad / Scoreur
export const SCORER = {
  numpadFont:   30,
  numpadRadius: 10,
  touchMinSize: 48,
};
