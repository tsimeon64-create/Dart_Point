import { Illustration } from "./Illustration";
import { demanderConnexion } from "./destination";

const RAISONS = [
  ["defi-ami", "ami", "Défie un ami", "Connecte-toi pour retrouver tes amis et choisir ton adversaire."],
  ["defi", "drix", "Joue un match DRIX", "Connecte-toi pour choisir un adversaire et faire évoluer ton classement."],
  ["duel-", "drix", "Prépare ton duel", "Connecte-toi pour défier ce joueur."],
  ["scoreur-bot", "ami", "Affronte le bot d'un pote", "Connecte-toi pour choisir le pote à affronter."],
  ["scoreur", "drix", "Rejoins ce match", "Connecte-toi pour ouvrir cette partie."],
];

// Affichée à la place d'une page de membre : après la connexion, on revient sur cette page.
export const PorteConnexion = ({ page, onRetour }) => {
  const [, illu, titre, texte] = RAISONS.find(([p]) => page.startsWith(p))
    || [null, "drix", "Connecte-toi", "Cette page est réservée aux joueurs inscrits. L'inscription est gratuite."];
  return (
    <div className="rf">
      <div className="rf-carte rf-porte">
        <Illustration nom={illu} sizes="150px" prioritaire/>
        <h1>{titre}</h1>
        <p>{texte}</p>
        <button type="button" className="rf-bouton" onClick={() => demanderConnexion(page)}>Se connecter</button>
        <button type="button" className="rf-bouton contour" onClick={() => demanderConnexion(page, true)}>Créer un compte</button>
        <button type="button" className="rf-bouton contour" style={{ border: 0, marginBottom: 0 }} onClick={onRetour}>Retour</button>
      </div>
    </div>
  );
};
