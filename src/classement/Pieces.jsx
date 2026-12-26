// Les petites pièces du classement : un visage, un laurier, une ligne de joueur.
import { useEffect, useRef } from "react";
import { ChevronRight } from "lucide-react";
import { useJoueur } from "../comptoir/annuaire.js";
import { initiales } from "../refonte/Avatar";
import { compte, nombre, signe } from "../profil/formats.js";
import { Blason } from "./Blason";
import { gradeDe } from "./grades.js";

// Le bouton touché va disparaître (« Tout voir », « Voir plus »…) : au dessin suivant, le clavier et
// le lecteur d'écran reprennent sur l'élément `data-cible` demandé au lieu de repartir du haut.
export const cibleDe = (cle) => (cle ? document.querySelector(`[data-cible="${CSS.escape(cle)}"]`) : null);
export const useReprise = () => {
  const vers = useRef(null);
  useEffect(() => { if (!vers.current) return; const el = cibleDe(vers.current); vers.current = null; el?.focus({ preventScroll: true }); });
  return (cle) => { vers.current = cle; };
};

// La photo arrive après, par l'annuaire commun. Sans photo : les initiales.
export const Visage = ({ id, pseudo, classe = "" }) => {
  const connu = useJoueur(id);
  return <span className={`cl-visage ${classe}`} aria-hidden="true">{connu?.photo ? <img src={connu.photo} alt="" decoding="async"/> : initiales(pseudo)}</span>;
};

const FEUILLES = [[7.4, 20.6, 62], [4.3, 16.9, 38], [2.9, 12.4, 12], [3.5, 7.8, -12], [6, 3.8, -34]];
export const Laurier = ({ size = 16 }) => {
  const branche = <><path d="M11 22.4C6.4 20.6 3.2 13.6 6.6 4.6" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round"/>
    {FEUILLES.map(([x, y, a]) => <ellipse key={y} cx={x} cy={y} rx="1.35" ry="2.9" transform={`rotate(${-a} ${x} ${y})`} fill="currentColor"/>)}</>;
  return <svg className="cl-laurier" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{branche}<g transform="matrix(-1 0 0 1 24 0)">{branche}</g></svg>;
};
// Une grande branche, posée le long d'un cercle : au bord du titre et autour des visages du podium.
// Le cercle a un rayon de 50 ; la branche monte du bas vers la gauche. `droite` : son reflet.
const RAMEAU = Array.from({ length: 9 }, (_, i) => { const a = 118 + i * 11.5, r = (a * Math.PI) / 180; return { a, x: 50 + 53 * Math.cos(r), y: 50 + 53 * Math.sin(r), t: 1 - i * .045 }; });
const Feuilles = () => RAMEAU.map(({ a, x, y, t }) => (
  <g key={a} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${a + 90}) scale(${t.toFixed(2)})`} fill="currentColor">
    <path d="M0 0C3 -6 10 -9 15 -7C13 -2 7 2 0 0Z"/><path d="M0 0C3 5 9 7 14 4C10 0 5 -2 0 0Z" opacity=".72"/>
  </g>));
export const Couronne = () => <svg className="cl-couronne-feuilles" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><Feuilles/><g transform="matrix(-1 0 0 1 100 0)"><Feuilles/></g></svg>;
export const Branche = ({ droite = false }) => <svg className="cl-branche" viewBox="-16 8 50 92" aria-hidden="true" focusable="false" style={droite ? { transform: "scaleX(-1)" } : undefined}><Feuilles/></svg>;
// `note` : une variation ou un score, à côté du grade, ou dessous quand la place manque.
export const Grade = ({ drix, note }) => <span className="cl-grade"><span><Laurier/>{gradeDe(drix).titre}</span>{note && <span>{note}</span>}</span>;

// « +2 places », « −1 place ». Zéro ou inconnu : rien.
export const placesEcrites = (n) => (n ? `${signe(n)} ${Math.abs(n) > 1 ? "places" : "place"}` : null);

// Toute la ligne est un bouton : elle ouvre la fiche de ce joueur, par son identifiant.
// `j.notes` : des lignes de plus sous le grade (saisons passées), et `j.dit` les mêmes, lues en entier. `feu` : classement par DRIX gagnés en 7 jours. `cible` : pour y revenir en quittant la fiche.
export const Ligne = ({ j, moi = false, feu = false, cible, onOuvrir }) => {
  const places = placesEcrites(j.places), semaine = j.semaine ? `${signe(j.semaine)} DRIX` : null;
  const dit = [j.rang ? `Rang ${nombre(j.rang)}` : "Pas encore classé", `${j.pseudo}${moi ? " (moi)" : ""}`, gradeDe(j.drix).titre, `${nombre(j.drix)} DRIX`,
    semaine && `${semaine} en 7 jours`, places && `${places} en 7 jours`, j.dit].filter(Boolean).join(", ");
  return (
    <li>
      <button type="button" className={`pf-carte cl-ligne${moi ? " moi" : ""}`} data-cible={cible} aria-label={dit} onClick={() => onOuvrir(j.id, cible)}>
        <span className="cl-rang">{j.rang ? nombre(j.rang) : "—"}</span>
        <Visage id={j.id} pseudo={j.pseudo}/>
        <span className="cl-qui">
          <span className={`cl-pseudo${j.pseudo.length > 12 ? " long" : ""}`}>{j.pseudo}{moi && <span className="cl-etiquette">Moi</span>}</span>
          <Grade drix={j.drix} note={feu ? `${nombre(j.drix)} DRIX` : places}/>
          {j.notes?.map((t) => <small key={t} className="cl-note">{t}</small>)}
        </span>
        <Blason drix={j.drix} size={32}/>
        <span className="cl-score"><strong>{feu ? signe(j.semaine) : nombre(j.drix)}</strong>{feu ? <small>DRIX</small> : semaine && <small className={j.semaine > 0 ? "plus" : "moins"}>{semaine}</small>}</span>
        <ChevronRight size={16} aria-hidden="true"/>
      </button>
    </li>
  );
};

// Un joueur dans une phrase ou un palmarès.
export const Lien = ({ id, pseudo, cible, onOuvrir }) => (id
  ? <button type="button" className="pf-lien neutre soul" data-cible={cible} aria-label={`Profil de ${pseudo}`} onClick={() => onOuvrir(id, cible)}>{pseudo}</button> : <b>{pseudo}</b>);
export const joueursEcrits = (n) => compte(n, "joueur");
