// ── PAGE « CLASSEMENT DRIX » (V5.1, décembre 2026) ─────────────────────────────
// Ma place, le podium, la liste. Tout sort de la même lecture : le filtre change le podium, le total,
// la liste et mon rang ensemble. Styles : classement.css, préfixe cl-.
import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, CircleHelp, Crown, Filter, History, TrendingUp, X } from "lucide-react";
import { connaitre, seConnaitre } from "../comptoir/annuaire.js";
import { cleDe, useLecture } from "../profil/donnees.js";
import { Attente, Deplier, Panne, Perime, Vide, VoirPlus } from "../profil/Composants";
import { compte, nombre } from "../profil/formats.js";
import { etatGarde, garderEtat, useEtatEcran } from "../profil/memoire.js";
import { FILTRES, autourDe, chercher, libelleSaison, perimetre } from "./calculs.js";
import { lireAmis, lireClassement } from "./lectures.js";
import { Filtre, manquePour } from "./Filtre";
import { MaCarte } from "./MaCarte";
import { Branche, Ligne, cibleDe, joueursEcrits, useReprise } from "./Pieces";
import { Podium } from "./Podium";
import { Evolution, HallOfFame, Historique } from "./Vues";
import "../profil/profil.css";
import "./classement.css";

const PAGE = "drix", PAR_PAGE = 50, RELIRE = 2 * 60000;
const VUES = [["saison", "Classement", BarChart3], ["fame", "Hall of Fame", Crown], ["evolution", "Évolution", TrendingUp], ["historique", "Historique", History]];
const doux = () => (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

const Vues = ({ vue, onVue }) => (
  <nav className="cl-vues" aria-label="Vues du classement">
    {VUES.map(([cle, nom, Icone]) => <button key={cle} type="button" aria-current={cle === vue ? "page" : undefined} onClick={() => { if (cle !== vue) onVue(cle); }}><Icone size={22} aria-hidden="true"/><span>{nom}</span></button>)}
  </nav>
);

// Formes neutres à la bonne taille : rien ne bouge quand les vrais joueurs arrivent, et aucun faux zéro.
const Silhouettes = () => (
  <div className="cl-saison" role="status">
    <span className="rf-cache">Chargement du classement…</span>
    <div className="cl-zone-carte cl-attente-carte pf-attente" aria-hidden="true"/>
    <div className="cl-zone-podium cl-attente-podium" aria-hidden="true">{[64, 88, 60].map((h, i) => <span key={i} className="pf-attente" style={{ height: `${h}%` }}/>)}</div>
    <div className="cl-zone-liste pf-col" aria-hidden="true">{[48, 72, 72, 72, 72, 72].map((h, i) => <span key={i} className="pf-attente" style={{ height: h }}/>)}</div>
  </div>
);

// « Tous » | « Autour de moi ». Flèches du clavier : on change d'onglet sans perdre sa place.
const Bascule = ({ actif, onChange }) => {
  const refs = useRef({}), liste = [["tous", "Tous"], ["autour", "Autour de moi"]];
  const clavier = (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const vers = e.key === "Home" ? "tous" : e.key === "End" ? "autour" : actif === "tous" ? "autour" : "tous";
    onChange(vers, false); refs.current[vers]?.focus();
  };
  return (
    <div className="cl-bascule" role="tablist" aria-label="Joueurs affichés" onKeyDown={clavier}>
      {liste.map(([cle, nom]) => <button key={cle} ref={(el) => { refs.current[cle] = el; }} type="button" role="tab" id={`cl-onglet-${cle}`} aria-controls="cl-liste" aria-selected={cle === actif} tabIndex={cle === actif ? 0 : -1} onClick={() => onChange(cle, true)}>{nom}</button>)}
    </div>
  );
};

// Pourquoi je ne suis pas dans la liste affichée.
const pourquoiAbsent = (cle, { joueur, national }) => {
  if (!joueur) return ["Autour de moi", "Connecte-toi pour voir les joueurs classés juste devant et juste derrière toi."];
  if (!national) return ["Tu n'es pas encore classé", "Termine un match classé cette saison : tu verras ici tes voisins de classement."];
  if (cle === "feu") return ["Tu n'es pas « En feu »", "Ce filtre garde les joueurs qui ont gagné des DRIX sur les 7 derniers jours."];
  if (cle === "chasseurs") return ["Les chasseurs sont derrière toi", "Ce filtre montre les joueurs moins bien classés que toi qui sont en train de monter : tu n'y es donc jamais."];
  return ["Tu n'es pas dans ce filtre", "Reviens au classement national pour voir ta place."];
};

const LISTE_VIDE = {
  amis: ["Aucun ami classé pour l'instant", "Tes amis apparaîtront ici dès leur premier match classé."],
  asso: ["Personne de ton association n'est encore classé", "Un seul match classé suffit pour ouvrir le classement."],
  bar: ["Personne de ton bar n'est encore classé", "Un seul match classé suffit pour ouvrir le classement."],
  feu: ["Personne n'a gagné de DRIX depuis 7 jours", "Le prochain match classé remplira cette liste."],
  chasseurs: ["Personne ne te rattrape", "Aucun joueur derrière toi n'est en train de monter en ce moment."],
  national: ["Le classement est ouvert", "Personne n'a encore joué de match classé cette saison. Le premier à jouer prendra la tête."],
};

const Saison = ({ tout, joueur, amis, setPage, ouvrir, filtre, setFiltre, recherche, setRecherche }) => {
  const id = joueur?.id || null;
  const [onglet, setOnglet] = useEtatEcran(PAGE, "onglet", null), [n, setN] = useEtatEcran(PAGE, "n", PAR_PAGE), [detail, setDetail] = useEtatEcran(PAGE, "detail", false);
  const [sansRang, setSansRang] = useEtatEcran(PAGE, "sansRang", false), [m, setM] = useEtatEcran(PAGE, "m", PAR_PAGE);
  const [ouvert, setOuvert] = useState(false), versMoi = useRef(false), reprendre = useReprise();
  const moiEnBase = useMemo(() => [...tout.classes, ...tout.autres].find((j) => j.id === id) || joueur, [tout, id, joueur]);
  const groupes = useMemo(() => Object.fromEntries(FILTRES.filter((f) => !manquePour(f.cle, joueur)).map((f) => [f.cle, perimetre(tout, f.cle, { moi: moiEnBase, amis: amis.valeur || [] })])), [tout, joueur, moiEnBase, amis.valeur]);
  const p = groupes[filtre] || groupes.national, liste = p.liste, feu = p.cle === "feu", nom = FILTRES.find((f) => f.cle === p.cle).nom;
  const national = groupes.national.liste.find((j) => j.id === id) || null, moi = liste.find((j) => j.id === id) || null;
  const q = recherche.trim(), trouves = useMemo(() => (q ? [...chercher(liste, q), ...chercher(p.autres, q)] : []), [liste, p, q]);
  const actif = onglet || (moi ? "autour" : "tous"), podium = !q && p.podium && liste.length > 0;
  const surPodium = podium ? new Set(liste.slice(0, 3).map((j) => j.id)) : new Set();
  const montres = q ? trouves : actif === "autour" ? autourDe(liste, id) : liste.filter((j) => !surPodium.has(j.id));
  const vus = montres.slice(0, actif === "autour" && !q ? montres.length : n);

  // Les photos : seulement celles des joueurs à l'écran.
  const ids = [...new Set([...surPodium, ...vus.map((j) => j.id)])].join(",");
  useEffect(() => { if (ids) connaitre({ ids: ids.split(",") }); }, [ids]);
  // « Autour de moi » touché : ma ligne au milieu de l'écran, et le clavier dessus.
  const centrer = () => {
    versMoi.current = false;
    const el = cibleDe(`liste:${id}`);
    el?.scrollIntoView({ block: "center", behavior: doux() }); el?.focus({ preventScroll: true });
  };
  useEffect(() => { if (versMoi.current) centrer(); });
  const choisirOnglet = (cle, aller) => {
    versMoi.current = aller && cle === "autour" && !!moi; setOnglet(cle);
    if (versMoi.current && actif === "autour") centrer();   // déjà sur cet onglet : rien ne sera redessiné
  };
  // Chaque filtre repart de son meilleur onglet : autour de moi si j'y suis, sinon tout le monde.
  const choisirFiltre = (cle) => { setFiltre(cle); setRecherche(""); setOnglet(null); setN(PAR_PAGE); reprendre("filtre"); };
  const plus = (l, dejaVus, prefixe, suite) => { reprendre(`${prefixe}:${l[dejaVus].id}`); suite(dejaVus + PAR_PAGE); };
  const effectifs = Object.fromEntries(Object.entries(groupes).filter(([cle]) => cle !== "amis" || amis.etat === "ok").map(([cle, g]) => [cle, g.liste.length]));
  const amisIndisponibles = p.cle === "amis" && amis.etat !== "ok";
  const [titreAbsent, texteAbsent] = pourquoiAbsent(p.cle, { joueur, national });
  const toutVoir = <button type="button" className="rf-bouton contour petit" onClick={() => choisirFiltre("national")}>Voir le classement national</button>;

  return (
    <div className="cl-saison">
      <div className="cl-zone-carte"><MaCarte joueur={moiEnBase} moi={amisIndisponibles ? null : moi} national={national} total={liste.length} totalNational={groupes.national.liste.length} feu={feu} finie={tout.finie}
        voisins={moi && !feu && !amisIndisponibles ? liste : groupes.national.liste} detail={detail} onDetail={setDetail} setPage={setPage}/></div>
      {podium && !amisIndisponibles && <div className="cl-zone-podium"><Podium liste={liste} moiId={id} feu={feu} onOuvrir={ouvrir}/></div>}
      <div className="cl-zone-liste pf-col">
        <div className="cl-barre">
          {q ? <p className="cl-actif-texte">Recherche : <b>« {q} »</b></p> : <Bascule actif={actif} onChange={choisirOnglet}/>}
          <button type="button" className="cl-filtre" data-cible="filtre" aria-haspopup="dialog" aria-label={`Filtrer ou chercher un joueur. Affiché : ${nom}`} onClick={() => setOuvert(true)}><Filter size={24} aria-hidden="true"/>{(p.cle !== "national" || q) && <span className="cl-filtre-point" aria-hidden="true"/>}</button>
        </div>
        {(p.cle !== "national" || q) && (
          <div className="cl-actif"><p>{q ? `${compte(trouves.length, "résultat")} · ` : "Filtre : "}<b>{nom}</b>{feu && !q && " (sur 7 jours)"}</p>
            <button type="button" className="pf-lien" onClick={() => { if (q) { setRecherche(""); reprendre("filtre"); } else choisirFiltre("national"); }}><X size={18} aria-hidden="true"/>{q ? "Effacer" : "Tout voir"}</button></div>
        )}
        {!q && national && !moi && actif === "tous" && liste.length > 0 && !amisIndisponibles && <p className="pf-leg">{texteAbsent}</p>}
        <div id="cl-liste" className="pf-col" {...(q ? { role: "region", "aria-label": "Résultats de la recherche" } : { role: "tabpanel", "aria-labelledby": `cl-onglet-${actif}` })}>
          {amisIndisponibles ? (amis.etat === "charge" ? <p className="pf-leg" role="status">Chargement de tes amis…</p> : <Panne texte="Impossible de charger tes amis." onReessayer={amis.relire}/>)
            : q ? (trouves.length ? null : <Vide titre={`Aucun joueur pour « ${q} »`} texte={p.cle === "national" ? "Vérifie le pseudo : il suffit d'en taper une partie." : `La recherche porte sur le filtre « ${nom} ».`}>{p.cle !== "national" && <button type="button" className="rf-bouton contour petit" onClick={() => { setFiltre("national"); setN(PAR_PAGE); reprendre("filtre"); }}>Chercher dans toute la France</button>}</Vide>)
            : !liste.length ? <Vide titre={LISTE_VIDE[p.cle][0]} texte={LISTE_VIDE[p.cle][1]}>{p.cle !== "national" && toutVoir}</Vide>
            : actif === "autour" && !moi ? <Vide titre={titreAbsent} texte={texteAbsent}>{national && toutVoir}</Vide>
            : !montres.length && <p className="pf-leg cl-fin">{liste.length > 1 ? "Tout le monde est sur le podium." : "Personne d'autre n'est classé ici pour l'instant."}</p>}
          {vus.length > 0 && !amisIndisponibles && <ol className="cl-liste">{vus.map((j) => <Ligne key={j.id} j={j} moi={j.id === id} feu={feu && !!j.rang} cible={`liste:${j.id}`} onOuvrir={ouvrir}/>)}</ol>}
          {!amisIndisponibles && <VoirPlus reste={montres.length - vus.length} onClick={() => plus(montres, n, "liste", setN)}/>}
          {!q && !amisIndisponibles && actif === "tous" && p.autres.length > 0 && (
            <div className="pf-carte pf-carte-depli"><Deplier titre={`${joueursEcrits(p.autres.length)} pas encore ${p.autres.length > 1 ? "classés" : "classé"}`} ouvert={sansRang} onBascule={setSansRang}>
              {sansRang && (<><p className="pf-leg">Aucun match classé terminé cette saison.</p>
                <ul className="cl-noms">{p.autres.slice(0, m).map((j) => <li key={j.id}><button type="button" data-cible={`autre:${j.id}`} onClick={() => ouvrir(j.id, `autre:${j.id}`)}>{j.pseudo}{j.id === id && <span className="cl-etiquette">Moi</span>}</button></li>)}</ul>
                <VoirPlus reste={p.autres.length - m} onClick={() => plus(p.autres, m, "autre", setM)}/></>)}
            </Deplier></div>
          )}
        </div>
      </div>
      {ouvert && <Filtre joueur={joueur} filtre={p.cle} onFiltre={choisirFiltre} recherche={recherche} onRecherche={(t) => { setRecherche(t); setN(PAR_PAGE); }} combien={trouves.length} effectifs={effectifs} setPage={setPage} onFermer={() => setOuvert(false)}/>}
    </div>
  );
};

export const Classement = ({ joueur, associations = [], setPage, onAide }) => {
  const id = joueur?.id || null, titre = useRef(null);
  const [vue, setVue] = useEtatEcran(PAGE, "vue", "saison"), [filtreVoulu, setFiltre] = useEtatEcran(PAGE, "filtre", "national"), [recherche, setRecherche] = useEtatEcran(PAGE, "recherche", "");
  const lecture = useLecture(cleDe(joueur, "tous", "classement"), lireClassement), amis = useLecture(cleDe(joueur, id, "amis-du-classement"), () => lireAmis(id), !!id);
  useEffect(() => { if (joueur) seConnaitre(joueur); }, [joueur]);   // une photo changée se voit tout de suite
  const tout = lecture.valeur, filtre = manquePour(filtreVoulu, joueur) ? "national" : filtreVoulu;

  // De retour d'une fiche : le clavier et le lecteur d'écran reprennent sur le même joueur. La
  // position dans la page, elle, est remise par App.jsx.
  const revenu = useRef(etatGarde(PAGE, "cible"));
  const ouvrir = (qui, cible) => { garderEtat(PAGE, "cible", cible); setPage(`profil-joueur-${qui}`); };
  useEffect(() => {
    const el = tout && cibleDe(revenu.current);
    if (!el) return;
    revenu.current = null; garderEtat(PAGE, "cible", null); el.focus({ preventScroll: true });
  });

  // Mise à jour discrète : quand on revient sur l'appli, et toutes les deux minutes. La liste garde sa
  // place et le clavier ne bouge pas : chaque ligne est suivie par l'identifiant du joueur.
  const relire = useRef(null);
  useEffect(() => { relire.current = lecture.relire; });
  const luA = useRef(0);
  useEffect(() => { luA.current = tout?.luA || 0; }, [tout]);
  useEffect(() => {
    const voir = () => { if (document.visibilityState === "visible" && Date.now() - luA.current > RELIRE - 5000) relire.current?.(); };
    const t = setInterval(voir, RELIRE);
    document.addEventListener("visibilitychange", voir);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", voir); };
  }, []);

  const changerVue = (cle) => { setVue(cle); window.scrollTo(0, 0); titre.current?.focus({ preventScroll: true }); };
  const nombreAffiche = useMemo(() => {
    if (!tout || vue !== "saison") return null;
    const moi = [...tout.classes, ...tout.autres].find((j) => j.id === id) || joueur, p = perimetre(tout, filtre, { moi, amis: amis.valeur || [] });
    if (filtre === "amis" && amis.etat !== "ok") return null;
    const q = recherche.trim();
    return q ? compte(chercher(p.liste, q).length + chercher(p.autres, q).length, "résultat") : joueursEcrits(p.liste.length);
  }, [tout, vue, filtre, recherche, joueur, id, amis.valeur, amis.etat]);
  const drix = tout && [...tout.classes, ...tout.autres].find((j) => j.id === id)?.drix;

  return (
    <div className="rf pf cl">
      <header className="cl-titre">
        <span className="cl-titre-ligne"><Branche/><h1 ref={titre} tabIndex={-1}>Classement DRIX</h1><Branche droite/></span>
        <button type="button" className="rf-icone cl-aide" aria-label="Comment marche le classement ?" aria-haspopup="dialog" onClick={onAide}><CircleHelp size={24} aria-hidden="true"/></button>
        <p role={recherche.trim() ? undefined : "status"}>{tout && <>Saison {libelleSaison(tout.saison)}{tout.finie && " terminée"}{nombreAffiche && <> · {FILTRES.find((f) => f.cle === filtre).nom} · {nombreAffiche}</>}</>}</p>
      </header>
      {vue !== "saison" && <Vues vue={vue} onVue={changerVue}/>}
      {tout?.finie && vue === "saison" && <div className="rf-carte rf-message" role="note"><span>La saison {libelleSaison(tout.saison)} est terminée : voici son classement final. La nouvelle saison s'ouvrira avec la remise à 1 000 DRIX.</span></div>}
      {lecture.etat === "charge" ? (vue === "saison" ? <Silhouettes/> : vue === "fame" ? <Attente hauteurs={[110, 330, 180]} texte="Chargement du Hall of Fame…"/> : null) : lecture.etat === "erreur" ? <Panne texte="Impossible de charger le classement. Vérifie ta connexion." onReessayer={lecture.relire}/> : <Perime lecture={lecture}/>}
      {tout && vue === "saison" && <Saison tout={tout} joueur={joueur} amis={amis} setPage={setPage} ouvrir={ouvrir} filtre={filtre} setFiltre={setFiltre} recherche={recherche} setRecherche={setRecherche}/>}
      {tout && vue === "fame" && <HallOfFame tout={tout} joueur={joueur} onOuvrir={ouvrir}/>}
      {vue === "evolution" && <Evolution joueur={joueur} drix={drix ?? joueur?.drix ?? 1000}/>}
      {vue === "historique" && <Historique joueur={joueur} associations={associations} onOuvrir={ouvrir}/>}
      {vue === "saison" && <Vues vue={vue} onVue={changerVue}/>}
    </div>
  );
};
