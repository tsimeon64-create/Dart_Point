// ── LE DÉTAIL D'UN MATCH, POSÉ PAR-DESSUS L'ÉCRAN ──────────────────────────────
// Une fenêtre et pas une page : en la fermant (« Retour » du téléphone compris), on retrouve l'onglet, la
// période et l'endroit exact où l'on était.
import { useState } from "react";
import { Info } from "lucide-react";
import { PanneauStatsMatch } from "../StatsMatchPanel";
import { moyenneMaxi } from "../duel/regles.js";
import { Deplier, Fenetre, Pastille } from "../profil/Composants";
import { dateLongue, nombre } from "../profil/formats.js";
import { Manches } from "../profil/Historique";
import { formatDuel } from "../profil/statsJoueur.js";
import { estCricket, modeDe } from "./calculs.js";
import { ActionsRival } from "./OngletDuels";
import { Variation } from "./Pieces";

const TYPES = { drix: "Match classé", rivalite: "Rivalité", amical: "Match amical" };
export const DetailMatch = ({ v, variation, setPage, onFermer }) => {
  const [stats, setStats] = useState(false), d = v.duel, mode = modeDe(d);
  const partir = (p) => { onFermer(); setPage(p); };
  return (
    <Fenetre titre={`${v.gagne ? "Victoire" : "Défaite"} contre ${v.advPseudo}`} onFermer={onFermer}>
      <div className="st-match">
        <Pastille gagne={v.gagne}/><b>{nombre(v.moi)} – {nombre(v.lui)}</b><span><Variation v={v} variation={variation}/>{v.moy != null && <small>{nombre(v.moy, 1)} de moyenne</small>}</span>
      </div>
      <p className="pf-leg">{[dateLongue(v.date), formatDuel(d), TYPES[d.type]].filter(Boolean).join(" · ")}</p>
      {v.ecartees.length > 0 && <div className="st-info" role="note"><Info size={20} aria-hidden="true"/><p>{v.ecartees[0] == null ? "La moyenne de ce match" : v.ecartees.length > 1 ? `Les manches ${v.ecartees.map((i) => i + 1).join(", ")}` : `La manche ${v.ecartees[0] + 1}`} {v.ecartees.length > 1 ? "ont" : "a"} un nombre de fléchettes impossible : en {mode}, une manche gagnée ne peut pas dépasser {nombre(moyenneMaxi(mode), 1)} de moyenne. Elle ne compte pas dans tes records.</p></div>}
      {v.manches.length ? (<>
        <Manches manches={v.manches}/>
        <Deplier titre="Toutes les stats du match" ouvert={stats} onBascule={setStats}>{stats && <PanneauStatsMatch manches={v.manches} nomA={v.monPseudo} nomB={v.advPseudo} profil/>}</Deplier>
      </>) : <p className="pf-leg">{estCricket(mode) ? "Le Cricket n'enregistre pas le détail des manches." : "Le détail des manches n'existe pas pour ce match."}</p>}
      <ActionsRival id={v.advId} pseudo={v.advPseudo} setPage={partir}/>
    </Fenetre>
  );
};
