// ── REVOIR UN TOURNOI ─────────────────────────────────────────────────────────
// Lecture seule : trois lectures, aucune écriture, aucune alerte. Ouvert depuis l'historique.
import { useMemo, useState } from "react";
import { Attente, Onglets, Panne } from "../profil/Composants";
import { dateLongue } from "../profil/formats.js";
import { useEtatEcran } from "../profil/memoire.js";
import { compterInscrits, direInscrits, personnesDe } from "./comptes.js";
import { useMoyennes, useTournoi } from "./donnees.js";
import { FicheEquipe } from "./FicheEquipe";
import { inscriptionDe } from "./Detail";
import { nbPoulesDe } from "./organiser.js";
import { CorpsPalmares, Points, usePalmares } from "./Palmares";
import { Avatar, Ecran, Rangee, useSous } from "./Pieces";
import { usePhotos } from "./photos.js";
import { dansTableau, piloter } from "./pilotage.js";
import { Poule } from "./Poules";
import { ListeTableau, sousEcran } from "./Tableau";

const Resultats = ({ c }) => { const p = usePalmares(c); return <><CorpsPalmares c={c} p={p}/><h2 className="tn-h2">Classement par points</h2><Points c={c} p={p}/></>; };
export const TournoiRevoir = ({ tournoiId, joueurConnecte = null, onRetour }) => {
  const page = `tournoi-revoir-${tournoiId}`, d = useTournoi(tournoiId, { suivre: false }), { tournoi, joueurs, matchs } = d, { sous, ouvrir, fermer } = useSous(page), [onglet, setOnglet] = useEtatEcran(page, "onglet", null), [fiche, setFiche] = useState(null);
  const photos = usePhotos(tournoiId, joueurs), stats = useMoyennes(joueurs, matchs), nom = (id) => joueurs.find((j) => j.id === id)?.nom || "À définir";
  const pilotage = useMemo(() => piloter({ matchs: [], candidats: [] }), []);
  if (d.etat === "charge") return <Ecran titre="Tournoi" onRetour={onRetour}><Attente hauteurs={[150, 84, 84]} texte="Chargement du tournoi"/></Ecran>;
  if (d.etat === "panne") return <Ecran titre="Tournoi" onRetour={onRetour}><Panne texte="Le tournoi n'a pas pu être chargé." onReessayer={d.relire}/></Ecran>;
  if (d.etat === "absent") return <Ecran titre="Tournoi introuvable" onRetour={onRetour}><div className="tn-carte"><p>Ce tournoi n'existe plus.</p></div></Ecran>;
  const doublette = tournoi.format === "doublette", tableau = matchs.some(dansTableau), maLigne = inscriptionDe(joueurs, joueurConnecte?.id);
  const c = { tournoi, joueurs, matchs, photos, stats, pilotage, doublette, mots: doublette ? "équipes" : "joueurs", nbQual: tournoi.nb_qualifies || 2, nbCibles: tournoi.nb_cibles || 2, estOrga: false, peutJouer: false, lectureSeule: true, verrouPoules: true, maLigne, nom, equipe: (id) => joueurs.find((j) => j.id === id) || null, voirEquipe: setFiche, page, sous, ouvrir, fermer, dansTableau };
  const fenetre = fiche != null && <FicheEquipe c={c} id={fiche} onFermer={() => setFiche(null)}/>, autre = sousEcran(c); if (autre) return <>{autre}{fenetre}</>;
  const info = <p className="tn-note">{[dateLongue(tournoi.date), tournoi.mode || "501", direInscrits(compterInscrits(joueurs, tournoi.format)), tournoi.createur_pseudo && `organisé par ${tournoi.createur_pseudo}`].filter(Boolean).join(" · ")}</p>;
  if (!matchs.length) return (
    <Ecran titre={tournoi.nom} onRetour={onRetour}>{info}
      <div className="tn-carte"><p>Ce tournoi n'a jamais été lancé : aucune poule n'a été tirée.</p></div>
      {joueurs.length > 0 && <><h2 className="tn-h2">Inscrits</h2><div className="tn-liste large">{joueurs.map((j) => <Rangee key={j.id} marque={<Avatar nom={j.nom} photo={photos[j.id]}/>} titre={j.nom} sous={doublette ? personnesDe(j, true).map((p) => p.nom).join(" et ") : null}/>)}</div></>}{fenetre}</Ecran>
  );
  const liste = [["poules", "Poules"], tableau && ["tableau", "Tableau"], ["resultats", "Résultats"]].filter(Boolean).map(([cle, n]) => ({ cle, nom: n })), actif = liste.some((l) => l.cle === onglet) ? onglet : tableau ? "tableau" : "poules";
  return (
    <Ecran titre={tournoi.nom} onRetour={onRetour}>{info}
      {tournoi.statut !== "termine" && <p className="tn-alerte">Ce tournoi n'est pas terminé : voici où il en est.</p>}
      <Onglets nom="Le tournoi" liste={liste} actif={actif} onChange={setOnglet} panneau="tn-revoir"/>
      <div id="tn-revoir" role="tabpanel" aria-label={liste.find((l) => l.cle === actif).nom} className="tn-liste">
        {actif === "poules" ? <div className="tn-colonnes">{Array.from({ length: nbPoulesDe(joueurs) }, (_, i) => <Poule key={i} c={c} g={i + 1} seule/>)}</div>
          : actif === "tableau" ? <><ListeTableau c={c}/><Rangee cible="arbre" image="tp-tableau" titre="L'arbre du tableau" sous="Vue d'ensemble" action="Voir" onClick={() => ouvrir("arbre")}/></> : <Resultats c={c}/>}
      </div>{fenetre}
    </Ecran>
  );
};
