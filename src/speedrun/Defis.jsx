// ── LES SPEEDRUNS DU JOUR ──────────────────────────────────────────────────────
// Le compteur, les deux défis, l'entraînement libre. Ouvrir un défi montre ses règles : rien n'est consommé.
import { useEffect, useState } from "react";
import { ChevronRight, Dumbbell, Gamepad2, Trophy } from "lucide-react";
import { Panne } from "../profil/Composants";
import { Illustration } from "../refonte/Illustration";
import { NB_DEFIS, texteTemps } from "../refonte/defisJour.js";
import { useDefisDuJour } from "../refonte/useDefisDuJour.js";
import { Action, Ecran } from "./Pieces";
import { JEUX, PAGE_LIBRE } from "./jeux.js";
import { lireRecord, nbVolees, sinon } from "./lectures.js";
import { resultatLocal } from "./partie.js";

const SOUS = { finish: "5 sorties à trouver", scoreur: "501 à 0 en calcul mental" };

const Carte = ({ J, defis, joueur, record, aller }) => {
  const l = defis.etat === "ok" ? defis.mes[J.cle] : null, jour = J.jour();
  // Un temps pas encore parti (coupure) compte quand même : il est rangé sur ce téléphone.
  const local = joueur ? resultatLocal(J.cle, joueur.id, jour) : null, temps = l?.statut === "termine" ? Number(l.temps_ms) : local?.corps.temps_ms ?? null;
  const fait = !!l || !!local, meilleur = record === undefined ? null : temps && record ? Math.min(temps, record) : temps || record;
  return (
    <article className={`sr-carte sr-${J.cle}`}>
      <div>
        <h2>{J.nom}</h2>
        <p>{SOUS[J.cle]}</p>
        {(fait || meilleur > 0) && <dl>
          {fait && <div><dt>Ton temps du jour</dt><dd>{temps ? texteTemps(temps) : "Abandonné"}</dd></div>}
          {meilleur > 0 && <div><dt>Ton record{J.cle === "scoreur" && ` en ${nbVolees("scoreur", jour)} volées`}</dt><dd>{texteTemps(meilleur)}</dd></div>}
        </dl>}
        <Action fleche onClick={() => aller(J.page)}>{fait ? (temps ? "Voir mon résultat" : "Voir ma tentative") : "Relever le défi"}</Action>
      </div>
      <Illustration nom={J.image} sizes="(min-width: 768px) 220px, 160px" prioritaire/>
    </article>
  );
};
const Rang = ({ icone: I, children, onClick }) => <button type="button" className="sr-rang-lien" onClick={onClick}><I size={26} aria-hidden="true"/><span>{children}</span><ChevronRight size={24} aria-hidden="true"/></button>;

export const Defis = ({ joueur, aller, lire }) => {
  const id = joueur?.id, defis = useDefisDuJour(id, lire), [records, setRecords] = useState({});
  useEffect(() => {
    if (!id) return undefined;
    let ok = true;
    Object.values(JEUX).forEach((J) => sinon(lireRecord(J.cle, id, J.jour())).then((r) => { if (ok) setRecords((x) => ({ ...x, [J.cle]: r })); }));
    return () => { ok = false; };
  }, [id, defis.mes]);
  const abandon = defis.etat === "ok" && Object.values(JEUX).some((J) => { const l = defis.mes[J.cle]; return l && l.statut !== "termine" && !resultatLocal(J.cle, id, J.jour()); });
  return (
    <Ecran classe="sr-accueil">
      <h1 className="sr-titre droit" tabIndex={-1}>Speedruns du jour</h1>
      <p className="sr-compteur" role="status">
        {defis.etat === "ok" && <><b>{defis.faits}/{NB_DEFIS}</b> défis {abandon ? "relevés" : "terminés"}</>}
        {defis.etat === "charge" && `…/${NB_DEFIS} défis terminés`}
        {defis.etat === "erreur" && "Compte indisponible pour le moment"}
        {defis.etat === "visiteur" && `${NB_DEFIS} défis chaque jour, une tentative chacun`}
      </p>
      <p className="sr-filet laiton"><Illustration nom="sr-flechettes" sizes="34px" prioritaire/></p>
      {defis.etat === "erreur" && <Panne texte="Impossible de lire tes défis pour le moment." onReessayer={defis.recharger}/>}
      <div className="sr-cartes">{Object.values(JEUX).map((J) => <Carte key={J.cle} J={J} defis={defis} joueur={joueur} record={records[J.cle]} aller={aller}/>)}</div>
      <nav className="sr-rangs" aria-label="Aussi">
        <Rang icone={Dumbbell} onClick={() => aller(PAGE_LIBRE)}>Entraînement libre</Rang>
        <Rang icone={Trophy} onClick={() => aller(JEUX.finish.classement)}>Classement du jour</Rang>
        <Rang icone={Gamepad2} onClick={() => aller("jeux-flechettes")}>Autres mini-jeux</Rang>
      </nav>
    </Ecran>
  );
};
