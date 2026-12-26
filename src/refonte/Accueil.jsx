import { useCallback, useEffect, useState } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { Blason } from "../classement/Blason";
import { GRADE_MAX, gradeDe, progressionDe } from "../classement/grades.js";
import { Avatar } from "./Avatar";
import { Banniere, Illustration } from "./Illustration";
import { useDefisDuJour } from "./useDefisDuJour";
import { NB_DEFIS } from "./defisJour";

const Tuile = ({ illu, titre, sous, onClick }) => (
  <button type="button" className="rf-carte rf-tuile" onClick={onClick}>
    <Illustration nom={illu} prioritaire/>
    <span className="rf-titre">{titre}</span>
    <span className="rf-sous">{sous}</span>
  </button>
);

const Ligne = ({ illu, titre, children, onClick }) => (
  <button type="button" className="rf-carte rf-ligne" onClick={onClick}>
    <Illustration nom={illu} sizes="130px" className={illu === "defis" ? "couchee" : ""}/>
    <span className="rf-ligne-corps"><span className="rf-titre">{titre}</span>{children}</span>
    <ChevronRight className="rf-chevron" size={24} aria-hidden="true"/>
  </button>
);

const Profil = ({ joueur, demandesAmis, onClick }) => {
  const drix = joueur.drix ?? 1000;
  const { pct, restant, prochain } = progressionDe(drix);
  return (
    <button type="button" className="rf-carte rf-profil" onClick={onClick}>
      <span className="rf-cache">Mon profil : </span>
      <Avatar joueur={joueur}>
        {demandesAmis > 0 && <span className="rf-pastille" style={{ top: -4, right: -4 }}>
          {demandesAmis > 9 ? "9+" : demandesAmis}<span className="rf-cache"> demande{demandesAmis > 1 ? "s" : ""} d'ami</span></span>}
      </Avatar>
      <span className="rf-profil-corps">
        <span className="rf-profil-haut">
          <span><span className="rf-pseudo">{joueur.pseudo}</span><span className="rf-sous rf-grade"><Blason drix={drix} size={24}/>{gradeDe(drix).titre}</span></span>
          <span className="rf-drix">{drix.toLocaleString("fr-FR")} DRIX</span>
        </span>
        <span className="rf-jauge" aria-hidden="true"><span style={{ width: `${pct}%` }}/></span>
        <span className="rf-sous rf-petit">
          {prochain ? <>{restant.toLocaleString("fr-FR")} DRIX avant <strong style={{ color: "var(--rf-texte)" }}>{prochain.titre}</strong></> : GRADE_MAX}
        </span>
      </span>
    </button>
  );
};

export const Accueil = ({ joueur, setJoueur, chargerJoueur, demandesAmis, aller, lire }) => {
  const [echec, setEchec] = useState(false);
  const defis = useDefisDuJour(joueur?.id, lire);

  // Le profil du téléphone s'affiche tout de suite, puis on le rafraîchit.
  // ⚠️ On FUSIONNE : email, nom et prénom viennent de la connexion, pas de cette lecture.
  const rafraichir = useCallback(() => {
    if (!joueur?.id) return;
    chargerJoueur(joueur.id).then((j) => {
      if (!j) { setEchec(true); return; }
      setEchec(false);
      setJoueur((avant) => {
        if (!avant || avant.id !== j.id) return avant;   // déconnecté pendant la lecture
        const complet = { ...avant, ...j };
        try { localStorage.setItem("dp_joueur", JSON.stringify(complet)); } catch { /* stockage plein */ }
        return complet;
      });
    }).catch(() => setEchec(true));
  }, [joueur?.id]); // eslint-disable-line
  useEffect(rafraichir, [rafraichir]);

  return (
    <div className="rf rf-pile">
      <h1 className="rf-cache">Accueil</h1>

      {joueur ? <Profil joueur={joueur} demandesAmis={demandesAmis} onClick={() => aller("mon-profil")}/> : (
        <div className="rf-carte rf-message" style={{ padding: 14 }}>
          <span style={{ flex: "1 1 150px" }}>
            <span className="rf-titre" style={{ fontSize: 17 }}>Suis ton niveau</span>
            <span className="rf-sous" style={{ marginTop: 3 }}>DRIX, stats et potes, gratuitement</span>
          </span>
          <button type="button" className="rf-bouton" style={{ color: "#0B0B0F", padding: "0 16px" }} onClick={() => aller("inscription")}>Créer un compte</button>
        </div>
      )}
      {echec && (
        <div className="rf-carte rf-message" role="status">
          <span>Profil non actualisé</span>
          <button type="button" onClick={() => { rafraichir(); defis.recharger(); }}>Réessayer</button>
        </div>
      )}

      {/* Un seul bouton pour toute la bannière : « Jouer » n'est que son habillage. */}
      <button type="button" className="rf-carte rf-banniere" onClick={() => aller("jeux")} aria-label="Lancer une partie">
        <Banniere/>
        <span className="rf-banniere-texte">
          <span className="rf-titre">Lancer<br/>une partie</span>
          <span className="rf-bouton">Jouer <ArrowRight size={22} strokeWidth={2.6} aria-hidden="true"/></span>
        </span>
      </button>

      <div className="rf-bas">
        <div className="rf-duo">
          <Tuile illu="drix" titre="Match DRIX" sous="Défie un joueur" onClick={() => aller("defi")}/>
          <Tuile illu="lieux" titre="Où jouer ?" sous="Bars et clubs" onClick={() => aller("bars")}/>
        </div>
        <div className="rf-rangs">
          <Ligne illu="defis" titre="Défis du jour" onClick={() => aller("defis-jour")}>
            {defis.etat === "ok" && <span className="rf-compte">{defis.faits}/{NB_DEFIS}<span className="rf-cache"> relevés</span></span>}
            {defis.etat === "charge" && <span className="rf-compte">…/{NB_DEFIS}</span>}
            {defis.etat === "erreur" && <span className="rf-sous rf-petit">Compte indisponible</span>}
            {defis.etat === "visiteur" && <span className="rf-sous rf-petit">{NB_DEFIS} défis chaque jour</span>}
          </Ligne>
          <Ligne illu="comptoir" titre="Le Comptoir" onClick={() => aller("communaute")}/>
        </div>
      </div>
    </div>
  );
};
