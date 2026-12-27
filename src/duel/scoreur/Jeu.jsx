// ── L'ÉCRAN DE JEU : scores, tour, dernière volée. La saisie arrive en `children` ─
// Même écran pour un duel, une doublette, un tournoi, une partie libre (2 à 6 joueurs) et le bot.
// Chaque joueur garde sa place et sa couleur du début à la fin : seul le contour dit à qui c'est le tour.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { ChevronDown, ListOrdered, WifiOff, X } from "lucide-react";
import { formatDuel } from "../../profil/statsJoueur.js";
import { couleurPlace } from "../places.js";
import { Flechette, Rond, Touche } from "./Touche";
import "./scoreur.css";

const Carte = ({ joueur, place, actif, but, moyenne, refCarte }) => (
  <li ref={refCarte} className={`sc-carte${actif ? " actif" : ""}`} aria-current={actif || undefined} style={{ "--du-j": couleurPlace(place) }}>
    <div className="sc-identite">
      <Rond nom={joueur.nom} photo={joueur.photo} place={place}/>
      <span className="sc-nom" title={joueur.nom}>{joueur.nom}</span>
      {but > 1 && <span className="sc-manches"><b>{joueur.manchesGagnees}</b><span aria-hidden="true">/{but}</span><span className="rf-cache"> manche{joueur.manchesGagnees > 1 ? "s" : ""} sur {but}</span></span>}
      <span className="sc-trait" aria-hidden="true">{Array.from({ length: Math.max(1, but) }, (_, i) => <i key={i} className={but === 1 || i < joueur.manchesGagnees ? "plein" : ""}/>)}</span>
    </div>
    <strong className="sc-reste"><span className="rf-cache">reste </span>{joueur.score}</strong>
    <p className="sc-pied"><span>Préc. {joueur.scorePrecedent ?? "–"}</span><span>Moy. {moyenne}</span></p>
  </li>
);

const suivreReseau = (f) => { for (const e of ["online", "offline"]) window.addEventListener(e, f); return () => { for (const e of ["online", "offline"]) window.removeEventListener(e, f); }; };
const sansReseau = () => navigator.onLine === false;

export const Jeu = ({
  format, joueurs, ordre, actifIdx, botJoue, moyennes, flechettesManche, route, entre, message, derniere, changerDepart, annuler,
  enjeux, volees, mode, quitter, aide, fermerAide, clavier, children,
}) => {
  const grille = useRef(null), carteActive = useRef(null), actif = joueurs[actifIdx], coupe = useSyncExternalStore(suivreReseau, sansReseau);

  // De trois à six joueurs, les cartes défilent : celle du joueur qui joue revient toujours à l'écran,
  // aussi quand le téléphone tourne.
  useEffect(() => {
    const montrer = () => {
      const g = grille.current, c = carteActive.current;
      if (!g || !c || g.scrollWidth <= g.clientWidth) return;
      const calme = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      g.scrollTo({ left: c.offsetLeft - g.offsetLeft - (g.clientWidth - c.offsetWidth) / 2, behavior: calme ? "auto" : "smooth" });
    };
    montrer(); window.addEventListener("resize", montrer);
    return () => window.removeEventListener("resize", montrer);
  }, [actifIdx]);

  // Clavier d'ordinateur. Entrée sur un bouton reste au bouton, et une fenêtre ouverte garde son clavier.
  useEffect(() => {
    const touche = (e) => {
      // (Le menu de l'appli est une fenêtre toujours présente : fermé, il est « inert ».)
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("[role=dialog]:not([inert]), [role=alertdialog]")) return;
      // Clavier français : les chiffres du haut sont sous Maj, on lit donc aussi la touche elle-même.
      const chiffre = /^\d$/.test(e.key) ? e.key : e.key.length === 1 ? /^Digit(\d)$/.exec(e.code)?.[1] : null;
      if (chiffre) {
        e.preventDefault();
        // On tape un score : le bouton touché avant (« Volées », « Saisie »…) rend la main, sinon Entrée le relançait au
        // lieu d'enregistrer la volée.
        if (!e.repeat && clavier.chiffre) { if (document.activeElement?.tagName === "BUTTON") document.activeElement.blur(); clavier.chiffre(chiffre); }
      }
      else if (e.key === "Backspace") { e.preventDefault(); clavier.effacer(); }
      else if (e.key === "Enter" && document.activeElement?.tagName !== "BUTTON") { e.preventDefault(); if (!e.repeat) clavier.valider?.(); }
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  });

  const regles = <><b>{formatDuel(format)}</b><small>{format.doubleOut ? "Double obligatoire" : "Sortie simple"}</small></>;
  return (
    <div className={`rf sc-jeu${joueurs.length > 2 ? " plusieurs" : ""}${aide ? " aide" : ""}`}>
      <div className="sc-corps">
        <div className="sc-gauche">
          {/* Le bandeau rouge de l'appli se posait sur les noms et les scores : ici la ligne prend sa place dans la page. */}
          {coupe && <p className="sc-coupe" role="status"><WifiOff size={16} aria-hidden="true"/>Hors connexion, la partie continue</p>}
          <header className="sc-haut">
            <button type="button" className="sc-outil" aria-label="Quitter la partie" onClick={quitter}><X size={24} aria-hidden="true"/></button>
            {enjeux ? <button type="button" className="sc-outil sc-regles" aria-label={`${formatDuel(format)}. Voir les enjeux DRIX`} onClick={enjeux}>{regles}<ChevronDown size={16} aria-hidden="true"/></button>
              : <p className="sc-regles">{regles}</p>}
            <button type="button" className="sc-outil" aria-label="Volées de la partie" onClick={volees}><ListOrdered size={22} aria-hidden="true"/><small>Volées</small></button>
            <button type="button" className="sc-outil sc-mode" disabled={botJoue} aria-label={`Mode de saisie de ${actif.nom} : ${mode.nom}. Changer`} onClick={mode.changer}><small>Saisie</small><b>{mode.nom}</b></button>
          </header>

          <ul ref={grille} className="sc-cartes" style={{ "--sc-n": joueurs.length }}>
            {ordre.map((i, place) => <Carte key={i} joueur={joueurs[i]} place={place} actif={i === actifIdx} but={format.manches} moyenne={moyennes[i]} refCarte={i === actifIdx ? carteActive : undefined}/>)}
          </ul>

          <div className="sc-bandeau du-cadre bois" role="status">
            {entre && !message ? (<>
              <p className="sc-tour"><span>Manche pour&nbsp;</span><b>{entre.gagnant}</b>{entre.score && <span>&nbsp;· {entre.score}</span>}</p>
              <p className="sc-detail"><b>{entre.suivant}</b><span>&nbsp;commence la manche {entre.manche}</span></p>
            </>) : (<>
              <p className="sc-tour"><Flechette/>{botJoue ? <><b>{actif.nom}</b><span>&nbsp;joue…</span></> : <><span>À&nbsp;</span><b>{actif.nom}</b><span>&nbsp;de jouer</span></>}</p>
              {message ? <p className="sc-detail"><span>{message}</span></p>
                : route ? <p className="sc-detail route"><span>Sortie possible</span><b>{route}</b></p>
                : flechettesManche > 0 && <p className="sc-detail"><span>Moyenne {moyennes[actifIdx]} · {flechettesManche} fléchette{flechettesManche > 1 ? "s" : ""}</span></p>}
            </>)}
          </div>
          {aide && <div className="sc-aide du-cadre"><p>Touche « {mode.nom} » en haut pour choisir ta saisie. Chacun garde la sienne.</p>
            <button type="button" className="sc-outil" aria-label="Fermer l'aide" onClick={fermerAide}><X size={22} aria-hidden="true"/></button></div>}

          <div className="sc-derniere du-cadre">
            {!derniere ? <p className="sc-qui-a-joue"><span>{changerDepart ? "Aucune volée jouée." : "Dernière volée"}</span></p>
              : derniere.bust ? <p className="sc-qui-a-joue bust"><span><b>{derniere.nom}</b> · {derniere.raison}</span></p>
              : <p className="sc-qui-a-joue"><span>Dernière volée</span><span className="nom">{derniere.nom}</span><strong>{derniere.points}</strong></p>}
            {changerDepart
              ? <button type="button" className="sc-annuler laiton" onClick={changerDepart}>Changer qui commence</button>
              : <Touche className="sc-annuler" inactive={!annuler} aria-label="Annuler la dernière volée" onAppui={() => annuler?.()}>Annuler</Touche>}
          </div>
        </div>
        <div className="sc-droite">{children}</div>
      </div>
    </div>
  );
};
