// ── L'ENTRAÎNEMENT LIBRE ───────────────────────────────────────────────────────
// Des exercices tirés au hasard, jamais ceux du jour ni du lendemain. Rien n'est envoyé ni gardé : pas de
// DRIX, pas de classement, et la tentative du jour reste intacte. Ouvert aux visiteurs.
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Illustration } from "../refonte/Illustration";
import { texteDuree } from "../refonte/defisJour.js";
import { compte } from "../profil/formats.js";
import { Course } from "./Course";
import { Details, Temps3 } from "./Details";
import { Action, Ecran, RetourDefis } from "./Pieces";
import { bilanDe } from "./resume.js";
import { sortiesLibres } from "./finish.js";
import { JEUX, decaler } from "./jeux.js";
import { voleesLibres } from "./scoreur.js";

const SOUS = { finish: "5 sorties au hasard", scoreur: "De 501 à 0, une nouvelle partie" };
const tirage = (cle) => { const j = JEUX[cle].jour(), jours = [j, decaler(j, 1)]; return cle === "finish" ? sortiesLibres(jours) : voleesLibres(jours); };

export const Libre = ({ auxDefis }) => {
  const [partie, setPartie] = useState(null), [b, setB] = useState(null);
  const lancer = (cle) => { setB(null); setPartie({ cle, exercice: tirage(cle), n: (partie?.n || 0) + 1 }); };
  const finir = ({ temps_ms, erreurs, etapes }) => setTimeout(() => { window.scrollTo(0, 0); setB(bilanDe(partie.cle, null, partie.cle === "finish" ? { temps_ms, erreurs, splits: etapes } : { temps_ms, erreurs, volees: etapes })); }, partie.cle === "finish" ? 600 : 350);
  if (partie && !b) return <Course key={partie.n} libre cle={partie.cle} exercice={partie.exercice} onFini={finir} onQuitter={() => setPartie(null)}/>;
  if (b) return (
    <Ecran cle={b.cle} classe="sr-bilan">
      <div className="sr-bilan-haut">
        <p className="sr-banniere">Entraînement libre</p>
        <h1 className="sr-termine" tabIndex={-1}>{JEUX[b.cle].nom}</h1>
        <p className="sr-gros">{texteDuree(b.officiel)}</p>
        <p className="sr-sous">{compte(b.nb, b.cle === "finish" ? "sortie" : "volée")} · {compte(b.erreurs, "erreur")}</p>
        <p className="sr-sous">Rien n'est enregistré, tu peux recommencer autant que tu veux.</p>
      </div>
      <div className="sr-bilan-bas">
        <Details b={b}/><Temps3 b={b}/>
        <div className="sr-suite">
          <Action icone={RotateCcw} onClick={() => lancer(b.cle)}>Encore un</Action>
          <button type="button" className={`sr-action sr-${JEUX[b.cle].autre}`} onClick={() => lancer(JEUX[b.cle].autre)}><span>Essayer le {JEUX[JEUX[b.cle].autre].court}</span></button>
          <RetourDefis auxDefis={auxDefis}/>
        </div>
      </div>
    </Ecran>
  );
  return (
    <Ecran classe="sr-accueil">
      <h1 className="sr-titre droit" tabIndex={-1}>Entraînement libre</h1>
      <p className="sr-sous gauche">Des exercices nouveaux à chaque fois. Sans DRIX, sans classement, et sans toucher à ta tentative du jour.</p>
      <div className="sr-cartes">
        {Object.values(JEUX).map((j) => (
          <article key={j.cle} className={`sr-carte sr-${j.cle}`}>
            <div><h2>{j.nom}</h2><p>{SOUS[j.cle]}</p><Action fleche onClick={() => lancer(j.cle)}>S'entraîner</Action></div>
            <Illustration nom={j.image} sizes="(min-width: 768px) 200px, 150px" prioritaire/>
          </article>
        ))}
      </div>
      <RetourDefis auxDefis={auxDefis}/>
    </Ecran>
  );
};
