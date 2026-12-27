// ── UN TOURNOI : inscriptions, poules, tableau, palmarès ──────────────────────
// Une seule adresse, quatre écrans selon où en est le tournoi. Ici, les gestes ; les écrans ne font qu'afficher.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Radio, Settings, Share2 } from "lucide-react";
import { Attente, Panne, useEnvoi, useVivant } from "../profil/Composants";
import { alerter, confirmer } from "../uiConfirm.jsx";
import { Assistant } from "./Assistant";
import { Alerte } from "./Alerte";
import { dbTP } from "./base.js";
import { compterInscrits, pluriel } from "./comptes.js";
import { chezMoi, useMoyennes, useTournoi } from "./donnees.js";
import { envoyerFin, finsGardees, oublierFin } from "./enAttente.js";
import { FicheEquipe } from "./FicheEquipe";
import { Arret, Gestion } from "./Gestion";
import { Inscriptions } from "./Inscriptions";
import { Inviter } from "./Inviter";
import { creerBarrages, croisements, lancerPoules, lancerTableau, nbPoulesDe, pouleDe, rejouer, revenirInscriptions, revenirPoules } from "./organiser.js";
import { Ecran, Outil, useSous } from "./Pieces";
import { Palmares } from "./Palmares";
import { usePhotos } from "./photos.js";
import { dansTableau, estFini, estJouable, piloter } from "./pilotage.js";
import { Pilotage } from "./Poules";
import { FenetreScore } from "./FenetreScore";
import { avecDelai, propagerByes } from "./saisie.js";
import { Tableau } from "./Tableau";
import { scoreVu } from "./resultats.js";

const RESEAU = "Pas de réponse du serveur.\nVérifie le réseau, puis réessaie.";
const SOUS = { attente: /^equipes$/, poules: /^(matchs|poule-\d+)$/, eliminatoires: /^(matchs|arbre|poules|poule-\d+)$/, termine: /^(matchs|arbre|poules|points|poule-\d+)$/ };
const heure = (t) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", " h ");
export const inscriptionDe = (joueurs, compte) => (compte ? joueurs.find((j) => String(j.joueur_id || "") === String(compte) || (Array.isArray(j.membres) && j.membres.some((m) => m?.id && String(m.id) === String(compte)))) : null) || null;

// Mes amis, pour les inscrire d'un geste. Lus une fois, seulement quand on en a besoin.
const useAmis = (moi, utile) => {
  const [amis, setAmis] = useState([]), id = moi?.id;
  useEffect(() => {
    if (!id || !utile) return undefined;
    let la = true;
    dbTP.getAmis(id).then((l) => { if (la) setAmis((l || []).map((a) => (String(a.joueur_id) === String(id) ? { id: a.ami_id, pseudo: a.ami_pseudo } : { id: a.joueur_id, pseudo: a.joueur_pseudo })).filter((a) => a.id && a.pseudo).sort((a, b) => a.pseudo.localeCompare(b.pseudo, "fr"))); }).catch(() => {});
    return () => { la = false; };
  }, [id, utile]);
  return amis;
};

export const TournoiPotesDetail = ({ tournoiId, joueurConnecte: moi = null, setPage, onRetour }) => {
  const page = `tournoi-potes-${tournoiId}`, d = useTournoi(tournoiId), { tournoi, joueurs, matchs, live, sessions, relire, poser, perimer } = d;
  const { sous: demande, ouvrir, fermer, vider } = useSous(page), [fenetre, setFenetre] = useState(null), [annonce, setAnnonce] = useState(null), [enCours, envoyer] = useEnvoi(), vivant = useVivant();
  const [code, setCode] = useState(() => chezMoi.lire(`dp_tp_player_${tournoiId}`) === "1"), [fins, setFins] = useState(() => finsGardees(tournoiId));
  // L'assistant se ferme et se rouvre sans perdre les réglages : ils vivent ici, une fois par phase.
  const [reglage, setReglage] = useState(null), brouillons = useRef({});
  const statut = tournoi?.statut, estOrga = !!moi && !!tournoi && String(tournoi.createur_id) === String(moi.id), peutJouer = estOrga || code, doublette = tournoi?.format === "doublette";
  const nbQual = tournoi?.nb_qualifies || 2, nbCibles = tournoi?.nb_cibles || 2, parPoule = tournoi?.cibles_mode === "par_poule";
  const photos = usePhotos(tournoiId, joueurs), stats = useMoyennes(joueurs, matchs), amis = useAmis(moi, statut === "attente");
  const nom = useCallback((id) => joueurs.find((j) => j.id === id)?.nom || "À définir", [joueurs]);
  const enPhaseFinale = statut === "eliminatoires" || statut === "termine";
  const pilotage = useMemo(() => piloter({ matchs, candidats: matchs.filter((m) => dansTableau(m) === enPhaseFinale), nbCibles, live, parPoule: parPoule && !enPhaseFinale, nom }), [matchs, nbCibles, live, parPoule, enPhaseFinale, nom]);
  const maLigne = useMemo(() => inscriptionDe(joueurs, moi?.id) || joueurs.find((j) => String(j.id) === chezMoi.lire(`dp_tp_myrow_${tournoiId}`)) || null, [joueurs, moi, tournoiId]);

  // ── Ce qui se passe tout seul ───────────────────────────────────────────────
  // Le raccourci « reprendre mon tournoi » : seulement pour quelqu'un d'impliqué, et tant qu'il n'est pas fini.
  const nomTournoi = tournoi?.nom, implique = peutJouer || !!maLigne;
  useEffect(() => {
    if (!statut) return;
    let garde = null; try { garde = JSON.parse(chezMoi.lire("dp_active_tournoi") || "null"); } catch { /* abîmé */ }
    if (statut === "termine") { if (garde?.id === tournoiId) chezMoi.ecrire("dp_active_tournoi", null); }
    else if (implique || chezMoi.lire(`dp_tp_joined_${tournoiId}`) === "1") chezMoi.ecrire("dp_active_tournoi", JSON.stringify({ id: tournoiId, nom: nomTournoi || "Tournoi" }));
  }, [statut, nomTournoi, implique, tournoiId]);
  // Un invité retiré par l'organisateur redevient « pas encore inscrit » sur son téléphone.
  useEffect(() => {
    const ligne = chezMoi.lire(`dp_tp_myrow_${tournoiId}`);
    if (statut === "attente" && joueurs.length && ligne && !joueurs.some((j) => String(j.id) === ligne)) { chezMoi.ecrire(`dp_tp_myrow_${tournoiId}`, null); chezMoi.ecrire(`dp_tp_joined_${tournoiId}`, null); }
  }, [statut, joueurs, tournoiId]);
  // Vieux tableau dont un exempt n'a jamais avancé : l'organisateur le répare en l'ouvrant.
  const repare = useRef(false), exemptBloque = statut === "eliminatoires" && estOrga && matchs.some((m) => String(m.statut || "").startsWith("bye") && m.gagnant_id);
  useEffect(() => { if (!exemptBloque || repare.current) return; repare.current = true; propagerByes(dbTP, tournoiId).then(relire).catch(() => { repare.current = false; }); }, [exemptBloque, tournoiId, relire]);
  // Le tournoi change de phase pendant qu'on lit un sous-écran : on revient à l'écran principal.
  const sous = demande && statut && SOUS[statut]?.test(demande) ? demande : null;
  useEffect(() => { if (statut && demande && !sous) vider(); }, [statut, demande, sous, vider]);
  useEffect(() => { if (!annonce) return undefined; const t = setTimeout(() => setAnnonce(null), 12000); return () => clearTimeout(t); }, [annonce]);
  const supprime = d.etat === "absent" && !!tournoi;
  useEffect(() => {
    if (d.etat !== "absent") return;
    try { if (JSON.parse(chezMoi.lire("dp_active_tournoi") || "null")?.id === tournoiId) chezMoi.ecrire("dp_active_tournoi", null); } catch { /* abîmé */ }
  }, [d.etat, tournoiId]);

  // ── Les résultats restés sur ce téléphone ───────────────────────────────────
  const renvoyer = useCallback(async (fin, vu) => {
    const r = await envoyerFin(fin, vu);
    if (!vivant.current) return;
    setFins(finsGardees(tournoiId).map((f) => (f.match.id === fin.match.id ? { ...f, autre: r.match } : f)));
    if (r.etat === "ok") setAnnonce("Le résultat gardé sur ton téléphone est enregistré."); else if (r.etat !== "conflit") setAnnonce("Un résultat gardé sur ton téléphone n'est plus valable : le tournoi a changé.");
    relire();
  }, [tournoiId, relire, vivant]);
  const aRenvoyer = fins.find((f) => !f.autre), renvoi = useRef(false), connecte = d.etat === "ok" && !d.coupe;
  useEffect(() => { if (!aRenvoyer || !connecte || renvoi.current) return; renvoi.current = true; renvoyer(aRenvoyer).catch(() => {}).finally(() => { setTimeout(() => { renvoi.current = false; }, 8000); }); }, [aRenvoyer, connecte, renvoyer, matchs]);

  if (d.etat === "charge") return <Ecran titre="Tournoi" onRetour={onRetour}><Attente hauteurs={[150, 84, 84, 84]} texte="Chargement du tournoi"/></Ecran>;
  if (d.etat === "panne") return <Ecran titre="Tournoi" onRetour={onRetour}><Panne texte="Le tournoi n'a pas pu être chargé." onReessayer={relire}/></Ecran>;
  if (d.etat === "absent") return <Ecran titre={supprime ? "Tournoi supprimé" : "Tournoi introuvable"} onRetour={() => setPage("tournois-potes")}><div className="tn-carte"><p>{supprime ? "Ce tournoi a été supprimé par son organisateur." : "Ce tournoi n'existe plus, ou le lien est incomplet."}</p><button type="button" className="tn-bouton" onClick={() => setPage("tournois-potes")}>Voir mes tournois</button></div></Ecran>;

  // ── Les gestes ──────────────────────────────────────────────────────────────
  // Une écriture, puis une relecture. Une panne garde l'écran tel quel et le dit.
  const agir = (f) => envoyer(async () => { perimer(); try { await f(); } catch (e) { console.error("tournoi", e); await alerter(`Ça n'a pas marché\n${e?.status ? "Le serveur a refusé l'enregistrement. Réessaie dans un instant." : RESEAU}`); } await relire(); });
  const lancerPhase = {
    poules: (cfg) => agir(async () => {
      const r = await lancerPoules(dbTP, { tournoi, joueurs, reglage: { nbPoules: cfg.poolCount, manches: cfg.manches, nbCibles: cfg.availableTargets, nbQualifies: cfg.qualifiersPerPool, ciblesMode: cfg.ciblesMode } });
      if (r.etat === "ok") brouillons.current = {};
      setReglage(null);
      if (r.etat === "deja") setAnnonce("Le tournoi était déjà lancé depuis un autre téléphone.");
      else if (!r.qualifGarde) await alerter(`Le nombre de qualifiés n'a pas été enregistré\nTu avais choisi ${cfg.qualifiersPerPool} par poule. Le tableau en prendra 2 : pour corriger, ouvre « Gérer », puis « Revenir aux inscriptions ».`);
    }),
    tableau: (cfg) => agir(async () => {
      if (cfg.finalTargets && cfg.finalTargets !== nbCibles) await dbTP.updateTournoi(tournoiId, { nb_cibles: cfg.finalTargets }).catch(() => {});
      const r = await lancerTableau(dbTP, { tournoi, nbQual, reglage: cfg });
      setReglage(null);
      if (r.etat === "poules") await alerter("Il reste des matchs de poule\nTermine-les avant de lancer le tableau.");
      else if (r.etat === "barrages") await alerter(`Il reste ${pluriel(r.nombre, "égalité", "égalités")} à départager\n${r.poules.length > 1 ? "Poules" : "Poule"} ${r.poules.join(", ")} : crée puis joue le barrage 701 avant de lancer le tableau.`);
      else if (r.etat === "deja") setAnnonce("Le tableau était déjà lancé depuis un autre téléphone.");
    }),
  };
  const jouer = async (m) => {
    const a = pilotage.attente(m);
    if (a.etat === "jouable" && !pilotage.ciblesLibres && !(await confirmer(`Toutes les cibles sont prises\nL'appli compte ${pluriel(nbCibles, "cible")}. Lancer quand même ${nom(m.joueur1_id)} contre ${nom(m.joueur2_id)} ?`, { ok: "Lancer ce match", annuler: "Attendre" }))) return;
    setPage(`scoreur-potes-${m.id}`);
  };
  const changerCibles = (n) => {
    const v = Math.max(1, Math.min(12, n)), avant = nbCibles; poser({ nb_cibles: v });
    dbTP.updateTournoi(tournoiId, { nb_cibles: v }).then(perimer, () => { if (vivant.current) { poser({ nb_cibles: avant }); setAnnonce("Le nombre de cibles n'a pas été enregistré. Réessaie."); } });
  };
  const libererCibles = async () => {
    const ouverts = sessions.map((s) => ({ id: s.id, qui: [s.joueur1_id, s.joueur2_id].map((id) => joueurs.find((j) => j.id === id)?.nom).filter(Boolean).join(" contre ") }));
    if (!ouverts.length) { await alerter("Aucune cible n'est bloquée\nAucun scoreur n'est ouvert en ce moment."); return; }
    if (!(await confirmer(`Débloquer les cibles ?\nÇa ferme ${ouverts.length > 1 ? "ces scoreurs" : "ce scoreur"} : ${ouverts.map((o) => o.qui || "un match").join(", ")}.\nSi quelqu'un marque vraiment en ce moment, son match ne sera plus montré en direct, et l'appli pourra proposer ses joueurs ailleurs.`, { ok: "Débloquer", annuler: "Annuler" }))) return;
    await agir(async () => { for (const o of ouverts) await dbTP.fermerScoreur(o.id); setAnnonce("Les cibles sont débloquées."); });
  };
  const fermerTournoi = () => agir(async () => { await avecDelai(dbTP.updateTournoi(tournoiId, { statut: "termine" })); setFenetre(null); vider(); });
  const joues = matchs.filter(estFini).length;
  const gestes = {
    regler: setReglage, jouer, saisir: (m) => setFenetre({ quoi: "saisie", m }), voirEquipe: (id) => id != null && setFenetre({ quoi: "equipe", id }), changerCibles, libererCibles,
    creerBarrages: () => agir(async () => { const n = await creerBarrages(dbTP, { tournoi, nbQual }); if (n) setAnnonce(`${pluriel(n, "barrage 701 créé", "barrages 701 créés")}. À jouer avant le tableau.`); }),
    cloturer: async () => { if (await confirmer("Clôturer le tournoi ?\nTous les matchs sont joués. Le palmarès s'affiche pour tout le monde, et les scores ne changeront plus.", { ok: "Clôturer", annuler: "Pas encore" })) fermerTournoi(); },
    arreter: () => setFenetre({ quoi: "arret" }), suivreEnDirect: () => setPage(`tournoi-live-${tournoiId}`),
    revenirInscriptions: async () => { if (await confirmer(`Revenir aux inscriptions ?\n${joues ? `${pluriel(joues, "match déjà joué sera effacé", "matchs déjà joués seront effacés")}. ` : ""}Les poules seront tirées de nouveau. Les ${doublette ? "équipes inscrites" : "joueurs inscrits"} restent.`, { ok: "Effacer et revenir", annuler: "Garder les poules", danger: true })) await agir(() => revenirInscriptions(dbTP, { tournoi })); },
    revenirPoules: async () => { const n = matchs.filter((m) => dansTableau(m) && estFini(m)).length; if (await confirmer(`Revenir aux poules ?\n${n ? `${pluriel(n, "match du tableau déjà joué sera effacé", "matchs du tableau déjà joués seront effacés")}. ` : "Le tableau sera effacé. "}Les scores de poule et les barrages restent.`, { ok: "Effacer le tableau", annuler: "Garder le tableau", danger: true })) await agir(() => revenirPoules(dbTP, { tournoi })); },
    supprimer: async () => {
      if (!(await confirmer(`Supprimer « ${tournoi.nom} » ?\nLes ${doublette ? "équipes" : "inscrits"}, les ${joues ? `${pluriel(joues, "match joué", "matchs joués")} et les ` : ""}classements disparaissent pour tout le monde. On ne peut pas revenir en arrière.`, { ok: "Supprimer définitivement", annuler: "Garder le tournoi", danger: true }))) return;
      await envoyer(async () => { try { await avecDelai(dbTP.deleteTournoi(tournoiId)); chezMoi.ecrire("dp_active_tournoi", null); setPage("tournois-potes"); } catch { await alerter(`Le tournoi n'est pas supprimé\n${RESEAU}`); } });
    },
    rejouer: async () => { try { const t = await rejouer(dbTP, { tournoi, joueurs, photos, auteur: moi && { id: moi.id, pseudo: moi.pseudo } }); setPage(`tournoi-potes-${t.id}`); } catch { await alerter(`Le nouveau tournoi n'a pas été créé\n${RESEAU}`); } },
    deverrouiller: () => { chezMoi.ecrire(`dp_tp_player_${tournoiId}`, "1"); setCode(true); }, annoncer: setAnnonce,
  };
  const conflit = fins.find((f) => f.autre);
  const bandeau = (d.coupe || conflit || !peutJouer) && (<>
    {d.coupe && <p className="tn-alerte" role="status"><span>Connexion perdue. Derniers résultats affichés : {heure(d.coupe)}. Ils se mettront à jour tout seuls.</span></p>}
    {conflit && <div className="tn-alerte" role="alert"><b>Deux scores pour {nom(conflit.match.joueur1_id)} contre {nom(conflit.match.joueur2_id)}</b>
      <span>Enregistré : {scoreVu(conflit.autre, conflit.match.joueur1_id).join(" - ")}. Gardé sur ton téléphone : {conflit.score1} - {conflit.score2}.</span>
      <div className="tn-deux"><button type="button" className="tn-bouton contour" onClick={() => { oublierFin(conflit.match.id); setFins(finsGardees(tournoiId)); }}>Garder l'enregistré</button><button type="button" className="tn-bouton contour" disabled={enCours} onClick={() => agir(() => renvoyer(conflit, conflit.autre))}>Mettre le mien</button></div></div>}
    {!peutJouer && ["poules", "eliminatoires"].includes(statut) && <p className="tn-note lien">Tu regardes ce tournoi.<button type="button" className="tn-lien" onClick={() => setFenetre({ quoi: "partager" })}>Entrer le code pour jouer</button></p>}
  </>);
  const outils = (<>
    {statut !== "attente" && <Outil Icone={Share2} nom="Partager le tournoi" onClick={() => setFenetre({ quoi: "partager" })}/>}
    {!estOrga && ["poules", "eliminatoires"].includes(statut) && <Outil Icone={Radio} nom="Suivre en direct" onClick={gestes.suivreEnDirect}/>}
    {estOrga && statut !== "termine" && <Outil Icone={Settings} nom="Gérer" court onClick={() => setFenetre({ quoi: "gerer" })}/>}
  </>);
  const c = {
    tournoi, joueurs, matchs, live, photos, stats, pilotage, doublette, mots: doublette ? "équipes" : "joueurs", nbQual, nbCibles, parPoule, estOrga, peutJouer, lectureSeule: statut === "termine", verrouPoules: enPhaseFinale, maLigne, moi, amis, nom, page, sous, ouvrir, fermer, relire, onRetour, dansTableau,
    equipe: (id) => joueurs.find((j) => j.id === id) || null, bandeau, outils, annonce: annonce ? <p className="tn-alerte bien" role="status">{annonce}</p> : null, ...gestes,
  };
  // L'alerte sonne pour un match conseillé qui est le mien. En poules, chacun suit l'ordre de sa cible : pas d'alarme.
  const monMatch = !estOrga || maLigne ? (parPoule && statut === "poules" ? null : pilotage.conseilles.find(({ match: m }) => maLigne && estJouable(m) && [m.joueur1_id, m.joueur2_id].includes(maLigne.id))?.match) : null;
  const E = { attente: Inscriptions, poules: Pilotage, eliminatoires: Tableau, termine: Palmares }[statut] || Inscriptions;
  if (reglage && statut === (reglage === "tableau" ? "poules" : "attente")) {
    const groupes = Array.from({ length: nbPoulesDe(joueurs) }, (_, i) => pouleDe(joueurs, i + 1).length);
    return <Assistant key={reglage} phase={reglage} ou={tournoi.nom} inscrits={joueurs.length} personnes={compterInscrits(joueurs, tournoi.format).personnes} doublette={doublette} mode={tournoi.mode || "501"} enCours={enCours}
      depart={brouillons.current[reglage] || (tournoi.nb_cibles && reglage === "poules" ? { config: { availableTargets: tournoi.nb_cibles }, etape: 0 } : null)} onGarder={(b) => { brouillons.current[reglage] = b; }} onFermer={() => setReglage(null)} onLancer={lancerPhase[reglage]}
      contexte={reglage === "tableau" ? { qualifies: groupes.reduce((s, n) => s + Math.min(n, nbQual), 0), parPoule: nbQual, groupes, cibles: nbCibles, croisements: (taille) => croisements({ joueurs, matchs, nbQual, taille }) } : null}/>;
  }
  const ferme = () => setFenetre(null);
  return (<>
    <E c={c}/>
    {["poules", "eliminatoires"].includes(statut) && <Alerte match={monMatch || null} contre={monMatch ? nom(monMatch.joueur1_id === maLigne.id ? monMatch.joueur2_id : monMatch.joueur1_id) : null}/>}
    {fenetre?.quoi === "saisie" && <FenetreScore key={fenetre.m.id} c={c} match={fenetre.m} onFermer={ferme}/>}
    {fenetre?.quoi === "equipe" && <FicheEquipe c={c} id={fenetre.id} onFermer={ferme}/>}
    {fenetre?.quoi === "partager" && <Inviter c={c} onFermer={ferme}/>}
    {fenetre?.quoi === "gerer" && <Gestion c={c} onFermer={ferme}/>}
    {fenetre?.quoi === "arret" && <Arret c={c} enCours={enCours} onConfirmer={fermerTournoi} onFermer={ferme}/>}
  </>);
};
