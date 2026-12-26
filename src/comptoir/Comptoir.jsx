// ── LE COMPTOIR ────────────────────────────────────────────────────────────────
// Trois onglets : Amis, Général, Direct. Chacun garde ses cartes, sa place et son brouillon.
import { Component, Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, RefreshCw } from "lucide-react";
import { callWall, estSessionExpiree, sb } from "../base.js";
import { ListeDirect, BandeDirect } from "../direct/ListeDirect";
import { useDirects } from "../direct/useDirects.js";
import { Attente, Onglets, useVivant } from "../profil/Composants";
import { compte, nombre } from "../profil/formats.js";
import { etatGarde, ouvrirEcran, useEtatEcran } from "../profil/memoire.js";
import { Decor, Illustration } from "../refonte/Illustration";
import { demanderConnexion } from "../refonte/destination.js";
import { confirmer } from "../uiConfirm.jsx";
import { seConnaitre } from "./annuaire.js";
import { Carte } from "./Cartes";
import { Fil } from "./contexte.js";
import { creerControle } from "./controle.js";
import { Editeur } from "./Editeur";
import { parJour, regrouper } from "./fil.js";
import { Nom, Portrait } from "./Joueur";
import { lireCible, peutVoirCible, presenter } from "./lectures.js";
import { useMagasin } from "./magasin.js";
import { PAGES_FIL, lireComptoir, prendreDiscussion } from "./route.js";
import { lireJoueurSemaine } from "./semaine.js";
import { usePeutEcrire, verifierSession } from "./session.js";
import "./comptoir.css";

// Une carte illisible ne doit pas faire tomber tout le Comptoir : elle seule disparaît.
class Isoler extends Component {
  state = { panne: false };
  static getDerivedStateFromError() { return { panne: true }; }
  render() { return this.state.panne ? <p className="pf-carte pf-leg">Cette publication ne peut pas s'afficher.</p> : this.props.children; }
}

// ── Pastille de Général : ce que les autres ont publié depuis ma dernière visite ──
const cleVu = (joueur) => `dp_tournee_vu_${joueur?.id || "invite"}`;
const marquerVu = (joueur) => { try { localStorage.setItem(cleVu(joueur), String(Date.now())); } catch { /* stockage indisponible */ } };
const usePublications = (joueur, ouvert) => {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (ouvert) { marquerVu(joueur); setN(0); return () => marquerVu(joueur); }
    let vu = 0, ok = true;
    try { vu = Number(localStorage.getItem(cleVu(joueur))) || 0; } catch { /* rien */ }
    if (!vu) { marquerVu(joueur); return; }   // première visite : rien n'est « nouveau »
    sb(`wall_posts?type=eq.public&date=gt.${vu}${joueur ? `&joueur_id=neq.${joueur.id}` : ""}&select=id&limit=30`).then((l) => { if (ok) setN(l?.length || 0); }).catch(() => {});
    return () => { ok = false; };
  }, [ouvert, joueur?.id]); // eslint-disable-line
  return n;
};

// ── Ma carte, celle qu'une notification ou un lien demande ─────────────────────
const useCible = (refId, joueur, page) => {
  const [cible, setCible] = useEtatEcran(page, "cible", null), [essai, setEssai] = useState(0);
  useEffect(() => {
    if (!refId || (cible && cible !== "panne")) return;
    let ok = true;
    (async () => {
      try {
        const c = await lireCible(refId);
        if (!c?.element) { if (ok) setCible({ fil: "amis", absente: true }); return; }
        const voir = await peutVoirCible(c, joueur);
        presenter([c.element]);
        if (ok) setCible(voir ? c : { fil: joueur ? "amis" : "general", interdite: true, auteur: joueur ? c.element.data.joueur_pseudo : null });
      } catch { if (ok) setCible("panne"); }
    })();
    return () => { ok = false; };
  }, [refId, essai]); // eslint-disable-line
  return [refId ? cible : { fil: null }, () => { setCible(null); setEssai((n) => n + 1); }];
};

const semaines = new Map();   // club → { m, le } : au retour d'un profil, la carte est déjà là et rien ne bouge
const JoueurSemaine = ({ joueur }) => {
  const club = joueur.asso_slug || "", [m, setM] = useState(() => semaines.get(club)?.m || null);
  useEffect(() => {
    const garde = semaines.get(club); let ok = true;
    if (!club || (garde && Date.now() - garde.le < 600000)) { setM(garde?.m || null); return; }
    lireJoueurSemaine(club).then((x) => { semaines.set(club, { m: x, le: Date.now() }); if (ok) setM(x); }).catch(() => {});
    return () => { ok = false; };
  }, [club]);
  if (!m) return null;
  return (
    <section className="pf-carte cp-semaine" aria-label={`Joueur de la ${m.periode}`}>
      <Portrait id={m.id} nom={m.pseudo} photo={m.photo} classe="or" muet/>
      <div><p className="cp-sur">Joueur de la {m.periode}{m.club && ` · ${m.club}`}</p><h3 className="cp-titre"><Nom id={m.id} nom={m.pseudo}/></h3>
        <p className="pf-leg">{compte(m.victoires, "victoire")} · {compte(m.defaites, "défaite")}</p></div>
      <p className="cp-semaine-moy"><b>{nombre(m.moyenne, 1)}</b><span>de moyenne{" "}<br/>{m.periode === "semaine" ? "sur 7 jours" : "cette saison"}</span></p>
    </section>
  );
};

const SansAmis = ({ setPage, allerA }) => (
  <div className="pf-carte cp-vide"><h2 className="pf-h2">Ton Comptoir t'attend</h2><p className="pf-leg">Ajoute des joueurs que tu connais : leurs matchs et leurs messages arriveront ici.</p>
    <button type="button" className="rf-bouton" onClick={() => setPage("joueurs")}>Découvrir des joueurs</button><button type="button" className="rf-bouton contour" onClick={() => allerA("general")}>Voir Général</button></div>
);
const SEMAINE = 7 * 86400000;
const ecrire = () => document.querySelector(".cp-editeur textarea")?.focus();

// ── Un fil : éditeur, bande du direct, cartes jour par jour ────────────────────
const Panneau = ({ fil, joueur, page, setPage, bars, ouvrirBar, cible, relireCible, allerA, outils }) => {
  const [c, garder] = useEtatEcran(page, "controle", null), vivant = useVivant();
  // Le contrôle gardé appartient à UN joueur : après une reconnexion, on repart d'un fil neuf.
  const cle = `${fil}|${joueur?.id || ""}`, controle = useMemo(() => (c?.cle === cle ? c.controle : creerControle({ genre: fil, moi: joueur && { id: joueur.id, pseudo: joueur.pseudo } })), [cle]); // eslint-disable-line
  const e = useMagasin(controle.magasin), sansAvis = useMagasin(controle.reactions.magasin, (x) => x.erreur), peut = usePeutEcrire(), [maintenant, setMaintenant] = useState(Date.now), vise = useRef(null), [eclat, setEclat] = useState(false), [discuter, setDiscuter] = useState(null);

  useEffect(() => { garder({ cle, controle }); if (!controle.magasin.lire().relu) controle.suite(); }, [controle]); // eslint-disable-line
  useEffect(() => { if (joueur) seConnaitre(joueur); }, [joueur]);
  // Une minute après l'autre : les heures avancent, et on regarde s'il y a du neuf.
  useEffect(() => {
    const tic = () => { if (document.visibilityState === "visible") { setMaintenant(Date.now()); controle.guetter(); } };
    const t = setInterval(tic, 60000); document.addEventListener("visibilitychange", tic); tic();
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tic); };
  }, [controle]);

  const element = cible?.element || null;
  useEffect(() => { if (element) controle.reactions.charger([element.id], joueur?.id).catch(() => {}); }, [element?.id, controle]); // eslint-disable-line
  useEffect(() => {
    if (!element || !vise.current || cible.montree) return;
    cible.montree = true;   // au retour d'un profil, on ne la surligne pas une seconde fois
    vise.current.focus({ preventScroll: true }); setEclat(true);
    if (prendreDiscussion(element.id)) setDiscuter(element.id);
    const t = setTimeout(() => setEclat(false), 5000);
    return () => clearTimeout(t);
  }, [element]); // eslint-disable-line

  const jours = useMemo(() => parJour(regrouper(element ? e.elements.filter((x) => String(x.id) !== String(element.id)) : e.elements), maintenant), [e.elements, element, maintenant]);
  const supprimer = async (x) => {
    if (!(await confirmer("Supprimer ta publication ?\nLes j'aime et les commentaires partiront avec elle.", { danger: true, ok: "Supprimer" })) || !(await verifierSession(joueur, "supprimer ta publication", page))) return;
    try { await callWall("deletePost", { postId: x.id }); controle.retirer(x.id); if (element?.id === x.id) relireCible(); window.dpToast?.("Publication supprimée.", "success"); }
    catch (err) { if (estSessionExpiree(err)) verifierSession(joueur, "supprimer ta publication", page); else window.dpToast?.("La suppression n'est pas passée. Réessaie.", "error"); }
  };
  const actualiser = async () => { const ok = await controle.rafraichir(); if (!vivant.current) return; if (ok) { try { window.scrollTo({ top: 0 }); } catch { /* rien */ } } else window.dpToast?.("Impossible d'actualiser pour l'instant.", "error"); };
  useEffect(() => { outils.current = actualiser; return () => { outils.current = null; }; });   // bouton de la bannière
  // Le fil visé reçoit le message, même rouvert pendant l'envoi ; jamais lu, il repartira d'une lecture neuve.
  const publie = (audience, x) => {
    const garde = etatGarde(PAGES_FIL[audience], "controle"), autre = garde?.cle === `${audience}|${joueur.id}` ? garde.controle : null;
    if (audience === fil) controle.ajouter(x);
    if (autre) { if (autre !== controle) autre.ajouter(x); } else if (audience !== fil) ouvrirEcran(PAGES_FIL[audience]);
  };
  const carte = (x) => <Isoler key={x.id}><Carte e={x} onSupprimer={supprimer}/></Isoler>;

  const contexte = useMemo(() => ({ joueur, page, setPage, bars, ouvrirBar, maintenant, discuter, reactions: controle.reactions }), [joueur, page, setPage, bars, ouvrirBar, maintenant, discuter, controle]);
  // Le joueur de la semaine se glisse après deux cartes : les nouvelles des amis passent d'abord.
  const total = jours.reduce((s, j) => s + j.elements.length, 0), apres = fil === "amis" ? Math.min(2, total) : 0, semaine = fil === "amis" && <JoueurSemaine joueur={joueur}/>;
  let rang = 0;
  const general = fil === "general", occupe = e.etat === "charge" || e.suivant === "charge";
  return (
    <Fil.Provider value={contexte}>
      {cible?.absente && <div className="rf-carte rf-message" role="status"><span>Cette publication n'existe plus : elle a dû être supprimée.</span></div>}
      {cible?.interdite && <div className="rf-carte rf-message" role="status"><span>{joueur ? `Cette publication est réservée aux amis de ${cible.auteur || "son auteur"}.` : "Cette publication est réservée aux membres."}</span>{!joueur && <button type="button" onClick={() => demanderConnexion(page)}>Se connecter</button>}</div>}
      {element && <div ref={vise} tabIndex={-1} className={`cp-visee${eclat ? " eclat" : ""}`} aria-label="La publication demandée">{carte(element)}</div>}

      {joueur ? (<>
        {!peut && <div className="rf-carte rf-message" role="status"><span>Tu peux tout lire. Pour publier, aimer ou commenter, retape ton mot de passe.</span><button type="button" onClick={() => demanderConnexion(page)}>Me reconnecter</button></div>}
        <Editeur key={cle} fil={fil} onPublie={publie}/>
      </>) : <div className="rf-carte rf-message"><span>Connecte-toi pour participer à la discussion.</span><button type="button" onClick={() => demanderConnexion(page)}>Se connecter</button></div>}
      {general && <p className="pf-mini cp-visible">Tournée générale · Visible par toute la communauté</p>}
      {!general && <BandeDirect joueur={joueur} setPage={setPage}/>}

      {!general && e.etat === "ok" && e.amis === 0 && <SansAmis setPage={setPage} allerA={allerA}/>}
      {e.neuves > 0 && <div className="cp-neuves-bande"><button type="button" className="cp-neuves" onClick={actualiser}><ArrowUp size={18} aria-hidden="true"/>{e.neuves >= 30 ? "Plus de 30" : e.neuves} {e.neuves > 1 ? "nouvelles publications" : "nouvelle publication"}</button></div>}
      {e.etat === "ok" && e.elements.length > 0 && !e.partiel && e.neuves === 0 && maintenant - e.elements[0].date > SEMAINE && <p className="pf-mini" role="status">Rien de neuf depuis une semaine. {joueur && <button type="button" className="cp-lien" onClick={ecrire}>Lancer une discussion</button>} <button type="button" className="cp-lien" onClick={() => allerA("direct")}>Voir les matchs</button></p>}
      <div className="cp-liste" aria-busy={occupe}>
        {jours.map((j) => <section key={j.titre} aria-label={j.titre}><h2 className="cp-jour">{j.titre}</h2>{j.elements.map((x) => (++rang === apres ? <Fragment key={x.id}>{carte(x)}{semaine}</Fragment> : carte(x)))}</section>)}
        {!apres && e.etat === "ok" && semaine}
      </div>
      {e.etat === "charge" && <Attente hauteurs={[96, 260, 150]} texte="Chargement du Comptoir…"/>}
      {e.etat === "erreur" && <div className="rf-carte rf-message" role="alert"><span>{navigator.onLine === false ? "Tu es hors connexion." : "Le Comptoir n'a pas pu être lu."}</span><button type="button" onClick={controle.suite}>Réessayer</button></div>}
      {e.etat === "ok" && e.elements.length === 0 && !element && !e.partiel && (general || e.amis > 0) && (
        <div className="pf-carte cp-vide">
          <h2 className="pf-h2">{general ? "Personne n'a encore parlé à toute la communauté" : "C'est calme par ici"}</h2>
          {!general && <p className="pf-leg">{e.fini ? "Aucune publication de tes amis pour l'instant." : "Rien de récent chez tes amis. « Voir la suite » remonte plus loin."}</p>}
          {joueur && <button type="button" className="rf-bouton" onClick={ecrire}>Lancer une discussion</button>}
          <button type="button" className="rf-bouton contour" onClick={() => allerA("direct")}>Voir les matchs</button>
        </div>)}
      {e.etat === "ok" && (e.partiel || sansAvis) && <p className="pf-mini" role="status">{e.partiel ? "Une partie du fil n'a pas pu être lue." : "Les j'aime et les commentaires n'ont pas pu être lus."} <button type="button" className="cp-lien" onClick={actualiser}>Actualiser</button></p>}
      {e.etat === "ok" && !e.fini && (e.suivant === "erreur"
        ? <div className="rf-carte rf-message" role="alert"><span>La suite n'a pas pu être lue.</span><button type="button" onClick={controle.suite}>Réessayer</button></div>
        : <button type="button" className="rf-bouton contour plein" disabled={occupe} onClick={controle.suite}>{occupe ? "Chargement…" : "Voir la suite"}</button>)}
      {e.etat === "ok" && e.fini && e.elements.length > 0 && <p className="pf-mini cp-fin">Tu as tout vu.</p>}
    </Fil.Provider>
  );
};

const Accueil = ({ page }) => (
  <div className="pf-carte cp-vide"><h2 className="pf-h2">Le Comptoir de tes amis</h2><p className="pf-leg">Connecte-toi pour voir les matchs et les messages de tes amis.</p>
    <button type="button" className="rf-bouton" onClick={() => demanderConnexion(page)}>Se connecter</button></div>
);

// Recréé à chaque page : c'est ici qu'un onglet retrouve ce qu'il avait gardé.
const Corps = ({ page, route, joueur, allerA, trouverFil, outils, ...reste }) => {
  const [cible, relireCible] = useCible(route.refId, joueur, page), fil = route.refId ? cible?.fil || null : route.fil;
  useEffect(() => { trouverFil(fil); }, [fil, trouverFil]);
  useEffect(() => { if (cible !== "panne") return undefined; outils.current = relireCible; return () => { outils.current = null; }; });   // bouton de la bannière
  if (route.refId && cible === "panne") return <div className="rf-carte rf-message" role="alert"><span>Cette publication n'a pas pu être lue.</span><button type="button" onClick={relireCible}>Réessayer</button></div>;
  if (fil === null) return <Attente hauteurs={[260, 150]} texte="Recherche de la publication…"/>;
  if (fil === "direct") return <ListeDirect joueur={joueur} setPage={reste.setPage} page={page}/>;
  if (fil === "amis" && !joueur) return <Accueil page={page}/>;
  return <Panneau key={joueur?.id || ""} fil={fil} joueur={joueur} page={page} cible={route.refId ? cible : null} relireCible={relireCible} allerA={allerA} outils={outils} {...reste}/>;
};

export const Comptoir = ({ page, joueur, setPage, changerOnglet, bars, ouvrirBar }) => {
  const route = lireComptoir(page) || { fil: "amis", refId: null };
  // Une carte demandée par un lien peut appartenir à Amis ou à Général : on le sait après lecture.
  const [vise, setVise] = useState(null), trouverFil = useCallback((f) => setVise(f), []), actif = (route.refId ? vise : route.fil) || "amis", panneau = "cp-panneau";
  const directs = useDirects(joueur), nouveaux = usePublications(joueur, actif === "general"), outils = useRef(null), [tour, setTour] = useState(false);
  const allerA = (cle) => { if (cle !== actif || route.refId) changerOnglet(PAGES_FIL[cle]); };
  const actualiser = () => { setTour(true); setTimeout(() => setTour(false), 700); if (actif === "direct") directs.relire(); else outils.current?.(); };
  return (
    <div className="rf pf cp">
      <header className="cp-haut">
        <Decor className="cp-pub" sizes="(min-width: 768px) 1200px, 200vw"/>
        <Illustration nom="comptoir" className="cp-tireuses" sizes="200px" prioritaire/>
        <h1>Le Comptoir</h1>
        {(joueur || actif === "general" || route.refId) && <button type="button" className={`rf-icone${tour ? " tourne" : ""}`} aria-label="Actualiser" onClick={actualiser}><RefreshCw size={22} aria-hidden="true"/></button>}
      </header>
      <Onglets nom="Le Comptoir" panneau={panneau} actif={actif} onChange={allerA}
        liste={[{ cle: "amis", nom: "Amis" }, { cle: "general", nom: "Général", neuf: nouveaux }, { cle: "direct", nom: "Direct", neuf: directs.matchs?.length || 0, sens: " en cours" }]}/>
      <div id={panneau} role="tabpanel" aria-labelledby={`${panneau}-${actif}`} className="cp-panneau">
        <Corps key={page} page={page} route={route} joueur={joueur} setPage={setPage} bars={bars} ouvrirBar={ouvrirBar} allerA={allerA} trouverFil={trouverFil} outils={outils}/>
      </div>
    </div>
  );
};
