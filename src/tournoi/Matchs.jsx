// ── LES RENCONTRES ────────────────────────────────────────────────────────────
// Une ligne par match : qui joue, pourquoi maintenant (ou pourquoi pas encore), et les deux gestes nommés
// « Jouer » et « Saisir le score ». Sert aux poules, au tableau et à la relecture d'un vieux tournoi.
import { Segments } from "../profil/Composants";
import { useEtatEcran } from "../profil/memoire.js";
import { pluriel } from "./comptes.js";
import { Contre, Ecran, Avatar, lier } from "./Pieces";
import { caseVide, dansTableau, estExempt, estFini, estJouable, lettre, nomDuMatch } from "./pilotage.js";
import { scoreVu } from "./resultats.js";

const PHASES = { attente: 0, poules: 1, barrage: 2, seizieme: 3, huitieme: 4, quart: 5, demi: 6, petite_finale: 7, consolante: 8, finale: 9 };
export const lieuDuMatch = (m, matchs) => (m.phase === "poules" ? `Poule ${lettre(m.groupe)}` : m.phase === "barrage" ? `Barrage 701, poule ${lettre(m.groupe)}` : nomDuMatch(m, matchs));
const Cote = ({ c, m, place }) => {
  const id = place === 1 ? m.joueur1_id : m.joueur2_id, j = c.equipe(id);
  if (!j) return <span style={{ color: "var(--rf-second)", fontWeight: 600 }}>{caseVide(m, place, c.matchs, c.nom)}</span>;
  return c.photos[id] ? <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}><Avatar nom={j.nom} photo={c.photos[id]} taille={24}/><span style={{ minWidth: 0 }}>{j.nom}</span></span> : j.nom;
};

// `marque` : le numéro ou la lettre à gauche. `conseil` : le match proposé par l'appli. `lieu` : dire la poule ou le tour.
export const LigneMatch = ({ c, m, marque = "", conseil = false, lieu = true }) => {
  const { matchs, pilotage, lectureSeule, peutJouer, estOrga, maLigne, verrouPoules } = c, ou = lieu ? lieuDuMatch(m, matchs) : null, cible = `m-${m.id}`;
  const mien = !!maLigne && [m.joueur1_id, m.joueur2_id].includes(maLigne.id);
  if (estExempt(m)) return <div className={`tn-rang fini${marque ? "" : " nu"}`}>{marque && <span className="tn-marque">{marque}</span>}<span className="tn-corps"><b className="tn-titre">{c.nom(m.gagnant_id || m.joueur1_id || m.joueur2_id)}</b><span className="tn-sous">{[ou, "Qualifié d'office, sans adversaire à ce tour"].filter(Boolean).join(" · ")}</span></span><span/></div>;
  const titre = <Contre a={<Cote c={c} m={m} place={1}/>} b={<Cote c={c} m={m} place={2}/>}/>;
  if (estFini(m)) {
    const bloque = m.phase === "poules" && verrouPoules;
    return (
      <div className={`tn-rang fini${mien ? " moi" : ""}${marque ? "" : " nu"}`} data-cible={cible} tabIndex={-1}>
        {marque && <span className="tn-marque">{marque}</span>}
        <div className="tn-corps"><b className="tn-titre">{titre}</b><span className="tn-sous">{[ou, `Vainqueur : ${c.nom(m.gagnant_id)}`].filter(Boolean).map(lier).join("\u00a0· ")}</span>
          {estOrga && !lectureSeule && !bloque && <button type="button" className="tn-lien" onClick={() => c.saisir(m)}>Corriger le score</button>}</div>
        <span className="tn-fait tn-score"><span className="rf-cache">Score : </span>{scoreVu(m, m.joueur1_id).join(" - ")}</span>
      </div>
    );
  }
  const a = estJouable(m) && !lectureSeule ? pilotage.attente(m) : null, direct = a?.etat === "en_cours";
  const raison = lectureSeule ? "Non joué" : direct ? null : a ? a.raison : "Attend les matchs d'avant.";
  return (
    <div className={`tn-rang${mien ? " moi" : ""}${marque ? "" : " nu"}`} data-cible={cible} tabIndex={-1}>
      {marque && <span className="tn-marque">{marque}</span>}
      <div className="tn-corps"><b className="tn-titre">{titre}</b>
        <span className="tn-sous">{ou && lier(`${ou} · Premier à ${m.manches_max || 2}`)}{direct && <b className="tn-etat tn-direct" style={{ display: "flex" }}>Se joue en ce moment</b>}{raison && <span style={{ display: "block" }}>{raison}</span>}</span>
        {estOrga && a && <button type="button" className="tn-lien" onClick={() => c.saisir(m)}>Saisir le score</button>}</div>
      {peutJouer && a && (a.possible || direct) ? <button type="button" className={`tn-jouer${conseil ? " fort" : ""}`} aria-label={`${direct ? "Reprendre" : "Jouer"} ${c.nom(m.joueur1_id)} contre ${c.nom(m.joueur2_id)}`} onClick={() => c.jouer(m)}>{direct ? "Reprendre" : "Jouer"}</button> : <span/>}
    </div>
  );
};

const ordre = (c) => (a, b) => (PHASES[a.phase] ?? 9) - (PHASES[b.phase] ?? 9) || (a.round_bracket || 0) - (b.round_bracket || 0) || (a.groupe || 0) - (b.groupe || 0) || (c.rang?.(a) ?? 0) - (c.rang?.(b) ?? 0) || (a.position_bracket || 0) - (b.position_bracket || 0);
// « Voir toutes les rencontres » : deux filtres, gardés quand on revient d'un match.
export const ToutesLesRencontres = ({ c }) => {
  const [etat, setEtat] = useEtatEcran(c.page, "filtre-etat", c.lectureSeule || c.tournoi.statut === "termine" ? "tout" : "reste"), [ou, setOu] = useEtatEcran(c.page, "filtre-ou", "tout");
  const reels = c.matchs.filter((m) => m.statut !== "vide" && !estExempt(m)), poules = [...new Set(reels.filter((m) => !dansTableau(m)).map((m) => m.groupe))].sort((a, b) => a - b), tableau = reels.some(dansTableau), conso = reels.some((m) => m.phase === "consolante");
  const lieux = [["tout", "Tout"], ...poules.map((g) => [`p${g}`, `Poule ${lettre(g)}`]), ...(tableau ? [["t", conso ? "Principal" : "Tableau"]] : []), ...(conso ? [["c", "Consolante"]] : [])];
  const ici = reels.filter((m) => ou === "tout" || (ou === "t" ? dansTableau(m) && m.phase !== "consolante" : ou === "c" ? m.phase === "consolante" : !dansTableau(m) && `p${m.groupe}` === ou));
  const reste = ici.filter((m) => !estFini(m)), finis = ici.filter(estFini), liste = (etat === "reste" ? reste : etat === "finis" ? finis : ici).slice().sort(ordre(c));
  return (
    <Ecran titre="Toutes les rencontres" ou={c.tournoi.nom} onRetour={c.fermer} focus>
      {c.annonce}
      <Segments nom="Quelles rencontres" actif={etat} onChange={setEtat} liste={[["reste", `À jouer (${reste.length})`], ["finis", `Terminées (${finis.length})`], ["tout", "Toutes"]]}/>
      {lieux.length > 2 && <Segments nom="Où" actif={ou} onChange={setOu} liste={lieux}/>}
      {liste.length ? <div className="tn-liste large">{liste.map((m) => <LigneMatch key={m.id} c={c} m={m} marque={dansTableau(m) ? "" : lettre(m.groupe)} conseil={!c.lectureSeule && c.pilotage.idsConseilles.has(m.id)}/>)}</div>
        : <div className="tn-carte"><p>{etat === "reste" ? "Il ne reste aucune rencontre ici." : etat === "finis" ? "Aucune rencontre terminée pour l'instant." : "Aucune rencontre ici."}</p></div>}
      {!c.lectureSeule && etat !== "finis" && reste.length > 0 && <p className="tn-note">{pluriel(c.pilotage.conseilles.length, "match conseillé", "matchs conseillés")} pour les cibles libres. Tu peux en lancer un autre si ses deux {c.mots} sont libres.</p>}
    </Ecran>
  );
};
