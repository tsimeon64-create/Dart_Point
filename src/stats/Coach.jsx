// ── MON COACH ET MON OBJECTIF ──────────────────────────────────────────────────
import { useState } from "react";
import { ChevronRight, GraduationCap, Minus, Plus } from "lucide-react";
import { Illustration } from "../refonte/Illustration";
import { compte, nombre, pourcent } from "../profil/formats.js";
import { conseilDe, objectifPropose } from "./calculs.js";

// L'objectif reste sur ce téléphone, rangé par compte. Tant que le joueur n'y touche pas, c'est une proposition.
const cle = (id) => `dp_stats_objectif_${id}`;
const lire = (id) => { try { const n = Number(localStorage.getItem(cle(id))); return n >= 1 && n <= 100 ? n : null; } catch { return null; } };
export const useObjectif = (id, pct) => {
  const [garde, setGarde] = useState(() => lire(id));
  const changer = (n) => { const v = Math.max(1, Math.min(100, n)); setGarde(v); try { localStorage.setItem(cle(id), String(v)); } catch { /* stockage indisponible : il vaut pour cette visite */ } };
  return { valeur: garde ?? objectifPropose(pct), propose: garde == null, changer };
};

export const Objectif = ({ objectif, f }) => {
  const { valeur, propose, changer } = objectif, atteint = f.taux != null && (f.conclues * 100) / f.essais >= valeur;
  return (
    <div className="st-objectif">
      <p><b>{propose ? "Objectif proposé" : "Mon objectif"} : {pourcent(valeur)}</b>
        <small>{f.essais > 0 ? (atteint ? "Atteint sur ces matchs." : `${f.essais === 1 ? "Sur cette volée" : `Sur ces ${nombre(f.essais)} volées`}, il faudrait ${compte(Math.ceil((valeur * f.essais) / 100), "sortie", "sorties")}.`) : "Il se comptera dès tes prochaines volées à portée de sortie."}</small></p>
      <button type="button" className="rf-icone" aria-label={`Baisser l'objectif, ${pourcent(valeur)} maintenant`} disabled={valeur <= 1} onClick={() => changer(valeur - 1)}><Minus size={20} aria-hidden="true"/></button>
      <button type="button" className="rf-icone" aria-label={`Monter l'objectif, ${pourcent(valeur)} maintenant`} disabled={valeur >= 100} onClick={() => changer(valeur + 1)}><Plus size={20} aria-hidden="true"/></button>
    </div>
  );
};

// `sur` : la période, écrite. Le conseil porte sur ces matchs-là et peut changer avec eux.
export const Coach = ({ s, id, sur, objectif, setPage }) => {
  const c = conseilDe(s, id);
  return (
    <section className="pf-carte st-coach" aria-labelledby="st-coach">
      <div className="st-coach-image"><Illustration nom="coach" sizes="130px"/></div>
      <div className="st-coach-texte">
        <h2 className="pf-h2" id="st-coach"><GraduationCap size={26} aria-hidden="true" className="st-orange"/>Mon coach</h2>
        <p className="st-coach-mot">{c.titre}</p>
      </div>
      <div className="st-coach-suite">
        <p>{c.fait} <span className="pf-mini">{sur}</span></p>
        {c.exercice.note && <p className="pf-leg">{c.exercice.note}</p>}
        {c.cle === "fermeture" && <Objectif objectif={objectif} f={s.fermeture}/>}
        <button type="button" className="du-action st-action" onClick={() => setPage(c.exercice.page)}>{c.exercice.nom}<ChevronRight size={22} aria-hidden="true"/></button>
      </div>
    </section>
  );
};
