// ── LE DÉTAIL : CHAQUE SORTIE, OU CHAQUE CALCUL ────────────────────────────────
import { compte } from "../profil/formats.js";
import { texteDuree } from "../refonte/defisJour.js";

const Temps = ({ d, lente }) => <span className="sr-d-temps">{d.ms != null && <b>{texteDuree(d.ms)}</b>}{lente && <small className="sr-lente">La plus lente</small>}{d.fautes > 0 && <small className="sr-faute">{compte(d.fautes, "erreur")}</small>}</span>;

const Sortie = ({ d, lente }) => (
  <li className={lente ? "lente" : undefined}>
    <span className="sr-d-n">{d.n}</span><strong className="sr-d-score">{d.avant}</strong>
    <span className="sr-d-corps">{d.ta ? <><small>Ta sortie</small><b>{d.ta}</b>{d.autre && <small>Autre solution : {d.autre}</small>}</> : <><small>Une solution</small><b>{d.autre}</b></>}</span>
    <Temps d={d} lente={lente}/>
  </li>
);
const Calcul = ({ d, lente }) => (
  <li className={lente ? "lente" : undefined}>
    <span className="sr-d-n">{d.n}</span>
    <span className="sr-d-corps"><span className="sr-calcul"><b>{d.avant}</b><i>−</i><span>{d.impacts ? <>{d.impacts.join(" · ")}{d.impacts.length > 1 && <small> ({d.score})</small>}</> : d.score}</span><i>=</i><b>{d.apres}</b></span>
      {d.reponses.length > 0 && <small>Tapé d'abord : <s>{d.reponses.join(", ")}</s></small>}</span>
    <Temps d={d} lente={lente}/>
  </li>
);

export const Details = ({ b }) => {
  if (!b.details.length) return null;
  const Ligne = b.cle === "finish" ? Sortie : Calcul, inconnues = b.cle === "finish" && b.details.every((d) => !d.ta), sansTemps = b.details.every((d) => d.ms == null);
  return (
    <section className="sr-details" aria-labelledby="sr-details">
      <h2 id="sr-details">{b.cle === "finish" ? "Tes sorties" : "Tes calculs"}</h2>
      <ol>{b.details.map((d, i) => <Ligne key={d.n} d={d} lente={i === b.lente}/>)}</ol>
      {inconnues && <p className="sr-note">Ce défi a été joué avant que l'appli garde tes fléchettes : voici une solution possible pour chaque score.</p>}
      {sansTemps && <p className="sr-note">Le temps de chaque volée n'était pas encore gardé quand ce défi a été joué.</p>}
    </section>
  );
};

export const Temps3 = ({ b }) => (
  <dl className="sr-temps3">
    <div><dt>Temps brut{b.passages > 0 && <small>dont {texteDuree(b.passages)} d'affichage entre les sorties</small>}</dt><dd>{texteDuree(b.brut)}</dd></div>
    <div><dt>Pénalités{b.erreurs > 0 && <small>{b.cle === "scoreur" ? `${compte(b.erreurs, "erreur")}, 3 s chacune` : `${compte(b.erreurs, "erreur")} : le blocage est déjà dans le temps`}</small>}</dt><dd>{b.penalites ? `+${texteDuree(b.penalites)}` : "Aucune"}</dd></div>
    <div className="total"><dt>Temps officiel</dt><dd>{texteDuree(b.officiel)}</dd></div>
  </dl>
);
