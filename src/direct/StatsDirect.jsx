// ── ONGLET « STATS » : les deux joueurs côte à côte ────────────────────────────
// Les chiffres viennent de l'état du match (etat.js), jamais d'un second calcul sur le match entier.
// Une barre plus longue veut dire « plus », pas « mieux » : aucun camp n'est mis en avant.
import { useState } from "react";
import { Trophy } from "lucide-react";
import { Avatar } from "../refonte/Avatar";
import { Deplier, Segments, Vide } from "../profil/Composants";
import { VIDE, compte, nombre } from "../profil/formats.js";
import { Repere, nomsDe, sansDetail } from "./ManchesDirect";
import "./onglets.css";

// Un joueur sur UNE manche. `complet` : toutes ses volées de la manche sont là, sinon les comptes
// seraient trop bas et on écrit « — ».
const surManche = (match, m, i) => {
  const vs = m.volees.filter((v) => v.joueur === i), j = match.joueurs[i];
  let reste = match.depart;
  const suivies = vs.every((v) => { const ok = v.resteAvant === reste; reste = v.reste; return ok; });
  const auBout = m.terminee ? m.gagnant === i && reste === 0 : vs.length > 0 && reste === j.reste;
  const complet = i !== match.bot && suivies && (j.stats.complet || auBout), auMoins = (n) => (complet ? vs.filter((v) => v.marque >= n).length : null);
  return { complet, vs, moyenne: m.moyennes[i], volees: complet ? vs.length : null, points: complet ? vs.reduce((s, v) => s + v.marque, 0) : null, busts: complet ? vs.filter((v) => v.bust).length : null,
    meilleure: complet && vs.length ? Math.max(...vs.map((v) => v.marque)) : null, s180: auMoins(180), s140: auMoins(140), s100: auMoins(100), s60: auMoins(60),
    finition: m.gagnant === i ? m.finition : null, reste: m.terminee ? (complet ? reste : null) : j.reste };
};
const fins = ({ reussies, tentees }) => (reussies === null || tentees === null || reussies > tentees ? VIDE : `${nombre(reussies)} sur ${nombre(tentees)}`);

// Sur les manches qu'il a gagnées, et seulement si le compte de CHACUNE est sûr.
const parManche = (match, i) => {
  const l = match.manches.filter((m) => m.gagnant === i && m.finition !== null && m.flechettes[i] !== null);
  return l.length > 0 && l.length === match.joueurs[i].manches ? l.reduce((s, m) => s + m.flechettes[i], 0) / l.length : null;
};

// [libellé, valeurs des deux joueurs, décimales, sans barre]
const lignesDe = (match, m) => {
  const s = m ? [0, 1].map((i) => surManche(match, m, i)) : match.joueurs.map((j) => ({ ...j.stats, manches: j.manches, reste: j.reste }));
  const deux = (f) => [f(s[0]), f(s[1])], enJeu = match.etape === "en_cours" && (!m || !m.terminee);
  return [
    ["Moyenne par volée", deux((x) => x.moyenne), 1],
    !m && ["9 premières fléchettes", deux((x) => x.first9), 1],
    ["Meilleure volée", deux((x) => x.meilleure)],
    ["180", deux((x) => x.s180)],
    ["140 et plus", deux((x) => x.s140)],
    ["100 et plus", deux((x) => x.s100)],
    ["60 et plus", deux((x) => x.s60)],
    !m && ["Manches gagnées", deux((x) => x.manches)],
    !m && ["Fins réussies", deux((x) => fins(x.finitions)), 0, true],
    m ? ["Finition", deux((x) => x.finition), 0, true] : ["Meilleure finition", deux((x) => x.finitions.meilleure)],
    !m && ["Fléchettes par manche gagnée", [parManche(match, 0), parManche(match, 1)], 1],
    ["Volées jouées", deux((x) => x.volees)],
    ["Points marqués", deux((x) => x.points)],
    ["Busts", deux((x) => x.busts)],
    enJeu && ["Reste actuel", deux((x) => x.reste), 0, true],
  ].filter(Boolean);
};

const Case = ({ v, max, decimales, cote }) => (
  <td className={cote}>
    <b>{typeof v === "string" ? v : nombre(v, decimales)}</b>
    {max > 0 && v !== null && <span className="do-barre" aria-hidden="true"><i style={{ width: `${(v / max) * 100}%` }}/></span>}
  </td>
);
const Comparaison = ({ match, m, noms, photos, periode }) => (
  <table className="do-compare">
    <caption className="pf-mini">{periode}</caption>
    <thead><tr>
      {match.joueurs.flatMap((j, i) => [
        i === 1 && <td key="milieu"/>,
        <th key={i} scope="col" className={i ? "d" : "g"}><Avatar joueur={{ pseudo: j.pseudo, photo: photos?.[j.id] }}/><span><Repere joueur={i}/> {noms[i]}</span>{match.bot === i && <small>Bot</small>}</th>,
      ])}
    </tr></thead>
    <tbody>
      {lignesDe(match, m).map(([nom, [a, b], decimales = 0, sansBarre]) => {
        const max = sansBarre ? 0 : Math.max(a ?? 0, b ?? 0);
        return <tr key={nom}><Case v={a} max={max} decimales={decimales} cote="g"/><th scope="row">{nom}</th><Case v={b} max={max} decimales={decimales} cote="d"/></tr>;
      })}
    </tbody>
  </table>
);

const CinqDernieres = ({ match, volees, noms }) => (
  <section className="pf-carte" aria-label="Cinq dernières volées">
    <h3 className="pf-h3">Cinq dernières volées</h3>
    <p className="pf-mini">La plus récente à droite.</p>
    {[0, 1].map((i) => {
      const l = volees.filter((v) => v.joueur === i).slice(-5);
      return (
        <div key={i} className="do-cinq">
          <p><Repere joueur={i}/> {noms[i]}</p>
          {l.length ? <ol>{l.map((v) => <li key={v.id} className={v.bust ? "bust" : v.finition ? "fin" : undefined}>{v.bust ? "Bust" : nombre(v.marque)}{v.finition && <><Trophy size={14} aria-hidden="true"/><span className="rf-cache">, gagne la manche</span></>}</li>)}</ol>
            : <p className="pf-leg">{i === match.bot ? "Volées du bot non transmises" : match.joueurs[i].stats.complet ? "Aucune volée pour l'instant" : "Volées non reçues"}</p>}
        </div>
      );
    })}
  </section>
);

// Points restants après chaque volée. Trait plein et rond pour l'un, pointillés et carré pour l'autre.
const X0 = 32, X1 = 282, Y0 = 10, Y1 = 150;
const CourbeRestes = ({ match, m, noms }) => {
  const series = [0, 1].map((i) => [match.depart, ...m.volees.filter((v) => v.joueur === i).map((v) => v.reste)]), n = Math.max(...series.map((s) => s.length)) - 1;
  const x = (k) => X0 + (k / n) * (X1 - X0), y = (r) => Y1 - (r / match.depart) * (Y1 - Y0), pas = match.depart > 501 ? 200 : 100, saut = n > 24 ? 5 : n > 9 ? 2 : 1;
  const bouts = series.map((s) => ({ v: s[s.length - 1], x: x(s.length - 1), y: y(s[s.length - 1]) }));
  // Deux restes proches : on écarte un peu les deux nombres pour qu'ils ne se recouvrent pas.
  const ecart = Math.max(0, 14 - Math.abs(bouts[0].y - bouts[1].y)) / 2, haut = bouts[0].y <= bouts[1].y ? 0 : 1;
  const resume = [0, 1].map((i) => `${noms[i]} passe de ${match.depart} à ${bouts[i].v} en ${compte(series[i].length - 1, "volée")}`).join(", ");
  return (
    <section className="pf-carte" aria-label="Évolution des restes">
      <h3 className="pf-h3">Évolution des restes · Manche {m.numero}</h3>
      <p className="pf-mini">Points restants après chaque volée.</p>
      <p className="do-legende">{noms.map((nom, i) => <span key={i}><Repere joueur={i}/> {nom} <small>({i ? "pointillés" : "trait plein"})</small></span>)}</p>
      <svg className="pf-courbe do-courbe" viewBox="0 0 320 172" role="img" aria-label={`Manche ${m.numero} : ${resume}.`}>
        {Array.from({ length: Math.floor(match.depart / pas) + 1 }, (_, k) => k * pas).map((r) => (
          <g key={r}><line x1={X0} x2={X1} y1={y(r)} y2={y(r)} stroke="var(--rf-bord)" strokeWidth="1"/><text x={X0 - 6} y={y(r) + 4} textAnchor="end">{r}</text></g>))}
        {Array.from({ length: Math.floor(n / saut) }, (_, k) => (k + 1) * saut).map((k) => <text key={k} x={x(k)} y={Y1 + 16} textAnchor="middle">{k}</text>)}
        {series.map((s, i) => <path key={i} d={s.map((r, k) => `${k ? "L" : "M"}${x(k).toFixed(1)},${y(r).toFixed(1)}`).join(" ")} fill="none" stroke={`var(--do-j${i + 1})`} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={i ? "5 4" : undefined}/>)}
        {bouts.map((b, i) => (<g key={i} stroke="var(--rf-carte)" strokeWidth="2">
          {i ? <rect x={b.x - 5} y={b.y - 5} width="10" height="10" rx="1.5" fill="var(--do-j2)"/> : <circle cx={b.x} cy={b.y} r="5.5" fill="var(--do-j1)"/>}
          <text className="do-bout" x={b.x + 9} y={b.y + 4.5 + (i === haut ? -ecart : ecart)} stroke="none">{b.v}</text></g>))}
      </svg>
    </section>
  );
};
// La manche la plus récente dont on a toutes les volées des deux joueurs, et au moins deux chacun.
const mancheATracer = (match) => [...match.manches].reverse().find((m) => [0, 1].every((i) => { const s = surManche(match, m, i); return s.complet && s.vs.length > 1; }));

// D'où viennent les chiffres d'un joueur dont toutes les volées ne sont pas là.
const Provenance = ({ match, m, noms }) => {
  const { bot } = match, humains = [0, 1].filter((i) => i !== bot && !(m ? surManche(match, m, i) : match.joueurs[i].stats).complet);
  return (<>
    {bot !== null && <p className="pf-leg">{noms[bot]} est un bot : ses volées ne sont pas transmises.{m ? "" : ` Ses chiffres viennent du scoreur, « ${VIDE} » quand ils manquent.`}</p>}
    {humains.length > 0 && <p className="pf-leg">Il manque des volées de {humains.map((i) => noms[i]).join(" et de ")}{m ? " dans cette manche." : ` : les chiffres viennent du compteur du scoreur, « ${VIDE} » quand ils manquent.`}</p>}
  </>);
};

const Stats = ({ match, photos }) => {
  const [choix, setChoix] = useState("match"), noms = nomsDe(match), { manches } = match;
  if (match.depart === null) return <Vide titre={sansDetail(match)} texte="Aucune statistique à comparer pour ce match."/>;
  if (match.joueurs.every((j) => !j.stats.volees && !j.manches)) return <Vide titre="Pas encore de statistiques" texte="Elles arrivent avec la première volée."/>;
  // Une correction du scoreur peut retirer la manche choisie : on revient alors au match entier.
  const m = manches.find((x) => String(x.numero) === choix) || null, trace = match.bot === null ? mancheATracer(match) : null;
  const periode = m ? `Manche ${m.numero}${m.terminee ? "" : match.etape === "en_cours" ? ", en cours" : ", inachevée"}` : "Tout le match, depuis le début";
  return (
    <div className="pf-col">
      {manches.length > 1 && <Segments nom="Période des statistiques" liste={[["match", "Match"], ...manches.map((x) => [String(x.numero), `Manche ${x.numero}`])]} actif={m ? choix : "match"} onChange={setChoix}/>}
      <div className="pf-carte"><Comparaison match={match} m={m} noms={noms} photos={photos} periode={periode}/></div>
      <Provenance match={match} m={m} noms={noms}/>
      <CinqDernieres match={match} volees={m ? m.volees : match.volees} noms={noms}/>
      {trace && <CourbeRestes match={match} m={trace} noms={noms}/>}
      <div className="pf-carte pf-carte-depli"><Deplier titre="Comment sont comptés ces chiffres ?">
        <ul className="do-aide">
          <li><b>Moyenne par volée</b> : points marqués pour trois fléchettes. Un bust compte zéro point.</li>
          <li><b>9 premières fléchettes</b> : la même moyenne, sur les trois premières volées de chaque manche.</li>
          <li><b>180, 140, 100 et 60</b> : un 180 compte aussi dans les trois autres lignes.</li>
          <li><b>Fins réussies</b> : manches terminées, sur toutes les volées commencées avec un reste qu'on peut finir en trois fléchettes. Les fléchettes lancées au double ne sont pas connues.</li>
          <li><b>« {VIDE} »</b> : chiffre inconnu ou pas encore possible. <b>« 0 »</b> : un vrai zéro.</li>
        </ul>
      </Deplier></div>
    </div>
  );
};

export const StatsDirect = ({ match, photos }) => (match ? <Stats key={match.id} match={match} photos={photos}/> : null);
