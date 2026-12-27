// Fins de match, contestations et rivalités qui se croisent entre plusieurs téléphones. node tests/annuler-croise.test.mjs
// Défauts trouvés à la seconde relecture de la V6.3 (27/12/2026) : ils ne doivent pas revenir.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { C, D, DUEL, T, copie, faireBase, partie, reseau, unTelephone } from "./fausse-base.mjs";

// Un module neuf par téléphone, avec tout ce qu'il importe : chacun a sa mémoire.
registerHooks({ resolve: (s, c, suite) => { const v = c.parentURL?.match(/[?&]c=(\w+)/)?.[1], r = suite(s, c); return v && s.startsWith(".") && r.url.includes("/src/") && !/[?&]c=/.test(r.url) ? { ...r, url: `${r.url}?c=${v}` } : r; } });
let version = 0, heure = T, n = 0; Date.now = () => heure;
const appli = async () => { const v = `x${++version}`; const [fin, con, cre] = await Promise.all(["finDuel", "contester", "creerDuel"].map((f) => import(`../src/duel/${f}.js?c=${v}`))); return { fin, con, cre }; };
const VITE = { pause: 1, delai: 400 }, muet = console.error; console.error = () => {};
const test = async (nom, f) => { heure = T; await f(); n++; console.log("  ✓", nom); };
const drix = (t) => t.joueurs.map((j) => j.drix), solde = (t, duel, id) => t.drix_mouvements.filter((m) => m.duel_id === duel && m.joueur_id === id).reduce((s, m) => s + m.variation, 0);

await test("contester un match quand un autre, plus ancien, est arrivé en retard : les DRIX sont vraiment rendus", async () => {
  const j = (id, pseudo, d) => ({ id, pseudo, drix: d, xp: 0, photo: null, stats_reset_at: null }), P = "p-paul";
  const t = faireBase((b) => { b.joueurs = [j(C, "Thomas", 1000), j(D, "Maéva", 1000), j(P, "Paul", 1016)]; b.drix_mouvements = []; b.stats_joueurs = []; const d = b.duels[0]; b.duels = [{ ...d, id: "A" }, { ...d, id: "B", defie_id: P, defie_pseudo: "Paul" }]; });
  const tel1 = unTelephone(t), tel2 = unTelephone(t), tel3 = unTelephone(t), [a1, a2, a3] = [await appli(), await appli(), await appli()]; let coupe = true;
  heure = T - 15 * 60000; tel2.appel = reseau(t, () => (coupe ? "avant" : false)).appel;
  await tel2.sur(() => a2.fin.demarrerFin(partie({ gagnantIdx: 1, duel: { id: "B", defie_id: P, defie_pseudo: "Paul" } }), VITE));
  heure = T; await tel1.sur(() => a1.fin.demarrerFin(partie({ duel: { id: "A" } }), VITE));
  heure = T + 5 * 60000; coupe = false; await tel2.sur(() => a2.fin.reprendreFins(VITE)); const avant = drix(t);
  heure = T + 30 * 60000; const pris = solde(t, "A", C); assert.equal(pris, 16); assert.equal(solde(t, "B", C), -16, "le cas piégeux : les deux montants sont égaux");
  await tel3.sur(() => a3.con.contesterResultat(copie(t.duels[0]), { id: D, pseudo: "Maéva" }, VITE));
  assert.deepEqual(drix(t), [avant[0] - 16, 1000, avant[2]]); assert.deepEqual([solde(t, "A", C), solde(t, "A", D)], [0, 0]);
});
const autreMatch = (t) => { const j = t.joueurs[0]; t.drix_mouvements.push({ id: "autre-match", joueur_id: C, joueur_pseudo: "Thomas", adversaire_pseudo: "Paul", duel_id: "x", resultat: "victoire", variation: 12, drix_avant: j.drix, drix_apres: j.drix + 12, date: T - 60000 }); j.drix += 12; };
// Un autre match s'enregistre pile entre nos deux lectures, puis notre écriture est coupée.
const glisser = (t) => { let fait = false, coupe = false; return reseau(t, (_i, c, o) => {
  if (!fait && o.method !== "PATCH" && o.method !== "POST" && c.startsWith(`drix_mouvements?joueur_id=eq.${C}`)) { fait = true; autreMatch(t); }
  if (!coupe && o.method === "PATCH" && c.startsWith(`joueurs?id=eq.${C}`)) { coupe = true; return "avant"; } return false; }).appel; };
await test("un autre match glissé entre deux lectures ne bloque plus la fin de match", async () => {
  const t = faireBase(), tel = unTelephone(t, glisser(t)); let a = await appli(); await tel.sur(() => a.fin.demarrerFin(partie(), VITE));
  for (let k = 0; k < 6; k++) { heure += 60000; a = await appli(); await tel.sur(() => a.fin.reprendreFins(VITE)); }
  const gain = solde(t, DUEL, C); assert.ok(gain > 0); assert.deepEqual([drix(t), Object.keys(tel.memoire).filter((k) => k.startsWith("dp_fin_"))], [[1158 + gain, 997 + solde(t, DUEL, D)], []]);
});
await test("ni la contestation", async () => {
  const t = faireBase(), tel0 = unTelephone(t); let a = await appli(); await tel0.sur(() => a.fin.demarrerFin(partie(), VITE));
  const tel = unTelephone(t, glisser(t)); await tel.sur(() => a.con.contesterResultat(copie(t.duels[0]), { id: D, pseudo: "Maéva" }, VITE));
  for (let k = 0; k < 6; k++) { heure += 60000; a = await appli(); await tel.sur(() => a.con.terminerContestations(VITE)); }
  assert.deepEqual([drix(t), solde(t, DUEL, C), Object.keys(tel.memoire).filter((k) => k.startsWith("dp_conteste_"))], [[1158, 997], 0, []]);
});
for (const [nom, casse] of [["score", (c, o) => o.method === "PATCH" && c.startsWith(`joueurs?id=eq.${C}`)], ["statistiques", (c, o) => o.method === "PATCH" && c.startsWith("stats_joueurs")]]) {
  await test(`administrateur : annulation coupée (${nom}), relancée : tout est rendu une seule fois`, async () => {
    const OPT = { parQui: "Admin", replierSurLeTemps: true, ...VITE }, t = faireBase((b) => b.stats_joueurs.push({ id: 2, joueur_id: D, parties: 5, victoires: 1, defaites: 4 })), a = await appli(), depart = [drix(t), copie(t.stats_joueurs)];
    await unTelephone(t).sur(() => a.fin.demarrerFin(partie(), VITE)); let panne = true; const tel = unTelephone(t, reseau(t, (_i, c, o) => (panne && casse(c, o) ? "avant" : false)).appel);
    // L'écran, lui, relit la liste : le match y est déjà « annulé ».
    const annuler = () => tel.sur(() => a.con.annulerDrixDuDuel(copie(t.duels[0]), OPT)); let r = await annuler(); assert.ok(r.echecs.length); assert.equal(t.duels[0].statut, "annule_admin");
    panne = false; r = await annuler(); assert.deepEqual(r.echecs, []); await annuler(); assert.deepEqual([drix(t), t.stats_joueurs], depart);
  });
}
await test("administrateur : les vieux DRIX illisibles ne passent plus pour « rien à rendre »", async () => {
  const t = faireBase(), a = await appli(); await unTelephone(t).sur(() => a.fin.demarrerFin(partie(), VITE)); t.drix_mouvements.forEach((m) => { if (m.duel_id === DUEL) m.duel_id = null; });
  const r = await unTelephone(t, reseau(t, (_i, c) => (c.includes("duel_id=is.null") ? "avant" : false)).appel).sur(() => a.con.annulerDrixDuDuel(copie(t.duels[0]), { replierSurLeTemps: true, ...VITE })); assert.equal(r.ok, false); assert.equal(t.duels[0].statut, "termine");
});
await test("deux rivalités lancées au même instant : la seconde ne se joue pas après la première", async () => {
  const t = faireBase((b) => { b.duels[0].statut = "abandonne"; }), moiT = { id: C, pseudo: "Thomas" }, moiM = { id: D, pseudo: "Maéva" }, tT = unTelephone(t), tM = unTelephone(t), [aT, aM] = [await appli(), await appli()];
  const lancer = (tel, a, moi, lui) => tel.sur(async () => (await a.cre.dejaOuvert(moi.id, lui.id) ? null : (await a.cre.creerDuel({ moi, adversaire: lui, mode: "501", manches: 1, type: "rivalite" })).duel));
  const [d1, d2] = await Promise.all([lancer(tT, aT, moiT, moiM), lancer(tM, aM, moiM, moiT)]); assert.ok(d1 && d2 && d1.id !== d2.id);
  assert.ok(await tM.sur(() => aM.cre.reprendreDuel(copie(t.duels.find((x) => x.id === d2.id)))), "tant qu'aucune n'est jouée, on peut reprendre");
  await tT.sur(() => aT.fin.demarrerFin(partie({ duel: copie(d1), gagnantIdx: 0 }), VITE)); heure += 20 * 60000; const apres = drix(t);
  await assert.rejects(tM.sur(() => aM.cre.reprendreDuel(copie(t.duels.find((x) => x.id === d2.id)))), /déjà jouée/); assert.deepEqual(drix(t), apres);
});
console.error = muet; console.log(`${n} contrôles OK`);
