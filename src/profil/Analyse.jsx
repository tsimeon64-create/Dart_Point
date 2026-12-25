// ── ANALYSE : COACH (moi), SYNTHÈSE TACTIQUE ET FACE-À-FACE (les autres) ───────
import { useId } from "react";
import { ChessKnight, ChevronDown, ChevronRight, Crosshair, Flag, Lightbulb, Swords, Target } from "lucide-react";
import { Decor, Illustration } from "../refonte/Illustration";
import { Sifflet } from "../refonte/Icones";
import { Attente, Deplier, Lignes, Panne, Vide } from "./Composants";
import { ListeMatchs } from "./Historique";
import { MATCHS_MIN, lireCoach, scoreJoueur, styleDeJeu } from "./coach.js";
import { composantesDanger, taux } from "./statsJoueur.js";
import { compte, dateLongue, delai, joursDepuis, nombre, pourcent, signe } from "./formats.js";
import { useEtatEcran } from "./memoire.js";

// Dangerosité : l'indice existant (scoreDanger), expliqué par ses vrais morceaux.
// Son taux de victoire vient des compteurs de l'appli (comme la liste des bots), qui ne comptent pas
// le Cricket amical : quand il diffère de celui du haut de la fiche, on le dit.
const Danger = ({ analyse, s, compteurs, drix, moi }) => {
  const ecart = s.tauxVictoire != null && analyse.winRate !== s.tauxVictoire;
  const c = composantesDanger({ winRate: analyse.winRate, formePct: analyse.formePct, drix, avgReel: analyse.A.avgReel, checkoutPct: analyse.A.checkoutPct, n180: analyse.A.n180 });
  return (<>
    <p className="pf-leg">{moi ? "Ce que les autres voient de toi. " : ""}Un indice sur 100, fait de six morceaux. Ce n'est pas une probabilité de victoire.</p>
    <Lignes lignes={c.lignes.map((l, i) => [l.nom, `${nombre(l.points, 1)} / ${nombre(l.max)}`, i === 0 && ecart ? `${l.detail} sur ${compte(compteurs?.parties || 0, "match compté", "matchs comptés")}, sans le Cricket amical` : l.detail])}/>
  </>);
};

const Details = ({ s, analyse, compteurs, drix, moi }) => {
  const style = styleDeJeu(s);
  const note = s.matchs >= MATCHS_MIN ? scoreJoueur({ winRate: analyse.winRate, moyenneMatch: analyse.moyenneDuels != null ? Number(analyse.moyenneDuels) : analyse.A.avgReel, checkoutPct: analyse.A.checkoutPct,
    meilleurFinish: s.fermeture.meilleur || 0, serie: s.serie, parties: compteurs?.parties || 0 }) : null;
  return (
    <div className="pf-col">
      <Lignes lignes={[
        ["Style de jeu", style?.nom, style?.texte],
        ["Score joueur", note && `${nombre(note.score)} / 100 · note ${note.note}`, "taux de victoire, moyenne, fermeture, série et expérience"],
        [`Bilan sur ${compte(s.dix.matchs, "match")}`, `${compte(s.dix.victoires, "victoire")}, ${compte(s.dix.defaites, "défaite")}`],
        ["Moyenne sur ces matchs", s.dix.tendance != null && `${signe(s.dix.tendance)} %`, "par rapport à tous les matchs"],
        ["Série en cours", s.serie.enCours >= 2 && compte(s.serie.enCours, s.serie.type === "victoires" ? "victoire" : "défaite")],
      ]}/>
      {s.matchs >= MATCHS_MIN
        ? <div><h3 className="pf-h3">Dangerosité : {nombre(analyse.dangerScore)} / 100</h3><Danger analyse={analyse} s={s} compteurs={compteurs} drix={drix} moi={moi}/></div>
        : <p className="pf-leg">Trop peu de matchs pour mesurer ta dangerosité : {nombre(s.matchs)} sur les {nombre(MATCHS_MIN)} nécessaires.</p>}
    </div>
  );
};

// ── Mon coach : une force, une priorité, un objectif, un bouton ────────────────
export const MonCoach = ({ page, joueur, s, analyse, compteurs, setPage }) => {
  const [ouvert, setOuvert] = useEtatEcran(page, "analyse", false);
  if (!s.matchs) return (
    <Vide titre={s.resetAt > 0 ? "Aucun match depuis ta remise à zéro" : "Pas encore de match"} texte={s.resetAt > 0 ? "Rejoue une partie : ton point fort et ton axe de travail reviendront ici." : "Joue une première partie : ton point fort et ton axe de travail apparaîtront ici."}>
      <button type="button" className="rf-bouton plein" onClick={() => setPage("jeux")}>{s.resetAt > 0 ? "Jouer une partie" : "Jouer ma première partie"}</button>
    </Vide>
  );
  const c = lireCoach(s, joueur.id);
  return (<>
    <section className="pf-carte pf-coach" aria-labelledby="mon-coach">
      <span className="pf-coach-image" aria-hidden="true"><Decor sizes="700px"/></span>
      <h2 className="pf-coach-titre" id="mon-coach"><Sifflet/><span>Mon coach</span></h2>
      <div className="pf-coach-texte">
        {c.force && <p><b className="pf-fort">Ton point fort {c.force.enForce}</b><span>{c.force.phrase}</span></p>}
        {c.priorite && <p><b>À travailler : {c.priorite.aTravailler}</b><span>{c.priorite.phrase}</span></p>}
        {!c.force && !c.priorite && <p><b className="pf-fort">{c.pret ? "Rien ne se détache pour l'instant" : "Encore trop peu de matchs"}</b><span>{c.pret ? "Ton jeu est équilibré : continue comme ça." : "Joue quelques matchs de plus pour un vrai conseil."}</span></p>}
      </div>
      {/* Le bouton avant l'objectif : il se voit sans défiler sur un téléphone de 390 × 844. */}
      <button type="button" className="rf-bouton" onClick={() => setPage(c.exercice.page)}>{c.exercice.nom}</button>
      <div className="pf-coach-suite">
        {c.exercice.note && <p>{c.exercice.note}</p>}
        {c.objectif && <p><b>Objectif proposé.</b> {c.objectif}</p>}
        <p>{`Conseils tirés de ${compte(s.matchs, "match")}${s.manches.detaillees ? ` et ${compte(s.manches.detaillees, "manche")}` : ""}. Dernier match ${delai(s.dernier.date) || "à une date inconnue"}.`}</p>
      </div>
    </section>
    <button type="button" className="pf-carte pf-large-lien" onClick={() => setPage("profil-stats")}>Voir mes statistiques<ChevronRight size={20} aria-hidden="true"/></button>
    <div className="pf-carte pf-carte-depli"><Deplier titre="Voir l'analyse complète" ouvert={ouvert} onBascule={setOuvert}><Details s={s} analyse={analyse} compteurs={compteurs} drix={joueur.drix ?? 1000} moi/></Deplier></div>
  </>);
};

// ── La fiche d'un autre joueur ─────────────────────────────────────────────────
// « En forme » se juge sur les seuls matchs des 30 derniers jours, et s'il y en a assez. Sinon on
// donne ses derniers résultats, sans mot sur sa forme.
const forme = (s) => {
  const recents = s.vues.slice(0, 10).filter((v) => v.date && joursDepuis(v.date) <= 30);
  if (recents.length < MATCHS_MIN) return { nom: "Ses derniers résultats", ...s.dix, sur: s.dix.matchs > 1 ? `ses ${nombre(s.dix.matchs)} derniers matchs` : "son seul match" };
  const victoires = recents.filter((v) => v.gagne).length, t = taux(victoires, recents.length);
  return { nom: t >= 60 ? "En forme" : t < 40 ? "En difficulté" : "Résultats partagés", victoires, defaites: recents.length - victoires, taux: t,
    sur: recents.length === s.dix.matchs ? `ses ${nombre(recents.length)} derniers matchs` : `ses ${nombre(recents.length)} matchs des 30 derniers jours` };
};

export const Synthese = ({ page, joueur, s, analyse, compteurs }) => {
  const [ouvert, setOuvert] = useEtatEcran(page, "analyse", false);
  if (!s.matchs) return s.resetAt > 0 ? <Vide titre="Aucun match depuis sa remise à zéro" texte={`${joueur.pseudo} a remis ses statistiques à zéro le ${dateLongue(s.resetAt)}. L'analyse reprendra à son prochain match.`}/>
    : <Vide titre="Pas encore de match" texte={`L'analyse de ${joueur.pseudo} commencera après son premier match.`}/>;
  const c = lireCoach(s, joueur.id), assez = s.matchs >= MATCHS_MIN, etat = forme(s);
  const ligne = (Icone, titre, texte) => <li><Icone size={26} strokeWidth={1.8} aria-hidden="true"/><span><b>{titre}</b><span>{texte}</span></span></li>;
  return (
    <section className="pf-carte pf-danger" aria-label={`Synthèse tactique de ${joueur.pseudo}`}>
      <span className="pf-danger-image" aria-hidden="true"><Illustration nom="drix" sizes="150px"/></span>
      {assez ? (<>
        <h2 className="pf-danger-titre">Dangerosité <span className="pf-danger-note">{nombre(analyse.dangerScore)}<span aria-hidden="true">/</span><span className="rf-cache"> sur </span>100</span></h2>
        <p className="pf-danger-mot">{analyse.dangerLabel}</p>
      </>) : (<>
        <h2 className="pf-danger-titre">Synthèse tactique</h2>
        <p className="pf-danger-mot">Trop peu de matchs pour mesurer sa dangerosité : {nombre(s.matchs)} sur les {nombre(MATCHS_MIN)} nécessaires.</p>
      </>)}
      <ul className="pf-danger-points">
        {c.force && ligne(Target, `Point fort ${c.force.enForce}`, c.force.phraseAutre)}
        {c.priorite && ligne(Crosshair, `À exploiter : ${c.priorite.aTravailler}`, c.priorite.phraseAutre)}
        {assez && ligne(ChessKnight, "Conseil tactique", c.conseil)}
        {ligne(Flag, etat.nom, `${compte(etat.victoires, "victoire")} et ${compte(etat.defaites, "défaite")} sur ${etat.sur} (${pourcent(etat.taux)}).`)}
      </ul>
      <p className="pf-mini">Dernier match {delai(s.dernier.date) || "à une date inconnue"}{s.dernier.date ? ` (${dateLongue(s.dernier.date)})` : ""}</p>
      {assez && <Deplier titre="Voir l'analyse complète" ouvert={ouvert} onBascule={setOuvert}><Details s={s} analyse={analyse} compteurs={compteurs} drix={joueur.drix ?? 1000}/></Deplier>}
    </section>
  );
};

// Une ligne qui s'ouvre. Le bilan est déplié d'office quand on a déjà joué ensemble.
export const FaceAFace = ({ page, moi, joueur, lecture, face, variations, onDefier, setPage }) => {
  const [ouvert, setOuvert] = useEtatEcran(page, "face", false), [choix, setChoix] = useEtatEcran(page, "face-ligne", null), zone = useId();
  if (lecture.etat === "charge") return <Attente hauteurs={[130]} texte="Chargement de votre face-à-face…"/>;
  if (lecture.etat === "erreur") return <Panne texte="Impossible de charger votre face-à-face." onReessayer={lecture.relire}/>;
  const deplie = choix ?? face.matchs > 0, der = face.vues[0], drix = variations ? face.ids.reduce((a, id) => a + (variations[id] || 0), 0) : null;
  return (
    <section className="pf-carte pf-face">
      <h2><button type="button" className="pf-face-ligne" aria-expanded={deplie} aria-controls={zone} onClick={() => setChoix(!deplie)}>
        <span className="pf-face-image" aria-hidden="true"><Decor sizes="420px"/></span>
        <span className="pf-face-titre"><b>Face-à-face</b><span>{face.matchs ? `${compte(face.victoires, "victoire")} pour toi, ${nombre(face.defaites)} pour ${joueur.pseudo}` : "Aucun duel ensemble"}</span></span>
        <ChevronDown size={24} aria-hidden="true"/>
      </button></h2>
      <div id={zone} hidden={!deplie} className="pf-face-suite">
        {!face.matchs ? (<>
          <p className="pf-leg">Votre bilan apparaîtra ici après votre premier match.</p>
          <button type="button" className="rf-bouton contour" onClick={onDefier}><Swords size={18} aria-hidden="true"/>Défier {joueur.pseudo}</button>
        </>) : (<>
          <Lignes lignes={[
            ["Dernier match", `${der.gagne ? "Gagné" : "Perdu"} ${nombre(der.moi)} – ${nombre(der.lui)}`, delai(der.date)],
            ["Moyennes entre vous", face.maMoyenne != null && face.saMoyenne != null && `${nombre(face.maMoyenne, 1)} contre ${nombre(face.saMoyenne, 1)}`, "la tienne, puis la sienne, par match"],
            ["Tes DRIX sur vos matchs", drix != null && `${signe(drix)} DRIX`],
            ["Ta plus large victoire", face.plusLarge && `${nombre(face.plusLarge.moi)} – ${nombre(face.plusLarge.lui)}`],
          ]}/>
          <Deplier titre={face.matchs > 1 ? `Voir vos ${nombre(face.matchs)} matchs` : "Voir votre match"} ouvert={ouvert} onBascule={setOuvert}>
            <div className="pf-col"><ListeMatchs page={page} cle="face" vues={face.vues} variations={variations} setPage={setPage}/></div>
          </Deplier>
        </>)}
      </div>
    </section>
  );
};
