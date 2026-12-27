// ── AVANT DE PARTIR : LES RÈGLES, LE RISQUE, LES GAINS ─────────────────────────
// Lire cet écran ne consomme rien : seul « Démarrer le défi » prend la tentative du jour.
import { TriangleAlert } from "lucide-react";
import { Illustration } from "../refonte/Illustration";
import { texteTemps } from "../refonte/defisJour.js";
import { demanderConnexion } from "../refonte/destination.js";
import { compte } from "../profil/formats.js";
import { Action, Ecran, Gain, VersLibre, VoirClassement } from "./Pieces";
import { nbVolees } from "./lectures.js";
import { JEUX, dateEcrite, heureDeFin } from "./jeux.js";

const REGLES = {
  finish: {
    but: "Termine chaque score sur un double.",
    points: [
      ["Le jeu", "3 fléchettes au plus. Toute combinaison juste compte, et le bull est un double."],
      ["Le chrono", "De GO à la 5ᵉ sortie juste, 0,6 s d'affichage après chaque sortie comprises."],
      ["Une erreur", "Touches bloquées 0,9 s. Le chrono continue."],
    ],
  },
  scoreur: {
    but: "Une volée s'affiche : tape le score restant.",
    points: [
      ["Le jeu", "Pars de 501. Compte les 3 fléchettes, enlève-les, et tape le reste, jusqu'à 0."],
      ["Le chrono", "De GO jusqu'au dernier 0."],
      ["Une erreur", "3 secondes de plus, et la même question reste."],
    ],
  },
};

export const Preparation = ({ cle, jour, joueur, classement, record, enCours, souci, onDemarrer, aller }) => {
  const J = JEUX[cle], R = REGLES[cle], nb = cle === "finish" ? "5 sorties" : `${nbVolees(cle, jour)} volées`, fin = heureDeFin(cle, jour);
  const temps = classement?.filter((l) => l.termine) || [];
  return (
    <Ecran cle={cle} classe="sr-prepa">
      <div className="sr-prepa-image">
        <h1 className="sr-titre" tabIndex={-1}>{J.nom}</h1>
        <p className="sr-filet"><Illustration nom="sr-flechettes" sizes="40px" prioritaire/></p>
        <div className="sr-scene"><Illustration nom={J.image} sizes="(min-width: 768px) 300px, 220px" prioritaire/><Illustration nom="sr-cible" className="sr-scene-cible" sizes="120px"/></div>
      </div>
      <div className="sr-prepa-texte">
        <p className="sr-pastille">{nb} · 1 tentative par jour</p>
        <p className="sr-but">{R.but}</p>
        <dl className="sr-regles">{R.points.map(([nom, texte]) => <div key={nom}><dt>{nom}</dt><dd>{texte}</dd></div>)}</dl>
        <div className="sr-gains"><Gain image="defis" nom="Participation" quand="dès l'arrivée">+5 DRIX</Gain><Gain image="sr-coupe" nom="Vainqueur" quand={`versés à ${fin}`}>+5 DRIX</Gain></div>
        {joueur ? <>
          <p className="sr-alerte"><TriangleAlert size={24} aria-hidden="true"/><span>Quitter consomme ta tentative</span></p>
          {souci && <p className="sr-souci" role="alert">{souci}</p>}
          <Action fleche disabled={enCours} aria-busy={enCours} onClick={onDemarrer}>{enCours ? "On prépare le défi…" : "Démarrer le défi"}</Action>
        </> : <>
          <p className="sr-souci">Un compte est nécessaire pour entrer au classement et gagner des DRIX.</p>
          <Action fleche onClick={() => demanderConnexion(J.page)}>Se connecter pour jouer</Action>
        </>}
        <div className="sr-suite"><VoirClassement cle={cle} aller={aller}/><VersLibre aller={aller}/></div>
        <p className="sr-note">
          {classement && (temps.length ? <>À battre aujourd'hui : <b>{texteTemps(temps[0].temps_ms)}</b>, {temps[0].joueur_pseudo}{temps.length > 1 && ` (${compte(temps.length, "temps", "temps")})`}. </> : <>Aucun temps enregistré pour le défi du {dateEcrite(jour)}. </>)}
          {record > 0 && <>Ton record{cle === "scoreur" && ` en ${nb}`} : <b>{texteTemps(record)}</b>. </>}
          Le défi se ferme à {fin} : le classement devient définitif, et le vainqueur reçoit son bonus.
        </p>
      </div>
    </Ecran>
  );
};
