// ── SAISIR OU CORRIGER UN SCORE ───────────────────────────────────────────────
// Les scores possibles en un geste, les compteurs pour ceux qui préfèrent. Rien n'est changé à l'écran tant
// que le serveur n'a pas répondu, et une coupure garde la saisie.
import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Fenetre, useEnvoi, useVivant } from "../profil/Composants";
import { dbTP } from "./base.js";
import { lieuDuMatch } from "./Matchs";
import { avecDelai, consequences, direSuite, enregistrerScore, gagnantDe, scoresPossibles, scoreValide } from "./saisie.js";
import { scoreVu } from "./resultats.js";
import { seJoue } from "./pilotage.js";

export const FenetreScore = ({ c, match, onFermer }) => {
  // `vu` : le match tel que cette fenêtre l'a montré. Si un autre téléphone a écrit entre-temps, on le dit avant de remplacer.
  const [vu, setVu] = useState(match), fini = match.statut === "termine", max = match.manches_max || 2;
  const [s, setS] = useState(fini ? [match.score1 || 0, match.score2 || 0] : [0, 0]), [panne, setPanne] = useState(null), [autre, setAutre] = useState(null), [enCours, envoyer] = useEnvoi(), vivant = useVivant();
  const { matchs, joueurs, nom, nbQual, live } = c, noms = [nom(match.joueur1_id), nom(match.joueur2_id)], ok = scoreValide(s[0], s[1], max);
  const suite = ok ? consequences({ match: vu, score1: s[0], score2: s[1], matchs: matchs.map((m) => (m.id === vu.id ? vu : m)), joueurs, nbQual, live }) : { lignes: [], bloque: null, change: false };
  const correction = vu.statut === "termine", inchange = correction && ok && !suite.change;
  const poser = (x) => { setS(x); setPanne(null); };
  const valider = () => envoyer(async () => {
    setPanne(null);
    try {
      const r = await avecDelai(enregistrerScore(dbTP, { match, score1: s[0], score2: s[1], vu }));
      if (r.etat === "ok") {
        await c.relire();
        c.annoncer([`Score enregistré : ${noms[0]} ${s[0]} - ${s[1]} ${noms[1]}.`, ...direSuite({ ...r.match, gagnant_id: gagnantDe(r.match, s[0], s[1]) }, matchs, nom).map((t) => `${t}.`), r.tableauLance && "Le tableau est déjà lancé : le classement des poules ne change plus."].filter(Boolean).join(" "));
        if (vivant.current) onFermer(); return;
      }
      c.relire(); if (!vivant.current) return;
      if (r.etat === "conflit") setAutre(r.match);
      else setPanne({ annule: "Ce match n'existe plus : l'organisateur a changé le tournoi.", change: "Ce match a changé pendant la saisie. Ferme cette fenêtre et regarde le tableau à jour.", bloque: "Le match suivant a déjà été joué avec l'ancien vainqueur : on ne peut plus l'inverser." }[r.etat]);
    } catch { if (vivant.current) setPanne("Pas de réponse du serveur. Ton score est gardé ici : touche de nouveau le bouton. L'appli vérifiera d'abord ce qui est déjà enregistré, rien ne comptera deux fois."); }
  });
  const scores = scoresPossibles(max), moitie = [scores.filter(([a, b]) => a > b), scores.filter(([a, b]) => b > a).reverse()];

  if (autre) {
    const v = scoreVu(autre, autre.gagnant_id);
    return (
      <Fenetre titre="Un score existe déjà" onFermer={onFermer} classe="tn">
        <p>Pendant ta saisie, un autre téléphone a enregistré : <b>{nom(autre.gagnant_id)} gagne {v.join(" - ")}</b>.</p>
        <p className="tn-sous">Ta saisie : {noms[0]} {s[0]} - {s[1]} {noms[1]}.</p>
        <button type="button" className="tn-bouton" onClick={onFermer}>Garder le score enregistré</button>
        <button type="button" className="tn-bouton contour" onClick={() => { setVu(autre); setAutre(null); }}>Revoir et remplacer par le mien</button>
      </Fenetre>
    );
  }
  return (
    <Fenetre titre={correction ? "Corriger le score" : "Saisir le score"} onFermer={enCours ? () => {} : onFermer} classe="tn">
      <p className="tn-sous">{lieuDuMatch(match, matchs)} · {match.phase === "barrage" ? "701" : c.tournoi.mode || "501"} · Premier à {max} manche{max > 1 ? "s" : ""}{correction && ` · Score enregistré : ${vu.score1} - ${vu.score2}`}</p>
      {!correction && seJoue(match, live) && <p className="tn-alerte">Ce match est ouvert sur un téléphone en ce moment. Saisis le score ici seulement s'il ne sera pas terminé là-bas.</p>}
      <fieldset disabled={enCours} style={{ minWidth: 0, margin: 0, padding: 0, border: 0 }}>
        <legend className="rf-cache">Le score en manches</legend>
        <div className="tn-scores">{[0, 1].map((i) => {
          const gagne = ok && s[i] > s[1 - i];
          return (
            <section key={i} className={gagne ? "gagne" : ""} aria-label={noms[i]}>
              <h3>{noms[i]}<small>{gagne ? "Vainqueur" : ""}</small></h3>
              <div className="tn-raccourcis">{moitie[i].map((x) => <button key={x.join()} type="button" aria-pressed={s[0] === x[0] && s[1] === x[1]} aria-label={`${noms[i]} gagne ${x[i]} à ${x[1 - i]}`} onClick={() => poser(x)}>{x[i]} - {x[1 - i]}</button>)}</div>
              <div className="tn-main" role="group" aria-label={`Manches de ${noms[i]}`}>
                <button type="button" className="tn-pas" aria-label={`Une manche de moins pour ${noms[i]}`} aria-disabled={s[i] <= 0 || undefined} onClick={() => s[i] > 0 && poser(s.map((v, k) => (k === i ? v - 1 : v)))}><Minus size={18} aria-hidden="true"/></button>
                <output aria-live="polite">{s[i]}</output>
                <button type="button" className="tn-pas" aria-label={`Une manche de plus pour ${noms[i]}`} aria-disabled={s[i] >= max || undefined} onClick={() => s[i] < max && poser(s.map((v, k) => (k === i ? v + 1 : v)))}><Plus size={18} aria-hidden="true"/></button>
              </div>
            </section>
          );
        })}</div>
      </fieldset>
      {!ok && <p className="tn-sous" role="status">{s[0] === max && s[1] === max ? "Il faut un seul vainqueur." : `Le vainqueur doit avoir ${max} manche${max > 1 ? "s" : ""}, et l'autre moins.`}</p>}
      {suite.bloque && <p className="tn-alerte grave" role="alert">{suite.bloque}</p>}
      {!suite.bloque && suite.lignes.length > 0 && <div className="tn-alerte" role="status"><b>Ce que cette correction change</b><ul className="tn-puces">{suite.lignes.map((t) => <li key={t}>{t}</li>)}</ul></div>}
      {panne && <p className="tn-alerte grave" role="alert">{panne}</p>}
      <button type="button" className="tn-bouton" disabled={!ok || enCours || !!suite.bloque || inchange} onClick={valider}>{enCours ? "Enregistrement…" : !ok ? "Choisis un score" : inchange ? "Score déjà enregistré" : panne ? `Réessayer : ${s[0]} - ${s[1]}` : `${correction ? "Corriger" : "Enregistrer"} : ${s[0]} - ${s[1]}`}</button>
    </Fenetre>
  );
};
