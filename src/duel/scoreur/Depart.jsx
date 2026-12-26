// ── « QUI COMMENCE ? » ─────────────────────────────────────────────────────────
// Deux joueurs : on touche celui qui a gagné la bulle et la partie démarre. Trois à six (partie libre) :
// on touche les joueurs dans l'ordre de passage, puis on lance.
import { Settings, X } from "lucide-react";
import { formatDuel } from "../../profil/statsJoueur.js";
import { Illustration } from "../../refonte/Illustration";
import { couleurPlace } from "../places.js";
import { Rond, useGarde } from "./Touche";
import "./scoreur.css";

const Haut = ({ titre, format }) => (
  <div className="sc-depart-haut"><h1 className="du-titre">{titre}</h1>
    <p className="sc-format">{formatDuel(format)} · {format.doubleOut ? "Double obligatoire" : "Sortie simple"}</p></div>
);

// `joueurs` : dans l'ordre du moteur (0 = celui qui a lancé le duel). `ordre` : qui se montre à gauche, puis à
// droite. `onChoisir` reçoit TOUJOURS l'indice du moteur : la place à l'écran n'y change rien.
export const Depart = ({ joueurs, ordre, format, onChoisir, onReglages, onAnnulerDuel, retour, onRetour }) => {
  const pret = useGarde();
  return (
    <div className="rf sc-depart">
      <Haut titre="Qui commence ?" format={format}/>
      <div className="sc-bulle" aria-hidden="true"><Illustration nom="bulle" prioritaire sizes="320px"/></div>
      <h2 className="du-titre">Qui a gagné la bulle ?</h2>
      <div className="sc-choix">
        {ordre.map((i, place) => (
          <button type="button" key={i} className="sc-qui" style={{ "--du-j": couleurPlace(place) }} title={joueurs[i].pseudo} onClick={() => { if (pret()) onChoisir(i); }}>
            <Rond nom={joueurs[i].pseudo} photo={joueurs[i].photo} place={place}/>
            <span className="sc-qui-nom">{joueurs[i].pseudo}<span className="rf-cache"> commence</span></span>
          </button>
        ))}
      </div>
      {format.manches > 1 && <p className="sc-note">Le gagnant de la bulle commence la 1<sup>re</sup> manche, l'autre la 2<sup>e</sup>, et ainsi de suite.</p>}
      <div className="sc-depart-bas">
        {onReglages && <button type="button" className="du-contour" onClick={onReglages}><Settings size={22} aria-hidden="true"/>Modifier les réglages</button>}
        {onAnnulerDuel && <button type="button" className="sc-lien danger" onClick={onAnnulerDuel}><X size={18} aria-hidden="true"/>Annuler ce duel</button>}
        {onRetour && <button type="button" className="sc-lien" onClick={onRetour}>{retour}</button>}
      </div>
    </div>
  );
};

export const OrdreDePassage = ({ noms, choisis, format, onChoisir, onRecommencer, onLancer, onRetour }) => {
  const pret = useGarde(), complet = choisis.length === noms.length;
  return (
    <div className="rf sc-depart">
      <Haut titre="Qui commence ?" format={format}/>
      <p className="sc-note" role="status">{complet ? "L'ordre est prêt." : !choisis.length ? "Faites la bulle, puis touche celui qui commence." : `Et ensuite ? ${choisis.length} sur ${noms.length} placés.`}</p>
      <div className="sc-file">
        {noms.map((nom, i) => {
          const rang = choisis.indexOf(i), mis = rang >= 0;
          return (
            <button type="button" key={i} className={`sc-rang${mis ? " mis" : ""}`} onClick={() => { if (pret()) onChoisir(i); }}>
              <span className="sc-rang-n" aria-hidden="true">{mis ? rang + 1 : "?"}</span>
              <span className="sc-rang-nom">{nom}</span>
              <span className="sc-rang-etat">{!mis ? "" : rang === 0 ? "commence" : `${rang + 1}e à jouer`}{mis && <X size={18} aria-label=", corriger à partir d'ici"/>}</span>
            </button>
          );
        })}
      </div>
      <div className="sc-depart-bas">
        {complet && <button type="button" className="du-action" onClick={() => { if (pret()) onLancer(); }}>C'est parti</button>}
        {choisis.length > 0 && <button type="button" className="sc-lien" onClick={onRecommencer}>Recommencer l'ordre</button>}
        <button type="button" className="sc-lien" onClick={onRetour}>Retour aux réglages</button>
      </div>
    </div>
  );
};
