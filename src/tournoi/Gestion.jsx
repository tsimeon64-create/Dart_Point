// ── GÉRER LE TOURNOI ──────────────────────────────────────────────────────────
// Tout ce qui défait quelque chose est ici, à l'écart des boutons du match, et se confirme.
import { Fenetre } from "../profil/Composants";
import { pluriel } from "./comptes.js";
import { Contre, Rangee } from "./Pieces";
import { avantCloture } from "./resultats.js";
import { nomDuMatch, vraiMatch } from "./pilotage.js";

export const Gestion = ({ c, onFermer }) => {
  const { tournoi, matchs } = c, s = tournoi.statut, { fini, reste } = avantCloture(matchs), apres = (f) => () => { onFermer(); f(); };
  return (
    <Fenetre titre="Gérer le tournoi" onFermer={onFermer} classe="tn">
      <p className="tn-sous">{tournoi.nom} · code {tournoi.code}</p>
      {["poules", "eliminatoires"].includes(s) && <>
        <button type="button" className="tn-bouton contour" onClick={apres(c.suivreEnDirect)}>Suivre en direct</button>
        <button type="button" className="tn-bouton contour" onClick={apres(c.libererCibles)}>Débloquer les cibles</button>
        <p className="tn-sous">À utiliser si un match terminé garde une cible (téléphone éteint, appli fermée).</p></>}
      {s === "poules" && <><button type="button" className="tn-bouton contour" onClick={apres(c.revenirInscriptions)}>Revenir aux inscriptions</button><p className="tn-sous">Pour ajouter ou retirer {c.doublette ? "une équipe" : "un joueur"}. Les poules seront tirées de nouveau.</p></>}
      {s === "eliminatoires" && <><button type="button" className="tn-bouton contour" onClick={apres(c.revenirPoules)}>Revenir aux poules</button><p className="tn-sous">Le tableau est effacé, les scores de poule et les barrages sont gardés.</p></>}
      {s === "eliminatoires" && !fini && <><button type="button" className="tn-bouton contour" onClick={apres(c.arreter)}>Terminer avant la fin</button><p className="tn-sous">{pluriel(reste.length, "match ne sera pas joué", "matchs ne seront pas joués")}. La liste s'affiche avant de confirmer.</p></>}
      <button type="button" className="tn-bouton danger" onClick={apres(c.supprimer)}>Supprimer le tournoi</button>
    </Fenetre>
  );
};

// Clôture anticipée : ce qui ne sera pas joué, noir sur blanc.
export const Arret = ({ c, enCours, onConfirmer, onFermer }) => {
  const { reste, finaleJouee } = avantCloture(c.matchs);
  return (
    <Fenetre titre="Terminer avant la fin ?" onFermer={onFermer} classe="tn">
      <p>{pluriel(reste.length, "match ne sera pas joué", "matchs ne seront pas joués")}{finaleJouee ? "." : ", dont la grande finale : il n'y aura pas de champion."}</p>
      <div className="tn-liste" style={{ maxHeight: "44vh", overflowY: "auto" }}>{reste.map((m) => <Rangee key={m.id} titre={vraiMatch(m) ? <Contre a={c.nom(m.joueur1_id)} b={c.nom(m.joueur2_id)}/> : "Adversaires pas encore connus"} sous={nomDuMatch(m, c.matchs)}/>)}</div>
      <button type="button" className="tn-bouton" onClick={onFermer}>Continuer le tournoi</button>
      <button type="button" className="tn-bouton danger" disabled={enCours} onClick={onConfirmer}>{enCours ? "Clôture…" : "Terminer quand même"}</button>
    </Fenetre>
  );
};
