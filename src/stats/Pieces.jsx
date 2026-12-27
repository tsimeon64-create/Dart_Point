// ── PETITES PIÈCES DE « MES STATISTIQUES » ─────────────────────────────────────
import { useId } from "react";
import { ChevronRight } from "lucide-react";
import { Illustration } from "../refonte/Illustration";
import { Pastille } from "../profil/Composants";
import { compte, dateCourte, nombre, signe } from "../profil/formats.js";
import { entre, modeDe } from "./calculs.js";

// `image` : une illustration du dossier refonte, muette. Une seule par carte, jamais autour des chiffres.
export const Carte = ({ titre, icone: Icone, image, note, coin, classe = "", children }) => {
  const id = useId();
  return (
    <section className={`pf-carte st-carte ${classe}`} aria-labelledby={id}>
      <div className="st-tete">
        {image && <Illustration nom={image} sizes="48px"/>}{Icone && <Icone size={24} aria-hidden="true" className="st-orange"/>}
        <h2 className="pf-h2" id={id}>{titre}</h2>{coin}
      </div>
      {note && <p className="pf-mini">{note}</p>}
      {children}
    </section>
  );
};
export const Grand = ({ valeur, nom, children }) => <p className="st-grand"><strong>{valeur}</strong> <span>{nom}</span>{children}</p>;

// L'écart avec la période d'avant. Le signe porte le sens, la couleur ne fait que l'aider.
export const Ecart = ({ v, decimales = 0, unite = "" }) => {
  if (v == null) return null;
  const n = Number(v.toFixed(decimales));
  return <small className={`st-ecart${n > 0 ? " plus" : n < 0 ? " moins" : ""}`}>{n ? signe(n, decimales) : "="}{n && unite ? ` ${unite}` : ""}<span className="rf-cache"> par rapport à la période d'avant</span></small>;
};

// Les matchs auxquels ces écarts sont comparés, avec leurs dates : partout où un écart est montré, et là seulement.
export const Avant = ({ precedents: p, ecarts, classe = "" }) => {
  const n = ecarts.filter((x) => x != null).length;
  if (!p || !n) return null;
  return <p className={`pf-mini ${classe}`}>{n > 1 ? "Écarts comparés" : "Écart comparé"} {p.duels.length > 1 ? `aux ${compte(p.duels.length, "match")}` : "au match"} d'avant, {entre(p.debut, p.fin)}.</p>;
};

// Une barre : le nom, la longueur, le nombre. Le nombre est écrit : la barre n'est qu'une aide.
export const Barre = ({ part }) => <span className="st-barre" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, part))}%` }}/></span>;

export const Variation = ({ v, variation }) => (variation != null
  ? <small className={`pf-variation${variation > 0 ? " plus" : variation < 0 ? " moins" : ""}`}>{signe(variation)} DRIX</small> : v.duel.type === "amical" ? <small>Amical</small> : null);

// Un match sur une ligne ; toute la ligne ouvre son détail.
export const LigneMatch = ({ v, variation, onOuvrir }) => (
  <li>
    <button type="button" className="st-ligne" onClick={() => onOuvrir(v)}>
      <Pastille gagne={v.gagne}/>
      <span className="st-qui"><span className="rf-cache">{v.gagne ? "Victoire" : "Défaite"} contre </span><b>{v.advPseudo}</b><small>{dateCourte(v.date)} · {modeDe(v.duel)}</small></span>
      <span className="st-fin"><b>{nombre(v.moi)} – {nombre(v.lui)}</b><Variation v={v} variation={variation}/></span>
      <ChevronRight size={18} aria-hidden="true"/>
    </button>
  </li>
);

// Un record ouvre son match. Sans match précis (journée, mois), ce n'est pas un bouton.
export const LigneRecord = ({ nom, r, decimales = 0, unite = "", quand, onOuvrir }) => {
  if (!r) return null;
  const { vue, valeur, manche, fois } = r;
  const quoi = quand || (vue && `${fois > 1 ? `${nombre(fois)} fois, d'abord le` : "Le"} ${dateCourte(vue.date)}, contre ${vue.advPseudo}${manche != null && vue.manches.length > 1 ? `, manche ${manche + 1}` : ""}`);
  const dedans = <><span className="st-qui"><b>{nom}</b><small>{quoi}</small></span><span className="st-fin"><b className="st-valeur">{nombre(valeur, decimales)}{unite}</b></span></>;
  return <li>{vue ? <button type="button" className="st-ligne" onClick={() => onOuvrir(vue)}>{dedans}<span className="rf-cache">, voir le match</span><ChevronRight size={18} aria-hidden="true"/></button> : <div className="st-ligne">{dedans}</div>}</li>;
};
export const Liste = ({ children }) => <ul className="st-liste">{children}</ul>;
