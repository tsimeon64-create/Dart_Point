// ── SCOREUR SPEEDRUN : LES RÈGLES ──────────────────────────────────────────────
// Fichier PUR, sans React ni réseau : node tests/speedrun-regles.test.mjs
// ⚠️ Les volées du jour sont calculées par CHAQUE téléphone à partir de la date. Changer une table, l'ordre d'une
// table ou le tirage donnerait des calculs différents à deux joueurs du même classement.
import { hasardDe, nouveauTirage, premierDuJour } from "../tirageDuJour.js";

// Des volées réalistes (joueur moyen, 50 à 65 points). `weight` : la chance de sortir.
const VOLEES = [
  // ─── 180s très rares (~1%)
  { score: 180, label: "T20·T20·T20", weight: 1 },

  // ─── 140-179 rares (~4%)
  { score: 160, label: "T20·T20·D20", weight: 1 },
  { score: 140, label: "T20·T20·20",  weight: 3 },

  // ─── 100-139 gros scores (~10%)
  { score: 137, label: "T20·T19·20",  weight: 3 }, // 60+57+20
  { score: 125, label: "T20·T20·5",   weight: 2 }, // 60+60+5
  { score: 121, label: "T20·T19·4",   weight: 2 }, // 60+57+4
  { score: 113, label: "T19·T18·2",   weight: 1 }, // 57+54+2
  { score: 100, label: "T20·20·20",   weight: 4 }, // 60+20+20

  // ─── 60-99 (très commun ~35%)
  { score: 99,  label: "T19·20·D11",  weight: 3 }, // 57+20+22
  { score: 97,  label: "T19·20·20",   weight: 4 }, // 57+20+20
  { score: 85,  label: "T20·20·5",    weight: 6 }, // 60+20+5
  { score: 81,  label: "T19·19·5",    weight: 5 }, // 57+19+5
  { score: 75,  label: "T20·5·10",    weight: 4 }, // 60+5+10
  { score: 73,  label: "T19·15·1",    weight: 3 }, // 57+15+1
  { score: 65,  label: "T19·5·3",     weight: 4 }, // 57+5+3
  { score: 60,  label: "20·20·20",    weight: 6 }, // 20+20+20

  // ─── Volées "humaines" : gros puis raté (~3%)
  { score: 59,  label: "T19·1·1",     weight: 2 }, // 57+1+1 T19 raté
  { score: 62,  label: "T20·1·1",     weight: 2 }, // 60+1+1
  { score: 64,  label: "T20·2·2",     weight: 2 }, // 60+2+2

  // ─── 40-58 ratés moyens (~25%)
  { score: 58,  label: "20·20·18",    weight: 4 }, // 20+20+18
  { score: 55,  label: "20·15·20",    weight: 4 }, // 20+15+20
  { score: 50,  label: "20·10·20",    weight: 4 }, // 20+10+20
  { score: 45,  label: "20·20·5",     weight: 5 }, // 20+20+5
  { score: 40,  label: "20·15·5",     weight: 4 }, // 20+15+5

  // ─── 25-39 ratés (~15%)
  { score: 39,  label: "20·15·4",     weight: 3 }, // 20+15+4
  { score: 35,  label: "20·5·10",     weight: 3 }, // 20+5+10
  { score: 32,  label: "20·5·7",      weight: 3 }, // 20+5+7
  { score: 28,  label: "20·5·3",      weight: 3 }, // 20+5+3
  { score: 26,  label: "20·5·1",      weight: 4 }, // 20+5+1

  // ─── <25 très ratés "humains" (~7%)
  { score: 22,  label: "20·1·1",      weight: 3 }, // 20+1+1
  { score: 18,  label: "5·5·8",       weight: 2 }, // 5+5+8
  { score: 14,  label: "5·1·8",       weight: 2 }, // 5+1+8
  { score: 11,  label: "5·5·1",       weight: 2 }, // 5+5+1
  { score: 7,   label: "5·1·1",       weight: 2 }, // 5+1+1
];

// La dernière volée : la sortie qui amène à zéro.
const SORTIES = {
  170:"T20·T20·Bull", 167:"T20·T19·Bull", 164:"T20·T18·Bull", 161:"T20·T17·Bull",
  160:"T20·T20·D20", 158:"T20·T20·D19", 157:"T20·T19·D20",
  156:"T20·T20·D18", 155:"T20·T19·D19", 154:"T20·T18·D20",
  153:"T20·T19·D18", 152:"T20·T20·D16", 151:"T20·T17·D20",
  150:"T20·T18·D18", 149:"T20·T19·D16", 148:"T20·T16·D20",
  147:"T20·T17·D18", 146:"T20·T18·D16", 145:"T20·T15·D20",
  144:"T20·T20·D12", 143:"T20·T17·D16", 142:"T20·T14·D20",
  141:"T20·T19·D12", 140:"T20·T16·D16", 139:"T19·T14·D20",
  138:"T20·T18·D12", 137:"T19·T16·D16", 136:"T20·T20·D8",
  135:"T20·T17·D12", 134:"T20·T14·D16", 133:"T20·T19·D8",
  132:"T20·T16·D12", 131:"T20·T13·D16", 130:"T20·20·Bull",
  129:"T19·T16·D12", 128:"T18·T14·D16", 127:"T20·T17·D8",
  126:"T19·T19·D6", 125:"25·T20·D20", 124:"T20·T16·D8",
  123:"T19·T16·D9", 122:"T18·T20·D4", 121:"T17·T10·D20",
  120:"T20·20·D20", 119:"T19·T12·D13", 118:"T20·18·D20",
  117:"T20·17·D20", 116:"T20·16·D20", 115:"T20·15·D20",
  114:"T20·14·D20", 113:"T20·13·D20", 112:"T20·12·D20",
  111:"T20·11·D20", 110:"T20·Bull", 109:"T20·9·D20",
  108:"T20·16·D16", 107:"T19·10·D20", 106:"T20·6·D20",
  105:"T20·5·D20",  104:"T18·Bull",    103:"T19·6·D20",
  102:"T20·10·D16", 101:"T17·Bull",    100:"T20·D20",
  99:"T19·10·D16", 98:"T20·D19", 97:"T19·D20",
  96:"T20·D18", 95:"T19·D19", 94:"T18·D20",
  93:"T19·D18", 92:"T20·D16", 91:"T17·D20",
  90:"T18·D18", 89:"T19·D16", 88:"T16·D20",
  87:"T17·D18", 86:"T18·D16", 85:"T15·D20",
  84:"T20·D12", 83:"T17·D16", 82:"T14·D20",
  81:"T19·D12", 80:"T16·D16", 79:"T19·D11",
  78:"T18·D12", 77:"T19·D10", 76:"T20·D8",
  75:"T17·D12", 74:"T14·D16", 73:"T19·D8",
  72:"T16·D12", 71:"T13·D16", 70:"T18·D8",
  69:"T15·D12", 68:"T16·D10", 67:"T17·D8",
  66:"T14·D12", 65:"T11·D16", 64:"T16·D8",
  63:"T13·D12", 62:"T10·D16", 61:"T15·D8",
  60:"20·D20", 59:"19·D20",  58:"18·D20",
  57:"17·D20", 56:"16·D20",  55:"15·D20",
  54:"14·D20", 53:"13·D20",  52:"12·D20",
  51:"11·D20", 50:"Bull",     49:"9·D20",
  48:"8·D20",  47:"7·D20",   46:"6·D20",
  45:"5·D20",  44:"12·D16",  43:"3·D20",
  42:"10·D16", 41:"9·D16",   40:"D20",
  39:"7·D16",  38:"D19",     37:"5·D16",
  36:"D18",    35:"3·D16",   34:"D17",
  33:"1·D16",  32:"D16",     31:"7·D12",
  30:"D15",    29:"5·D12",   28:"D14",
  27:"3·D12",  26:"D13",     25:"1·D12",
  24:"D12",    23:"7·D8",    22:"D11",
  21:"5·D8",   20:"D10",     18:"D9",
  16:"D8",     14:"D7",      12:"D6",
  10:"D5",     8:"D4",       6:"D3",
  4:"D2",      2:"D1",
};

// Jusqu'au 27/12/2026. Gardé pour les bilans des jours passés.
const ancienHasard = (jour) => {
  const [a, m, j] = jour.split("-").map(Number);
  let s = (a * 10000 + m * 100 + j) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
};
const choisir = (volees, hasard) => {
  let r = hasard() * volees.reduce((t, v) => t + v.weight, 0);
  for (const v of volees) { r -= v.weight; if (r <= 0) return v; }
  return volees[0];
};
export const DEPART = 501;
// De 501 à 0. Une volée ne laisse jamais 1, ni un score de fin impossible.
const tirer = (hasard, premiere = null) => {
  const volees = premiere ? [{ score: premiere.score, label: premiere.label }] : [];
  let reste = DEPART - (premiere?.score || 0);
  while (reste > 0 && volees.length < 25) {
    if (reste <= 170 && SORTIES[reste]) { volees.push({ score: reste, label: SORTIES[reste] }); break; }
    const sures = VOLEES.filter(({ score }) => { const r = reste - score; return r >= 0 && r !== 1 && !(r > 0 && r <= 170 && !SORTIES[r]); });
    const possibles = sures.length ? sures : VOLEES.filter(({ score }) => score <= reste && reste - score !== 1);
    if (!possibles.length) break;
    const { score, label } = choisir(possibles, hasard);
    volees.push({ score, label }); reste -= score;
  }
  return volees;
};
export const voleesDuJour = (jour) => (nouveauTirage(jour) ? tirer(hasardDe(`scoreur ${jour}`), premierDuJour(VOLEES, "scoreur", jour)) : tirer(ancienHasard(jour)));
// L'entraînement libre ne tombe jamais sur la suite d'un jour classé (`jours`).
export const voleesLibres = (jours, hasard = Math.random) => {
  const suite = (l) => l.map((v) => v.label).join(), interdites = jours.map((j) => suite(voleesDuJour(j)));
  for (;;) { const l = tirer(hasard); if (l.length > 3 && !interdites.includes(suite(l))) return l; }
};

export const impacts = (label) => label.split("·");   // « T19·T18·2 » : une à trois fléchettes
export const PENALITE = 3000;                          // par erreur, ajoutée au temps
// La réponse tapée. Rien n'est tapé : null. « 0 » est une vraie réponse.
export const reponseLue = (saisie) => (/^\d+$/.test(saisie) ? Number(saisie) : null);
// Un chiffre de plus : trois au maximum, et jamais de zéro devant.
export const taper = (saisie, chiffre) => (saisie === "0" ? chiffre : saisie.length < 3 ? saisie + chiffre : saisie);
