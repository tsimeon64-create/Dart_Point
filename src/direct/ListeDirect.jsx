// ── TROUVER UN MATCH : la liste, une carte, et la bande du fil Amis ────────────
// Tout vient de useDirects (une seule relecture partagée) et d'etatDuMatch : la carte dit la même
// chose que l'écran du match. Aucune demande de score par carte.
import { Fragment, useEffect, useRef, useState } from "react";
import { Bot } from "lucide-react";
import { connaitre, useJoueur } from "../comptoir/annuaire.js";
import { Blason } from "../classement/Blason";
import { Attente, Panne, Segments, Vide } from "../profil/Composants";
import { VIDE, compte, nombre } from "../profil/formats.js";
import { pageJoueur } from "../profil/liens.js";
import { useEtatEcran } from "../profil/memoire.js";
import { initiales } from "../refonte/Avatar";
import { demanderConnexion } from "../refonte/destination.js";
import { etatDuMatch } from "./etat.js";
import { dernierVu, lireInscrits } from "./lectures.js";
import { dureeEcrite, filtrer, libelleFormat, trier } from "./selection.js";
import { useDirects } from "./useDirects.js";
import "./liste.css";

const MODES = [["tous", "Tous"], ["501", "501"], ["301", "301"], ["Cricket", "Cricket"]];
const TRIS = [["recent", "Plus récent"], ["serre", "Plus serré"], ["drix", "Plus haut niveau"]];
const TYPES = { drix: "DRIX", amical: "Amical", rivalite: "Rivalité" };

const EnDirect = ({ fini = false }) => <span className="ld-direct">{!fini && <i className="ld-point" aria-hidden="true"/>}{fini ? "Terminé" : "En direct"}</span>;
// Le bot joue à la place d'un ami : montrer la photo de cet ami ferait croire qu'il est là.
const Visage = ({ nom, id, bot }) => {
  const photo = useJoueur(id ?? "-")?.photo;
  return <span className="ld-visage" aria-hidden="true">{bot ? <Bot size={24}/> : photo ? <img src={photo} alt="" decoding="async"/> : initiales(nom)}</span>;
};

// Dans un tournoi, la session porte des INSCRIPTIONS : on cherche le compte de chacun (photo, profil).
const useComptes = ({ joueur1_id: a, joueur2_id: b }, tournoi) => {
  const [comptes, setComptes] = useState({});
  useEffect(() => {
    let ok = true;
    if (tournoi) lireInscrits([a, b]).then((c) => { if (ok) { setComptes(c); connaitre({ ids: Object.values(c) }); } }).catch(() => {});
    else connaitre({ ids: [a, b] });
    return () => { ok = false; };
  }, [a, b, tournoi]);
  return (id) => (tournoi ? comptes[id] ?? null : id);
};

const Camp = ({ match, i, id, setPage }) => {
  const j = match.joueurs[i], bot = match.bot === i, { moyenne, s180 } = j.stats, visage = <Visage nom={j.pseudo} id={id} bot={bot}/>;
  const plus = [!bot && j.drix !== null && <><Blason drix={j.drix} size={18} nomme style={{ verticalAlign: "-4px", marginRight: 4 }}/>{nombre(j.drix)} DRIX</>, moyenne !== null && `moy.\u00a0${nombre(moyenne, 1)}`, s180 > 0 && `${s180} × 180`].filter(Boolean);
  return (
    <li className={`ld-camp c${i + 1}`}>
      {id && !bot ? <button type="button" className="ld-avatar" aria-label={`Profil de ${j.pseudo}`} onClick={() => setPage(pageJoueur(id))}>{visage}</button> : <span className="ld-avatar">{visage}</span>}
      <div className="ld-qui"><b>{j.pseudo}</b>{bot && <> <span className="ld-etiquette">Bot</span></>}
        {match.auTour === i && <span className="ld-cible">À la cible</span>}{plus.length > 0 && <small>{plus.map((x, k) => <Fragment key={k}>{k > 0 && " · "}{x}</Fragment>)}</small>}</div>
      <dl className="ld-chiffres">
        <div className="ld-manches"><dt>Manches</dt><dd>{nombre(j.manches)}</dd></div>
        {match.depart !== null && <div><dt>Reste</dt><dd>{j.reste === null ? VIDE : nombre(j.reste)}</dd></div>}
      </dl>
    </li>
  );
};

// `tournoi` : session d'un tournoi entre potes (ses joueurs sont des inscriptions, sans vrai DRIX).
export const CarteDirect = ({ session, setPage, tournoi = false }) => {
  const maintenant = Date.now(), match = etatDuMatch({ session, volees: session.volees ?? null, rencontre: tournoi ? {} : null, maintenant }), compteDe = useComptes(session, tournoi);
  const [a, b] = match.joueurs, fini = match.etape === "fini", type = TYPES[session.type_duel];
  const action = fini ? "Voir le résultat" : dernierVu() === session.id ? "Reprendre le direct" : "Regarder";
  return (
    <article className="pf-carte ld-carte" aria-label={`${a.pseudo} contre ${b.pseudo}`}>
      <div className="ld-haut"><EnDirect fini={fini}/><span className="ld-depuis">{!fini && dureeEcrite(session.debut, maintenant)}</span>
        {session.en_ligne && <span className="ld-etiquette">En ligne</span>}{type && <span className={session.type_duel === "rivalite" ? "pf-etiquette" : "ld-etiquette"}>{type}</span>}</div>
      {!fini && match.format.manches !== 1 && <h3 className="ld-titre">{match.manche.texte}</h3>}
      <p className="ld-format">{libelleFormat(session)}</p>
      <ul className="ld-camps">{[0, 1].map((i) => <Camp key={i} match={match} i={i} id={compteDe(session[`joueur${i + 1}_id`])} setPage={setPage}/>)}</ul>
      <button type="button" className="rf-bouton plein ld-regarder" aria-label={`${action} : ${a.pseudo} contre ${b.pseudo}`} onClick={() => setPage(`direct-${session.id}`)}>{action}</button>
    </article>
  );
};

const heure = (t) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const PasDeMatch = ({ amis, setPage }) => (
  <Vide titre="Aucun match en direct" texte={amis ? "Les matchs de tes amis apparaissent ici dès qu'ils lancent le scoreur." : "Ajoute des joueurs que tu connais : tu verras leurs matchs ici, dès qu'ils lancent le scoreur."}>
    {amis ? <button type="button" className="rf-bouton contour plein" onClick={() => setPage("communaute")}>Voir les derniers résultats</button>
      : <button type="button" className="rf-bouton plein" onClick={() => setPage("joueurs")}>Découvrir des joueurs</button>}
  </Vide>
);

export const ListeDirect = ({ joueur, setPage, page }) => {
  const { etat, matchs, amis, relu, relire } = useDirects(joueur), titre = useRef(null);
  const [mode, setMode] = useEtatEcran(page, "mode", "tous"), [tri, setTri] = useEtatEcran(page, "tri", "recent");
  if (etat === "visiteur") return <Vide titre="Les matchs de tes amis, en direct" texte="Connecte-toi pour voir qui joue en ce moment."><button type="button" className="rf-bouton plein" onClick={() => demanderConnexion(page)}>Se connecter</button></Vide>;
  if (etat === "charge") return <Attente hauteurs={[44, 270, 270]} texte="Recherche des matchs en direct…"/>;

  const n = matchs.length, liste = trier(filtrer(matchs, mode), tri), panne = etat === "erreur", coupe = panne && globalThis.navigator?.onLine === false;
  // Une panne n'est jamais présentée comme « aucun match » : la dernière liste connue reste, avec son heure.
  if (panne && !n) return <Panne texte={coupe ? "Tu es hors connexion : impossible de savoir qui joue." : "Les matchs en direct n'ont pas pu être lus."} onReessayer={relire}/>;
  if (!n) return <PasDeMatch amis={amis.size} setPage={setPage}/>;
  return (
    <div className="ld-liste">
      {panne && <Panne texte={`${coupe ? "Tu es hors connexion." : "Mise à jour impossible."} Matchs vus à ${heure(relu)}.`} onReessayer={relire}/>}
      <div className="pf-entre">
        <h2 className="pf-h2" ref={titre} tabIndex={-1}>{compte(n, "match")} en direct</h2>
        {n > 1 && <label className="ld-tri">Trier <select className="pf-saisie" value={tri} onChange={(e) => setTri(e.target.value)}>{TRIS.map(([cle, nom]) => <option key={cle} value={cle}>{nom}</option>)}</select></label>}
      </div>
      <Segments nom="Choisir le jeu" liste={MODES} actif={mode} onChange={setMode}/>
      {liste.length > 0 && liste.length < n && <p className="pf-leg">{compte(liste.length, "match")} en {mode} sur {n}.</p>}
      {liste.map((s) => <CarteDirect key={s.id} session={s} setPage={setPage}/>)}
      {!liste.length && (
        <Vide titre={`Aucun match de ${mode} en direct`} texte={mode === "Cricket" ? "Les parties de Cricket ne sont pas encore transmises en direct." : null}>
          {/* Le bouton disparaît en même temps que ce message : le clavier repart du titre. */}
          <button type="button" className="rf-bouton plein" onClick={() => { setMode("tous"); titre.current?.focus({ preventScroll: true }); }}>{n > 1 ? `Voir les ${n} matchs disponibles` : "Voir le match disponible"}</button>
        </Vide>)}
    </div>
  );
};

// Dans le fil Amis : le match le plus récent, sur une ligne. Rien du tout si personne ne joue.
export const BandeDirect = ({ joueur, setPage }) => {
  const { etat, matchs, relu } = useDirects(joueur), n = matchs.length;
  if (!n) return null;
  const [s] = matchs, match = etatDuMatch({ session: s, volees: s.volees ?? null, maintenant: Date.now() }), [a, b] = match.joueurs, fini = match.etape === "fini", action = fini ? "Voir le résultat" : "Regarder";
  return (
    <section className="pf-carte ld-bande" aria-label="Matchs en direct">
      <div className="ld-bande-haut">{etat === "erreur" ? <span className="ld-depuis">Vu à {heure(relu)}</span> : <EnDirect fini={fini}/>}{n > 1 && <button type="button" className="pf-lien" onClick={() => setPage("communaute-direct")}>Voir les {n} matchs</button>}</div>
      <div className="ld-bande-corps">
        <div className="ld-bande-match">
          <p className="ld-affiche">
            <Visage nom={a.pseudo} id={s.joueur1_id} bot={match.bot === 0}/><b>{a.pseudo}</b>
            <span className="ld-score"><span aria-hidden="true">{a.manches} : {b.manches}</span><span className="rf-cache">{compte(a.manches, "manche")} à {b.manches}</span></span>
            <b>{b.pseudo}</b><Visage nom={b.pseudo} id={s.joueur2_id} bot={match.bot === 1}/>
          </p>
          <p className="ld-bande-manche">{[s.mode, !fini && match.manche.texte, match.bot !== null && "Contre un bot"].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="ld-bande-action"><button type="button" className="rf-bouton petit" aria-label={`${action} : ${a.pseudo} contre ${b.pseudo}`} onClick={() => setPage(`direct-${s.id}`)}>{action}</button></div>
      </div>
    </section>
  );
};
