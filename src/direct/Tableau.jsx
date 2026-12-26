// ── LE TABLEAU D'UN MATCH REGARDÉ ──────────────────────────────────────────────
// Deux colonnes qui ne bougent jamais : joueur 1 à gauche en orange, joueur 2 à droite en bleu.
// La couleur est toujours doublée d'un texte ou d'une forme. Tout vient de l'état (etat.js).
import { Fragment } from "react";
import { Target, Trophy } from "lucide-react";
import { Avatar } from "../refonte/Avatar";
import { VIDE, nombre } from "../profil/formats.js";
import { pageJoueur } from "../profil/liens.js";
import { nomsDe, sansDetail } from "./ManchesDirect";
import { ecrireSortie } from "./finition.js";
import { phrase } from "./recit.js";

export const heure = (t) => (t ? new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : null);
const Cache = ({ children }) => <span className="rf-cache">{children}</span>;

// Photo et pseudo ouvrent le profil. Un inscrit de tournoi sans compte n'en a pas : pas de bouton mort.
const Visage = ({ match, i, photos, setPage }) => {
  const j = match.joueurs[i], C = j.id ? "button" : "div", gagne = match.resultat?.gagnant === i;
  return (
    <C className={`dl-visage j${i + 1}`} title={j.pseudo} {...(j.id ? { type: "button", onClick: () => setPage(pageJoueur(j.id)), "aria-label": `Profil de ${j.pseudo}` } : {})}>
      <Avatar joueur={{ pseudo: j.pseudo, photo: photos?.[j.id] }}>{gagne && <span className="dl-coupe"><Trophy size={16} aria-hidden="true"/></span>}</Avatar>
      <span className="dl-nom"><b>{j.pseudo}</b>{(gagne || match.bot === i) && <small>{[gagne && "Vainqueur", match.bot === i && "Bot"].filter(Boolean).join(" · ")}</small>}</span>
    </C>
  );
};
// Les deux joueurs et les manches gagnées entre eux : le même haut pour le direct et pour le bilan.
export const Visages = ({ match, photos, setPage }) => {
  const [a, b] = match.joueurs;
  return (
    <div className="dl-visages">
      <Visage match={match} i={0} photos={photos} setPage={setPage}/>
      <p className="dl-manches"><Cache>Manches gagnées : {a.pseudo} {a.manches}, {b.pseudo} {b.manches}</Cache>
        <strong aria-hidden="true">{a.manches}<i>:</i>{b.manches}</strong><span aria-hidden="true">manches</span></p>
      <Visage match={match} i={1} photos={photos} setPage={setPage}/>
    </div>
  );
};

// « 60 · Dernière volée · Bust ». lignes : [libellé, valeur 1, valeur 2, précision, côté le plus récent]
export const FaceAFace = ({ match, lignes }) => (
  <table className="dl-face">
    <tbody>{lignes.map(([nom, a, b, note, recent = null]) => (
      <tr key={nom}>
        {[a, b].map((valeur, i) => (
          <Fragment key={i}>
            {i === 1 && <th scope="row">{nom}{note && <small>{note}</small>}</th>}
            <td className={`j${i + 1}${recent === i ? " recent" : ""}`}><Cache>{match.joueurs[i].pseudo} : </Cache>{valeur}{recent === i && <Cache>, la plus récente</Cache>}</td>
          </Fragment>
        ))}
      </tr>
    ))}</tbody>
  </table>
);

// Un zéro, un bust, une volée pas encore jouée et une volée jamais transmise se lisent différemment.
const derniereDe = (match, i) => {
  const v = match.volees.filter((x) => x.joueur === i).pop();
  if (!v) return <em>{i === match.bot ? "non transmise" : match.joueurs[i].stats.complet ? "pas encore" : "inconnue"}</em>;
  return v.bust ? "Bust" : <>{nombre(v.marque)}{v.finition && <small>manche gagnée</small>}</>;
};

const sansTour = (match) => (match.depart === null ? sansDetail(match) : match.bot !== null ? "Contre un bot, le tour n'est pas transmis"
  : match.etape === "attente" ? "Premier lanceur pas encore connu" : "Tour pas encore connu");

// `repere` : la partie dont la disparition, au défilement, fait apparaître le score compact.
export const Tableau = ({ match, photos, setPage, repere }) => {
  const { joueurs, auTour, derniere, etape, depart, mode } = match, joue = etape === "en_cours" || etape === "attente";
  return (
    <section className="pf-carte dl-tableau" aria-label="Score">
      <h1 className="rf-cache">{joueurs[0].pseudo} contre {joueurs[1].pseudo}, {mode}</h1>
      <Visages match={match} photos={photos} setPage={setPage}/>
      <div ref={repere}>
        {depart !== null && <div className="dl-restes">
          {joueurs.map((j, i) => (
            <p key={i} className={`dl-reste j${i + 1}${auTour === i ? " actif" : ""}`}>
              <Cache>{j.pseudo} : </Cache><strong key={j.reste ?? "x"}>{j.resteConnu ? nombre(j.reste) : VIDE}</strong>
              <span>{j.resteConnu ? (j.reste >= 2 ? "points restants" : "point restant") : "reste inconnu"}</span>
            </p>
          ))}
        </div>}
        {joue && (auTour === null ? <p className="dl-tour">{sansTour(match)}</p>
          : <p className={`dl-tour actif j${auTour + 1}`}><Target size={18} aria-hidden="true"/><span>À la cible · <b>{joueurs[auTour].pseudo}</b></span></p>)}
      </div>
      {depart !== null && <FaceAFace match={match} lignes={[
        ["Dernière volée", derniereDe(match, 0), derniereDe(match, 1), derniere?.date ? `à ${heure(derniere.date)}` : null, derniere?.joueur],
        ["Moyenne par volée", nombre(joueurs[0].stats.moyenne, 1), nombre(joueurs[1].stats.moyenne, 1)],
      ]}/>}
    </section>
  );
};

// Sous le tableau : ce qui peut se passer à la prochaine volée. Sinon, ce qui vient de se passer.
export const Enjeu = ({ match }) => {
  const c = match.chances;
  if (!c) return <p className="pf-carte dl-enjeu">{phrase(match)}</p>;
  const nom = nomsDe(match)[c.joueur], moi = match.joueurs[c.joueur], lui = match.joueurs[1 - c.joueur];
  const quoi = c.match ? "gagner le match" : moi.manches + 1 === lui.manches ? "égaliser" : "gagner la manche";
  return (
    <div className={`pf-carte dl-enjeu chance j${c.joueur + 1}`}>
      <p><b>{nom}</b> peut {quoi} sur cette volée</p>
      {c.sortie && <p className="dl-sortie">Sortie conseillée en double : <b>{ecrireSortie(c.sortie)}</b></p>}
    </div>
  );
};

// Le même score, en une ligne, quand le grand a défilé. Muet pour un lecteur d'écran : le grand
// tableau est toujours dans la page.
export const Compact = ({ match, visible, mesure }) => (
  <div ref={mesure} className="dl-compact" data-visible={visible ? "oui" : undefined} aria-hidden="true">
    {match.joueurs.map((j, i) => (
      <Fragment key={i}>
        {i === 1 && <span className="dl-compact-manches">{match.joueurs[0].manches}<i>:</i>{j.manches}</span>}
        <span className={`dl-compact-joueur j${i + 1}${match.auTour === i ? " actif" : ""}`}>
          <span>{j.pseudo}</span>{match.resultat?.gagnant === i ? <Trophy size={18}/> : match.depart !== null && !match.resultat && <strong>{j.resteConnu ? nombre(j.reste) : VIDE}</strong>}
        </span>
      </Fragment>
    ))}
  </div>
);
