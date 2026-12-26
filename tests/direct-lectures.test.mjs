// ── LE DIRECT : lectures, liste partagée, match suivi ──────────────────────────
// node tests/direct-lectures.test.mjs — aucune requête : fausse base en mémoire, horloge à la main.
import assert from "node:assert/strict";
import { creerDirects } from "../src/direct/useDirects.js";
import { creerMatch } from "../src/direct/useMatch.js";
import { etatDuMatch } from "../src/direct/etat.js";
import { commeAuScoreur, dernierVu, lienDirect, lireDirects, lireInscrits, lireMessages, lireReactions, lireResultat, lireSuite, lireVolees } from "../src/direct/lectures.js";

let ok = 0;
const test = async (nom, f) => { try { await f(); ok++; console.log("  ok  " + nom); } catch (e) { console.error("  KO  " + nom + "\n" + (e.stack || e)); process.exitCode = 1; } };
const S = 1000, MIN = 60 * S, H = 60 * MIN;

// ── L'heure et l'écran, tenus à la main ──
let heure = 1766600000000, no = 0;
const minuteries = new Map(), ecoutes = new Set();
Date.now = () => heure;
globalThis.setTimeout = (f, ms = 0) => { minuteries.set(++no, { f, le: heure + ms }); return no; };
globalThis.clearTimeout = (x) => { minuteries.delete(x); };
const calme = async () => { for (let i = 0; i < 25; i++) await new Promise((r) => { setImmediate(r); }); };
const avancer = async (ms) => {
  const fin = heure + ms;
  for (;;) {
    const p = [...minuteries].filter(([, t]) => t.le <= fin).sort((a, b) => a[1].le - b[1].le)[0];
    if (!p) break;
    heure = p[1].le; minuteries.delete(p[0]); p[1].f(); await calme();
  }
  heure = fin; await calme();
};
globalThis.document = { visibilityState: "visible", addEventListener: (n, f) => ecoutes.add(f), removeEventListener: (n, f) => ecoutes.delete(f) };
const montrer = async (oui) => { document.visibilityState = oui ? "visible" : "hidden"; [...ecoutes].forEach((f) => f()); await calme(); };

// ── Fausse base : seulement les filtres dont le direct se sert (un autre fait échouer) ──
const scinder = (t) => { const r = []; let p = 0, c = ""; for (const x of t) { if (x === "(") p++; if (x === ")") p--; if (x === "," && !p) { r.push(c); c = ""; } else c += x; } return [...r, c]; };
const condition = (l, t) => {
  if (t.startsWith("and(")) return scinder(t.slice(4, -1)).every((x) => condition(l, x));
  const [champ, op, ...suite] = t.split("."), a = suite.join("."), v = l[champ];
  if (op === "eq") return String(v) === a;
  if (op === "gt") return Number(v) > Number(a);
  if (op === "in") return a.slice(1, -1).split(",").includes(String(v));
  throw new Error(`filtre inconnu : ${t}`);
};
const base = (tables = {}) => {
  const b = {
    tables: { amis: [], live_sessions: [], live_volees: [], live_comments: [], live_reactions: [], joueurs: [], duels: [], tournois_potes_joueurs: [], tournois_potes_matchs: [], ...tables },
    demandes: [], ecritures: [], panne: () => null, attente: () => null,
    lire: async (chemin, { method = "GET", body, signal } = {}) => {
      const [table, q = ""] = chemin.split("?");
      b.demandes.push(chemin);
      await b.attente(chemin, method);
      if (signal?.aborted) throw new DOMException("annulée", "AbortError");
      const statut = b.panne(chemin, method);
      if (statut) { const e = new Error("panne"); e.status = statut; throw e; }
      if (method === "POST") { b.ecritures.push(table); const l = { id: `s${++no}`, ...JSON.parse(body) }; b.tables[table].push(l); return [l]; }
      assert.equal(method, "GET");
      let l = b.tables[table], limite = 1000, saut = 0, colonnes = "*";
      assert.ok(l, `table inconnue : ${table}`);
      for (const p of q.split("&")) {
        const c = p.slice(0, p.indexOf("=")), v = p.slice(p.indexOf("=") + 1);
        if (c === "select") colonnes = v;
        else if (c === "limit") limite = Number(v);
        else if (c === "offset") saut = Number(v);
        else if (c === "order") { const o = v.split(",").map((x) => x.split(".")); l = [...l].sort((x, y) => { for (const [k, s] of o) { const d = x[k] < y[k] ? -1 : x[k] > y[k] ? 1 : 0; if (d) return s === "desc" ? -d : d; } return 0; }); }
        else l = l.filter((x) => (c === "or" ? scinder(v.slice(1, -1)).some((t) => condition(x, t)) : condition(x, `${c}.${v}`)));
      }
      l = l.slice(saut, saut + Math.min(limite, 1000));
      return structuredClone(colonnes === "*" ? l : l.map((x) => Object.fromEntries(colonnes.split(",").map((c) => [c, x[c] ?? null]))));
    },
    compter: (table) => b.demandes.filter((d) => d.split("?")[0] === table).length,
  };
  return b;
};
// Retient les réponses choisies jusqu'à ce qu'on les lâche : de quoi les faire arriver en retard.
const retenir = (b, choisir) => {
  const file = [];
  b.attente = (chemin, methode) => (choisir(chemin, methode) ? new Promise((r) => { file.push(r); }) : null);
  return { file, lacher: async () => { file.splice(0).forEach((r) => r()); await calme(); }, fini: () => { b.attente = () => null; } };
};

// ── Un faux scoreur, qui écrit comme l'appli ──
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const vide = { moy: 0, volees: 0, total_pts: 0, nb180: 0, reste: 501, max_finish: 0, busts: 0 };
const partie = (b, { id = uuid(1), j1 = "moi", j2 = "ami", aGagner = 2, debut = heure, ...plus } = {}) => {
  const s = { id, mode: "501", format: `Bo${2 * aGagner - 1}`, joueur1_id: j1, joueur2_id: j2, joueur1_pseudo: `P-${j1}`, joueur2_pseudo: `P-${j2}`, joueur1_drix: 1240, joueur2_drix: 1180, debut, statut: "en_cours", score1: 0, score2: 0, stats_j1: vide, stats_j2: vide, ...plus };
  b.tables.live_sessions.push(s);
  const j = [0, 1].map(() => ({ reste: 501, manches: 0, pts: 0, flech: 0, n: 0, tours: 0, busts: 0 }));
  let tour = 0, manche = 0;
  const p = {
    s,
    jouer: (...scores) => {
      for (const score of scores) {
        const x = j[tour], reste = x.reste - score, bust = reste < 0 || reste === 1; heure += 100;
        x.flech += 3; x.n++; if (bust) x.busts++; else { x.tours++; x.pts += score; x.reste = reste; }
        if (reste === 0) x.manches++;
        b.tables.live_volees.push({ id: ++no, session_id: id, joueur_id: [j1, j2][tour], numero_volee: x.n, score: bust ? -1 : score, reste: x.reste, date: heure });
        s[`score${tour + 1}`] = x.manches;
        s[`stats_j${tour + 1}`] = { moy: Math.round(x.pts / x.flech * 30) / 10, volees: x.tours, flech: x.flech, total_pts: x.pts, nb180: 0, reste: x.reste, max_finish: 0, busts: x.busts };
        if (reste === 0) { manche++; tour = manche % 2; j.forEach((y) => { y.reste = 501; }); if (x.manches >= aGagner) s.statut = "termine"; } else tour = 1 - tour;
      }
      return p;
    },
    // 501 en 6 volées pour celui qui commence : 180, 180, 141, face à deux fois 60.
    manche: () => p.jouer(180, 60, 180, 60, 141),
  };
  return p;
};
const amitie = (a, b, statut = "accepte") => ({ joueur_id: a, ami_id: b, statut });
const score = (e) => e.match.joueurs.map((j) => j.manches).join("–");
// Chaque test a ses propres joueurs : la liste d'amis est gardée 2 minutes par joueur.
let compte = 0;
const nouveau = () => `j${++compte}`;

console.log("Lectures");
await test("le lien partagé ne contient que l'identifiant du match", () => {
  assert.equal(lienDirect(uuid(7), "https://dart-point.vercel.app"), `https://dart-point.vercel.app/#d=${uuid(7)}`);
});
await test("beaucoup d'amis : plusieurs demandes courtes, limitées aux 2 dernières heures", async () => {
  const b = base(), ids = Array.from({ length: 130 }, (_, i) => `a${i}`);
  partie(b, { id: uuid(1), j1: "a3", j2: "a90" }); partie(b, { id: uuid(2), j1: "a129", j2: "x", debut: heure - 3 * H });
  assert.deepEqual((await lireDirects(ids, heure, b.lire)).map((s) => s.id), [uuid(1), uuid(1)]);   // vu par deux paquets : trié ensuite par directsVisibles
  assert.equal(b.demandes.length, 3);
});
await test("volées, messages et réactions au-delà de 1000 lignes", async () => {
  const b = base();
  for (let i = 0; i < 1203; i++) { b.tables.live_volees.push({ id: i, session_id: "s", joueur_id: "a", numero_volee: i, score: 1, reste: 1, date: i }); b.tables.live_reactions.push({ id: i, session_id: "s", joueur_id: "a", type: "feu" }); }
  assert.equal((await lireVolees("s", b.lire)).length, 1203); assert.equal((await lireReactions("s", b.lire)).length, 1203);
});
await test("les photos recopiées dans les messages ne sont pas relues", async () => {
  const b = base({ live_comments: [{ id: 1, session_id: "s", joueur_id: "a", joueur_pseudo: "A", joueur_photo: "x".repeat(40000), contenu: "Allez", date: 1 }] });
  assert.deepEqual(await lireMessages("s", b.lire), [{ id: 1, joueur_id: "a", joueur_pseudo: "A", contenu: "Allez", date: 1 }]);
  b.panne = (c) => (c.includes("select=id,") ? 400 : null);   // colonne absente : on lit la ligne entière
  assert.equal((await lireMessages("s", b.lire))[0].contenu, "Allez");
  b.panne = () => 503;
  await assert.rejects(lireMessages("s", b.lire));
});
await test("inscriptions d'un tournoi : le compte, ou null", async () => {
  const b = base({ tournois_potes_joueurs: [{ id: "i1", joueur_id: "a" }, { id: "i2", joueur_id: null }] });
  assert.deepEqual(await lireInscrits(["i1", "i2"], b.lire), { i1: "a", i2: null });
  assert.deepEqual(await lireInscrits(["a", "b"], b.lire), {}); assert.deepEqual(await lireInscrits([null, ""], b.lire), {});
  b.tables.tournois_potes_joueurs.push({ id: "i3", joueur_id: "a", membres: [{ pseudo: "A" }, { pseudo: "B" }] }); assert.deepEqual(await lireInscrits(["i1", "i3"], b.lire), { i1: "a", i3: null }, "une équipe n'a pas de compte unique");
  b.panne = (c) => (c.includes("membres") ? 400 : null); assert.deepEqual(await lireInscrits(["i1"], b.lire), { i1: "a" }, "colonne absente");
  b.panne = () => 400; assert.deepEqual(await lireInscrits(["i1"], b.lire), {});
  b.panne = () => 500; await assert.rejects(lireInscrits(["i1"], b.lire));
});
await test("résultat officiel : le duel, l'identifiant de la partie en ligne, la rencontre du tournoi", async () => {
  const b = base({ duels: [{ id: "d1", statut: "termine", gagnant_id: "a" }, { id: "s2", statut: "abandonne" }], tournois_potes_matchs: [{ id: "m1", session_id: "s3", statut: "termine" }] });
  assert.equal((await lireResultat({ id: "s1", duel_id: "d1" }, false, b.lire)).duel.gagnant_id, "a");
  assert.equal((await lireResultat({ id: "s2", en_ligne: true }, false, b.lire)).duel.statut, "abandonne");
  assert.deepEqual(await lireResultat({ id: "s9" }, false, b.lire), { duel: null, rencontre: null });
  assert.equal((await lireResultat({ id: "s3" }, true, b.lire)).rencontre.id, "m1");
});
await test("la suite d'un match coupé : mêmes joueurs, après, en cours, et que j'ai le droit de voir", async () => {
  const b = base(), avant = partie(b, { id: uuid(1), j1: "moi", j2: "ami", debut: heure - 30 * MIN, statut: "termine" }).s;
  const vue = (o = {}) => lireSuite(avant, { moi: "moi", amis: new Set(["ami"]), maintenant: heure, ...o }, b.lire);
  assert.equal(await vue(), null);
  partie(b, { id: uuid(2), j1: "ami", j2: "moi", bot_side: 1 }); assert.equal(await vue(), null, "un match contre le bot de cet ami n'est pas la suite");
  partie(b, { id: uuid(3), j1: "ami", j2: "moi", debut: heure - 40 * MIN }); assert.equal(await vue(), null, "commencé avant");
  partie(b, { id: uuid(4), j1: "ami", j2: "moi", debut: heure - MIN }); assert.equal(await vue(), uuid(4));
  assert.equal(await vue({ moi: "x", amis: new Set() }), null);
  assert.equal(await vue({ moi: "x", amis: new Set(), tournoi: true }), uuid(4));
});

console.log("La liste partagée");
await test("trois écrans, une seule relecture toutes les 10 secondes ; plus rien quand ils sont fermés", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami"), amitie("ami2", moi), amitie(moi, "attente", "en_attente")] }), d = creerDirects(b.lire);
  partie(b, { id: uuid(1), j1: "ami", j2: "x" }); partie(b, { id: uuid(2), j1: "y", j2: "ami2" }); partie(b, { id: uuid(3), j1: "attente", j2: "z" }); partie(b, { id: uuid(4), j1: "inconnu", j2: "z" });
  assert.equal(d.lire().etat, "charge");
  const quitter = [d.suivre(moi), d.suivre(moi), d.suivre(moi)]; await calme();
  assert.equal(d.lire().etat, "ok"); assert.deepEqual(d.lire().matchs.map((s) => s.id).sort(), [uuid(1), uuid(2)]); assert.deepEqual([...d.lire().amis], ["ami", "ami2"]);
  assert.equal(b.compter("live_sessions"), 1);
  await avancer(30 * S); assert.equal(b.compter("live_sessions"), 4);
  assert.equal(b.compter("amis"), 2, "les amis ne sont pas relus à chaque passage");
  quitter[0](); quitter[1](); await avancer(10 * S); assert.equal(b.compter("live_sessions"), 5);
  quitter[2](); await avancer(5 * MIN); assert.equal(b.compter("live_sessions"), 5); assert.equal(ecoutes.size, 0);
  assert.deepEqual(b.ecritures, []);
});
await test("volées lues en une demande pour toute la liste : le tour est connu ; en panne, la liste reste", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami"), amitie(moi, "ami2")] }), d = creerDirects(b.lire);
  partie(b, { id: uuid(1), j1: "ami", j2: "x" }).jouer(60); partie(b, { id: uuid(2), j1: "ami2", j2: "y" }).jouer(60, 45); const quitter = d.suivre(moi); await calme();
  const tour = () => Object.fromEntries(d.lire().matchs.map((s) => [s.id, etatDuMatch({ session: s, volees: s.volees ?? null, maintenant: heure }).auTour]));
  assert.equal(b.compter("live_volees"), 1); assert.deepEqual(tour(), { [uuid(1)]: 1, [uuid(2)]: 0 });
  b.panne = (c) => (c.startsWith("live_volees") ? 500 : null); await avancer(10 * S); assert.equal(d.lire().etat, "ok"); assert.deepEqual(tour(), { [uuid(1)]: null, [uuid(2)]: null }); quitter();
});
await test("appli cachée : pause ; au retour : lecture immédiate", async () => {
  const moi = nouveau(), b = base(), d = creerDirects(b.lire), quitter = d.suivre(moi); await calme();
  await montrer(false); await avancer(2 * MIN); assert.equal(b.compter("live_sessions"), 1);
  await montrer(true); assert.equal(b.compter("live_sessions"), 2);
  await avancer(10 * S); assert.equal(b.compter("live_sessions"), 3);
  quitter();
});
await test("appli cachée pendant une demande : la réponse arrive, mais rien n'est redemandé", async () => {
  const moi = nouveau(), b = base(), d = creerDirects(b.lire), r = retenir(b, (c) => c.startsWith("live_sessions")), quitter = d.suivre(moi); await calme();
  await montrer(false); await r.lacher(); assert.equal(d.lire().etat, "ok"); await avancer(5 * MIN); assert.equal(b.compter("live_sessions"), 1);
  await montrer(true); await r.lacher(); assert.equal(b.compter("live_sessions"), 2); quitter();
});
await test("écran quitté : la demande en route est annulée, et sa réponse ignorée même si le serveur répond", async () => {
  const [a, c] = [nouveau(), nouveau()], b = base({ amis: [amitie(a, "ami")] }), signaux = []; let lacher = null; partie(b, { j1: "ami", j2: "x" });
  const sourd = async (x, o) => { signaux.push(o.signal); const l = await b.lire(x, { ...o, signal: undefined }); return x.startsWith("live_sessions") && !lacher ? new Promise((f) => { lacher = () => f(l); }) : l; };
  const d = creerDirects(sourd), quitter = d.suivre(a); await calme(); quitter(); assert.ok(signaux.every((x) => x.aborted));
  const quitterC = d.suivre(c); await calme(); lacher(); await calme();
  assert.deepEqual([d.lire().moi, d.lire().etat, d.lire().matchs.length], [c, "ok", 0]); quitterC();
});
await test("pendant une longue panne, ouvrir un deuxième écran n'efface pas la liste du premier", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }), d = creerDirects(b.lire); partie(b, { j1: "ami", j2: "x" });
  const un = d.suivre(moi); await calme(); b.panne = () => 503; await avancer(2 * MIN);
  const deux = d.suivre(moi); assert.deepEqual([d.lire().etat, d.lire().matchs.length], ["erreur", 1]); un(); deux();
});
await test("une panne garde la liste, et ne se fait pas passer pour « aucun match »", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }), d = creerDirects(b.lire);
  partie(b, { j1: "ami", j2: "x" });
  b.panne = () => 503; const quitter = d.suivre(moi); await calme();
  assert.deepEqual([d.lire().etat, d.lire().relu], ["erreur", null]);
  b.panne = () => null; await avancer(10 * S); assert.deepEqual([d.lire().etat, d.lire().matchs.length], ["ok", 1]);
  const lu = d.lire().relu;
  b.panne = (c) => (c.startsWith("live_sessions") ? 500 : null); await avancer(10 * S);
  assert.deepEqual([d.lire().etat, d.lire().matchs.length, d.lire().relu], ["erreur", 1, lu]);
  b.panne = () => null; await d.relire(); assert.equal(d.lire().etat, "ok");
  quitter();
});
await test("changement de compte : la réponse en retard de l'ancien est jetée, sa liste vidée", async () => {
  const [a, c] = [nouveau(), nouveau()], b = base({ amis: [amitie(a, "ami")] }), d = creerDirects(b.lire);
  partie(b, { j1: "ami", j2: "x" });
  const quitterA = d.suivre(a); await calme(); assert.equal(d.lire().matchs.length, 1);
  const r = retenir(b, (x) => x.startsWith("live_sessions")); d.relire(); await calme(); assert.equal(r.file.length, 1);
  quitterA(); const quitterC = d.suivre(c); assert.deepEqual([d.lire().moi, d.lire().matchs.length, d.lire().etat], [c, 0, "charge"]);
  await calme(); await r.lacher(); assert.deepEqual([d.lire().moi, d.lire().matchs.length, d.lire().etat], [c, 0, "ok"]);
  quitterC(); d.suivre(null); assert.deepEqual([d.lire().moi, d.lire().relu], [null, null]);
});
await test("une vieille liste ne revient pas à l'écran comme si elle était en direct", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }), d = creerDirects(b.lire); partie(b, { j1: "ami", j2: "x" });
  d.suivre(moi)(); let quitter = d.suivre(moi); await calme(); quitter();
  await avancer(20 * S); quitter = d.suivre(moi); assert.equal(d.lire().matchs.length, 1, "retour rapide : la liste est encore là"); await calme(); quitter();
  await avancer(5 * MIN); quitter = d.suivre(moi); assert.deepEqual([d.lire().etat, d.lire().matchs.length], ["charge", 0]); await calme(); quitter();
});
await test("longue absence, écran resté ouvert : l'ancienne liste disparaît avant même la réponse", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }), d = creerDirects(b.lire); partie(b, { j1: "ami", j2: "x" });
  const quitter = d.suivre(moi); await calme(); assert.equal(d.lire().matchs.length, 1);
  await montrer(false); await avancer(30 * S); const r = retenir(b, () => true);
  await montrer(true); assert.deepEqual([d.lire().etat, d.lire().matchs.length], ["ok", 1], "30 secondes : rien ne clignote"); r.fini(); await r.lacher();
  await montrer(false); await avancer(40 * MIN); const t = retenir(b, () => true);
  await montrer(true); assert.deepEqual([d.lire().etat, d.lire().matchs.length], ["charge", 0]);
  t.fini(); await t.lacher(); assert.deepEqual([d.lire().etat, d.lire().matchs.length], ["ok", 1]); quitter();
});
await test("amical, DRIX, rivalité : lu une fois, et son absence ne gêne pas la liste", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami"), amitie(moi, "ami2")], duels: [{ id: "d1", type: "rivalite" }, { id: uuid(2), type: "amical" }] }), d = creerDirects(b.lire);
  partie(b, { id: uuid(1), j1: "ami", j2: "x", duel_id: "d1" }); partie(b, { id: uuid(2), j1: "ami2", j2: "x", en_ligne: true }); partie(b, { id: uuid(3), j1: moi, j2: "zz", bot_side: 2 });
  b.panne = (c) => (c.startsWith("duels") ? 500 : null); const quitter = d.suivre(moi); await calme();
  const types = () => Object.fromEntries(d.lire().matchs.map((s) => [s.id, s.type_duel]));
  assert.deepEqual([d.lire().etat, types()], ["ok", { [uuid(1)]: null, [uuid(2)]: null, [uuid(3)]: null }]);
  b.panne = () => null; await avancer(10 * S); assert.deepEqual(types(), { [uuid(1)]: "rivalite", [uuid(2)]: "amical", [uuid(3)]: null });
  await avancer(30 * S); assert.equal(b.compter("duels"), 2);
  quitter();
});

console.log("Un match suivi");
const suivre = async (b, moi, id = uuid(1)) => { const m = creerMatch({ id, joueur: { id: moi, pseudo: `P-${moi}`, photo: "photo-moi" }, lire: b.lire }); const arreter = m.demarrer(); await calme(); return Object.assign(m, { arreter }); };
await test("visiteur : un match entre amis reste fermé, ni volées ni tchat demandés ; un match de tournoi se regarde, sans écrire", async () => {
  const b = base(); partie(b, { j1: "ami", j2: "x" }); const m = creerMatch({ id: uuid(1), joueur: null, lire: b.lire }), arreter = m.demarrer(); await calme(); await avancer(MIN);
  assert.deepEqual([m.lire().etat, m.lire().match, m.lire().session], ["visiteur", null, null]); assert.equal(b.compter("live_volees") + b.compter("live_comments") + b.compter("amis"), 0); await assert.rejects(m.envoyerMessage("coucou")); await assert.rejects(m.reagir("feu")); arreter();
  const t = base({ tournois_potes_joueurs: [{ id: "i1", joueur_id: "ami" }, { id: "i2", joueur_id: null }] }); partie(t, { j1: "i1", j2: "i2" }).jouer(60); const n = creerMatch({ id: uuid(1), joueur: null, lire: t.lire }), fin = n.demarrer(); await calme();
  assert.deepEqual([n.lire().etat, n.lire().tournoi, n.lire().match.joueurs.map((j) => j.id)], ["ok", true, ["ami", null]]); await assert.rejects(n.envoyerMessage("coucou")); await assert.rejects(n.reagir("feu")); fin(); assert.deepEqual(t.ecritures, []);
});
await test("ami accepté il y a un instant : la liste d'amis est relue avant de refuser", async () => {
  const moi = nouveau(), b = base(); partie(b, { j1: "ami", j2: "x" }); let m = await suivre(b, moi); assert.equal(m.lire().etat, "interdit"); m.arreter();
  b.tables.amis.push(amitie(moi, "ami")); await avancer(20 * S); m = await suivre(b, moi); assert.equal(m.lire().etat, "ok"); m.arreter();
});
await test("chargement, puis score, volées, messages et réactions d'un seul coup", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")], live_comments: [{ id: 1, session_id: uuid(1), joueur_id: "x", joueur_pseudo: "X", contenu: "Allez", date: 5 }], live_reactions: [{ id: 1, session_id: uuid(1), joueur_id: "x", type: "feu" }] });
  partie(b, { j1: "ami", j2: "x" }).manche().jouer(60);
  const r = retenir(b, (c) => c.startsWith("live_volees")), m = await suivre(b, moi);
  assert.deepEqual([m.lire().etat, m.lire().match, m.lire().messages.length], ["chargement", null, 0]);
  await r.lacher(); r.fini();
  const e = m.lire(); assert.equal(e.etat, "ok"); assert.equal(score(e), "1–0"); assert.equal(e.match.volees.length, 6); assert.equal(e.match.auTour, 0);
  assert.deepEqual([e.messages.length, e.messagesLus, e.reactions.length, e.lien.coupe, e.lien.maj, e.tournoi, e.suite], [1, true, 1, false, heure, false, null]);
  assert.equal(dernierVu(), uuid(1)); assert.equal(b.compter("duels"), 0);
  // Rien n'a bougé : mêmes objets, donc rien à redessiner.
  await avancer(5 * S); const f = m.lire(); assert.equal(f.lien.maj, heure); assert.ok(f.match === e.match && f.session === e.session && f.messages === e.messages && f.reactions === e.reactions);
  m.arreter(); assert.deepEqual(b.ecritures, []);
});
await test("une volée corrigée au scoreur remet tout à jour", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }), p = partie(b, { j1: "ami", j2: "x" }), m = await suivre(b, moi);
  assert.equal(m.lire().match.etape, "attente");
  p.jouer(180, 60, 180, 60, 180); await avancer(5 * S); assert.equal(m.lire().match.joueurs[0].stats.busts, 1);
  b.tables.live_volees.pop(); await avancer(5 * S); assert.deepEqual([m.lire().match.joueurs[0].stats.busts, m.lire().match.auTour, m.lire().match.volees.length], [0, 0, 4]);
  m.arreter();
});
await test("introuvable : adresse abîmée ou match effacé", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] });
  for (const id of ["n-importe-quoi", "1&select=*", uuid(9)]) { const m = await suivre(b, moi, id); assert.equal(m.lire().etat, "introuvable"); m.arreter(); }
  assert.equal(b.compter("live_sessions"), 1); assert.equal(b.compter("live_volees"), 0);
  partie(b, { j1: "ami", j2: "x" }).jouer(60); const m = await suivre(b, moi); assert.equal(m.lire().etat, "ok");
  b.tables.live_sessions = []; await avancer(5 * S); assert.deepEqual([m.lire().etat, m.lire().match, m.lire().session], ["introuvable", null, null]);
  m.arreter();
});
await test("interdit : ni volées ni messages demandés ; un ami retiré coupe le direct", async () => {
  const moi = nouveau(), b = base({ live_comments: [{ id: 1, session_id: uuid(1), joueur_id: "ami", joueur_pseudo: "A", contenu: "secret", date: 1 }] }); partie(b, { j1: "ami", j2: "x" }).jouer(60);
  const m = await suivre(b, moi);
  assert.equal(m.lire().etat, "interdit"); assert.deepEqual([b.compter("live_volees"), b.compter("live_comments"), b.compter("live_reactions")], [0, 0, 0]);
  await avancer(MIN); assert.equal(b.compter("live_sessions"), 1, "on n'insiste pas"); await assert.rejects(m.envoyerMessage("coucou"));
  b.tables.amis = [amitie("ami", moi)]; await m.relire(); assert.deepEqual([m.lire().etat, m.lire().messages.length], ["ok", 1]);
  b.tables.amis = []; await avancer(130 * S); assert.deepEqual([m.lire().etat, m.lire().match, m.lire().messages], ["interdit", null, []]);
  const n = b.compter("live_comments"); await m.relire(); assert.deepEqual([m.lire().etat, b.compter("live_comments")], ["interdit", n], "l'accès est revérifié avant de relire le tchat");
  m.arreter();
});
await test("un match contre un bot n'est ouvert que par celui qui le joue", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }); partie(b, { id: uuid(1), j1: "ami", j2: "x", bot_side: 2 }); partie(b, { id: uuid(2), j1: moi, j2: "ami", bot_side: 2 });
  const m1 = await suivre(b, moi, uuid(1)), m2 = await suivre(b, moi, uuid(2)); assert.deepEqual([m1.lire().etat, m2.lire().etat], ["interdit", "ok"]); m1.arreter(); m2.arreter();
});
await test("tournoi : ouvert à tous les connectés, vrais comptes, pas de faux DRIX", async () => {
  const moi = nouveau(), b = base({ tournois_potes_joueurs: [{ id: "i1", joueur_id: "vrai" }, { id: "i2", joueur_id: null }] }), p = partie(b, { j1: "i1", j2: "i2" }).jouer(60, 45);
  const m = await suivre(b, moi), e = m.lire();
  assert.deepEqual([e.etat, e.tournoi, e.match.volees.length, e.session.joueur1_id], ["ok", true, 2, "i1"]); assert.deepEqual(e.match.joueurs.map((j) => [j.id, j.drix]), [["vrai", null], [null, null]]);
  await avancer(5 * S); assert.equal(b.compter("tournois_potes_joueurs"), 1);
  p.s.statut = "termine"; b.tables.tournois_potes_matchs = [{ id: "m", session_id: uuid(1), statut: "termine", joueur1_id: "i1", joueur2_id: "i2", score1: 2, score2: 1, gagnant_id: "i1" }];
  await avancer(5 * S); assert.deepEqual([m.lire().match.etape, m.lire().match.resultat.gagnant, score(m.lire()), m.lire().match.joueurs[0].id], ["fini", 0, "2–1", "vrai"]);
  m.arreter();
});
await test("coupure : le dernier état reste, « Reconnexion… », puis tout repart", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }), p = partie(b, { j1: "ami", j2: "x" }).jouer(60), m = await suivre(b, moi), maj = m.lire().lien.maj;
  b.panne = () => 503; p.jouer(60); await avancer(20 * S);
  assert.deepEqual([m.lire().etat, m.lire().match.volees.length, m.lire().lien], ["ok", 1, { coupe: true, maj }]);
  b.panne = () => null; await avancer(5 * S); assert.deepEqual([m.lire().match.volees.length, m.lire().lien.coupe, m.lire().lien.maj > maj], [2, false, true]);
  m.arreter();
});
await test("longue absence : le vieux score n'est plus dit « en direct », même avant la réponse", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }), p = partie(b, { j1: "ami", j2: "x" }).jouer(60), m = await suivre(b, moi), maj = m.lire().lien.maj;
  await montrer(false); await avancer(30 * S); let r = retenir(b, () => true);
  await montrer(true); assert.equal(m.lire().lien.coupe, false, "30 secondes : rien ne clignote"); r.fini(); await r.lacher();
  await montrer(false); await avancer(20 * MIN); p.jouer(100); r = retenir(b, () => true);
  await montrer(true); assert.deepEqual([m.lire().etat, m.lire().lien.coupe, m.lire().match.volees.length], ["ok", true, 1]); assert.ok(m.lire().lien.maj > maj);
  r.fini(); await r.lacher(); assert.deepEqual([m.lire().lien.coupe, m.lire().match.volees.length], [false, 2]); m.arreter();
});
await test("liste d'amis illisible : rien de neuf ne s'affiche, pas même un message, tant que l'accès n'est pas revérifié", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }), p = partie(b, { j1: "ami", j2: "x" }).jouer(60), m = await suivre(b, moi);
  await avancer(115 * S); b.panne = (c) => (c.startsWith("amis") ? 503 : null); await avancer(10 * S);   // au-delà des 2 minutes de mémoire
  p.jouer(100); b.tables.live_comments.push({ id: 9, session_id: uuid(1), joueur_id: "x", joueur_pseudo: "X", contenu: "Entre nous", date: heure }); b.tables.live_reactions.push({ id: 9, session_id: uuid(1), joueur_id: "x", type: "feu" });
  await avancer(40 * S); let e = m.lire(); assert.deepEqual([e.match.volees.length, e.messages.length, e.reactions.length, e.lien.coupe], [1, 0, 0, true]);
  b.panne = () => null; await avancer(40 * S); e = m.lire(); assert.deepEqual([e.match.volees.length, e.messages.length, e.reactions.length, e.lien.coupe], [2, 1, 1, false]); m.arreter();
});
await test("panne partielle : jamais un score sans ses volées, jamais une liste vidée", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")], live_comments: [{ id: 1, session_id: uuid(1), joueur_id: "x", joueur_pseudo: "X", contenu: "Allez", date: 5 }] }), p = partie(b, { j1: "ami", j2: "x" }).jouer(180, 60), m = await suivre(b, moi);
  b.panne = (c) => (c.startsWith("live_volees") ? 500 : null); p.jouer(180, 60, 141); await avancer(5 * S);
  assert.deepEqual([score(m.lire()), m.lire().match.volees.length, m.lire().session.score1, m.lire().lien.coupe], ["0–0", 2, 0, true]);
  b.panne = (c) => (c.startsWith("live_comments") ? 500 : null); await avancer(5 * S);
  assert.deepEqual([score(m.lire()), m.lire().match.volees.length, m.lire().messages.length, m.lire().lien.coupe], ["1–0", 5, 1, true]);
  m.arreter();
});
await test("premières volées illisibles : le score s'affiche, l'historique est dit incomplet", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }), p = partie(b, { j1: "ami", j2: "x" }).manche();
  b.panne = (c) => (c.startsWith("live_volees") ? 500 : null); const m = await suivre(b, moi);
  assert.deepEqual([m.lire().etat, score(m.lire()), m.lire().match.partiel, m.lire().match.etape, m.lire().lien.coupe], ["ok", "1–0", true, "en_cours", true]);
  p.manche(); await avancer(5 * S); assert.equal(score(m.lire()), "1–1", "et il continue d'avancer");
  b.panne = () => null; await avancer(5 * S); assert.deepEqual([m.lire().match.partiel, m.lire().match.volees.length, m.lire().lien.coupe], [false, 10, false]);
  m.arreter();
});
await test("premier passage raté : « erreur », et « Réessayer » relit", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }); partie(b, { j1: "ami", j2: "x" });
  b.panne = (c) => (c.startsWith("amis") ? 500 : null); const m = await suivre(b, moi); assert.deepEqual([m.lire().etat, m.lire().match], ["erreur", null]);
  b.panne = () => null; const p = m.relire(); assert.equal(m.lire().etat, "chargement"); await p; assert.equal(m.lire().etat, "ok"); m.arreter();
});
await test("demande pendue après une mise en veille : abandonnée au bout de 15 secondes", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }); partie(b, { j1: "ami", j2: "x" }); const m = await suivre(b, moi), r = retenir(b, () => true);
  await avancer(5 * S); assert.ok(r.file.length > 0); assert.equal(m.lire().lien.coupe, false);
  await avancer(15 * S); await r.lacher(); r.fini(); assert.equal(m.lire().lien.coupe, true); await avancer(5 * S); assert.equal(m.lire().lien.coupe, false); m.arreter();
});
await test("réponse en retard : elle n'écrase pas une plus récente", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }), p = partie(b, { j1: "ami", j2: "x" }).jouer(60);
  // Un serveur sourd à l'annulation : il répond quand même, avec les volées d'avant.
  const vieilles = structuredClone(b.tables.live_volees); let lacher = null;
  const sourd = async (c, o) => (c.startsWith("live_volees") && !lacher ? new Promise((r) => { lacher = () => r(vieilles); }) : b.lire(c, { ...o, signal: undefined }));
  const s = creerMatch({ id: uuid(1), joueur: { id: moi, pseudo: "P" }, lire: sourd }), arreter = s.demarrer(); await calme(); assert.ok(lacher);
  p.jouer(60, 60); await s.relire(); assert.equal(s.lire().match.volees.length, 3);
  lacher(); await calme(); assert.equal(s.lire().match.volees.length, 3); arreter();
});
await test("changement rapide de match : l'ancien se tait, rien ne passe de l'un à l'autre", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami"), amitie(moi, "ami2")], live_comments: [{ id: 1, session_id: uuid(1), joueur_id: "x", joueur_pseudo: "X", contenu: "ici", date: 5 }] });
  partie(b, { id: uuid(1), j1: "ami", j2: "x" }).jouer(180); partie(b, { id: uuid(2), j1: "ami2", j2: "y" }).jouer(26);
  const r = retenir(b, (c) => c.includes(uuid(1)) && c.startsWith("live_volees")), m1 = await suivre(b, moi, uuid(1)); m1.arreter();
  const m2 = await suivre(b, moi, uuid(2)); await r.lacher(); r.fini();
  assert.deepEqual([m1.lire().etat, m2.lire().etat, m2.lire().match.volees.map((v) => v.score), m2.lire().messages.length], ["chargement", "ok", [26], 0]);
  const n = b.demandes.filter((d) => d.includes(uuid(1))).length; await avancer(20 * S); assert.equal(b.demandes.filter((d) => d.includes(uuid(1))).length, n); m2.arreter();
});
await test("victoire : résultat officiel lu, puis une relecture toutes les 30 secondes", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")], duels: [{ id: "d1", statut: "termine", gagnant_id: "ami", challenger_id: "ami", defie_id: "x", score_manches_challenger: 2, score_manches_defie: 0 }] }), p = partie(b, { j1: "ami", j2: "x", duel_id: "d1" }).manche(), m = await suivre(b, moi);
  assert.equal(b.compter("duels"), 0); p.jouer(60, 180, 60, 180, 60, 141);
  await avancer(5 * S); assert.deepEqual([m.lire().match.etape, m.lire().match.resultat.gagnant, score(m.lire()), b.compter("duels")], ["fini", 1, "0–2", 1]);
  await avancer(5 * S); const n = b.compter("live_volees"); await avancer(29 * S); assert.equal(b.compter("live_volees"), n); await avancer(S); assert.equal(b.compter("live_volees"), n + 1); m.arreter();
});
await test("dernière volée annulée au scoreur : l'ancien résultat est oublié", async () => {
  const moi = nouveau(), duel = { id: "d1", statut: "termine", gagnant_id: "ami", challenger_id: "ami", defie_id: "x" }, b = base({ amis: [amitie(moi, "ami")], duels: [duel] }), p = partie(b, { j1: "ami", j2: "x", duel_id: "d1", aGagner: 1 }).manche(), m = await suivre(b, moi);
  assert.equal(m.lire().match.resultat.gagnant, 1, "dans un duel, le challenger (« ami ») est à droite");
  b.tables.live_volees.pop(); Object.assign(p.s, { statut: "en_cours", score1: 0, stats_j1: { ...p.s.stats_j1, volees: 2, flech: 6, total_pts: 360, reste: 141 } }); await avancer(30 * S);
  assert.deepEqual([m.lire().match.etape, m.lire().match.resultat], ["en_cours", null]);
  p.s.statut = "termine"; b.panne = (c) => (c.startsWith("duels") ? 500 : null); await avancer(5 * S);
  assert.deepEqual([m.lire().match.etape, m.lire().match.resultat, m.lire().lien.coupe], ["en_cours", null, true]); m.arreter();
});
await test("appli du scoreur fermée : interrompu, sans vainqueur ; puis la reprise est proposée", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")], duels: [{ id: "d1", statut: "accepte", challenger_id: "ami", defie_id: "x" }] }), p = partie(b, { j1: "ami", j2: "x", duel_id: "d1" }).manche(), m = await suivre(b, moi);
  p.s.statut = "termine"; b.panne = (c) => (c.startsWith("duels") ? 500 : null); await avancer(5 * S);
  assert.deepEqual([m.lire().match.etape, m.lire().lien.coupe], ["en_cours", true], "tant que le duel n'a pas répondu, on n'annonce rien");
  b.panne = () => null; await avancer(5 * S); assert.deepEqual([m.lire().match.etape, m.lire().match.resultat, m.lire().suite, score(m.lire())], ["interrompu", null, null, "0–1"]);
  partie(b, { id: uuid(2), j1: "ami", j2: "x", duel_id: "d1" }); await avancer(30 * S); assert.equal(m.lire().suite, uuid(2)); m.arreter();
});
await test("une erreur imprévue n'arrête pas les relectures", async () => {
  const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }); partie(b, { j1: "ami", j2: "x" }).jouer(60); const m = await suivre(b, moi), vrai = JSON.stringify;
  JSON.stringify = () => { throw new Error("imprévu"); }; await avancer(5 * S); JSON.stringify = vrai;
  assert.equal(m.lire().lien.coupe, true); await avancer(5 * S); assert.equal(m.lire().lien.coupe, false); m.arreter();
});

console.log("Écrire");
const pret = async () => { const moi = nouveau(), b = base({ amis: [amitie(moi, "ami")] }); partie(b, { j1: "ami", j2: "x" }).jouer(60); return { moi, b, m: await suivre(b, moi) }; };
await test("un message : tout de suite à l'écran, une seule fois en base, mêmes colonnes qu'avant", async () => {
  const { moi, b, m } = await pret(), r = retenir(b, (c, methode) => methode === "POST");
  const p = m.envoyerMessage("  Bien joué  "), q = m.envoyerMessage("Bien joué"); assert.equal(p, q);
  assert.deepEqual(m.lire().messages.map((x) => [x.contenu, x.enAttente]), [["Bien joué", true]]);
  await avancer(5 * S); assert.equal(m.lire().messages.length, 1, "une relecture pendant l'envoi ne l'efface pas");
  await calme(); await r.lacher(); r.fini(); await p;
  const [ligne] = b.tables.live_comments; assert.deepEqual(Object.keys(ligne).sort(), ["contenu", "date", "id", "joueur_id", "joueur_photo", "joueur_pseudo", "session_id"]);
  assert.deepEqual([ligne.session_id, ligne.joueur_id, ligne.joueur_pseudo, ligne.joueur_photo, ligne.contenu], [uuid(1), moi, `P-${moi}`, "photo-moi", "Bien joué"]);
  assert.deepEqual(m.lire().messages.map((x) => [x.id, !!x.enAttente]), [[ligne.id, false]]);
  await avancer(15 * S); assert.equal(m.lire().messages.length, 1); assert.deepEqual(b.ecritures, ["live_comments"]);
  await m.envoyerMessage("Bien joué"); assert.equal(b.tables.live_comments.length, 2, "le redire plus tard reste possible");
  await assert.rejects(m.envoyerMessage("   ")); await m.envoyerMessage("x".repeat(300)); assert.equal(b.tables.live_comments[2].contenu.length, 200); m.arreter();
});
await test("message confirmé pendant une relecture commencée avant lui : il ne clignote pas", async () => {
  const { moi, b, m } = await pret(); m.arreter(); let lacher = null, retarder = false;
  const lent = async (c, o) => { const l = await b.lire(c, o); return retarder && !lacher && c.startsWith("live_comments?") ? new Promise((f) => { lacher = () => f(l); }) : l; };
  const m2 = creerMatch({ id: uuid(1), joueur: { id: moi, pseudo: "A" }, lire: lent }), arreter = m2.demarrer(); await calme();
  retarder = true; await avancer(5 * S); assert.ok(lacher); await m2.envoyerMessage("Allez"); lacher(); await calme();
  assert.deepEqual(m2.lire().messages.map((x) => x.contenu), ["Allez"]); await avancer(5 * S); assert.equal(m2.lire().messages.length, 1); arreter();
});
await test("envoi raté : le message disparaît, la promesse échoue, et le réessayer ne le double pas", async () => {
  const { moi, b, m } = await pret();
  b.panne = (c, methode) => (methode === "POST" ? 503 : null); await assert.rejects(m.envoyerMessage("Allez")); assert.equal(m.lire().messages.length, 0);
  b.panne = () => null; await avancer(S); await m.envoyerMessage("Allez"); assert.equal(b.tables.live_comments.length, 1);
  // Enregistré, mais la réponse s'est perdue en route.
  let perdre = true;
  const fragile = async (c, o) => { const l = await b.lire(c, o); if (o?.method === "POST" && perdre) { perdre = false; throw new TypeError("Failed to fetch"); } return l; };
  const m2 = creerMatch({ id: uuid(1), joueur: { id: moi, pseudo: "A" }, lire: fragile }), arreter = m2.demarrer(); await calme();
  await assert.rejects(m2.envoyerMessage("Perdu")); await avancer(S); await m2.envoyerMessage("Perdu"); await calme();
  assert.deepEqual([b.tables.live_comments.filter((x) => x.contenu === "Perdu").length, m2.lire().messages.filter((x) => x.contenu === "Perdu").length], [1, 1]); arreter(); m.arreter();
});
await test("réactions : une par type toutes les 3 secondes, retirée si l'envoi échoue", async () => {
  const { moi, b, m } = await pret();
  assert.deepEqual([await m.reagir("feu"), await m.reagir("feu"), await m.reagir("bravo")], [true, false, true]);
  assert.deepEqual(m.lire().reactions.map((x) => x.type), ["feu", "bravo"]); assert.deepEqual(b.tables.live_reactions.map(({ id, ...x }) => x), [{ session_id: uuid(1), joueur_id: moi, type: "feu" }, { session_id: uuid(1), joueur_id: moi, type: "bravo" }]);
  await avancer(5 * S); assert.equal(m.lire().reactions.length, 2); assert.equal(await m.reagir("feu"), true);
  b.panne = (c, methode) => (methode === "POST" ? 503 : null); await assert.rejects(m.reagir("180")); assert.equal(m.lire().reactions.length, 3);
  b.panne = () => null; assert.equal(await m.reagir("180"), true, "un échec ne fait pas attendre"); assert.ok(b.ecritures.every((t) => t === "live_reactions")); m.arreter();
});

console.log("Places");
await test("duel : l'adversaire à gauche, comme au scoreur ; score, volées et vainqueur suivent le bon joueur", async () => {
  const s = { id: "s", duel_id: "d", mode: "501", format: "Bo1", statut: "termine", joueur1_id: "tho", joueur1_pseudo: "Thomas", joueur1_drix: 1146, joueur2_id: "mae", joueur2_pseudo: "Maéva", joueur2_drix: 1130, score1: 0, score2: 1, stats_j1: { volees: 5, reste: 101 }, stats_j2: { volees: 6, reste: 0 } };
  const v = commeAuScoreur(s); assert.deepEqual([v.joueur1_pseudo, v.joueur1_drix, v.score1, v.stats_j1.volees, v.joueur2_pseudo, v.score2], ["Maéva", 1130, 1, 6, "Thomas", 0]);
  const volees = []; let n = 0; for (let i = 1; i <= 5; i++) for (const j of ["mae", "tho"]) volees.push({ id: ++n, joueur_id: j, numero_volee: i, score: 80, reste: 501 - 80 * i, date: n }); volees.push({ id: ++n, joueur_id: "mae", numero_volee: 6, score: 101, reste: 0, date: n });
  const e = etatDuMatch({ session: v, volees, duel: { id: "d", statut: "termine", gagnant_id: "mae", challenger_id: "tho", defie_id: "mae", score_manches_challenger: 0, score_manches_defie: 1 } });
  assert.deepEqual(e.joueurs.map((j) => [j.pseudo, j.id]), [["Maéva", "mae"], ["Thomas", "tho"]]); assert.deepEqual([e.resultat.gagnant, e.joueurs.map((j) => j.manches)], [0, [1, 0]]);
});
await test("bot, partie en ligne, tournoi : l'ordre d'origine", async () => {
  for (const s of [{ joueur1_id: "a", joueur2_id: "b" }, { joueur1_id: "a", joueur2_id: "b", duel_id: "d", en_ligne: true }, { joueur1_id: "a", joueur2_id: "b", duel_id: "d", bot_side: 2 }]) assert.equal(commeAuScoreur(s), s);
  assert.equal(commeAuScoreur(null), null);
});

console.log(`\n${ok} tests réussis`);
