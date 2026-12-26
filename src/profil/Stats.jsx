// ── STATISTIQUES : LA PAGE « STATS » ET L'ONGLET « STATISTIQUES » D'UNE FICHE ──
// Mêmes sections, mêmes calculs ; seul le joueur change. Une mesure sans donnée n'apparaît pas.
import { useMemo, useState } from "react";
import { dbJ, depuisReset } from "../AppJoueurs";
import { confirmer } from "../uiConfirm";
import { Attente, Deplier, Indicateurs, Lignes, Panne, Perime, Section, Vide } from "./Composants";
import { CourbeDrix, CourbeMoyenne } from "./Courbes";
import { courbeDrix } from "./courbe.js";
import { parcours } from "../classement/doublettes.js";
import { cleDe, estRelu, lireBadges, lireBase, lireMouvements, lireSorties, lireVisites, mesBadges, preparer, useLecture } from "./donnees.js";
import { sortiesFrequentes, statsDrix } from "./statsJoueur.js";
import { VIDE, accord, compte, dateCourte, dateLongue, duree, nombre, pourcent, signe } from "./formats.js";
import { useEtatEcran } from "./memoire.js";
import { pageJoueur } from "./liens.js";

const pts = (v) => (v == null ? null : nombre(v, 1));
const Lien = ({ r, setPage }) => (r.id ? <button type="button" className="pf-lien soul neutre serre" style={{ fontWeight: 800 }} onClick={() => setPage(pageJoueur(r.id))}>{r.pseudo}</button> : r.pseudo);
const positif = (n) => (n > 0 ? nombre(n) : null);

const RESULTAT = { victoire: "Victoire", defaite: "Défaite", annule: "Match annulé, DRIX rendus" };
const Mouvements = ({ liste }) => (
  <Lignes lignes={liste.map((m) => [`${m.resultat === "annule" ? "" : `${m.adversaire_pseudo || "Joueur"} · `}${dateCourte(m.date)}`, `${signe(m.variation)}`,
    // Sans match lié (Speedrun, geste de l'administrateur) : ni victoire ni défaite.
    `${m.duel_id == null ? "" : `${RESULTAT[m.resultat] || "Autre mouvement"} · `}${nombre(m.drix_avant)} puis ${nombre(m.drix_apres)} DRIX`])}/>
);

// Sans aucun match, les sections tirées des matchs ne s'affichent pas ; le reste (DRIX, doubles de
// sortie, bars, tournois, badges) existe quand même : partie libre, bot, Speedrun, tournoi.
export const SectionsStats = ({ page, moi, joueur, base, relue = true, s, estMoi, setPage, comparer = null }) => {
  const id = joueur.id, drix = joueur.drix ?? 1000;
  const mvts = useLecture(cleDe(moi, id, "mouvements"), () => lireMouvements(id));
  const sorties = useLecture(cleDe(moi, id, "sorties"), () => lireSorties(id), true, base.resetAt);   // relu après une remise à zéro
  const visites = useLecture(cleDe(moi, id, "visites"), () => lireVisites(id), estMoi);
  const badges = useLecture(cleDe(moi, id, "badges"), () => lireBadges(base), estMoi && relue, base);
  const [ouvert, setOuvert] = useEtatEcran(page, "mouvements", false);
  const tous = useMemo(() => (mvts.valeur?.mouvements || []).filter((m) => m.resultat !== "saison"), [mvts.valeur]), liste = useMemo(() => depuisReset(tous, base.resetAt), [tous, base.resetAt]);
  const trajet = useMemo(() => parcours(mvts.valeur?.mouvements, mvts.valeur?.cartes, joueur.pseudo, drix), [mvts.valeur, joueur.pseudo, drix]), chemin = useMemo(() => depuisReset(trajet.lignes, base.resetAt), [trajet, base.resetAt]);
  const sept = useMemo(() => courbeDrix(chemin, drix, "7j", Date.now(), trajet.doute), [chemin, drix, trajet]);
  const d = useMemo(() => statsDrix(liste, { drix, tous }), [liste, tous, drix]);
  const f = s.fermeture, sc = s.scoring, m = s.moyMatch, a = s.activite, r = s.rivaux, sortie = sortiesFrequentes(sorties.valeur);
  const mm = s.moyVolee, joue = s.matchs > 0, nbBadges = estMoi && badges.valeur ? mesBadges(id, badges.valeur.acquis).length : 0;
  const depuis = s.resetAt > 0 || comparer?.resetAt > 0 ? "depuis le premier match ou la dernière remise à zéro de chacun" : "sur l'ensemble des matchs de chacun";
  return (
    <div className="pf-sections">
      {mvts.etat === "charge" ? <Attente hauteurs={[240]} texte="Chargement de la courbe…"/>
        : mvts.etat === "erreur" ? <Panne texte="Impossible de charger l'évolution du DRIX." onReessayer={mvts.relire}/>
          : (joue || chemin.length > 0) && <CourbeDrix mouvements={chemin} doute={trajet.doute} actuel={drix} page={page}/>}
      {joue && <CourbeMoyenne matchs={s.points30} page={page}/>}
      {joue && comparer?.matchs > 0 && (
        <Section titre={`Toi et ${joueur.pseudo}`} note={`Tes chiffres, puis les siens, ${depuis}`}>
          <Lignes lignes={[
            ["Moyenne par volée", `${pts(comparer.moyVolee?.valeur) ?? VIDE} contre ${pts(mm?.valeur) ?? VIDE}`],
            ["Taux de victoire", `${pourcent(comparer.tauxVictoire)} contre ${pourcent(s.tauxVictoire)}`],
            ["Réussite en fermeture", `${pourcent(comparer.fermeture.taux)} contre ${pourcent(f.taux)}`],
            ["Meilleur finish", `${nombre(comparer.fermeture.meilleur)} contre ${nombre(f.meilleur)}`],
          ]}/>
        </Section>
      )}
      {joue && <Section titre="Bilan">
        <Lignes lignes={[
          [`Bilan sur ${compte(s.dix.matchs, "match")}`, s.matchs > s.dix.matchs && pourcent(s.dix.taux), `${compte(s.dix.victoires, "victoire")} et ${compte(s.dix.defaites, "défaite")}, les plus récents`],
          ["Série en cours", compte(s.serie.enCours, s.serie.type === "victoires" ? "victoire" : "défaite")],
          ["Meilleure série de victoires", positif(s.serie.meilleureVictoires)],
          ["Plus longue série de défaites", positif(s.serie.pireDefaites)],
          ["Manches jouées", positif(s.manches.jouees), "d'après les scores, même sans détail"],
          ["Manches gagnées", s.manches.detaillees > 0 && `${nombre(s.manches.gagnees)} sur ${nombre(s.manches.detaillees)}`, "les manches dont le détail est connu"],
          ["Matchs joués aujourd'hui", positif(m.jour.matchs)], ["Matchs joués sur 7 jours", nombre(m.semaine.matchs)], ["Matchs joués sur 30 jours", nombre(m.mois.matchs)],
        ]}/>
      </Section>}
      {joue && <Section titre="Moyennes" note="Par volée : tous les points divisés par toutes les volées de trois fléchettes. Par match : la moyenne des moyennes de chaque match. Les deux peuvent donc être différentes.">
        <Lignes lignes={[
          ["Moyenne par volée", pts(mm?.valeur), mm && `sur ${compte(mm.sur, mm.unite)}`],
          ["Moyenne par match", pts(m.tous.valeur), `sur ${compte(s.points30.length, "match")} avec moyenne`],
          ["Par match, aujourd'hui", pts(m.jour.valeur), compte(m.jour.mesures, "match")],
          ["Par match, sur 7 jours", pts(m.semaine.valeur), compte(m.semaine.mesures, "match")],
          ["Par match, sur 30 jours", pts(m.mois.valeur), compte(m.mois.mesures, "match")],
          ["Progression sur 30 jours", m.progression30 != null && signe(m.progression30, 1), "moyenne de ces 30 jours, comparée aux 30 jours d'avant"],
          ["Meilleur match", pts(m.meilleurMatch)], ["Meilleure manche", pts(m.meilleureManche)], ["Meilleure journée", pts(m.meilleurJour)],
          ["Meilleur mois", pts(m.meilleurMois?.valeur), m.meilleurMois && new Date(m.meilleurMois.date).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })],
          ...m.paliers.map(([p, n]) => [`Matchs à ${nombre(p)} de moyenne ou plus`, nombre(n)]),
        ]}/>
      </Section>}
      {sc.volees > 0 && (
        <Section titre="Scoring" note={`Sur ${compte(sc.volees, "volée")} enregistrées`}>
          <Lignes lignes={[
            ["180", sc.n180 != null && nombre(sc.n180), sc.n180 > 0 ? `${nombre(sc.parManche180, 2)} par manche` : null],
            ["Volées de 140 à 179", sc.n140 != null && nombre(sc.n140)], ["Volées de 100 à 139", sc.n100 != null && nombre(sc.n100)], ["Volées de 80 à 99", sc.n80 != null && nombre(sc.n80)], ["Volées de 60 à 79", sc.n60 != null && nombre(sc.n60)],
            ["Volées à 100 et plus", sc.tauxCent != null && pourcent(sc.tauxCent), `${nombre(sc.cent)} sur ${nombre(sc.voleesCent)} volées mesurées`],
            ["Volées à 140 et plus", sc.tauxCentQuarante != null && pourcent(sc.tauxCentQuarante)],
            ["Volées à 26", sc.n26 != null && nombre(sc.n26), sc.taux26 != null && `${pourcent(sc.taux26)} des ${nombre(sc.volees26)} volées mesurées`],
            ["Meilleure volée", positif(sc.meilleurScore)], ["Plus de 180 en un match", positif(sc.record180)], ["Plus de volées à 100 et plus en un match", positif(sc.record100)],
            ["Fléchettes lancées", positif(sc.flechettes), sc.flechettesExactes ? null : "environ"], ["Points marqués", positif(sc.points), "environ"],
          ]}/>
        </Section>
      )}
      {(joue || sortie) && <Section titre="Fermeture" note="Réussite en fermeture : manches gagnées divisées par les volées commencées à 170 ou moins. Ce ne sont pas des fléchettes au double.">
        {joue && <Lignes lignes={[
          ["Réussite en fermeture", pourcent(f.taux), f.essais ? `${nombre(f.conclues)} sur ${compte(f.essais, "tentative")}` : "aucune tentative enregistrée"],
          ["Sur 30 jours", f.taux30 != null && pourcent(f.taux30), compte(f.essais30, "tentative")],
          ["Date du meilleur finish", f.meilleurDate && dateCourte(f.meilleurDate)],
          ["Meilleur finish sur 30 jours", positif(f.meilleur30)], ["Finish moyen", positif(f.moyen), `sur ${compte(f.total, "finish", "finishs")}`],
          ["Finishs à 100 et plus", f.total > 0 && nombre(f.centEtPlus)], ["Plus de finishs en un match", positif(f.recordMatch)],
        ]}/>}
        {sorties.etat === "erreur" ? <Panne texte="Les doubles de sortie n'ont pas pu être chargés." onReessayer={sorties.relire}/>
          : sortie && (<div style={joue ? { borderTop: "1px solid var(--rf-bord)", paddingTop: 10 } : undefined}>
            <p><b>{sortie.titre}</b> · {sortie.texte}</p>
            <p className="pf-mini">{compte(sortie.total, "sortie réussie notée", "sorties réussies notées")} au scoreur : {sortie.liste.map((x) => `${x.nom} (${nombre(x.n)})`).join(", ")}</p>
          </div>)}
      </Section>}
      {joue && <Section titre="Régularité et pression">
        <Lignes lignes={[
          ["Indice de régularité", s.regularite.indice != null ? `${nombre(s.regularite.indice)} / 100` : VIDE, s.regularite.indice != null ? `écart moyen de ${nombre(s.regularite.ecart, 1)} points entre ${compte(s.regularite.manches, "manche")}` : "il faut au moins deux manches détaillées"],
          ["Premières manches gagnées", s.premiere.jouees > 0 && `${nombre(s.premiere.gagnees)} sur ${nombre(s.premiere.jouees)}`, s.premiere.taux != null && pourcent(s.premiere.taux)],
          ["Manches décisives gagnées", s.decisive.jouees > 0 && `${nombre(s.decisive.gagnees)} sur ${nombre(s.decisive.jouees)}`, s.decisive.taux != null ? pourcent(s.decisive.taux) : "quand les deux joueurs étaient à une manche du but"],
          ["Victoires après une 1re manche perdue", positif(s.manches.revenant)],
          ["Plus grosse remontée", s.manches.remontee > 0 && compte(s.manches.remontee, "manche"), "retard rattrapé dans un match gagné"],
        ]}/>
      </Section>}
      {mvts.etat === "ok" && (joue || chemin.length > 0) && (
        <Section titre="DRIX" note={trajet.horsHistorique ? "Record, journées et mois : sans les anciennes doublettes, qui n'ont pas de ligne dans l'historique." : null}>
          <Lignes lignes={[
            ["Sur 7 jours", sept?.variation !== null && signe(sept?.variation || 0)], ["Record", nombre(d.record), "sur tout l'historique"],
            ["Plus gros gain", d.meilleurGain && signe(d.meilleurGain), "en un match"], ["Plus grosse perte", d.pirePerte && signe(d.pirePerte), "en un match"],
            ["Meilleure journée", d.meilleurJour && signe(d.meilleurJour)], ["Pire journée", d.pireJour && signe(d.pireJour)], ["Meilleur mois", d.meilleurMois && signe(d.meilleurMois)],
          ]}/>
          {liste.length > 0 && <Deplier titre="Derniers mouvements" ouvert={ouvert} onBascule={setOuvert}><Mouvements liste={liste.slice(0, 10)}/></Deplier>}
        </Section>
      )}
      {joue && <Section titre="Adversaires">
        <Lignes lignes={[
          ["Rival principal", r.principal && <Lien r={r.principal} setPage={setPage}/>, r.principal && compte(r.principal.matchs, "match")],
          ["Le plus battu", r.prefere && <Lien r={r.prefere} setPage={setPage}/>, r.prefere && compte(r.prefere.victoires, "victoire")],
          [`Gagne le plus contre ${estMoi ? "toi" : joueur.pseudo}`, r.bourreau && <Lien r={r.bourreau} setPage={setPage}/>, r.bourreau && compte(r.bourreau.defaites, "défaite")],
          ["Adversaires rencontrés", nombre(r.affrontes)], ["Adversaires battus", nombre(r.battus)],
          ["Jamais perdu contre", r.jamaisPerdu > 0 && compte(r.jamaisPerdu, "joueur"), "au moins 5 matchs ensemble"],
        ]}/>
      </Section>}
      {(joue || visites.valeur > 0 || badges.valeur?.tournois > 0 || nbBadges > 0) && <Section titre="Activité">
        <Lignes lignes={[
          ["Dernier match", joue && dateLongue(s.dernier.date)],
          ["Temps de jeu", a.tempsMin > 0 && duree(a.tempsMin), "estimé, environ 22 secondes par volée"],
          ["Jour préféré", a.jour], ["Heure préférée", a.heure != null && `${nombre(a.heure)} h`],
          ["Plus longue session", a.sessionMin > 0 && duree(a.sessionMin)], ["Jours de suite", a.joursDeSuite > 0 && compte(a.joursDeSuite, "jour")],
          ["Bars visités", visites.valeur > 0 && nombre(visites.valeur)], [accord(badges.valeur?.tournois, "Tournoi joué", "Tournois joués"), positif(badges.valeur?.tournois)],
          ["Badges acquis", positif(nbBadges)],
        ]}/>
      </Section>}
    </div>
  );
};

// ── Remise à zéro : rien n'est effacé en base, on repart d'une date (dbJ.resetStats) ──
const RemiseAZero = ({ joueur, base, onFait }) => {
  const [enCours, setEnCours] = useState(false);
  const lancer = async () => {
    if (enCours) return;
    if (!(await confirmer("Repartir à 0 ?\nEs-tu sûr de vouloir repartir à 0 ?\nTes matchs, victoires, défaites, moyennes et séries seront remis à zéro.", { danger: true, ok: "Oui, continuer", annuler: "Annuler" }))) return;
    if (!(await confirmer("Vraiment sûr ?\nEs-tu vraiment sûr ? C'est définitif : tes statistiques repartent de zéro.\nTes DRIX, ton XP et tes badges sont conservés.", { danger: true, ok: "Oui, je remets à zéro", annuler: "Non, je garde tout" }))) return;
    setEnCours(true);
    try {
      await dbJ.resetStats(joueur.id, await dbJ.getStats(joueur.id));   // compteurs relus : un match joué depuis serait perdu
      window.dpToast?.("C'est fait : tes stats repartent de zéro", "success");
    } catch {
      // Deux écritures (la date, puis les compteurs) : la première a pu passer. On le dit.
      const t = await dbJ.getStatsResetAt(joueur.id).catch(() => 0);
      window.dpToast?.(t > 0 && t !== base.resetAt ? "Remise à zéro faite à moitié (réseau ?) : appuie encore une fois pour finir" : "Impossible de remettre à zéro pour l'instant. Réessaie plus tard.", "error");
    }
    setEnCours(false); onFait();
  };
  return (
    <Section titre="Repartir à zéro" note={base.resetAt > 0 ? `Dernière remise à zéro : ${dateLongue(base.resetAt)}` : null}>
      <p className="pf-leg" style={{ marginBottom: 10 }}>Remet tes matchs, victoires, défaites, moyennes et séries à zéro. Tes DRIX, ton XP et tes badges restent.</p>
      <button type="button" className="rf-bouton contour danger" disabled={enCours} onClick={lancer}>{enCours ? "Remise à zéro…" : "Réinitialiser mes stats"}</button>
    </Section>
  );
};

export const PageStats = ({ joueur, setPage, page = "profil-stats" }) => {
  const base = useLecture(cleDe(joueur, joueur.id, "base"), () => lireBase(joueur.id));
  const prep = useMemo(() => (base.valeur?.joueur ? preparer(base.valeur) : null), [base.valeur]);
  return (
    <div className="rf pf">
      <div className="pf-barre"><h1 className="pf-barre-titre">Mes statistiques</h1><button type="button" className="pf-lien" style={{ marginRight: 10 }} onClick={() => setPage("mon-profil")}>Mon profil</button></div>
      {base.etat === "charge" ? <Attente/> : !prep ? <Panne texte="Impossible de charger tes statistiques." onReessayer={base.relire}/> : (<>
        <Perime lecture={base}/>
        <Indicateurs s={prep.stats}/>
        {!prep.stats.matchs && (base.valeur.resetAt > 0
          ? <Vide titre="Aucun match depuis ta remise à zéro" texte="Tes courbes et tes chiffres repartiront à ta prochaine partie."><button type="button" className="rf-bouton" onClick={() => setPage("jeux")}>Jouer une partie</button></Vide>
          : <Vide titre="Pas encore de match" texte="Tes courbes et tes chiffres arriveront dès ta première partie."><button type="button" className="rf-bouton" onClick={() => setPage("jeux")}>Jouer ma première partie</button></Vide>)}
        <SectionsStats page={page} moi={joueur} joueur={base.valeur.joueur} base={base.valeur} relue={estRelu(base)} s={prep.stats} estMoi setPage={setPage}/>
        {(prep.stats.matchs > 0 || base.valeur.resetAt > 0) && <RemiseAZero joueur={joueur} base={base.valeur} onFait={base.relire}/>}
      </>)}
    </div>
  );
};
