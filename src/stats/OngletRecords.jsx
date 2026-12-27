// ── RECORDS ────────────────────────────────────────────────────────────────────
// En premier, ce qui suit la période choisie. Ensuite, ce qui ne la suit jamais (DRIX, activité, badges,
// séries), et c'est écrit sur chaque carte.
import { useMemo } from "react";
import { ChevronRight, Trophy } from "lucide-react";
import { ALL_BADGES, depuisReset } from "../AppJoueurs";
import { parcours } from "../classement/doublettes.js";
import { Attente, Deplier, Lignes, Panne } from "../profil/Composants";
import { CourbeDrix } from "../profil/Courbes";
import { courbeDrix } from "../profil/courbe.js";
import { mesBadges } from "../profil/donnees.js";
import { VIDE, accord, compte, dateCourte, dateLongue, duree, nombre, pourcent, signe } from "../profil/formats.js";
import { useEtatEcran } from "../profil/memoire.js";
import { statsDrix } from "../profil/statsJoueur.js";
import { Mouvements } from "../profil/Stats";
import { records } from "./calculs.js";
import { Ecartees } from "./OngletScores";
import { Carte, LigneRecord, Liste } from "./Pieces";
import { RemiseAZero } from "./RemiseAZero";

const positif = (n) => (n > 0 ? nombre(n) : null), pts = (v) => (v == null ? null : nombre(v, 1));
const moisEcrit = (t) => { const m = new Date(t).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }); return m[0].toUpperCase() + m.slice(1); };
const surMatchs = (r) => `moyenne de ${compte(r.matchs, "match")}`;

const Historique = ({ ctx }) => {
  const { page, joueur, tout, mvts, resetAt } = ctx, drix = joueur.drix ?? 1000, joue = tout.matchs > 0;
  const [ouvert, setOuvert] = useEtatEcran(page, "mouvements", false);
  const tous = useMemo(() => (mvts.valeur?.mouvements || []).filter((m) => m.resultat !== "saison"), [mvts.valeur]), liste = useMemo(() => depuisReset(tous, resetAt), [tous, resetAt]);
  const trajet = useMemo(() => parcours(mvts.valeur?.mouvements, mvts.valeur?.cartes, joueur.pseudo, drix), [mvts.valeur, joueur.pseudo, drix]), chemin = useMemo(() => depuisReset(trajet.lignes, resetAt), [trajet, resetAt]);
  const sept = useMemo(() => courbeDrix(chemin, drix, "7j", Date.now(), trajet.doute), [chemin, drix, trajet]), d = useMemo(() => statsDrix(liste, { drix, tous }), [liste, tous, drix]);
  if (mvts.etat === "charge") return <Attente hauteurs={[240]} texte="Chargement de la courbe…"/>;
  if (mvts.etat === "erreur") return <Panne texte="Impossible de charger l'évolution du DRIX." onReessayer={mvts.relire}/>;
  if (!joue && !chemin.length) return null;
  return (<>
    <CourbeDrix mouvements={chemin} doute={trajet.doute} actuel={drix} page={page}/>
    <Carte titre="Mon DRIX en chiffres" note={trajet.horsHistorique ? "Record, journées et mois : sans les anciennes doublettes, qui n'ont pas de ligne dans l'historique." : "Tous les matchs classés, quelle que soit la période choisie."}>
      <Lignes lignes={[
        ["Sur 7 jours", sept?.variation !== null && signe(sept?.variation || 0)], ["Record", nombre(d.record), "sur tout l'historique"],
        ["Plus gros gain", d.meilleurGain && signe(d.meilleurGain), "en un match"], ["Plus grosse perte", d.pirePerte && signe(d.pirePerte), "en un match"],
        ["Meilleure journée", d.meilleurJour && signe(d.meilleurJour)], ["Pire journée", d.pireJour && signe(d.pireJour)], ["Meilleur mois", d.meilleurMois && signe(d.meilleurMois)],
      ]}/>
      {liste.length > 0 && <Deplier titre="Derniers mouvements" ouvert={ouvert} onBascule={setOuvert}><Mouvements liste={liste.slice(0, 10)}/></Deplier>}
    </Carte>
  </>);
};

export const OngletRecords = ({ ctx, vide }) => {
  const { page, id, joueur, base, s, tout, periode, sur, pseudo, visites, badges, resetAt, onPeriode, setPage, ouvrir, onRemise } = ctx;
  const [moyennes, setMoyennes] = useEtatEcran(page, "moyennes", false);
  const r = records(s.vues, pseudo), m = s.moyMatch, t = tout.moyMatch, a = tout.activite, joue = tout.matchs > 0, nbBadges = badges.valeur ? mesBadges(id, badges.valeur.acquis).length : null;
  const depuis = resetAt > 0 ? "Depuis ta remise à zéro, tous modes confondus." : "Depuis ton premier match, tous modes confondus.";
  return (
    <div className="st-cols">
      <div className="pf-col">
        {vide || (<>
          <Carte titre="Mes records" image="records" note={`${sur[0].toUpperCase()}${sur.slice(1)}.`}>
            <Liste>
              <LigneRecord nom="Meilleure moyenne en un match" r={r.match} decimales={1} onOuvrir={ouvrir}/>
              <LigneRecord nom="Meilleure moyenne en une manche" r={r.manche} decimales={1} onOuvrir={ouvrir}/>
              <LigneRecord nom="Meilleure journée" r={r.jour} decimales={1} quand={r.jour && `${dateCourte(r.jour.date)}, ${surMatchs(r.jour)}`} onOuvrir={ouvrir}/>
              <LigneRecord nom="Meilleur mois" r={r.mois} decimales={1} quand={r.mois && `${moisEcrit(r.mois.date)}, ${surMatchs(r.mois)}`} onOuvrir={ouvrir}/>
              <LigneRecord nom="Meilleure volée" r={r.volee} onOuvrir={ouvrir}/>
              <LigneRecord nom="Le plus de 180 en un match" r={r.maximums} onOuvrir={ouvrir}/>
              <LigneRecord nom="Le plus de volées à 100 et plus" r={r.cent} onOuvrir={ouvrir}/>
              <LigneRecord nom="Meilleure sortie" r={r.sortie} onOuvrir={ouvrir}/>
              <LigneRecord nom="Le plus de sorties en un match" r={r.sorties} onOuvrir={ouvrir}/>
              <LigneRecord nom="Plus grosse remontée" r={r.remontee} unite={r.remontee ? ` ${accord(r.remontee.valeur, "manche")}` : ""} onOuvrir={ouvrir}/>
            </Liste>
            {!r.match && !r.volee && <p className="pf-leg">Pas de record à montrer : ces matchs n'ont ni moyenne ni détail de manche.</p>}
            <Lignes lignes={m.paliers.map(([p, n]) => [`Matchs à ${nombre(p)} de moyenne ou plus`, nombre(n)])}/>
            <Ecartees s={s} onOuvrir={ouvrir}/>
            {periode !== "tout" && <button type="button" className="pf-lien" onClick={() => onPeriode("tout")}>Voir mes records sur tout mon historique</button>}
          </Carte>
          <Carte titre="Manches et pression" note="Sur la même période.">
            <Lignes lignes={[
              ["Manches jouées", positif(s.manches.jouees), "d'après les scores, même sans détail"],
              ["Manches gagnées", s.manches.detaillees > 0 && `${nombre(s.manches.gagnees)} sur ${nombre(s.manches.detaillees)}`, "les manches dont le détail est connu"],
              ["Premières manches gagnées", s.premiere.jouees > 0 && `${nombre(s.premiere.gagnees)} sur ${nombre(s.premiere.jouees)}`, s.premiere.taux != null && pourcent(s.premiere.taux)],
              ["Manches décisives gagnées", s.decisive.jouees > 0 && `${nombre(s.decisive.gagnees)} sur ${nombre(s.decisive.jouees)}`, s.decisive.taux != null ? pourcent(s.decisive.taux) : "quand les deux joueurs étaient à une manche du but"],
              ["Victoires après une 1re manche perdue", positif(s.manches.revenant)],
              ["Indice de régularité", s.regularite.indice != null ? `${nombre(s.regularite.indice)} / 100` : VIDE, s.regularite.indice != null ? `écart moyen de ${nombre(s.regularite.ecart, 1)} points entre ${compte(s.regularite.manches, "manche")}` : "il faut au moins deux manches détaillées"],
            ]}/>
          </Carte>
        </>)}
        {joue && <Carte titre="Mes séries" note={depuis}>
          <Lignes lignes={[
            ["Série en cours", compte(tout.serie.enCours, tout.serie.type === "victoires" ? "victoire" : "défaite")],
            ["Meilleure série de victoires", positif(tout.serie.meilleureVictoires)], ["Plus longue série de défaites", positif(tout.serie.pireDefaites)], ["Jours de suite", a.joursDeSuite > 0 && compte(a.joursDeSuite, "jour")],
          ]}/>
          {t.tous.mesures > 0 && <Deplier titre="Moyenne par match" ouvert={moyennes} onBascule={setMoyennes}>
            <p className="pf-mini">Ici, chaque match compte autant, court ou long. Les points par volée, eux, comptent toutes les volées : les deux chiffres peuvent donc être différents.</p>
            <Lignes lignes={[
              ["Tous mes matchs", pts(t.tous.valeur), compte(t.tous.mesures, "match")], ["Aujourd'hui", pts(t.jour.valeur), compte(t.jour.mesures, "match")], ["Sur 7 jours", pts(t.semaine.valeur), compte(t.semaine.mesures, "match")],
              ["Sur 30 jours", pts(t.mois.valeur), compte(t.mois.mesures, "match")], ["Progression sur 30 jours", t.progression30 != null && signe(t.progression30, 1), "comparée aux 30 jours d'avant"],
            ]}/>
          </Deplier>}
        </Carte>}
      </div>
      <div className="pf-col">
        <div id="st-drix" tabIndex={-1} className="pf-col st-ancre"><Historique ctx={ctx}/></div>
        {(joue || visites.valeur > 0 || badges.valeur?.tournois > 0) && <Carte titre="Mon activité" image="activite" note={joue ? depuis : null}>
          <Lignes lignes={[
            ["Dernier match", joue && dateLongue(tout.dernier.date)], ["Matchs joués aujourd'hui", positif(t.jour.matchs)], ["Matchs joués sur 7 jours", joue && nombre(t.semaine.matchs)], ["Matchs joués sur 30 jours", joue && nombre(t.mois.matchs)],
            ["Temps de jeu estimé", a.tempsMin > 0 && duree(a.tempsMin), "environ 22 secondes par volée"], ["Plus longue session", a.sessionMin > 0 && duree(a.sessionMin)],
            ["Jour préféré", a.jour], ["Heure préférée", a.heure != null && `${nombre(a.heure)} h`],
            ["Bars visités", visites.valeur > 0 && nombre(visites.valeur), "sur tout ton historique"], [accord(badges.valeur?.tournois, "Tournoi joué", "Tournois joués"), positif(badges.valeur?.tournois), "sur tout ton historique"],
          ]}/>
        </Carte>}
        <Carte titre="Mes badges" image="medaille">
          {badges.etat === "erreur" ? <Panne texte="Tes badges n'ont pas pu être chargés." onReessayer={badges.relire}/>
            : <p>{nbBadges == null ? "Je compte tes badges…" : <><b>{compte(nbBadges, "badge")}</b> sur {nombre(ALL_BADGES.length)}, sur tout ton historique.</>}</p>}
          <button type="button" className="du-contour" onClick={() => setPage("profil-badges")}><Trophy size={20} aria-hidden="true"/>Voir ma collection<ChevronRight size={20} aria-hidden="true"/></button>
        </Carte>
        {(joue || resetAt > 0) && <RemiseAZero joueur={joueur} base={base} onFait={onRemise}/>}
      </div>
    </div>
  );
};
