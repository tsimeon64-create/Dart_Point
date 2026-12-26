// ── REGARDER UN MATCH EN DIRECT ────────────────────────────────────────────────
// Page entière : la coquille ne rend ni en-tête, ni barre, ni pied. Le score reste visible partout :
// en grand en haut de page, puis en une ligne au-dessus des onglets dès qu'on descend.
// On regarde, on n'écrit jamais dans le match.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Check, CircleSlash2, Maximize, Minimize, Share2, Trophy } from "lucide-react";
import { Attente, Deplier, Onglets, Panne, VoirPlus } from "../profil/Composants";
import { compte, nombre } from "../profil/formats.js";
import { useEtatEcran } from "../profil/memoire.js";
import { pageDirect } from "../comptoir/route.js";
import { Illustration } from "../refonte/Illustration";
import { demanderConnexion } from "../refonte/destination.js";
import { Cible } from "./Cible";
import { FinMatch, Interrompu } from "./FinMatch";
import { ManchesDirect, Repere, nomsDe } from "./ManchesDirect";
import { StatsDirect } from "./StatsDirect";
import { Compact, Enjeu, Tableau, heure } from "./Tableau";
import { Tchat } from "./Tchat";
import { lienDirect } from "./lectures.js";
import { moments, phrase } from "./recit.js";
import { dureeEcrite } from "./selection.js";
import { useMatch } from "./useMatch.js";
import "../profil/profil.css";
import "./direct.css";

const PANNEAU = "direct-panneau";

// ── Mesures de l'écran ─────────────────────────────────────────────────────────
// Hauteur réelle d'un bloc : elle change avec le zoom du texte, l'encoche, l'orientation.
const useHauteur = (defaut) => {
  const [el, setEl] = useState(null), [h, setH] = useState(defaut);
  useEffect(() => {
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const vue = new ResizeObserver(() => setH(el.offsetHeight));
    vue.observe(el);
    return () => vue.disconnect();
  }, [el]);
  return [setEl, h];
};
// Ce bloc a-t-il disparu sous la barre du haut ?
const useDepasse = (haut) => {
  const [el, setEl] = useState(null), [passe, setPasse] = useState(false);
  useEffect(() => {
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const vue = new IntersectionObserver((l) => { const e = l[l.length - 1]; setPasse(!e.isIntersecting && e.boundingClientRect.top < haut); }, { rootMargin: `-${haut}px 0px 0px 0px` });
    vue.observe(el);
    return () => vue.disconnect();
  }, [el, haut]);
  return [setEl, passe && !!el];
};
const grand = typeof window !== "undefined" ? window.matchMedia?.("(min-width: 1024px)") : null;
const useGrandEcran = () => useSyncExternalStore((f) => { grand?.addEventListener("change", f); return () => grand?.removeEventListener("change", f); }, () => !!grand?.matches);
// Clavier ouvert, le téléphone fait glisser la vue dans la page : le score la suit, pour rester
// lisible pendant qu'on écrit. Un zoom avec les doigts ne compte pas.
const useVue = (racine) => useEffect(() => {
  const vue = window.visualViewport;
  if (!vue) return undefined;
  const suivre = () => racine.current?.style.setProperty("--dl-vue", `${vue.scale < 1.05 ? Math.max(0, Math.round(vue.offsetTop)) : 0}px`);
  vue.addEventListener("resize", suivre); vue.addEventListener("scroll", suivre);
  return () => { vue.removeEventListener("resize", suivre); vue.removeEventListener("scroll", suivre); };
}, [racine]);

// ── Barre du haut ──────────────────────────────────────────────────────────────
const PleinEcran = () => {
  const [actif, setActif] = useState(() => !!document.fullscreenElement), ouvertIci = useRef(false);
  useEffect(() => {
    const suivre = () => setActif(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", suivre);
    return () => { document.removeEventListener("fullscreenchange", suivre); if (ouvertIci.current && document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  }, []);
  if (!document.fullscreenEnabled) return null;   // iPhone, ou page affichée dans une autre
  const basculer = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      ouvertIci.current = !!document.fullscreenElement;
    } catch { /* refusé par le navigateur : on reste comme on est */ }
  };
  const Icone = actif ? Minimize : Maximize;
  return <button type="button" className="rf-icone" aria-label={actif ? "Quitter le plein écran" : "Plein écran"} onClick={basculer}><Icone size={22} aria-hidden="true"/></button>;
};
const Partager = ({ id, match }) => {
  const [copie, setCopie] = useState(false);
  useEffect(() => { if (!copie) return undefined; const t = setTimeout(() => setCopie(false), 2500); return () => clearTimeout(t); }, [copie]);
  const partager = async () => {
    const url = lienDirect(id), [a, b] = match.joueurs;
    if (typeof navigator.share === "function") {
      try { await navigator.share({ title: `${a.pseudo} contre ${b.pseudo} sur Dart Point`, url }); return; }
      catch (e) { if (e?.name === "AbortError") return; }   // il a refermé la fenêtre de partage
    }
    try { await navigator.clipboard.writeText(url); setCopie(true); window.dpToast?.("Lien copié", "success"); }
    catch { window.dpToast?.("Le lien n'a pas pu être copié", "error"); }
  };
  const Icone = copie ? Check : Share2;
  return <button type="button" className="rf-icone" aria-label={copie ? "Lien copié" : "Partager ce match"} onClick={partager}><Icone size={22} aria-hidden="true"/></button>;
};
const Connexion = ({ match, lien }) => {
  if (!match) return <p className="dl-lien"/>;
  if (match.etape === "fini") return <p className="dl-lien">{match.resultat.raison === "annulation" ? "Match annulé" : "Match terminé"}</p>;
  if (match.etape === "interrompu") return <p className="dl-lien">Interrompu</p>;
  return lien?.coupe ? <p className="dl-lien coupe">Reconnexion…{lien.maj && <small>mis à jour à {heure(lien.maj)}</small>}</p>
    : <p className="dl-lien direct"><i aria-hidden="true"/>En direct</p>;
};

// ── Onglet « Direct » ──────────────────────────────────────────────────────────
const Badge = ({ type, volees }) => (
  <span className={`dl-badge ${type}`} aria-hidden="true">{type === "180" || type === "140" ? volees[0].marque : type === "bust" ? <CircleSlash2 size={20}/> : <Trophy size={20}/>}</span>
);
const Moment = ({ m }) => {
  const a = heure(m.debut), b = heure(m.date), ligne = (<>
    <Badge {...m}/><span className={`dl-moment-texte j${m.joueur + 1}`}><b>{m.texte}</b><small>{[`Manche ${m.manche}`, a && (a === b ? a : `${a} à ${b}`)].filter(Boolean).join(" · ")}</small></span></>);
  return m.nombre > 1 ? (
    <Deplier titre={<span className="dl-moment">{ligne}</span>}>
      <ul className="dl-serie">{m.volees.map((v) => <li key={v.id}>{[heure(v.date), `reste à ${nombre(v.reste)}`].filter(Boolean).join(" · ")}</li>)}</ul>
    </Deplier>
  ) : <div className="dl-moment">{ligne}</div>;
};
const MomentsCles = ({ match }) => {
  const [n, setN] = useState(6), tous = moments(match);
  // Les manches gagnées restent toujours visibles : une série de busts ne les chasse plus de la liste.
  const vus = tous.filter((m, i) => i < n || m.type === "manche" || m.type === "finition");
  return (
    <section className="pf-carte" aria-label="Moments clés">
      <h2 className="pf-h2">Moments clés</h2>
      {vus.length ? <ol className="dl-moments">{vus.map((m) => <li key={m.id}><Moment m={m}/></li>)}</ol>
        : <p className="pf-leg">{match.etape === "fini" || match.etape === "interrompu" ? "Aucun moment clé enregistré." : "Les 180, les gros scores et les manches gagnées s'afficheront ici."}</p>}
      <VoirPlus reste={tous.length - vus.length} onClick={() => setN((x) => x + 12)}/>
    </section>
  );
};
const ecrireVolee = (v) => (v.bust ? "Bust" : nombre(v.marque));
const DernieresVolees = ({ match, vers }) => {
  const noms = nomsDe(match), liste = match.volees.slice(-6).reverse();
  return (
    <section className="pf-carte" aria-label="Dernières volées">
      <h2 className="pf-h2">Dernières volées</h2>
      {liste.length ? (
        <ol className="dl-volees">{liste.map((v) => (
          <li key={v.id}><Repere joueur={v.joueur}/><span className="dl-volee-nom">{noms[v.joueur]}</span><b>{ecrireVolee(v)}</b>
            <span className="dl-volee-reste">{v.finition ? "manche gagnée" : `reste ${nombre(v.reste)}`}</span></li>
        ))}</ol>
      ) : <p className="pf-leg">{match.partiel ? "Le détail des volées n'est pas encore arrivé." : "Aucune volée pour l'instant."}</p>}
      <div className="pf-entre"><button type="button" className="pf-lien" onClick={() => vers("manches")}>Voir les manches</button>
        <button type="button" className="pf-lien" onClick={() => vers("stats")}>Voir l'analyse</button></div>
    </section>
  );
};
const EnDirect = ({ match, vers, cible, setCible }) => {
  const conseil = match.chances?.sortie || [], touches = match.derniere?.detail || [];
  return (
    <div className="pf-col">
      {(conseil.length > 0 || touches.length > 0) && (
        <div className="pf-carte pf-carte-depli"><Deplier titre={conseil.length ? "Voir la sortie sur la cible" : "Voir la volée sur la cible"} ouvert={cible} onBascule={setCible}><Cible conseil={conseil} touches={touches}/></Deplier></div>
      )}
      {match.depart !== null && <div className="dl-duo"><MomentsCles match={match}/><DernieresVolees match={match} vers={vers}/></div>}
      {match.depart === null && <p className="pf-carte pf-leg">Le score des manches est à jour. Les volées et les statistiques ne sont pas transmises pour ce jeu.</p>}
    </div>
  );
};

// ── Sous le tableau : ce qu'il faut savoir sur la fraîcheur du score ───────────
const useAttendu = (actif, ms) => {
  const [passe, setPasse] = useState(false);
  useEffect(() => { if (!actif) return undefined; const t = setTimeout(() => setPasse(true), ms); return () => { clearTimeout(t); setPasse(false); }; }, [actif, ms]);
  return actif && passe;
};
const Notes = ({ match, lien }) => {
  const { etape, derniere, volees } = match, partiel = match.partiel && match.depart !== null && etape !== "fini";
  const longtemps = useAttendu(partiel, 20000);   // après une reprise, le début du match n'arrivera jamais
  const silence = etape === "en_cours" && !lien?.coupe && derniere?.date ? Math.floor((Date.now() - derniere.date) / 60000) : 0;   // il joue moins vite, ou fait une pause : ce n'est pas une panne
  return (<>
    {partiel && <p className="pf-leg dl-note">{longtemps ? `Le score est à jour, mais il manque des volées${volees.length ? " dans l'historique" : ""}.` : "Chargement des volées…"}</p>}
    {silence >= 5 && silence < 120 && <p className="pf-leg dl-note">Pas de nouvelle volée depuis {compte(silence, "minute")}.</p>}
  </>);
};

const Porte = ({ image, titre, texte, children }) => (
  <div className="rf-carte rf-porte dl-porte"><Illustration nom={image} sizes="150px"/><h1>{titre}</h1><p>{texte}</p>{children}</div>
);
const Fermee = ({ etat, page, relire, onRetour }) => {
  const retour = <button type="button" className="rf-bouton contour" onClick={onRetour}>Retour</button>;
  if (etat === "visiteur") return (
    <Porte image="comptoir" titre="Connecte-toi pour regarder" texte="Les matchs en direct se regardent entre amis. Une fois connecté, tu reviens sur ce match.">
      <button type="button" className="rf-bouton" onClick={() => demanderConnexion(page)}>Se connecter</button>
      <button type="button" className="rf-bouton contour" onClick={() => demanderConnexion(page, true)}>Créer un compte</button>
    </Porte>
  );
  if (etat === "interdit") return <Porte image="ami" titre="Ce match ne t'est pas ouvert" texte="On peut regarder ses propres matchs et ceux de ses amis, sauf les matchs contre un bot.">{retour}</Porte>;
  if (etat === "introuvable") return <Porte image="comptoir" titre="Ce match n'est plus disponible" texte="Le lien est peut-être ancien, ou la retransmission a été retirée.">{retour}</Porte>;
  if (etat === "erreur") return <Panne texte="Impossible d'ouvrir ce match. Vérifie ta connexion." onReessayer={relire}/>;
  return <Attente hauteurs={[44, 330, 76, 46, 220]} texte="Chargement du match…"/>;
};

// ── L'ÉCRAN ────────────────────────────────────────────────────────────────────
// `onRetour` : l'écran d'avant. `onComptoir` : l'onglet du Comptoir quitté, d'où qu'on vienne.
export const Spectateur = ({ id, joueur, setPage, onRetour, onComptoir = onRetour }) => {
  const page = pageDirect(id), { etat, match: lu, session, photos, lien, messages, messagesLus = true, reactions, suite, envoyerMessage, reagir, relire } = useMatch(id, joueur);
  // Une panne garde le dernier état connu ; un accès retiré, jamais.
  const match = etat === "ok" || etat === "erreur" ? lu : null, fini = match?.etape === "fini";
  const [choisi, setChoisi] = useEtatEcran(page, "onglet", "direct"), [cible, setCible] = useEtatEcran(page, "cible", false);
  const large = useGrandEcran(), onglet = large && choisi === "tchat" ? "direct" : choisi;
  const racine = useRef(null), panneau = useRef(null);
  const [barre, hBarre] = useHauteur(52), [compact, hCompact] = useHauteur(44), [repere, defile] = useDepasse(hBarre);
  useVue(racine);

  // Onglets collés en haut : le nouvel onglet se lit depuis son début, pas depuis le milieu.
  const montrer = () => requestAnimationFrame(() => panneau.current?.scrollIntoView({ block: "start" }));
  const changer = (cle) => { setChoisi(cle); if (defile) montrer(); };
  // Depuis un bouton de la page : il disparaît avec son onglet, le clavier repart donc du nouvel onglet.
  const vers = (cle) => { setChoisi(cle); montrer(); document.getElementById(`${PANNEAU}-${cle}`)?.focus({ preventScroll: true }); };

  // Messages arrivés depuis l'ouverture, ou depuis la dernière visite du tchat.
  const recus = messagesLus ? messages : null, total = recus?.length ?? 0, tchatOuvert = large || onglet === "tchat", [vus, setVus] = useState(null);
  useEffect(() => { if (match && recus && (vus === null || tchatOuvert || total < vus)) setVus(total); }, [!match, !recus, tchatOuvert, total]); // eslint-disable-line
  const neufs = vus === null || tchatOuvert ? 0 : Math.max(0, total - vus);

  // Lue par les lecteurs d'écran, une fois par volée ou par manche gagnée (celles d'un bot arrivent
  // sans volée) : ni à chaque relecture, ni toute la page.
  const annonce = useMemo(() => {
    if (!match) return "";
    const texte = phrase(match), nom = match.auTour === null || match.chances || match.etape === "attente" ? null : nomsDe(match)[match.auTour];
    return nom && !texte.includes(`À ${nom}`) ? `${texte} À la cible : ${nom}.` : texte;
  }, [match?.etape, match?.derniere?.id, match?.joueurs[0].manches, match?.joueurs[1].manches, !match]); // eslint-disable-line

  const retour = () => onRetour(), auComptoir = () => onComptoir();
  const tchat = <Tchat messages={recus} reactions={reactions} joueur={joueur} match={match} envoyer={envoyerMessage} reagir={reagir} panneau={large} setPage={setPage} page={page}/>;
  return (
    <div ref={racine} className="rf pf dl" data-defile={defile ? "oui" : undefined} style={{ "--dl-barre": `${hBarre}px`, "--dl-compact": `${hCompact}px` }}>
      <header ref={barre} className="dl-barre">
        <button type="button" className="pf-lien neutre" onClick={retour}><ArrowLeft size={22} aria-hidden="true"/>Retour</button>
        <Connexion match={match} lien={lien}/>
        <div className="dl-barre-droite">{match && match.bot === null && <Partager id={id} match={match}/>}<PleinEcran/></div>
      </header>
      <p className="rf-cache" aria-live="polite">{annonce}</p>
      {!match ? <Fermee etat={etat === "ok" ? "chargement" : etat} page={page} relire={relire} onRetour={retour}/> : (
        <div className="dl-corps">
          <div className="dl-centre">
            <div className="dl-colle"><Compact match={match} visible={defile} mesure={compact}/></div>
            {fini ? <FinMatch match={match} session={session} photos={photos} suite={suite} setPage={setPage} repere={repere} onManches={() => vers("manches")} onComptoir={auComptoir}/> : (<>
              <div className="dl-contexte">
                <p className={match.manche.decisive ? "decisive" : undefined}>{match.manche.texte}</p>
                {match.etape !== "interrompu" && <p>{dureeEcrite(session?.debut, Date.now())}</p>}
                <p>{[match.mode, match.format.manches > 1 && match.format.texte, match.enLigne && "à distance", match.bot !== null && "contre un bot"].filter(Boolean).join(" · ")}</p>
              </div>
              <Tableau match={match} photos={photos} setPage={setPage} repere={repere}/>
              {match.etape === "interrompu" ? <Interrompu suite={suite} setPage={setPage} onComptoir={auComptoir}/> : <Enjeu match={match}/>}
              <Notes match={match} lien={lien}/>
            </>)}
            <Onglets nom="Suivre le match" panneau={PANNEAU} actif={onglet} onChange={changer} liste={[
              { cle: "direct", nom: fini ? "Résumé" : "Direct" }, { cle: "stats", nom: "Stats" }, { cle: "manches", nom: "Manches" },
              ...(large ? [] : [{ cle: "tchat", nom: "Tchat", n: neufs || !total ? null : total, neuf: neufs, sens: neufs > 1 ? " nouveaux messages" : " nouveau message" }]),
            ]}/>
            <div ref={panneau} id={PANNEAU} role="tabpanel" aria-labelledby={`${PANNEAU}-${onglet}`} className="dl-panneau">
              {onglet === "direct" && <EnDirect match={match} vers={vers} cible={cible} setCible={setCible}/>}
              {onglet === "stats" && <StatsDirect match={match} photos={photos}/>}
              {onglet === "manches" && <ManchesDirect match={match}/>}
              {onglet === "tchat" && tchat}
            </div>
          </div>
          {large && <aside className="dl-cote">{tchat}</aside>}
        </div>
      )}
    </div>
  );
};
