// ── LECTURES DES PROFILS ───────────────────────────────────────────────────────
// Une seule façon de lire un joueur, pour « Mon profil », la fiche d'un autre et la page Stats.
// Ce fichier ne fait QUE lire, sauf crediterBadges (déjà fait par l'ancien profil).
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ALL_BADGES, analyserJoueur, computeBadgeValues, dbJ, depuisReset, extremesDrix, getBadgesStored, sbJ, sbToutesJ, storeBadgesSet, tournoisGagnes,
} from "../AppJoueurs";
import { calculerStats, matchsTermines } from "./statsJoueur.js";
import { viderEcrans } from "./memoire.js";

// ── Lecture avec état, sans jamais mélanger deux joueurs ni deux comptes ───────
// `cle` contient le compte connecté ET le joueur affiché. Les données déjà lues s'affichent tout
// de suite, puis sont toujours relues. Une réponse en retard (autre joueur, déconnexion) est jetée.
const cache = new Map();
let generation = 0;
export const oublierProfils = () => { generation++; cache.clear(); classement = null; viderEcrans(); };

// `frais` : vrai seulement quand la valeur vient d'être lue (et pas reprise d'une visite d'avant).
const depart = (cle) => ({ cle, etat: cache.has(cle) ? "ok" : "charge", valeur: cache.get(cle), ancien: false, frais: false });
// `selon` : la donnée dont dépend la lecture. Quand elle change (matchs relus), on relit aussi.
export const useLecture = (cle, lire, actif = true, selon = null) => {
  const [r, setR] = useState(() => depart(cle));
  const [essai, setEssai] = useState(0);
  const lecteur = useRef(lire), lu = useRef(null);
  useEffect(() => { lecteur.current = lire; });
  useEffect(() => {
    const demande = `${cle}#${essai}`;
    if (!actif || (lu.current?.demande === demande && lu.current.selon === selon)) return undefined;   // rouvrir un onglet ne relit pas tout
    let vivant = true;
    const g = generation;
    setR(depart(cle));
    Promise.resolve().then(() => lecteur.current()).then((valeur) => {
      if (g !== generation) return;
      cache.set(cle, valeur);
      if (vivant) { lu.current = { demande, selon }; setR({ cle, etat: "ok", valeur, ancien: false, frais: true }); }
    }).catch(() => {
      if (vivant && g === generation) setR({ cle, etat: cache.has(cle) ? "ok" : "erreur", valeur: cache.get(cle), ancien: true, frais: false });
    });
    return () => { vivant = false; };
  }, [cle, essai, actif, selon]);
  const relire = useCallback(() => setEssai((n) => n + 1), []);
  const poser = useCallback((f) => setR((x) => {
    const valeur = typeof f === "function" ? f(x.valeur) : f;
    cache.set(x.cle, valeur);
    return { ...x, etat: "ok", valeur };
  }), []);
  return { ...(r.cle === cle ? r : depart(cle)), relire, poser };
};
// Les matchs affichés viennent-ils d'être relus (ou leur relecture a-t-elle échoué) ? Ce qui se
// calcule à partir d'eux attend ce moment : sinon les badges avaient un match de retard.
export const estRelu = (lecture) => !!lecture.valeur && (lecture.frais || lecture.ancien);
export const cleDe = (moi, id, quoi) => `${moi?.id ?? "visiteur"}|${id}|${quoi}`;

// ── Le joueur, ses compteurs, ses matchs ───────────────────────────────────────
const lireRemiseAZero = (id) => sbJ(`joueurs?id=eq.${id}&select=stats_reset_at`)
  .then((r) => Number(r?.[0]?.stats_reset_at) || 0)
  // Colonne absente de la base = jamais remis à zéro. Une PANNE, elle, doit se voir : sinon on
  // afficherait sans prévenir les chiffres d'avant la remise à zéro.
  .catch((e) => { if (/42703/.test(String(e?.message))) return 0; throw e; });

export const lireBase = async (id) => {
  try {
    const [joueur, compteurs, duels, resetAt] = await Promise.all([
      dbJ.getJoueur(id), dbJ.getStats(id),
      sbToutesJ(`duels?or=(challenger_id.eq.${id},defie_id.eq.${id})&order=date.desc,id.desc&select=*`),
      lireRemiseAZero(id),
    ]);
    return joueur ? { joueur, compteurs, duels, resetAt } : { introuvable: true };
  } catch (e) {
    if (/22P02/.test(String(e?.message))) return { introuvable: true };   // adresse abîmée : ce n'est pas un identifiant
    throw e;
  }
};

export const preparer = (base, maintenant = Date.now()) => {
  const { joueur: j, compteurs, duels, resetAt } = base;
  const depuis = depuisReset(duels, resetAt);
  const officiels = depuis.filter((d) => d.statut === "termine");
  return {
    // `resetAt` : « aucun match depuis la remise à zéro » n'est pas « n'a jamais joué ».
    stats: { ...calculerStats({ duels: officiels, id: j.id, pseudo: j.pseudo, maintenant }), resetAt: resetAt || 0 },
    analyse: analyserJoueur({ joueurId: j.id, pseudo: j.pseudo, drix: j.drix ?? 1000, stats: compteurs, duels: officiels }),
    historique: matchsTermines(duels),              // le mien montre tout, même d'avant la remise à zéro
    historiquePublic: matchsTermines(depuis),       // les autres ne voient que depuis la remise à zéro
  };
};

// Ligue et département sont lus à part (voir JOUEUR_COLS dans AppJoueurs.jsx).
// ⚠️ Ne JAMAIS lire date_naissance ici : la base ne donne que l'âge (fonction age_joueur, fichier
// naissance_1_age.sql). Si elle ne répond pas, la fiche retombe sur l'âge déclaré (joueurs.age).
export const lireCarto = async (id) => {
  const [r, a] = await Promise.all([sbJ(`joueurs?id=eq.${id}&select=ligue,departement`), sbJ(`rpc/age_joueur?p_id=${id}`).catch(() => null)]);
  return { ...(r?.[0] || {}), age: a?.[0]?.age ?? null, dateConnue: !!a?.[0]?.date_connue };
};
export const lireSorties = (id) => sbJ(`joueurs?id=eq.${id}&select=finishs_doubles`).then((r) => r?.[0]?.finishs_doubles || {});

// ── Rang : la place parmi tous les inscrits, comme « Mon rang » du Classement ──
// Provisoire = aucun match DRIX joué dans la saison (même règle que PageDrix).
let classement = null;
const lireOrdre = () => {
  if (!classement || Date.now() - classement.t > 30000) {
    const p = Promise.all([
      sbToutesJ("joueurs?order=drix.desc,pseudo.asc,id.asc&select=id"),
      sbJ("drix_mouvements?resultat=eq.saison&order=date.desc&limit=1&select=date").then((r) => Number(r?.[0]?.date) || 0),
    ]);
    classement = { t: Date.now(), p };
    p.catch(() => { classement = null; });
  }
  return classement.p;
};
export const lireRang = async (id) => {
  const [ordre, debut] = await lireOrdre();
  const mvts = await sbJ(`drix_mouvements?joueur_id=eq.${id}&resultat=in.(victoire,defaite,annule)&duel_id=not.is.null${debut ? `&date=gte.${debut}` : ""}&order=date.desc,id.desc&limit=200&select=id,duel_id,resultat`);
  const annules = new Set((mvts || []).filter((m) => m.resultat === "annule").map((m) => m.duel_id));
  const i = ordre.findIndex((j) => String(j.id) === String(id));
  return { position: i >= 0 ? i + 1 : null, total: ordre.length, provisoire: !(mvts || []).some((m) => m.resultat !== "annule" && !annules.has(m.duel_id)) };
};

// ── DRIX : tous les mouvements (courbe, records) ───────────────────────────────
export const lireMouvements = (id) => sbToutesJ(`drix_mouvements?joueur_id=eq.${id}&or=(resultat.is.null,resultat.neq.saison)&order=date.desc,id.desc&select=*`);
export const lireVariations = (id) => sbToutesJ(`drix_mouvements?joueur_id=eq.${id}&duel_id=not.is.null&order=date.desc,id.desc&select=id,duel_id,variation,resultat`);

// ── Relation entre moi et lui ──────────────────────────────────────────────────
const entre = (a, b, c1, c2) => `or=(and(${c1}.eq.${a},${c2}.eq.${b}),and(${c1}.eq.${b},${c2}.eq.${a}))`;
export const lireRelation = (moi, lui) => sbJ(`amis?${entre(moi, lui, "joueur_id", "ami_id")}&select=*`)
  .then((r) => (r || []).find((x) => /^accept/.test(x.statut)) || r?.[0] || null);
export const lireDuelsCommuns = (moi, lui) => sbToutesJ(`duels?${entre(moi, lui, "challenger_id", "defie_id")}&order=date.desc,id.desc&select=*`);
export const lireMonDrix = (moi) => sbJ(`joueurs?id=eq.${moi}&select=id,drix`).then((r) => r?.[0]?.drix ?? null);
export const compterAmis = (id) => sbJ(`amis?or=(joueur_id.eq.${id},ami_id.eq.${id})&statut=eq.accepte&select=id`).then((r) => (r || []).length);

// Tournois vraiment joués : inscrit moi-même ou par mon binôme (doublette), et tournoi lancé.
const lireTournoisJoues = async (id) => {
  const l = await Promise.all([`joueur_id=eq.${id}`, `membres=cs.${encodeURIComponent(`[{"id":"${id}"}]`)}`]
    .map((f) => sbJ(`tournois_potes_joueurs?${f}&select=tournoi_id,tournois_potes(statut)`)));
  return new Set(l.flat().filter((x) => x?.tournois_potes && x.tournois_potes.statut !== "attente").map((x) => x.tournoi_id)).size;
};

// ── Badges : les mêmes mesures pour tout le monde ──────────────────────────────
// Une lecture ratée fait échouer l'ensemble : l'écran garde alors les bons chiffres de la visite
// d'avant (ou propose de réessayer), au lieu d'un faux record et de badges en moins.
export const lireBadges = async (base) => {
  const { joueur: j, compteurs, duels } = base;
  let rate = false;
  const lire = (chemin) => sbJ(chemin).catch((e) => { rate = true; throw e; });
  const [mvts, amis, inscriptions, joues, gagnes, extremes] = await Promise.all([
    sbJ(`drix_mouvements?joueur_id=eq.${j.id}&order=date.desc&limit=200&select=drix_apres,variation,resultat&or=(resultat.is.null,resultat.neq.saison)`),
    sbJ(`amis?or=(joueur_id.eq.${j.id},ami_id.eq.${j.id})&select=statut`),
    sbJ(`tournois_potes_joueurs?joueur_id=eq.${j.id}&select=tournoi_id`),
    lireTournoisJoues(j.id),
    tournoisGagnes(lire, j.id),
    extremesDrix(j.id),
  ]);
  // extremesDrix rend `null` quand sa question a échoué ; pour le record, `null` veut aussi dire
  // « aucun mouvement », ce qui est normal pour un nouveau.
  if (rate || !extremes || extremes.giantKill === null || (extremes.maxDrix === null && (mvts || []).some((m) => m.drix_apres != null))) throw new Error("badges illisibles");
  const valeurs = computeBadgeValues(j, compteurs, duels, mvts || [], amis || [], (inscriptions || []).length, (gagnes || []).length, 0, 0, extremes);
  return { valeurs, acquis: ALL_BADGES.filter((b) => b.val(valeurs) >= b.seuil).map((b) => b.id), tournois: joues };
};

// Range les badges de MON compte et crédite 100 XP par nouveau badge, une seule fois. C'est le
// seul endroit de l'appli qui le fait. On relit l'XP juste avant d'écrire : sinon on écraserait
// l'XP gagné en match depuis l'ouverture de l'écran.
// Un appel à la fois : deux lectures croisées créditeraient deux fois le même badge.
let file = Promise.resolve();
export const crediterBadges = (id, acquis) => {
  // Rangés tout de suite : l'onglet Badges remet le compteur de nouveautés à zéro juste après.
  storeBadgesSet(id, new Set([...getBadgesStored(id), ...acquis]));   // on n'efface jamais un badge déjà rangé
  try { if (!localStorage.getItem(`dp_badges_seen_${id}`)) badgesVus(id); } catch { /* stockage indisponible */ }
  // On compte aussi les badges déjà rangés : « Régulier » (7 jours de suite) peut ne plus être
  // rempli aujourd'hui, il a été payé. Sans lui, le badge suivant restait sans XP.
  const suite = file.then(() => crediter(id, mesBadges(id, acquis)));
  file = suite.catch(() => null);
  return suite;
};
const crediter = async (id, acquis) => {
  const frais = await dbJ.getJoueur(id);
  if (!frais) return null;
  const credites = frais.xp_badges_credited || 0;
  if (acquis.length <= credites) return frais;
  const credit = { xp: (frais.xp || 0) + (acquis.length - credites) * 100, xp_badges_credited: acquis.length };
  await dbJ.updateJoueur(id, credit);
  return { ...frais, ...credit };
};
// Mes badges : ceux d'aujourd'hui et ceux déjà rangés. « Régulier » (7 jours de suite) resterait
// sinon verrouillé dès qu'on arrête de jouer deux jours.
export const mesBadges = (id, acquis = []) => { const l = new Set([...getBadgesStored(id), ...acquis].map(String)); return ALL_BADGES.filter((b) => l.has(String(b.id))).map((b) => b.id); };
export const badgesVus = (id) => { try { localStorage.setItem(`dp_badges_seen_${id}`, String(getBadgesStored(id).size)); } catch { /* rien */ } };

// Met à jour le joueur connecté sans jamais en recréer un (déconnexion pendant la lecture).
export const fusionnerJoueur = (setJoueur, frais) => setJoueur((avant) => {
  if (!avant || !frais || String(avant.id) !== String(frais.id)) return avant;
  const complet = { ...avant, ...frais };
  try { localStorage.setItem("dp_joueur", JSON.stringify(complet)); } catch { /* stockage plein */ }
  return complet;
});

export const lireVisites = (id) => sbJ(`presences?joueur_id=eq.${id}&select=bar_slug`).then((r) => new Set((r || []).map((p) => p.bar_slug)).size);
