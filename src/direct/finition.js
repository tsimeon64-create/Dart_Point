// ── SORTIES CONSEILLÉES (fin sur un double) ────────────────────────────────────
// Table recopiée de AppJeux.jsx (CHECKOUTS, non exportée). L'appli n'enregistre pas la règle de
// sortie d'un match : à l'écran, toujours écrire « Sortie conseillée en double ».
// « 20 » = simple, « T20 » = triple, « D20 » = double, « 25 » = simple bull, « Bull » = 50.
const ROUTES = {
  170: "T20 T20 Bull", 167: "T20 T19 Bull", 164: "T20 T18 Bull", 161: "T20 T17 Bull", 160: "T20 T20 D20",
  158: "T20 T20 D19", 157: "T20 T19 D20", 156: "T20 T20 D18", 155: "T20 T19 D19", 154: "T20 T18 D20", 153: "T20 T19 D18",
  152: "T20 T20 D16", 151: "T20 T17 D20", 150: "T20 T18 D18", 149: "T20 T19 D16", 148: "T20 T16 D20", 147: "T20 T17 D18",
  146: "T20 T18 D16", 145: "T20 T15 D20", 144: "T20 T20 D12", 143: "T20 T17 D16", 142: "T20 T14 D20", 141: "T20 T19 D12",
  140: "T20 T16 D16", 139: "T19 T14 D20", 138: "T20 T18 D12", 137: "T19 T16 D16", 136: "T20 T20 D8", 135: "T20 T17 D12",
  134: "T20 T14 D16", 133: "T20 T19 D8", 132: "T20 T16 D12", 131: "T20 T13 D16", 130: "T20 20 Bull", 129: "T19 T16 D12",
  128: "T18 T14 D16", 127: "T20 T17 D8", 126: "T19 T19 D6", 125: "25 T20 D20", 124: "T20 T16 D8", 123: "T19 T16 D9",
  122: "T18 T20 D4", 121: "T17 T10 D20", 120: "T20 20 D20", 119: "T19 T10 D16", 118: "T20 18 D20", 117: "T20 17 D20",
  116: "T20 16 D20", 115: "T20 15 D20", 114: "T20 14 D20", 113: "T20 13 D20", 112: "T20 12 D20", 111: "T20 19 D16",
  110: "T20 18 D16", 109: "T19 20 D16", 108: "T20 16 D16", 107: "T19 18 D16", 106: "T20 14 D16", 105: "T19 16 D16",
  104: "T18 18 D16", 103: "T20 3 D20", 102: "T20 10 D16", 101: "T20 1 D20", 100: "T20 D20", 99: "T19 10 D16",
  98: "T20 D19", 97: "T19 D20", 96: "T20 D18", 95: "T19 D19", 94: "T18 D20", 93: "T19 D18", 92: "T20 D16", 91: "T17 D20",
  90: "T20 D15", 89: "T19 D16", 88: "T16 D20", 87: "T17 D18", 86: "T18 D16", 85: "T15 D20", 84: "T20 D12", 83: "T17 D16",
  82: "T14 D20", 81: "T19 D12", 80: "T20 D10", 79: "T13 D20", 78: "T18 D12", 77: "T19 D10", 76: "T20 D8", 75: "T17 D12",
  74: "T14 D16", 73: "T19 D8", 72: "T16 D12", 71: "T13 D16", 70: "T10 D20", 69: "T15 D12", 68: "T20 D4", 67: "T17 D8",
  66: "T10 D18", 65: "T19 D4", 64: "T16 D8", 63: "T13 D12", 62: "T10 D16", 61: "T15 D8", 60: "20 D20", 59: "19 D20",
  58: "18 D20", 57: "17 D20", 56: "16 D20", 55: "15 D20", 54: "14 D20", 53: "13 D20", 52: "12 D20", 51: "11 D20",
  50: "Bull", 49: "9 D20", 48: "8 D20", 47: "7 D20", 46: "6 D20", 45: "5 D20", 44: "4 D20", 43: "3 D20", 42: "2 D20", 41: "1 D20",
};
// Ces quatre-là se ferment aussi en deux fléchettes, par le bull.
const EN_DEUX = { 110: "T20 Bull", 107: "T19 Bull", 104: "T18 Bull", 101: "T17 Bull" };

const route = (reste) => {
  if (ROUTES[reste]) return ROUTES[reste].split(" ");
  if (reste > 40 || reste < 2) return null;
  if (reste % 2 === 0) return [`D${reste / 2}`];
  const double = [16, 8, 4, 2, 1].find((d) => reste > 2 * d && reste - 2 * d <= 20);   // impair : un simple, puis un double sûr
  return [String(reste - 2 * double), `D${double}`];
};

// `flechettes` = celles qu'il reste à lancer dans la volée. null = pas de sortie possible.
export const sortieConseillee = (reste, flechettes = 3) => {
  const r = Number(reste), sortie = Number.isInteger(r) ? route(r) : null;
  if (!sortie || sortie.length <= flechettes) return sortie;
  return flechettes === 2 && EN_DEUX[r] ? EN_DEUX[r].split(" ") : null;
};
export const ecrireSortie = (sortie) => (sortie || []).join(" · ");
