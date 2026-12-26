// ── RÉACTIONS AU MATCH ─────────────────────────────────────────────────────────
// Les cinq types déjà enregistrés en base (live_reactions.type) : ne pas les renommer, seuls leurs
// noms à l'écran ont changé. Rien ne part sans un toucher.
import { useRef, useState } from "react";
import { Flame, Frown, PartyPopper, Target, Zap } from "lucide-react";
import { useVivant } from "../profil/Composants";
import { nombre } from "../profil/formats.js";
import "./onglets.css";

const TYPES = [
  ["bravo", "Bravo", PartyPopper],
  ["finish", "Quel tir\u00a0!", Target],
  ["feu", "En feu", Flame],
  ["180", "180\u00a0!", Zap],
  ["bust", "Aïe\u00a0!", Frown],
];
const PAUSE = 3000;   // la même réaction, une fois toutes les 3 s au plus

export const Reactions = ({ reactions, joueur, reagir }) => {
  const vivant = useVivant(), bloquees = useRef(new Set()), [envoyees, setEnvoyees] = useState({}), [info, setInfo] = useState(null);
  const toucher = async (type, nom) => {
    if (!joueur || bloquees.current.has(type)) return;
    bloquees.current.add(type);   // tout de suite : deux touchers peuvent arriver avant l'affichage suivant
    setEnvoyees((e) => ({ ...e, [type]: true })); setInfo(null);
    const liberer = () => { bloquees.current.delete(type); if (vivant.current) setEnvoyees((e) => ({ ...e, [type]: false })); };
    const fin = Date.now() + PAUSE;
    try {
      const partie = await reagir(type);   // false : la même vient déjà de partir d'ailleurs sur l'écran
      if (vivant.current) setInfo({ texte: partie === false ? "Réaction déjà envoyée, attends quelques secondes." : `Réaction envoyée : ${nom}` });
      setTimeout(liberer, Math.max(0, fin - Date.now()));
    } catch {
      liberer();
      if (vivant.current) setInfo({ panne: true, texte: navigator.onLine === false ? "Tu es hors connexion : ta réaction n'est pas partie." : "Ta réaction n'est pas partie. Réessaie." });
    }
  };
  const liste = reactions || [];
  return (
    <div className="do-reagir">
      <div className="do-reactions" role="group" aria-label="Réagir au match">
        {TYPES.map(([type, nom, Icone]) => {
          const n = liste.filter((r) => r.type === type).length, mienne = !!joueur && liste.some((r) => r.type === type && String(r.joueur_id) === String(joueur.id));
          return (
            <button key={type} type="button" className={`do-reaction${mienne ? " mienne" : ""}${envoyees[type] ? " envoyee" : ""}`} disabled={!joueur} aria-disabled={envoyees[type] || undefined}
              aria-label={`${nom}, ${nombre(n)}${mienne ? ", tu as déjà réagi" : ""}`} onClick={() => toucher(type, nom)}>
              <span className="do-reaction-haut"><Icone size={20} aria-hidden="true"/>{nombre(n)}</span><span>{nom}</span>
            </button>
          );
        })}
      </div>
      {!joueur && <p className="pf-mini">Connecte-toi pour réagir.</p>}
      {info?.panne ? <p className="pf-erreur" role="alert">{info.texte}</p> : <span className="rf-cache" role="status">{info?.texte}</span>}
    </div>
  );
};
