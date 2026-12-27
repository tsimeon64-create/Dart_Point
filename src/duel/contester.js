// ── CONTESTER UN RÉSULTAT, RENDRE LES DRIX D'UN DUEL ───────────────────────────
// Qui a perdu peut contester dans les 24 h (règle : preparer.js). L'administrateur se sert du même
// remboursement pour annuler un duel à la main.
import { sb } from "../base.js";
import { attendre, borner } from "../classement/ecrireDoublette.js";
import { alerter, confirmer } from "../uiConfirm";
import { bilanContestation, peutContester, resultatEcrit } from "./preparer.js";
import { egal, refus, rendreA } from "./rendre.js";

// ── CE QUI EST DÉJÀ FAIT POUR CE DUEL ─────────────────────────────────────────
// Une contestation, c'est une dizaine de demandes. Si le réseau coupe au milieu, il faut finir le reste
// sans rien refaire : l'avancement est donc rangé dans dp_conteste_<id du duel> dès que la demande part,
// et effacé quand tout est écrit. La suite repart toute seule (terminerContestations, voir reprise.js).
//   depuis : premier appui sur « Contester »    demande : elle est peut-être passée    pris : elle est passée
//   drix, stats : où en est chaque joueur
const CLE = "dp_conteste_", JOUR = 86400000, suivis = {}, annulations = {}, enCours = {};
const essayer = (f, sinon = null) => { try { return f(); } catch { return sinon; } };
// Rangé, puis disparu de la mémoire du téléphone : un autre onglet a tout fini, il ne reste rien à faire.
const lireSuivi = (id) => essayer(() => JSON.parse(localStorage.getItem(CLE + id))) || (suivis[id]?.range ? null : suivis[id]);
const neuf = (d) => ({ d, drix: {}, stats: {} });
const suivre = (d) => (suivis[d.id] = lireSuivi(d.id) || neuf(d));
// Mémoire du téléphone pleine : on continue, mais une fermeture de l'appli perdrait la suite.
const garder = (s) => {
  const cle = CLE + s.d.id; s.range = true;
  if (!essayer(() => { localStorage.setItem(cle, JSON.stringify(s)); return !!localStorage.getItem(cle); })) { s.range = false; essayer(() => localStorage.removeItem(cle)); }
};
const oublier = (id) => { delete suivis[id]; essayer(() => localStorage.removeItem(CLE + id)); };
const RYTHME = { pause: 700, delai: 12000 };
const demander = (chemin, opts, { delai } = RYTHME) => borner(sb(chemin, opts), delai);
const insister = async (f, { pause } = RYTHME) => { for (let n = 1; ; n++) { try { return await f(); } catch (x) { if (n === 3 || refus(x)) throw x; await attendre(pause * n); } } };

// Le duel ne quitte « terminé » qu'une fois : celui qui y arrive retire la victoire des statistiques.
// Rend `statut` si c'est nous, sinon l'état trouvé. Une réponse perdue suivie d'« aucune ligne changée »
// veut dire que la première demande était passée : sans cette mémoire, on croirait à un autre et les DRIX
// ne seraient jamais rendus.
const prendre = (s, statut, noter, r) => insister(async () => {
  if (s.pris) return statut;
  const perdue = s.demande;
  s.demande = true; noter();
  const l = await demander(`duels?id=eq.${s.d.id}&statut=eq.termine&select=id`, { method: "PATCH", body: JSON.stringify({ statut }) }, r)
    .catch((x) => { if (refus(x) && !perdue) { s.demande = false; noter(); } throw x; });
  let etat = statut;
  if (!l?.length) {
    if (!perdue) s.demande = false;
    etat = (await demander(`duels?id=eq.${s.d.id}&select=statut`, undefined, r))?.[0]?.statut || "introuvable";
    if (!perdue || etat !== statut) { s.demande = false; noter(); return etat === statut ? "conteste ailleurs" : etat; }
  }
  s.pris = true; noter();
  return statut;
}, r);

// ── RENDRE LES DRIX D'UN DUEL ─────────────────────────────────────────────────
// Partie « argent » de l'annulation, isolée pour que le retrait de la victoire
// dans les statistiques puisse avoir lieu même quand il n'y a aucun DRIX à rendre
// (cas d'une partie amicale).
//
// ⚠️ IDEMPOTENTE PAR CONSTRUCTION. On ne « rejoue pas les mouvements à l'envers » :
// on calcule, pour chaque joueur, le SOLDE de DRIX que ce duel lui a laissé (somme
// de tous ses mouvements portant ce duel_id, annulations comprises) et on retire
// exactement ce solde. Après un premier passage le solde vaut 0, donc un deuxième
// passage ne retire plus rien. C'est ce qui protège du double comptage quand une
// contestation ET une annulation admin tombent sur le même duel.
//
// ⚠️ replierSurLeTemps est RÉSERVÉ À L'ADMIN. Les tout premiers duels de l'appli
// n'ont pas de duel_id sur leurs mouvements ; le seul moyen de les retrouver est une
// fenêtre de temps, qui ramasse aussi les DRIX gagnés AILLEURS (comptage de finish,
// chrono, bonus admin). Côté joueur c'est inutile — on ne conteste que dans les 24 h,
// donc uniquement des duels récents, qui ont tous un duel_id — et ce serait dangereux :
// le joueur perdrait des DRIX gagnés à l'entraînement.
const rendreLesDrixDuDuel = async (d, ids, parQui, replierSurLeTemps, s, noter, r) => {
  // ⚠️ Une lecture qui ÉCHOUE ne doit pas être confondue avec « rien à rendre » :
  // sans ça, une coupure réseau annoncerait au joueur qu'il n'y avait aucun DRIX en
  // jeu alors que ses points sont toujours partis.
  let echecLecture = false;
  let mvts = await insister(() => demander(`drix_mouvements?duel_id=eq.${d.id}&select=*`, undefined, r), r)
    .catch(() => { echecLecture = true; return []; });
  if (echecLecture) return { ok:false, raison:"les DRIX de ce match n'ont pas pu être lus" };

  let orphelins = false;
  if ((mvts || []).length === 0 && replierSurLeTemps) {
    const t = new Date(d.date).getTime();
    if (!Number.isFinite(t)) return { ok:false, raison:"date du duel illisible" };
    const bruts = await sb(`drix_mouvements?joueur_id=in.(${ids.join(",")})&duel_id=is.null&date=gte.${t-60*1000}&date=lte.${t+30*60*1000}&select=*`).catch(()=>null);
    if (!bruts) return { ok:false, raison:"les anciens DRIX n'ont pas pu être lus" };
    // Filtre décisif : on ne garde que les mouvements dont l'adversaire est bien l'un
    // des deux joueurs du duel. Ceux du comptage de finish, du chrono ou d'un
    // ajustement admin portent un autre libellé et sont donc écartés.
    // startsWith et pas égalité stricte : un duel de rivalité hebdo écrit
    // « Beub ⚔️ Rivalité Hebdo » dans adversaire_pseudo (AppJoueurs.jsx:5541).
    const noms = [d.challenger_pseudo, d.defie_pseudo].filter(Boolean);
    mvts = bruts.filter(m => noms.some(n => String(m.adversaire_pseudo || "").startsWith(n)));
    orphelins = mvts.length > 0;
  }
  // aucunMouvement distingue « la base ne contient rien pour ce match » de « on a
  // trouvé les mouvements mais le remboursement a échoué » : les deux donnent une
  // liste `rendus` vide, mais ce n'est pas du tout la même chose à annoncer.
  if ((mvts || []).length === 0) return { ok:true, rendus:[], echecs:[], aucunMouvement:true, raison:"aucun mouvement DRIX trouvé pour ce match" };

  // Les mouvements trouvés par le repli n'ont pas de duel_id. On les rattache AVANT
  // d'écrire la trace : sinon, au passage suivant, la requête principale ne verrait
  // que la trace (−X) et le solde repartirait à l'envers — l'annulation rendrait le
  // duel une deuxième fois.
  // ⚠️ UN SEUL PATCH, pas une boucle : un rattachement à moitié fait laisserait des
  // mouvements orphelins que plus rien ne pourrait retrouver (la requête principale
  // ne renverrait plus 0 ligne, donc le repli ne se déclencherait plus jamais).
  if (orphelins) {
    let echecRattache = false;
    await sb(`drix_mouvements?id=in.(${mvts.map(m=>m.id).join(",")})&duel_id=is.null`, {
      method:"PATCH", prefer:"return=minimal", body:JSON.stringify({ duel_id: d.id }),
    }).catch(() => { echecRattache = true; });
    if (echecRattache) return { ok:false, raison:"les anciens mouvements n'ont pas pu être rattachés au match" };
  }

  // Chaque joueur est traité à part : une panne sur l'un ne doit pas priver l'autre de
  // son remboursement. Le solde, le score et la trace : voir rendre.js, partagé avec finDuel.js.
  const rendus = [], dejaRendus = [], echecs = [], gens = {};
  mvts.forEach(m => { gens[m.joueur_id] = m.joueur_pseudo || gens[m.joueur_id] || "?"; });
  for (const pid of Object.keys(gens)) {
    try {
      const x = await rendreA(d.id, pid, { ...r, parQui, memoire: s.drix[pid] ??= {}, noter });
      if (x.etat === "rendu") rendus.push(x); else if (x.etat === "deja") dejaRendus.push(x);
      if (x.trace === false) echecs.push(`${x.pseudo} : trace non enregistrée`);
    } catch (x) { console.error("DRIX à rendre :", x); echecs.push(`${gens[pid]} : DRIX non rendus`); }
  }
  return { ok:true, rendus, dejaRendus, echecs, orphelins, unSeul: Object.keys(gens).length === 1 };
};

// Retire le match des compteurs d'un joueur. Rend vrai s'il y avait quelque chose à retirer.
const retirerStats = (op, d, champ, pid, noter, r) => insister(async () => {
  if (op.fait) return !op.vide;
  const [l, j] = [(await demander(`stats_joueurs?joueur_id=eq.${pid}&select=*&order=id.asc&limit=1`, undefined, r))?.[0], (await demander(`joueurs?id=eq.${pid}&select=stats_reset_at`, undefined, r))?.[0]];
  // Si le joueur a remis ses stats à zéro APRÈS ce match, la victoire/défaite à
  // retirer est dans les compteurs d'avant (…_avant_reset), pas dans les courants.
  const dateDuel = typeof d.date === "number" ? d.date : new Date(d.date).getTime(), suite = Number.isFinite(dateDuel) && dateDuel < (Number(j?.stats_reset_at) || 0) ? "_avant_reset" : "";
  const champs = [`${champ}${suite}`, `parties${suite}`], fini = (vide = false) => { Object.assign(op, { fait: true, vide }); noter(); return !vide; };
  // Réponse perdue : si les compteurs ont baissé depuis notre lecture, c'était passé.
  if (op.valeurs && l && champs.every((c, i) => !op.valeurs[i] || (l[c] || 0) < op.valeurs[i])) return fini();
  if (!l || champs.every((c) => !l[c])) return fini(true);
  op.valeurs = champs.map((c) => l[c] ?? null); noter();
  const pris = await demander(`stats_joueurs?id=eq.${l.id}&${champs.map((c, i) => egal(c, op.valeurs[i])).join("&")}&select=id`, { method:"PATCH",
    body:JSON.stringify(Object.fromEntries(champs.map((c, i) => [c, Math.max(0, (op.valeurs[i] || 0) - 1)]))) }, r).catch((x) => { if (refus(x)) delete op.valeurs; throw x; });
  // Un autre match vient de finir : les compteurs ont bougé, on les relit.
  if (!pris?.length) { delete op.valeurs; throw new Error("compteurs changés entre-temps"); }
  return fini();
}, r);

// ── ANNULER UN DUEL ───────────────────────────────────────────────────────────
// Rend les DRIX aux deux joueurs ET retire la victoire des statistiques.
// Appelée à DEUX endroits : quand un joueur conteste un résultat (automatique,
// décision de Thomas du 21/08/2026) et quand l'admin annule un duel à la main.
export const annulerDrixDuDuel = async (d, { parQui = "Admin", replierSurLeTemps = false, suivi = null, ...rythme } = {}) => {
  const ids = [d?.challenger_id, d?.defie_id].filter(Boolean), r = { ...RYTHME, ...rythme };
  if (!d?.id || ids.length === 0) return { ok:false, raison:"duel incomplet" };
  const s = suivi || (annulations[d.id] ??= neuf(d)), noter = () => { if (suivi) garder(s); };   // suivi : celui de la contestation

  // Une partie amicale (invitation amicale ET mode « Jouer en ligne ») ne met AUCUN
  // DRIX en jeu : appliquerDrixDuel sort avant d'écrire quoi que ce soit. Il n'y a
  // donc rien à rendre — et surtout il ne faut pas aller chercher plus loin, sinon on
  // pioche dans les DRIX gagnés ailleurs.
  // ⚠️ On ne QUITTE PAS la fonction pour autant : une amicale compte bien dans les
  // statistiques (finaliserDuel appelle upsertStatsRow sans regarder le type), donc
  // sa victoire doit être retirée comme celle des autres.
  const sansEnjeu = d.type === "amical";
  const rendre = () => (sansEnjeu ? { ok:true, rendus:[], echecs:[] } : rendreLesDrixDuDuel(d, ids, parQui, replierSurLeTemps, s, noter, r));
  let drix = await rendre();
  // Si les DRIX n'ont pas pu être traités, on ne touche pas non plus aux stats :
  // mieux vaut un duel intact qu'un duel à moitié annulé.
  if (!drix.ok) return drix;

  // Stats : la garde est le STATUT du duel, pas le nombre de remboursements. Le duel
  // ne passe qu'une seule fois de "termine" à "conteste"/"annule_admin", donc la
  // victoire n'est retirée qu'une fois. ⚠️ C'est la BASE qui le dit, pas `d` : la liste
  // de l'administrateur peut dater d'avant une contestation.
  let statsFaites = false;
  // `s.pris` : une annulation déjà commencée ici, relancée pour finir les statistiques.
  if ((d.statut === "termine" || s.pris) && d.gagnant_id) {
    if (!suivi && !s.pris) {
      let etat = null;
      try { etat = await prendre(s, "annule_admin", noter, r); } catch { return { ok:false, raison:"la connexion a coupé avant la fin. Recommence : rien ne sera rendu deux fois" }; }
      // Un résultat qui finissait de s'enregistrer a pu écrire ses lignes après notre lecture : une fois
      // le duel fermé, on relit. Si tout est déjà rendu, rien ne bouge.
      if (etat === "annule_admin" && !sansEnjeu) {
        const suite = await rendre();
        if (!suite.ok) return suite;
        drix = { ...suite, rendus: [...drix.rendus, ...suite.rendus], orphelins: drix.orphelins || suite.orphelins };
      }
    }
    if (s.pris) {
      const perdant_id = d.gagnant_id === d.challenger_id ? d.defie_id : d.challenger_id;
      for (const [pid, champ] of [[d.gagnant_id,"victoires"],[perdant_id,"defaites"]]) {
        if (!pid) continue;
        try { if (await retirerStats(s.stats[pid] ??= {}, d, champ, pid, noter, r)) statsFaites = true; }
        catch (x) { console.error("Statistiques à corriger :", x); drix.echecs.push("statistiques pas encore corrigées"); }
      }
    }
  }
  if (!drix.echecs.length) { if (suivi) oublier(d.id); else delete annulations[d.id]; }

  return { ok:true, rendus:drix.rendus, dejaRendus:drix.dejaRendus, echecs:drix.echecs, orphelins:drix.orphelins,
           aucunMouvement:drix.aucunMouvement, unSeul:drix.unSeul, sansEnjeu, statsFaites };
};

// ── CONTESTER ─────────────────────────────────────────────────────────────────
// Le résultat s'enregistre en plusieurs fois. Contesté avant les deux lignes de DRIX, il n'y aurait rien à
// rendre, et les lignes arriveraient après. On fait donc attendre, mais une minute au plus : un vieux match,
// ou un match dont un compte a disparu, n'aura jamais ses deux lignes et doit rester contestable.
const ATTENTE = 60000;
const encoreEnRoute = async (d, s, r) => {
  if (d.type === "amical" || s.demande || s.pris) return false;
  const l = await demander(`drix_mouvements?duel_id=eq.${d.id}&resultat=in.(victoire,defaite)&select=joueur_id`, undefined, r);
  if (new Set((l || []).map((m) => String(m.joueur_id))).size >= 2) return false;
  s.attente ??= Date.now();
  return Date.now() - s.attente < ATTENTE;
};
// Un seul à la fois pour un duel : le bouton et la reprise automatique, tous onglets compris.
const seul = async (id, f) => {
  if (enCours[id]) return null;
  enCours[id] = true;
  const verrous = globalThis.navigator?.locks;
  try { return await (verrous?.request ? verrous.request(CLE + id, { ifAvailable: true }, (l) => (l ? f() : null)) : f()); } finally { delete enCours[id]; }
};
const rendreEtRetirer = (s, r) => annulerDrixDuDuel(s.d, { ...r, parQui: s.parQui, suivi: s }).catch(() => ({ ok: false, raison: "la connexion a coupé" }));

// Les DRIX sont rendus TOUT DE SUITE aux deux joueurs, et c'est définitif (choix de Thomas, 21/08/2026).
// Rend vrai quand le résultat n'est plus à proposer. Le double appui se bloque chez l'appelant (useEnvoi).
export const contesterResultat = async (d, joueur, rythme) => {
  const oui = await confirmer(`Contester ce résultat ?\n\n${resultatEcrit(d, joueur.id)}.\n\n${d.type === "amical" ? "Ce match amical ne comptera plus." : "Les DRIX de ce match seront rendus tout de suite aux deux joueurs, et il ne comptera plus."}\n\nC'est définitif : il ne pourra pas être remis.`, { danger: true, ok: "Contester" });
  if (oui !== true) return false;
  const r = { ...RYTHME, ...rythme }, s = suivre(d);
  s.depuis ??= Date.now(); s.parQui = joueur.pseudo || "Contestation";
  // L'heure du PREMIER appui compte : une attente ou une coupure ne fait pas perdre le droit de contester.
  if (!peutContester(d, joueur.id, s.depuis)) { oublier(d.id); await alerter("Trop tard\n\nUn résultat se conteste dans les 24 heures qui suivent le match."); return true; }
  const [message, fini] = await seul(d.id, async () => {
    try {
      if (await encoreEnRoute(d, s, r)) return ["Le résultat est encore en train de s'enregistrer. Réessaie dans une minute.", false];
      // Le duel change d'état AVANT le remboursement, et une seule fois : s'il n'est plus « terminé »
      // (contesté ailleurs, annulé par l'administrateur), la base ne change rien et on s'arrête là.
      if (await prendre(s, "conteste", () => garder(s), r) !== "conteste") { oublier(d.id); return ["Ce match a déjà été contesté ou annulé. Rien n'a été changé.", true]; }
    } catch {
      return [s.demande ? "La contestation n'est pas partie, ou sa réponse s'est perdue.\n\nVérifie ta connexion et touche encore «\u00a0Contester\u00a0» : rien ne comptera deux fois." : "La contestation n'est pas partie. Vérifie ta connexion et réessaie.", false];
    }
    // Pas de repli par fenêtre de temps : on ne conteste que dans les 24 h, donc des duels récents, qui portent tous un duel_id.
    return [bilanContestation(await rendreEtRetirer(s, r)), true];
  }) || ["Cette contestation est déjà en train de partir.", true];
  await alerter(message);
  return fini;
};

// Les contestations coupées en route : on finit de rendre les DRIX et de corriger les statistiques. Une
// demande dont on n'a jamais su si elle était passée n'est PAS renvoyée : seul le joueur décide de contester.
// Rend le nombre de matchs finis à l'instant. Sans réponse au bout d'une semaine, on arrête d'essayer.
export const contestationsEnAttente = () => [...new Set([...Object.keys(suivis).filter((id) => suivis[id].demande), ...essayer(() => Object.keys(localStorage), []).filter((c) => c.startsWith(CLE)).map((c) => c.slice(CLE.length))])];
export const terminerContestations = async (rythme) => {
  const r = { ...RYTHME, ...rythme };
  let faits = 0;
  for (const id of contestationsEnAttente()) {
    await seul(id, async () => {
      const s = lireSuivi(id);
      if (!s?.demande || Date.now() - s.depuis > 7 * JOUR) { oublier(id); return; }
      suivis[id] = s;
      if (!s.pris) {
        const etat = (await demander(`duels?id=eq.${id}&select=statut`, undefined, r))?.[0]?.statut;
        if (etat === "termine") return;
        if (etat !== "conteste") { oublier(id); return; }
        s.pris = true; garder(s);
      }
      const x = await rendreEtRetirer(s, r);
      if (x.ok && !x.echecs.length) faits++;
    }).catch((x) => console.error("Contestation à finir :", x));
  }
  return faits;
};
