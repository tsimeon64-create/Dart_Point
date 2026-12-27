// ── « PRÉPARER LE DUEL » : les réglages d'un match contre un joueur ────────────
// Le même écran pour créer un duel, changer les réglages d'un match pas encore commencé et prendre
// une revanche. Rien ne part avant le grand bouton.
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, BarChart3, ChevronDown, Flag, Swords, Target, Users, Wifi } from "lucide-react";
import { sb } from "../base.js";
import { Blason } from "../classement/Blason";
import { gradeDe } from "../classement/grades.js";
import { Flechettes } from "../refonte/Icones";
import { Illustration } from "../refonte/Illustration";
import { useEnvoi, useVivant } from "../profil/Composants";
import { cleDe, lireDuelsCommuns, lireRang, useLecture } from "../profil/donnees.js";
import { defisEnCours, faceAFace, texteRang } from "../profil/statsJoueur.js";
import { compte, delai, nombre, signe } from "../profil/formats.js";
import { inscrireFenetre, oublierDefiCricket } from "../profil/memoire.js";
import { JoueurRond, Plaque } from "./JoueurRond";
import { MatchOuvert } from "./MatchOuvert";
import { placeDe } from "./places.js";
import { MANCHES, MODES, NOM_TYPE, effets, enjeux, faceEcrite, formatEcrit } from "./preparer.js";
import { creerDuel, dejaOuvert, modifierDuel, motif } from "./creerDuel.js";
import "./preparer.css";

const ACTIONS = {
  creer: { titre: "Préparer le duel", occupe: "Création…", echec: "Le match n'a pas pu être créé. Vérifie ta connexion et réessaie." },
  modifier: { titre: "Modifier les réglages", bouton: "Enregistrer les réglages", occupe: "Enregistrement…", echec: "Les réglages n'ont pas pu être enregistrés. Vérifie ta connexion et réessaie." },
  revanche: { titre: "La revanche", bouton: "Lancer la revanche", occupe: "Création…", echec: "La revanche n'a pas pu être créée. Vérifie ta connexion et réessaie." },
};
const LANCER = { drix: "Lancer le duel classé", amical: "Lancer le duel amical", rivalite: "Lancer la rivalité" };
const lireDrixDes = async (ids) => Object.fromEntries((await sb(`joueurs?id=in.(${ids.join(",")})&select=id,drix`)).map((j) => [j.id, Number(j.drix) || 1000]));

// Le laurier de la maquette, dessiné une fois et retourné pour l'autre côté.
const Laurier = ({ droite = false }) => (
  <svg width="20" height="38" viewBox="0 0 20 38" aria-hidden="true" focusable="false" style={droite ? { transform: "scaleX(-1)" } : undefined}>
    <path d="M7 2C2 13 4 27 18 36" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
    {[[5, 9, -18], [4.4, 17, -34], [7, 25, -52], [12, 31.5, -70]].map(([x, y, a]) => <g key={y} transform={`translate(${x} ${y}) rotate(${a})`} fill="currentColor"><path d="M0 0C-4-1.500-5-5-3.500-8.500 0-6 1-3 0 0Z"/><path d="M1 0C.500-4 3-6.500 6.500-7 7-3 4.500-.500 1 0Z"/></g>)}
  </svg>
);
const Cote = ({ joueur, place, attente, onVoirProfil }) => {
  const grade = joueur.drix == null ? null : gradeDe(joueur.drix);
  const visage = <><JoueurRond joueur={joueur} place={place}/><Plaque nom={joueur.pseudo} place={place}/></>;
  return (
    <div className="pr-cote">
      {onVoirProfil ? <button type="button" className="pr-visage" onClick={onVoirProfil}>{visage}<span className="rf-cache">, voir sa fiche</span></button> : <div className="pr-visage">{visage}</div>}
      {grade ? <><p className="pr-drix"><Laurier/><span><strong>{nombre(joueur.drix)}</strong> DRIX</span><Laurier droite/></p><p className="pr-grade"><Blason grade={grade} size={22}/>{grade.titre}</p></>
        : <p className="pr-grade">{attente ? "DRIX…" : "DRIX illisible"}</p>}
    </div>
  );
};
const Choix = ({ nom, liste, actif, onChange }) => (
  <div className="pr-choix du-cadre" role="group" aria-label={nom}>
    {liste.map(([cle, titre, I]) => <button key={cle} type="button" aria-pressed={cle === actif} onClick={() => onChange(cle)}>{I && <I size={20} aria-hidden="true"/>}{titre}</button>)}
  </div>
);

const Enjeux = ({ e, attente, lignes }) => (
  <div className="pr-enjeux du-cadre bois">
    {e.inconnu ? (<><p className="du-titre">Enjeux DRIX</p>
      <p className="pr-note" role="status">{attente ? "Calcul en cours…" : "Enjeu indisponible : vos DRIX n'ont pas pu être lus. Le match compte quand même, avec vos vrais DRIX à la fin."}</p></>) : (
      <table>
        <caption><span className="du-titre">Enjeux DRIX</span></caption>
        <thead><tr><td/><th scope="col">Victoire</th><th scope="col">Défaite</th></tr></thead>
        <tbody>{lignes.map(([j, place, x]) => (
          <tr key={place}><th scope="row"><Plaque nom={j.pseudo} place={place}/></th><td className={x.gain ? "plus" : undefined}>{signe(x.gain)}</td><td className={x.perte ? "moins" : undefined}>{signe(-x.perte)}</td></tr>
        ))}</tbody>
      </table>
    )}
  </div>
);

const FaceAFace = ({ lecture, moi, adversaire, onVoirProfil }) => {
  const [ouvert, setOuvert] = useState(false), rang = useLecture(cleDe(moi, adversaire.id, "rang"), () => lireRang(adversaire.id), ouvert);
  const icone = <BarChart3 size={24} strokeWidth={2.6} aria-hidden="true" className="violet"/>;
  if (lecture.etat === "charge") return <p className="pr-ligne du-cadre">{icone}<span>Face-à-face…</span></p>;
  if (lecture.etat === "erreur") return <div className="pr-ligne du-cadre">{icone}<span>Face-à-face indisponible</span><button type="button" className="pf-lien" onClick={lecture.relire}>Réessayer</button></div>;
  const face = faceAFace(lecture.valeur, moi.id, adversaire.id), der = face.vues[0];
  return (
    <details className="pr-face du-cadre" onToggle={(e) => setOuvert(e.currentTarget.open)}>
      <summary className="pr-ligne">{icone}<span>Face-à-face · {face.matchs ? compte(face.matchs, "match") : "premier duel"}</span><ChevronDown size={22} aria-hidden="true"/></summary>
      <div className="pr-face-suite">
        <p><b>{faceEcrite(face, moi, adversaire)}</b></p>
        {der && <p className="pf-leg">Dernier match : {der.gagne ? "gagné" : "perdu"} {nombre(der.moi)} à {nombre(der.lui)}{der.date ? `, ${delai(der.date)}` : ""}</p>}
        {rang.valeur && <p className="pf-leg">{adversaire.pseudo} au classement : {texteRang(rang.valeur).toLowerCase()}</p>}
        {onVoirProfil && <button type="button" className="rf-bouton contour petit" onClick={onVoirProfil}>Voir la fiche de {adversaire.pseudo}</button>}
      </div>
    </details>
  );
};

// L'heure d'une création dont la réponse s'est perdue, par paire de joueurs : fermer puis rouvrir le panneau de
// revanche doit retrouver ce duel, pas en ouvrir un second. Au-delà de dix minutes, c'est une autre envie de jouer.
const essais = {}, OUBLI = 600000;
// `duel` : seulement avec action="modifier". `onEnLigne` : proposé si les joueurs ne sont pas au même endroit.
export const ReglagesDuel = ({ action = "creer", moi, adversaire, initial, duel = null, rivalite = false, onPret, onFermer, onVoirProfil = null, onEnLigne = null }) => {
  const enRivalite = rivalite || initial?.type === "rivalite", textes = ACTIONS[action], panneau = action !== "creer";
  const [f, setF] = useState(() => ({ mode: "501", manches: 1, type: "drix", ...initial, ...(enRivalite && { type: "rivalite" }) }));
  const [enCours, envoyer] = useEnvoi(), [erreur, setErreur] = useState(null), [quandMeme, setQuandMeme] = useState(false);
  const vivant = useVivant(), ouvertA = useRef(0), titre = useRef(null), fermer = useRef(onFermer);
  const [venu] = useState(() => document.activeElement);   // le bouton touché, retenu avant que l'écran du dessous se fige
  const communs = useLecture(cleDe(moi, adversaire.id, "communs"), () => lireDuelsCommuns(moi.id, adversaire.id));
  // Après un match, les DRIX reçus datent d'AVANT ce match : on les relit pour la revanche.
  const duo = useLecture(cleDe(moi, adversaire.id, "drix-duo"), () => lireDrixDes([moi.id, adversaire.id]), action === "revanche");
  const attente = action === "revanche" && duo.etat !== "erreur" && !duo.frais && !duo.ancien, aJour = (j) => (action === "revanche" ? { ...j, drix: duo.frais ? duo.valeur[j.id] ?? null : null } : j);
  const M = aJour(moi), A = aJour(adversaire);
  // Celui qui lance est à droite. En modifiant un match que l'AUTRE a lancé, je garde ma place du match : à gauche.
  const maPlace = action === "modifier" && duel ? placeDe(duel, String(duel.defie_id) === String(moi.id) ? 1 : 0) : 1;

  useEffect(() => { fermer.current = () => { if (!enCours) onFermer?.(); }; });
  useEffect(() => { ouvertA.current = performance.now(); }, []);
  // Posé à la place ou au-dessus du match : le clavier y entre, « Retour » et Échap le referment.
  useEffect(() => {
    if (!panneau) return undefined;
    titre.current?.focus({ preventScroll: true });
    const touche = (e) => { if (e.key === "Escape" && !document.querySelector("[role=alertdialog]")) { e.preventDefault(); fermer.current(); } };
    const sortir = inscrireFenetre(() => fermer.current());
    document.addEventListener("keydown", touche);
    // Le clavier retrouve le bouton d'où il venait. Les réglages, eux, remplacent l'écran : ce bouton n'existe plus.
    return () => { sortir(); document.removeEventListener("keydown", touche); requestAnimationFrame(() => { if (venu?.isConnected && document.activeElement === document.body) venu.focus({ preventScroll: true }); }); };
  }, [panneau, venu]);

  const lancer = () => {
    if (performance.now() - ouvertA.current < 400) return;   // le deuxième coup d'un double appui sur l'écran d'avant
    envoyer(async () => {
      setErreur(null);
      try {
        if (action === "creer" && !quandMeme && await dejaOuvert(moi.id, adversaire.id)) { communs.relire(); return; }
        const cle = `${moi.id}|${adversaire.id}`, depuis = Date.now() - essais[cle] < OUBLI ? essais[cle] : null;
        if (action !== "modifier") essais[cle] = depuis ?? Date.now();
        const r = await (action === "modifier" ? modifierDuel({ duel, ...f }) : creerDuel({ moi, adversaire, depuis, ...f }));
        if (action !== "modifier") delete essais[cle];
        if (!panneau || !vivant.current) window.dpToast?.(vivant.current ? `Match créé contre ${adversaire.pseudo}` : `Match créé contre ${adversaire.pseudo} : retrouve-le dans Rivalité`, "success");
        // Parti ailleurs pendant la création : le prochain Cricket ouvert depuis les jeux ne doit pas repartir sur ce duel.
        if (vivant.current) onPret(r); else oublierDefiCricket(r.duel.id);
      } catch (e) { setErreur(motif(e, textes.echec)); }
    });
  };

  const e = enjeux({ ...f, moi: M, adversaire: A }), note = effets(f), cricket = f.mode === "Cricket";
  const ouverts = action === "creer" && !quandMeme && communs.frais ? defisEnCours(communs.valeur, moi.id, adversaire.id) : [];
  return (
    <div className={`rf pr${panneau ? " pr-panneau" : ""}`}>
      <div className="pr-haut">
        {panneau && <button type="button" className="rf-icone" aria-label="Retour" disabled={enCours} onClick={onFermer}><ArrowLeft size={26} strokeWidth={1.8} aria-hidden="true"/></button>}
        <h1 className="du-titre" ref={titre} tabIndex={-1}>{textes.titre}</h1>
      </div>
      <div className="pr-duel">
        {maPlace === 0 && <Cote joueur={M} place={0} attente={attente}/>}
        <Cote joueur={A} place={1 - maPlace} attente={attente} onVoirProfil={onVoirProfil}/>
        <Illustration nom="choc" className="pr-choc" sizes="140px" prioritaire/>
        {maPlace === 1 && <Cote joueur={M} place={1} attente={attente}/>}
      </div>
      {ouverts.length ? (
        <div className="pr-pile">
          {ouverts.slice(0, 3).map((d) => <MatchOuvert key={d.id} duel={d} setPage={(page) => onPret({ duel: d, page })} onFini={communs.relire}/>)}
          {/* Une seule rivalité par semaine : tant qu'elle est ouverte, on n'en crée pas une deuxième. */}
          {!(enRivalite && ouverts.some((d) => d.type === "rivalite")) && <button type="button" className="du-contour" onClick={() => setQuandMeme(true)}>Préparer un autre duel quand même</button>}
        </div>
      ) : (<>
        <div className="pr-pile pr-reglages">
          {enRivalite ? <p className="pr-ligne du-cadre violet"><Swords size={24} aria-hidden="true" className="violet"/><span>Rivalité de la semaine</span></p>
            : <Choix nom="Type de match" liste={[["drix", "Classé", BarChart3], ["amical", "Amical", Users]]} actif={f.type} onChange={(type) => setF({ ...f, type })}/>}
          <Choix nom="Jeu" liste={MODES.map((m) => [m, m])} actif={f.mode} onChange={(mode) => setF({ ...f, mode })}/>
          {cricket ? <p className="pr-ligne du-cadre"><Flag size={24} aria-hidden="true"/><span>Legs et sets : à l'écran suivant</span></p> : (<>
            <label className="pr-ligne pr-select du-cadre"><Flag size={24} aria-hidden="true"/>
              <select aria-label="Manches à gagner" value={f.manches} onChange={(x) => setF({ ...f, manches: Number(x.target.value) })}>{MANCHES.map((n) => <option key={n} value={n}>Premier à {compte(n, "manche")}</option>)}</select>
              <ChevronDown size={22} aria-hidden="true"/></label>
            <p className="pr-ligne du-cadre"><Target size={24} aria-hidden="true"/><span>Sortie en double</span></p>
          </>)}
          {e && <Enjeux e={e} attente={attente} lignes={[[A, 1 - maPlace, e.lui], [M, maPlace, e.moi]].sort((a, b) => a[1] - b[1])}/>}
          {note && <p className="pr-note">{note}</p>}
          <FaceAFace lecture={communs} moi={moi} adversaire={adversaire} onVoirProfil={onVoirProfil}/>
          {onEnLigne && <button type="button" className="pf-lien pr-enligne" onClick={onEnLigne}><Wifi size={20} aria-hidden="true"/>À distance ? Jouer en ligne</button>}
        </div>
        <div className="pr-bas">
          {erreur ? <p className="pf-erreur" role="alert">{erreur}</p> : (
            <p className="pr-recap"><b>{formatEcrit(f.mode, f.manches)} · {NOM_TYPE[f.type]}</b>
              {e && !e.inconnu && <span>Pour toi : {signe(e.moi.gain)} si tu gagnes, {signe(-e.moi.perte)} si tu perds</span>}
              <span>{action === "modifier" ? "Rien n'est encore joué : le match repart avec ces réglages." : "Créé et lancé sur ce téléphone, adversaire non prévenu."}</span></p>
          )}
          <button type="button" className="du-action" disabled={enCours} onClick={lancer}>{!enCours && <Flechettes size={30}/>}{enCours ? textes.occupe : textes.bouton || LANCER[f.type]}</button>
        </div>
      </>)}
    </div>
  );
};
