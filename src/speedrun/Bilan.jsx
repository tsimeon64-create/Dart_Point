// ── LE BILAN DU DÉFI ───────────────────────────────────────────────────────────
import { useEffect, useRef, useState } from "react";
import { Check, LoaderCircle, TriangleAlert } from "lucide-react";
import { Illustration } from "../refonte/Illustration";
import { texteDuree, texteTemps } from "../refonte/defisJour.js";
import { compte, rangEcrit } from "../profil/formats.js";
import { recordDe } from "./resume.js";
import { Details, Temps3 } from "./Details";
import { Action, Ecran, JouerA, RetourDefis, VoirClassement } from "./Pieces";
import { JEUX, heureDeFin, jourFini } from "./jeux.js";

// L'état de l'envoi et les +5, toujours à la même place : rien ne vient couvrir le titre.
// `neuf` : ils viennent d'être confirmés. L'annonce animée ne passe qu'une fois.
const Gains = ({ envoi, neuf, inscrit, cle, jour, onReessayer }) => (
  <div className="sr-gains-bilan">
    {envoi === "envoi" ? <p className="sr-envoi" role="status"><LoaderCircle size={22} aria-hidden="true"/><span>Enregistrement en cours…</span></p>
      : envoi === "echec" ? <div className="sr-envoi souci" role="alert"><TriangleAlert size={22} aria-hidden="true"/><span>Pas encore enregistré. Ton temps est gardé sur ce téléphone : il partira tout seul au retour du réseau.</span><button type="button" onClick={onReessayer}>Réessayer</button></div>
        : <p className={`sr-acquis${neuf ? " neuf" : ""}`} role={neuf ? "status" : undefined}><Check size={22} strokeWidth={3} aria-hidden="true"/><span>Participation</span><b>+5 DRIX</b><small>{inscrit === false ? "pas encore dans ton historique" : neuf ? "viennent d'arriver" : "reçus"}</small></p>}
    <p className="sr-potentiel"><Illustration nom="sr-coupe" sizes="30px"/><span>Bonus du vainqueur : <b>+5 DRIX</b> au meilleur temps, versés après la fin du défi, à {heureDeFin(cle, jour)}.</span></p>
  </div>
);

export const Bilan = ({ b, joueur, envoi, vu, onVu, autreTemps, inscrit, classement, record, autreLibre, nouveau, onNouveau, onReessayer, aller, auxDefis }) => {
  const J = JEUX[b.cle], confirme = envoi === "ok", titre = useRef(null);
  // Décidé au premier « enregistré » vu par cet écran, et retenu : revenir du classement ne rejoue rien.
  const [neuf, setNeuf] = useState(false);
  useEffect(() => { if (confirme && !vu) { setNeuf(true); onVu(); } }, [confirme]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { titre.current?.focus({ preventScroll: true }); }, []);
  const moi = classement?.find((l) => l.joueur_id === joueur.id && l.termine), total = classement?.filter((l) => l.termine).length || 0;
  const r = record === undefined ? null : recordDe(record, b.officiel, confirme), unite = b.cle === "finish" ? "sortie" : "volée";
  return (
    <Ecran cle={b.cle} classe="sr-bilan">
      <div className="sr-bilan-haut">
        <p className="sr-banniere">{J.nom}</p>
        <Illustration nom="sr-coupe" className="sr-coupe" sizes="(min-width: 768px) 260px, 170px" prioritaire/>
        <h1 className="sr-termine" tabIndex={-1} ref={titre}>Défi terminé</h1>
        <p className="sr-gros">{texteDuree(b.officiel)}</p>
        <p className="sr-sous">{compte(b.nb, unite)} · {compte(b.erreurs, "erreur")}</p>
        {moi && <p className="sr-rang"><b>{rangEcrit(moi.rang)}</b> sur {total}, classement {jourFini(b.cle, b.jour) ? "définitif" : "provisoire"}</p>}
        {r?.battu && <p className="sr-record"><Illustration nom="sr-medaille" sizes="40px"/><span><b>Record personnel battu !</b><small>Avant : {texteTemps(r.avant)}{b.cle === "scoreur" && `, en ${b.nb} volées`}</small></span></p>}
        {r && !r.battu && r.avant > 0 && <p className="sr-sous">Ton record{b.cle === "scoreur" && ` en ${b.nb} volées`} : {texteTemps(r.avant)}</p>}
        {autreTemps && <p className="sr-souci" role="status">Un autre temps était déjà enregistré pour ce défi : c'est lui qui compte.</p>}
        <Gains envoi={envoi} neuf={neuf} inscrit={inscrit} cle={b.cle} jour={b.jour} onReessayer={onReessayer}/>
      </div>
      <div className="sr-bilan-bas">
        <Details b={b}/>
        <Temps3 b={b}/>
        <div className="sr-suite">
          {nouveau && <Action onClick={onNouveau}>Voir le nouveau défi</Action>}
          {autreLibre && <JouerA cle={J.autre} aller={aller}/>}
          <VoirClassement cle={b.cle} aller={aller}>Classement</VoirClassement>
          <RetourDefis auxDefis={auxDefis}/>
        </div>
      </div>
    </Ecran>
  );
};

// La tentative a été prise sans aller au bout : on le dit, on propose la suite.
export const Utilisee = ({ cle, jour, autreLibre, nouveau, onNouveau, aller, auxDefis, children }) => (
  <Ecran cle={cle} classe="sr-bilan sr-seul">
    <div className="sr-bilan-haut">
      <p className="sr-banniere">{JEUX[cle].nom}</p>
      <Illustration nom={JEUX[cle].image} className="sr-coupe" sizes="170px" prioritaire/>
      <h1 className="sr-termine" tabIndex={-1}>Tentative utilisée</h1>
      <p className="sr-sous">Tu as quitté ce défi avant la fin : il ne compte pas au classement et ne rapporte pas de DRIX. {nouveau ? "Un nouveau défi est prêt." : `Prochain défi à ${heureDeFin(cle, jour)}.`}</p>
    </div>
    <div className="sr-suite">
      {nouveau && <Action onClick={onNouveau}>Voir le nouveau défi</Action>}
      {autreLibre && <JouerA cle={JEUX[cle].autre} aller={aller}/>}
      {children}
      <VoirClassement cle={cle} aller={aller}>Classement</VoirClassement>
      <RetourDefis auxDefis={auxDefis}/>
    </div>
  </Ecran>
);
