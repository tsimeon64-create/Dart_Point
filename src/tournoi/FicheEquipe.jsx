// ── UNE ÉQUIPE : sa photo, qui la compose, sa suite, ses matchs ────────────────
import { Fenetre, Lignes } from "../profil/Composants";
import { personnesDe } from "./comptes.js";
import { ecrireMoyenne } from "./donnees.js";
import { lieuDuMatch } from "./Matchs";
import { Avatar } from "./Pieces";
import { estFini, suiteDe } from "./pilotage.js";
import { scoreVu } from "./resultats.js";

export const FicheEquipe = ({ c, id, onFermer }) => {
  const j = c.equipe(id); if (!j) return null;
  const membres = personnesDe(j, c.doublette), siens = c.matchs.filter((m) => estFini(m) && [m.joueur1_id, m.joueur2_id].includes(id)).sort((a, b) => new Date(a.date_fin || 0) - new Date(b.date_fin || 0));
  const suite = c.lectureSeule || ["attente", "termine"].includes(c.tournoi.statut) ? null : suiteDe(id, { matchs: c.matchs, pilotage: c.pilotage, nom: c.nom }), dits = { en_cours: "Joue en ce moment contre", conseille: "Match conseillé contre", a_venir: "Prochain match contre", attente: "Attend son adversaire :" };
  return (
    <Fenetre titre={j.nom} onFermer={onFermer} classe="tn">
      <div style={{ justifySelf: "center" }}><Avatar nom={j.nom} photo={c.photos[id]} taille={c.photos[id] ? 200 : 96}/></div>
      {c.doublette && <p style={{ textAlign: "center", fontWeight: 700 }}>{membres.map((m) => m.nom).join(" et ") || "Joueurs non précisés"}</p>}
      {suite && <p className="tn-carte" style={{ background: "var(--rf-fond)" }}><span><b>{dits[suite.etat]}</b> {suite.etat === "attente" ? suite.contre.toLowerCase() : suite.contre}</span></p>}
      <Lignes lignes={[["Moyenne au scoreur", ecrireMoyenne(c.stats, id)], ...siens.map((m) => { const [a, b] = scoreVu(m, id); return [`${m.gagnant_id === id ? "Gagné" : "Perdu"} contre ${c.nom(m.joueur1_id === id ? m.joueur2_id : m.joueur1_id)}`, `${a} - ${b}`, lieuDuMatch(m, c.matchs)]; })]}/>
      {!siens.length && <p className="tn-sous">Aucun match terminé pour l'instant.</p>}
    </Fenetre>
  );
};
