// ── LE TABLEAU FINAL (maquette 05) ────────────────────────────────────────────
// Sur téléphone, une liste qu'on lit de haut en bas. L'arbre qui se fait glisser reste là, en second.
import { Deplier, Segments } from "../profil/Composants";
import { useEtatEcran } from "../profil/memoire.js";
import { pluriel } from "./comptes.js";
import { LigneMatch, ToutesLesRencontres } from "./Matchs";
import { Action, Contre, Ecran, Panneau, Rangee } from "./Pieces";
import { caseVide, estExempt, estFini, estJouable, seJoue } from "./pilotage.js";
import { Cibles, LignesPoules, MaSuite, Poule } from "./Poules";
import { avantCloture, palmares } from "./resultats.js";

const TOURS = { seizieme: "16es de finale", huitieme: "8es de finale", quart: "Quarts de finale", demi: "Demi-finales", petite_finale: "Petite finale", finale: "Grande finale" }, RANG = Object.keys(TOURS);
const FINI = { seizieme: "terminés", huitieme: "terminés", quart: "terminés", demi: "terminées", petite_finale: "terminée", finale: "terminée" };
const parPlace = (a, b) => (a.position_bracket || 0) - (b.position_bracket || 0);
// Les tours d'un des deux tableaux, du premier au dernier.
export const toursDe = (matchs, conso) => {
  const l = matchs.filter((m) => m.statut !== "vide" && (conso ? m.phase === "consolante" : RANG.includes(m.phase)));
  if (!conso) return RANG.map((p) => ({ cle: p, titre: TOURS[p], fini: FINI[p], matchs: l.filter((m) => m.phase === p).sort(parPlace) })).filter((t) => t.matchs.length);
  const tours = [...new Set(l.map((m) => m.round_bracket || 0))].sort((a, b) => a - b), fin = tours[tours.length - 1];
  return tours.map((r) => ({ cle: `c${r}`, titre: r === fin ? "Finale de la consolante" : `Consolante, tour ${r}`, fini: r === fin ? "terminée" : "terminé", matchs: l.filter((m) => (m.round_bracket || 0) === r).sort(parPlace) }));
};

// ── L'arbre ───────────────────────────────────────────────────────────────────
const Case = ({ c, m }) => {
  const exempt = estExempt(m), direct = !c.lectureSeule && estJouable(m) && seJoue(m, c.live);
  return (
    <li className={`tn-case${direct ? " direct" : ""}`}>
      {direct && <small className="tn-direct">Se joue en ce moment</small>}
      {exempt ? <><p className="gagne"><span>{c.nom(m.gagnant_id || m.joueur1_id || m.joueur2_id)}</span></p><small>Qualifié d'office</small></>
        : [m.joueur1_id, m.joueur2_id].map((id, i) => <p key={i} className={estFini(m) && m.gagnant_id === id ? "gagne" : ""}><span>{id != null ? c.nom(id) : caseVide(m, i + 1, c.matchs, c.nom)}{estFini(m) && m.gagnant_id === id && <span className="rf-cache"> (vainqueur)</span>}</span>{estFini(m) && <span>{i ? m.score2 || 0 : m.score1 || 0}</span>}</p>)}
    </li>
  );
};
const Colonnes = ({ c, tours, nom }) => (
  <div className="tn-arbre" role="region" aria-label={`${nom}, à faire défiler`} tabIndex={0}>
    {tours.map((t) => <section key={t.cle} className="tn-tour"><h3>{t.titre}</h3><ol>{t.matchs.map((m) => <Case key={m.id} c={c} m={m}/>)}</ol></section>)}
  </div>
);
export const Arbre = ({ c }) => {
  const principal = toursDe(c.matchs, false), conso = toursDe(c.matchs, true);
  return (<>
    <p className="tn-note">Fais glisser vers la gauche pour voir la suite.</p>
    {conso.length > 0 && <h2 className="tn-h2">Tableau principal</h2>}
    <Colonnes c={c} tours={principal} nom="Tableau principal"/>
    {conso.length > 0 && <><h2 className="tn-h2">Consolante</h2><Colonnes c={c} tours={conso} nom="Consolante"/></>}
  </>);
};

// ── La liste, un tableau à la fois ────────────────────────────────────────────
// `deja` : les matchs montrés plus haut (conseillés, en cours) ne sont pas répétés.
export const ListeTableau = ({ c, deja = new Set() }) => {
  const [ou, setOu] = useEtatEcran(c.page, "filtre-tableau", "principal"), aConso = c.matchs.some((m) => m.phase === "consolante"), conso = aConso && ou === "consolante";
  const tours = toursDe(c.matchs, conso).map((t) => ({ ...t, matchs: t.matchs.filter((m) => !deja.has(m.id)) })).filter((t) => t.matchs.length);
  // Ce qui reste à jouer d'abord, dans l'ordre ; les tours finis ensuite, le plus récent en premier.
  const fini = (t) => t.matchs.every((m) => estFini(m) || estExempt(m)), ranges = [...tours.filter((t) => !fini(t)), ...tours.filter(fini).reverse()];
  return (<>
    {aConso && <Segments nom="Quel tableau" actif={conso ? "consolante" : "principal"} onChange={setOu} liste={[["principal", "Principal"], ["consolante", "Consolante"]]}/>}
    {conso && <p className="tn-note">La consolante se joue entre les {c.mots} non {c.doublette ? "qualifiées" : "qualifiés"}. Elle ne change rien au podium.</p>}
    {ranges.map((t) => <section key={t.cle} className="tn-liste" aria-label={t.titre}><h2 className="tn-h2">{t.titre} {fini(t) && <small>{t.fini}</small>}</h2><div className="tn-liste large">{t.matchs.map((m) => <LigneMatch key={m.id} c={c} m={m} lieu={false} marque={t.matchs.length > 1 ? String((m.position_bracket || 0) + 1).padStart(2, "0") : ""}/>)}</div></section>)}
    {!ranges.length && <div className="tn-carte"><p>Tous les matchs de ce tableau sont affichés plus haut.</p></div>}
  </>);
};

export const EcranPoules = ({ c }) => <Ecran titre="Les poules" ou={c.tournoi.nom} onRetour={c.fermer} focus><p className="tn-note">Les scores de poule ne changent plus depuis que le tableau est lancé.</p><div className="tn-liste large"><LignesPoules c={c}/></div></Ecran>;
export const EcranArbre = ({ c }) => <Ecran titre="L'arbre du tableau" ou={c.tournoi.nom} onRetour={c.fermer} focus><Arbre c={c}/></Ecran>;
// Les sous-écrans communs au tableau et au palmarès.
export const sousEcran = (c) => {
  if (c.sous === "matchs") return <ToutesLesRencontres c={c}/>;
  if (c.sous === "arbre") return <EcranArbre c={c}/>;
  if (c.sous === "poules") return <EcranPoules c={c}/>;
  if (c.sous?.startsWith("poule-")) return <Poule c={c} g={Number(c.sous.slice(6))}/>;
  return null;
};

export const Tableau = ({ c }) => {
  const { matchs, pilotage, estOrga, peutJouer, ouvrir, nbCibles, doublette } = c, { conseilles, enCours, ciblesLibres, restants } = pilotage;
  const autre = sousEcran(c); if (autre) return autre;
  const tous = matchs.filter((m) => c.dansTableau(m) && m.statut !== "vide" && !estExempt(m)), joues = tous.filter(estFini), { fini, finaleJouee, reste } = avantCloture(matchs), aConso = matchs.some((m) => m.phase === "consolante");
  const finale = matchs.find((m) => m.phase === "finale"), mien = (m) => !!c.maLigne && [m.joueur1_id, m.joueur2_id].includes(c.maLigne.id);
  // La finale prend le panneau dès qu'elle est le match à jouer.
  const enTete = finale && pilotage.idsConseilles.has(finale.id) ? finale : null, enFinale = enTete || (finale && enCours.includes(finale) ? finale : null);
  const conseils = conseilles.filter(({ match: m }) => m !== enTete && !mien(m)), direct = enCours.filter((m) => !mien(m)), deja = new Set([...conseils.map((x) => x.match.id), ...enCours.map((m) => m.id), ...conseilles.filter((x) => mien(x.match)).map((x) => x.match.id), enTete?.id]);
  const p = finaleJouee ? palmares({ joueurs: c.joueurs, matchs }) : null, attendent = pilotage.jouables.length > conseilles.length;
  const bas = estOrga && fini ? <Action onClick={c.cloturer}>Clôturer le tournoi</Action>
    : enTete && peutJouer ? <Action onClick={() => c.jouer(enTete)}>Jouer la grande finale</Action> : <Action onClick={() => ouvrir("arbre")}>Voir l'arbre du tableau</Action>;
  return (
    <Ecran titre="Tableau final" ou={c.tournoi.nom} onRetour={c.onRetour} outils={c.outils} bas={bas}>
      {enFinale ? <Panneau sur={["Grande finale", !enTete && "En cours"]} titre={<Contre a={c.nom(finale.joueur1_id)} b={c.nom(finale.joueur2_id)}/>} texte={`${c.tournoi.mode || "501"} · Premier à ${finale.manches_max || 2} manche${(finale.manches_max || 2) > 1 ? "s" : ""}`} image="tp-duel"/>
        : p?.champion ? <Panneau sur={[doublette ? "Champions" : "Vainqueur", `${joues.length} sur ${tous.length}`]} titre={p.champion.nom} texte={fini ? "Tous les matchs sont joués." : `${pluriel(reste.length, "match reste", "matchs restent")} à jouer${aConso ? ", consolante comprise" : ""}.`} image="tp-coupe"/>
          : <Panneau sur={["Tableau", `${joues.length} sur ${tous.length}`]} titre={ciblesLibres ? pluriel(ciblesLibres, "cible libre", "cibles libres") : nbCibles > 1 ? "Cibles occupées" : "Cible occupée"} texte={[pluriel(tous.length - joues.length, "match restant", "matchs restants"), enCours.length > 0 && `${enCours.length} en cours`, pluriel(conseilles.length, "conseillé")].filter(Boolean).join(" · ")} image="tp-tableau"/>}
      {c.bandeau}{c.annonce}
      {enTete && estOrga && <p className="tn-note lien">Déjà joué ?<button type="button" className="tn-lien" onClick={() => c.saisir(enTete)}>Saisir le score de la finale</button></p>}
      {!fini && !(enTete && mien(enTete)) && <MaSuite c={c}/>}
      {conseils.length > 0 && <section className="tn-liste" aria-label="Matchs conseillés"><h2 className="tn-h2">{conseils.length > 1 ? "Matchs conseillés" : "Match conseillé"}</h2><div className="tn-liste large">{conseils.map(({ match }) => <LigneMatch key={match.id} c={c} m={match} marque={String(conseils.findIndex((x) => x.match === match) + 1).padStart(2, "0")} conseil/>)}</div></section>}
      {direct.length > 0 && <section className="tn-liste" aria-label="Matchs en cours"><h2 className="tn-h2">En cours</h2><div className="tn-liste large">{direct.map((m) => <LigneMatch key={m.id} c={c} m={m}/>)}</div></section>}
      {estOrga && !ciblesLibres && restants.length > enCours.length && <p className="tn-note lien">Un match est resté ouvert alors qu'il est fini ?<button type="button" className="tn-lien" onClick={c.libererCibles}>Débloquer les cibles</button></p>}
      {!fini && (aConso || attendent) && <Deplier titre="Comment l'appli choisit les matchs ?"><ol className="tn-etapes"><li>Les {c.mots} qui attendent depuis le plus longtemps<small>Quand c'est possible, personne n'enchaîne deux matchs.</small></li><li>Puis {c.doublette ? "celles" : "ceux"} qui ont le moins joué</li><li>{aConso ? "Puis le tableau principal, avant la consolante" : "Puis l'ordre du tableau"}<small>La grande finale passe en dernier.</small></li></ol><p className="tn-sous">{aConso && `Les ${nbCibles > 1 ? `${nbCibles} cibles servent` : "matchs partagent la même cible et servent"} aux deux tableaux. `}C'est un conseil : tu peux lancer un autre match si ses deux {c.mots} sont libres.</p></Deplier>}
      {estOrga && !fini && <Cibles c={c}/>}
      <ListeTableau c={c} deja={deja}/>
      <div className="tn-liste large" style={{ marginTop: 8 }}>
        {(enTete || fini) && <Rangee cible="arbre" image="tp-tableau" titre="L'arbre du tableau" sous="Vue d'ensemble" action="Voir" onClick={() => ouvrir("arbre")}/>}
        <Rangee cible="poules" image="tp-tirage" titre="Les poules" sous="Classements et scores" action="Voir" onClick={() => ouvrir("poules")}/>
      </div>
    </Ecran>
  );
};
