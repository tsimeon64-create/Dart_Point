// Fin d'un duel : le résultat écrit une seule fois, même après une coupure. node tests/fin-duel.test.mjs
// Le principe : pour chaque panne, on compare la base finale à celle d'un déroulé SANS panne. Elles doivent
// être identiques, ligne par ligne.
import assert from "node:assert/strict";
import { calculerXP, sansHomonymes, variationsDuel } from "../src/duel/calculs.js";
let version = 0;
const module = () => import(`../src/duel/finDuel.js?v=${++version}`);   // un module neuf = l'appli rechargée
const { finsEnAttente, preparerFin, scorePasse } = await module();
let n = 0; const test = async (nom, f) => { await f(); n++; console.log("  ✓", nom); };
const muet = console.error; console.error = () => {};
const copie = (x) => JSON.parse(JSON.stringify(x));

const T = Date.UTC(2026, 11, 26, 20), JOUR = 86400000, C = "c-thomas", D = "d-maeva", DUEL = "duel-1";
const uuid = () => { let i = 0; return () => `n${++i}`; };   // des numéros prévisibles, pour comparer deux bases

// ── Une petite base qui répond comme la vraie (PostgREST) ──
const faireBase = (retouche = () => {}) => {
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
  if (op === "gte") return v !== null && Number(v) >= Number(x); if (op === "lt") return v !== null && Number(v) < Number(x);
  throw new Error(`filtre inconnu : ${cond}`);
};
const erreur = (status, code) => Object.assign(new Error(JSON.stringify({ code })), { status });
const repondre = (t, chemin, o = {}) => {
  const [table, q = ""] = chemin.split("?"), p = [...new URLSearchParams(q)], f = p.filter(([k]) => !["select", "order", "limit"].includes(k)), de = (k) => p.find(([x]) => x === k)?.[1];
  assert.ok(t[table], `table inconnue : ${table}`);
  const garde = (l) => f.every(([k, c]) => (k === "or" ? c.slice(1, -1).split(",").some((x) => { const [, col, r] = x.match(/^(\w+)\.(.*)$/); return passe(l, col, r); }) : passe(l, k, c)));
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
const reseau = (t, panne = () => false) => {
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
const telephone = () => { const m = new Map(); return { m, fige: false, lire: (c) => m.get(c) ?? null, ecrire(c, v) { if (!this.fige) m.set(c, v); }, effacer(c) { if (!this.fige) m.delete(c); }, cles: () => [...m.keys()] }; };
// Un vrai verrou, commun à tous les « onglets » du téléphone.
const serrure = () => { const file = {}; return { request: (nom, _o, f) => { const fait = (file[nom] || Promise.resolve()).then(() => f()); file[nom] = fait.catch(() => {}); return fait; } }; };

const manche = (g = 0) => { const [w, l] = g ? ["Maéva", "Thomas"] : ["Thomas", "Maéva"]; return { winner: w, loser: l, winner_finish: 121, winner_volees: 6, loser_volees: 5, winner_flech: 18, loser_flech: 15, winner_max: 121, loser_max: 80, winner_moy: 83.5, loser_moy: 80 }; };
const partie = (o = {}) => {
  const g = o.gagnantIdx ?? 0, t = [[100, 60, 80, 60, 80, 121], [80, 80, 80, 80, 80]], j = (i) => ({ nom: ["Thomas", "Maéva"][i], manchesGagnees: i === g ? 1 : 0, tours: t[i === g ? 0 : 1], flechettes: i === g ? 18 : 15, totalPoints: i === g ? 501 : 400 });
  return {
    duel: { id: DUEL, type: "drix", mode: "501", manches: 1, challenger_id: C, defie_id: D, challenger_pseudo: "Thomas", defie_pseudo: "Maéva", ...o.duel },
    gagnantIdx: g, scores: g ? [0, 1] : [1, 0], moyennes: g ? [80, 83.5] : [83.5, 80], manches: o.manches || [manche(g)], joueurs: o.joueurs || [j(0), j(1)], premierALaBulle: o.premierALaBulle ?? 1,
  };
};
const reglages = (r, tel, plus = {}) => ({ appel: r.appel, stockage: tel, verrous: serrure(), pause: 1, delai: 400, horloge: () => T, numero: uuid(), ...plus });
// Le déroulé sans panne, qui sert de modèle.
const modele = async (p = partie(), retouche) => {
  const t = faireBase(retouche), r = reseau(t), tel = telephone(), m = await module();
  const res = await m.demarrerFin(p, reglages(r, tel));
  assert.equal(res.etat, "ok"); assert.deepEqual(tel.cles().filter((c) => c.startsWith("dp_fin")), [], "plus rien en attente");
  return { t, r, res };
};
const de = (t, id) => t.joueurs.find((j) => j.id === id);

// ── Le calcul ──
await test("même calcul de DRIX qu'avant : ELO, plancher de 7 par manche, rivalité +50 / 0", () => {
  const ancien = (type, manches, c, d, cg) => {   // l'ancienne formule, recopiée telle qu'elle était
    const K = 32 * manches, EA = 1 / (1 + Math.pow(10, (d - c) / 400)), EB = 1 - EA, pl = 7 * manches;
    if (type === "rivalite") return cg ? [50, 0] : [0, 50];
    return cg ? [Math.max(pl, Math.round(K * EB)), -Math.max(pl, Math.round(K * EB))] : [-Math.max(pl, Math.round(K * EA)), Math.max(pl, Math.round(K * EA))];
  };
  for (const type of ["drix", "rivalite", "bull"]) for (const manches of [1, 2, 3, 5]) for (let c = 100; c < 2200; c += 87) for (let d = 100; d < 2200; d += 91) for (const g of [0, 1])
    assert.deepEqual(variationsDuel({ type, manches, drix: [c, d], gagnantIdx: g }), ancien(type, manches, c, d, g === 0));
  assert.deepEqual(variationsDuel({ type: "drix", manches: 1, drix: [1146, 997], gagnantIdx: 1 }), [-22, 22], "les chiffres de la maquette");
  assert.deepEqual(variationsDuel({ type: "drix", manches: 0, drix: [null, 1000], gagnantIdx: 0 }), [16, -16]);
});
await test("homonymes : l'XP d'un gros finish va au bon joueur", () => {
  const j = [{ nom: "Leo", manchesGagnees: 1, tours: [] }, { nom: "Leo", manchesGagnees: 0, tours: [] }], m = [{ winner: "Leo", loser: "Leo", winner_finish: 121 }];
  const net = sansHomonymes(j, m, 0), xp = calculerXP(net.joueurs, net.manches, { challenger_id: 0, defie_id: 1, gagnant_id: 0 }, [60, 40]);
  assert.ok(xp[0].lines.some((l) => l.label.includes("finish"))); assert.ok(!xp[1].lines.some((l) => l.label.includes("finish")));
  assert.equal(sansHomonymes([{ nom: "A" }, { nom: "B" }], m, 0).manches, m, "noms différents : rien ne change");
  assert.deepEqual(sansHomonymes([{ nom: "L", manchesGagnees: 2 }, { nom: "L", manchesGagnees: 1 }], [{ winner_idx: 1 }, {}, {}], 0).manches.map((x) => x.winner), ["1", null, "0"], "l'inconnu reste inconnu");
});
await test("un score est-il passé ? la preuve par les lignes, jamais par le score seul", () => {
  const s = (actuel, pas = []) => scorePasse({ avant: 1000, apres: 1016, actuel, pas });
  assert.equal(s(1016), true); assert.equal(s(1000), false);
  assert.equal(s(1032, [[1000, 1016]]), null, "deux gains partis du même score : l'un a écrasé l'autre");
  assert.equal(s(1016, [[1000, 1016]]), false, "le même chiffre, gagné dans un autre match");
  assert.equal(s(1000, [[1016, 1000]]), true, "passé, puis perdu autant ailleurs");
  assert.equal(s(1031, [[1016, 1031]]), true); assert.equal(s(1015, [[1000, 1015]]), false);
  assert.equal(s(1040, [[1000, 1024], [1024, 1040]]), false, "deux autres matchs, pas le nôtre");
  assert.equal(s(1040, [[1016, 1030], [1030, 1040]]), true, "le nôtre, puis deux autres");
  assert.equal(s(1016, [[990, 1000]]), true, "une ligne plus vieille arrivée en retard"); assert.equal(s(1000, [[990, 1000]]), false);
  assert.equal(s(1234), null, "score inexpliqué : on ne décide pas"); assert.equal(s(1250, [[1000, 1100]]), null);
});

// ── Sans panne ──
await test("succès : duel, DRIX, historique, stats, XP, bulle et carte, chacun une fois", async () => {
  const { t, r, res } = await modele();
  const d = t.duels[0]; assert.equal(d.statut, "termine"); assert.equal(d.gagnant_id, C); assert.equal(d.gagnant_pseudo, "Thomas"); assert.equal(d.date, T);
  assert.deepEqual([d.score_manches_challenger, d.score_manches_defie, d.valide_challenger, d.valide_defie, d.score_challenger], [1, 0, true, false, 83.5]);
  assert.equal(de(t, C).drix, 1156); assert.equal(de(t, D).drix, 987);
  const m = t.drix_mouvements.filter((x) => x.duel_id === DUEL); assert.equal(m.length, 2);
  assert.deepEqual(m.map((x) => [x.joueur_id, x.variation, x.drix_avant, x.drix_apres, x.resultat, x.date, x.adversaire_pseudo]).sort(), [[C, 10, 1146, 1156, "victoire", T, "Maéva"], [D, -10, 997, 987, "defaite", T, "Thomas"]]);
  assert.deepEqual(t.stats_joueurs.map((s) => [s.joueur_id, s.parties, s.victoires, s.defaites]), [[C, 11, 7, 4], [D, 1, 0, 1]]); assert.equal(t.stats_joueurs[1].saison, "2026");
  assert.equal(de(t, C).xp, 500 + res.xp[0].total); assert.equal(de(t, D).xp, res.xp[1].total + 100, "le bonus de bulle en plus"); assert.equal(d.bulle_xp_joueur, D);
  assert.equal(res.bulle.etat, "paye"); assert.ok(!res.xp[1].lines.some((l) => /bulle/i.test(l.label)), "le bonus n'est pas dans le total du match");
  assert.equal(t.wall_posts.length, 1); const carte = JSON.parse(t.wall_posts[0].contenu.slice("__DUEL__|".length));
  assert.deepEqual([t.wall_posts[0].joueur_id, t.wall_posts[0].joueur_photo, t.wall_posts[0].date, carte.headline, carte.winner.total, carte.loser.total], [C, "t.jpg", T, "🏆 Thomas bat Maéva 1-0", 10, -10]);
  assert.deepEqual(Object.keys(carte), ["duel_id", "isAmical", "isRivalite", "mode", "headline", "highlights", "winner", "loser", "manches", "stats", "statsManches"]);
  assert.deepEqual(res.drix, [{ avant: 1146, apres: 1156, variation: 10 }, { avant: 997, apres: 987, variation: -10 }]);
  assert.equal(r.appels.filter((a) => !a.startsWith("GET")).length, 1 + 4 + 2 + 2 + 2 + 1, "douze écritures, pas une de plus");
});
await test("le défié gagne, plancher à 100 : la ligne dit la vraie variation", async () => {
  const { t, res } = await modele(partie({ gagnantIdx: 1 }), (b) => { b.joueurs[0].drix = 105; });
  assert.equal(de(t, C).drix, 100); const l = t.drix_mouvements.find((m) => m.duel_id === DUEL && m.joueur_id === C);
  assert.deepEqual([l.variation, l.drix_avant, l.drix_apres], [-5, 105, 100]); assert.equal(res.drix[0].variation, -5);
  assert.equal(t.duels[0].gagnant_id, D); assert.equal(t.wall_posts[0].joueur_id, D);
});
await test("Rivalité : +50 au vainqueur, un vrai 0 pour l'autre", async () => {
  const { t, res } = await modele(partie({ duel: { type: "rivalite" } }), (b) => { b.duels[0].type = "rivalite"; });
  assert.deepEqual(res.drix.map((x) => x.variation), [50, 0]); assert.equal(de(t, D).drix, 997);
  const m = t.drix_mouvements.filter((x) => x.duel_id === DUEL); assert.ok(m.every((x) => x.adversaire_pseudo.endsWith("⚔️ Rivalité Hebdo"))); assert.equal(m.length, 2);
  assert.equal(JSON.parse(t.wall_posts[0].contenu.slice(9)).isRivalite, true);
});
await test("amical : aucun DRIX, mais stats, XP et carte comme avant", async () => {
  const { t, res } = await modele(partie({ duel: { type: "amical" } }), (b) => { b.duels[0].type = "amical"; });
  assert.equal(res.drix, null); assert.equal(de(t, C).drix, 1146); assert.equal(t.drix_mouvements.length, 2);
  assert.equal(t.stats_joueurs[0].parties, 11); assert.ok(de(t, C).xp > 500); assert.equal(JSON.parse(t.wall_posts[0].contenu.slice(9)).isAmical, true);
});
await test("homonymes : c'est la place qui désigne le vainqueur, pas le nom", async () => {
  const j = [{ nom: "Leo", manchesGagnees: 0, tours: [60], flechettes: 3, totalPoints: 60 }, { nom: "Leo", manchesGagnees: 1, tours: [180, 180, 141], flechettes: 9, totalPoints: 501 }];
  const { t } = await modele({ ...partie({ gagnantIdx: 1, duel: { challenger_pseudo: "Leo", defie_pseudo: "Leo" }, joueurs: j, manches: [{ winner: "Leo", loser: "Leo", winner_finish: 141 }] }) });
  assert.equal(t.duels[0].gagnant_id, D); assert.ok(de(t, D).drix > 997); assert.ok(de(t, C).drix < 1146);
});
await test("un score vide vaut 1 000, et la condition d'écriture le sait", async () => {
  const { t } = await modele(partie(), (b) => { b.joueurs[1].drix = null; });
  assert.ok(de(t, D).drix < 1000 && de(t, D).drix >= 980);
});

// ── Avec panne : la base finale doit être la même ──
const ecritures = (r) => r.appels.map((a, i) => [i + 1, a]);
const scenarios = { classé: [partie(), undefined], rivalité: [partie({ duel: { type: "rivalite" }, gagnantIdx: 1 }), (b) => { b.duels[0].type = "rivalite"; }], amical: [partie({ duel: { type: "amical" } }), (b) => { b.duels[0].type = "amical"; }] };
const pareil = (t, bon, quoi) => { const net = (x) => copie({ ...x, stats_joueurs: x.stats_joueurs, drix_mouvements: [...x.drix_mouvements].sort((a, b) => (a.id > b.id ? 1 : -1)) }); assert.deepEqual(net(t), net(bon), quoi); };
for (const [nom, [p, retouche]] of Object.entries(scenarios)) {
  const bon = await modele(p, retouche), N = bon.r.appels.length;
  await test(`${nom} : une coupure passagère à chacune des ${N} demandes, avant ou après son effet`, async () => {
    for (let k = 1; k <= N; k++) for (const quand of ["avant", "apres"]) {
      const t = faireBase(retouche), r = reseau(t, (i) => i === k && quand), tel = telephone(), res = await (await module()).demarrerFin(p, reglages(r, tel));
      assert.equal(res.etat, "ok", `${k} ${quand}`); pareil(t, bon.t, `demande ${k} (${ecritures(bon.r)[k - 1][1]}), ${quand}`); assert.deepEqual(finsEnAttente({ stockage: tel }), []);
    }
  });
  await test(`${nom} : réseau coupé pour de bon à chaque demande, puis « Réessayer »`, async () => {
    for (let k = 1; k <= N; k++) for (const quand of ["avant", "apres"]) {
      const t = faireBase(retouche), r = reseau(t, (i) => (i === k ? quand : i > k && "avant")), tel = telephone(), m = await module(), o = reglages(r, tel);
      const un = await m.demarrerFin(p, o);
      assert.equal(finsEnAttente({ stockage: tel }).length, 1, "gardé sur le téléphone");
      if (un.drix) un.drix.forEach((d, i) => { if (d) assert.equal(d.apres, bon.res.drix[i].apres, "jamais un chiffre non confirmé"); });
      r.panne = () => false; const deux = await m.enregistrerFin(DUEL, o);
      assert.equal(deux.etat, "ok", `${k} ${quand}`); pareil(t, bon.t, `demande ${k}, ${quand}`); assert.deepEqual(deux.drix, bon.res.drix); assert.deepEqual(finsEnAttente({ stockage: tel }), []);
    }
  });
  await test(`${nom} : appli fermée net à chaque demande, puis rouverte trois jours plus tard`, async () => {
    for (let k = 1; k <= N; k++) for (const quand of ["avant", "apres"]) {
      const t = faireBase(retouche), tel = telephone(), r = reseau(t, (i) => { if (i === k) { tel.fige = true; return quand; } return i > k && "avant"; });
      await (await module()).demarrerFin(p, reglages(r, tel));
      tel.fige = false; assert.equal(finsEnAttente({ stockage: tel }).length, 1);
      const r2 = reseau(t); await (await module()).reprendreFins(reglages(r2, tel, { horloge: () => T + 3 * JOUR }));
      pareil(t, bon.t, `demande ${k}, ${quand}`); assert.deepEqual(finsEnAttente({ stockage: tel }), []);
    }
  });
}
await test("deux coupures de suite, à n'importe quels endroits (200 tirages)", async () => {
  const bon = await modele(); let g = 7; const alea = (x) => { g = (g * 48271) % 2147483647; return g % x; };
  for (let i = 0; i < 200; i++) {
    const t = faireBase(), tel = telephone(), r = reseau(t, () => [false, false, false, "avant", "apres"][alea(5)]), o = reglages(r, tel), m = await module();
    await m.demarrerFin(partie(), o); r.panne = () => false; await m.enregistrerFin(DUEL, o); pareil(t, bon.t, `tirage ${i}`);
  }
});
await test("une demande sans réponse est abandonnée après le délai, puis reprise", async () => {
  const bon = await modele();
  for (const cible of ["PATCH joueurs", "POST drix_mouvements", "PATCH duels"]) {
    const t = faireBase(); let vu = false; const r = reseau(t, (_i, c, o) => { if (!vu && `${o.method} ${c}`.startsWith(cible)) { vu = true; repondre(t, c, o); return new Promise(() => {}); } return false; });
    const res = await (await module()).demarrerFin(partie(), reglages(r, telephone(), { delai: 30 })); assert.equal(res.etat, "ok"); pareil(t, bon.t, cible);
  }
});

await test("une demande lente arrive au pire moment : après la relecture, juste avant la seconde", async () => {
  const bon = await modele(), changements = bon.r.appels.map((a, i) => [i + 1, a]).filter(([, a]) => a.startsWith("PATCH"));
  for (const [k, a] of changements) {
    const t = faireBase(), table = a.split(" ")[1].split("?")[0]; let lente = null;
    const r = reseau(t, (i, c, o) => {
      if (i === k) { lente = [c, o]; return "avant"; }
      if (lente && i > k && o.method === "PATCH" && c === lente[0] && c.startsWith(table)) { repondre(t, ...lente); lente = null; }
      return false;
    });
    const res = await (await module()).demarrerFin(partie(), reglages(r, telephone())); assert.equal(lente, null, a); assert.equal(res.etat, "ok", a); pareil(t, bon.t, a);
  }
});

// ── Doubles appels ──
await test("double appel dans le même instant : une seule fin", async () => {
  const bon = await modele(), t = faireBase(), r = reseau(t), tel = telephone(), o = reglages(r, tel), m = await module();
  const [a, b] = await Promise.all([m.demarrerFin(partie(), o), m.demarrerFin(partie(), o)]); assert.equal(a, b); pareil(t, bon.t); assert.equal(r.appels.length, bon.r.appels.length);
  const c = await m.demarrerFin(partie(), { ...o, horloge: () => T + 5000 }); assert.equal(c.etat, "deja", "une fin déjà écrite ne se réécrit pas"); assert.deepEqual(c.drix, a.drix); pareil(t, bon.t);
});
await test("deux onglets du même téléphone reprennent en même temps", async () => {
  const bon = await modele();
  for (const verrous of [serrure(), undefined]) for (let k = 1; k <= bon.r.appels.length; k += 1) {
    const t = faireBase(), tel = telephone(), r = reseau(t, (i) => (i === k ? "apres" : i > k && "avant"));
    await (await module()).demarrerFin(partie(), reglages(r, tel, { verrous: serrure() }));
    const r2 = reseau(t), [a, b] = [await module(), await module()], o = reglages(r2, tel, { verrous });
    const [x, y] = await Promise.all([a.enregistrerFin(DUEL, o), b.enregistrerFin(DUEL, o)]);
    pareil(t, bon.t, `${verrous ? "avec" : "sans"} verrou, panne ${k}`); assert.ok([x, y].some((z) => z.etat === "ok"));
  }
});
await test("deux téléphones finissent le même duel : un seul compte, l'autre montre ses valeurs", async () => {
  const bon = await modele(), t = faireBase(), r1 = reseau(t), r2 = reseau(t), tel = telephone(), [a, b] = [await module(), await module()];
  const [x, y] = await Promise.all([a.demarrerFin(partie(), reglages(r1, telephone())), b.demarrerFin(partie({ gagnantIdx: 1 }), reglages(r2, tel, { horloge: () => T + 800, numero: () => `autre-${Math.random()}` }))]);
  assert.deepEqual([x.etat, y.etat].sort(), ["deja", "ok"]);
  assert.equal(y.etat, "deja"); assert.equal(y.gagnantIdx, 0, "le résultat de la base, pas le sien"); assert.deepEqual(y.scores, [1, 0]); assert.deepEqual(y.drix, x.drix);
  pareil(t, bon.t); assert.deepEqual(finsEnAttente({ stockage: tel }), []); assert.ok(!r2.appels.some((q) => /^(POST|PATCH) (?!duels)/.test(q)), "il n'écrit plus rien");
});

// ── Pendant ce temps, un autre match ──
const autreMatch = (t, id, v) => { const j = de(t, id), avant = j.drix; j.drix = avant + v; t.drix_mouvements.push({ id: `x${t.drix_mouvements.length}`, joueur_id: id, duel_id: "ailleurs", resultat: "victoire", variation: v, drix_avant: avant, drix_apres: avant + v, date: T + 1000 }); };
await test("DRIX changé entre la lecture et l'écriture : le même gain repart du nouveau score", async () => {
  const t = faireBase(); let vu = false;
  const r = reseau(t, (_i, c, o) => { if (!vu && o.method === "PATCH" && c.startsWith(`joueurs?id=eq.${C}&drix`)) { vu = true; autreMatch(t, C, 30); } return false; });
  const res = await (await module()).demarrerFin(partie(), reglages(r, telephone()));
  assert.equal(de(t, C).drix, 1146 + 30 + 10); assert.deepEqual(res.drix[0], { avant: 1176, apres: 1186, variation: 10 }); assert.equal(res.etat, "ok");
  assert.deepEqual(t.drix_mouvements.filter((m) => m.joueur_id === C).map((m) => m.drix_apres), [940, 1146, 1176, 1186]);
});
await test("réponse perdue PUIS autre match avant la reprise : ni refait, ni oublié", async () => {
  for (const quand of ["avant", "apres"]) for (const v of [10, -10, 25, -40]) {   // +10 et -10 : le même écart que le nôtre
    const t = faireBase(), tel = telephone(); let coupe = false;
    const r = reseau(t, (_i, c, o) => { if (coupe) return "avant"; if (o.method === "PATCH" && c.startsWith(`joueurs?id=eq.${C}&drix`)) { coupe = true; return quand; } return false; });
    await (await module()).demarrerFin(partie(), reglages(r, tel));
    autreMatch(t, C, v);
    const res = await (await module()).enregistrerFin(DUEL, reglages(reseau(t), tel));
    assert.equal(de(t, C).drix, 1146 + 10 + v, `${quand} ${v}`); assert.equal(t.drix_mouvements.filter((m) => m.duel_id === DUEL && m.joueur_id === C).length, 1); assert.equal(res.etat, "ok");
  }
});
await test("score impossible à expliquer : on n'écrit rien pour lui, on le dit, et le reste part", async () => {
  const t = faireBase(), tel = telephone(); let coupe = false;
  const r = reseau(t, (_i, c, o) => { if (coupe) return "avant"; if (o.method === "PATCH" && c.startsWith(`joueurs?id=eq.${C}&drix`)) { coupe = true; return "apres"; } return false; });
  await (await module()).demarrerFin(partie(), reglages(r, tel));
  de(t, C).drix = 1300;   // un vieux téléphone a changé le score sans laisser de ligne
  const res = await (await module()).enregistrerFin(DUEL, reglages(reseau(t), tel));
  assert.equal(res.etat, "echec"); assert.equal(res.drix[0], null); assert.equal(res.drix[1].apres, 987); assert.equal(de(t, C).drix, 1300); assert.equal(t.stats_joueurs[0].parties, 11); assert.equal(finsEnAttente({ stockage: tel }).length, 1);
});
await test("contesté avant la reprise : tout est rendu, rien n'est ajouté", async () => {
  const bon = await modele(), N = bon.r.appels.length;
  for (let k = 1; k <= N; k++) for (const quand of ["avant", "apres"]) {
    const t = faireBase(), tel = telephone(), r = reseau(t, (i) => (i === k ? quand : i > k && "avant"));
    await (await module()).demarrerFin(partie(), reglages(r, tel));
    if (t.duels[0].statut !== "termine") continue;
    // La contestation de l'appli : le statut, puis les DRIX rendus d'après les lignes, puis les stats.
    t.duels[0].statut = "conteste";
    const solde = {}; t.drix_mouvements.filter((m) => m.duel_id === DUEL).forEach((m) => { solde[m.joueur_id] = (solde[m.joueur_id] || 0) + m.variation; });
    Object.entries(solde).forEach(([id, v]) => { if (!v) return; const j = de(t, id), avant = j.drix; j.drix = avant - v; t.drix_mouvements.push({ id: `a${id}`, joueur_id: id, duel_id: DUEL, resultat: "annule", variation: -v, drix_avant: avant, drix_apres: avant - v, date: T + 60000 }); });
    const res = await (await module()).enregistrerFin(DUEL, reglages(reseau(t), tel, { horloge: () => T + 120000, numero: () => `rendu-${Math.random()}` }));
    assert.equal(de(t, C).drix, 1146, `${k} ${quand}`); assert.equal(de(t, D).drix, 997, `${k} ${quand}`);
    for (const id of [C, D]) assert.equal(t.drix_mouvements.filter((m) => m.duel_id === DUEL && m.joueur_id === id).reduce((s, m) => s + m.variation, 0), 0, "le solde du duel revient à zéro");
    assert.equal(res.etat, "ok"); assert.equal(res.conteste, true); assert.equal(res.drix, null);
  }
});
await test("remise à zéro des stats après le match : il va dans l'ancien compteur", async () => {
  const t = faireBase((b) => { b.joueurs[0].stats_reset_at = T + 1000; Object.assign(b.stats_joueurs[0], { parties: 0, victoires: 0, defaites: 0, parties_avant_reset: 10, victoires_avant_reset: 6, defaites_avant_reset: 4 }); });
  await (await module()).demarrerFin(partie(), reglages(reseau(t), telephone()));
  assert.deepEqual([t.stats_joueurs[0].parties, t.stats_joueurs[0].parties_avant_reset, t.stats_joueurs[0].victoires_avant_reset], [0, 11, 7]);
});
await test("bonus de bulle : un par jour contre le même adversaire, au jour du match", async () => {
  const avec = async (date) => (await modele(partie(), (b) => { b.duels.push({ id: "matin", statut: "termine", challenger_id: C, defie_id: D, bulle_xp_joueur: D, date }); })).res.bulle.etat;
  assert.equal(await avec(T - 3600000), "plafond"); assert.equal(await avec(T - JOUR), "paye"); assert.equal(await avec(T + 2 * JOUR), "paye", "un bonus reçu plus tard ne compte pas pour ce jour-là");
});
await test("numéro de ligne refusé par la base : la preuve devient « sa ligne pour ce duel »", async () => {
  const bon = await modele(partie(), (b) => { b.numerique = "drix_mouvements"; });
  assert.equal(bon.t.drix_mouvements.filter((m) => m.duel_id === DUEL).length, 2);
  for (let k = 1; k <= bon.r.appels.length; k++) {
    const t = faireBase((b) => { b.numerique = "drix_mouvements"; }), tel = telephone(), r = reseau(t, (i) => (i === k ? "apres" : i > k && "avant")), m = await module(), o = reglages(r, tel);
    await m.demarrerFin(partie(), o); r.panne = () => false; await m.enregistrerFin(DUEL, o);
    for (const id of [C, D]) assert.equal(t.drix_mouvements.filter((x) => x.duel_id === DUEL && x.joueur_id === id).length, 1, `demande ${k}`);
    assert.equal(de(t, C).drix, 1156); assert.equal(de(t, D).drix, 987);
  }
});
await test("mémoire du téléphone indisponible : le résultat part quand même", async () => {
  const bon = await modele(), t = faireBase(), tel = { lire() { throw new Error("x"); }, ecrire() { throw new Error("x"); }, effacer() { throw new Error("x"); }, cles() { throw new Error("x"); } };
  let coupe = true; const r = reseau(t, (i) => coupe && i > 5 && "avant"), m = await module(), o = reglages(r, tel);
  const e = await m.demarrerFin(partie(), o); assert.deepEqual([e.etat, e.fragile], ["echec", true], "l'écran doit pouvoir dire de laisser l'appli ouverte");
  coupe = false; assert.equal((await m.enregistrerFin(DUEL, o)).etat, "ok"); pareil(t, bon.t);
});
await test("plusieurs résultats en attente partent dans l'ordre joué", async () => {
  const t = faireBase((b) => b.duels.push({ ...b.duels[0], id: "duel-2" })), tel = telephone(), r = reseau(t, () => "avant"), m = await module(), numero = uuid();
  await m.demarrerFin(partie({ duel: { id: "duel-2" } }), reglages(r, tel, { numero, horloge: () => T + 900000 })); await m.demarrerFin(partie(), reglages(r, tel, { numero }));
  assert.deepEqual(finsEnAttente({ stockage: tel }).map((e) => e.duel.id), [DUEL, "duel-2"]);
  r.panne = () => false; await m.reprendreFins(reglages(r, tel)); assert.deepEqual(finsEnAttente({ stockage: tel }), []);
  assert.deepEqual(t.drix_mouvements.filter((x) => x.joueur_id === C).map((x) => [x.duel_id, x.drix_avant, x.drix_apres]), [["loin", 960, 940], ["autre", 1000, 1146], [DUEL, 1146, 1156], ["duel-2", 1156, 1165]]);
});
await test("reprise en silence : elle annonce une seule fois le résultat qui vient de compter, rien si un écran le montre", async () => {
  const t = faireBase(), tel = telephone(), r = reseau(t, () => "avant"), m = await module(); await m.demarrerFin(partie(), reglages(r, tel)); assert.deepEqual(await m.reprendreFins(reglages(r, tel)), [], "toujours en panne : rien à annoncer");
  const m2 = await module(); r.panne = () => false; assert.deepEqual(await m2.reprendreFins(reglages(r, tel)), [{ noms: ["Thomas", "Maéva"], scores: [1, 0] }]); assert.deepEqual(await m2.reprendreFins(reglages(r, tel)), []);
  const t3 = faireBase(), tel3 = telephone(), r3 = reseau(t3, () => "avant"), m3 = await module(); await m3.demarrerFin(partie(), reglages(r3, tel3)); m3.suivreFin(DUEL, () => {}); r3.panne = () => false; assert.deepEqual(await m3.reprendreFins(reglages(r3, tel3)), []); assert.equal(t3.duels[0].statut, "termine");
});
await test("l'écran abonné suit le résultat, sans jamais voir un chiffre non confirmé", async () => {
  const t = faireBase(), m = await module(), vus = []; m.suivreFin(DUEL, (r) => vus.push(r));
  await m.demarrerFin(partie(), reglages(reseau(t), telephone()));
  assert.equal(vus[0].etat, "envoi"); assert.equal(vus.at(-1).etat, "ok"); assert.deepEqual(vus[0].drix, [null, null]);
  for (const v of vus) for (const d of v.drix || []) if (d) assert.ok([1156, 987].includes(d.apres));
  const tard = []; m.suivreFin(DUEL, (r) => tard.push(r))(); assert.equal(tard[0].etat, "ok");
});
await test("lecture d'un duel terminé : amical, contesté, DRIX jamais écrits", async () => {
  const m = await module(), lire = (t) => m.lireResultat(DUEL, { appel: reseau(t).appel });
  const fini = (await modele()).t, vu = await lire(fini); assert.deepEqual(vu.drix.map((x) => x.apres), [1156, 987]); assert.equal(vu.gagnantIdx, 0);
  assert.equal(await lire(faireBase()), null, "pas terminé : rien à montrer");
  const c = copie(fini); c.duels[0].statut = "conteste"; assert.deepEqual([(await lire(c)).conteste, (await lire(c)).drix], [true, null]);
  const s = copie(fini); s.drix_mouvements = []; assert.deepEqual((await lire(s)).drix, [null, null], "inconnu, jamais 0");
  const a = copie(fini); a.duels[0].type = "amical"; assert.equal((await lire(a)).drix, null);
});
await test("préparer la fin ne garde ni photo ni donnée inutile", () => {
  const e = preparerFin(partie({ duel: { challenger_photo: "data:image/lourde" } }), { horloge: () => T, numero: uuid() });
  assert.ok(!JSON.stringify(e).includes("lourde")); assert.equal(e.date, T);
});
console.error = muet; console.log(`fin d'un duel : ${n} tests OK`);
