// ── J'AIME, COMMENTER, LIRE LA DISCUSSION ──────────────────────────────────────
// Au repos, une carte ne montre que deux compteurs. La discussion s'ouvre dans une fenêtre, et le
// focus revient au bouton touché quand on la ferme.
import { useEffect, useRef, useState } from "react";
import { Heart, MessageCircle, SendHorizontal, Trash2 } from "lucide-react";
import { estSessionExpiree } from "../base.js";
import { confirmer } from "../uiConfirm.jsx";
import { Fenetre, useVivant } from "../profil/Composants";
import { compte, nombre } from "../profil/formats.js";
import { useMagasin } from "./magasin.js";
import { garderBrouillon, lireBrouillon, oublierBrouillon } from "./brouillons.js";
import { useHauteur } from "./champ.js";
import { useFil } from "./contexte.js";
import { useEnvoiGarde } from "./envois.js";
import { estFabriquee } from "./fil.js";
import { Nom, Portrait, Quand } from "./Joueur";
import { reactionDe } from "./avis.js";
import { estComptoir } from "./route.js";
import { verifierSession } from "./session.js";

const MAX = 1000;
const panneReseau = (quoi) => window.dpToast?.(typeof navigator !== "undefined" && navigator.onLine === false ? "Tu es hors connexion. Réessaie dès que le réseau revient." : `${quoi} Réessaie.`, "error");

const useReaction = (id) => { const { reactions } = useFil(); return useMagasin(reactions.magasin, (e) => reactionDe(e, id)); };
const useAimer = (id, quoi) => {
  const { joueur, page, reactions } = useFil();
  return async () => {
    if (!(await verifierSession(joueur, "aimer", page))) return;
    try { await reactions.aimer(id); }
    catch (e) { if (estSessionExpiree(e)) verifierSession(joueur, "aimer", page); else panneReseau(quoi); }
  };
};

const Coeur = ({ id, quoi, petit = false }) => {
  const r = useReaction(id), aimer = useAimer(id, "Ton j'aime n'est pas passé.");
  return (
    <button type="button" className={`cp-coeur${petit ? " petit" : ""}`} aria-pressed={r.moi} aria-label={`J'aime ${quoi}`} onClick={aimer}>
      <Heart size={petit ? 18 : 26} fill={r.moi ? "currentColor" : "none"} strokeWidth={r.moi ? 0 : 2} aria-hidden="true"/>{!petit && r.n === 0 && <span aria-hidden="true">J'aime</span>}
    </button>
  );
};
const Combien = ({ id, quoi = "", onVoir }) => {
  const { n } = useReaction(id);
  return n > 0 && <button type="button" className="cp-combien" onClick={onVoir} aria-label={`${nombre(n)} j'aime${quoi && ` sur ${quoi}`} : voir qui`}>{nombre(n)}</button>;
};

const QuiAime = ({ id, onFermer }) => {
  const { reactions } = useFil(), [liste, setListe] = useState(null), [panne, setPanne] = useState(0);
  useEffect(() => { let ok = true; reactions.quiAime(id).then((l) => { if (ok) setListe(l); }).catch(() => { if (ok) setListe("panne"); }); return () => { ok = false; }; }, [id, panne, reactions]);
  return (
    <Fenetre titre="Ils aiment" onFermer={onFermer}>
      {liste === null ? <p className="pf-leg" role="status">Chargement…</p>
        : liste === "panne" ? <div className="rf-message" role="alert"><span>La liste n'a pas pu être lue.</span><button type="button" onClick={() => { setListe(null); setPanne((n) => n + 1); }}>Réessayer</button></div>
          : liste.length ? <ul className="cp-gens">{liste.map((l) => <li key={l.id}><Portrait id={l.joueur_id} nom={l.joueur_pseudo} muet/><Nom id={l.joueur_id} nom={l.joueur_pseudo}/></li>)}</ul>
            : <p className="pf-leg">Personne pour l'instant.</p>}
    </Fenetre>
  );
};

const Discussion = ({ id, titre, onFermer, onQuiAime }) => {
  const { joueur, page: ecran, reactions } = useFil(), r = useReaction(id), vivant = useVivant();
  // Après une reconnexion, on revient sur CETTE carte, pas en haut du fil.
  const page = estComptoir(ecran) ? `communaute-${id}` : ecran;
  const lieu = `discussion-${id}`, [texte, setTexte] = useState(() => lireBrouillon(joueur?.id, lieu)?.texte || "");
  const [lecture, setLecture] = useState("charge"), [erreur, setErreur] = useState(""), [enCours, envoyer] = useEnvoiGarde(joueur?.id, lieu), fin = useRef(null), champ = useRef(null), essai = useRef(lireBrouillon(joueur?.id, lieu)?.essai || null), envoyait = useRef(enCours);
  useHauteur(champ, texte, 130);
  // Parti pendant que la fenêtre était fermée puis rouverte : le brouillon est oublié, la case se vide aussi.
  useEffect(() => {
    if (envoyait.current && !enCours && !lireBrouillon(joueur?.id, lieu)?.texte) { setTexte(""); setErreur(""); essai.current = null; if (texte) lire(); }   // `texte` encore là : parti d'une autre fenêtre, sa liste ne l'a pas
    envoyait.current = enCours;
  }, [enCours]); // eslint-disable-line
  const lire = () => reactions.ouvrirDiscussion(id, joueur?.id).then(() => vivant.current && setLecture("ok")).catch(() => vivant.current && setLecture("panne"));
  useEffect(() => { lire(); }, [id]); // eslint-disable-line
  const ecrire = (t) => { setTexte(t); setErreur(""); garderBrouillon(joueur?.id, lieu, { texte: t, essai: essai.current }); };
  const publier = () => envoyer(async () => {
    const contenu = texte.trim();
    if (!contenu || !(await verifierSession(joueur, "commenter", page))) return;
    try {
      // Un premier envoi a peut-être abouti malgré la coupure : on relit avant de recommencer.
      const miens = () => reactionDe(reactions.magasin.lire(), id).coms.filter((c) => c.joueur_id === joueur.id && c.contenu === contenu).map((c) => c.id);
      let parti = false;
      if (essai.current?.contenu === contenu) { await reactions.charger([id], joueur.id); parti = miens().some((c) => !essai.current.connus.includes(c)); }
      else { essai.current = { contenu, connus: miens() }; garderBrouillon(joueur.id, lieu, { texte, essai: essai.current }); }
      if (!parti) await reactions.commenter(id, contenu);
      essai.current = null;
      oublierBrouillon(joueur.id, lieu);
      if (!vivant.current) return;
      setTexte(""); setErreur(""); champ.current?.focus();
      requestAnimationFrame(() => fin.current?.scrollIntoView({ block: "nearest" }));
    } catch (e) {
      if (estSessionExpiree(e)) verifierSession(joueur, "commenter", page);
      else if (vivant.current) setErreur("Ton commentaire n'est pas parti. Il est gardé ici : réessaie.");
      else window.dpToast?.("Ton commentaire n'est pas parti. Il est gardé dans la discussion.", "error", 6000);
    }
  });
  const effacer = async (c) => {
    if (!(await confirmer("Supprimer ton commentaire ?", { danger: true, ok: "Supprimer" }))) return;
    try { await reactions.effacer(id, c.id); } catch (e) { if (estSessionExpiree(e)) verifierSession(joueur, "supprimer ton commentaire", page); else panneReseau("La suppression n'est pas passée."); }
  };
  return (
    <Fenetre titre={titre} classe="cp-discussion" onFermer={onFermer}>
      <div className="cp-fil-coms">
        {r.coms.length > 0 ? (
          <ol className="cp-coms">
            {r.coms.map((c) => (
              <li key={c.id}>
                <Portrait id={c.joueur_id} nom={c.joueur_pseudo} photo={c.joueur_photo} muet/>
                <div>
                  <p className="cp-com-tete"><Nom id={c.joueur_id} nom={c.joueur_pseudo}/> <Quand date={Number(c.date) || Date.parse(c.date) || Date.now()}/></p>
                  <p className="cp-com-texte">{c.contenu}</p>
                </div>
                <div className="cp-com-actions">
                  <Coeur id={c.id} quoi={`le commentaire de ${c.joueur_pseudo}`} petit/>
                  <Combien id={c.id} quoi={`le commentaire de ${c.joueur_pseudo}`} onVoir={() => onQuiAime(c.id)}/>
                  {joueur && c.joueur_id === joueur.id && <button type="button" className="cp-poubelle" aria-label="Supprimer mon commentaire" onClick={() => effacer(c)}><Trash2 size={17} aria-hidden="true"/></button>}
                </div>
              </li>
            ))}
          </ol>
        ) : lecture === "charge" ? <p className="pf-leg" role="status">Chargement de la discussion…</p>
          : lecture === "ok" && <p className="pf-leg">Aucun commentaire pour l'instant. Lance la discussion !</p>}
        {lecture === "panne" && <div className="rf-message" role="alert"><span>La discussion n'a pas pu être relue.</span><button type="button" onClick={() => { setLecture("charge"); lire(); }}>Réessayer</button></div>}
        <span ref={fin}/>
      </div>
      {joueur ? (
        <form className="cp-repondre" onSubmit={(e) => { e.preventDefault(); publier(); }}>
          <textarea ref={champ} className="pf-saisie" rows={1} maxLength={MAX} value={texte} readOnly={enCours} placeholder="Écrire un commentaire" aria-label="Écrire un commentaire"
            onChange={(e) => ecrire(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); publier(); } }}/>
          <button type="submit" className="rf-bouton" disabled={!texte.trim() || enCours} aria-label="Envoyer le commentaire"><SendHorizontal size={22} aria-hidden="true"/></button>
          <p className="pf-erreur" role="alert">{erreur}</p>
        </form>
      ) : <button type="button" className="rf-bouton contour plein" onClick={() => verifierSession(null, "commenter", page)}>Se connecter pour commenter</button>}
    </Fenetre>
  );
};

// `nom` : quand une carte réunit deux publications, on dit laquelle on aime ou commente.
export const Reactions = ({ id, quoi = "cette publication", nom = null }) => {
  const r = useReaction(id), [ouvert, setOuvert] = useState(null), n = r.coms.length, { discuter } = useFil();
  useEffect(() => { if (discuter && discuter === id) setOuvert("coms"); }, [discuter, id]);   // la cloche parlait d'un commentaire
  if (!id || estFabriquee(id)) return null;   // une annonce fabriquée n'existe pas en base : rien à rattacher
  return (
    <div className={`cp-reactions${nom ? " nommee" : ""}`} role="group" aria-label={nom ? `Réactions, ${nom}` : "Réactions"}>
      {nom && <span className="cp-reactions-nom">{nom}</span>}
      <span className="cp-aimes">
        <Coeur id={id} quoi={quoi}/>
        <Combien id={id} onVoir={() => setOuvert("aime")}/>
      </span>
      <button type="button" className="cp-bulle" onClick={() => setOuvert("coms")} aria-haspopup="dialog" aria-label={n ? `${compte(n, "commentaire")} sur ${quoi}` : `Commenter ${quoi}`}>
        <MessageCircle size={26} aria-hidden="true"/><span aria-hidden="true">{nom ? (n > 0 ? nombre(n) : "") : n ? compte(n, "commentaire") : "Commenter"}</span>
      </button>
      {ouvert === "coms" && <Discussion id={id} titre={nom ? `Commentaires · ${nom}` : "Commentaires"} onFermer={() => setOuvert(null)} onQuiAime={(com) => setOuvert({ com })}/>}
      {ouvert?.com && <QuiAime id={ouvert.com} onFermer={() => setOuvert("coms")}/>}
      {ouvert === "aime" && <QuiAime id={id} onFermer={() => setOuvert(null)}/>}
    </div>
  );
};
