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
export const useLecture = (cle, lire, actif = true) => {
  const [r, setR] = useState(() => depart(cle));
  const [essai, setEssai] = useState(0);
  const lecteur = useRef(lire), lu = useRef(null);
  useEffect(() => { lecteur.current = lire; });
  useEffect(() => {
    const demande = `${cle}#${essai}`;
    if (!actif || lu.current === demande) return undefined;   // rouvrir un onglet ne relit pas tout
    let vivant = true;
    const g = generation;
    setR(depart(cle));
    Promise.resolve().then(() => lecteur.current()).then((valeur) => {
      if (g !== generation) return;
      cache.set(cle, valeur);
      if (vivant) { lu.current = demande; setR({ cle, etat: "ok", valeur, ancien: false, frais: true }); }
    }).catch(() => {
      if (vivant && g === generation) setR({ cle, etat: cache.has(cle) ? "ok" : "erreur", valeur: cache.get(cle), ancien: true, frais: false });
    });
    return () => { vivant = false; };
  }, [cle, essai, actif]);
  const relire = useCallback(() => setEssai((n) => n + 1), []);
  const poser = useCallback((f) => setR((x) => {
    const valeur = typeof f === "function" ? f(x.valeur) : f;
    cache.set(x.cle, valeur);
    return { ...x, etat: "ok", valeur };
  }), []);
  return { ...(r.cle === cle ? r : depart(cle)), relire, poser };
};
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
    stats: calculerStats({ duels: officiels, id: j.id, pseudo: j.pseudo, maintenant }),
    analyse: analyserJoueur({ joueurId: j.id, pseudo: j.pseudo, drix: j.drix ?? 1000, stats: compteurs, duels: officiels }),
    historique: matchsTermines(duels),   // l'historique montre tout, même d'avant la remise à zéro
  };
};

// Ligue, département et date de naissance sont lus à part (voir JOUEUR_COLS dans AppJoueurs.jsx).
export const lireCarto = (id) => sbJ(`joueurs?id=eq.${id}&select=ligue,departement,date_naissance`).then((r) => r?.[0] || {});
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

// ── Badges : les mêmes mesures pour tout le monde ──────────────────────────────
export const lireBadges = async (base) => {
  const { joueur: j, compteurs, duels } = base;
  const [mvts, amis, inscriptions, gagnes, extremes] = await Promise.all([
    sbJ(`drix_mouvements?joueur_id=eq.${j.id}&order=date.desc&limit=200&select=drix_apres,variation,resultat&or=(resultat.is.null,resultat.neq.saison)`).catch(() => []),
    sbJ(`amis?or=(joueur_id.eq.${j.id},ami_id.eq.${j.id})&select=statut`).catch(() => []),
    sbJ(`tournois_potes_joueurs?joueur_id=eq.${j.id}&select=tournoi_id`).catch(() => []),
    tournoisGagnes(sbJ, j.id),
    extremesDrix(j.id),
  ]);
  const valeurs = computeBadgeValues(j, compteurs, duels, mvts || [], amis || [], (inscriptions || []).length, (gagnes || []).length, 0, 0, extremes);
  return { valeurs, acquis: ALL_BADGES.filter((b) => b.val(valeurs) >= b.seuil).map((b) => b.id), tournois: new Set((inscriptions || []).map((t) => t.tournoi_id)).size };
};

// Range les badges de MON compte et crédite 100 XP par nouveau badge, une seule fois. C'est le
// seul endroit de l'appli qui le fait. On relit l'XP juste avant d'écrire : sinon on écraserait
// l'XP gagné en match depuis l'ouverture de l'écran.
// Un appel à la fois : deux lectures croisées créditeraient deux fois le même badge.
let file = Promise.resolve();
export const crediterBadges = (id, acquis) => {
  const suite = file.then(() => crediter(id, acquis));
  file = suite.catch(() => null);
  return suite;
};
const crediter = async (id, acquis) => {
  storeBadgesSet(id, new Set([...getBadgesStored(id), ...acquis]));   // on n'efface jamais un badge déjà rangé
  try { if (!localStorage.getItem(`dp_badges_seen_${id}`)) localStorage.setItem(`dp_badges_seen_${id}`, String(acquis.length)); } catch { /* stockage indisponible */ }
  const frais = await dbJ.getJoueur(id);
  if (!frais) return null;
  const credites = frais.xp_badges_credited || 0;
  if (acquis.length <= credites) return frais;
  const credit = { xp: (frais.xp || 0) + (acquis.length - credites) * 100, xp_badges_credited: acquis.length };
  await dbJ.updateJoueur(id, credit);
  return { ...frais, ...credit };
};
export const badgesVus = (id) => { try { localStorage.setItem(`dp_badges_seen_${id}`, String(getBadgesStored(id).size)); } catch { /* rien */ } };

// Met à jour le joueur connecté sans jamais en recréer un (déconnexion pendant la lecture).
export const fusionnerJoueur = (setJoueur, frais) => setJoueur((avant) => {
  if (!avant || !frais || String(avant.id) !== String(frais.id)) return avant;
  const complet = { ...avant, ...frais };
  try { localStorage.setItem("dp_joueur", JSON.stringify(complet)); } catch { /* stockage plein */ }
  return complet;
});

export const lireVisites = (id) => sbJ(`presences?joueur_id=eq.${id}&select=bar_slug`).then((r) => new Set((r || []).map((p) => p.bar_slug)).size);
