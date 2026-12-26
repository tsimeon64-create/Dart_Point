// ── COURBES DU DRIX ET DE LA MOYENNE ───────────────────────────────────────────
// À l'ouverture : la première période qui a quelque chose à montrer. Dès que le joueur choisit
// lui-même, son choix est gardé (même s'il est vide) et retrouvé au retour sur l'écran.
import { useMemo } from "react";
import { Segments } from "./Composants";
import { courbeDrix, courbeMoyenne, estRemise, periodeDrix, periodeMoyenne } from "./courbe.js";
import { PERIODES } from "./statsJoueur.js";
import { accord, compte, nombre, signe } from "./formats.js";
import { useEtatEcran } from "./memoire.js";

const NOMS = { "7j": "sur 7 jours", "30j": "sur 30 jours", "365j": "sur un an", tout: "depuis le début" };
const XL = 40, XR = 312, YT = 8, YB = 116;

const Trace = ({ c, decimales, resume }) => {
  const px = (t) => XL + ((t - c.debut) / ((c.fin - c.debut) || 1)) * (XR - XL), py = (v) => YB - ((v - c.bas) / ((c.haut - c.bas) || 1)) * (YB - YT);
  const ligne = c.points.map((p, i) => `${i ? "L" : "M"}${px(p.t).toFixed(1)},${py(p.v).toFixed(1)}`).join(" "), fin = c.points[c.points.length - 1];
  return (
    <svg className="pf-courbe" viewBox="0 0 320 142" role="img" aria-label={resume}>
      {c.traits.map((v) => (<g key={v}><line x1={XL} x2={XR} y1={py(v)} y2={py(v)} stroke="var(--rf-bord)" strokeWidth=".8"/><text x={XL - 6} y={py(v) + 4} textAnchor="end">{nombre(v)}</text></g>))}
      <path d={`${ligne} L${px(fin.t).toFixed(1)},${YB} L${px(c.points[0].t).toFixed(1)},${YB} Z`} fill="var(--rf-action)" opacity=".12"/>
      <path d={ligne} fill="none" stroke="var(--rf-action)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
      {decimales > 0 && c.points.length <= 14 && c.points.slice(0, -1).map((p) => <circle key={p.t} cx={px(p.t)} cy={py(p.v)} r="2.4" fill="var(--rf-action)"/>)}
      <circle cx={px(fin.t)} cy={py(fin.v)} r="4" fill="var(--rf-action)"/>
      {c.reperes.map((r) => <text key={r.t} x={Math.max(XL, Math.min(XR - 6, px(r.t)))} y={136} textAnchor="middle">{r.nom}</text>)}
    </svg>
  );
};

const Cadre = ({ titre, page, cle, auto, trace, decimales = 0, unite, vide, sous }) => {
  const [choix, setChoix] = useEtatEcran(page, `periode-${cle}`, null);
  const periode = choix || auto;
  const c = useMemo(() => trace(periode), [trace, periode]);
  const vals = c?.points.map((p) => p.v) || [];
  return (
    <section className="pf-carte" aria-label={titre}>
      <div className="pf-entre"><h2 className="pf-h2">{titre}</h2>{c && c.variation !== null && <p style={{ fontWeight: 800 }}>{signe(c.variation, decimales)} {unite(c.variation)} <span className="pf-mini">{NOMS[periode]}</span></p>}</div>
      {c ? (<>
        {sous?.(c) && <p className="pf-mini">{sous(c)}</p>}
        <Trace c={c} decimales={decimales} resume={`${titre} ${NOMS[periode]} : de ${nombre(vals[0], decimales)} à ${nombre(vals[vals.length - 1], decimales)}. Plus bas ${nombre(Math.min(...vals), decimales)}, plus haut ${nombre(Math.max(...vals), decimales)}.`}/>
      </>) : <p className="pf-leg" style={{ padding: "14px 0" }}>{vide(periode)}</p>}
      <Segments nom={`Période : ${titre}`} liste={PERIODES.map((p) => [p.cle, p.nom])} actif={periode} onChange={setChoix}/>
      {!choix && periode !== "7j" && c && <p className="pf-mini" style={{ marginTop: 8 }}>Pas assez de matchs sur une période plus courte : voici l'évolution {NOMS[periode]}.</p>}
    </section>
  );
};

export const CourbeDrix = ({ mouvements, doute, actuel, page }) => {
  const auto = useMemo(() => periodeDrix(mouvements), [mouvements]);
  const trace = useMemo(() => (p) => { const c = courbeDrix(mouvements, actuel, p, Date.now(), doute); return c?.nb ? c : null; }, [mouvements, actuel, doute]);
  return <Cadre titre="Évolution du DRIX" page={page} cle="drix" auto={auto} trace={trace} unite={() => "DRIX"}
    sous={(c) => (c.saison ? "Le DRIX est revenu à 1 000 au début de la saison : ce retour n'est pas compté dans l'écart." : null)}
    vide={(p) => (mouvements.some((m) => !estRemise(m)) ? `Aucun mouvement de DRIX ${NOMS[p]}.` : "La courbe commencera au premier match classé.")}/>;
};
export const CourbeMoyenne = ({ matchs, page }) => {
  const auto = useMemo(() => periodeMoyenne(matchs), [matchs]);
  const trace = useMemo(() => (p) => courbeMoyenne(matchs, p), [matchs]);
  return <Cadre titre="Évolution de la moyenne" page={page} cle="moyenne" auto={auto} trace={trace} decimales={1} unite={(v) => accord(Number(v.toFixed(1)), "point")}
    sous={(c) => `Moyenne par match : un repère par ${c.unite} joué, ${compte(c.nb, "match")}. L'écart affiché va du premier au dernier repère.`}
    vide={(p) => `Pas assez de matchs ${NOMS[p]} : il faut au moins deux jours de jeu.`}/>;
};
