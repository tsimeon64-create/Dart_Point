// ── D'UN MATCH DU TOURNOI AU SCOREUR, ET RETOUR ───────────────────────────────
import { useEffect, useMemo, useState } from "react";
import { Scoreur } from "../AppJeux";
import { Attente, Panne, useVivant } from "../profil/Composants";
import { alerter, confirmer } from "../uiConfirm.jsx";
import { dbTP } from "./base.js";
import { envoyerFin, garderFin, oublierFin } from "./enAttente.js";
import { Ecran } from "./Pieces";
import { gagnantDe } from "./saisie.js";
import { scoreVu } from "./resultats.js";

const REFUS = {
  annule: "Ce match a été annulé par l'organisateur.\nLe résultat n'est pas compté.",
  change: "Ce match a changé.\nL'organisateur a modifié le tableau pendant la partie : le résultat n'est pas compté.",
  bloque: "Le vainqueur ne peut plus changer.\nLe match suivant a déjà été joué avec l'ancien résultat.",
};
export const ScoreurPotesWrapper = ({ matchId, setPage }) => {
  const [d, setD] = useState({ etat: "charge" }), [suivi, setSuivi] = useState(null), [essai, setEssai] = useState(0), vivant = useVivant();
  useEffect(() => {
    let la = true;
    (async () => {
      const match = await dbTP.getMatch(matchId);
      if (!match) return { etat: "absent" };
      const [joueurs, tournoi] = await Promise.all([dbTP.getJoueurs(match.tournoi_id), dbTP.getTournoi(match.tournoi_id)]);
      const j1 = joueurs?.find((j) => j.id === match.joueur1_id), j2 = joueurs?.find((j) => j.id === match.joueur2_id);
      return tournoi && j1 && j2 ? { etat: "ok", match, tournoi, j1, j2 } : { etat: "absent", tid: match.tournoi_id };
    })().then((x) => { if (la) setD(x); }, (e) => { if (la) setD({ etat: e?.status === 400 ? "absent" : "panne" }); });
    return () => { la = false; };
  }, [matchId, essai]);
  const { match, tournoi, j1, j2 } = d, sortir = () => setPage(match || d.tid ? `tournoi-potes-${match?.tournoi_id || d.tid}` : "tournois-potes");
  const duel = useMemo(() => (d.etat !== "ok" ? null : {
    id: `potes-${matchId}`, mode: match.phase === "barrage" ? "701" : tournoi.mode || "501", manches: match.manches_max || 2,
    challenger_pseudo: j1.nom, defie_pseudo: j2.nom, challenger_id: j1.id, defie_id: j2.id,
    // Les COMPTES des joueurs, pour leurs raccourcis : challenger_id et defie_id sont des INSCRIPTIONS au
    // tournoi (le direct et le résultat en dépendent). Une doublette n'a pas de compte unique.
    challenger_compte_id: tournoi.format === "doublette" ? null : j1.joueur_id || null, defie_compte_id: tournoi.format === "doublette" ? null : j2.joueur_id || null,
  }), [d.etat, match, tournoi, j1, j2, matchId]);

  const envoyer = async (fin, garde, vu) => {
    const dire = (x) => { if (vivant.current) setSuivi(x); };
    dire({ etat: "envoi" });
    try {
      const r = await envoyerFin(fin, vu);
      if (r.etat === "ok") { dire({ etat: r.deja ? "deja" : "ok" }); return; }
      if (r.etat !== "conflit") { dire(null); await alerter(REFUS[r.etat]); return; }
      const autre = r.match, qui = autre.gagnant_id === j1.id ? j1.nom : j2.nom;
      const garder = await confirmer(`Un score existe déjà\n${qui} gagne ${scoreVu(autre, autre.gagnant_id).join(" - ")} : ce score a été saisi pendant votre partie.\nVotre partie se termine sur ${j1.nom} ${fin.score1} - ${fin.score2} ${j2.nom}.`, { ok: "Garder le score saisi", annuler: "Le remplacer par le nôtre" });
      if (garder === false) { await envoyer(fin, garde, autre); return; }
      oublierFin(match.id);
      dire({ etat: "deja", source: "base", gagnantIdx: autre.gagnant_id === j1.id ? 0 : 1, manches: [], scores: [autre.score1, autre.score2], moyennes: [autre.moy_j1, autre.moy_j2] });
    } catch { dire({ etat: "echec", fragile: !garde, onReessayer: () => envoyer(fin, garde, vu) }); }
  };
  const onResultat = ({ gagnantNom, scoreC, scoreD, moyC, moyD, manchesDetail, sessionId }) => {
    // Le vainqueur est celui qui a le plus de manches : juste même si les deux équipes portent le même nom.
    const [score1, score2] = scoreC !== scoreD ? [scoreC, scoreD] : gagnantNom === j1.nom ? [scoreC + 1, scoreD] : [scoreC, scoreD + 1];
    const extra = {}, arrondi = (n) => Math.round(Number(n) * 100) / 100;
    if (Number.isFinite(Number(moyC))) extra.moy_j1 = arrondi(moyC);
    if (Number.isFinite(Number(moyD))) extra.moy_j2 = arrondi(moyD);
    if (Array.isArray(manchesDetail) && manchesDetail.length) extra.manches_detail = manchesDetail;
    if (sessionId) extra.session_id = sessionId;
    const fin = { match, score1, score2, gagnant_id: gagnantDe(match, score1, score2), extra, le: Date.now() };
    envoyer(fin, garderFin(fin));
  };
  if (d.etat === "charge") return <Ecran titre="Le match arrive" onRetour={sortir}><Attente hauteurs={[150, 90]} texte="Chargement du match"/></Ecran>;
  if (d.etat === "panne") return <Ecran titre="Match" onRetour={sortir}><Panne texte="Le match n'a pas pu être chargé." onReessayer={() => { setD({ etat: "charge" }); setEssai((n) => n + 1); }}/></Ecran>;
  if (d.etat === "absent") return <Ecran titre="Match introuvable" onRetour={sortir}><div className="tn-carte"><p>Ce match n'existe plus, ou ses adversaires ne sont pas encore connus.</p></div></Ecran>;
  return <Scoreur duel={duel} onResultat={onResultat} suivi={suivi} onQuitter={sortir} setPage={setPage}/>;
};
