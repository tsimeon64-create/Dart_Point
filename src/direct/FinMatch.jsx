// ── LE MATCH N'EST PLUS EN DIRECT : bilan d'une fin prouvée, ou coupure ─────────
import { VIDE, duree, nombre } from "../profil/formats.js";
import { pageDirect } from "../comptoir/route.js";
import { phrase } from "./recit.js";
import { FaceAFace, Visages, heure } from "./Tableau";

const Boutons = ({ suite, texteSuite, setPage, onComptoir, children }) => (
  <div className="dl-boutons">
    {suite && <button type="button" className="rf-bouton plein" onClick={() => setPage(pageDirect(suite))}>{texteSuite}</button>}
    {children}
    <button type="button" className="rf-bouton contour plein" onClick={onComptoir}>Retour au Comptoir</button>
  </div>
);

export const FinMatch = ({ match, session, photos, suite, setPage, repere, onManches, onComptoir }) => {
  const { joueurs: [a, b], format, mode, partiel, bot } = match;
  const fin = match.volees.some((v) => v.date) ? match.derniereActivite : null;   // sans volée datée, ce serait l'heure de début
  const ligne = (nom, lire, decimales) => [nom, nombre(lire(a.stats), decimales), nombre(lire(b.stats), decimales)];
  // L'heure de début repart à zéro quand une partie est reprise : la durée serait fausse.
  const minutes = !partiel && fin && session?.debut ? (fin - session.debut) / 60000 : 0;
  const vides = match.depart !== null && [a, b].some((j) => !j.stats.complet);
  return (
    <section className={`pf-carte dl-fin${match.resultat.gagnant !== null ? " gagne" : ""}`} aria-label="Résultat du match">
      <p className="pf-leg">{[mode, format.manches > 1 && format.texte, minutes >= 1 && duree(minutes), fin && `fini vers ${heure(fin)}`].filter(Boolean).join(" · ")}</p>
      <h1>{phrase(match)}</h1>
      <div ref={repere}><Visages match={match} photos={photos} setPage={setPage}/></div>
      {match.depart !== null && <FaceAFace match={match} lignes={[
        ligne("Moyenne par volée", (s) => s.moyenne, 1), ligne("180", (s) => s.s180), ligne("Meilleure finition", (s) => s.finitions.meilleure), ligne("Busts", (s) => s.busts),
      ]}/>}
      {vides && <p className="pf-mini">{bot !== null ? `${VIDE} : les volées du bot ne sont pas transmises.` : `${VIDE} : une partie des volées n'a pas été transmise.`}</p>}
      {/* Le match est gagné : une session plus récente entre eux est un AUTRE match, pas une reprise. */}
      <Boutons suite={suite} texteSuite="Voir leur nouveau match" setPage={setPage} onComptoir={onComptoir}>
        {match.depart !== null && <button type="button" className={`rf-bouton plein${suite ? " contour" : ""}`} onClick={onManches}>Revoir les manches</button>}
      </Boutons>
    </section>
  );
};

// Fermeture de l'appli, abandon non enregistré, silence de 2 h : on ne sait pas qui a gagné, on le dit.
export const Interrompu = ({ suite, setPage, onComptoir }) => (
  <section className="pf-carte dl-coupure" aria-label="Retransmission interrompue">
    <h2 className="pf-h2">Retransmission interrompue</h2>
    <p>{suite ? "Ces deux joueurs ont lancé une nouvelle retransmission. Au-dessus, le dernier score connu ici." : "Au-dessus, le dernier score connu. On ne sait pas comment la partie s'est finie, donc aucun vainqueur n'est annoncé."}</p>
    <Boutons suite={suite} texteSuite="Voir leur match en cours" setPage={setPage} onComptoir={onComptoir}/>
  </section>
);
