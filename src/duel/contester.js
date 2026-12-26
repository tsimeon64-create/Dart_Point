// ── CONTESTER UN RÉSULTAT, RENDRE LES DRIX D'UN DUEL ───────────────────────────
// Qui a perdu peut contester dans les 24 h (règle : preparer.js). L'administrateur se sert du même
// remboursement pour annuler un duel à la main.
import { sb } from "../base.js";
import { alerter, confirmer } from "../uiConfirm";
import { bilanContestation, peutContester, resultatEcrit } from "./preparer.js";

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
const rendreLesDrixDuDuel = async (d, ids, parQui, replierSurLeTemps) => {
  // ⚠️ Une lecture qui ÉCHOUE ne doit pas être confondue avec « rien à rendre » :
  // sans ça, une coupure réseau annoncerait au joueur qu'il n'y avait aucun DRIX en
  // jeu alors que ses points sont toujours partis.
  let echecLecture = false;
  let mvts = await sb(`drix_mouvements?duel_id=eq.${d.id}&select=*`)
    .catch(() => { echecLecture = true; return []; });
  if (echecLecture) return { ok:false, raison:"les DRIX de ce match n'ont pas pu être lus" };

  let orphelins = false;
  if ((mvts || []).length === 0 && replierSurLeTemps) {
    const t = new Date(d.date).getTime();
    if (!Number.isFinite(t)) return { ok:false, raison:"date du duel illisible" };
    const bruts = await sb(`drix_mouvements?joueur_id=in.(${ids.join(",")})&duel_id=is.null&date=gte.${t-60*1000}&date=lte.${t+30*60*1000}&select=*`).catch(()=>[]);
    // Filtre décisif : on ne garde que les mouvements dont l'adversaire est bien l'un
    // des deux joueurs du duel. Ceux du comptage de finish, du chrono ou d'un
    // ajustement admin portent un autre libellé et sont donc écartés.
    // startsWith et pas égalité stricte : un duel de rivalité hebdo écrit
    // « Beub ⚔️ Rivalité Hebdo » dans adversaire_pseudo (AppJoueurs.jsx:5541).
    const noms = [d.challenger_pseudo, d.defie_pseudo].filter(Boolean);
    mvts = (bruts || []).filter(m => noms.some(n => String(m.adversaire_pseudo || "").startsWith(n)));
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

  // Solde restant par joueur
  const solde = {}, pseudos = {};
  mvts.forEach(m => {
    solde[m.joueur_id] = (solde[m.joueur_id] || 0) + Number(m.variation || 0);
    if (m.joueur_pseudo) pseudos[m.joueur_id] = m.joueur_pseudo;
  });

  const rendus = [], echecs = [];
  for (const [pid, delta] of Object.entries(solde)) {
    if (!delta) continue;                       // déjà rendu pour ce joueur
    const j = await sb(`joueurs?id=eq.${pid}&select=drix,pseudo,anonymise`).catch(()=>[]).then(r=>r?.[0]);
    if (!j || j.anonymise) continue;
    const nom = j.pseudo || pseudos[pid] || "?";
    const avant = j.drix ?? 1000;
    const apres = Math.max(0, avant - delta);
    // Chaque joueur est traité à part : une panne sur l'un ne doit pas priver l'autre
    // de son remboursement, ni faire exploser toute la fonction.
    try {
      await sb(`joueurs?id=eq.${pid}`, { method:"PATCH", prefer:"return=minimal",
        body:JSON.stringify({ drix:apres }) });
    } catch { echecs.push(`${nom} : DRIX non rendus`); continue; }
    // La trace porte le duel_id : c'est elle qui ramène le solde à 0 et rend
    // l'opération rejouable sans danger. Si elle manque, le duel pourrait être
    // remboursé une deuxième fois — d'où le signalement.
    try {
      await sb("drix_mouvements", { method:"POST", prefer:"return=minimal", body:JSON.stringify({
        joueur_id: pid, joueur_pseudo: nom,
        adversaire_pseudo: `${parQui} (annulation)`,
        variation: -delta, drix_avant: avant, drix_apres: apres,
        resultat: "annule", duel_id: d.id, date: Date.now(),
      })});
    } catch { echecs.push(`${nom} : trace non enregistrée`); }
    rendus.push({ pseudo: nom, delta, avant, apres });
  }

  return { ok:true, rendus, echecs, orphelins };
};

// ── ANNULER UN DUEL ───────────────────────────────────────────────────────────
// Rend les DRIX aux deux joueurs ET retire la victoire des statistiques.
// Appelée à DEUX endroits : quand un joueur conteste un résultat (automatique,
// décision de Thomas du 21/08/2026) et quand l'admin annule un duel à la main.
export const annulerDrixDuDuel = async (d, { parQui = "Admin", replierSurLeTemps = false } = {}) => {
  const ids = [d?.challenger_id, d?.defie_id].filter(Boolean);
  if (!d?.id || ids.length === 0) return { ok:false, raison:"duel incomplet" };

  // Une partie amicale (invitation amicale ET mode « Jouer en ligne ») ne met AUCUN
  // DRIX en jeu : appliquerDrixDuel sort avant d'écrire quoi que ce soit. Il n'y a
  // donc rien à rendre — et surtout il ne faut pas aller chercher plus loin, sinon on
  // pioche dans les DRIX gagnés ailleurs.
  // ⚠️ On ne QUITTE PAS la fonction pour autant : une amicale compte bien dans les
  // statistiques (finaliserDuel appelle upsertStatsRow sans regarder le type), donc
  // sa victoire doit être retirée comme celle des autres.
  const sansEnjeu = d.type === "amical";
  const drix = sansEnjeu
    ? { ok:true, rendus:[], echecs:[] }
    : await rendreLesDrixDuDuel(d, ids, parQui, replierSurLeTemps);
  // Si les DRIX n'ont pas pu être traités, on ne touche pas non plus aux stats :
  // mieux vaut un duel intact qu'un duel à moitié annulé.
  if (!drix.ok) return drix;

  // Stats : la garde est le STATUT du duel, pas le nombre de remboursements. Le duel
  // ne passe qu'une seule fois de "termine" à "conteste"/"annule_admin", donc la
  // victoire n'est retirée qu'une fois.
  let statsFaites = false;
  if (d.statut === "termine" && d.gagnant_id) {
    const perdant_id = d.gagnant_id === d.challenger_id ? d.defie_id : d.challenger_id;
    for (const [pid, champ] of [[d.gagnant_id,"victoires"],[perdant_id,"defaites"]]) {
      if (!pid) continue;
      const s = await sb(`stats_joueurs?joueur_id=eq.${pid}&select=*`).catch(()=>[]).then(r=>r?.[0]);
      if (!s) continue;
      // Si le joueur a remis ses stats à zéro APRÈS ce match, la victoire/défaite à
      // retirer est dans les compteurs d'avant (…_avant_reset), pas dans les courants.
      const reset = await sb(`joueurs?id=eq.${pid}&select=stats_reset_at`).then(r => Number(r?.[0]?.stats_reset_at) || 0).catch(() => 0);
      const dateDuel = typeof d.date === "number" ? d.date : new Date(d.date).getTime();
      const avantReset = reset > 0 && Number.isFinite(dateDuel) && dateDuel < reset;
      const cChamp = avantReset ? `${champ}_avant_reset` : champ;
      const cParties = avantReset ? "parties_avant_reset" : "parties";
      await sb(`stats_joueurs?joueur_id=eq.${pid}`, { method:"PATCH", prefer:"return=minimal", body:JSON.stringify({
        [cChamp]: Math.max(0,(s[cChamp]||0)-1), [cParties]: Math.max(0,(s[cParties]||0)-1),
      })}).catch(()=>{});
      statsFaites = true;
    }
  }

  return { ok:true, rendus:drix.rendus, echecs:drix.echecs, orphelins:drix.orphelins,
           aucunMouvement:drix.aucunMouvement, sansEnjeu, statsFaites };
};

// Les DRIX sont rendus TOUT DE SUITE aux deux joueurs, et c'est définitif (choix de Thomas, 21/08/2026).
// Rend vrai quand le résultat n'est plus à proposer. Le double appui se bloque chez l'appelant (useEnvoi).
export const contesterResultat = async (d, joueur) => {
  const oui = await confirmer(`Contester ce résultat ?\n\n${resultatEcrit(d, joueur.id)}.\n\n${d.type === "amical" ? "Ce match amical ne comptera plus." : "Les DRIX de ce match seront rendus tout de suite aux deux joueurs, et il ne comptera plus."}\n\nC'est définitif : il ne pourra pas être remis.`, { danger: true, ok: "Contester" });
  if (oui !== true) return false;
  if (!peutContester(d, joueur.id)) { await alerter("Trop tard\n\nUn résultat se conteste dans les 24 heures qui suivent le match."); return true; }
  try {
    // Le duel change d'état AVANT le remboursement, et une seule fois : s'il n'est plus « terminé »
    // (contesté ailleurs, annulé par l'administrateur), la base ne change rien et on s'arrête là.
    const l = await sb(`duels?id=eq.${d.id}&statut=eq.termine`, { method: "PATCH", body: JSON.stringify({ statut: "conteste" }) });
    if (!l?.length) { await alerter("Ce match a déjà été contesté ou annulé. Rien n'a été changé."); return true; }
  } catch { await alerter("La contestation n'est pas partie. Vérifie ta connexion et réessaie."); return false; }
  // Pas de repli par fenêtre de temps : on ne conteste que dans les 24 h, donc des duels récents, qui portent tous un duel_id.
  const r = await annulerDrixDuDuel(d, { parQui: joueur.pseudo || "Contestation", replierSurLeTemps: false }).catch(() => ({ ok: false, raison: "la connexion a coupé" }));
  await alerter(bilanContestation(r));
  return true;
};
