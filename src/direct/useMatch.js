// ── UN MATCH REGARDÉ : le lire en boucle, y écrire un message ou une réaction ──
// Le suivi vit hors de React : un par match. Quand on change de match, l'ancien est arrêté et le
// nouveau part de zéro : ni score ni message ne passe de l'un à l'autre.
// → node tests/direct-lectures.test.mjs
import { useEffect, useMemo } from "react";
import { sb } from "../base.js";
import { connaitre, useAnnuaire } from "../comptoir/annuaire.js";
import { creerMagasin, useMagasin } from "../comptoir/magasin.js";
import { etatDuMatch } from "./etat.js";
import { PATIENCE, creerBoucle, lireInscrits, lireMessages, lireReactions, lireResultat, lireSession, lireSuite, lireVolees, mesAmis, retenirVu } from "./lectures.js";
import { peutVoir } from "./selection.js";

const RAPIDE = 5000, LENT = 30000, PERIME = 60000, MAX_MESSAGE = 200, REPOS_REACTION = 3000;
const DEPART = { etat: "chargement", match: null, session: null, tournoi: false, lien: { coupe: false, maj: null }, messages: [], messagesLus: false, reactions: [], suite: null };

const essai = (p) => p.then((valeur) => ({ valeur }), () => null);   // null = la lecture a échoué
const garder = (avant, apres) => (JSON.stringify(avant) === JSON.stringify(apres) ? avant : apres);   // rien n'a bougé : même objet, rien ne se redessine
const joue = (match) => match.etape === "en_cours" || match.etape === "attente";
const pareil = (a, b) => String(a.id) === String(b.id) || (!!b.date && Number(a.date) === b.date && String(a.joueur_id) === String(b.joueur_id));

export const creerMatch = ({ id, joueur = null, lire = sb }) => {
  const moi = joueur?.id ?? null, m = creerMagasin(DEPART);
  let ouvert = false, volees = null, resultat = null, inscrits = null, fini = false, passage = 0;
  let listes = { messages: { serveur: [], locaux: [] }, reactions: { serveur: [], locaux: [] } };
  const demandes = {};

  const droit = async (session, amis, l) => {
    if (!session) return "introuvable";
    if (peutVoir(session, { moi, amis })) return "ok";
    inscrits ??= await lireInscrits([session.joueur1_id, session.joueur2_id], l);
    return Object.keys(inscrits).length ? "ok" : moi === null ? "visiteur" : "interdit";
  };
  // Le moteur reconnaît les volées par l'inscription au tournoi ; l'écran, lui, veut le compte
  // (photo, profil), ou null quand l'inscrit n'en a pas.
  const calculer = (session, lues, officiel, tournoi) => {
    const e = etatDuMatch({ session, volees: lues, duel: officiel?.duel ?? null, rencontre: officiel?.rencontre ?? (tournoi ? {} : null), maintenant: Date.now() });
    return tournoi ? { ...e, joueurs: e.joueurs.map((j) => ({ ...j, id: inscrits[j.id] ?? null })) } : e;
  };
  const affichee = (cle) => { const { serveur, locaux } = listes[cle]; return [...serveur, ...locaux.filter((x) => !serveur.some((y) => pareil(y, x)))]; };
  // Un envoi confirmé reste affiché jusqu'à une lecture commencée APRÈS lui : celles d'avant ne le connaissent pas.
  const recevoir = (cle, serveur, n) => { listes[cle] = { serveur, locaux: listes[cle].locaux.filter((x) => !(x.vu < n)) }; };

  const passer = async ({ signal, actuel, frais = false }) => {
    const l = (chemin) => lire(chemin, { signal }), n = ++passage;
    // Retour après une longue absence : ce score est vieux, on le dit sans attendre la réponse.
    if (Date.now() - (m.lire().lien.maj ?? Infinity) > PERIME) m.poser((e) => ({ ...e, lien: { ...e.lien, coupe: true } }));
    const suivre = () => Promise.all([lireVolees(id, l), lireMessages(id, l), lireReactions(id, l)].map(essai));
    // La première fois, on vérifie d'abord que ce joueur a le droit de regarder. Ensuite tout part
    // ensemble : score, volées, messages et réactions sont ceux du même instant.
    const avance = ouvert ? suivre() : null;
    let [s, a] = await Promise.all([lireSession(id, l), moi === null ? Promise.resolve([]) : mesAmis(moi, l, frais)].map(essai));
    let acces = s && a ? (await essai(droit(s.valeur, a.valeur, l)))?.valeur : null;
    // La liste d'amis peut avoir 2 minutes : on la relit avant de refuser un ami tout juste accepté.
    if (acces === "interdit" && !frais) { a = await essai(mesAmis(moi, l, true)); acces = a ? (await essai(droit(s.valeur, a.valeur, l)))?.valeur : null; }
    if (!actuel()) return null;
    if (acces && acces !== "ok") {   // retiré ou jamais permis : rien ne reste, même en mémoire
      ouvert = false; volees = null; listes = { messages: { serveur: [], locaux: [] }, reactions: { serveur: [], locaux: [] } };
      m.poser({ ...DEPART, etat: acces });
      return null;
    }
    if (!acces && !ouvert) throw new Error("match illisible");
    const [v, c, r] = await (avance || suivre());
    if (!actuel()) return null;
    ouvert = true;
    // Rien de neuf, pas même un message, tant que le droit de regarder n'est pas revérifié.
    if (c && acces) recevoir("messages", c.valeur, n);
    if (r && acces) recevoir("reactions", r.valeur, n);

    // Score et volées vont par deux : si l'un manque, on garde les deux d'avant. Seule exception,
    // des volées jamais lues : le score s'affiche quand même (« Chargement des volées… »).
    let bon = !!acces && (!!v || volees === null), coupe = !(acces && v && c && r), match = null, suite = null;
    const tournoi = !!inscrits && Object.keys(inscrits).length > 0;
    if (bon) {
      const session = s.valeur, lues = v?.valeur ?? null;
      match = calculer(session, lues, null, tournoi);
      if (joue(match)) resultat = null;
      else {
        const [d, x] = await Promise.all([lireResultat(session, tournoi, l), lireSuite(session, { moi, amis: a.valeur, tournoi, maintenant: Date.now() }, l)].map(essai));
        if (!actuel()) return null;
        resultat = d?.valeur ?? resultat; suite = x ? x.valeur : m.lire().suite; coupe ||= !d || !x;
        match = calculer(session, lues, resultat, tournoi);
        bon = !!d || match.etape === "fini";   // sans le résultat officiel, « interrompu » serait peut-être faux
      }
      if (bon) { volees = lues; retenirVu(id); }
    }
    m.poser((e) => ({
      ...e, etat: bon || e.match ? "ok" : "erreur", lien: { coupe, maj: bon ? Date.now() : e.lien.maj },
      ...(bon ? { match: garder(e.match, match), session: garder(e.session, s.valeur), tournoi, suite } : {}),
      messages: garder(e.messages, affichee("messages")), messagesLus: e.messagesLus || !!(c && acces), reactions: garder(e.reactions, affichee("reactions")),
    }));
    // Les photos, une fois par joueur. Trois essais : un compte supprimé ne répondra jamais.
    const qui = [...(match?.joueurs || []), ...listes.messages.serveur.map((x) => ({ id: x.joueur_id }))].map((x) => x.id).filter((x) => x && (demandes[x] ?? 0) < 3);
    qui.forEach((x) => { demandes[x] = (demandes[x] ?? 0) + 1; });
    connaitre({ ids: qui }, lire);

    // Match fini : encore un passage rapide, pour la dernière volée et le résultat officiel.
    const dejaFini = fini;
    if (bon) fini = !joue(match);
    return fini && dejaFini ? LENT : RAPIDE;
  };
  const boucle = creerBoucle(async (o) => {
    try { return await passer(o); } catch {
      if (o.actuel()) m.poser((e) => ({ ...e, etat: e.match ? "ok" : "erreur", lien: { ...e.lien, coupe: true } }));
      return RAPIDE;
    }
  });

  // ── Écrire : le message ou la réaction s'affiche tout de suite, et disparaît si l'envoi échoue ──
  const ecrire = async (cle, table, corps) => {
    const local = { ...corps, id: `local-${Date.now()}-${Math.random()}`, enAttente: true };
    const montrer = (f) => { listes[cle].locaux = f(listes[cle].locaux); m.poser((e) => (e.etat === "ok" ? { ...e, [cle]: garder(e[cle], affichee(cle)) } : e)); };
    montrer((l) => [...l, local]);
    try {
      const ligne = (await lire(table, { method: "POST", body: JSON.stringify(corps), signal: globalThis.AbortSignal?.timeout?.(PATIENCE) }))?.[0];
      montrer((l) => l.map((x) => (x === local ? { ...corps, id: ligne?.id ?? local.id, vu: passage } : x)));
    } catch (e) { montrer((l) => l.filter((x) => x !== local)); throw e; }
  };
  const enVol = new Map(), rates = new Map(), reposees = {};
  const envoyerMessage = (texte) => {
    const contenu = String(texte ?? "").trim().slice(0, MAX_MESSAGE);
    if (moi === null || m.lire().etat !== "ok" || !contenu) return Promise.reject(new Error(contenu ? "ce match n'est pas ouvert" : "message vide"));
    if (enVol.has(contenu)) return enVol.get(contenu);   // deux appuis = un seul message
    const envoi = (async () => {
      // Le réseau peut couper APRÈS l'enregistrement : au nouvel essai, on regarde d'abord s'il n'est pas déjà parti.
      const avant = rates.get(contenu), date = Date.now();
      if (avant && (await lire(`live_comments?session_id=eq.${id}&joueur_id=eq.${moi}&date=eq.${avant}&select=date`))?.length) boucle.lancer();
      else {
        rates.set(contenu, date);
        await ecrire("messages", "live_comments", { session_id: id, joueur_id: moi, joueur_pseudo: joueur.pseudo, joueur_photo: joueur.photo || null, contenu, date });
      }
      rates.delete(contenu);
    })().finally(() => enVol.delete(contenu));
    enVol.set(contenu, envoi);
    return envoi;
  };
  // Rend true si elle est partie, false si la même vient déjà de partir (une par type toutes les 3 s).
  const reagir = async (type) => {
    if (moi === null || m.lire().etat !== "ok") throw new Error("ce match n'est pas ouvert");
    if (Date.now() - (reposees[type] ?? 0) < REPOS_REACTION) return false;
    reposees[type] = Date.now();
    try { await ecrire("reactions", "live_reactions", { session_id: id, joueur_id: moi, type }); return true; }
    catch (e) { reposees[type] = 0; throw e; }
  };

  return {
    lire: m.lire, abonner: m.abonner, envoyerMessage, reagir,
    demarrer: () => { boucle.demarrer(); return boucle.arreter; },
    relire: () => {
      if (!m.lire().match) m.poser({ ...DEPART });
      return boucle.lancer({ frais: true });
    },
  };
};

// → { etat, match, session, tournoi, photos, lien, messages, messagesLus, reactions, suite, envoyerMessage, reagir, relire }
export const useMatch = (id, joueur) => {
  const moi = joueur?.id ?? null, suivi = useMemo(() => creerMatch({ id, joueur }), [id, moi]); // eslint-disable-line
  const e = useMagasin(suivi), { parId } = useAnnuaire(), { envoyerMessage, reagir, relire } = suivi;
  useEffect(() => suivi.demarrer(), [suivi]);
  const photos = useMemo(() => Object.fromEntries((e.match?.joueurs || []).filter((j) => j.id).map((j) => [j.id, parId[j.id]?.photo || null])), [e.match, parId]);
  // Le message garde la forme d'une ligne live_comments : la photo de l'auteur y est remise.
  const messages = useMemo(() => e.messages.map((x) => ({ ...x, joueur_photo: parId[x.joueur_id]?.photo ?? x.joueur_photo ?? null })), [e.messages, parId]);
  return { ...e, photos, messages, envoyerMessage, reagir, relire };
};
