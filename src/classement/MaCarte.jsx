// « Mon classement » : ma place, mon score et le chemin vers le grade suivant, ouverte d'office.
import { compte, nombre, rangEcrit, signe } from "../profil/formats.js";
import { Deplier, Jauge, Lignes } from "../profil/Composants";
import { demanderConnexion } from "../refonte/destination";
import { Blason } from "./Blason";
import { DRIX_DEPART, GRADE_MAX, progressionDe } from "./grades.js";
import { objectif, projection } from "./calculs.js";
import { Grade, placesEcrites } from "./Pieces";

const Progres = ({ drix }) => {
  const p = progressionDe(drix);
  return <div className="cl-progres"><Jauge p={p} dedansDes={30}><p>{p.prochain ? <>{nombre(p.restant)} DRIX avant <b>{p.prochain.titre}</b></> : GRADE_MAX}</p></Jauge></div>;
};

// Les DRIX sont des nombres entiers : « passer devant » demande un point de plus que le voisin.
const Objectif = ({ o }) => {
  const nom = <b>{o.voisin?.pseudo}</b>;
  if (o.type === "seul") return <p>Personne d'autre n'est classé ici pour l'instant.</p>;
  if (o.type === "tete") return <p>{o.egalite ? <>Tu partages la tête avec {nom}, au même score.</> : <>Tu es en tête, avec <b>{nombre(o.avance)} DRIX</b> d'avance sur {nom}.</>}</p>;
  return (<>
    {o.egalite ? <p>À égalité avec {nom}.<br/><b>1 DRIX</b> pour passer devant si son score reste stable.</p>
      : <p><b>{nombre(o.manque)} DRIX</b> pour passer devant {nom} si son score reste stable.</p>}
  </>);
};

const serieEcrite = (s) => (s ? (s.n > 1 ? `${compte(s.n, s.gagne ? "victoire" : "défaite")} de suite` : s.gagne ? "Une victoire" : "Une défaite") : null);

const Details = ({ moi, liste, ouvert, onBascule }) => {
  const o = objectif(liste, moi.id), dans7 = projection(liste, moi.id), place = liste.find((j) => j.id === moi.id)?.rang;
  return (
    <Deplier titre="Détails" ouvert={ouvert} onBascule={onBascule}>
      <Lignes lignes={[
        ["Matchs classés cette saison", nombre(moi.matchs), moi.matchs > 0 && `${compte(moi.victoires, "victoire")}, ${compte(moi.defaites, "défaite")}`],
        ["Série en cours", serieEcrite(moi.serie)],
        ["Juste derrière", o?.derriere?.pseudo, o?.derriere && (o.derriere.drix === moi.drix ? "Au même score" : `À ${nombre(moi.drix - o.derriere.drix)} DRIX`)],
        ["Dans 7 jours", dans7 !== null && dans7 !== place && rangEcrit(dans7), "Si chacun refaisait la même semaine"],
      ]}/>
      {o && <div className="cl-objectif"><h3 className="pf-h3">{o.type === "devant" ? "Mon objectif" : "En tête"}</h3><Objectif o={o}/></div>}
    </Deplier>
  );
};

// `moi` : ma fiche dans la liste affichée, ou null si je n'y suis pas. `national` : ma fiche nationale.
// `voisins` : la liste où chercher mon voisin (un vrai classement, jamais « En feu »).
export const MaCarte = ({ joueur, moi, national, total, totalNational, feu, voisins, finie, detail, onDetail, setPage }) => {
  if (!joueur) return (
    <section className="pf-carte cl-carte pf-col" aria-label="Mon classement">
      <div><h2 className="pf-h2">Et toi, quelle est ta place ?</h2><p className="pf-leg">Connecte-toi pour voir ton rang, ta progression et tes voisins de classement.</p></div>
      <button type="button" className="rf-bouton petit" onClick={() => demanderConnexion("drix")}>Me connecter</button>
    </section>
  );
  const f = national || { pseudo: joueur.pseudo, drix: joueur.drix ?? DRIX_DEPART };
  const places = moi && !feu ? moi.places : national?.places, rang = moi || national;
  return (
    <section className="pf-carte cl-carte" aria-label="Mon classement">
      <div className="cl-carte-haut">
        <Blason drix={f.drix} size={60}/>
        <div className="cl-carte-qui">
          <h2 className={`cl-carte-nom${f.pseudo?.length > 9 ? " long" : ""}`}>{f.pseudo}</h2>
          <Grade drix={f.drix}/>
          {rang ? <p className="cl-place"><strong>{rangEcrit(rang.rang)}</strong> <span aria-hidden="true">/</span><span className="rf-cache"> sur </span> {nombre(moi ? total : totalNational)}{moi && feu ? " en feu" : !moi ? " au national" : ""}</p> : <p className="cl-place"><strong>Pas encore classé</strong></p>}
        </div>
        <p className="cl-carte-drix"><strong>{nombre(f.drix)}</strong> DRIX</p>
      </div>
      {national ? (<>
        <Progres drix={f.drix}/>
        {(f.semaine !== null || places !== null) && <ul className="cl-semaine">
          {f.semaine !== null && <li><b className={f.semaine > 0 ? "plus" : f.semaine < 0 ? "moins" : undefined}>{f.semaine === 0 ? "0" : signe(f.semaine)} DRIX</b> en 7 jours</li>}
          {places !== null && places !== undefined && <li>{places === 0 ? "Même place qu'il y a 7 jours" : <><b className={places > 0 ? "plus" : "moins"}>{placesEcrites(places)}</b> en 7 jours</>}</li>}
        </ul>}
        <Details moi={national} liste={voisins} ouvert={detail} onBascule={onDetail}/>
      </>) : (
        <div className="pf-col cl-entrer">
          <p>{finie ? "Tu n'as pas joué de match classé pendant cette saison." : <>Termine un <b>match classé</b> cette saison et tu entres au classement. Tout le monde part de {nombre(DRIX_DEPART)} DRIX.</>}</p>
          <button type="button" className="rf-bouton petit" onClick={() => setPage("defi-ami")}>Jouer un match classé</button>
        </div>
      )}
    </section>
  );
};
