// ── ONGLET « MANCHES » : toutes les volées, manche par manche ──────────────────
// Quatre cas à ne jamais confondre dans une case : « 0 » (rien marqué), « Bust », vide (pas encore
// joué) et « — » (volée jouée mais jamais reçue : toujours le cas d'un bot).
import { useRef, useState } from "react";
import { ArrowDown, Trophy } from "lucide-react";
import { Deplier, Vide, VoirPlus } from "../profil/Composants";
import { VIDE, compte, nombre } from "../profil/formats.js";
import "./onglets.css";

// Deux joueurs au même pseudo : on les distingue, comme le récit du match.
export const nomsDe = ({ joueurs: [a, b] }) => (a.pseudo === b.pseudo ? [`${a.pseudo} (joueur 1)`, `${b.pseudo} (joueur 2)`] : [a.pseudo, b.pseudo]);
// Rond orange ou carré bleu : la forme suffit à qui ne voit pas les couleurs.
export const Repere = ({ joueur }) => <i className={`do-repere j${joueur + 1}`} aria-hidden="true"/>;
export const sansDetail = (match) => (/cricket/i.test(match.mode) ? "Le détail du Cricket n'est pas encore transmis en direct" : "Le détail de ce jeu n'est pas encore transmis en direct");
const heure = (t) => (t ? new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : null);

// Les volées d'un joueur dans une manche. Un reste qui ne s'enchaîne pas = une volée jamais reçue.
const colonne = (m, joueur, depart) => {
  let attendu = depart;
  return m.volees.filter((v) => v.joueur === joueur).flatMap((v) => { const trou = v.resteAvant !== attendu; attendu = v.reste; return trou ? [null, v] : [v]; });
};
const genre = (v) => (v.bust ? "bust" : v.marque === 180 ? "v180" : v.marque >= 140 ? "v140" : v.marque >= 100 ? "v100" : "");

const Tableau = ({ match, m, noms, derniere }) => {
  const cols = [0, 1].map((i) => colonne(m, i, match.depart)), lignes = Math.max(cols[0].length, cols[1].length);
  const cases = (k, i) => {
    const v = cols[i][k], cle = `${i}-${k}`;
    if (!v) {
      const jouee = v === null || i === match.bot || (!match.joueurs[i].stats.complet && k < cols[1 - i].length - 1), t = jouee ? VIDE : "";
      return [<td key={`r${cle}`} className="do-reste">{t}</td>, <td key={`v${cle}`} className="do-reste">{t}</td>];
    }
    const fin = v.id === match.derniere?.id;
    return [
      <td key={`r${cle}`} className={`do-reste${v.finition ? " fin" : ""}`}>{nombre(v.reste)}</td>,
      <td key={`v${cle}`} className={`do-volee ${genre(v)}${fin ? " derniere" : ""}`} {...(fin ? { ref: derniere, tabIndex: -1 } : {})}>
        <span>{v.bust ? "Bust" : nombre(v.marque)}</span>{fin && <span className="rf-cache"> (dernière volée)</span>}</td>,
    ];
  };
  const rang = (k) => { const [r1, v1] = cases(k, 0), [r2, v2] = cases(k, 1); return <tr key={k}>{r1}{v1}{v2}{r2}</tr>; };
  return (
    <table className="do-volees">
      <caption className="rf-cache">Manche {m.numero}, volée par volée : points marqués et reste de chaque joueur</caption>
      <thead>
        <tr>{noms.map((nom, i) => <th key={i} colSpan={2} scope="colgroup"><Repere joueur={i}/> {nom}</th>)}</tr>
        <tr><th scope="col">Reste</th><th scope="col">Volée</th><th scope="col">Volée</th><th scope="col">Reste</th></tr>
      </thead>
      <tbody>
        <tr className="do-depart"><td>{nombre(match.depart)}</td><td colSpan={2}>départ</td><td>{nombre(match.depart)}</td></tr>
        {Array.from({ length: lignes }, (_, k) => rang(k))}
      </tbody>
      <tfoot><tr>{[0, 1].map((i) => <td key={i} colSpan={2}>Moyenne <b>{nombre(m.moyennes[i], 1)}</b></td>)}</tr></tfoot>
    </table>
  );
};

const Etat = ({ match, m, noms }) => {
  if (m.gagnant !== null) return <><Trophy size={16} aria-hidden="true"/> Gagnée par {noms[m.gagnant]}</>;
  if (m.terminee) return "Terminée, gagnant non transmis";
  if (match.etape === "en_cours") return <><i className="do-direct" aria-hidden="true"/> En cours</>;
  return match.etape === "interrompu" ? "Interrompue" : "Arrêtée avant la fin";
};

const Manche = ({ match, m, noms, ouvert, onBascule, derniere }) => {
  const [v] = m.volees, autre = m.volees.find((x) => x.joueur !== v?.joueur), fin = m.volees.find((x) => x.finition);
  const debutVu = v && match.bot === null && v.resteAvant === match.depart && (!autre || autre.resteAvant === match.depart);
  const decisive = match.manche.decisive && m.numero === match.manche.numero;
  return (
    <div className="pf-carte pf-carte-depli">
      <Deplier ouvert={ouvert} onBascule={onBascule} titre={<span className="do-manche"><b>Manche {m.numero}{decisive && " · décisive"}</b><span className={m.gagnant !== null ? "gagnee" : undefined}><Etat match={match} m={m} noms={noms}/></span></span>}>
        <Tableau match={match} m={m} noms={noms} derniere={derniere}/>
        <p className="pf-leg do-pied">
          {debutVu && `${noms[v.joueur]} a commencé. `}
          {fin && `${noms[fin.joueur]} termine à ${fin.marque}${fin.flechettes ? `, en ${compte(fin.flechettes, "fléchette")}` : ""}. `}
          {fin && fin.flechettes === null && m.moyennes[fin.joueur] === null && "Moyenne inconnue : le nombre de fléchettes de la fin n'est pas transmis."}
        </p>
      </Deplier>
    </div>
  );
};

// Volée par volée, la plus récente en haut, avec l'heure : l'ordre exact, que les deux colonnes ne montrent pas.
const raconter = (v) => {
  if (v.bust) return `fait un bust${v.score === null ? "" : ` avec ${v.score}`}, reste à ${nombre(v.reste)}`;
  if (v.finition) return `termine à ${v.marque} et gagne la manche`;
  return `${v.marque === 0 ? "ne marque pas" : `marque ${compte(v.marque, "pt")}`}, reste ${nombre(v.reste)}`;
};
const Historique = ({ match, noms }) => {
  const [ouvert, setOuvert] = useState(false), [n, setN] = useState(30), liste = ouvert ? [...match.volees].reverse() : [];
  return (
    <div className="pf-carte pf-carte-depli">
      <Deplier titre="Historique des volées" ouvert={ouvert} onBascule={setOuvert}>
        <ol className="do-histoire">
          {liste.slice(0, n).map((v) => (
            <li key={v.id}><Repere joueur={v.joueur}/>
              <p><b>{noms[v.joueur]}</b> {raconter(v)}<small>{[`manche ${v.manche}`, heure(v.date)].filter(Boolean).join(" · ")}</small></p></li>
          ))}
        </ol>
        <VoirPlus reste={liste.length - n} onClick={() => setN((x) => x + 60)}/>
      </Deplier>
    </div>
  );
};

const Manches = ({ match }) => {
  const { manches, volees, auTour, etape, bot, partiel } = match, noms = nomsDe(match), fin = manches[manches.length - 1];
  // Ouvertes d'office : la manche en cours à l'arrivée, puis les suivantes. Aucune ne se referme toute
  // seule pendant la lecture. Un choix du joueur passe avant.
  const [depuis] = useState(fin?.numero ?? 1), [choix, setChoix] = useState({}), derniere = useRef(null);
  if (match.depart === null) return <Vide titre={sansDetail(match)} texte="Le score des manches, lui, est à jour."/>;
  const enJeu = etape === "en_cours" || etape === "attente";
  if (!volees.length) {
    if (!enJeu) return <Vide titre="Aucune volée enregistrée" texte="Le détail de ce match n'est pas disponible."/>;
    return partiel ? <Vide titre="Chargement des volées…" texte="Le score, lui, est à jour. Le détail s'affichera ici dès qu'il arrive."/>
      : <Vide titre="Le match commence" texte={`${auTour === null ? "" : `${noms[auTour]} lance en premier. `}Les volées s'afficheront ici, manche par manche.`}/>;
  }
  const aller = () => {
    setChoix((c) => ({ ...c, [match.derniere.manche]: true }));
    requestAnimationFrame(() => { derniere.current?.scrollIntoView({ block: "center" }); derniere.current?.focus({ preventScroll: true }); });
  };
  return (
    <div className="pf-col">
      {volees.length > 8 && <button type="button" className="pf-lien do-aller" onClick={aller}><ArrowDown size={18} aria-hidden="true"/>Aller à la dernière volée</button>}
      {bot !== null && <p className="pf-leg">{noms[bot]} est un bot : ses volées ne sont pas transmises (« {VIDE} »).</p>}
      {partiel && <p className="pf-leg">Il manque des volées ici : elles ne sont pas encore arrivées, ou la partie a repris après une coupure. Le score, lui, est à jour.</p>}
      {manches.map((m) => (
        <Manche key={m.numero} match={match} m={m} noms={noms} derniere={derniere} ouvert={choix[m.numero] ?? m.numero >= depuis} onBascule={(o) => setChoix((c) => ({ ...c, [m.numero]: o }))}/>
      ))}
      {enJeu && fin.terminee && (
        <div className="pf-carte do-manche"><b>Manche {match.manche.numero}{match.manche.decisive && " · décisive"}</b>
          <span>{auTour === null ? "Aucune volée pour l'instant." : `À ${noms[auTour]} de commencer.`}</span></div>
      )}
      <Historique match={match} noms={noms}/>
    </div>
  );
};

// `key` : en changeant de match, on ne garde rien de ce qui était ouvert dans l'autre.
export const ManchesDirect = ({ match }) => (match ? <Manches key={match.id} match={match}/> : null);
