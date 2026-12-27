// ── LE PILOTAGE DES POULES (maquette 04) ET LE DÉTAIL D'UNE POULE ─────────────
import { phraseDepartage, rankGroupDetaille } from "../barrage.js";
import { Deplier } from "../profil/Composants";
import { pluriel } from "./comptes.js";
import { ecrireMoyenne } from "./donnees.js";
import { LigneMatch, ToutesLesRencontres } from "./Matchs";
import { egalites, nbPoulesDe, pouleDe } from "./organiser.js";
import { Action, Compteur, Ecran, Equipe, Panneau, Rangee, ReglesPoule } from "./Pieces";
import { estFini, estJouable, lettre, ordreProbable, suiteDe, viennentDeJouer } from "./pilotage.js";
import { enPoules, statsDepuisMatchs } from "./saisie.js";

const deuxChiffres = (n) => String(n).padStart(2, "0");
const sansZero = (n) => (n > 0 ? `+${n}` : String(n).replace("-", "−"));

// ── Mon prochain match, pour un participant ───────────────────────────────────
export const MaSuite = ({ c }) => {
  const { maLigne, matchs, pilotage, nom } = c; if (!maLigne) return null;
  const s = suiteDe(maLigne.id, { matchs, pilotage, nom });
  if (!s) return null;
  if (s.etat === "conseille" || s.etat === "en_cours") return <section className="tn-liste" aria-label="Ton prochain match"><h2 className="tn-h2">C'est à toi</h2><LigneMatch c={c} m={s.match} conseil/></section>;
  const attente = s.etat === "attente", contre = !attente ? s.contre : /^(Vainqueur|Perdant)/.test(s.contre) ? `le ${s.contre[0].toLowerCase()}${s.contre.slice(1)}` : "un adversaire à définir";
  return <div className="tn-carte laiton"><span className="tn-corps"><b className="tn-titre">Ton prochain match : contre {contre}</b>
    <span className="tn-sous">{attente ? "Il commencera après les matchs d'avant." : pilotage.attente(s.match).raison} L'ordre peut encore changer.</span></span></div>;
};

// ── Une poule : classement, puis rencontres ───────────────────────────────────
export const classementPoule = (c, g) => {
  const equipe = pouleDe(c.joueurs, g), st = statsDepuisMatchs(equipe.map((j) => j.id), c.matchs, enPoules), barrages = c.matchs.filter((m) => m.phase === "barrage" && m.groupe === g);
  return rankGroupDetaille(equipe.map((j) => ({ ...j, ...st[j.id] })), barrages, c.matchs);
};
export const TableauPoule = ({ c, g }) => {
  const lignes = classementPoule(c, g), matchs = c.matchs.filter((m) => enPoules(m) && m.groupe === g), finie = matchs.length > 0 && matchs.every(estFini), q = c.nbQual, moyennes = lignes.some(({ joueur }) => ecrireMoyenne(c.stats, joueur.id));
  // La raison d'un départage n'a de sens qu'une fois la poule finie : avant, tout peut encore bouger.
  const raisons = finie ? lignes.map(({ joueur, raison }, i) => [joueur.id, phraseDepartage(raison, joueur.nom, i < q)]).filter(([, t]) => t) : [];
  const { reste } = finie ? egalites({ joueurs: c.joueurs, matchs: c.matchs, nbQual: q }) : { reste: [] };
  return (
    <div className="tn-carte">
      <table className="tn-table">
        <caption className="rf-cache">Classement de la poule {lettre(g)}</caption>
        <thead><tr><th scope="col"><span className="rf-cache">Rang</span></th><th scope="col">{c.doublette ? "Équipe" : "Joueur"}</th><th scope="col"><abbr title="Victoires">V</abbr></th><th scope="col"><abbr title="Défaites">D</abbr></th><th scope="col" style={{ whiteSpace: "nowrap" }}><abbr title="Différence de manches">+/−</abbr></th><th scope="col"><abbr title="Points">Pts</abbr></th></tr></thead>
        <tbody>{lignes.map(({ joueur: j }, i) => (
          <tr key={j.id} className={i === q ? "coupe" : ""}><td>{i + 1}</td><th scope="row"><Equipe c={c} id={j.id} taille={32} sous={[finie && i < q && !reste.some((r) => r.groupe === g) ? "Qualifié" : null, ecrireMoyenne(c.stats, j.id) && `moyenne ${ecrireMoyenne(c.stats, j.id)}`].filter(Boolean).join(" · ") || null}/></th><td>{j.victoires}</td><td>{j.defaites}</td><td>{sansZero(j.manches_pour - j.manches_contre)}</td><td className="tn-pts">{j.points}</td></tr>))}</tbody>
      </table>
      {q < lignes.length && <p className="tn-legende">{finie ? "Au-dessus du trait : qualifiés pour le tableau." : `Au-dessus du trait : ${q > 1 ? `les ${q} places` : "la place"} pour le tableau final.`}</p>}
      {raisons.length > 0 && <ul className="tn-puces">{raisons.map(([id, t]) => <li key={id}>{t}</li>)}</ul>}
      {moyennes && <p className="pf-mini">Moyennes des matchs joués au scoreur.</p>}
    </div>
  );
};
export const Poule = ({ c, g, seule = false }) => {
  const matchs = c.matchs.filter((m) => !c.dansTableau(m) && m.groupe === g), poules = matchs.filter(enPoules), ordre = ordreProbable(poules).map((m) => m.id), restants = matchs.filter(estJouable).sort((a, b) => ordre.indexOf(a.id) - ordre.indexOf(b.id)), finis = matchs.filter(estFini);
  const corps = (<>
    <TableauPoule c={c} g={g}/>
    <ReglesPoule mots={c.mots}/>
    {restants.length > 0 && <><h2 className="tn-h2">{c.lectureSeule ? "Non jouées" : "À jouer"} <small>{!c.lectureSeule && restants.length > 1 && "dans l'ordre conseillé"}</small></h2><div className="tn-liste large">{restants.map((m) => <LigneMatch key={m.id} c={c} m={m} lieu={m.phase === "barrage"} marque={c.lectureSeule ? "" : deuxChiffres(restants.indexOf(m) + 1)} conseil={!c.lectureSeule && c.pilotage.idsConseilles.has(m.id)}/>)}</div>
      {!c.lectureSeule && <p className="tn-note">Cet ordre laisse souffler les {c.mots} quand c'est possible. Il se recalcule après chaque score.</p>}</>}
    {finis.length > 0 && <><h2 className="tn-h2">Terminées</h2><div className="tn-liste large">{finis.map((m) => <LigneMatch key={m.id} c={c} m={m} lieu={m.phase === "barrage"}/>)}</div></>}
    {c.verrouPoules && !c.lectureSeule && c.estOrga && finis.length > 0 && <p className="tn-note">Le tableau est lancé : les scores de poule ne changent plus.</p>}
  </>);
  if (seule) return <section aria-label={`Poule ${lettre(g)}`} className="tn-liste"><h2 className="tn-h2" style={{ fontSize: 20 }}>Poule {lettre(g)}</h2>{corps}</section>;
  return <Ecran titre={`Poule ${lettre(g)}`} ou={c.tournoi.nom} onRetour={c.fermer} focus>{c.annonce}{corps}</Ecran>;
};

// ── Les lignes « Poule A, Poule B… » : la mienne d'abord ──────────────────────
export const LignesPoules = ({ c }) => {
  const mien = c.maLigne?.groupe, groupes = Array.from({ length: nbPoulesDe(c.joueurs) }, (_, i) => i + 1).sort((a, b) => Number(b === mien) - Number(a === mien) || a - b);
  const { reste: aDepartager } = egalites({ joueurs: c.joueurs, matchs: c.matchs, nbQual: c.nbQual });
  return groupes.map((g) => {
    const l = c.matchs.filter((m) => enPoules(m) && m.groupe === g), reste = l.filter((m) => !estFini(m)).length, tete = classementPoule(c, g)[0]?.joueur;
    return <Rangee key={g} cible={`poule-${g}`} marque={lettre(g)} moi={g === mien} titre={`Poule ${lettre(g)}${g === mien ? " (la tienne)" : ""}`} action="Voir" onClick={() => c.ouvrir(`poule-${g}`)}
      sous={<>{pluriel(pouleDe(c.joueurs, g).length, c.doublette ? "équipe" : "joueur")} · {!l.length ? "aucun match" : reste ? `${pluriel(reste, "match restant", "matchs restants")}` : "terminée"}{l.length > reste && tete && <span style={{ display: "block" }}>{aDepartager.some((x) => x.groupe === g) ? "Égalité à départager" : `${reste ? "En tête" : c.doublette ? "1re" : "1er"} : ${tete.nom}`}</span>}</>}/>;
  });
};
export const Cibles = ({ c }) => (
  <div className="tn-carte"><Compteur titre="Cibles utilisées" sous={c.tournoi.statut === "eliminatoires" ? "Partagées entre le tableau principal et la consolante." : c.parPoule ? "Chaque poule garde la sienne." : "Le conseil de match en tient compte."} valeur={c.nbCibles} min={1} max={12} noms={["Une cible de moins", "Une cible de plus"]} onChange={c.changerCibles}/></div>
);

export const Pilotage = ({ c }) => {
  const { matchs, pilotage, estOrga, sous, ouvrir, nbCibles, joueurs, nbQual, nom } = c, poules = matchs.filter(enPoules), joues = poules.filter(estFini);
  if (sous === "matchs") return <ToutesLesRencontres c={c}/>;
  if (sous?.startsWith("poule-")) return <Poule c={c} g={Number(sous.slice(6))}/>;
  const finies = poules.length > 0 && joues.length === poules.length, { reste, aCreer } = egalites({ joueurs, matchs, nbQual }), { conseilles, enCours, ciblesLibres, restants } = pilotage;
  const dernier = [...matchs].filter((m) => estFini(m) && !c.dansTableau(m)).sort((a, b) => new Date(b.date_fin || 0) - new Date(a.date_fin || 0))[0], las = finies ? [] : viennentDeJouer(matchs).map(nom);
  const titre = !poules.length ? "Tirage en cours" : finies ? (reste.length ? "Égalité à départager" : "Poules terminées") : !ciblesLibres ? (nbCibles > 1 ? "Cibles occupées" : "Cible occupée") : pluriel(ciblesLibres, "cible libre", "cibles libres");
  const texte = !poules.length ? "Les matchs arrivent dans un instant" : finies ? (reste.length ? `${pluriel(reste.length, "barrage 701", "barrages 701")} avant le tableau` : `Toutes les places sont connues`) : [pluriel(restants.length, "match restant", "matchs restants"), enCours.length > 0 && `${enCours.length} en cours`, pluriel(conseilles.length, "conseillé")].filter(Boolean).join(" · ");
  const bas = estOrga && finies && aCreer.length ? <Action onClick={c.creerBarrages}>{aCreer.length > 1 ? `Créer les ${aCreer.length} barrages 701` : "Créer le barrage 701"}</Action>
    : estOrga && finies && !reste.length ? <Action onClick={() => c.regler("tableau")}>Préparer le tableau final</Action> : poules.length > 0 && <Action onClick={() => ouvrir("matchs")}>Voir toutes les rencontres</Action>;
  const conseils = c.maLigne ? conseilles.filter(({ match: m }) => ![m.joueur1_id, m.joueur2_id].includes(c.maLigne.id)) : conseilles, direct = c.maLigne ? enCours.filter((m) => ![m.joueur1_id, m.joueur2_id].includes(c.maLigne.id)) : enCours;
  return (
    <Ecran titre="Pilotage" ou={c.tournoi.nom} onRetour={c.onRetour} outils={c.outils} bas={bas}>
      <Panneau sur={["Poules", poules.length > 0 && `${joues.length} sur ${poules.length}`]} titre={titre} texte={texte} image="tp-cibles"/>
      {c.bandeau}{c.annonce}
      <MaSuite c={c}/>
      {finies && reste.length > 0 && <div className="tn-alerte"><b>Égalité parfaite</b><span>{reste.map((r) => `${nom(r.a)} et ${nom(r.b)} (poule ${lettre(r.groupe)})`).join(", ")}. {aCreer.length ? `Un barrage en 701, une seule manche, les départage${estOrga ? "." : " : l'organisateur va le créer."}` : reste.length > 1 ? "Les barrages 701 sont prêts à jouer." : "Le barrage 701 est prêt à jouer."}</span></div>}
      {conseils.length > 0 && <section className="tn-liste" aria-label="Matchs conseillés"><h2 className="tn-h2">{c.maLigne || conseils.length > 1 ? "Matchs conseillés" : "Match conseillé"}</h2><div className="tn-liste large">{conseils.map(({ match }, i) => <LigneMatch key={match.id} c={c} m={match} marque={deuxChiffres(i + 1)} conseil/>)}</div></section>}
      {direct.length > 0 && <section className="tn-liste" aria-label="Matchs en cours"><h2 className="tn-h2">En cours</h2><div className="tn-liste large">{direct.map((m) => <LigneMatch key={m.id} c={c} m={m} marque={lettre(m.groupe)}/>)}</div></section>}
      {estOrga && !ciblesLibres && restants.length > enCours.length && <p className="tn-note lien">Un match est resté ouvert alors qu'il est fini ?<button type="button" className="tn-lien" onClick={c.libererCibles}>Débloquer les cibles</button></p>}
      {las.length > 0 && <p className="tn-note">{las.length > 1 ? `${las.slice(0, -1).join(", ")} et ${las[las.length - 1]} viennent` : `${las[0]} vient`} de jouer.</p>}
      {estOrga && !finies && <Cibles c={c}/>}
      {dernier && <section className="tn-liste" aria-label="Dernier résultat"><h2 className="tn-h2">Dernier résultat</h2><LigneMatch c={c} m={dernier} marque={lettre(dernier.groupe)}/></section>}
      <section className="tn-liste" aria-label="Les poules"><h2 className="tn-h2">Les poules</h2><div className="tn-liste large"><LignesPoules c={c}/></div></section>
    </Ecran>
  );
};
