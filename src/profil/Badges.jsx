// ── BADGES ET EXPÉRIENCE ───────────────────────────────────────────────────────
// La collection elle-même (médailles, filtres, détail) est dans src/badges/.
import { getNiveauXP } from "../AppJoueurs";
import { Collection } from "../badges/Collection";
import { Attente, Deplier, Lignes, Panne, Perime } from "./Composants";
import { mesBadges } from "./donnees.js";
import { accord, nombre } from "./formats.js";

export const PanneauBadges = ({ joueur, lecture, base, estMoi, onJouer }) => {
  if (lecture.etat === "charge") return <Attente hauteurs={[120, 260, 260]} texte="Chargement des badges…"/>;
  if (lecture.etat === "erreur") return <Panne texte="Impossible de charger les badges." onReessayer={lecture.relire}/>;
  const { valeurs, tournois } = lecture.valeur, acquis = estMoi ? mesBadges(joueur.id, lecture.valeur.acquis) : lecture.valeur.acquis, x = getNiveauXP(joueur.xp || 0);
  const plus = (n, min = 0) => (n > min ? nombre(n) : null), gagnes = valeurs.nbTournoisGagnes, serie = valeurs.meilleureSerieW;
  return (
    <div className="pf-col">
      {!base.ancien && <Perime lecture={lecture}/>}
      <Collection joueur={joueur} acquis={acquis} valeurs={valeurs} duels={base.valeur?.duels} estMoi={estMoi}>
        {!acquis.length && <p className="pf-leg" style={{ marginTop: 10 }}>{estMoi ? "Aucun badge pour l'instant. Le premier arrive dès ton premier match." : "Aucun badge pour l'instant."}</p>}
        {!acquis.length && estMoi && <button type="button" className="rf-bouton plein" style={{ marginTop: 10 }} onClick={onJouer}>Jouer ma première partie</button>}
        <Deplier titre={`Niveau ${nombre(x.niveau)} · ${x.titre}`}>
          <p style={{ fontWeight: 700 }}>{nombre(x.xp)} XP {estMoi ? "gagnés" : "au total"}</p>
          <div className="pf-jauge doree" role="progressbar" aria-label="Progression vers le prochain niveau" aria-valuemin={0} aria-valuemax={100} aria-valuenow={x.progres}><span style={{ width: `${x.progres}%` }}/></div>
          <p className="pf-leg">{x.palierProchain == null ? "Niveau le plus haut atteint" : `Encore ${nombre(x.restant)} XP pour le niveau ${nombre(x.niveau + 1)}${x.prochainTitre !== x.titre ? ` · ${x.prochainTitre}` : ""}`}</p>
        </Deplier>
        {(gagnes > 0 || tournois > 0 || serie > 0) && (
          <Deplier titre="Palmarès">
            <Lignes lignes={[[accord(gagnes, "Tournoi gagné", "Tournois gagnés"), plus(gagnes)], [accord(tournois, "Tournoi joué", "Tournois joués"), plus(tournois)],
              ["Meilleure série de victoires", plus(serie)], ["Record de DRIX", plus(valeurs.maxDrix, 1000)]]}/>
          </Deplier>
        )}
      </Collection>
    </div>
  );
};
