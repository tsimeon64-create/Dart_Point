// ── FIN D'UN DUEL : LE RÉSULTAT ÉCRIT UNE SEULE FOIS, MÊME APRÈS UNE COUPURE ────
// Fichier PUR, sans React, réseau et mémoire du téléphone injectés : node tests/fin-duel.test.mjs
//
// Une fin de duel, c'est une dizaine d'écritures (le duel, deux scores, deux lignes d'historique, les
// statistiques, l'XP, le bonus de bulle, la carte du Comptoir). Si le réseau tombe au milieu, tout
// refaire compterait deux fois, ne rien refaire en perdrait la moitié. D'où trois règles :
//   1. L'avancement est rangé dans dp_fin_<id du duel> AVANT chaque écriture, et retiré seulement quand
//      tout est écrit. La reprise repart de là : au retour sur le duel, au démarrage, au retour du réseau.
//   2. Rien n'est écrit « à l'aveugle » : une valeur ne change que si elle vaut encore ce qu'on a lu, et
//      une ligne porte un numéro choisi ici, donc refusé par la base la seconde fois.
//   3. Quand la réponse s'est perdue, on cherche la PREUVE avant de décider (voir « doute » plus bas).
// Aucune de ces écritures ne demande de session : le résultat appartient au duel, pas au compte ouvert
// sur le téléphone. Il part donc aussi après un changement de compte.
import { sb } from "../base.js";
import { XP_BULLE, bonusDejaVerseCeJour, debutDuJour } from "../bulleXp.js";
import { aLaSuite, attendre, borner, identifiant } from "../classement/ecrireDoublette.js";
import { calculerStatsMatch, statsParManche } from "../statsMatch.js";
import { PLANCHER_DRIX, calculerXP, sansHomonymes, variationsDuel } from "./calculs.js";

const CLE = "dp_fin_", VERROU = "dp_verrou_fin_";
const CLOS = ["termine", "conteste", "annule_admin"];
const VUES = 30;   // lignes d'historique relues pour savoir si un score est passé
const DEUX = [0, 1];

// ── La mémoire du téléphone ────────────────────────────────────────────────────
const telephone = { lire: (c) => localStorage.getItem(c), ecrire: (c, v) => localStorage.setItem(c, v), effacer: (c) => localStorage.removeItem(c), cles: () => Object.keys(localStorage) };
const essayer = (f, sinon = null) => { try { return f(); } catch { return sinon; } };
// Navigation privée, mémoire pleine : le résultat part quand même, mais ne survivra pas à une fermeture.
const enMemoire = {};
const garder = (e, stockage) => {
  if (essayer(() => { stockage.ecrire(CLE + e.duel.id, JSON.stringify(e)); return true; })) delete enMemoire[e.duel.id];
  else { enMemoire[e.duel.id] = e; essayer(() => stockage.effacer(CLE + e.duel.id)); }
};
const oublier = (id, stockage) => { delete enMemoire[id]; essayer(() => stockage.effacer(CLE + id)); };
export const lireFin = (duelId, { stockage = telephone } = {}) => {
  const e = enMemoire[duelId] || essayer(() => JSON.parse(stockage.lire(CLE + duelId)));
  return e?.v === 1 && e.duel?.id ? e : null;
};
// Les résultats pas encore tout à fait partis, du plus vieux au plus récent.
export const finsEnAttente = ({ stockage = telephone } = {}) => {
  const ids = [...Object.keys(enMemoire), ...essayer(() => stockage.cles(), []).filter((c) => c.startsWith(CLE)).map((c) => c.slice(CLE.length))];
  return [...new Set(ids)].map((id) => lireFin(id, { stockage })).filter(Boolean).sort((a, b) => a.date - b.date);
};

// ── Ce qu'on range : tout ce qu'il faut pour finir le travail sans l'écran ──────
// Indice 0 = le challenger, 1 = le défié, comme dans la base. Le vainqueur est un INDICE, jamais un nom.
export const preparerFin = ({ duel, gagnantIdx, scores, moyennes, manches = [], joueurs = [], premierALaBulle = 0 }, { horloge = Date.now, numero = identifiant } = {}) => {
  const ids = [duel.challenger_id, duel.defie_id], noms = [duel.challenger_pseudo, duel.defie_pseudo];
  const gens = DEUX.map((i) => { const j = joueurs[i] || {}; return { nom: j.nom ?? noms[i], manchesGagnees: j.manchesGagnees ?? scores[i], tours: j.tours || [], busts: j.busts || 0, flechettes: j.flechettes || 0, totalPoints: j.totalPoints || 0 }; });
  const net = sansHomonymes(gens, manches, gagnantIdx);
  const xp = calculerXP(net.joueurs, net.manches, { challenger_id: 0, defie_id: 1, gagnant_id: gagnantIdx }, moyennes);
  return {
    v: 1, date: horloge(), gagnantIdx, scores, moyennes, manches, joueurs: gens, premierALaBulle,
    duel: { id: duel.id, type: duel.type || "drix", mode: duel.mode || "501", manches: duel.manches || 1, ids, noms },
    ferme: false, annule: false, sansDrix: false, sansNumero: false,
    drix: DEUX.map((i) => ({ id: ids[i], ligne: numero(), resultat: i === gagnantIdx ? "victoire" : "defaite", gain: null })),
    stats: DEUX.map((i) => ({ id: ids[i], gagne: i === gagnantIdx })),
    xp: DEUX.map((i) => ({ id: ids[i], n: xp[i].total, detail: xp[i] })),
    bulle: { etat: null, op: { id: ids[premierALaBulle] || null, n: XP_BULLE } },
    carte: { id: numero(), ecrite: false },
  };
};
const classe = (e) => e.duel.type !== "amical";

// ── Ce que l'écran affiche : seulement ce qui est écrit, jamais une projection ──
// drix[i] vaut null tant que le score n'est pas confirmé.
const faitDrix = (op) => (op?.fait ? { avant: op.avant ?? 1000, apres: op.apres, variation: op.apres - (op.avant ?? 1000) } : null);
export const resultatDe = (e, etat, reste = []) => ({
  etat, reste: [...new Set(reste)], source: "telephone", date: e.date, type: e.duel.type, conteste: e.annule, sansDrix: e.sansDrix,
  fragile: enMemoire[e.duel.id] === e,   // le téléphone n'a pas pu le ranger : ne pas fermer l'appli
  gagnantIdx: e.gagnantIdx, scores: e.scores, moyennes: e.moyennes, manches: e.manches,
  drix: classe(e) && !e.annule ? e.drix.map(faitDrix) : null,
  xp: e.xp.map((x) => (x.fait ? x.detail : null)),
  bulle: { idx: e.premierALaBulle, etat: e.bulle.etat },
});
// Le même résultat, lu dans la base : un autre téléphone l'a enregistré, ou il l'est depuis longtemps.
export const lireResultat = async (duelId, { appel = sb, delai = 12000 } = {}) => {
  const demander = (c) => borner(appel(c), delai);
  const d = (await demander(`duels?id=eq.${duelId}&select=*`))?.[0];
  if (!d || !CLOS.includes(d.statut) || !d.gagnant_id) return null;
  const compte = d.type !== "amical" && d.statut === "termine";
  const lignes = compte ? await demander(`drix_mouvements?duel_id=eq.${duelId}&select=joueur_id,drix_avant,drix_apres,resultat`) : [];
  return {
    etat: "ok", reste: [], source: "base", date: d.date, type: d.type || "drix", conteste: d.statut !== "termine", sansDrix: false,
    gagnantIdx: String(d.gagnant_id) === String(d.defie_id) ? 1 : 0, manches: Array.isArray(d.manches_detail) ? d.manches_detail : [],
    scores: [d.score_manches_challenger, d.score_manches_defie], moyennes: [d.score_challenger, d.score_defie],
    drix: compte ? [d.challenger_id, d.defie_id].map((id) => {
      const l = lignes.find((m) => String(m.joueur_id) === String(id) && m.resultat !== "annule");
      return l ? { avant: l.drix_avant, apres: l.drix_apres, variation: l.drix_apres - l.drix_avant } : null;
    }) : null,
    xp: [null, null], bulle: { idx: null, etat: null }, duel: d,
  };
};

// ── La réponse d'un score s'est perdue : est-il passé ? ────────────────────────
// Le score ne suffit pas à le dire : entre-temps, le joueur a pu gagner ou perdre un autre match. Mais
// chaque changement de score laisse sa ligne (avant → après) dans drix_mouvements. `pas` : les lignes
// apparues depuis notre lecture. En remontant depuis le score actuel, une seule histoire tient debout :
// avec notre changement, ou sans lui. Rend true (passé), false (pas passé), null (on ne sait pas).
const remonter = (ici, pas, bon) => (pas.length ? pas.some(([de, a], i) => a === ici && remonter(de, pas.filter((_, k) => k !== i), bon)) : bon(ici));
const remonterPar = (ici, pas, par) => ici === par || pas.some(([de, a], i) => a === ici && remonterPar(de, pas.filter((_, k) => k !== i), par));
export const scorePasse = ({ avant, apres, actuel, pas }) => {
  const depuisAvant = (x) => x === avant, avec = [...pas, [avant, apres]];
  let oui = remonter(actuel, avec, depuisAvant), non = remonter(actuel, pas, depuisAvant);
  // Une ligne plus vieille que notre lecture a pu arriver après elle : l'histoire commence alors plus tôt.
  if (oui === non) { oui = remonter(actuel, avec, () => true); non = remonter(actuel, pas, () => true) && remonterPar(actuel, pas, avant); }
  return oui === non ? null : oui;
};

// ── La carte du Comptoir ───────────────────────────────────────────────────────
// ⚠️ Les clés sont lues par src/comptoir/modeles.js, y compris sur les cartes déjà publiées : ne rien renommer.
const carteDuel = (e) => {
  const { gagnantIdx: g, scores, manches, joueurs } = e, p = 1 - g, tours = joueurs.flatMap((j) => j.tours), n180 = tours.filter((v) => v === 180).length;
  const cote = (i) => {
    const v = classe(e) ? faitDrix(e.drix[i])?.variation ?? 0 : 0;
    return { nom: e.duel.noms[i], nbManches: scores[i], elo: v, bonusManches: 0, bonusVolees: 0, nbVolees: 0, bonusFinish: 0, nbFinish: 0, total: v, xp: e.xp[i].detail.total, xpLines: e.xp[i].detail.lines };
  };
  const contenu = {
    duel_id: e.duel.id, isAmical: !classe(e), isRivalite: e.duel.type === "rivalite", mode: e.duel.mode,
    headline: `🏆 ${e.duel.noms[g]} bat ${e.duel.noms[p]} ${scores[0]}-${scores[1]}`,
    highlights: [n180 > 0 ? `💥 ${n180}×180 dans ce match` : "", manches.some((m) => (m.winner_finish || 0) >= 160) ? "🐟 Big Fish ≥ 160 !" : ""].filter(Boolean).join("  ") || null,
    winner: cote(g), loser: cote(p), manches,
    // Calculées ici, tant qu'on a encore les volées : le Comptoir ne pourrait pas toutes les refaire.
    stats: calculerStatsMatch({ joueurs, manches, premierALaBulle: e.premierALaBulle }),
    statsManches: statsParManche({ joueurs, manches }),
  };
  return `__DUEL__|${JSON.stringify(contenu)}`;
};

// ── Le déroulé ─────────────────────────────────────────────────────────────────
const egal = (colonne, v) => `${colonne}=${v === null || v === undefined ? "is.null" : `eq.${v}`}`;
const codeDe = (x) => essayer(() => JSON.parse(x.message).code);
// La base a répondu « non » : rien n'est écrit. Une coupure ou une erreur du serveur, elle, ne dit rien.
const refus = (x) => x?.status >= 400 && x.status < 500 && x.status !== 408;

const derouler = async (e, { appel, stockage, pause, delai, horloge, numero, sur, dire }) => {
  const noter = () => garder(e, stockage);
  const demander = (chemin, opts) => borner(appel(chemin, opts), delai);
  const insister = async (f) => { for (let n = 1; ; n++) { try { return await f(); } catch (x) { if (n === 3) throw x; await attendre(pause * n); } } };
  const poster = (table, l) => demander(table, { method: "POST", prefer: "return=minimal", body: JSON.stringify(l) }).catch((x) => { if (x?.status !== 409 || codeDe(x) === "23503") throw x; });

  // Une valeur à changer une fois. op.lu : on a lu l'ancienne et calculé la nouvelle. op.doute : une demande
  // est peut-être passée sans qu'on le sache. relire(op) rend true si c'est le cas, sinon repart du présent.
  // op.retard : il y a eu un doute, donc une demande lente peut encore arriver, même après notre relecture.
  const changer = async (op, relire, demande) => {
    if (op.fait) return;
    if (!op.lu || op.doute) {
      if (op.doute) op.retard = true;
      if (await relire(op)) op.fait = true; else Object.assign(op, { lu: true, doute: false });
      noter();
    }
    if (op.fait) return;
    const [chemin, corps, methode = "PATCH"] = demande(op);
    if (corps) {
      let pris;
      try { pris = await demander(chemin, { method: methode, body: JSON.stringify(corps) }); } catch (x) { if (!refus(x)) op.doute = true; throw x; }
      // Aucune ligne changée : la valeur a bougé. Sans vrai verrou, c'est peut-être un autre onglet, avec CE résultat.
      if (!pris?.length) { if (sur && !op.retard) op.lu = false; else op.doute = true; throw new Error("valeur changée entre-temps"); }
    }
    op.fait = true; noter();
  };

  // a) Fermer le duel. La date, choisie une fois pour toutes, dit si c'est bien NOTRE écriture.
  const fermer = async () => {
    const { duel, gagnantIdx: g, scores, moyennes } = e;
    if (!e.ferme) {
      const pris = await demander(`duels?id=eq.${duel.id}&statut=not.in.(${CLOS.join(",")})&select=id`, { method: "PATCH", body: JSON.stringify({
        statut: "termine", gagnant_id: duel.ids[g], gagnant_pseudo: duel.noms[g], score_manches_challenger: scores[0], score_manches_defie: scores[1],
        score_challenger: moyennes[0], score_defie: moyennes[1], manches_detail: e.manches, valide_challenger: g === 0, valide_defie: g === 1, date: e.date,
      }) });
      if (pris?.length) { e.ferme = true; noter(); return "ferme"; }
    }
    const d = (await demander(`duels?id=eq.${duel.id}&select=statut,date,gagnant_id`))?.[0];
    if (!d) throw new Error("duel introuvable");
    if (!e.ferme) {
      if (!CLOS.includes(d.statut)) throw new Error("duel pas encore fermé");
      if (Number(d.date) !== e.date || String(d.gagnant_id) !== String(duel.ids[g])) return "deja";
    }
    // Contesté ou annulé avant que tout soit parti : ses DRIX ne comptent plus.
    e.ferme = true; e.annule = d.statut === "conteste" || d.statut === "annule_admin"; noter();
    return "ferme";
  };

  // b) Les DRIX : le score, puis sa ligne d'historique.
  const lireScore = async (op) => {
    const j = (await demander(`joueurs?id=eq.${op.id}&select=pseudo,drix`))?.[0];
    if (!j) return null;
    return { ...j, lignes: await demander(`drix_mouvements?joueur_id=eq.${op.id}&select=id,duel_id,resultat,drix_avant,drix_apres,date&order=date.desc,id.desc&limit=${VUES}`) || [] };
  };
  const partirDe = (op, { drix, lignes }) => Object.assign(op, {
    avant: drix ?? null, apres: Math.max(op.retour ? 0 : PLANCHER_DRIX, (drix || 1000) + op.gain),
    vues: lignes.map((m) => m.id), borne: lignes.length === VUES ? Number(lignes[VUES - 1].date) : 0,
  });
  const relireScore = async (op) => {
    const lu = await lireScore(op);
    // ⚠️ Un score qu'on n'a pas pu lire n'est PAS 1 000 : on écraserait le vrai.
    if (!lu) throw new Error("score illisible");
    if (op.doute) {
      const pas = lu.lignes.filter((m) => m.id !== op.ligne && !(String(m.duel_id) === String(e.duel.id) && m.resultat === op.resultat) && !op.vues.includes(m.id) && Number(m.date) >= op.borne);
      const passe = pas.length === VUES ? null : scorePasse({ avant: op.avant ?? 1000, apres: op.apres, actuel: lu.drix ?? 1000, pas: pas.map((m) => [Number(m.drix_avant), Number(m.drix_apres)]) });
      if (passe === null) throw new Error("score incertain");
      if (passe) return true;
    }
    partirDe(op, lu);
    return false;
  };
  const scoreA = (op) => [`joueurs?id=eq.${op.id}&${egal("drix", op.avant)}&select=id`, op.apres === (op.avant ?? 1000) ? null : { drix: op.apres }];
  const sienne = (op) => demander(`drix_mouvements?duel_id=eq.${e.duel.id}&joueur_id=eq.${op.id}&resultat=eq.${op.resultat}&select=id`);
  const ecrireLigne = async (op) => {
    if (op.ecrite) return;
    const avant = op.avant ?? 1000, l = {
      id: op.ligne, joueur_id: op.id, joueur_pseudo: op.pseudo, adversaire_pseudo: op.contre, variation: op.apres - avant, drix_avant: avant, drix_apres: op.apres,
      resultat: op.resultat, duel_id: e.duel.id, date: op.date ?? e.date,
    };
    // Si la base refuse qu'on choisisse le numéro, la preuve devient « ce joueur a déjà sa ligne pour ce duel ».
    if (e.sansNumero) { delete l.id; if (!(await sienne(op))?.length) await poster("drix_mouvements", l); }
    else await poster("drix_mouvements", l).catch((x) => { if (["22P02", "428C9"].includes(codeDe(x))) { e.sansNumero = true; noter(); } throw x; });
    op.ecrite = true; noter();
  };
  const mouvement = async (op) => { await insister(() => changer(op, relireScore, scoreA)); dire(); await insister(() => ecrireLigne(op)); };
  const calculer = async () => {
    const [c, d] = await Promise.all(e.drix.map(lireScore));
    if (!c || !d) { e.sansDrix = true; noter(); return; }   // un compte n'existe plus : pas de DRIX, comme avant
    const gains = variationsDuel({ type: e.duel.type, manches: e.duel.manches, drix: [c.drix, d.drix], gagnantIdx: e.gagnantIdx }), marque = e.duel.type === "rivalite" ? " ⚔️ Rivalité Hebdo" : "";
    // La même lecture sert au calcul et au départ : un match gagné entre-temps déplace le départ, pas le gain.
    [[c, d], [d, c]].forEach(([lui, autre], i) => partirDe(Object.assign(e.drix[i], { gain: gains[i], pseudo: lui.pseudo, contre: autre.pseudo + marque, lu: true }), lui));
    noter();
  };
  // Contesté avant la fin des écritures : la contestation n'a rendu que ce qui avait sa ligne. Un score
  // passé SANS sa ligne est donc à rendre ici, avec les deux lignes qui le racontent.
  const defaire = async (op) => {
    if (op.lu && !op.fait) { if (await insister(() => relireScore(op))) op.fait = true; else op.lu = false; noter(); }
    if (!op.fait || op.apres === (op.avant ?? 1000)) return;
    if (!op.ecrite && !op.rendu) {
      if ((await insister(() => sienne(op)))?.length) { op.ecrite = true; noter(); return; }
      op.rendu = { id: op.id, ligne: numero(), resultat: "annule", gain: (op.avant ?? 1000) - op.apres, retour: true, pseudo: op.pseudo, contre: "Contestation (annulation)", date: horloge() }; noter();
    }
    if (op.rendu) { await insister(() => ecrireLigne(op)); await mouvement(op.rendu); }
  };

  // c) Victoires, défaites, parties. Un match amical compte aussi, comme avant.
  const relireStats = async (op) => {
    const [l, j] = [(await demander(`stats_joueurs?joueur_id=eq.${op.id}&select=*&order=id.asc&limit=1`))?.[0], (await demander(`joueurs?id=eq.${op.id}&select=stats_reset_at`))?.[0]];
    // Stats remises à zéro APRÈS ce match (résultat envoyé plusieurs jours plus tard) : il va dans l'ancien compteur.
    const suite = Number(j?.stats_reset_at) > e.date ? "_avant_reset" : "", champs = [`parties${suite}`, `${op.gagne ? "victoires" : "defaites"}${suite}`];
    if (op.doute && l && (op.numero == null || (op.numero === l.id && champs.every((c, i) => (l[c] || 0) > (op.valeurs[i] || 0))))) return true;
    Object.assign(op, { numero: l?.id ?? null, champs, valeurs: champs.map((c) => l?.[c] ?? null) });
    return false;
  };
  const statsA = (op) => (op.numero == null
    ? ["stats_joueurs?select=id", { joueur_id: op.id, saison: String(new Date(e.date).getFullYear()), parties: 1, victoires: op.gagne ? 1 : 0, defaites: op.gagne ? 0 : 1 }, "POST"]
    : [`stats_joueurs?id=eq.${op.numero}&${op.champs.map((c, i) => egal(c, op.valeurs[i])).join("&")}&select=id`, Object.fromEntries(op.champs.map((c, i) => [c, (op.valeurs[i] || 0) + 1]))]);

  // d) L'XP ne fait que monter : s'il a déjà monté d'autant, on considère que c'est fait. Dans le doute, on
  // préfère ne pas donner deux fois.
  const relireXp = async (op) => {
    const j = (await demander(`joueurs?id=eq.${op.id}&select=xp`))?.[0];
    if (!j || (op.doute && (j.xp || 0) >= (op.avant || 0) + op.n)) return true;
    op.avant = j.xp ?? null;
    return false;
  };
  const xpA = (op) => [`joueurs?id=eq.${op.id}&${egal("xp", op.avant)}&select=id`, op.n > 0 ? { xp: (op.avant || 0) + op.n } : null];

  // e) +100 XP au gagnant de la bulle : réservé en base (un seul téléphone le verse), au plus un par jour
  // contre le même adversaire (le jour du MATCH, même envoyé plus tard).
  const bonusBulle = async () => {
    const b = e.bulle, cle = `dp_bulle_xp_${e.duel.id}`, contre = e.duel.ids[1 - e.premierALaBulle];
    if (b.etat && b.etat !== "reserve") return;
    const finir = (etat) => { b.etat = etat; noter(); };
    if (!b.op.id || !contre) return finir("sans");
    if (!b.etat) {
      if (essayer(() => stockage.lire(cle))) return finir("deja");
      const debutJour = debutDuJour(e.date), demain = new Date(debutJour); demain.setDate(demain.getDate() + 1);
      const plafond = await bonusDejaVerseCeJour({ fetchFn: async (u) => { const l = await demander(u.slice("/rest/v1/".length)); return { ok: true, json: async () => l }; }, sbUrl: "", compteId: b.op.id, adversaireId: contre, duelId: e.duel.id, debutJour, finJour: demain.getTime() });
      if (plafond === null) throw new Error("bonus de bulle invérifiable");
      if (plafond) return finir("plafond");
      const pris = await demander(`duels?id=eq.${e.duel.id}&bulle_xp_joueur=is.null&select=id`, { method: "PATCH", body: JSON.stringify({ bulle_xp_joueur: b.op.id }) });
      // Déjà réservé, au nom du même joueur : c'est nous, la réponse s'était perdue (personne d'autre n'a fermé ce duel).
      if (!pris?.length && String((await demander(`duels?id=eq.${e.duel.id}&select=bulle_xp_joueur`))?.[0]?.bulle_xp_joueur) !== String(b.op.id)) return finir("deja");
      finir("reserve");
    }
    await changer(b.op, relireXp, xpA);
    essayer(() => stockage.ecrire(cle, "1"));
    finir("paye");
  };

  // f) La carte du Comptoir, au nom du vainqueur, à l'heure du match.
  const ecrireCarte = async () => {
    if (e.carte.ecrite) return;
    const id = e.duel.ids[e.gagnantIdx], photo = (await demander(`joueurs?id=eq.${id}&select=photo`))?.[0]?.photo || null;
    await poster("wall_posts", { id: e.carte.id, joueur_id: id, joueur_pseudo: e.duel.noms[e.gagnantIdx], joueur_photo: photo, contenu: carteDuel(e), date: e.date });
    e.carte.ecrite = true; noter();
  };

  // Tout ce qui était commencé avant une fermeture est douteux : la demande est peut-être partie.
  [...e.drix, ...e.drix.map((op) => op.rendu), ...e.stats, ...e.xp, e.bulle.op].forEach((op) => { if (op?.lu && !op.fait) op.doute = true; });
  const reste = [], tenter = (nom, f) => f().catch((x) => { reste.push(nom); console.error(`Fin du duel (${nom}) :`, x); });

  let etat = null;
  await tenter("duel", async () => { etat = await insister(fermer); });
  if (!etat) return resultatDe(e, "echec", reste);
  if (etat === "deja") { oublier(e.duel.id, stockage); return null; }
  dire();
  if (e.annule) await tenter("drix", async () => { for (const op of e.drix) await defaire(op); });
  else if (classe(e) && !e.sansDrix) {
    if (e.drix[0].gain === null) await tenter("drix", () => insister(calculer));
    if (e.drix[0].gain !== null) await Promise.all(e.drix.map((op) => tenter("drix", () => mouvement(op))));
  }
  await Promise.all([...e.stats.map((op) => tenter("stats", () => insister(() => changer(op, relireStats, statsA)))), ...e.xp.map((op) => tenter("xp", () => insister(() => changer(op, relireXp, xpA))))]);
  const compte = !reste.length;
  dire();
  // Le bonus et la carte viennent après : s'ils manquent, le résultat est quand même enregistré, et ils
  // partiront à la prochaine reprise. Un match contesté ne va pas au Comptoir.
  if (compte) {
    await tenter("bulle", () => insister(bonusBulle));
    if (!e.annule) await tenter("carte", () => insister(ecrireCarte));
  }
  if (!reste.length) oublier(e.duel.id, stockage);
  return resultatDe(e, compte ? "ok" : "echec", reste);
};

// ── Une seule reprise à la fois, tous onglets compris ──────────────────────────
// navigator.locks (tous les téléphones depuis 2022) : l'autre onglet attend son tour, puis constate que
// c'est fait. Sans lui, un simple bail de 20 s dans la mémoire du téléphone. ⚠️ Ce repli n'est pas étanche,
// deux onglets pouvant le prendre au même instant : on passe alors `sur` à faux, et une valeur qui a bougé
// est traitée comme un doute, preuve à l'appui, au lieu d'être recomptée.
const sousVerrou = async (id, { verrous, stockage, horloge }, travail) => {
  if (verrous?.request) {
    const arret = new AbortController(), t = setTimeout(() => arret.abort(), 60000);   // un onglet endormi ne bloque pas tout
    return verrous.request(CLE + id, { signal: arret.signal }, () => { clearTimeout(t); return travail(true); });
  }
  const cle = VERROU + id, moi = identifiant(), lire = () => essayer(() => JSON.parse(stockage.lire(cle)));
  const poser = () => essayer(() => stockage.ecrire(cle, JSON.stringify({ moi, fin: horloge() + 20000 })));
  if (lire()?.fin > horloge()) throw new Error("un autre onglet s'en occupe");
  poser(); await attendre(40);
  if (lire() && lire().moi !== moi) throw new Error("un autre onglet s'en occupe");
  const t = setInterval(poser, 7000);
  try { return await travail(false); } finally { clearInterval(t); essayer(() => stockage.effacer(cle)); }
};

// L'écran s'abonne : il suit le résultat même quand c'est le retour du réseau qui l'a fait partir.
const abonnes = {}, derniers = {}, enCours = {};
const annoncer = (id, r) => { derniers[id] = r; abonnes[id]?.forEach((f) => f(r)); };
export const suivreFin = (duelId, f) => {
  (abonnes[duelId] ??= new Set()).add(f);
  if (derniers[duelId]) f(derniers[duelId]);
  return () => abonnes[duelId]?.delete(f);
};

// Un autre téléphone a pu fermer le duel à l'instant : ses DRIX arrivent, on les attend un peu.
const lireEtAttendre = async (id, o) => {
  for (let n = 1; ; n++) {
    let r = null, faute = null;
    try { r = await lireResultat(id, o); } catch (x) { faute = x; }
    if (n === 4 || (r && !r.drix?.includes(null))) { if (faute) throw faute; return r; }
    await attendre(o.pause * 2);
  }
};

// Écrit (ou finit d'écrire) le résultat rangé pour ce duel. Deux appels en même temps n'en font qu'un.
// Rend { etat: "ok" | "deja" | "echec", drix, xp, bulle, reste… } ; ne lève jamais d'erreur.
export const enregistrerFin = (duelId, options = {}) => (enCours[duelId] ??= (async () => {
  const o = { appel: sb, stockage: telephone, pause: 700, delai: 12000, horloge: Date.now, numero: identifiant, verrous: globalThis.navigator?.locks, ...options };
  const encours = (e) => annoncer(duelId, e ? resultatDe(e, "envoi") : { etat: "envoi" });
  encours(lireFin(duelId, o));
  let r;
  try {
    r = await aLaSuite(() => sousVerrou(duelId, o, async (sur) => {
      const e = lireFin(duelId, o);
      const fait = e && await derouler(e, { ...o, sur, dire: () => encours(e) });
      // Rien à écrire (un autre onglet l'a fait) ou déjà fermé par un autre téléphone : on montre la base.
      if (fait) return fait;
      const lu = await lireEtAttendre(duelId, o);
      if (!lu && !e) throw new Error("résultat introuvable");
      return { ...lu, etat: e ? "deja" : "ok" };
    }));
  } catch (x) {
    console.error("Fin du duel :", x);
    const e = lireFin(duelId, o);
    r = e ? resultatDe(e, "echec", ["duel"]) : { etat: "echec", source: "base", reste: ["lecture"] };
  }
  delete enCours[duelId];
  annoncer(duelId, r);
  return r;
})());

// À appeler dès que le match est fini : l'avancement est rangé tout de suite, avant toute écriture.
export const demarrerFin = (donnees, options = {}) => {
  const id = donnees.duel.id;
  if (!enCours[id] && !lireFin(id, options)) garder(preparerFin(donnees, options), options.stockage || telephone);
  return enregistrerFin(id, options);
};

// Tous les résultats en attente, dans l'ordre joué (quand : reprise.js). Rend ceux qui viennent d'être
// comptés sans qu'aucun écran les suive : à annoncer. Un match dont il ne manquait que la carte n'en est pas.
const dejaCompte = (e) => e.ferme && [...e.stats, ...e.xp].every((op) => op.fait) && (!classe(e) || e.sansDrix || e.drix.every((op) => op.ecrite));
export const reprendreFins = async (options = {}) => {
  const faits = [];
  for (const e of finsEnAttente(options)) {
    const muet = dejaCompte(e) || abonnes[e.duel.id]?.size > 0 || !!enCours[e.duel.id], r = await enregistrerFin(e.duel.id, options);
    if (!muet && r.etat === "ok" && !r.conteste) faits.push({ noms: e.duel.noms, scores: e.scores });
  }
  return faits;
};
