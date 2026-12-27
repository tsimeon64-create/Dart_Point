// ── LES BADGES GAGNÉS PENDANT LE MATCH ─────────────────────────────────────────
// Une fenêtre quand ils tombent, puis une ligne dans le bilan. La liste vient de ScoreurDuel (App.jsx),
// qui relit la vraie base après l'enregistrement : rien n'est annoncé avant.
import { useEffect, useRef } from "react";
import { Fenetre } from "../profil/Composants";
import { Medaille } from "./Medaille";
import "./badges.css";

const Liste = ({ badges, size, seul = false }) => (
  <ul className={`bg-gagnes${seul ? " seul" : ""}`}>{badges.map((b) => <li key={b.id}><Medaille b={b} size={size}/><span><b>{b.nom}</b><span>{b.desc}</span></span></li>)}</ul>
);
const titre = (badges) => (badges.length > 1 ? `${badges.length} badges débloqués` : "Badge débloqué");

export const FenetreGagnes = ({ badges, onFermer, onVoir }) => {
  // La fenêtre arrive toute seule, parfois sous un doigt déjà en route vers « Revanche » : ce premier appui ne compte pas.
  const nee = useRef(0), pret = (f) => () => { if (performance.now() - nee.current > 500) f(); };
  useEffect(() => { nee.current = performance.now(); }, []);
  return (
    <Fenetre titre={titre(badges)} classe="bg-detail" onFermer={pret(onFermer)}>
      <Liste badges={badges} size={badges.length > 1 ? 76 : 180} seul={badges.length === 1}/>
      <div className="bg-actions">
        <button type="button" className="rf-bouton plein" onClick={pret(onVoir)}>Voir ma collection</button>
        <button type="button" className="rf-bouton contour plein" onClick={pret(onFermer)}>Continuer</button>
      </div>
    </Fenetre>
  );
};

export const BilanBadges = ({ badges }) => (badges?.length ? (
  <section className="pf-carte" aria-label={titre(badges)}><h2 className="pf-h3" style={{ marginBottom: 8 }}>{titre(badges)}</h2><Liste badges={badges} size={60}/></section>
) : null);
