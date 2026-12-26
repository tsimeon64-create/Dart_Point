// Le podium : trois marches, ou moins s'il y a moins de trois joueurs. Jamais de joueur inventé.
import { Crown } from "lucide-react";
import { nombre, signe } from "../profil/formats.js";
import { gradeDe } from "./grades.js";
import { Couronne, Visage } from "./Pieces";

const Marche = ({ j, place, moi, feu, onOuvrir }) => {
  const points = feu ? signe(j.semaine) : nombre(j.drix), cible = `podium:${j.id}`;
  return (
    <li className={`p${place}`}>
      <button type="button" className={moi ? "moi" : undefined} data-cible={cible} onClick={() => onOuvrir(j.id, cible)}
        aria-label={`Rang ${j.rang}, ${j.pseudo}${moi ? " (moi)" : ""}, ${gradeDe(j.drix).titre}, ${points} DRIX${feu ? " en 7 jours" : ""}`}>
        <span className="cl-podium-visage">{place === 1 && <Crown className="cl-couronne" size={30} aria-hidden="true"/>}<Couronne/><Visage id={j.id} pseudo={j.pseudo}/><span className="cl-medaille">{j.rang}</span>{moi && <span className="cl-etiquette">Moi</span>}</span>
        <span className="cl-face"><span className={`cl-podium-nom${j.pseudo.length > 11 ? " long" : ""}`}>{j.pseudo}</span><span className="cl-plaque">{points}</span></span>
      </button>
    </li>
  );
};

// L'ordre du code est 1, 2, 3 : c'est celui que lit un lecteur d'écran. Le dessin les place 2, 1, 3.
export const Podium = ({ liste, moiId, feu = false, onOuvrir }) => {
  const trois = liste.slice(0, 3);
  if (!trois.length) return null;
  return (
    <section className="cl-podium-zone" aria-label="Podium">
      <ol className={`cl-podium n${trois.length}`}>
        {trois.map((j, i) => <Marche key={j.id} j={j} place={i + 1} moi={j.id === moiId} feu={feu} onOuvrir={onOuvrir}/>)}
      </ol>
      {trois.length === 3 && <img className="cl-socle" alt="" width={355} height={206} decoding="async" srcSet="/grades/podium-360.webp 355w, /grades/podium-720.webp 710w" sizes="(min-width: 430px) 400px, 92vw" src="/grades/podium-720.webp"/>}
    </section>
  );
};
