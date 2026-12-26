// « Comment marche le classement ? » Les seuils viennent de grades.js et l'exemple est calculé par
// la même formule que les vrais matchs : l'aide ne peut plus dire autre chose que l'appli.
import { Fenetre } from "../profil/Composants";
import { nombre } from "../profil/formats.js";
import { enjeuDrix } from "../profil/statsJoueur.js";
import { Blason } from "./Blason";
import { DRIX_DEPART, GRADES, gradeDe } from "./grades.js";

const EXEMPLE = { moi: 1200, lui: 1450 };

export const AideClassement = ({ onClose }) => {
  const un = enjeuDrix(EXEMPLE.moi, EXEMPLE.lui, 1), deux = enjeuDrix(EXEMPLE.moi, EXEMPLE.lui, 2);
  return (
    <Fenetre titre="Comment marche le classement ?" onFermer={onClose} classe="cl-fenetre">
      <section className="pf-col">
        <h3 className="pf-h3">Trois choses à ne pas confondre</h3>
        <dl className="cl-trois">
          <div><dt>Ta place</dt><dd>Ton rang parmi les joueurs classés de la saison, du plus haut score DRIX au plus bas.</dd></div>
          <div><dt>Ton grade</dt><dd>Le blason que donne ton score DRIX. Il monte et descend avec lui.</dd></div>
          <div><dt>Ton niveau d'activité</dt><dd>Il vient de l'XP : tu en gagnes en jouant. Il ne change ni ton grade, ni ta place.</dd></div>
        </dl>
      </section>
      <section className="pf-col">
        <h3 className="pf-h3">Les {GRADES.length} grades</h3>
        <ol className="cl-grades">{GRADES.map((g, i) => <li key={g.cle}><Blason grade={g} size={40}/><b>{g.titre}</b><span>{i ? `dès ${nombre(g.min)} DRIX` : `moins de ${nombre(GRADES[1].min)} DRIX`}</span></li>)}</ol>
      </section>
      <section className="pf-col">
        <h3 className="pf-h3">Comment ton score bouge</h3>
        <p>Tout le monde part de {nombre(DRIX_DEPART)} DRIX. Battre un joueur mieux placé rapporte beaucoup ; perdre contre lui coûte peu.</p>
        <div className="cl-exemple">
          <p>Exemple : tu as {nombre(EXEMPLE.moi)} DRIX ({gradeDe(EXEMPLE.moi).titre}), ton adversaire {nombre(EXEMPLE.lui)} ({gradeDe(EXEMPLE.lui).titre}).</p>
          <table><thead><tr><th scope="col">Match</th><th scope="col">Tu gagnes</th><th scope="col">Tu perds</th></tr></thead>
            <tbody>{[["En 1 manche", un], ["En 2 manches gagnantes", deux]].map(([nom, e]) => <tr key={nom}><th scope="row">{nom}</th><td className="plus">+{nombre(e.gain)}</td><td className="moins">−{nombre(e.perte)}</td></tr>)}</tbody></table>
        </div>
        <ul className="cl-points">
          <li>Au 501 et au 301, plus il faut de manches pour gagner, plus le match compte : au moins 7 DRIX par manche. Un match de Cricket compte toujours pour une manche.</li>
          <li>Rivalité de la semaine : +50 DRIX pour qui gagne, rien à perdre pour l'autre.</li>
          <li>Match amical : le score ne bouge pas.</li>
          <li>Un Speedrun réussi donne 5 DRIX. Dans la Chasse aux DRIX (comptage de finish), 10 réussites de suite donnent 5 DRIX, mais une erreur en cours de série en retire 5.</li>
          <li>Match contesté ou annulé : les DRIX sont rendus et le match ne compte plus.</li>
        </ul>
      </section>
      <section className="pf-col">
        <h3 className="pf-h3">Qui est classé, et comment</h3>
        <p>Tu entres au classement dès que tu as terminé un match classé cette saison, ou dès que ton score a quitté {nombre(DRIX_DEPART)}. À égalité de score, les joueurs sont rangés par ordre alphabétique.</p>
      </section>
      <section className="pf-col">
        <h3 className="pf-h3">La saison</h3>
        <p>Elle va de début septembre à fin août. À la fin, le classement final est gardé dans l'Historique, et tout le monde repart à {nombre(DRIX_DEPART)} DRIX.</p>
      </section>
      <button type="button" className="rf-bouton plein" onClick={onClose}>J'ai compris</button>
    </Fenetre>
  );
};
