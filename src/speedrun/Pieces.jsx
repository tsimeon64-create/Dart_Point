// ── PIÈCES COMMUNES AUX ÉCRANS DES SPEEDRUNS ───────────────────────────────────
import { ArrowLeft, ChevronRight, Crosshair, Dumbbell, Trophy } from "lucide-react";
import { Decor, Illustration } from "../refonte/Illustration";
import { texteDuree } from "../refonte/defisJour.js";
import { JEUX } from "./jeux.js";
import "../profil/profil.css";
import "../duel/commun.css";
import "../classement/classement.css";
import "./speedrun.css";

// Un écran de présentation : le pub en décor, en haut, fondu dans le charbon.
export const Ecran = ({ cle, classe = "", children }) => <div className={`rf cl sr${cle ? ` sr-${cle}` : ""} ${classe}`}><Decor className="sr-decor" sizes="(min-width: 768px) 1040px, 100vw"/>{children}</div>;

export const Action = ({ children, icone: I, fleche = false, ...reste }) => <button type="button" className="sr-action" {...reste}>{I && <I size={24} aria-hidden="true"/>}<span>{children}</span>{fleche && <ChevronRight size={26} aria-hidden="true"/>}</button>;
export const Contour = ({ children, icone: I, ...reste }) => <button type="button" className="du-contour" {...reste}>{I && <I size={22} aria-hidden="true"/>}<span>{children}</span></button>;
export const VoirClassement = ({ cle, aller, children = "Voir le classement" }) => <Contour icone={Trophy} onClick={() => aller(JEUX[cle].classement)}>{children}</Contour>;
export const RetourDefis = ({ auxDefis }) => <Contour icone={ArrowLeft} onClick={auxDefis}>Retour aux défis</Contour>;
export const JouerA = ({ cle, aller }) => <button type="button" className={`sr-action sr-${cle}`} onClick={() => aller(JEUX[cle].page)}><Crosshair size={24} aria-hidden="true"/><span>Jouer au {JEUX[cle].court}</span></button>;
export const VersLibre = ({ aller }) => <Contour icone={Dumbbell} onClick={() => aller("speedrun-libre")}>M'entraîner librement</Contour>;

// Au-delà de la minute, le grand temps se serre pour tenir sur un petit téléphone.
export const GrosTemps = ({ ms }) => { const t = texteDuree(ms); return <p className={`sr-gros${t.length > 7 ? " long" : ""}`}>{t}</p>; };

export const Gain = ({ image, nom, quand, children }) => <div className="sr-gain"><Illustration nom={image} sizes="44px"/><p><span>{nom}</span><b>{children}</b><small>{quand}</small></p></div>;
