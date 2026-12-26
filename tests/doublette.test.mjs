// Fin d'une doublette 2v2 : quatre scores, quatre lignes, une carte. node tests/doublette.test.mjs
import assert from "node:assert/strict";
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { aLaSuite, creerEnregistrement, nomsEquipes, variations } = await import("../src/classement/ecrireDoublette.js");
const { cartesDoublettes, parcours } = await import("../src/classement/doublettes.js");
const { composer, perimetre } = await import("../src/classement/calculs.js");
let n = 0; const test = async (nom, f) => { await f(); n++; console.log("  ✓", nom); };
const muet = console.error; console.error = () => {};

const T = Date.UTC(2026, 11, 26, 20), JOUR = 86400000, P = (id, drix = 1000) => ({ id, pseudo: id.toUpperCase(), drix });
// Une petite base : `panne(chemin, opts, rang)` dit si cet appel échoue ; "apres" = écrit, mais la réponse se perd.
const base = (scores, panne = () => false) => {
  const b = { scores: { ...scores }, lignes: [], cartes: [], appels: [] }, vus = {};
  b.appel = async (chemin, o = {}) => {
    const table = chemin.split("?")[0], cle = `${o.method || "GET"} ${chemin}`; vus[cle] = (vus[cle] || 0) + 1; b.appels.push(cle);
    const p = panne(chemin, o, vus[cle], b); if (p > 0 && p !== true) { await new Promise((ok) => setTimeout(ok, p)); } else if (p === "jamais") return new Promise(() => {}); else if (p && p !== "apres") throw Object.assign(new Error("coupure"), p.status ? p : {});
    const corps = o.body && JSON.parse(o.body); let r = null;
    if (table === "joueurs" && !o.method) r = chemin.match(/\((.*)\)/)[1].split(",").filter((id) => id in b.scores).map((id) => ({ id, drix: b.scores[id] }));
    // Comme la vraie base : l'écriture ne prend que si le score est encore celui qu'on annonce.
    if (o.method === "PATCH") { const [, id, sens, vu] = chemin.match(/^joueurs\?id=eq\.(\w+)&drix=(eq|is)\.(\w+)&select=id$/), ok = sens === "is" ? b.scores[id] == null : String(b.scores[id]) === vu; if (ok) b.scores[id] = corps.drix; r = ok ? [{ id }] : []; }
    if (table === "drix_mouvements") { if (b.lignes.some((x) => x.id === corps.id)) throw Object.assign(new Error("déjà là"), { status: 409 }); b.lignes.push(corps); }
    if (table === "wall_posts") { if (b.cartes.some((x) => x.id === corps.id)) throw Object.assign(new Error("déjà là"), { status: 409 }); b.cartes.push(corps); }
    if (p === "apres") throw new Error("réponse perdue");
    return r;
  };
  return b;
};
const partie = (o = {}) => ({ teamA: [P("a"), P("b")], teamB: [P("c"), P("d")], mode: "501", manches: 2, gagneA: true, auteur: { id: "a", pseudo: "A" }, ...o });
const jouer = (b, o, plus) => creerEnregistrement(partie(o), { appel: b.appel, pause: 0, horloge: () => T, ...plus });
const MILLE = { a: 1000, b: 1000, c: 1000, d: 1000 }, FIN = { a: 1032, b: 1032, c: 968, d: 968 }, ligneDe = (b, id) => b.lignes.filter((l) => l.joueur_id === id).map((l) => [l.drix_avant, l.variation, l.drix_apres]);
const dUn = (c) => c.startsWith("joueurs?id=eq.d&");

await test("les règles n'ont pas bougé : même calcul que l'ancienne version, sur 3 000 parties", () => {
  let g = 5; const h = (k) => { g = (g * 48271) % 2147483647; return g % k; };
  for (let i = 0; i < 3000; i++) {
    const [d1, d2, d3, d4] = Array.from({ length: 4 }, () => 100 + h(3500)), m = 1 + h(5), gagneA = !!h(2);
    const tAD = Math.round((d1 + d2) / 2), tBD = Math.round((d3 + d4) / 2), Kf = 32 * Math.max(1, m || 1), EAf = 1 / (1 + Math.pow(10, (tBD - tAD) / 400));
    const varA = gagneA ? Math.round(Kf * (1 - EAf)) : -Math.round(Kf * EAf), varB = gagneA ? -Math.round(Kf * (1 - EAf)) : Math.round(Kf * EAf);
    const v = variations([d1, d2], [d3, d4], m, gagneA); assert.equal(v[0], varA); assert.equal(v[1], varB);
  }
});
await test("quatre scores, quatre lignes et la carte, à la même heure", async () => {
  const b = base({ a: 1100, b: 1000, c: 1200, d: 900 }), l = await jouer(b)();
  const v = variations([1100, 1000], [1200, 900], 2, true)[0]; assert.deepEqual(b.scores, { a: 1100 + v, b: 1000 + v, c: 1200 - v, d: 900 - v });
  b.lignes.sort((x, y) => (x.joueur_id < y.joueur_id ? -1 : 1)); assert.deepEqual(b.lignes.map((x) => [x.joueur_id, x.drix_avant, x.variation, x.drix_apres]), [["a", 1100, v, 1100 + v], ["b", 1000, v, 1000 + v], ["c", 1200, -v, 1200 - v], ["d", 900, -v, 900 - v]]);
  assert.ok(b.lignes.every((x) => x.resultat === null && x.duel_id === null && x.date === T && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x.id))); assert.equal(new Set(b.lignes.map((x) => x.id)).size, 4);
  assert.deepEqual([b.lignes[0].adversaire_pseudo, b.lignes[3].adversaire_pseudo], ["Doublette avec B, contre C et D", "Doublette avec C, contre A et B"]);
  assert.equal(b.cartes.length, 1); assert.equal(b.cartes[0].date, T); assert.equal(b.cartes[0].contenu, `👥 Doublette 2v2 — 501 · 2 manches\n🏆 A & B remportent la partie !\n💀 C & D s'inclinent\n📈 +${v} DRIX / -${v} DRIX`); assert.equal(l.length, 4);
});
await test("l'équipe B gagne ; plancher à 100 : la ligne dit ce qui a vraiment bougé", async () => {
  const b = base({ a: 110, b: 1000, c: 500, d: 500 }); await jouer(b, { gagneA: false })(); const v = variations([110, 1000], [500, 500], 2, false);
  assert.ok(v[0] < -10); assert.equal(b.scores.a, 100); assert.deepEqual(ligneDe(b, "a"), [[110, -10, 100]]); assert.match(b.cartes[0].contenu, /🏆 C & D remportent.*\n💀 A & B/);
});
await test("scores illisibles : RIEN n'est écrit (avant, tout le monde repassait à 1 000)", async () => {
  const b = base({ a: 1800, b: 1700, c: 1600, d: 1500 }, (c, o) => !o.method); await assert.rejects(jouer(b)()); assert.deepEqual(b.scores, { a: 1800, b: 1700, c: 1600, d: 1500 }); assert.equal(b.lignes.length + b.cartes.length, 0);
  const vide = base({ a: 1800, b: 1700, c: 1600 }); await assert.rejects(jouer(vide)()); assert.deepEqual(vide.scores, { a: 1800, b: 1700, c: 1600 }); assert.equal(vide.lignes.length, 0);
});
await test("une coupure d'un instant se rattrape toute seule, sans rien compter deux fois", async () => {
  const b = base({ a: 1000, b: 1000, c: 1000, d: 1000 }, (c, o, k) => k === 1 && (o.method ? !c.startsWith("wall") : true)); await jouer(b)();
  assert.deepEqual(b.scores, { a: 1032, b: 1032, c: 968, d: 968 }); assert.equal(b.lignes.length, 4); assert.equal(b.cartes.length, 1);
});
await test("réponse perdue après l'écriture : toujours quatre lignes, pas huit", async () => {
  const b = base({ a: 1000, b: 1000, c: 1000, d: 1000 }, (c, o, k) => (c === "drix_mouvements" && k === 1 ? "apres" : false)); await jouer(b)(); assert.equal(b.lignes.length, 4); assert.equal(b.cartes.length, 1);
});
await test("un score refuse de passer, puis « Réessayer » : on reprend où on en était", async () => {
  let coupe = true; const b = base({ a: 1000, b: 1000, c: 1000, d: 1000 }, (c) => coupe && dUn(c)), e = jouer(b);
  await assert.rejects(e()); assert.deepEqual([b.scores.d, b.lignes.length, b.cartes.length], [1000, 3, 0]);
  coupe = false; await e(); assert.deepEqual(b.scores, { a: 1032, b: 1032, c: 968, d: 968 }); assert.equal(new Set(b.lignes.map((l) => l.joueur_id)).size, 4); assert.equal(b.lignes.length, 4); assert.equal(b.cartes.length, 1);
  await e(); assert.equal(b.cartes.length, 1); assert.equal(b.lignes.length, 4);
});
await test("historique refusé : les scores et la carte passent, et la carte prend le relais dans le classement", async () => {
  const b = base({ a: 1000, b: 1000, c: 1000, d: 1000 }, (c) => c === "drix_mouvements"); await jouer(b)(); assert.equal(b.lignes.length, 0); assert.equal(b.cartes.length, 1);
  assert.equal(parcours([], cartesDoublettes(b.cartes), "A", 1032, T + 1).lignes[0].variation, 32);
});
await test("un joueur gagne un match pendant que la fenêtre « Réessayer » attend : ses points restent", async () => {
  let coupe = true; const b = base(MILLE, (c) => coupe && dUn(c)), e = jouer(b); await assert.rejects(e()); b.scores.d = 1016; coupe = false; await e();
  assert.deepEqual(b.scores, { ...FIN, d: 984 }); assert.deepEqual(ligneDe(b, "d"), [[1016, -32, 984]]);
  // Même chose si le match se termine entre la lecture et l'écriture, sans aucune coupure.
  const v = base(MILLE, (c, o, k, b) => { if (dUn(c) && k === 1) b.scores.d = 1016; return false; }); await jouer(v)(); assert.deepEqual(v.scores, { ...FIN, d: 984 }); assert.deepEqual(ligneDe(v, "d"), [[1016, -32, 984]]);
});
await test("score enregistré mais réponse perdue : il n'est pas compté deux fois", async () => {
  const b = base(MILLE, (c, o, k) => (c.startsWith("joueurs?id=eq.") && k === 1 ? "apres" : false)); await jouer(b)(); assert.deepEqual(b.scores, FIN); assert.equal(b.lignes.length, 4); assert.deepEqual(ligneDe(b, "a"), [[1000, 32, 1032]]);
});
await test("lignes écrites, réponses perdues trois fois, et un score refusé : « Réessayer » ajoute la ligne qui manque", async () => {
  let coupe = true; const b = base(MILLE, (c, o) => coupe && (dUn(c) || (c === "drix_mouvements" && "apres"))), e = jouer(b); await assert.rejects(e()); assert.equal(b.lignes.length, 3);
  coupe = false; await e(); assert.deepEqual(b.scores, FIN); assert.deepEqual(b.lignes.map((l) => l.joueur_id).sort(), ["a", "b", "c", "d"]); assert.equal(b.cartes.length, 1);
});
await test("ni l'historique ni la carte : ce n'est pas « enregistré », et « Réessayer » écrit les deux", async () => {
  let coupe = true; const b = base(MILLE, (c) => coupe && /^(drix_mouvements|wall_posts)/.test(c)), e = jouer(b); await assert.rejects(e()); assert.deepEqual(b.scores, FIN); assert.equal(b.lignes.length + b.cartes.length, 0);
  coupe = false; await e(); assert.deepEqual(b.scores, FIN); assert.equal(b.lignes.length, 4); assert.equal(b.cartes.length, 1);
});
await test("la carte écrite mais réponse perdue : une seule carte ; carte refusée : les lignes suffisent", async () => {
  const b = base(MILLE, (c, o, k) => (c === "wall_posts" && k === 1 ? "apres" : false)); await jouer(b)(); assert.equal(b.cartes.length, 1);
  const s = base(MILLE, (c) => c.startsWith("wall_posts")); await jouer(s)(); assert.equal(s.cartes.length, 0); assert.equal(s.lignes.length, 4);
});
await test("appli fermée pendant qu'un score reste sans réponse : les trois autres ont déjà leur ligne", async () => {
  const b = base(MILLE, (c) => dUn(c) && "jamais"); jouer(b)().catch(() => {}); await new Promise((ok) => setTimeout(ok, 30)); assert.deepEqual(b.lignes.map((l) => l.joueur_id).sort(), ["a", "b", "c"]);
});
await test("une demande sans réponse est relancée au lieu de bloquer la fin de partie", async () => {
  const b = base(MILLE, (c, o, k) => (k === 1 && c.startsWith("joueurs?") ? "jamais" : false)); await jouer(b, {}, { delai: 20 })(); assert.deepEqual(b.scores, FIN); assert.equal(b.lignes.length, 4);
});
await test("un joueur sans score en base part de 1 000", async () => {
  const b = base({ ...MILLE, c: null }); await jouer(b)(); assert.deepEqual(b.scores, FIN); assert.deepEqual(ligneDe(b, "c"), [[1000, -32, 968]]);
});
await test("chaque score enregistré est annoncé à l'écran, une fois, même quand un autre bloque", async () => {
  let coupe = true; const vus = [], b = base(MILLE, (c) => coupe && dUn(c)), e = jouer(b, {}, { auScore: (id, x) => vus.push([id, x]) }); await assert.rejects(e()); assert.deepEqual(vus.sort(), [["a", 1032], ["b", 1032], ["c", 968]]);
  coupe = false; await e(); assert.deepEqual(vus.sort(), Object.entries(FIN));
});
await test("deux doublettes enregistrées en même temps : les deux comptent, sur les huit coupures possibles", async () => {
  for (let k = 0; k < 8; k++) {
    let m = 0; const b = base(MILLE, (c, o) => o.method === "PATCH" && (m++, m === k ? "apres" : m === k + 2)), un = jouer(b), deux = jouer(b, { gagneA: false }, { horloge: () => T + 5 });
    const finir = async (f) => { for (let n = 0; ; n++) try { return await f(); } catch (e) { if (n > 20) throw e; } }; await Promise.all([finir(un), finir(deux)]);
    assert.equal(b.lignes.length, 8); for (const id of "abcd") assert.equal(b.scores[id], 1000 + b.lignes.filter((l) => l.joueur_id === id).reduce((s, l) => s + l.variation, 0), `joueur ${id}, coupure ${k}`);
  }
});
await test("la première demande arrive EN RETARD, après la relance : une seule carte, quatre lignes, bons scores", async () => {
  for (const quoi of [/^wall_posts/, /^drix_mouvements/, /^joueurs\?id=eq/]) { const b = base(MILLE, (c, o, k) => (quoi.test(c) && k === 1 ? 45 : false)); await jouer(b, {}, { delai: 15 })(); await new Promise((ok) => setTimeout(ok, 70)); assert.equal(b.cartes.length, 1, String(quoi)); assert.equal(b.lignes.length, 4); assert.deepEqual(b.scores, FIN); }
});
await test("la revanche gagnée par la MÊME équipe compte aussi, et ses lignes s'enchaînent", async () => {
  // Sans la file : la base répond « rien écrit », et le score lu vaut par hasard celui qu'on visait.
  const b = base(MILLE); await Promise.all([jouer(b)(), jouer(b, {}, { horloge: () => T + 5 })()]); assert.deepEqual(b.scores, { a: 1064, b: 1064, c: 936, d: 936 });
  for (const id of "abcd") assert.deepEqual(ligneDe(b, id).map((l) => l[0]).sort((x, y) => x - y), id < "c" ? [1000, 1032] : [968, 1000]);
  // Avec la file, comme dans l'appli : la seconde attend, même si la première échoue ou est abandonnée.
  const ordre = [], f = (n, ms, rate) => aLaSuite(async () => { ordre.push(`début ${n}`); await new Promise((ok) => setTimeout(ok, ms)); ordre.push(`fin ${n}`); if (rate) throw new Error("abandon"); });
  await Promise.allSettled([f(1, 20, true), f(2, 5), f(3, 0)]); assert.deepEqual(ordre, ["début 1", "fin 1", "début 2", "fin 2", "début 3", "fin 3"]);
});
await test("noms d'équipe : trois lettres, et plus si les deux équipes se ressemblent", () => {
  const E = (...l) => l.map((pseudo) => ({ pseudo })); assert.deepEqual(nomsEquipes(E("Camille", "Pauline"), E("Hugo", "Le Basque")), ["CAM / PAU", "HUG / LE "]);
  assert.deepEqual(nomsEquipes(E("Thomas", "Alexandre"), E("Thom64", "Alex")), ["THOMA / ALEXA", "THOM6 / ALEX"]); assert.deepEqual(nomsEquipes([], []), ["? / ?", "? / ?"]);
});
await test("la carte et ses lignes ne comptent qu'une fois, même si un joueur change de pseudo ou si un autre reprend le sien", async () => {
  const b = base({ a: 1000, b: 1000, c: 1000, d: 1000 }); await jouer(b)(); const cartes = cartesDoublettes(b.cartes);
  const joueurs = [["a", "MAXOU"], ["b", "B"], ["c", "C"], ["d", "D"], ["z", "A"]].map(([id, pseudo]) => ({ id, pseudo, drix: b.scores[id] ?? 1000 }));
  const vieux = joueurs.map((j) => ({ id: "v" + j.id, joueur_id: j.id, date: T - 20 * JOUR, variation: 0, drix_avant: 1000, drix_apres: 1000, resultat: "victoire", duel_id: "k" + j.id }));
  const t = composer({ joueurs, mouvements: [...vieux, ...b.lignes], cartes, debut: T - 90 * JOUR, maintenant: T + JOUR }), l = Object.fromEntries(perimetre(t, "national").liste.map((j) => [j.id, [j.semaine, j.places, j.matchs]]));
  // Il y a 7 jours, tous à 1 000, rangés par pseudo : A (z), B, C, D, MAXOU (a). Aujourd'hui : a, b, z, c, d.
  assert.deepEqual(l, { a: [32, 4, 1], b: [32, 0, 1], z: [null, -2, 1], c: [-32, -1, 1], d: [-32, -1, 1] }); assert.ok(t.classes.every((j) => !j.doute));
  const p = parcours(b.lignes.filter((x) => x.joueur_id === "a"), cartes, "MAXOU", 1032, T + JOUR); assert.deepEqual([p.lignes.length, p.horsHistorique, p.doute(T - JOUR)], [1, false, false]);
  const q = parcours(b.lignes.filter((x) => x.joueur_id === "b"), cartes, "B", 1032, T + JOUR); assert.deepEqual([q.lignes.length, q.horsHistorique], [1, false]);
});
await test("une doublette seule ne fait pas entrer au classement un joueur revenu à 1 000", async () => {
  const L = (d, v, avant) => ({ id: `${d}`, joueur_id: "a", date: T - d * JOUR, variation: v, drix_avant: avant, drix_apres: avant + v, resultat: null, duel_id: null });
  const t = composer({ joueurs: [{ id: "a", pseudo: "A", drix: 1000 }], mouvements: [L(3, 32, 1000), L(2, -32, 1032)], cartes: [], debut: T - 90 * JOUR, maintenant: T }); assert.equal(t.classes.length, 0);
});
console.error = muet; console.log(`doublette : ${n} tests OK`);
