// Choisir qui l'on compare, ou retrouver un joueur par son pseudo.
import { Check, Search, X } from "lucide-react";
import { Fenetre } from "../profil/Composants";
import { nombre } from "../profil/formats.js";
import { demanderConnexion } from "../refonte/destination";
import { FILTRES } from "./calculs.js";
import { joueursEcrits } from "./Pieces";

// `manque` : ce qu'il faut faire avant de pouvoir utiliser ce filtre, et où.
export const manquePour = (cle, joueur) => {
  if (!joueur) return cle === "national" || cle === "feu" ? null : { texte: "Connecte-toi pour l'utiliser", vers: null };
  if (cle === "asso" && !joueur.asso_slug) return { texte: "Choisis d'abord ton association dans Réglages", vers: "reglages" };
  if (cle === "bar" && !joueur.bar_slug) return { texte: "Choisis d'abord ton bar dans Réglages", vers: "reglages" };
  return null;
};

export const Filtre = ({ joueur, filtre, onFiltre, recherche, onRecherche, combien, effectifs, setPage, onFermer }) => (
  <Fenetre titre="Filtrer le classement" onFermer={onFermer} classe="cl-fenetre">
    <form className="pf-col" onSubmit={(e) => { e.preventDefault(); onFermer(); }}>
      <div className="pf-champ">
        <label htmlFor="cl-recherche">Trouver un joueur</label>
        <div className="pf-recherche">
          <Search size={20} aria-hidden="true"/>
          <input id="cl-recherche" className="pf-saisie" type="text" inputMode="search" enterKeyHint="search" autoComplete="off" autoCapitalize="none" placeholder="Son pseudo" value={recherche} onChange={(e) => onRecherche(e.target.value)}/>
          {recherche && <button type="button" aria-label="Effacer la recherche" onClick={() => { document.getElementById("cl-recherche")?.focus(); onRecherche(""); }}><X size={20} aria-hidden="true"/></button>}
        </div>
      </div>
      {recherche.trim() && <button type="submit" className="rf-bouton plein" disabled={!combien}>{combien ? `Voir ${joueursEcrits(combien)}` : "Aucun joueur trouvé"}</button>}
      <p className="rf-cache" role="status">{recherche.trim() ? `${joueursEcrits(combien)} pour ${recherche}` : ""}</p>
    </form>
    <div className="cl-choix" role="group" aria-label="Qui comparer">
      {FILTRES.map(({ cle, nom, quoi }) => {
        const manque = manquePour(cle, joueur), n = effectifs[cle];
        return (
          <button key={cle} type="button" aria-pressed={cle === filtre} onClick={() => { if (!manque) { onFiltre(cle); onFermer(); } else { onFermer(); if (manque.vers) setPage(manque.vers); else demanderConnexion("drix"); } }}>
            <span><b>{nom}</b><small>{manque ? manque.texte : quoi}</small></span>
            {cle === filtre ? <Check size={22} aria-hidden="true"/> : !manque && n !== undefined && <i>{nombre(n)}<span className="rf-cache"> joueurs</span></i>}
          </button>
        );
      })}
    </div>
  </Fenetre>
);
