// ── LE FORMULAIRE D'UNE ÉQUIPE ────────────────────────────────────────────────
// Le même pour l'organisateur, un joueur avec un compte et un invité. Le nom d'équipe est facultatif partout.
// Une erreur s'écrit sous le champ concerné ; une coupure garde tout ce qui a été écrit.
import { useId, useRef, useState } from "react";
import { Camera, Images, Search, X } from "lucide-react";
import { Fenetre, useEnvoi, useVivant } from "../profil/Composants";
import { compresserPhoto } from "./photos.js";
import { nomEquipe, verifierEquipe } from "./inscription.js";
import { avecDelai } from "./saisie.js";
import { Avatar } from "./Pieces";

const plat = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const ListeAmis = ({ amis, pris, onChoisir }) => {
  const [q, setQ] = useState(""), id = useId(), vus = amis.filter((a) => plat(a.pseudo).includes(plat(q.trim())));
  return (
    <div className="tn-carte" style={{ background: "#13181B" }}>
      {amis.length > 5 && <div className="pf-recherche"><Search size={18} aria-hidden="true"/><label className="rf-cache" htmlFor={id}>Chercher un ami</label><input id={id} className="pf-saisie" value={q} placeholder="Chercher un ami" onChange={(e) => setQ(e.target.value)}/></div>}
      {vus.length ? <ul className="pf-choix">{vus.map((a) => <li key={a.id}><button type="button" disabled={pris.has(String(a.id))} onClick={() => onChoisir(a)}><span>{a.pseudo}</span>{pris.has(String(a.id)) && <small className="pf-mini">Déjà inscrit</small>}</button></li>)}</ul>
        : <p className="tn-sous">Aucun ami à ce nom.</p>}
    </div>
  );
};

// `moi` : le compte de la personne qui s'inscrit elle-même (sa place est fixée), ou null.
// `depart` : l'équipe à modifier. `onEnvoyer(equipe, { photo, reprise })` rend { etat, erreur } d'inscription.js.
export const FormEquipe = ({ titre, intro, bouton, doublette, moi = null, depart = null, sauf = null, joueurs, amis = [], avecPhoto = false, onEnvoyer, onFini, onFermer, onRetirer = null }) => {
  const vide = { nom: "", id: null }, base = useId();
  const [membres, setMembres] = useState(() => depart?.membres || [moi ? { nom: moi.pseudo, id: moi.id } : vide, ...(doublette ? [vide] : [])]);
  const [nom, setNom] = useState(depart?.nom || ""), [photo, setPhoto] = useState(null), [liste, setListe] = useState(null), [erreur, setErreur] = useState(null), [panne, setPanne] = useState(null);
  const [enCours, envoyer] = useEnvoi(), vivant = useVivant(), coupure = useRef(false), champs = useRef({}), appareil = useRef(null), galerie = useRef(null);
  const equipe = { nom: doublette ? nom : "", membres, compte: depart ? (membres.some((m) => m.id && String(m.id) === String(depart.compte)) ? depart.compte : null) : moi?.id || null };
  const poser = (i, m) => { setMembres((l) => l.map((x, k) => (k === i ? m : x))); setErreur(null); setPanne(null); coupure.current = false; };
  const signaler = (e) => { setErreur(e); setTimeout(() => champs.current[e.champ]?.focus(), 0); };
  const pris = new Set(joueurs.filter((j) => j.id !== sauf).flatMap((j) => [j.joueur_id, ...(Array.isArray(j.membres) ? j.membres.map((m) => m?.id) : [])]).filter(Boolean).map(String));
  membres.forEach((m) => { if (m.id) pris.add(String(m.id)); });
  const valider = (ev) => {
    ev.preventDefault();
    // Après une coupure, l'équipe est peut-être déjà arrivée : c'est l'envoi qui le dira, pas cette vérification.
    const e = coupure.current ? null : verifierEquipe(equipe, joueurs, doublette, sauf); if (e) { signaler(e); return; }
    envoyer(async () => {
      setErreur(null); setPanne(null);
      try {
        const r = await avecDelai(onEnvoyer(equipe, { photo, reprise: coupure.current }), 25000);
        if (!vivant.current) return;
        if (r.etat === "ok") onFini(r); else if (r.etat === "erreur") signaler(r.erreur);
        else setPanne(r.statut ? "Le tournoi vient d'être lancé : les inscriptions sont fermées." : "Ce tournoi n'existe plus.");
      } catch { coupure.current = true; if (vivant.current) setPanne("Pas de réponse du serveur. Rien n'est perdu : touche de nouveau le bouton, personne ne sera inscrit deux fois."); }
    });
  };
  const choisirPhoto = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    try { const p = await compresserPhoto(f); if (vivant.current) { setPhoto(p); setErreur(null); } } catch (x) { if (vivant.current) setErreur({ champ: "photo", texte: x.message }); }
  };
  const champ = (cle, label, valeur, onChange, plus = {}, amisPour = null) => {
    const faux = erreur?.champ === cle ? erreur.texte : null, relie = amisPour !== null && !!membres[amisPour].id;
    return (
      <div className="pf-champ">
        <label htmlFor={base + cle}>{label}</label>
        <div className={relie || (amisPour !== null && amis.length) ? "tn-avec" : undefined}>
          <input id={base + cle} ref={(el) => { champs.current[cle] = el; }} className="pf-saisie" value={valeur} maxLength={40} readOnly={relie} autoComplete="off" aria-invalid={!!faux} aria-describedby={faux ? `${base}${cle}e` : undefined} onChange={(e) => onChange(e.target.value)} {...plus}/>
          {relie ? <button type="button" className="tn-bouton contour" aria-label={`Changer ${valeur}`} onClick={() => { poser(amisPour, vide); setTimeout(() => champs.current[cle]?.focus(), 0); }}>Changer</button>
            : amisPour !== null && amis.length > 0 && <button type="button" className="tn-bouton contour" aria-expanded={liste === amisPour} onClick={() => setListe((l) => (l === amisPour ? null : amisPour))}>Mes amis</button>}
        </div>
        {faux && <p className="pf-erreur" id={`${base}${cle}e`} role="alert">{faux}</p>}
        {relie && !faux && <p className="tn-sous">Relié à son compte Dart Point.</p>}
        {liste === amisPour && amisPour !== null && <ListeAmis amis={amis} pris={pris} onChoisir={(a) => { poser(amisPour, { nom: a.pseudo, id: a.id }); setListe(null); }}/>}
      </div>
    );
  };
  const fixe = moi && !depart;
  return (
    <Fenetre titre={titre} onFermer={onFermer} classe="tn">
      {intro && <p className="tn-sous">{intro}</p>}
      <form className="pf-champs" onSubmit={valider} noValidate>
        {fixe ? <div className="pf-champ"><span className="pf-label">{doublette ? "Joueur 1" : "Joueur"}</span><p className="tn-sous" style={{ fontSize: 16 }}><b style={{ color: "var(--rf-texte)" }}>{moi.pseudo}</b> (toi)</p>{erreur?.champ === "j1" && <p className="pf-erreur" role="alert">{erreur.texte}</p>}</div>
          : champ("j1", doublette ? "Joueur 1" : "Nom du joueur", membres[0].nom, (v) => poser(0, { nom: v, id: null }), { placeholder: "Prénom ou pseudo" }, 0)}
        {doublette && champ("j2", fixe ? "Ton partenaire" : "Joueur 2", membres[1].nom, (v) => poser(1, { nom: v, id: null }), { placeholder: "Prénom ou pseudo" }, 1)}
        {doublette && champ("nom", <>Nom de l'équipe <span className="pf-mini">(facultatif)</span></>, nom, (v) => { setNom(v); setErreur(null); coupure.current = false; }, { placeholder: nomEquipe("", membres) || "Exemple : Les Fléchettos" })}
        {avecPhoto && (
          <div className="pf-champ"><span className="pf-label">Photo <span className="pf-mini">(facultative)</span></span>
            <div className="tn-photo"><Avatar nom={nomEquipe(nom, membres) || "?"} photo={photo} taille={56}/>
              {photo ? <button type="button" className="tn-lien" onClick={() => setPhoto(null)}><X size={18} aria-hidden="true"/>Retirer la photo</button>
                : <div className="tn-deux" style={{ flex: 1 }}><button type="button" className="tn-bouton contour" onClick={() => appareil.current?.click()}><Camera size={18} aria-hidden="true"/>Appareil</button><button type="button" className="tn-bouton contour" onClick={() => galerie.current?.click()}><Images size={18} aria-hidden="true"/>Galerie</button></div>}
              <input ref={appareil} type="file" accept="image/*" capture="environment" hidden onChange={choisirPhoto}/><input ref={galerie} type="file" accept="image/*" hidden onChange={choisirPhoto}/></div>
            {erreur?.champ === "photo" && <p className="pf-erreur" role="alert">{erreur.texte}</p>}</div>)}
        {panne && <div className="tn-alerte grave" role="alert">{panne}</div>}
        <button type="submit" className="tn-bouton" disabled={enCours}>{enCours ? "Enregistrement…" : bouton}</button>
        {onRetirer && <button type="button" className="tn-bouton danger" disabled={enCours} onClick={onRetirer}>{doublette ? "Retirer cette équipe" : "Retirer ce joueur"}</button>}
      </form>
    </Fenetre>
  );
};
