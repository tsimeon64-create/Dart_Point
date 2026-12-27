// ── HISTORIQUE : MATCHS ET TOURNOIS ────────────────────────────────────────────
import { useMemo } from "react";
import { ChevronRight, Trophy } from "lucide-react";
import { sbJ, tournoisGagnes } from "../AppJoueurs";
import { PanneauStatsMatch } from "../StatsMatchPanel";
import { Attente, Issue, Panne, Segments, Vide, VoirPlus } from "./Composants";
import { cleDe, lireVariations, useLecture } from "./donnees.js";
import { formatDuel, variationsParDuel, vueDuel } from "./statsJoueur.js";
import { VIDE, compte, dateCourte, nombre, signe } from "./formats.js";
import { useEtatEcran } from "./memoire.js";
import { pageJoueur } from "./liens.js";

const PAR_PAGE = 20;

const Cote = ({ nom, m, c }) => {
  const vol = m[`${c}_volees`], fl = m[`${c}_flech`] ?? (vol != null ? vol * 3 : null);
  return (
    <span><b style={{ overflowWrap: "anywhere" }}>{nom}</b><br/>
      <span className="pf-mini">{fl != null ? compte(fl, "fléchette") : VIDE} · {nombre(m[`${c}_moy`], 1)} de moyenne<br/>
        {c === "winner" ? (m.winner_finish > 0 ? `sortie à ${nombre(m.winner_finish)}` : "manche gagnée") : m.reste_loser > 0 ? `il restait ${nombre(m.reste_loser)}` : "manche perdue"}</span></span>
  );
};
// `gauche` : le pseudo toujours à gauche, comme dans le tableau de stats dessous. S'il a changé de pseudo depuis,
// on ne le retrouve pas : le gagnant de la manche reste devant.
export const Manches = ({ manches, gauche }) => (
  <ol className="pf-manches">
    {manches.map((m, i) => m && (
      <li key={i}><b>Manche {i + 1} : gagnée par {m.winner}</b><div>{(m.loser === gauche && m.winner !== gauche ? ["loser", "winner"] : ["winner", "loser"]).map((c) => <Cote key={c} nom={m[c]} m={m} c={c}/>)}</div></li>
    ))}
  </ol>
);

// Un match, vu par le joueur de la fiche. `detail` : null | "manches" | "stats".
export const Match = ({ v, variation, detail, onDetail, setPage }) => {
  const d = v.duel, ouvert = detail != null;
  return (
    <li className="pf-carte pf-match">
      <div className="pf-match-haut">
        <Issue gagne={v.gagne}/>
        <div className="pf-match-qui"><button type="button" disabled={!v.advId} onClick={() => setPage(pageJoueur(v.advId))}>{v.advPseudo}</button>
          <p className="pf-mini">{formatDuel(d)}<br/>{dateCourte(v.date)}</p></div>
        <div style={{ textAlign: "right" }}>
          <p className="pf-score"><span className="rf-cache">{v.gagne ? "Victoire" : "Défaite"}, </span>{nombre(v.moi)} – {nombre(v.lui)}</p>
          {variation != null ? <span className={`pf-variation ${variation > 0 ? "plus" : "moins"}`}>{signe(variation)} DRIX</span> : d.type === "amical" && <span className="pf-mini">Amical</span>}
        </div>
      </div>
      <div className="pf-entre" style={{ marginTop: 4 }}>
        <span className="pf-mini">{v.moy != null ? `Moyenne ${nombre(v.moy, 1)}` : ""}</span>
        <button type="button" className="pf-lien" aria-expanded={ouvert} onClick={() => onDetail(ouvert ? null : "manches")}>{ouvert ? "Masquer le détail" : "Voir le détail"}</button>
      </div>
      {ouvert && (v.manches.length ? (<>
        <Manches manches={v.manches} gauche={v.monPseudo}/>
        <button type="button" className="rf-bouton contour petit plein" style={{ marginTop: 10 }} aria-expanded={detail === "stats"} onClick={() => onDetail(detail === "stats" ? "manches" : "stats")}>{detail === "stats" ? "Masquer les stats" : "Plus de stats"}</button>
        {/* Les pseudos du jour du match : le détail des manches est écrit avec ceux-là. */}
        {detail === "stats" && <PanneauStatsMatch manches={v.manches} nomA={v.monPseudo} nomB={v.advPseudo} profil/>}
      </>) : <p className="pf-leg">Le détail des manches n'existe pas pour ce match.</p>)}
    </li>
  );
};

export const ListeMatchs = ({ page, cle, vues, variations, setPage }) => {
  const [n, setN] = useEtatEcran(page, `${cle}-n`, PAR_PAGE), [ouvert, setOuvert] = useEtatEcran(page, `${cle}-ouvert`, null);
  return (<>
    <ul className="pf-col" style={{ margin: 0, padding: 0, listStyle: "none" }}>
      {vues.slice(0, n).map((v) => <Match key={v.id} v={v} variation={variations?.[v.id]} setPage={setPage}
        detail={ouvert?.id === v.id ? ouvert.quoi : null} onDetail={(quoi) => setOuvert(quoi ? { id: v.id, quoi } : null)}/>)}
    </ul>
    <VoirPlus reste={vues.length - n} onClick={() => setN(n + PAR_PAGE)}/>
  </>);
};

// ── Tournois : mes inscriptions (par compte, ou comme équipier) et ceux que j'ai organisés ──
const lireTournois = async (id) => {
  const [parId, parMembre, crees] = await Promise.all([
    sbJ(`tournois_potes_joueurs?joueur_id=eq.${id}&select=id,tournoi_id,nom`),
    sbJ(`tournois_potes_joueurs?membres=cs.${encodeURIComponent(`[{"id":"${id}"}]`)}&select=id,tournoi_id,nom`).catch(() => []),
    sbJ(`tournois_potes?createur_id=eq.${id}&select=id`),
  ]);
  const equipe = {};
  [...(parId || []), ...(parMembre || [])].forEach((i) => { if (i.tournoi_id && !equipe[i.tournoi_id]) equipe[i.tournoi_id] = i.nom; });
  const ids = [...new Set([...Object.keys(equipe), ...(crees || []).map((t) => String(t.id))])];
  if (!ids.length) return [];
  const [fiches, gagnes] = await Promise.all([sbJ(`tournois_potes?id=in.(${ids.join(",")})&select=id,nom,date,format,statut,mode,createur_id`), tournoisGagnes(sbJ, id)]);
  const g = new Set((gagnes || []).map(String));
  return (fiches || []).map((t) => ({ ...t, equipe: equipe[t.id] || null, gagne: g.has(String(t.id)), organise: String(t.createur_id) === String(id) }))
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
};
const ETAT = (t) => (t.gagne ? "Gagné" : t.statut === "termine" ? null : t.statut === "attente" ? "Jamais lancé" : "En cours");

const Tournois = ({ moi, id, setPage }) => {
  const l = useLecture(cleDe(moi, id, "tournois"), () => lireTournois(id));
  if (l.etat === "charge") return <Attente hauteurs={[70, 70, 70]} texte="Chargement des tournois…"/>;
  if (l.etat === "erreur") return <Panne texte="Impossible de charger les tournois." onReessayer={l.relire}/>;
  if (!l.valeur.length) return <Vide titre="Aucun tournoi pour l'instant" texte="Un tournoi apparaît ici si ton compte était relié à ton inscription. Quand l'organisateur tape les noms à la main, il ne se retrouve dans aucun profil."><button type="button" className="rf-bouton contour" onClick={() => setPage("tournois-potes")}>Voir les tournois</button></Vide>;
  return (
    <ul className="pf-col" style={{ margin: 0, padding: 0, listStyle: "none" }}>
      {l.valeur.map((t) => (
        <li key={t.id}><button type="button" className="rf-carte" style={{ padding: 14, display: "flex", alignItems: "center", gap: 12 }} onClick={() => setPage(`tournoi-revoir-${t.id}`)}>
          <Trophy size={22} aria-hidden="true" className="pf-icone" style={{ color: t.gagne ? "var(--rf-dore)" : "var(--rf-second)" }}/>
          <span style={{ flex: 1, minWidth: 0 }}><b style={{ overflowWrap: "anywhere" }}>{t.nom}</b>
            <span className="pf-mini" style={{ display: "block" }}>{[t.date && dateCourte(t.date), t.format === "doublette" ? "Doublettes" : "En simple", t.equipe, t.organise && "organisé par toi", ETAT(t)].filter(Boolean).join(" · ")}</span></span>
          <ChevronRight size={20} aria-hidden="true" className="pf-icone"/>
        </button></li>
      ))}
    </ul>
  );
};

// `vide` : ce qu'on propose quand il n'y a encore aucun match.
export const PanneauHistorique = ({ page, moi, joueur, historique, estMoi, setPage, vide }) => {
  const [quoi, setQuoi] = useEtatEcran(page, "historique", "matchs");
  const variations = useLecture(cleDe(moi, joueur.id, "variations"), () => lireVariations(joueur.id));
  const vues = useMemo(() => historique.map((d) => vueDuel(d, joueur.id)), [historique, joueur.id]);
  const parDuel = useMemo(() => variationsParDuel(variations.valeur), [variations.valeur]);
  const matchs = !estMoi || quoi === "matchs";
  return (
    <div className="pf-col">
      {estMoi && <Segments nom="Contenu de l'historique" liste={[["matchs", "Matchs"], ["tournois", "Tournois"]]} actif={quoi} onChange={setQuoi}/>}
      {!matchs ? <Tournois moi={moi} id={joueur.id} setPage={setPage}/> : !vues.length ? vide : (<>
        <p className="pf-leg">{compte(vues.length, "match terminé", "matchs terminés")}, du plus récent au plus ancien</p>
        {variations.etat === "erreur" && <Panne texte="Les points DRIX gagnés ou perdus n'ont pas pu être chargés." onReessayer={variations.relire}/>}
        <ListeMatchs page={page} cle="hist" vues={vues} variations={parDuel} setPage={setPage}/>
      </>)}
    </div>
  );
};
