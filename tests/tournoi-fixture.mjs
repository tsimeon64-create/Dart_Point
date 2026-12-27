// Les 8 doublettes inventées de l'audit V9 et leurs 19 résultats, joués dans une base en mémoire.
import { ciblesAvancement, genBracketMatchs, genConsolanteMatchs, genPouleMatchs } from "../src/tournoi/regles.js";
export const EQUIPES = { Aigles: 1, Requins: 1, Cobras: 1, Tigres: 1, Loups: 2, Lynx: 2, Dragons: 2, Faucons: 2 };
export const TOURNOI = { id: "t1", nom: "Tournoi test V9", mode: "501", format: "doublette", statut: "poules", nb_cibles: 2, nb_qualifies: 2, cibles_mode: "par_poule", createur_id: "moi", code: "AB12CD" };
export const joueurs = () => Object.entries(EQUIPES).map(([nom, groupe], i) => ({ id: nom, tournoi_id: "t1", nom, joueur_id: null, membres: [{ nom: `${nom} 1`, id: null }, { nom: `${nom} 2`, id: null }], groupe, ordre: (i % 4) + 1, points: 0, victoires: 0, defaites: 0, manches_pour: 0, manches_contre: 0 }));
export const POULES = [["Aigles", "Requins", 2, 1], ["Aigles", "Cobras", 2, 0], ["Aigles", "Tigres", 2, 0], ["Requins", "Cobras", 1, 2], ["Requins", "Tigres", 2, 0], ["Cobras", "Tigres", 2, 0], ["Loups", "Lynx", 0, 2], ["Loups", "Dragons", 0, 2], ["Loups", "Faucons", 2, 1], ["Lynx", "Dragons", 1, 2], ["Lynx", "Faucons", 2, 0], ["Dragons", "Faucons", 2, 0]];
export const DEMIS = [["Aigles", "Lynx", 3, 1], ["Dragons", "Cobras", 3, 1]];
export const SUITE = [["Lynx", "Cobras", 1, 2], ["Requins", "Tigres", 2, 0], ["Loups", "Faucons", 1, 2], ["Requins", "Faucons", 2, 1], ["Aigles", "Dragons", 3, 5]];
let n = 0;
export const poules = () => { const js = joueurs(); return [1, 2].flatMap((g) => genPouleMatchs(js.filter((j) => j.groupe === g), g, "t1", 2)).map((m) => ({ ...m, id: `m${++n}` })); };
export const nom = (id) => id;
export const trouver = (matchs, a, b, ouvert = true) => matchs.find((m) => ((m.joueur1_id === a && m.joueur2_id === b) || (m.joueur1_id === b && m.joueur2_id === a)) && (!ouvert || m.statut !== "termine"));
export const vuDe = (m, a, sa, sb) => (m.joueur1_id === a ? [sa, sb] : [sb, sa]);

// Une petite base : mêmes réponses que le vrai serveur pour ce que saisie.js utilise.
// `couper` = nombre d'appels avant la coupure (Infinity = réseau parfait).
export const creerBase = (matchs, js = joueurs(), tournoi = { ...TOURNOI }) => {
  const b = { matchs: matchs.map((m) => ({ ...m })), joueurs: js.map((j) => ({ ...j })), tournoi, couper: Infinity, appels: [], horloge: Date.parse("2026-12-27T20:00:00Z"), avant: null };
  const passe = async (quoi, faire) => { b.appels.push(quoi); if (--b.couper < 0) throw new TypeError("Failed to fetch"); if (b.avant) { const f = b.avant; b.avant = null; await f(quoi); } const r = faire(); return r === undefined ? null : JSON.parse(JSON.stringify(r)); };
  const filtre = (m, f) => !f || f.split("&").every((p) => { const [c, v] = p.split("="), k = v.indexOf("."), op = v.slice(0, k), val = v.slice(k + 1); return op === "neq" ? String(m[c]) !== val : String(m[c]) === val; });
  b.db = {
    getMatchs: () => passe("getMatchs", () => [...b.matchs].sort((x, y) => (x.round_bracket || 0) - (y.round_bracket || 0) || (x.position_bracket || 0) - (y.position_bracket || 0))),
    getJoueurs: () => passe("getJoueurs", () => b.joueurs), getTournoi: () => passe("getTournoi", () => b.tournoi),
    modifierMatch: (id, d, f) => passe(`modifierMatch ${id}`, () => { const m = b.matchs.find((x) => x.id === id && filtre(x, f)); if (!m) return []; Object.assign(m, d); if (d.date_fin) m.date_fin = new Date(b.horloge += 6e5).toISOString(); return [m]; }),
    updateMatch: (id, d) => passe(`updateMatch ${id}`, () => { Object.assign(b.matchs.find((x) => x.id === id), d); }),
    updateJoueur: (id, d) => passe(`updateJoueur ${id}`, () => { Object.assign(b.joueurs.find((x) => x.id === id), d); }),
    modifierTournoi: (id, d, f) => passe("modifierTournoi", () => (filtre(b.tournoi, f) ? [Object.assign(b.tournoi, d)] : [])),
    updateTournoi: (id, d) => passe("updateTournoi", () => { Object.assign(b.tournoi, d); }),
    addMatchs: (l) => passe("addMatchs", () => { b.matchs.push(...l.map((m) => ({ ...m, id: `m${++n}` }))); }),
    deleteMatchs: () => passe("deleteMatchs", () => { b.matchs = []; }),
    deleteMatchsTableau: () => passe("deleteMatchsTableau", () => { b.matchs = b.matchs.filter((m) => ["poules", "barrage"].includes(m.phase)); }),
    addJoueur: (d) => passe("addJoueur", () => { const j = { ...d, id: `j${++n}` }; b.joueurs.push(j); return j; }),
    removeJoueur: (id) => passe("removeJoueur", () => { b.joueurs = b.joueurs.filter((j) => j.id !== id); }),
    createTournoi: (d) => passe("createTournoi", () => ({ ...d, id: "t2" })),
  };
  return b;
};
export const tableau = (tete, conso) => [...genBracketMatchs(tete, "t1", { demi: 3, finale: 5, petite_finale: 2 }, { petiteFinale: true }), ...genConsolanteMatchs(conso, "t1", 2)].map((m) => ({ ...m, id: `m${++n}` }));
export { ciblesAvancement };
