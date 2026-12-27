// ── LA PROGRESSION, MATCH PAR MATCH ────────────────────────────────────────────
// Un point = un match (M1, le plus ancien, à gauche). On choisit un match en touchant la courbe, avec les
// flèches du clavier, ou avec les deux boutons : le détail et l'accès au match s'écrivent dessous.
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, TrendingUp } from "lucide-react";
import { Deplier } from "../profil/Composants";
import { compte, dateCourte, nombre, signe } from "../profil/formats.js";
import { useEtatEcran } from "../profil/memoire.js";
import { MESURES, echelleDe, estCricket, pointsCourbe } from "./calculs.js";
import { Carte } from "./Pieces";

const H = 200, HAUT = 14, BAS = 26;
// Dessinée à la taille réelle de la carte : ainsi, les textes gardent 13 px sur un petit écran.
// Le cadre n'existe qu'une fois les données arrivées : on le suit par son élément, pas au montage de l'écran.
const useLargeur = () => {
  const [cadre, poser] = useState(null), [l, setL] = useState(320);
  useEffect(() => {
    if (!cadre) return undefined;
    const vue = new ResizeObserver(([e]) => setL(Math.max(200, Math.round(e.contentRect.width))));
    vue.observe(cadre); return () => vue.disconnect();
  }, [cadre]);
  return [cadre, poser, l];
};
const ecrire = (mesure, v) => { const m = MESURES[mesure]; return `${nombre(v, m.decimales)}${m.unite === "%" ? " %" : ""}`; };
const resultat = (v) => `${v.gagne ? "Victoire" : "Défaite"} ${nombre(v.moi)} – ${nombre(v.lui)} contre ${v.advPseudo}`;

// Où tombe chaque match : la même réponse pour dessiner et pour savoir quel point le doigt a touché.
const reperer = (mesure, points, nb, largeur) => {
  const { bas, haut, traits } = echelleDe(mesure, points), gauche = 14 + Math.max(...traits.map((t) => ecrire(mesure, t).length)) * 7, droite = largeur - 18;
  return { traits, gauche, droite, x: (n) => (nb > 1 ? gauche + 10 + ((n - 1) / (nb - 1)) * (droite - gauche - 10) : (gauche + droite) / 2),
    y: (v) => H - BAS - ((v - bas) / ((haut - bas) || 1)) * (H - BAS - HAUT) };
};

const Trace = ({ mesure, points, nb, largeur, choisi, survol }) => {
  const { traits, gauche, droite, x, y } = useMemo(() => reperer(mesure, points, nb, largeur), [mesure, points, nb, largeur]);
  const pas = Math.max(1, Math.ceil(nb / Math.max(2, Math.floor((droite - gauche) / 44)))), r = nb > 45 ? 0 : nb > 22 ? 3 : 4.5;
  // Entre deux points voisins, un trait plein. S'il manque un match entre eux, un trait pointillé. À une nouvelle saison, rien.
  const suites = points.reduce((l, p) => { if (!l.length || p.coupure) l.push([p]); else l.at(-1).push(p); return l; }, []);
  const chemin = (l) => l.map((p, i) => `${i ? "L" : "M"}${x(p.n).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const vu = points[survol ?? choisi];
  return (
    <svg width={largeur} height={H} viewBox={`0 0 ${largeur} ${H}`} aria-hidden="true" focusable="false">
      {traits.map((t) => <g key={t}><line x1={gauche} x2={droite} y1={y(t)} y2={y(t)} className="grille"/><text x={gauche - 8} y={y(t) + 4} textAnchor="end">{ecrire(mesure, t)}</text></g>)}
      {suites.map((l) => <g key={l[0].n}>
        {l.length > 1 && <path d={`${chemin(l)} L${x(l.at(-1).n)},${H - BAS} L${x(l[0].n)},${H - BAS} Z`} className="aire"/>}
        {l.slice(1).map((p, i) => <path key={p.n} d={chemin([l[i], p])} className={`trait${p.n - l[i].n > 1 ? " trou" : ""}`}/>)}
      </g>)}
      {points.filter((p) => p.coupure).map((p) => <line key={p.n} x1={x(p.n) - 5} x2={x(p.n) - 5} y1={HAUT} y2={H - BAS} className="saison"/>)}
      {vu && <line x1={x(vu.n)} x2={x(vu.n)} y1={HAUT} y2={H - BAS} className="repere"/>}
      {r > 0 && points.map((p) => <circle key={p.n} cx={x(p.n)} cy={y(p.v)} r={r} className="point"/>)}
      {vu && <circle cx={x(vu.n)} cy={y(vu.v)} r="7" className="point choisi"/>}
      {Array.from({ length: nb }, (_, i) => i + 1).filter((n) => (n - 1) % pas === 0).map((n) => <text key={n} x={x(n)} y={H - 8} textAnchor="middle">M{n}</text>)}
    </svg>
  );
};

export const Progression = ({ page, mode, vues, avant, mouvements, pseudo, periode, onOuvrir, versDrix }) => {
  const [voulue, setVoulue] = useEtatEcran(page, "mesure", "drix"), [match, setMatch] = useEtatEcran(page, "point", null), [tableau, setTableau] = useEtatEcran(page, "tableau", false);
  const [cadre, poser, largeur] = useLargeur(), [survol, setSurvol] = useState(null), [curseur, setCurseur] = useState(false);
  const possibles = Object.entries(MESURES).filter(([m]) => !estCricket(mode) || m === "drix" || m === "victoires"), mesure = possibles.some(([m]) => m === voulue) ? voulue : "drix";
  const points = useMemo(() => pointsCourbe(mesure, { vues, avant, mouvements: mouvements.valeur?.mouvements, pseudo }), [mesure, vues, avant, mouvements.valeur, pseudo]);
  const trouve = points.findIndex((p) => p.vue.id === match), i = trouve >= 0 ? trouve : points.length - 1, p = points[i], m = MESURES[mesure];
  const aller = (n) => setMatch(points[Math.max(0, Math.min(points.length - 1, n))].vue.id);
  // Le point le plus proche du doigt : sur 300 px, on ne vise pas un rond de 9 px.
  const proche = (e) => {
    const { x } = reperer(mesure, points, vues.length, largeur), la = e.clientX - cadre.getBoundingClientRect().left;
    return points.reduce((a, pt, k) => (Math.abs(x(pt.n) - la) < Math.abs(x(points[a].n) - la) ? k : a), 0);
  };
  const clavier = (e) => {
    const vers = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: points.length - 1 }[e.key];
    if (vers === undefined) return;
    e.preventDefault(); aller(vers);
  };
  const attend = mesure === "drix" && mouvements.etat !== "ok", manquants = vues.length - points.length;
  const valeurDe = (x) => `${ecrire(mesure, x.v)}${m.unite === "%" ? "" : ` ${m.unite}`}`;
  const precision = (x) => (mesure === "drix" ? `${signe(x.variation)} DRIX dans ce match` : mesure === "victoires" ? `${compte(x.bons, "victoire")} sur ${compte(x.sur, "match")}` : mesure === "sortie" ? `${compte(x.bons, "sortie réussie", "sorties réussies")} sur ${compte(x.sur, "volée")} à portée` : mesure === "neuf" ? `sur ${compte(x.sur, "manche mesurée", "manches mesurées")}` : null);
  return (
    <Carte titre="Progression" icone={TrendingUp} coin={
      <select className="pf-saisie st-mesure" aria-label="Mesure affichée sur la courbe" value={mesure} onChange={(e) => setVoulue(e.target.value)}>{possibles.map(([cle, x]) => <option key={cle} value={cle}>{x.nom}</option>)}</select>}>
      <p className="pf-mini">{m.dit}</p>
      {attend ? (mouvements.etat === "charge" ? <div className="pf-attente" style={{ height: H }} role="status"><span className="rf-cache">Chargement de la courbe…</span></div>
        : <div className="rf-carte rf-message" role="alert"><span>Impossible de charger l'évolution du DRIX.</span><button type="button" onClick={mouvements.relire}>Réessayer</button></div>)
        : !p ? <p className="pf-leg st-rien">{mesure === "drix" ? "Aucun match classé sur cette période." : mesure === "neuf" ? "Les 9 premières fléchettes ne sont pas encore mesurées sur ces matchs." : "Cette mesure n'existe pas sur ces matchs."}</p>
          : (<>
            <div ref={poser} className="st-courbe" role="slider" tabIndex={0} aria-label={`${m.nom}, ${periode} : choisir un match`} aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={i + 1}
              aria-valuetext={`Match ${p.n}, ${dateCourte(p.vue.date)}, ${resultat(p.vue)}, ${valeurDe(p)}${precision(p) ? `, ${precision(p)}` : ""}`} onKeyDown={clavier} onClick={(e) => aller(proche(e))} onFocus={() => setCurseur(true)} onBlur={() => setCurseur(false)}
              onPointerMove={(e) => { if (e.pointerType === "mouse") setSurvol(proche(e)); }} onPointerLeave={() => setSurvol(null)}>
              <Trace mesure={mesure} points={points} nb={vues.length} largeur={largeur} choisi={i} survol={survol}/>
            </div>
            <div className="st-point">
              <button type="button" className="rf-icone" aria-label="Match précédent" disabled={i === 0} onClick={() => aller(i - 1)}><ChevronLeft size={24} aria-hidden="true"/></button>
              {/* Au curseur, aria-valuetext dit déjà tout ; les deux boutons, eux, n'ont que cette annonce. */}
              <p aria-live={curseur ? "off" : "polite"}><b>{valeurDe(p)}</b><span>M{p.n} · {dateCourte(p.vue.date)}</span><span>{resultat(p.vue)}</span>{precision(p) && <small>{precision(p)}</small>}</p>
              <button type="button" className="rf-icone" aria-label="Match suivant" disabled={i === points.length - 1} onClick={() => aller(i + 1)}><ChevronRight size={24} aria-hidden="true"/></button>
            </div>
            <button type="button" className="rf-bouton contour plein" onClick={() => onOuvrir(p.vue)}>Voir le match</button>
            {manquants > 0 && <p className="pf-mini">{mesure === "drix" ? `${compte(manquants, "match")} sans point : pas de variation de DRIX enregistrée (match amical, par exemple).` : `${compte(manquants, "match")} sans point : la mesure n'existe pas pour eux.`}</p>}
            {points.some((x) => x.coupure) && <p className="pf-mini">Trait vertical : nouvelle saison, le DRIX est revenu à 1 000.</p>}
            <Deplier titre="Voir en tableau" ouvert={tableau} onBascule={setTableau}>
              {tableau && <table className="st-tableau"><caption className="rf-cache">{m.nom}, {periode}</caption>
                <thead><tr><th scope="col">Match</th><th scope="col">Résultat</th><th scope="col">{m.unite === "%" ? "Taux" : mesure === "drix" ? "DRIX" : "Points"}</th></tr></thead>
                <tbody>{[...points].reverse().map((x) => <tr key={x.n}><th scope="row">M{x.n}<small>{dateCourte(x.vue.date)}</small></th><td>{resultat(x.vue)}</td><td>{ecrire(mesure, x.v)}</td></tr>)}</tbody></table>}
            </Deplier>
          </>)}
      {mesure === "drix" && <button type="button" className="pf-lien" onClick={versDrix}>Tout l'historique DRIX</button>}
    </Carte>
  );
};
