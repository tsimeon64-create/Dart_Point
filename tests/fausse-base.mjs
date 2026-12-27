// Une petite base qui répond comme la vraie (PostgREST), pour les essais de fin-duel et de contester.
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { registerHooks } from "node:module";
export const copie = (x) => JSON.parse(JSON.stringify(x));

export const T = Date.UTC(2026, 11, 26, 20), JOUR = 86400000, C = "c-thomas", D = "d-maeva", DUEL = "duel-1";
export const uuid = () => { let i = 0; return () => `n${++i}`; };   // des numéros prévisibles, pour comparer deux bases

// ── Une petite base qui répond comme la vraie (PostgREST) ──
export const faireBase = (retouche = () => {}) => {
  const t = {
    joueurs: [{ id: C, pseudo: "Thomas", drix: 1146, xp: 500, photo: "t.jpg", stats_reset_at: null }, { id: D, pseudo: "Maéva", drix: 997, xp: null, photo: "m.jpg", stats_reset_at: null }],
    duels: [{ id: DUEL, statut: "accepte", type: "drix", mode: "501", manches: 1, challenger_id: C, defie_id: D, challenger_pseudo: "Thomas", defie_pseudo: "Maéva", bulle_xp_joueur: null, date: T - JOUR, gagnant_id: null }],
    // Un historique avec un trou, comme en vrai (les anciennes doublettes n'écrivaient pas de ligne).
    drix_mouvements: [{ id: "ancien", joueur_id: C, duel_id: "loin", resultat: "defaite", variation: -20, drix_avant: 960, drix_apres: 940, date: T - 9 * JOUR }, { id: "vieux", joueur_id: C, duel_id: "autre", resultat: "victoire", variation: 146, drix_avant: 1000, drix_apres: 1146, date: T - 5 * JOUR }],
    stats_joueurs: [{ id: 1, joueur_id: C, parties: 10, victoires: 6, defaites: 4 }],   // Maéva n'a pas encore de ligne
    wall_posts: [], tournois_potes_matchs: [], tournois_potes_joueurs: [],
  };
  retouche(t);
  return t;
};
const valeur = (v) => (v === null || v === undefined ? null : String(v));
const passe = (l, col, cond) => {
  const v = valeur(l[col]);
  if (cond.startsWith("not.")) return !passe(l, col, cond.slice(4));
  if (cond === "is.null") return v === null;
  const [, op, x] = cond.match(/^(\w+)\.(.*)$/s);
  if (op === "eq") return v === x; if (op === "neq") return v !== null && v !== x;
  if (op === "in") return x.slice(1, -1).split(",").includes(v);
  if (op === "gte") return v !== null && Number(v) >= Number(x); if (op === "lte") return v !== null && Number(v) <= Number(x); if (op === "lt") return v !== null && Number(v) < Number(x);
  throw new Error(`filtre inconnu : ${cond}`);
};
// « or=(a.eq.1,and(b.eq.2,c.eq.3)) » : on coupe aux virgules qui ne sont pas dans une parenthèse.
const morceaux = (c) => c.slice(1, -1).match(/(?:[^,()]|\([^()]*\))+/g);
const seule = (l, x) => { if (x.startsWith("and(")) return morceaux(x.slice(3)).every((y) => seule(l, y)); const [, col, r] = x.match(/^(\w+)\.(.*)$/); return passe(l, col, r); };
const erreur = (status, code) => Object.assign(new Error(JSON.stringify({ code })), { status });
export const repondre = (t, chemin, o = {}) => {
  const [table, q = ""] = chemin.split("?"), p = [...new URLSearchParams(q)], f = p.filter(([k]) => !["select", "order", "limit"].includes(k)), de = (k) => p.find(([x]) => x === k)?.[1];
  assert.ok(t[table], `table inconnue : ${table}`);
  const garde = (l) => f.every(([k, c]) => (k === "or" ? morceaux(c).some((x) => seule(l, x)) : passe(l, k, c)));
  const choisir = (l) => { const s = de("select"); if (!s || s === "*") return copie(l); return Object.fromEntries(s.split(",").map((k) => [k, copie(l[k] ?? null)])); };
  const corps = o.body && JSON.parse(o.body);
  if (o.method === "POST") {
    if (t.numerique === table && corps.id !== undefined) throw erreur(400, "22P02");
    if (corps.id !== undefined && t[table].some((l) => l.id === corps.id)) throw erreur(409, "23505");
    const l = { id: `auto-${table}-${t[table].length}`, ...corps }; t[table].push(l); return o.prefer?.includes("minimal") ? null : [choisir(l)];
  }
  let l = t[table].filter(garde);
  if (o.method === "PATCH") { l.forEach((x) => Object.assign(x, corps)); return o.prefer?.includes("minimal") ? null : l.map(choisir); }
  assert.ok(!o.method || o.method === "GET", "jamais d'effacement");
  const ordre = (de("order") || "").split(",").filter(Boolean).map((x) => x.split("."));
  l = [...l].sort((a, b) => { for (const [c, sens] of ordre) { if (a[c] !== b[c]) return (a[c] > b[c] ? 1 : -1) * (sens === "desc" ? -1 : 1); } return 0; });
  return l.slice(0, Number(de("limit")) || 1000).map(choisir);
};
// panne(rang, chemin, opts) : false, "avant" (rien n'arrive), "apres" (écrit, mais la réponse se perd).
export const reseau = (t, panne = () => false) => {
  const r = { appels: [], panne };
  r.appel = async (chemin, o) => {
    r.appels.push(`${o?.method || "GET"} ${chemin}`);
    const p = await r.panne(r.appels.length, chemin, o || {}, t);
    if (p === "avant") throw new Error("coupure");
    const x = repondre(t, chemin, o);
    if (p === "apres") throw new Error("coupure");
    return x;
  };
  return r;
};
export const telephone = () => { const m = new Map(); return { m, fige: false, lire: (c) => m.get(c) ?? null, ecrire(c, v) { if (!this.fige) m.set(c, v); }, effacer(c) { if (!this.fige) m.delete(c); }, cles: () => [...m.keys()] }; };
// Un vrai verrou, commun à tous les « onglets » du téléphone.
export const serrure = () => { const file = {}; return { request: (nom, _o, f) => { const fait = (file[nom] || Promise.resolve()).then(() => f()); file[nom] = fait.catch(() => {}); return fait; } }; };

const manche = (g = 0) => { const [w, l] = g ? ["Maéva", "Thomas"] : ["Thomas", "Maéva"]; return { winner: w, loser: l, winner_finish: 121, winner_volees: 6, loser_volees: 5, winner_flech: 18, loser_flech: 15, winner_max: 121, loser_max: 80, winner_moy: 83.5, loser_moy: 80 }; };
export const partie = (o = {}) => {
  const g = o.gagnantIdx ?? 0, t = [[100, 60, 80, 60, 80, 121], [80, 80, 80, 80, 80]], j = (i) => ({ nom: ["Thomas", "Maéva"][i], manchesGagnees: i === g ? 1 : 0, tours: t[i === g ? 0 : 1], flechettes: i === g ? 18 : 15, totalPoints: i === g ? 501 : 400 });
  return {
    duel: { id: DUEL, type: "drix", mode: "501", manches: 1, challenger_id: C, defie_id: D, challenger_pseudo: "Thomas", defie_pseudo: "Maéva", ...o.duel },
    gagnantIdx: g, scores: g ? [0, 1] : [1, 0], moyennes: g ? [80, 83.5] : [83.5, 80], manches: o.manches || [manche(g)], joueurs: o.joueurs || [j(0), j(1)], premierALaBulle: o.premierALaBulle ?? 1,
  };
};
export const reglages = (r, tel, plus = {}) => ({ appel: r.appel, stockage: tel, verrous: serrure(), pause: 1, delai: 400, horloge: () => T, numero: uuid(), ...plus });
export const de = (t, id) => t.joueurs.find((j) => j.id === id);
export const lignesDe = (t, id) => t.drix_mouvements.filter((m) => m.duel_id === DUEL && m.joueur_id === id);

// ── Plusieurs téléphones, chacun avec sa mémoire et son réseau ──
// contester.js parle à la base par `fetch` et à la mémoire par `localStorage` : on les branche sur le
// téléphone qui agit. Aucune vraie demande ne peut partir. La fenêtre de confirmation, elle, répond oui.
const actif = new AsyncLocalStorage();
export const unTelephone = (t, appel = reseau(t).appel) => {
  const cles = {}, tel = { t, appel, messages: [], fige: false, pleine: false };
  const memoire = Object.defineProperties(cles, Object.fromEntries(Object.entries({
    getItem: (c) => (Object.hasOwn(cles, c) ? cles[c] : null),
    setItem: (c, v) => { if (tel.fige) return; if (tel.pleine) throw new Error("QuotaExceededError"); cles[c] = String(v); },
    removeItem: (c) => { if (!tel.fige) delete cles[c]; },
  }).map(([k, value]) => [k, { value }])));
  // Les mêmes gestes, sous la forme que finDuel.js reçoit.
  tel.stockage = { lire: memoire.getItem, ecrire: memoire.setItem, effacer: memoire.removeItem, cles: () => Object.keys(cles) };
  return Object.assign(tel, { memoire, sur: (f) => actif.run(tel, f) });
};
Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => actif.getStore()?.memoire });
globalThis.__dire = (m) => actif.getStore()?.messages.push(m);
globalThis.fetch = async (url, o = {}) => {
  const tel = actif.getStore(); if (!tel) throw new Error("aucun téléphone branché");
  const rend = (status, corps) => ({ ok: status < 400, status, text: async () => corps });
  try { const x = await tel.appel(decodeURIComponent(String(url).split("/rest/v1/")[1]), { method: o.method, body: o.body, prefer: o.headers?.Prefer }); return rend(200, x === null ? "" : JSON.stringify(x)); }
  catch (e) { if (!e.status) throw e; return rend(e.status, e.message); }
};
registerHooks({ resolve: (s, c, suite) => (s.endsWith("/uiConfirm") ? { url: "data:text/javascript,export const confirmer=async()=>true;export const alerter=async(m)=>globalThis.__dire(m)", shortCircuit: true } : suite(s, c)) });

// Fait avancer plusieurs téléphones ensemble, une demande à la fois, dans un ordre tiré au sort.
export const hasard = (graine) => { let g = graine * 7919 + 1; return (n) => { g = (g * 48271) % 2147483647; return g % n; }; };
export const entrelacer = async (alea, acteurs) => {
  const attente = []; let finis = 0;
  const travaux = acteurs.map(([tel, f]) => {
    const vraie = tel.appel;
    tel.appel = (c, o) => new Promise((ok) => attente.push(ok)).then(() => vraie(c, o));
    return tel.sur(f).finally(() => { finis++; tel.appel = vraie; });
  });
  while (finis < travaux.length) {
    await new Promise((ok) => (alea(5) ? setImmediate(ok) : setTimeout(ok, 3)));   // parfois, celui qui attendait a le temps de revenir
    if (attente.length) attente.splice(alea(attente.length), 1)[0]();
  }
  return Promise.all(travaux);
};
