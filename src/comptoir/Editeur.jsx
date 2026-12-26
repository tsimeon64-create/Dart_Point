// ── ÉCRIRE AU COMPTOIR ─────────────────────────────────────────────────────────
// Une ligne au repos. L'audience est toujours écrite, et ne change que si le joueur la change :
// un message commencé pour ses amis ne devient jamais public tout seul, même après « Effacer ».
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Image as Paysage, X } from "lucide-react";
import { callWall, estSessionExpiree } from "../base.js";
import { useVivant } from "../profil/Composants";
import { garderBrouillon, lireBrouillon, oublierBrouillon } from "./brouillons.js";
import { useHauteur } from "./champ.js";
import { useFil } from "./contexte.js";
import { useEnvoiGarde } from "./envois.js";
import { elementPost } from "./fil.js";
import { Portrait } from "./Joueur";
import { dejaPublie, elementPublic, publierAmis } from "./lectures.js";
import { lirePhoto } from "./lirePhoto.js";
import { lireCarte } from "./modeles.js";
import { usePeutEcrire, verifierSession } from "./session.js";

export const MAX_TEXTE = 500;
const publiees = new Set();   // mes messages bien arrivés : un second « gg » n'est pas le premier retrouvé
const AUDIENCES = { amis: { nom: "Mes amis", bouton: "Publier à mes amis", fait: "Publié pour tes amis." }, general: { nom: "Toute la communauté", court: "Général", bouton: "Publier dans Général", fait: "Publié dans Général." } };

export const Editeur = ({ fil, onPublie }) => {
  const { joueur, page } = useFil(), peut = usePeutEcrire(), vivant = useVivant(), id = useId();
  const [depart] = useState(() => lireBrouillon(joueur.id, fil));
  const [texte, setTexte] = useState(depart?.texte || ""), [photo, setPhoto] = useState(depart?.photo || null), [audience, setAudience] = useState(AUDIENCES[depart?.audience] ? depart.audience : fil);
  const [ouvert, setOuvert] = useState(false), [lecture, setLecture] = useState(false), [enCours, envoyer] = useEnvoiGarde(joueur.id, `publication-${fil}`);
  const [erreur, setErreur] = useState(depart?.avecPhoto && !depart.photo ? (depart.texte ? "Ton texte est retrouvé. La photo, elle, est à choisir de nouveau." : "Ta photo est à choisir de nouveau.") : "");
  const champ = useRef(null), fichier = useRef(null), essai = useRef(depart?.essai || null), envoyait = useRef(enCours), repli = useRef(0);
  const rempli = !!texte.trim() || !!photo, deplie = ouvert || rempli || !!erreur, a = AUDIENCES[audience];

  const garder = () => garderBrouillon(joueur.id, fil, { texte, photo, audience, essai: essai.current, garder: fil === "general" && audience === "amis" });
  useEffect(garder, [texte, photo, audience, joueur.id, fil]); // eslint-disable-line
  useEffect(() => () => clearTimeout(repli.current), []);
  useHauteur(champ, texte, 220, deplie);
  const nettoyer = () => { setTexte(""); setPhoto(null); setErreur(""); setOuvert(false); setAudience((x) => (x === "amis" ? x : fil)); essai.current = null; };
  // Parti pendant qu'on regardait un autre onglet : le brouillon a été oublié, la case se vide aussi.
  useEffect(() => {
    if (envoyait.current && !enCours) { const b = lireBrouillon(joueur.id, fil); if (!b?.texte && !b?.photo) nettoyer(); }
    envoyait.current = enCours;
  }, [enCours]); // eslint-disable-line

  const choisir = async (e) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    setErreur(""); setLecture(true); setOuvert(true);
    try { const p = await lirePhoto(f); if (vivant.current) setPhoto(p); }
    catch (x) { if (vivant.current) setErreur(x.message); }
    finally { if (vivant.current) setLecture(false); }
  };
  // « Mes amis » choisi dans Général reste « Mes amis ». Dans Amis, on revient toujours à Amis.
  const vider = () => { nettoyer(); oublierBrouillon(joueur.id, fil); };

  const publier = () => envoyer(async () => {
    const contenu = texte.trim() || "📷", publique = audience === "general";
    if (!rempli || lecture) return;
    if (!publique && lireCarte(contenu).genre !== "texte") { setErreur("Ce début de message est réservé aux annonces automatiques. Change le premier mot."); return; }
    if (!(await verifierSession(joueur, "publier", page))) return;
    setErreur("");
    try {
      // Un premier envoi a peut-être abouti malgré la coupure : on regarde avant de recommencer.
      const meme = essai.current?.contenu === contenu && essai.current.publique === publique;
      const avant = meme ? await dejaPublie(joueur.id, { contenu, photo, publique, depuis: essai.current.depuis, sauf: publiees }) : null;
      // Dans Général, c'est l'heure du serveur qui est écrite : la marge couvre un téléphone mal réglé.
      if (!meme) { essai.current = { contenu, publique, depuis: Date.now() - (publique ? 600000 : 5000) }; garder(); }
      const p = avant || (publique ? (await callWall("addPost", { contenu: texte.trim(), imageUrl: photo }))?.post : await publierAmis(joueur, contenu, photo));
      if (!p?.id) throw new Error("publication non enregistrée");
      publiees.add(p.id);
      garderBrouillon(joueur.id, fil, { audience, garder: fil === "general" && audience === "amis" });   // le texte est oublié, le choix « Mes amis » reste
      onPublie(audience, publique ? elementPublic(p) : elementPost(p));
      window.dpToast?.(a.fait, "success");
      if (vivant.current) { vider(); champ.current?.blur(); }
    } catch (e) {
      if (!vivant.current) { window.dpToast?.("Ton message n'est pas parti. Il est gardé dans le Comptoir.", "error", 6000); return; }
      if (estSessionExpiree(e)) { setErreur("Ta session a expiré. Reconnecte-toi : ton message est gardé."); verifierSession(joueur, "publier", page); }
      else setErreur(navigator.onLine === false ? "Tu es hors connexion. Ton message est gardé : réessaie dès que le réseau revient." : "Ton message n'est pas parti. Il est gardé ici : réessaie.");
    }
  });

  return (
    <form className={`pf-carte cp-editeur${deplie ? " deplie" : ""}`} onSubmit={(e) => { e.preventDefault(); publier(); }}
      // Replier tout de suite ferait remonter la page SOUS le doigt : le toucher raterait sa cible.
      onFocus={() => clearTimeout(repli.current)} onBlur={(e) => { if (!rempli && !e.currentTarget.contains(e.relatedTarget)) { clearTimeout(repli.current); repli.current = setTimeout(() => setOuvert(false), 350); } }}>
      <Portrait id={joueur.id} nom={joueur.pseudo} photo={joueur.photo} muet/>
      <textarea ref={champ} id={`${id}-t`} rows={1} maxLength={MAX_TEXTE} value={texte} readOnly={enCours} placeholder="Quoi de neuf ?" aria-label="Écrire une publication" aria-describedby={`${id}-n`}
        onFocus={() => setOuvert(true)} onChange={(e) => { setTexte(e.target.value); setErreur(""); }}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); publier(); } }}/>
      <span className="cp-audience">
        <span aria-hidden="true">{a.court || a.nom}</span><ChevronDown size={18} aria-hidden="true"/>
        <select value={audience} disabled={enCours} aria-label="Qui verra ce message ?" onChange={(e) => { setAudience(e.target.value); essai.current = null; }}>
          {Object.entries(AUDIENCES).map(([cle, { nom }]) => <option key={cle} value={cle}>{nom}</option>)}
        </select>
      </span>
      <button type="button" className="rf-icone cp-ajout" aria-label={photo ? "Changer la photo" : "Ajouter une photo"} disabled={enCours} onClick={() => fichier.current?.click()}><Paysage size={28} strokeWidth={1.8} aria-hidden="true"/></button>
      <input ref={fichier} type="file" accept="image/*" hidden onChange={choisir}/>
      {deplie && (
        <div className="cp-editeur-suite">
          {photo && <div className="cp-apercu"><img src={photo} alt="Photo à publier"/><button type="button" className="rf-icone" aria-label="Retirer la photo" disabled={enCours} onClick={() => { setPhoto(null); champ.current?.focus(); }}><X size={22} aria-hidden="true"/></button></div>}
          {lecture && <p className="pf-leg" role="status">Préparation de la photo…</p>}
          <p className="pf-erreur" role="alert">{erreur}</p>
          {!peut && !erreur && <p className="pf-leg">Ta session a expiré : ton mot de passe te sera demandé au moment de publier.</p>}
          <div className="cp-editeur-bas">
            <span id={`${id}-n`} className="pf-mini">{texte.length} / {MAX_TEXTE}</span>
            {rempli && !enCours && <button type="button" className="cp-lien" onClick={vider}>Effacer</button>}
            <button type="submit" className="rf-bouton" disabled={!rempli || enCours || lecture}>{enCours ? "Envoi…" : a.bouton}</button>
          </div>
        </div>
      )}
    </form>
  );
};
