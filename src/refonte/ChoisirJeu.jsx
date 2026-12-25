import { useEffect, useRef, useState } from "react";
import { CircleHelp, Bot, ChevronRight, Crosshair, Gamepad2, History, Ship, Target, Zap } from "lucide-react";
import { JEU } from "../AppArcade";
import { Illustration } from "./Illustration";
import { useDefisDuJour } from "./useDefisDuJour";
import { NB_DEFIS, lireRecordsDuJour, texteRestants, texteTemps } from "./defisJour";
import { lireDernierePartie, libellePartie, pageRejouer } from "./dernierePartie";

// Une page par onglet : le bouton Retour d'un jeu ramène au bon onglet.
export const ONGLETS_JEUX = { "jeux": "Jeux", "jeux-sans": "Entraînement", "jeux-competition": "Compétition" };

const Large = ({ illu, titre, sous, etat, onClick }) => (
  <button type="button" className="rf-carte rf-large" onClick={onClick}>
    <Illustration nom={illu} sizes="(min-width: 1024px) 220px, 160px" prioritaire/>
    <span className="rf-large-corps">
      <span className="rf-titre">{titre}</span>
      <span className="rf-sous">{sous}</span>
      {etat && <span className="rf-etat">{etat}</span>}
    </span>
    <ChevronRight className="rf-chevron" size={28} strokeWidth={2.4} aria-hidden="true"/>
  </button>
);

const JEUX = [
  { page: "scoreur-501", illu: "501", nom: "501", muet: true },   // le chiffre est déjà dans l'image
  { page: "scoreur-301", illu: "301", nom: "301", muet: true },
  { page: "cricket-config", illu: "cricket", nom: "Cricket" },
  { page: "jeux-capital", illu: "capital", nom: "Le Capital" },
  { page: "rush-mode", illu: "rush", nom: "Rush Mode" },
  { page: "tournois-potes", illu: "tournoi", nom: "Tournoi entre potes" },
];

const OngletJeux = ({ joueur, aller }) => {
  const [derniere] = useState(() => lireDernierePartie(joueur?.id));
  return (
    <>
      {derniere && (
        <div className="rf-carte rf-derniere">
          <History size={28} strokeWidth={1.8} aria-hidden="true"/>
          <div><span className="rf-titre">Dernière partie</span><span className="rf-sous">{libellePartie(derniere)}</span></div>
          <button type="button" className="rf-bouton" aria-label={`Rejouer : ${libellePartie(derniere)}`} onClick={() => aller(pageRejouer(derniere))}>Rejouer</button>
        </div>
      )}
      <div className="rf-grille">
        {JEUX.map((j) => (
          <button key={j.page} type="button" className="rf-carte rf-jeu" aria-label={j.muet ? j.nom : undefined} onClick={() => aller(j.page)}>
            <Illustration nom={j.illu} prioritaire/>
            {!j.muet && <span className={`rf-titre${j.nom.length > 14 ? " long" : ""}`}>{j.nom}</span>}
          </button>
        ))}
      </div>
      <button type="button" className="rf-carte rf-liste" style={{ marginTop: 12 }} onClick={() => aller("jeux-flechettes")}>
        <Gamepad2 size={26} aria-hidden="true"/>
        <span><span className="rf-titre">Autres jeux</span><span className="rf-sous">Bot d'un pote, Double Down, Touché-Coulé…</span></span>
        <ChevronRight className="rf-chevron" size={24} aria-hidden="true"/>
      </button>
    </>
  );
};

const OngletEntrainement = ({ aller }) => (
  <div className="rf-larges">
    <Large illu="calcul" titre="Calcul mental" sous="Un score à trouver" onClick={() => aller("entrainement-finish")}/>
    <Large illu="finish-speedrun" titre="Finish Speedrun" sous="5 sorties contre la montre" onClick={() => aller("chrono-finish")}/>
    <Large illu="scoreur-speedrun" titre="Scoreur Speedrun" sous="Passe de 501 à 0" onClick={() => aller("chrono-scoreur")}/>
  </div>
);

// Aucune de ces cartes n'envoie de défi : elles ouvrent la page où l'on choisit son
// adversaire, puis les réglages, puis « Défier ».
const OngletCompetition = ({ joueur, aller, lire }) => {
  const defis = useDefisDuJour(joueur?.id, lire);
  const sous = {
    ok: texteRestants(defis.faits), charge: "Chargement…", erreur: "Compte indisponible", visiteur: `${NB_DEFIS} défis chaque jour`,
  }[defis.etat];
  return (
    <div className="rf-larges">
      <Large illu="drix" titre="Match DRIX" sous="Joue pour le classement" onClick={() => aller("defi")}/>
      <Large illu="ami" titre="Défier un ami" sous="Choisis ton adversaire" onClick={() => aller("defi-ami")}/>
      <Large illu="defis" titre="Défis du jour" sous={sous} onClick={() => aller("defis-jour")}/>
    </div>
  );
};

export const ChoisirJeu = ({ page, onOnglet, joueur, aller, lire }) => {
  const pages = Object.keys(ONGLETS_JEUX);
  const refs = useRef({});
  const clavier = (e) => {
    const i = pages.indexOf(page);
    const cible = { ArrowRight: (i + 1) % pages.length, ArrowLeft: (i + pages.length - 1) % pages.length, Home: 0, End: pages.length - 1 }[e.key];
    if (cible === undefined) return;
    e.preventDefault();
    onOnglet(pages[cible]);
    refs.current[pages[cible]]?.focus();
  };
  return (
    <div className="rf">
      <h1 className="rf-h1">Choisis ton jeu</h1>
      <div className="rf-onglets" role="tablist" aria-label="Types de jeux" onKeyDown={clavier}>
        {pages.map((p) => (
          <button key={p} ref={(el) => { refs.current[p] = el; }} type="button" role="tab" id={`onglet-${p}`} aria-controls="panneau-jeux"
            aria-selected={p === page} tabIndex={p === page ? 0 : -1} onClick={() => onOnglet(p)}>{ONGLETS_JEUX[p]}</button>
        ))}
      </div>
      <div role="tabpanel" id="panneau-jeux" aria-labelledby={`onglet-${page}`}>
        {page === "jeux" && <OngletJeux joueur={joueur} aller={aller}/>}
        {page === "jeux-sans" && <OngletEntrainement aller={aller}/>}
        {page === "jeux-competition" && <OngletCompetition joueur={joueur} aller={aller} lire={lire}/>}
      </div>
    </div>
  );
};

const AUTRES = [
  { page: "scoreur-bot", icone: Bot, nom: "Affronte le bot d'un pote", sous: "Son vrai niveau, son style de jeu" },
  { page: "double-down", icone: Zap, nom: "Double Down", sous: "9 cibles imposées. Ratée : score divisé par deux" },
  { page: "touche-coule", icone: Ship, nom: "Touché-Coulé", sous: "La bataille navale sur cible" },
  { page: "horloge-double", icone: Crosshair, nom: "Horloge Double", sous: "De D1 à D20, puis le Bull" },
  { page: "arcade", icone: Gamepad2, nom: `${JEU} (bêta)`, sous: "Cadeaux et pouvoirs : tout peut basculer" },
  { page: "scoreur-libre", icone: Target, nom: "Scoreur rapide", sous: "2 joueurs, 301, 501 ou 701, sans compte" },
];
export const AutresJeux = ({ aller, onAide }) => (
  <div className="rf">
    <h1 className="rf-h1" style={{ marginBottom: 14 }}>Autres jeux</h1>
    <div className="rf-listes">
      {AUTRES.map(({ page, icone: I, nom, sous }) => (
        <button key={page} type="button" className="rf-carte rf-liste" onClick={() => aller(page)}>
          <I size={26} aria-hidden="true"/>
          <span><span className="rf-titre">{nom}</span><span className="rf-sous">{sous}</span></span>
          <ChevronRight className="rf-chevron" size={24} aria-hidden="true"/>
        </button>
      ))}
    </div>
    <button type="button" className="rf-bouton contour" style={{ marginTop: 14 }} onClick={onAide}><CircleHelp size={20} aria-hidden="true"/> Comment ça marche ?</button>
  </div>
);

// ── DÉFIS DU JOUR ──────────────────────────────────────────────────────────────
export const DefisDuJour = ({ joueur, aller, lire }) => {
  const defis = useDefisDuJour(joueur?.id, lire);
  const [records, setRecords] = useState(null);   // null = en lecture ou illisible : on n'affiche rien
  useEffect(() => {
    let vivant = true;
    lireRecordsDuJour(lire).then((r) => { if (vivant) setRecords(r); }).catch(() => {});
    return () => { vivant = false; };
  }, [lire]);

  const sous = (cle, regle) => {
    const r = records?.[cle];
    if (!r) return regle;
    if (!r.record) return `${regle}. Personne n'a encore de temps aujourd'hui`;
    return `${regle}. À battre : ${texteTemps(r.record.temps_ms)}, ${r.record.joueur_pseudo}`;
  };
  const etat = (cle) => {
    if (defis.etat !== "ok") return null;
    const m = defis.mes[cle];
    if (!m) return "À relever";
    return m.statut === "termine" ? `Fait : ${texteTemps(m.temps_ms)}` : "Tentative du jour utilisée";
  };
  return (
    <div className="rf">
      <h1 className="rf-h1">Défis du jour</h1>
      <p className="rf-sous" style={{ marginBottom: 14 }} role="status">
        {defis.etat === "ok" && `${texteRestants(defis.faits)}. Une tentative par défi, chaque jour.`}
        {defis.etat === "charge" && "Chargement de tes défis…"}
        {defis.etat === "erreur" && "Impossible de lire tes défis pour le moment."}
        {defis.etat === "visiteur" && "Une tentative par défi, chaque jour. Connecte-toi pour entrer au classement."}
      </p>
      {defis.etat === "erreur" && <button type="button" className="rf-bouton contour" style={{ marginBottom: 14 }} onClick={defis.recharger}>Réessayer</button>}
      <div className="rf-larges">
        <Large illu="finish-speedrun" titre="Finish Speedrun" sous={sous("finish", "5 sorties contre la montre")} etat={etat("finish")} onClick={() => aller("chrono-finish")}/>
        <Large illu="scoreur-speedrun" titre="Scoreur Speedrun" sous={sous("scoreur", "Passe de 501 à 0")} etat={etat("scoreur")} onClick={() => aller("chrono-scoreur")}/>
      </div>
    </div>
  );
};
