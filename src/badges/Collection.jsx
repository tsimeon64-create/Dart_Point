// ── LA COLLECTION DE BADGES : compteur, filtres, les plus proches, familles, détail ──
// Mon profil : mes chiffres et mes dates. La fiche d'un autre joueur : gagné ou non, et la condition, rien de plus.
import { useEffect, useId, useState } from "react";
import { Check, Lock } from "lucide-react";
import { sbJ } from "../AppJoueurs";
import { Fenetre, Segments } from "../profil/Composants";
import { compte, dateLongue, nombre, pourcent } from "../profil/formats.js";
import { ALL_BADGES, BADGE_CATS } from "./regles.js";
import { Medaille } from "./Medaille";
import { jourDuBadge, noteDe, plusProches, progresDe } from "./progres.js";
import "./badges.css";

export const nomFamille = (c) => c.label.replace(/^[^\p{L}]+/u, "");   // sans l'emoji du début
const familleDe = (b) => nomFamille(BADGE_CATS.find((c) => c.id === b.cat));
const surTotal = (p) => `${nombre(p.n)} sur ${nombre(p.sur)}`;
const Barre = ({ part, nom, texte }) => (
  <span className="bg-barre" role="progressbar" aria-label={nom} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(part * 100)} aria-valuetext={texte}><span style={{ width: `${part * 100}%` }}/></span>
);

// ── Une médaille de la grille ──────────────────────────────────────────────────
const Case = ({ b, ok, p, onOuvrir }) => (
  <li><button type="button" className={`bg-case${ok ? " acquis" : ""}`} aria-haspopup="dialog" onClick={() => onOuvrir(b)}>
    <span className="bg-image"><Medaille b={b} size={null} unlocked={ok}/>{!ok && <span className="bg-cadenas" aria-hidden="true"><Lock size={14} strokeWidth={2.6}/></span>}</span>
    <b>{b.nom}</b>
    <span className="bg-etat">{ok ? <><Check size={14} strokeWidth={3} aria-hidden="true"/>Obtenu</> : p ? <><span className="rf-cache">Verrouillé, </span>{surTotal(p)}</> : "Verrouillé"}</span>
  </button></li>
);

// ── Le détail d'un badge ───────────────────────────────────────────────────────
// Le jour vient des vrais matchs, ou d'une ligne de la base. Sans trace sûre, on l'écrit.
const Quand = ({ b, joueur, duels, valeurs }) => {
  const [lu, setLu] = useState({ etat: "attente" });
  useEffect(() => {
    let vivant = true;
    const poser = (x) => { if (vivant) setLu(x); }, r = duels ? jourDuBadge(b, { joueur, duels, valeurs }) : null;
    if (!r?.chemin) Promise.resolve().then(() => poser({ etat: "ok", date: r }));
    else sbJ(r.chemin).then((l) => poser({ etat: "ok", date: Number(l?.[0]?.date) || null }), () => poser({ etat: "panne" }));
    return () => { vivant = false; };
  }, [b, joueur, duels, valeurs]);
  return <p className="bg-date" role="status">{lu.etat === "attente" ? "Je cherche la date…" : lu.etat === "panne" ? "La date n'a pas pu être lue." : lu.date ? `Condition remplie le ${dateLongue(lu.date)}` : "Date non enregistrée"}</p>;
};
const Detail = ({ b, ok, valeurs, joueur, duels, estMoi, onFermer }) => {
  const p = estMoi && !ok ? progresDe(b, valeurs) : null, note = noteDe(b), reste = p && p.sur - p.n;
  return (
    <Fenetre titre={b.nom} onFermer={onFermer} classe="bg-detail">
      <span className="bg-grande"><Medaille b={b} size={null} unlocked={ok}/></span>
      <p className={`bg-statut${ok ? " acquis" : ""}`}>{ok ? <><Check size={18} strokeWidth={3} aria-hidden="true"/>Badge obtenu</> : <><Lock size={17} strokeWidth={2.4} aria-hidden="true"/>À débloquer</>}</p>
      {ok && estMoi && <Quand b={b} joueur={joueur} duels={duels} valeurs={valeurs}/>}
      <div className="bg-condition"><p className="pf-mini">{familleDe(b)}</p><p><b>{b.desc}</b></p>{note && <p className="pf-leg">{note}</p>}
        {b.cat === "drix" && <p className="pf-leg">C'est un succès : une fois obtenu, il reste. Ton grade, lui, suit tes DRIX du moment.</p>}</div>
      {p && <div className="bg-avance"><Barre part={p.part} nom={`Progression : ${b.nom}`} texte={surTotal(p)}/>
        <p><b>{p.record ? `${p.record} : ${surTotal(p)}` : surTotal(p)}</b>{p.cumul && reste > 0 && <span>Encore {compte(reste, ...p.unite)}</span>}</p></div>}
    </Fenetre>
  );
};

// acquis : les identifiants gagnés. valeurs : les compteurs (voir regles.js). duels : pour retrouver les dates.
// children : ce qui se range juste sous le compteur (niveau, palmarès).
export const Collection = ({ joueur, acquis, valeurs, duels, estMoi = false, children }) => {
  const [etat, setEtat] = useState("tous"), [famille, setFamille] = useState(""), [ouvert, setOuvert] = useState(null), id = useId();
  const faits = new Set(acquis), total = ALL_BADGES.length, n = ALL_BADGES.filter((b) => faits.has(b.id)).length, part = Math.round(n / total * 100);
  const garde = (b) => (etat === "tous" || (etat === "obtenus") === faits.has(b.id)), dans = (c) => ALL_BADGES.filter((b) => b.cat === c.id);
  const familles = BADGE_CATS.filter((c) => !famille || c.id === famille).map((c) => ({ c, tous: dans(c), vus: dans(c).filter(garde) })).filter((f) => f.vus.length);
  const proches = estMoi && etat !== "obtenus" && !famille ? plusProches(valeurs, acquis) : [];
  return (
    <div className="bg-collection">
      <section className="pf-carte bg-tete" aria-labelledby={id}>
        <h2 className="pf-h2" id={id}>{estMoi ? "Ma collection" : "Sa collection"}</h2>
        <p className="bg-compte"><span><strong>{nombre(n)}</strong> {n > 1 ? "badges" : "badge"} sur {nombre(total)}</span><b>{pourcent(part)}</b></p>
        <Barre part={n / total} nom="Badges obtenus" texte={`${nombre(n)} sur ${nombre(total)}, ${pourcent(part)}`}/>
        {children}
      </section>
      <div className="bg-filtres">
        <Segments nom="Badges à afficher" actif={etat} onChange={setEtat} liste={[["tous", "Tous"], ["obtenus", `Obtenus ${nombre(n)}`], ["verrouilles", `À débloquer ${nombre(total - n)}`]]}/>
        <select className="pf-saisie" aria-label="Famille de badges" value={famille} onChange={(e) => setFamille(e.target.value)}>
          <option value="">Toutes les familles</option>
          {BADGE_CATS.map((c) => <option key={c.id} value={c.id}>{nomFamille(c)}</option>)}
        </select>
      </div>
      {proches.length > 0 && (
        <section aria-label="Les plus proches"><h3 className="bg-famille">{proches.length > 1 ? "Les plus proches" : "Le plus proche"}</h3>
          <ul className="bg-proches">{proches.map(({ b, p }) => (
            <li key={b.id}><button type="button" aria-haspopup="dialog" onClick={() => setOuvert(b)}>
              <Medaille b={b} size={54} unlocked={false}/>
              <span className="bg-proche"><b>{b.nom}</b><Barre part={p.part} nom={`Progression : ${b.nom}`} texte={surTotal(p)}/><span>{surTotal(p)} · encore {compte(p.sur - p.n, ...p.unite)}</span></span>
            </button></li>))}</ul>
        </section>
      )}
      {familles.map(({ c, tous, vus }) => (
        <section key={c.id} aria-label={nomFamille(c)}>
          <h3 className="bg-famille">{nomFamille(c)}<span>{nombre(tous.filter((b) => faits.has(b.id)).length)} sur {nombre(tous.length)}</span></h3>
          <ul className="bg-grille">{vus.map((b) => <Case key={b.id} b={b} ok={faits.has(b.id)} p={estMoi ? progresDe(b, valeurs) : null} onOuvrir={setOuvert}/>)}</ul>
        </section>
      ))}
      {!familles.length && <p className="pf-leg bg-rien" role="status">{etat === "obtenus" ? `Aucun badge obtenu${famille ? " dans cette famille" : ""} pour l'instant.` : "Tout est déjà obtenu ici, bravo !"}</p>}
      {ouvert && <Detail key={ouvert.id} b={ouvert} ok={faits.has(ouvert.id)} valeurs={valeurs} joueur={joueur} duels={duels} estMoi={estMoi} onFermer={() => setOuvert(null)}/>}
    </div>
  );
};
