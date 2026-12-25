// ── PIÈCES COMMUNES AUX PROFILS ────────────────────────────────────────────────
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, ChevronDown, X } from "lucide-react";
import { getDrixProgression, getDrixTitre } from "../AppJoueurs";
import { initiales } from "../refonte/Avatar";
import { borne, texteProgression, texteRang } from "./statsJoueur.js";
import { VIDE, compte, dateLongue, nombre, pourcent } from "./formats.js";
import "./profil.css";

// Un seul envoi à la fois, même si deux touchers arrivent avant que le bouton ait eu le temps de se griser.
export const useEnvoi = () => {
  const occupe = useRef(false), [enCours, setEnCours] = useState(false);
  const envoyer = async (f) => {
    if (occupe.current) return;
    occupe.current = true; setEnCours(true);
    try { await f(); } finally { occupe.current = false; setEnCours(false); }
  };
  return [enCours, envoyer];
};

// ── États d'un écran ───────────────────────────────────────────────────────────
export const Attente = ({ hauteurs = [150, 90, 60, 220], texte = "Chargement…" }) => (
  <div className="pf-col" role="status">
    <span className="rf-cache">{texte}</span>
    {hauteurs.map((h, i) => <div key={i} className="pf-attente" style={{ height: h }} aria-hidden="true"/>)}
  </div>
);
export const Panne = ({ texte = "Impossible de charger ces informations.", onReessayer }) => (
  <div className="rf-carte rf-message" role="alert"><span>{texte}</span><button type="button" onClick={onReessayer}>Réessayer</button></div>
);
export const Vide = ({ titre, texte, children }) => (
  <div className="pf-carte pf-col">
    <div><h3 className="pf-h3">{titre}</h3>{texte && <p className="pf-leg" style={{ marginTop: 4 }}>{texte}</p>}</div>
    {children}
  </div>
);

// ── Mise en page ───────────────────────────────────────────────────────────────
export const Section = ({ titre, note, large = false, children }) => {
  const id = useId();
  return (
    <section className={`pf-carte${large ? " pf-large" : ""}`} aria-labelledby={id}>
      <h2 className="pf-h2" id={id}>{titre}</h2>
      {note && <p className="pf-mini" style={{ marginTop: 2 }}>{note}</p>}
      <div style={{ marginTop: 6 }}>{children}</div>
    </section>
  );
};
// lignes : [libellé, valeur, précision]. Une valeur absente ne prend pas de place.
export const Lignes = ({ lignes }) => {
  const l = lignes.filter((x) => x && x[1] !== null && x[1] !== undefined && x[1] !== false);
  return l.length ? <dl className="pf-lignes">{l.map(([nom, valeur, note]) => <div key={nom}><dt>{nom}{note && <small>{note}</small>}</dt><dd>{valeur}</dd></div>)}</dl> : null;
};
export const Deplier = ({ titre, ouvert = false, onBascule, children }) => (
  <details className="pf-plus" open={ouvert} onToggle={onBascule ? (e) => { if (e.currentTarget.open !== ouvert) onBascule(e.currentTarget.open); } : undefined}>
    <summary>{titre}<ChevronDown size={20} aria-hidden="true"/></summary>
    <div style={{ paddingTop: 4 }}>{children}</div>
  </details>
);

// Onglets accessibles : flèches, Début, Fin. liste : [{ cle, nom, n, neuf }]
export const Onglets = ({ nom, liste, actif, onChange, panneau }) => {
  const refs = useRef({});
  const clavier = (e) => {
    const i = liste.findIndex((o) => o.cle === actif), n = liste.length;
    const vers = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (vers === undefined) return;
    e.preventDefault(); onChange(liste[vers].cle); refs.current[liste[vers].cle]?.focus();
  };
  return (
    <div className="pf-onglets" role="tablist" aria-label={nom} onKeyDown={clavier}>
      {liste.map(({ cle, nom: titre, n, neuf }) => (
        <button key={cle} ref={(el) => { refs.current[cle] = el; }} type="button" role="tab" id={`${panneau}-${cle}`} aria-controls={panneau}
          aria-selected={cle === actif} tabIndex={cle === actif ? 0 : -1} onClick={() => onChange(cle)}>
          {titre}{n != null && <span className="pf-nb">{nombre(n)}</span>}
          {neuf > 0 && <span className="pf-neuf">{neuf > 9 ? "9+" : neuf}<span className="rf-cache"> à voir</span></span>}
        </button>
      ))}
    </div>
  );
};
export const Segments = ({ nom, liste, actif, onChange }) => (
  <div className="pf-segments" role="group" aria-label={nom}>
    {liste.map(([cle, titre]) => <button key={cle} type="button" aria-pressed={cle === actif} onClick={() => onChange(cle)}>{titre}</button>)}
  </div>
);
export const VoirPlus = ({ reste, onClick }) => (reste > 0
  ? <button type="button" className="rf-bouton contour plein" onClick={onClick}>Voir plus ({nombre(reste)})</button> : null);

// Fenêtre modale : le focus y entre, y reste, puis revient au bouton d'origine.
export const Fenetre = ({ titre, onFermer, children }) => {
  const ref = useRef(null), id = useId(), fermer = useRef(onFermer);
  useEffect(() => { fermer.current = onFermer; });
  useEffect(() => {
    const avant = document.activeElement, defilement = document.body.style.overflow;
    ref.current?.querySelector("button")?.focus({ preventScroll: true });
    document.body.style.overflow = "hidden";
    const touche = (e) => {
      if (e.key === "Escape") { e.preventDefault(); fermer.current(); return; }
      if (e.key !== "Tab" || !ref.current) return;
      const l = [...ref.current.querySelectorAll("button:not(:disabled), input, select, a[href], summary")];
      const bord = e.shiftKey ? l[0] : l[l.length - 1];
      if (document.activeElement === bord || !ref.current.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? l[l.length - 1] : l[0])?.focus(); }
    };
    document.addEventListener("keydown", touche);
    return () => { document.removeEventListener("keydown", touche); document.body.style.overflow = defilement; avant?.focus?.({ preventScroll: true }); };
  }, []);
  return createPortal(
    <div className="pf-voile" onClick={(e) => { if (e.target === e.currentTarget) onFermer(); }}>
      <div ref={ref} className="rf pf-fenetre" role="dialog" aria-modal="true" aria-labelledby={id}>
        <div className="pf-fenetre-haut"><h2 className="pf-h2" id={id}>{titre}</h2>
          <button type="button" className="rf-icone" aria-label="Fermer" onClick={onFermer}><X size={24} aria-hidden="true"/></button></div>
        {children}
      </div>
    </div>, document.body);
};

// ── Identité ───────────────────────────────────────────────────────────────────
export const AvatarRang = ({ joueur, grand = false, onPhoto = null }) => {
  const C = onPhoto ? "button" : "span";
  return (
    <C className={`pf-avatar${grand ? " grand" : ""}`} style={{ "--pf-rang": getDrixTitre(joueur?.drix ?? 1000).color }}
      {...(onPhoto ? { type: "button", onClick: onPhoto, "aria-label": "Changer ma photo" } : {})}>
      <span aria-hidden="true">{joueur?.photo ? <img src={joueur.photo} alt=""/> : initiales(joueur?.pseudo)}</span>
      {onPhoto && <span className="pf-avatar-photo" aria-hidden="true"><Camera size={14}/></span>}
    </C>
  );
};

// « Euskal Dardoa · Larressore (64) » : rien d'orphelin quand une partie manque.
export const lieuEcrit = (joueur, carto, club) => [club, joueur?.ville ? `${joueur.ville.trim()}${carto?.departement ? ` (${carto.departement})` : ""}` : ""].filter(Boolean).join(" · ");

export const Identite = ({ joueur, carto, club, rang, matchs, progression = false, onPhoto = null, children }) => {
  const drix = joueur.drix ?? 1000, { titre } = getDrixTitre(drix), lieu = lieuEcrit(joueur, carto, club), p = getDrixProgression(drix);
  const place = rang === undefined ? "Classement…" : rang === null ? null : matchs === 0 && rang.provisoire ? "Non classé" : texteRang(rang);
  return (
    <div className="pf-carte">
      <div className="pf-qui">
        <AvatarRang joueur={joueur} grand onPhoto={onPhoto}/>
        <div style={{ minWidth: 0 }}><h1 className="pf-pseudo">{joueur.pseudo}</h1>{lieu && <p className="pf-club">{lieu}</p>}</div>
      </div>
      <div className="pf-niveau">
        <p className="pf-drix"><strong>{nombre(drix)}</strong> DRIX</p>
        <p className="pf-rang">{titre}{place && <> · {place}</>}</p>
      </div>
      {progression && (<>
        <div className="pf-jauge" role="progressbar" aria-label="Progression dans la catégorie" aria-valuemin={0} aria-valuemax={100} aria-valuenow={borne(p.pct)} aria-valuetext={texteProgression(p)}>
          <span style={{ width: `${borne(p.pct)}%` }}/></div>
        <p className="pf-leg">{texteProgression(p)}</p>
      </>)}
      {children}
    </div>
  );
};

export const Indicateurs = ({ s }) => {
  const m = s.moyVolee;
  const cases = [["Matchs", nombre(s.matchs)], ["Victoires", pourcent(s.tauxVictoire)], ["Moy. / volée", m ? nombre(m.valeur, 1) : VIDE], ["Meilleur finish", nombre(s.fermeture.meilleur)]];
  return (
    <div className="pf-carte pf-indic-bloc" style={{ padding: "0 0 10px" }}>
      <dl className="pf-indic" style={{ margin: 0 }}>{cases.map(([nom, v]) => <div key={nom}><dt>{nom}</dt><dd>{v}</dd></div>)}</dl>
      <p className="pf-mini pf-indic-note">{s.matchs === 0 ? "Les chiffres arrivent après le premier match."
        : <>{compte(s.victoires, "victoire")}, {compte(s.defaites, "défaite")} · {m ? `moyenne sur ${compte(m.sur, m.unite)}` : "moyenne pas encore mesurée"}</>}</p>
    </div>
  );
};

export const Pastille = ({ gagne }) => <span className={`pf-vd ${gagne ? "v" : "d"}`} aria-hidden="true">{gagne ? "V" : "D"}</span>;

export const DerniersResultats = ({ s }) => {
  const n = s.cinq.length;
  if (!n) return null;
  return (
    <div className="pf-carte pf-derniers">
      <div><h2 className="pf-h3">{n > 1 ? `${n} derniers matchs` : "Dernier match"}</h2><p className="pf-mini">{n > 1 ? "Le plus récent à droite" : dateLongue(s.dernier.date)}</p></div>
      <ol className="pf-suite">
        {s.cinq.map((v) => (
          <li key={v.id} title={dateLongue(v.date)}><Pastille gagne={v.gagne}/><span className="rf-cache">{v.gagne ? "Victoire" : "Défaite"} contre {v.advPseudo}, le {dateLongue(v.date)}</span></li>
        ))}
      </ol>
    </div>
  );
};
