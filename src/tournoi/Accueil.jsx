// ── TOURNOI ENTRE POTES : L'ACCUEIL (maquette 01) ─────────────────────────────
import { useEffect, useRef, useState } from "react";
import { Attente, Panne, Segments, useEnvoi, useVivant } from "../profil/Composants";
import { dateCourte } from "../profil/formats.js";
import { useEtatEcran } from "../profil/memoire.js";
import { demanderConnexion } from "../refonte/destination.js";
import { dbTP } from "./base.js";
import { compterInscrits, direInscrits, pluriel } from "./comptes.js";
import { chezMoi } from "./donnees.js";
import { Action, Choix, Ecran, Panneau, Rangee, useSous } from "./Pieces";
import { dansTableau, estExempt, estFini } from "./pilotage.js";
import { genCode } from "./regles.js";
import { Rejoindre } from "./Rejoindre";
import { avecDelai } from "./saisie.js";

const PAGE = "tournois-potes", PHASES = { attente: "Inscriptions", poules: "Poules", eliminatoires: "Tableau final", termine: "Terminé" };
const actif = () => { try { return JSON.parse(chezMoi.lire("dp_active_tournoi") || "null")?.id || null; } catch { return null; } };
const infos = (t) => [dateCourte(t.date), t.mode || "501", t.format === "doublette" ? "Doublettes" : "Simple"].join(" · ");
// La dernière liste lue reste en mémoire : au retour, elle est là tout de suite, à la même hauteur.
let garde = { qui: null, liste: null };

const useMesTournois = (joueur) => {
  const qui = joueur?.id || "invité", [d, setD] = useState(() => (garde.qui === qui ? { etat: "ok", liste: garde.liste } : { etat: "charge", liste: [] })), [essai, setEssai] = useState(0);
  useEffect(() => {
    let la = true; const id = joueur?.id, enCours = actif();
    (async () => {
      const [crees, joues] = id ? await avecDelai(Promise.all([dbTP.getTournois(id), dbTP.getTournoisParticipant(id)])) : [[], []], vus = new Map();
      [...(crees || []), ...(joues || [])].forEach((t) => { if (t) vus.set(t.id, t); });
      // Un invité sans compte, ou un joueur entré avec le code : le tournoi en cours de ce téléphone.
      if (enCours && !vus.has(enCours)) { const t = await dbTP.getTournoi(enCours).catch(() => null); if (t && t.statut !== "termine") vus.set(t.id, t); }
      return [...vus.values()].sort((a, b) => new Date(b.date) - new Date(a.date));
    })().then((liste) => { garde = { qui, liste }; if (la) setD({ etat: "ok", liste }); }, () => { if (la) setD((x) => (x.liste.length ? x : { etat: "panne", liste: [] })); });
    return () => { la = false; };
  }, [joueur?.id, qui, essai]);
  return { ...d, reessayer: () => { setD({ etat: "charge", liste: [] }); setEssai((n) => n + 1); } };
};
// Où en est le tournoi à reprendre : « 7 matchs sur 12 », ou le nombre d'inscrits.
const useAvancee = (t) => {
  const [a, setA] = useState(null), id = t?.id, statut = t?.statut, format = t?.format;
  useEffect(() => {
    if (!id) return undefined;
    let la = true;
    (statut === "attente" ? dbTP.getJoueurs(id).then((l) => direInscrits(compterInscrits(l || [], format)))
      : dbTP.getMatchs(id).then((l) => { const m = (l || []).filter((x) => dansTableau(x) === (statut === "eliminatoires") && x.statut !== "vide" && !estExempt(x)); return `${pluriel(m.filter(estFini).length, "match")} sur ${m.length}`; }))
      .then((x) => { if (la) setA({ id, x }); }, () => {});
    return () => { la = false; };
  }, [id, statut, format]);
  return a && a.id === id ? a.x : null;
};

const Liste = ({ d, joueur, setPage, onRetour, creer }) => {
  const [filtre, setFiltre] = useEtatEcran(PAGE, "filtre", "en_cours"), enCours = d.liste.filter((t) => t.statut !== "termine"), finis = d.liste.filter((t) => t.statut === "termine"), vus = filtre === "en_cours" ? enCours : finis;
  return (
    <Ecran titre="Mes tournois" onRetour={onRetour} focus>
      {!joueur && <div className="tn-carte"><p>Connecte-toi pour retrouver tes tournois sur tous tes appareils.</p><button type="button" className="tn-bouton" onClick={() => demanderConnexion(PAGE)}>Se connecter</button></div>}
      {d.etat === "charge" ? <Attente hauteurs={[46, 84, 84, 84]} texte="Chargement des tournois"/> : d.etat === "panne" ? <Panne texte="Tes tournois n'ont pas pu être chargés." onReessayer={d.reessayer}/> : <>
        <Segments nom="Quels tournois" actif={filtre} onChange={setFiltre} liste={[["en_cours", `En cours (${enCours.length})`], ["passes", `Terminés (${finis.length})`]]}/>
        {vus.length ? <div className="tn-liste large">{vus.map((t) => <Rangee key={t.id} cible={`t-${t.id}`} image={t.statut === "termine" ? "tp-podium" : t.format === "doublette" ? "tp-doublette" : "tp-simple"} titre={t.nom} action={t.statut === "termine" ? "Résultats" : "Ouvrir"} onClick={() => setPage(`tournoi-potes-${t.id}`)}
          sous={<>{infos(t)}<span style={{ display: "block" }}>{[t.statut !== "termine" && PHASES[t.statut], joueur && String(t.createur_id) === String(joueur.id) ? "Tu organises" : t.createur_pseudo && `Par ${t.createur_pseudo}`].filter(Boolean).join(" · ")}</span></>}/>)}</div>
          : <div className="tn-carte"><p>{filtre === "en_cours" ? "Aucun tournoi en cours." : "Aucun tournoi terminé pour l'instant."}</p>{filtre === "en_cours" && <button type="button" className="tn-lien" onClick={creer}>Créer un tournoi</button>}</div>}</>}
    </Ecran>
  );
};

const VIDE = { nom: "", mode: "501", format: "simple" };
const Creer = ({ joueur, setPage, onRetour }) => {
  const [f, setF] = useEtatEcran(PAGE, "creer", VIDE), [erreur, setErreur] = useState(null), [panne, setPanne] = useState(null), [enCours, envoyer] = useEnvoi(), code = useRef(null), champ = useRef(null), vivant = useVivant();
  const poser = (x) => { setF({ ...f, ...x }); setErreur(null); setPanne(null); };
  const creer = (e) => {
    e?.preventDefault(); const nom = f.nom.trim();
    if (!nom) { setErreur("Donne un nom au tournoi, pour que tes amis le reconnaissent."); champ.current?.focus(); return; }
    envoyer(async () => {
      setPanne(null);
      try {
        // Après une coupure, le tournoi est peut-être déjà créé : son code permet de le retrouver au lieu d'en faire un second.
        let t = code.current ? await avecDelai(dbTP.getTournoiByCode(code.current)) : null;
        if (!t || String(t.createur_id) !== String(joueur.id)) {
          code.current = genCode();
          const base = { nom, mode: f.mode, createur_id: joueur.id, createur_pseudo: joueur.pseudo, statut: "attente", code: code.current, date: new Date().toISOString() };
          t = await avecDelai(dbTP.createTournoi({ ...base, format: f.format }).catch((x) => { if (x?.status !== 400) throw x; return dbTP.createTournoi(base); }));
        }
        if (!t) throw new Error("vide");
        setF(VIDE); setPage(`tournoi-potes-${t.id}`);
      } catch { if (vivant.current) setPanne("Pas de réponse du serveur. Tes choix sont gardés : touche de nouveau « Créer le tournoi »."); }
    });
  };
  return (
    <Ecran titre="Créer un tournoi" onRetour={onRetour} focus bas={<Action inactive={enCours} onClick={creer}>{enCours ? "Création…" : "Créer le tournoi"}</Action>}>
      <form className="tn-carte pf-champs" onSubmit={creer} noValidate>
        <div className="pf-champ"><label htmlFor="tn-nom">Nom du tournoi</label><input id="tn-nom" ref={champ} className="pf-saisie" value={f.nom} maxLength={60} autoComplete="off" placeholder="Exemple : Soirée du vendredi" aria-invalid={!!erreur} aria-describedby={erreur ? "tn-nom-err" : undefined} onChange={(e) => poser({ nom: e.target.value })}/>
          {erreur && <p className="pf-erreur" id="tn-nom-err" role="alert">{erreur}</p>}</div>
        <div className="pf-champ"><span className="pf-label">Jeu</span><Choix nom="Jeu" actif={f.mode} onChange={(mode) => poser({ mode })} liste={[["501", "501", "Le classique"], ["301", "301", "Plus rapide"]]}/></div>
        <div className="pf-champ"><span className="pf-label">Format</span><Choix nom="Format" actif={f.format} onChange={(format) => poser({ format })} liste={[["simple", "Simple", "Chacun pour soi"], ["doublette", "Doublette", "Équipes de 2"]]}/></div>
      </form>
      {panne && <p className="tn-alerte grave" role="alert">{panne}</p>}
      <section className="tn-carte"><h2 className="tn-titre">Ce qui vient ensuite</h2>
        <ol className="tn-etapes"><li>{f.format === "doublette" ? "Inscrire les équipes" : "Inscrire les joueurs"}<small>Avec un QR code, un lien, ou à la main. Tu choisis aussi si tu joues.</small></li><li>Configurer les poules<small>Nombre de poules, de qualifiés, de cibles, et la durée estimée.</small></li><li>Jouer les poules<small>L'appli conseille les matchs, cible par cible.</small></li><li>Régler le tableau final<small>Avec ou sans petite finale et consolante.</small></li></ol></section>
      <p className="tn-note">Rien ne se lance maintenant : tu pourras tout vérifier avant.</p>
    </Ecran>
  );
};

export const TournoiPotesPage = ({ joueur, setPage, onRetour }) => {
  const d = useMesTournois(joueur), { sous, ouvrir, fermer } = useSous(PAGE), [rejoindre, setRejoindre] = useState(false);
  const enCours = d.liste.filter((t) => t.statut !== "termine"), dernier = d.liste.find((t) => t.statut === "termine"), suite = enCours.find((t) => t.id === actif()) || enCours[0], avancee = useAvancee(suite);
  const creer = () => (joueur ? ouvrir("creer") : demanderConnexion(PAGE));
  if (sous === "creer" && joueur) return <Creer joueur={joueur} setPage={setPage} onRetour={fermer}/>;
  if (sous === "liste") return <Liste d={d} joueur={joueur} setPage={setPage} onRetour={fermer} creer={creer}/>;
  return (
    <Ecran titre="Tournoi entre potes" ou="Entre potes" onRetour={onRetour} bas={<Action onClick={creer}>Créer un tournoi</Action>}>
      <Panneau sur={["Soirée locale"]} titre="À vous de jouer" texte="Sans impact sur le DRIX" image="tp-coupe"/>
      <div className="tn-liste large">
        {suite && <Rangee cible="suite" moi image={suite.format === "doublette" ? "tp-doublette" : "tp-simple"} titre={suite.nom} sous={<>{infos(suite)}<span style={{ display: "block" }}>{[PHASES[suite.statut], avancee].filter(Boolean).join(" · ")}</span></>} action="Reprendre" onClick={() => setPage(`tournoi-potes-${suite.id}`)}/>}
        <Rangee cible="rejoindre" image="tp-scan" titre="Rejoindre" sous="Scanner ou saisir un code" action="Ouvrir" onClick={() => setRejoindre(true)}/>
        <Rangee cible="liste" image="tp-tableau" titre="Mes tournois" sous={d.etat === "ok" && d.liste.length ? `${pluriel(enCours.length, "en cours", "en cours")} · ${pluriel(d.liste.length - enCours.length, "terminé")}` : "En cours et résultats passés"} action="Voir" onClick={() => ouvrir("liste")}/>
        {dernier && <Rangee cible="dernier" image="tp-podium" titre="Dernier podium" sous={`${dernier.nom} · ${dateCourte(dernier.date)}`} action="Voir" onClick={() => setPage(`tournoi-potes-${dernier.id}`)}/>}
      </div>
      <p className="tn-note">Les invités peuvent jouer sans compte.</p>
      <p className="tn-note lien">Tu cherches une compétition ouverte à tous ?<button type="button" className="tn-lien" onClick={() => setPage("tournois")}>Voir les tournois publics</button></p>
      {rejoindre && <Rejoindre onOuvrir={(id) => { setRejoindre(false); setPage(`tournoi-potes-${id}`); }} onFermer={() => setRejoindre(false)}/>}
    </Ecran>
  );
};
