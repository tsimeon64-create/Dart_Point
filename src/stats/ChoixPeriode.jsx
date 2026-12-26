// ── « SUR QUELS MATCHS ? » : LA PÉRIODE ET LE MODE, COMMUNS AUX CINQ ONGLETS ───
import { useState } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import { Fenetre } from "../profil/Composants";
import { compte } from "../profil/formats.js";
import { PERIODES, datesEcrites, periodeEcrite } from "./calculs.js";

const Option = ({ groupe, coche, inactif = false, onChange, titre, note, nb }) => (
  <label className="st-option">
    <input type="radio" name={groupe} className="rf-cache" checked={coche} disabled={inactif} onChange={onChange}/>
    <span className="st-qui"><b>{titre}</b>{note && <small>{note}</small>}</span>{nb && <span className="st-fin">{nb}</span>}
  </label>
);

// `par` : le résultat de chaque période, déjà filtré. `saison` : la lecture de la date de début.
export const ChoixPeriode = ({ periode, onPeriode, mode, onMode, modes, par, saison, reperes }) => {
  const [ouvert, setOuvert] = useState(false);
  const f = par[periode], nomMode = modes.find(([m]) => m === mode)?.[1] || mode;
  const sansDate = saison.etat === "erreur" ? "Date de début illisible pour le moment" : saison.etat === "charge" ? "Je cherche la date de début…" : "Date de début inconnue";
  return (<>
    <button type="button" className="st-periode" aria-haspopup="dialog" onClick={() => setOuvert(true)}>
      <CalendarDays size={22} aria-hidden="true"/>
      <span className="st-qui"><span className="rf-cache">Matchs pris en compte : </span><b>{f ? periodeEcrite(periode, f.duels.length) : "Saison"}</b><small>{nomMode} · {f ? datesEcrites(periode, f, reperes) : sansDate}</small></span>
      <ChevronDown size={22} aria-hidden="true"/>
    </button>
    {ouvert && (
      <Fenetre titre="Sur quels matchs ?" onFermer={() => setOuvert(false)}>
        <fieldset className="st-options"><legend>Période</legend>
          {PERIODES.map(([cle, nom]) => <Option key={cle} groupe="st-periode" coche={cle === periode} inactif={!par[cle]} onChange={() => onPeriode(cle)} titre={nom}
            note={par[cle] ? datesEcrites(cle, par[cle], reperes) : sansDate} nb={par[cle] && compte(par[cle].duels.length, "match")}/>)}
        </fieldset>
        {saison.etat === "erreur" && <button type="button" className="pf-lien" onClick={saison.relire}>Réessayer de lire la saison</button>}
        {modes.length > 1 && <fieldset className="st-options en-ligne"><legend>Mode</legend>
          {modes.map(([cle, nom]) => <Option key={cle} groupe="st-mode" coche={cle === mode} onChange={() => onMode(cle)} titre={nom}/>)}
        </fieldset>}
        <button type="button" className="rf-bouton plein" onClick={() => setOuvert(false)}>{f?.duels.length ? `Voir ${compte(f.duels.length, "match")}` : "Fermer"}</button>
      </Fenetre>
    )}
  </>);
};
