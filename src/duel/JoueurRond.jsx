// Un joueur du duel : sa photo (ou ses initiales) cerclée de SA couleur, la même du début à la fin.
// `place` : 0 = à gauche, orange ; 1 = à droite, bleu (voir places.js). `taille` en px.
import { Avatar } from "../refonte/Avatar";
import { couleurPlace } from "./places.js";
import "./commun.css";

export const JoueurRond = ({ joueur, place = 0, taille = 96, children }) => (
  <span className="du-rond" style={{ "--du-j": couleurPlace(place), "--du-t": `${taille}px` }}><Avatar joueur={joueur}>{children}</Avatar></span>
);
// Le nom sur sa plaque de couleur. Un nom long se coupe proprement et reste lisible en entier au survol.
export const Plaque = ({ nom, place = 0 }) => <span className="du-plaque" title={nom} style={{ "--du-j": couleurPlace(place) }}><span>{nom}</span></span>;
