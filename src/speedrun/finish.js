// ── FINISH SPEEDRUN : LES RÈGLES ───────────────────────────────────────────────
// Fichier PUR, sans React ni réseau : node tests/speedrun-regles.test.mjs
// ⚠️ Le tirage du jour est calculé par CHAQUE téléphone à partir de la date. Changer une table, l'ordre d'une
// table ou le tirage donnerait des sorties différentes à deux joueurs du même classement.
import { hasardDe, nouveauTirage, premierDuJour } from "../tirageDuJour.js";

// Une solution de référence par score. Il en existe souvent d'autres, tout aussi bonnes.
export const SOLUTIONS = {
  170:"T20 T20 Bull", 167:"T20 T19 Bull", 164:"T20 T18 Bull", 161:"T20 T17 Bull",
  160:"T20 T20 D20",
  158:"T20 T20 D19", 157:"T20 T19 D20",
  156:"T20 T20 D18", 155:"T20 T19 D19", 154:"T20 T18 D20",
  153:"T20 T19 D18", 152:"T20 T20 D16", 151:"T20 T17 D20",
  150:"T20 T18 D18", 149:"T20 T19 D16", 148:"T20 T16 D20",
  147:"T20 T17 D18", 146:"T20 T18 D16", 145:"T20 T15 D20",
  144:"T20 T20 D12", 143:"T20 T17 D16", 142:"T20 T14 D20",
  141:"T20 T19 D12", 140:"T20 T16 D16", 139:"T19 T14 D20",
  138:"T20 T18 D12", 137:"T19 T16 D16",
  136:"T20 T20 D8",  135:"T20 T17 D12", 134:"T20 T14 D16",
  133:"T20 T19 D8",  132:"T20 T16 D12", 131:"T20 T13 D16",
  130:"T20 20 Bull",
  129:"T19 T16 D12", 128:"T18 T14 D16", 127:"T20 T17 D8",
  126:"T19 T19 D6",  125:"25 T20 D20",  124:"T20 T16 D8",
  123:"T19 T16 D9",  122:"T18 T20 D4",  121:"T17 T10 D20",
  120:"T20 20 D20",  119:"T19 T10 D16",
  118:"T20 18 D20",  117:"T20 17 D20",  116:"T20 16 D20",
  115:"T20 15 D20",  114:"T20 14 D20",  113:"T20 13 D20",
  112:"T20 12 D20",  111:"T20 19 D16",  110:"T20 18 D16",
  109:"T19 20 D16",  108:"T20 16 D16",  107:"T19 18 D16",
  106:"T20 14 D16",  105:"T19 16 D16",  104:"T18 18 D16",
  103:"T20 3 D20",   102:"T20 10 D16",  101:"T20 1 D20",
  100:"T20 D20",     99:"T19 10 D16",
  98:"T20 D19",  97:"T19 D20",  96:"T20 D18",  95:"T19 D19",
  94:"T18 D20",  93:"T19 D18",  92:"T20 D16",  91:"T17 D20",
  90:"T20 D15",  89:"T19 D16",  88:"T16 D20",  87:"T17 D18",
  86:"T18 D16",  85:"T15 D20",  84:"T20 D12",  83:"T17 D16",
  82:"T14 D20",  81:"T19 D12",  80:"T20 D10",  79:"T13 D20",
  78:"T18 D12",  77:"T19 D10",  76:"T20 D8",   75:"T17 D12",
  74:"T14 D16",  73:"T19 D8",   72:"T16 D12",  71:"T13 D16",
  70:"T10 D20",  69:"T15 D12",  68:"T20 D4",   67:"T17 D8",
  66:"T10 D18",  65:"T19 D4",   64:"T16 D8",   63:"T13 D12",
  62:"T10 D16",  61:"T15 D8",   60:"20 D20",
  59:"19 D20",   58:"18 D20",   57:"17 D20",   56:"16 D20",
  55:"15 D20",   54:"14 D20",   53:"13 D20",   52:"12 D20",
  51:"11 D20",   50:"Bull",
  49:"9 D20",    48:"8 D20",    47:"7 D20",    46:"6 D20",
  45:"5 D20",    44:"4 D20",    43:"3 D20",    42:"2 D20",
  41:"1 D20",    40:"D20",
  38:"D19", 36:"D18", 34:"D17", 32:"D16", 30:"D15",
  28:"D14", 26:"D13", 24:"D12", 22:"D11", 20:"D10",
  18:"D9",  16:"D8",  14:"D7",  12:"D6",  10:"D5",
   8:"D4",   6:"D3",   4:"D2",   2:"D1",
};
const TOUTES = Object.keys(SOLUTIONS).map(Number), parties = (f) => SOLUTIONS[f].split(" ");
const UNE = TOUTES.filter((f) => parties(f).length === 1);                                   // un double, rien d'autre
const DEUX = TOUTES.filter((f) => parties(f).length === 2 && parties(f)[0].startsWith("T"));   // un triple, puis un double
const TROIS = TOUTES.filter((f) => parties(f).length === 3);

// Jusqu'au 27/12/2026. Gardé pour les bilans des jours passés.
const ancienHasard = (jour) => {
  const graine = jour.replace(/-/g, "").split("").reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 0);
  let s = (graine ^ 0xdeadbeef) >>> 0;
  return () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 0x100000000; };
};
// Cinq sorties différentes : une à 1 fléchette, une à 2, trois à 3. `sauf` : à ne pas montrer (entraînement libre).
const tirer = (hasard, sauf = [], premiere = null) => {
  const pris = new Set(sauf);
  return [UNE, DEUX, TROIS, TROIS, TROIS].map((table, i) => {
    if (!i && premiere) { pris.add(premiere); return premiere; }
    const libres = table.filter((f) => !pris.has(f)), f = libres[Math.floor(hasard() * libres.length)];
    pris.add(f); return f;
  });
};
export const sortiesDuJour = (jour) => (nouveauTirage(jour) ? tirer(hasardDe(`finish ${jour}`), [], premierDuJour(UNE, "sortie du jour", jour)) : tirer(ancienHasard(jour)));
export const sortiesLibres = (jours, hasard = Math.random) => tirer(hasard, jours.flatMap(sortiesDuJour));
export const NB_SORTIES = 5;

// ── Une fléchette : { mult: 1 | 2 | 3, num: 1 à 20, ou 25 } ──
export const existe = ({ mult, num }) => (num === 25 ? mult < 3 : num >= 1 && num <= 20);   // pas de triple au centre
export const valeur = ({ mult, num }) => mult * num;
export const libelle = ({ mult, num }) => (num === 25 ? (mult === 2 ? "Bull" : "25") : `${["", "D", "T"][mult - 1]}${num}`);
export const somme = (tirs) => tirs.reduce((t, x) => t + valeur(x), 0);
// N'importe quelle combinaison légale : le compte juste, et la dernière dans un double (le bull, D25, en est un).
export const estJuste = (cible, tirs) => tirs.length > 0 && tirs.length <= 3 && tirs.every(existe) && somme(tirs) === cible && tirs[tirs.length - 1].mult === 2;

// ── Le temps ──
// Après une bonne réponse, 0,6 s d'affichage avant la sortie suivante : elles comptent dans le temps officiel, mais
// pas dans celui de la sortie. Une erreur n'ajoute rien, elle bloque la saisie 0,9 s pendant que le chrono court.
export const PASSAGE = 600, BLOCAGE = 900;

// ── La saisie : trois cases, celle qu'on remplit, et le multiplicateur ──
// Après chaque fléchette, le multiplicateur revient à Simple et la case vide suivante est choisie. Les trois
// cases pleines, aucune n'est choisie : un appui de trop ne remplace rien. Toucher une case permet de la changer.
export const VIDE = { cases: [null, null, null], actif: 0, mult: 1 };
export const tirsDe = (s) => s.cases.filter(Boolean);
export const saisir = (s, { type, valeur: v }) => {
  if (type === "mult") return { ...s, mult: v };
  if (type === "case") return { ...s, actif: v };
  if (type === "num") {
    const tir = { mult: s.mult, num: v };
    if (s.actif < 0 || !existe(tir)) return s;
    const cases = s.cases.map((c, i) => (i === s.actif ? tir : c)), apres = cases.findIndex((c, i) => !c && i > s.actif);
    return { cases, actif: apres >= 0 ? apres : cases.indexOf(null), mult: 1 };
  }
  // Effacer : la case choisie si elle est pleine, sinon la dernière remplie.
  const i = s.cases[s.actif] ? s.actif : [2, 1, 0].find((k) => s.cases[k]) ?? -1;
  return i < 0 ? { ...s, mult: 1 } : { cases: s.cases.map((c, k) => (k === i ? null : c)), actif: i, mult: 1 };
};
