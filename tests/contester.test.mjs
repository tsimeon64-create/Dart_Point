// Contester un résultat : les DRIX rendus une fois, jamais deux, jamais perdus. node tests/contester.test.mjs
// Le principe : quel que soit l'ordre des demandes ou l'endroit de la coupure, la base doit revenir à son
// départ (scores, soldes du duel, statistiques), et le message dire ce qui s'est vraiment passé.
import assert from "node:assert/strict";
import { C, D, DUEL, JOUR, T, copie, de, entrelacer, faireBase, hasard, lignesDe, partie, reglages, reseau, unTelephone, uuid } from "./fausse-base.mjs";
import { dejaRendu, rendreA } from "../src/duel/rendre.js";

let version = 0;
const fin = () => import(`../src/duel/finDuel.js?c=${++version}`), contester = () => import(`../src/duel/contester.js?c=${++version}`);   // un module neuf = l'appli rechargée
let n = 0; const test = async (nom, f) => { heure = T + 60000; await f(); n++; console.log("  ✓", nom); };
const muet = console.error; console.error = () => {};
let heure = T; Date.now = () => heure;
const TIRAGES = Number(process.env.TIRAGES) || 25;   // TIRAGES=400 node tests/contester.test.mjs pour fouiller plus loin
const VITE = { pause: 1, delai: 400 }, perdant = { id: D, pseudo: "Maéva" };
const chacunSaLigne = (b) => b.stats_joueurs.push({ id: 2, joueur_id: D, parties: 6, victoires: 1, defaites: 5 });

// Un match fini et enregistré par l'appli elle-même.
const finie = async (p = partie(), retouche) => {
  const t = faireBase((b) => { chacunSaLigne(b); b.duels[0].type = p.duel.type; retouche?.(b); }), depart = copie(t);
  const res = await (await fin()).demarrerFin(p, reglages(reseau(t), unTelephone(t).stockage)); assert.equal(res.etat, "ok");
  return { t, depart };
};
const ligneDuel = (t) => copie(t.duels[0]), solde = (t, id) => lignesDe(t, id).reduce((s, m) => s + m.variation, 0);
const stats = (t) => t.stats_joueurs.map((s) => [s.joueur_id, s.parties, s.victoires, s.defaites]);
const revenu = (t, depart, quoi) => {
  for (const id of [C, D]) { assert.equal(de(t, id).drix, de(depart, id).drix, `${quoi} : score de ${id}`); assert.equal(solde(t, id), 0, `${quoi} : solde de ${id}`); assert.ok(lignesDe(t, id).filter((m) => m.resultat === "annule").length <= 1, `${quoi} : une seule trace`); }
  assert.deepEqual(stats(t), stats(depart), `${quoi} : statistiques`);
};
// Ce que le message annonce doit être ce que la base contient.
const vrai = (t, message, quoi) => {
  if (/Les DRIX ont été rendus/.test(message)) for (const id of [C, D]) { const j = de(t, id), l = message.split("\n").find((x) => x.startsWith(`• ${j.pseudo} : `) && /soit/.test(x)); if (l) assert.equal(Number(l.match(/soit ([\d\s]+) DRIX/)[1].replace(/\s/g, "")), j.drix, `${quoi} : ${l}`); }
  if (/Rien n'a été changé|encore en train|n'est pas partie\. /.test(message)) assert.ok(!/rendus/.test(message), quoi);
};

await test("contester un match fini : DRIX rendus aux deux, statistiques corrigées, bon message", async () => {
  for (const [type, p] of [["drix", partie()], ["rivalite", partie({ duel: { type: "rivalite" } })], ["amical", partie({ duel: { type: "amical" } })]]) {
    const { t, depart } = await finie(p), tel = unTelephone(t), m = await contester();
    assert.equal(await tel.sur(() => m.contesterResultat(ligneDuel(t), perdant, VITE)), true); assert.equal(t.duels[0].statut, "conteste"); revenu(t, depart, type); vrai(t, tel.messages[0], type);
    assert.match(tel.messages[0], type === "amical" ? /aucun DRIX n'était en jeu[^]*retiré de vos statistiques/ : /Les DRIX ont été rendus[^]*Thomas : −/); assert.ok(!/souci/.test(tel.messages[0])); assert.deepEqual(Object.keys(tel.memoire), [], "rien ne traîne sur le téléphone");
  }
});
await test("réponse perdue à CHAQUE demande de la contestation, puis second essai : tout est rendu, une fois", async () => {
  const { t: modele } = await finie(), compteur = reseau(copie(modele)), tel0 = unTelephone(copie(modele), compteur.appel);
  await tel0.sur(async () => (await contester()).contesterResultat(ligneDuel(modele), perdant, VITE)); const N = compteur.appels.length; assert.ok(N >= 15);
  for (let k = 1; k <= N; k++) for (const quand of ["avant", "apres"]) for (const suite of ["passagère", "définitive", "appli fermée"]) {
    const { t, depart } = await finie(), quoi = `demande ${k} ${quand}, coupure ${suite}`; let vu = false;
    const r = reseau(t, (i) => { if (i < k) return false; if (i > k) return suite === "passagère" ? false : "avant"; vu = true; if (suite === "appli fermée") tel.fige = true; return quand; });
    const tel = unTelephone(t, r.appel), m = await contester(), d = ligneDuel(t); await tel.sur(() => m.contesterResultat(d, perdant, VITE)); assert.ok(vu, quoi); vrai(t, tel.messages[0], quoi);
    r.panne = () => false; tel.fige = false;
    if (suite === "appli fermée") {   // la mémoire du téléphone est restée telle qu'au moment de la coupure
      const m2 = await contester(); await tel.sur(() => m2.terminerContestations(VITE));
      if (t.duels[0].statut === "termine") await tel.sur(() => m2.contesterResultat(d, perdant, VITE));   // jamais partie : c'est au joueur de redemander
    } else await tel.sur(() => m.contesterResultat(d, perdant, VITE));
    assert.equal(t.duels[0].statut, "conteste", quoi); revenu(t, depart, quoi); vrai(t, tel.messages.at(-1), quoi); assert.deepEqual(Object.keys(tel.memoire), [], quoi);
  }
});
await test("la reprise automatique finit seule, et ne conteste jamais à la place du joueur", async () => {
  const { t, depart } = await finie(), r = reseau(t, (_i, c, o) => (o.method === "PATCH" && c.startsWith("duels") ? "apres" : _i > 1 && "avant")), tel = unTelephone(t, r.appel), m = await contester(), d = ligneDuel(t);
  assert.equal(await tel.sur(() => m.contesterResultat(d, perdant, VITE)), false); assert.match(tel.messages[0], /ou sa réponse s'est perdue/); r.panne = () => false;
  assert.equal(await tel.sur(() => m.terminerContestations(VITE)), 1); revenu(t, depart, "reprise"); assert.equal(await tel.sur(() => m.terminerContestations(VITE)), 0);
  const { t: t2 } = await finie(), r2 = reseau(t2, () => "avant"), tel2 = unTelephone(t2, r2.appel); r2.panne = (_i, c, o) => o.method === "PATCH" && "avant";
  await tel2.sur(() => m.contesterResultat(ligneDuel(t2), perdant, VITE)); r2.panne = () => false; assert.equal(await tel2.sur(() => m.terminerContestations(VITE)), 0); assert.equal(t2.duels[0].statut, "termine");
});
await test("mémoire du téléphone pleine : la contestation part et se finit quand même", async () => {
  for (const refus of ["pleine", "fige"]) {   // elle refuse, ou elle accepte sans rien garder (navigation privée)
    const { t, depart } = await finie(); let coupe = false; const r = reseau(t, (_i, c, o) => { if (coupe) return "avant"; if (o.method === "PATCH" && c.startsWith("joueurs")) { coupe = true; return "apres"; } return false; });
    const tel = unTelephone(t, r.appel), m = await contester(); tel[refus] = true; await tel.sur(() => m.contesterResultat(ligneDuel(t), perdant, VITE)); assert.match(tel.messages[0], /réessaiera toute seule/);
    r.panne = () => false; await tel.sur(() => m.terminerContestations(VITE)); revenu(t, depart, refus);
  }
});

await test("réglages changés sur l'autre téléphone pendant le match : on rend les DRIX du match JOUÉ", async () => {
  for (const [joue, change] of [["drix", { type: "amical" }], ["amical", { type: "drix" }], ["drix", { mode: "Cricket", manches: 1 }], ["rivalite", { type: "amical" }]]) {
    // `finie` part d'un duel du type joué : on le change juste après, comme l'autre téléphone, avant la fin.
    const p = partie({ duel: { type: joue } }), { t, depart } = await finie(p, (b) => Object.assign(b.duels[0], change)), tel = unTelephone(t), d = ligneDuel(t); assert.deepEqual([d.type, d.mode, d.manches], [joue, "501", 1]);
    await tel.sur(async () => (await contester()).contesterResultat(d, perdant, VITE)); revenu(t, depart, `${joue} ${JSON.stringify(change)}`); assert.match(tel.messages[0], joue === "amical" ? /aucun DRIX n'était en jeu/ : /Les DRIX ont été rendus/);
  }
});

// ── Le match n'a pas fini de s'enregistrer ──
const scenarios = { classé: partie(), rivalité: partie({ duel: { type: "rivalite" } }), amical: partie({ duel: { type: "amical" } }), "gagné par le défié": partie({ gagnantIdx: 1 }) };
for (const [nom, p] of Object.entries(scenarios)) await test(`${nom} : contestation glissée avant CHAQUE demande de la fin du match, tôt ou une minute plus tard`, async () => {
  const qui = p.gagnantIdx ? { id: C, pseudo: "Thomas" } : perdant;
  const vide = faireBase((b) => { chacunSaLigne(b); b.duels[0].type = p.duel.type; }); const c0 = reseau(vide); await (await fin()).demarrerFin(p, reglages(c0, unTelephone(vide).stockage)); const N = c0.appels.length;
  let refusees = 0, acceptees = 0;
  for (let k = 2; k <= N; k++) for (const insiste of [false, true]) {
    const t = faireBase((b) => { chacunSaLigne(b); b.duels[0].type = p.duel.type; }), depart = copie(t), tel = unTelephone(t), m = await contester(), quoi = `avant la demande ${k}${insiste ? ", une minute plus tard" : ""}`;
    const appuyer = () => tel.sur(() => m.contesterResultat(ligneDuel(t), qui, VITE));
    const r = reseau(t, async (i) => { if (i !== k || t.duels[0].statut !== "termine") return false; if (!await appuyer() && insiste) { heure += 61000; await appuyer(); } return false; });
    const res = await (await fin()).demarrerFin(p, reglages(r, unTelephone(t).stockage)); tel.messages.forEach((x) => vrai(t, x, quoi));
    if (t.duels[0].statut === "termine") { refusees++; assert.match(tel.messages[0], /encore en train de s'enregistrer/, quoi); assert.equal(res.conteste, false); assert.equal(await appuyer(), true); }
    else { acceptees++; if (p.duel.type !== "amical") assert.equal(res.conteste || !!lignesDe(t, C).length, true); }
    assert.equal(t.duels[0].statut, "conteste", quoi); revenu(t, depart, quoi); assert.equal(res.etat, "ok", quoi); heure = T + 60000;
  }
  if (p.duel.type !== "amical") assert.ok(refusees > 0); assert.ok(acceptees > 0);
});
await test("un match sans ses deux lignes reste contestable : vieux match, compte supprimé, match à 0 DRIX, plancher", async () => {
  const essai = async (nom, retouche, attendu) => {
    const { t, depart } = await finie(partie(), nom === "plancher" ? (b) => { b.joueurs[1].drix = 105; } : undefined); retouche(t); const tel = unTelephone(t), m = await contester(), d = ligneDuel(t);
    let fait = await tel.sur(() => m.contesterResultat(d, perdant, VITE));
    if (!fait) { assert.match(tel.messages.at(-1), /encore en train/); assert.equal(t.duels[0].statut, "termine"); heure += 61000; fait = await tel.sur(() => m.contesterResultat(d, perdant, VITE)); }
    assert.equal(fait, true, nom); assert.equal(t.duels[0].statut, "conteste", nom); assert.match(tel.messages.at(-1), attendu, nom); heure = T + 60000; return { t, depart };
  };
  await essai("aucune ligne", (t) => { t.drix_mouvements = t.drix_mouvements.filter((x) => x.duel_id !== DUEL); }, /Aucun mouvement de DRIX/);
  const a = await essai("une seule ligne", (t) => { t.drix_mouvements = t.drix_mouvements.filter((x) => x.duel_id !== DUEL || x.joueur_id !== D); }, /Thomas : −10[^]*Aucun mouvement de DRIX n'a été retrouvé pour l'autre joueur/); assert.equal(de(a.t, C).drix, 1146);
  const z = await essai("lignes à zéro", (t) => { t.drix_mouvements.filter((x) => x.duel_id === DUEL).forEach((x) => { de(t, x.joueur_id).drix = x.drix_avant; Object.assign(x, { variation: 0, drix_apres: x.drix_avant }); }); }, /Match contesté/); assert.equal(de(z.t, D).drix, 997);
  const p = await essai("plancher", () => {}, /Maéva : \+\d, soit 105 DRIX/); revenu(p.t, p.depart, "plancher");
  const { t } = await finie(); heure = T + JOUR - 30000; const tel = unTelephone(t), m = await contester(), d = ligneDuel(t); t.drix_mouvements = t.drix_mouvements.filter((x) => x.duel_id !== DUEL);
  assert.equal(await tel.sur(() => m.contesterResultat(d, perdant, VITE)), false); heure += 61000; assert.equal(await tel.sur(() => m.contesterResultat(d, perdant, VITE)), true); assert.equal(t.duels[0].statut, "conteste", "demandé à temps : l'attente ne fait pas perdre le droit");
  const { t: t2 } = await finie(); heure = T + JOUR + 1; const tel2 = unTelephone(t2); assert.equal(await tel2.sur(async () => (await contester()).contesterResultat(ligneDuel(t2), perdant, VITE)), true); assert.match(tel2.messages[0], /Trop tard/); assert.equal(t2.duels[0].statut, "termine");
});

// ── Plusieurs téléphones au même instant ──
const annulerAdmin = async (t, tel, d) => {   // ce que fait App.jsx
  const m = await contester(), r = await m.annulerDrixDuDuel(d, { parQui: "Admin", replierSurLeTemps: true, ...VITE }); assert.equal(r.ok, true, r.raison);
  await tel.appel(`duels?id=eq.${DUEL}`, { method: "PATCH", prefer: "return=minimal", body: JSON.stringify({ statut: "annule_admin" }) }); return r;
};
const melanges = { "deux téléphones contestent": 2, "contestation et administrateur": 1, "deux téléphones et l'administrateur": 3 };
for (const [nom, combien] of Object.entries(melanges)) await test(`${nom} au même instant : ${TIRAGES} ordres tirés au sort`, async () => {
  for (let g = 1; g <= TIRAGES; g++) {
    const { t, depart } = await finie(), alea = hasard(g), d = ligneDuel(t), tels = [], quoi = `tirage ${g}`;
    const conteste = async () => { const tel = unTelephone(t), m = await contester(); tels.push(tel); return [tel, () => m.contesterResultat(copie(d), perdant, VITE)]; };
    const acteurs = [await conteste()]; if (combien >= 2) acteurs.push(await conteste()); if (combien !== 2) { const a = unTelephone(t); acteurs.push([a, () => annulerAdmin(t, a, copie(d))]); }
    await entrelacer(alea, acteurs); revenu(t, depart, quoi); assert.ok(["conteste", "annule_admin"].includes(t.duels[0].statut)); tels.forEach((x) => vrai(t, x.messages[0], quoi));
  }
});
await test(`le match finit de s'enregistrer pendant qu'on conteste et que l'administrateur annule : ${TIRAGES} ordres`, async () => {
  let croises = 0;
  for (let g = 1; g <= TIRAGES; g++) {
    const t = faireBase(chacunSaLigne), depart = copie(t), alea = hasard(g), qui = unTelephone(t), autre = unTelephone(t), a = unTelephone(t), m = await contester(), f = await fin(), quoi = `tirage ${g}`; let res;
    const d = { ...ligneDuel(t), statut: "termine", gagnant_id: C, date: T, valide_challenger: true, valide_defie: false };
    const ferme = async () => { while (t.duels[0].statut === "accepte") await new Promise((ok) => setTimeout(ok, 1)); };
    const acteurs = [[qui, async () => { res = await f.demarrerFin(partie(), { ...reglages({ appel: (c, o) => qui.appel(c, o) }, qui.stockage), horloge: () => T }); }],
      ...(g % 3 ? [[autre, async () => { await ferme(); if (!await m.contesterResultat(copie(d), perdant, VITE)) { heure += 61000; await m.contesterResultat(copie(d), perdant, VITE); } }]] : [])];
    if (g % 3 !== 1) acteurs.push([a, async () => { await ferme(); await annulerAdmin(t, a, copie(d)); }]);
    await entrelacer(alea, acteurs); heure = T + 60000; if (t.duels[0].statut === "termine") await autre.sur(() => m.contesterResultat(ligneDuel(t), perdant, VITE)); else croises++;
    revenu(t, depart, quoi); assert.equal(res.etat, "ok", quoi); autre.messages.forEach((x) => vrai(t, x, quoi));
  }
  assert.ok(croises > TIRAGES / 4, String(croises));
});
await test("un autre match du même joueur finit au même instant : aucun des deux n'est écrasé", async () => {
  for (let g = 1; g <= TIRAGES; g++) {
    const { t, depart } = await finie(partie(), (b) => b.duels.push({ ...b.duels[0], id: "duel-2" })), alea = hasard(g), a = unTelephone(t), b = unTelephone(t), m = await contester(), f = await fin(), numero = uuid();
    await entrelacer(alea, [[a, () => m.contesterResultat(ligneDuel(t), perdant, VITE)], [b, () => f.demarrerFin(partie({ duel: { id: "duel-2" } }), { ...reglages({ appel: (c, o) => b.appel(c, o) }, b.stockage), horloge: () => T + 50000, numero: () => `deux-${numero()}` })]]);
    for (const id of [C, D]) { const autre = t.drix_mouvements.find((x) => x.duel_id === "duel-2" && x.joueur_id === id); assert.equal(de(t, id).drix, de(depart, id).drix + autre.variation, `tirage ${g}`); assert.equal(solde(t, id), 0); }
    assert.deepEqual(stats(t).map((s) => s[1]), [11, 7], `tirage ${g}`);
  }
});

// ── L'administrateur ──
await test("l'administrateur annule : une seule fois, même deux fois de suite ou après une contestation", async () => {
  const { t, depart } = await finie(), d = ligneDuel(t), a = unTelephone(t);
  const un = await a.sur(() => annulerAdmin(t, a, d)); assert.deepEqual([un.rendus.length, un.statsFaites, un.echecs], [2, true, []]); revenu(t, depart, "une fois");
  const deux = await a.sur(() => annulerAdmin(t, a, d)); assert.deepEqual([deux.rendus.length, deux.statsFaites], [0, false], "la liste de l'administrateur était périmée"); revenu(t, depart, "deux fois");
  const { t: t2, depart: dep2 } = await finie(), d2 = ligneDuel(t2), tel = unTelephone(t2), a2 = unTelephone(t2); await tel.sur(async () => (await contester()).contesterResultat(d2, perdant, VITE)); const r = await a2.sur(() => annulerAdmin(t2, a2, d2)); assert.deepEqual([r.rendus.length, r.statsFaites], [0, false]); revenu(t2, dep2, "après contestation");
  // Contesté avant que l'appli rende les DRIX toute seule : l'annulation les rend, sans toucher aux statistiques.
  const { t: t3 } = await finie(); t3.duels[0].statut = "conteste"; const a3 = unTelephone(t3), r3 = await a3.sur(() => annulerAdmin(t3, a3, ligneDuel(t3))); assert.deepEqual([r3.rendus.length, r3.statsFaites, de(t3, C).drix], [2, false, 1146]);
});
await test("les tout premiers duels, sans numéro sur leurs lignes : retrouvés par l'heure, une seule fois", async () => {
  const { t, depart } = await finie(partie(), (b) => b.drix_mouvements.push({ id: "finish", joueur_id: C, duel_id: null, resultat: "victoire", variation: 5, drix_avant: 1141, drix_apres: 1146, adversaire_pseudo: "Finish Speedrun", date: T - 30000 }));
  t.drix_mouvements.filter((m) => m.duel_id === DUEL).forEach((m) => { m.duel_id = null; }); const a = unTelephone(t), d = ligneDuel(t);
  const r = await a.sur(() => annulerAdmin(t, a, d)); assert.deepEqual([r.orphelins, r.rendus.length], [true, 2]); revenu(t, depart, "sans numéro"); await a.sur(() => annulerAdmin(t, a, d)); revenu(t, depart, "deux fois");
});

// ── La preuve ──
await test("a-t-on déjà rendu ? la preuve par l'historique, jamais au hasard", () => {
  const L = { id: "l", date: 10, drix_avant: 1000, drix_apres: 1016 }, q = (actuel, ...autres) => dejaRendu({ actuel, solde: 16, ligne: L, lignes: [L, ...autres.map(([a, b], i) => ({ id: `x${i}`, date: 20, drix_avant: a, drix_apres: b }))] });
  assert.equal(q(1016), false); assert.deepEqual(q(1000), [1016, 1000]); assert.equal(q(1040, [1016, 1040]), false); assert.deepEqual(q(1024, [1016, 1040]), [1040, 1024], "rendu après un autre match");
  assert.deepEqual(q(1024, [1000, 1024]), [1016, 1000], "rendu avant un autre match"); assert.equal(q(1016, [990, 1000]), false, "résultat envoyé en retard : l'autre match était passé avant"); assert.deepEqual(q(1000, [990, 1000]), [1016, 1000]);
  assert.equal(q(1234), null, "score inexpliqué"); assert.equal(dejaRendu({ actuel: 1016, solde: 16, ligne: L, lignes: [] }), null);
});
await test("rendu par un autre téléphone qui s'est éteint avant d'écrire sa trace : on écrit la trace, pas le score", async () => {
  const { t, depart } = await finie(), r = reseau(t); de(t, C).drix = 1146; const x = await rendreA(DUEL, C, { appel: r.appel, parQui: "Essai", ...VITE }); assert.equal(x.etat, "deja"); assert.equal(de(t, C).drix, 1146); assert.equal(solde(t, C), 0);
  assert.ok(!r.appels.some((a) => a.startsWith("PATCH"))); assert.deepEqual([de(depart, C).drix, (await rendreA(DUEL, C, { appel: r.appel, parQui: "Essai", ...VITE })).etat], [1146, "deja"]);
});
await test("deux téléphones rendent ensemble, le premier met du temps à écrire sa trace : la base refuse la seconde", async () => {
  const { t, depart } = await finie(); let laisser; const attendre = new Promise((ok) => { laisser = ok; }), lent = reseau(t, async (_i, _c, o) => { if (o.method === "POST") await attendre; return false; }), rapide = reseau(t);
  const un = rendreA(DUEL, C, { appel: lent.appel, parQui: "Lent", pause: 1, delai: 60000 }); while (de(t, C).drix !== 1146) await new Promise((ok) => setTimeout(ok, 1));
  const deux = await rendreA(DUEL, C, { appel: rapide.appel, parQui: "Rapide", ...VITE }); laisser();
  assert.deepEqual([(await un).etat, deux.etat, de(t, C).drix, de(depart, C).drix, lignesDe(t, C).filter((m) => m.resultat === "annule").length], ["rendu", "deja", 1146, 1146, 1]);
});
await test("numéro de trace refusé par la base : une seule trace quand même, même si la réponse se perd", async () => {
  for (const perdre of [false, true]) { const { t, depart } = await finie(partie(), (b) => { b.numerique = "drix_mouvements"; }); let vu = false; const tel = unTelephone(t, reseau(t, (_i, c, o) => { if (!perdre || vu || o.method !== "POST" || JSON.parse(o.body).id) return false; vu = true; return "apres"; }).appel); await tel.sur(async () => (await contester()).contesterResultat(ligneDuel(t), perdant, VITE)); revenu(t, depart, `perdue : ${perdre}`); }
});
console.error = muet; console.log(`contester : ${n} tests OK`);
