// ── LES BRIQUES DU TOURNOI ENTRE POTES ────────────────────────────────────────
// Un écran = une ligne de retour, un titre, un panneau vert, des lignes, un bouton orange en bas.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { Illustration } from "../refonte/Illustration";
import { Deplier } from "../profil/Composants";
import { inscrireFenetre, useEtatEcran } from "../profil/memoire.js";
import "../profil/profil.css";
import "./tournoi.css";

// Un point ou un chiffre ne commence pas une ligne tout seul : « 11 matchs restants · / 2 conseillés ».
export const lier = (t) => (typeof t === "string" ? t.replace(/ · /g, "\u00a0· ").replace(/remier à (\d)/g, "remier\u00a0à\u00a0$1") : t);
export const initiales = (nom) => { const s = String(nom || "?").trim(), p = s.split(/[\s-]+/).filter((x) => x && x !== "&"); return (p.length >= 2 ? p[0][0] + p[1][0] : s.slice(0, 2)).toUpperCase(); };

// ── L'écran ────────────────────────────────────────────────────────────────────
// `ou` : où l'on est (« Entre potes », ou le nom du tournoi). `outils` : boutons du haut. `bas` : l'action principale.
// `focus` : sous-écran ouvert par un bouton, le lecteur d'écran repart de son titre.
export const Ecran = ({ titre, ou = "Entre potes", onRetour, retour = "Retour", outils = null, bas = null, focus = false, children }) => {
  const h1 = useRef(null);
  useEffect(() => { if (focus) h1.current?.focus({ preventScroll: true }); }, [focus]);
  return (
    <div className="rf tn tn-ecran">
      <div className="tn-haut">
        {onRetour && <button type="button" className="tn-retour" onClick={onRetour}><ChevronLeft size={22} aria-hidden="true"/>{retour}</button>}
        <span className="tn-ou">{ou}</span>{outils}
      </div>
      <h1 className="tn-h1" ref={h1} tabIndex={-1}>{titre}</h1>
      {children}
      {bas && <div className="tn-bas">{bas}</div>}
    </div>
  );
};
export const Outil = ({ Icone, nom, court = false, ...reste }) => <button type="button" className="tn-outil" aria-label={court ? undefined : nom} {...reste}><Icone size={21} aria-hidden="true"/>{court && nom}</button>;
export const Action = ({ children, seconde = false, inactive = false, onClick, ...reste }) => (
  <button type="button" className={`tn-action${seconde ? " seconde" : ""}`} aria-disabled={inactive || undefined} onClick={inactive ? undefined : onClick} {...reste}>{children}{!seconde && <ChevronRight size={22} aria-hidden="true"/>}</button>
);

// `sur` : les mots en capitales au-dessus du titre. `image` : décor.
export const Panneau = ({ sur = [], titre, texte, image, prioritaire = true, children }) => (
  <section className="tn-panneau">
    <div><p className="tn-sur">{sur.filter(Boolean).map((t) => <span key={t}>{t}</span>)}</p>
      <h2 className={`tn-gros${typeof titre === "string" && titre.length > 22 ? " long" : ""}`}>{titre}</h2>{texte && <p>{lier(texte)}</p>}</div>
    {image && <Illustration nom={image} sizes="104px" prioritaire={prioritaire}/>}
    {children && <div className="tn-plein">{children}</div>}
  </section>
);

// Une ligne qu'on touche en entier, ou une ligne d'information.
export const Rangee = ({ marque, image, titre, sous, action, onClick, cible, moi = false }) => {
  const C = onClick ? "button" : "div";
  return (
    <C className={`tn-rang${moi ? " moi" : ""}`} data-cible={cible} {...(onClick ? { type: "button", onClick } : {})}>
      <span className="tn-marque" aria-hidden={image ? "true" : undefined}>{image ? <Illustration nom={image} sizes="52px"/> : marque}</span>
      <span className="tn-corps"><span className="tn-titre">{titre}</span>{sous && <span className="tn-sous">{lier(sous)}</span>}</span>
      <span className="tn-fait">{action}</span>
    </C>
  );
};
export const Contre = ({ a, b }) => <span className="tn-contre"><span>{a}</span>{"\u00a0"}<i aria-hidden="true">/</i><span className="rf-cache"> contre </span> <span>{b}</span></span>;

// ── Les équipes ────────────────────────────────────────────────────────────────
export const Avatar = ({ nom, photo, taille = 38 }) => {
  const [cassee, setCassee] = useState(null);   // la photo qui ne s'affiche pas : on revient aux initiales
  return <span className="tn-avatar" aria-hidden="true" style={{ "--tn-a": `${taille}px` }}>{photo && photo !== cassee ? <img src={photo} alt="" onError={() => setCassee(photo)}/> : initiales(nom)}</span>;
};
export const Equipe = ({ c, id, sous, taille }) => {
  const j = c.equipe(id); if (!j) return <span>À définir</span>;
  return <button type="button" className="tn-qui" onClick={() => c.voirEquipe(id)}><Avatar nom={j.nom} photo={c.photos[id]} taille={taille}/><span>{j.nom}{sous && <small>{sous}</small>}</span></button>;
};

// La règle de classement, écrite une seule fois.
export const ReglesPoule = ({ mots }) => <Deplier titre={`Comment les ${mots} sont-${mots === "équipes" ? "elles classées" : "ils classés"} ?`}><ol className="tn-etapes"><li>Le nombre de victoires</li><li>La confrontation directe entre les {mots} à égalité</li><li>Le moins de défaites</li><li>La différence de manches<small>Manches gagnées moins manches perdues.</small></li><li>Un barrage en 701, si l'égalité touche une place qualificative</li></ol></Deplier>;

export const Compteur = ({ titre, sous, valeur, min, max, onChange, noms }) => (
  <div className="tn-compteur">
    <div style={{ display: "block" }}><b className="tn-titre">{titre}</b>{sous && <span className="tn-sous">{sous}</span>}</div>
    <div role="group" aria-label={titre}>
      <button type="button" className="tn-pas" aria-label={noms[0]} aria-disabled={valeur <= min || undefined} onClick={() => valeur > min && onChange(valeur - 1)}><Minus size={20} aria-hidden="true"/></button>
      <output aria-live="polite">{valeur}</output>
      <button type="button" className="tn-pas" aria-label={noms[1]} aria-disabled={valeur >= max || undefined} onClick={() => valeur < max && onChange(valeur + 1)}><Plus size={20} aria-hidden="true"/></button>
    </div>
  </div>
);
export const Choix = ({ nom, liste, actif, onChange, un = false }) => (
  <div className={`tn-choix${un ? " un" : ""}`} role="group" aria-label={nom}>
    {liste.map(([cle, titre, sous]) => <button key={cle} type="button" aria-pressed={cle === actif} onClick={() => onChange(cle)}><b>{titre}</b>{sous && <small>{sous}</small>}</button>)}
  </div>
);

// ── Les sous-écrans ────────────────────────────────────────────────────────────
// « Voir toutes les rencontres », une poule, l'arbre… : même page, même adresse. Le « Retour » du téléphone
// les ferme, et l'écran d'avant se retrouve à la même hauteur, avec le même bouton sous le doigt.
export const useSous = (page) => {
  const [pile, setPile] = useEtatEcran(page, "sous", []), avant = useRef(null), sous = pile[pile.length - 1] || null, n = pile.length;
  const ouvrir = useCallback((nom) => setPile((p) => [...p, { nom, y: window.scrollY, de: document.activeElement?.closest?.("[data-cible]")?.dataset.cible || null }]), [setPile]);
  const fermer = useCallback(() => setPile((p) => { avant.current = p[p.length - 1] || null; return p.slice(0, -1); }), [setPile]);
  const vider = useCallback(() => setPile((p) => (p.length ? [] : p)), [setPile]);
  const premier = useRef(true);
  useLayoutEffect(() => {
    if (premier.current) { premier.current = false; return; }
    const r = avant.current; avant.current = null;
    try { window.scrollTo(0, r ? r.y : 0); } catch { /* rien */ }
    if (r?.de) document.querySelector(`[data-cible="${CSS.escape(r.de)}"]`)?.focus({ preventScroll: true });
  }, [n]);
  useEffect(() => (n ? inscrireFenetre(fermer) : undefined), [n, fermer]);
  return { sous: sous?.nom || null, ouvrir, fermer, vider };
};
