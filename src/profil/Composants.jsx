// ── PIÈCES COMMUNES AUX PROFILS ────────────────────────────────────────────────
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, ChevronDown, X } from "lucide-react";
import { Blason } from "../classement/Blason";
import { gradeDe, progressionDe } from "../classement/grades.js";
import { initiales } from "../refonte/Avatar";
import { Decor, Illustration } from "../refonte/Illustration";
import { borne, texteProgression, texteRang } from "./statsJoueur.js";
import { VIDE, compte, dateCourte, dateLongue, nombre, pourcent } from "./formats.js";
import { inscrireFenetre } from "./memoire.js";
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

// L'écran est-il encore affiché ? Une réponse en retard ne doit pas changer de page à sa place.
export const useVivant = () => {
  const vivant = useRef(false);
  useEffect(() => { vivant.current = true; return () => { vivant.current = false; }; }, []);
  return vivant;
};

// ── États d'un écran ───────────────────────────────────────────────────────────
export const Attente = ({ hauteurs = [150, 90, 60, 220], texte = "Chargement…" }) => (
  <div className="pf-col" role="status">
    <span className="rf-cache">{texte}</span>
    {hauteurs.map((h, i) => <div key={i} className="pf-attente" style={{ height: h }} aria-hidden="true"/>)}
  </div>
);
// Le bouton « Réessayer » disparaît dès qu'on le touche : le clavier et le lecteur d'écran reprennent sur
// le titre de la page, s'il est prévu pour (tabindex), au lieu de repartir de tout en haut.
const auTitre = (f) => (e) => { e.currentTarget.closest(".rf")?.querySelector("h1[tabindex]")?.focus({ preventScroll: true }); f?.(); };
export const Panne = ({ texte = "Impossible de charger ces informations.", onReessayer }) => (
  <div className="rf-carte rf-message" role="alert"><span>{texte}</span><button type="button" onClick={auTitre(onReessayer)}>Réessayer</button></div>
);
// La relecture a échoué, mais on a les chiffres de la visite d'avant : on les montre en le disant.
export const Perime = ({ lecture }) => (lecture.ancien && lecture.etat === "ok"
  ? <div className="rf-carte rf-message" role="status"><span>Mise à jour impossible : voici les chiffres de ta dernière visite.</span><button type="button" onClick={auTitre(lecture.relire)}>Réessayer</button></div> : null);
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
  return l.length ? <dl className="pf-lignes">{l.map(([nom, valeur, note], i) => <div key={`${i}-${nom}`}><dt>{nom}{note && <small>{note}</small>}</dt><dd>{valeur}</dd></div>)}</dl> : null;
};
export const Deplier = ({ titre, ouvert = false, onBascule, children }) => (
  <details className="pf-plus" open={ouvert} onToggle={onBascule ? (e) => { if (e.currentTarget.open !== ouvert) onBascule(e.currentTarget.open); } : undefined}>
    <summary>{titre}<ChevronDown size={20} aria-hidden="true"/></summary>
    <div style={{ paddingTop: 4 }}>{children}</div>
  </details>
);

// Onglets accessibles : flèches, Début, Fin. liste : [{ cle, nom, n, neuf, sens }]
export const Onglets = ({ nom, liste, actif, onChange, panneau }) => {
  const refs = useRef({});
  // Sur un petit écran, la barre déborde : l'onglet actif revient au milieu. La page, elle, ne bouge pas.
  useEffect(() => { const el = refs.current[actif], barre = el?.parentElement; if (barre && barre.scrollWidth > barre.clientWidth) barre.scrollLeft = el.offsetLeft - (barre.clientWidth - el.offsetWidth) / 2; }, [actif]);
  const clavier = (e) => {
    const i = liste.findIndex((o) => o.cle === actif), n = liste.length;
    const vers = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (vers === undefined) return;
    e.preventDefault(); onChange(liste[vers].cle); refs.current[liste[vers].cle]?.focus();
  };
  return (
    <div className="pf-onglets" role="tablist" aria-label={nom} onKeyDown={clavier}>
      {liste.map(({ cle, nom: titre, n, neuf, sens = " à voir" }) => (
        <button key={cle} ref={(el) => { refs.current[cle] = el; }} type="button" role="tab" id={`${panneau}-${cle}`} aria-controls={panneau}
          aria-selected={cle === actif} tabIndex={cle === actif ? 0 : -1} onClick={() => onChange(cle)}>
          {titre}{n != null && <span className="pf-nb">{nombre(n)}</span>}
          {neuf > 0 && <span className="pf-neuf">{neuf > 9 ? "9+" : neuf}<span className="rf-cache">{sens}</span></span>}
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
export const Fenetre = ({ titre, onFermer, classe = "", children }) => {
  const ref = useRef(null), id = useId(), fermer = useRef(onFermer);
  useEffect(() => { fermer.current = onFermer; });
  useEffect(() => {
    const avant = document.activeElement, defilement = document.body.style.overflow;
    ref.current?.querySelector("button")?.focus({ preventScroll: true });
    document.body.style.overflow = "hidden";
    const touche = (e) => {
      if (document.querySelector("[role=alertdialog]")) return;   // une question est posée par-dessus : le clavier est à elle
      if (e.key === "Escape") { e.preventDefault(); fermer.current(); return; }
      if (e.key !== "Tab" || !ref.current) return;
      const l = [...ref.current.querySelectorAll("button:not(:disabled), input, select, textarea, a[href], summary")];
      const bord = e.shiftKey ? l[0] : l[l.length - 1];
      if (document.activeElement === bord || !ref.current.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? l[l.length - 1] : l[0])?.focus(); }
    };
    document.addEventListener("keydown", touche);
    const sortir = inscrireFenetre(() => fermer.current());   // « Retour » du téléphone
    return () => { sortir(); document.removeEventListener("keydown", touche); document.body.style.overflow = defilement; avant?.focus?.({ preventScroll: true }); };
  }, []);
  return createPortal(
    <div className="pf-voile" onClick={(e) => { if (e.target === e.currentTarget) onFermer(); }}>
      <div ref={ref} className={`rf pf-fenetre ${classe}`} role="dialog" aria-modal="true" aria-labelledby={id}>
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
    <C className={`pf-avatar${grand ? " grand" : ""}`} style={{ "--pf-rang": gradeDe(joueur?.drix).color }}
      {...(onPhoto ? { type: "button", onClick: onPhoto, "aria-label": "Changer ma photo" } : {})}>
      <span aria-hidden="true">{joueur?.photo ? <img src={joueur.photo} alt=""/> : initiales(joueur?.pseudo)}</span>
      {onPhoto && <span className="pf-avatar-photo" aria-hidden="true"><Camera size={14}/></span>}
    </C>
  );
};

// « Euskal Dardoa · Larressore (64) » : rien d'orphelin quand une partie manque.
export const lieuEcrit = (joueur, carto, club) => [club, joueur?.ville ? `${joueur.ville.trim()}${carto?.departement ? ` (${carto.departement})` : ""}` : ""].filter(Boolean).join(" · ");

// Barre épaisse : le pourcentage s'écrit dans la partie remplie, ou juste après quand elle est trop courte.
// `children` remplace la phrase du dessous ; `dedansDes` : à partir de quel remplissage le texte tient.
export const Jauge = ({ p, dedansDes = 16, children }) => {
  const pct = Math.floor(borne(p.pct)), dedans = pct >= dedansDes;
  return (<>
    <div className="pf-jauge" role="progressbar" aria-label="Progression vers le grade suivant" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={texteProgression(p)}>
      <span style={{ width: `${pct}%` }}>{dedans && pourcent(pct)}</span>{!dedans && <i>{pourcent(pct)}</i>}</div>
    {children || <p className="pf-leg pf-encore">{p?.prochain ? <>Encore {nombre(p.restant)} DRIX pour passer <b>{p.prochain.titre}</b></> : texteProgression(p)}</p>}
  </>);
};

// La carte d'identité, la même pour moi et pour un autre joueur : qui, son niveau, ses quatre chiffres.
// `coin` : bouton en haut à droite. `sousNom` : ligne sous le club. `sousDrix` : écart avec moi.
export const Identite = ({ joueur, carto, club, rang, progression = false, onPhoto = null, coin = null, sousNom = null, sousDrix = null, children }) => {
  const drix = joueur.drix ?? 1000, grade = gradeDe(drix), lieu = lieuEcrit(joueur, carto, club);
  const place = rang === undefined ? "Classement…" : rang === null ? null : texteRang(rang);
  return (
    <div className="pf-carte pf-identite">
      <Decor className="pf-decor"/>
      {coin && <div className="pf-coin">{coin}</div>}
      <div className="pf-qui">
        <AvatarRang joueur={joueur} grand onPhoto={onPhoto}/>
        <div className="pf-qui-texte"><h1 className="pf-pseudo">{joueur.pseudo}</h1><p className="pf-grade"><Blason grade={grade} size={26}/>{grade.titre}</p>{lieu && <p className="pf-club">{lieu}</p>}{sousNom}</div>
      </div>
      <div className="pf-niveau">
        <p className="pf-drix"><strong>{nombre(drix)}</strong> DRIX</p>
        {place && <p className="pf-rang"><Illustration nom="tournoi" sizes="34px"/><span>{place}</span></p>}
        {sousDrix && <p className="pf-ecart">{sousDrix}</p>}
      </div>
      {progression && <Jauge p={progressionDe(drix)}/>}
      {children}
    </div>
  );
};

// Les quatre chiffres, dans la carte d'identité. La petite ligne dit sur quoi ils sont calculés.
export const Indicateurs = ({ s }) => {
  const m = s.moyVolee;
  const cases = [["Matchs", nombre(s.matchs)], ["Victoires", pourcent(s.tauxVictoire)], ["Moy. / volée", m ? nombre(m.valeur, 1) : VIDE], ["Meilleur finish", nombre(s.fermeture.meilleur)]];
  return (
    <div className="pf-indic-bloc">
      <dl className="pf-indic">{cases.map(([nom, v]) => <div key={nom}><dt>{nom}</dt><dd>{v}</dd></div>)}</dl>
      <p className="pf-mini pf-indic-note">{s.matchs === 0 ? (s.resetAt > 0 ? `Aucun match depuis la remise à zéro du ${dateLongue(s.resetAt)}.` : "Les chiffres arrivent après le premier match.")
        : <>{compte(s.victoires, "victoire")}, {compte(s.defaites, "défaite")} · {m ? `moyenne sur ${compte(m.sur, m.unite)}` : "moyenne pas encore mesurée"}{s.resetAt > 0 && ` · depuis la remise à zéro du ${dateLongue(s.resetAt)}`}</>}</p>
    </div>
  );
};

export const Pastille = ({ gagne }) => <span className={`pf-vd ${gagne ? "v" : "d"}`} aria-hidden="true">{gagne ? "V" : "D"}</span>;

// L'issue d'un match, avec le blason de victoire. Muette : « Victoire » ou « Défaite » est écrit à côté.
export const Issue = ({ gagne }) => <span className="pf-issue"><Pastille gagne={gagne}/>{gagne && <Illustration nom="blason-victoire" sizes="24px"/>}</span>;

// « Du 3 nov. au 14 nov. 2026 » : les pastilles se lisent dans cet ordre, de gauche à droite.
const periodeEcrite = (de, a) => {
  if (!de || !a) return "Le plus récent à droite";
  const debut = dateCourte(de), fin = dateCourte(a), an = ` ${new Date(a).getFullYear()}`, cetteAnnee = new Date(a).getFullYear() === new Date().getFullYear();
  const sans = (t) => (t.endsWith(an) ? t.slice(0, -an.length) : t), bout = cetteAnnee ? sans(fin) : fin;   // l'année en cours va sans dire
  return debut === fin ? `Le ${bout}` : `Du ${sans(debut)} au ${bout}`;
};
// `carte` : posée seule (fiche d'un autre joueur) ou dans la carte d'identité (la mienne).
export const DerniersResultats = ({ s, carte = false }) => {
  const n = s.cinq.length;
  if (!n) return null;
  return (
    <div className={`pf-derniers${carte ? " pf-carte" : ""}`}>
      <div><h2 className="pf-h3">{n > 1 ? "Derniers matchs" : "Dernier match"}</h2>
        <p className="pf-mini">{n > 1 ? periodeEcrite(s.cinq[0].date, s.dernier.date) : dateLongue(s.dernier.date)}</p></div>
      <ol className="pf-suite">
        {s.cinq.map((v) => (
          <li key={v.id} title={`${v.gagne ? "Victoire" : "Défaite"} contre ${v.advPseudo}, le ${dateLongue(v.date)}`}><Pastille gagne={v.gagne}/><span className="rf-cache">{v.gagne ? "Victoire" : "Défaite"} contre {v.advPseudo}, le {dateLongue(v.date)}</span></li>
        ))}
      </ol>
    </div>
  );
};
