// ── LES FENÊTRES DU SCOREUR : quitter, volées, enjeux, mode de saisie, annonces ─
import { Star } from "lucide-react";
import { Fenetre } from "../../profil/Composants";
import { compte } from "../../profil/formats.js";
import { JoueurRond } from "../JoueurRond";
import { couleurPlace } from "../places.js";

const Deux = ({ garder, onGarder, faire, onFaire, danger }) => (
  <div className="pf-actions">
    <button type="button" className="rf-bouton contour" onClick={onGarder}>{garder}</button>
    <button type="button" className={`rf-bouton${danger ? " sc-danger" : ""}`} onClick={onFaire}>{faire}</button>
  </div>
);

export const Quitter = ({ texte, onRester, onQuitter }) => (
  <Fenetre titre="Abandonner la partie ?" onFermer={onRester}><p>{texte}</p>
    <Deux garder="Continuer" onGarder={onRester} faire="Quitter" onFaire={onQuitter} danger/></Fenetre>
);

export const ChangerSaisie = ({ volee, onGarder, onChanger }) => (
  <Fenetre titre="Une volée est commencée" onFermer={onGarder}><p>Changer de saisie efface seulement {volee}. Les volées déjà enregistrées ne bougent pas.</p>
    <Deux garder="Garder" onGarder={onGarder} faire="Changer" onFaire={onChanger}/></Fenetre>
);

export const Volees = ({ joueurs, ordre, moyenne, onFermer }) => (
  <Fenetre titre="Volées de la partie" classe="sc-volees" onFermer={onFermer}>
    {ordre.map((i, place) => {
      const j = joueurs[i];
      return (
        <section key={i} style={{ "--du-j": couleurPlace(place) }}>
          <h3>{j.nom}</h3>
          <p className="pf-mini">{compte(j.tours.length + (j.busts || 0), "volée")}{j.busts > 0 && ` dont ${compte(j.busts, "bust")}`} · {compte(j.flechettes, "fléchette")} · moyenne {moyenne(j)}</p>
          {j.tours.length ? <ol>{j.tours.map((v, k) => <li key={k} className={v >= 100 ? "forte" : ""}>{v}</li>)}</ol> : <p className="pf-mini">Aucune volée jouée</p>}
        </section>
      );
    })}
  </Fenetre>
);

export const Enjeux = ({ joueurs, ordre, drixData, onFermer }) => (
  <Fenetre titre="Enjeux DRIX" classe="sc-enjeux" onFermer={onFermer}>
    <p className="pf-mini">Estimation avant le match. Le calcul final se fait à la fin.</p>
    <dl>{ordre.map((i, place) => {
      const d = i === 0 ? drixData.challenger : drixData.defie;
      return <div key={i} style={{ "--du-j": couleurPlace(place) }}><dt>{joueurs[i].nom}</dt><dd><span>Victoire <b>+{d.gain}</b></span><span>Défaite <b>−{d.perte}</b></span></dd></div>;
    })}</dl>
  </Fenetre>
);

// Le bot joue seul : son score s'affiche deux secondes, puis la main revient.
export const AnnonceBot = ({ annonce, photo, place }) => (
  <div className="rf sc-annonce" role="status">
    <div className="du-cadre bois">
      <JoueurRond joueur={{ pseudo: annonce.nom, photo }} place={place}/>
      <p>{annonce.nom}</p>
      {annonce.bust ? <strong className="mot">Bust</strong>
        : annonce.score === 0 && (annonce.reste ?? 0) <= 50 ? <strong className="mot">Double raté</strong>
        : <><strong>{annonce.score}</strong><p>{annonce.finish ? "Sortie réussie" : "points"}</p></>}
    </div>
  </div>
);

export const XpDirect = ({ nom, texte, xp }) => (
  <div className="rf sc-xp" role="status"><Star size={18} aria-hidden="true"/><span className="nom">{nom}</span><span>· {texte}</span><b>+{xp} XP</b></div>
);
