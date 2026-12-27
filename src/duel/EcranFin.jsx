// ── L'ÉCRAN DE FIN D'UN MATCH (maquette 05) ────────────────────────────────────
// Il montre un résultat, il n'écrit rien : l'enregistrement est dans finDuel.js (duel) ou chez celui qui
// a lancé la partie (doublette, tournoi). Un DRIX s'affiche seulement quand il est écrit en base : avant,
// la place est gardée, sans chiffre provisoire.
// Mêmes places et mêmes couleurs que pendant le match (places.js), quel que soit le vainqueur.
import { useEffect, useMemo, useRef, useState } from "react";
import { ChartColumn, Check, Clock, Flag, LoaderCircle, MessageCircle, RotateCw } from "lucide-react";
import { Deplier, Fenetre, Lignes, useEnvoi } from "../profil/Composants";
import { VIDE, compte, nombre, signe } from "../profil/formats.js";
import { Illustration } from "../refonte/Illustration";
import { PanneauStatsMatch } from "../StatsMatchPanel";
import { XP_BULLE } from "../bulleXp.js";
import { JoueurRond, Plaque } from "./JoueurRond";
import { bilanMatch, classer, contestable } from "./bilan.js";
import { PLANCHER_DRIX } from "./calculs.js";
import { marquerFinie } from "./partieFinie.js";
import { couleurPlace, ordrePlaces } from "./places.js";
import { nomDouble } from "./regles.js";
import "./commun.css";
import "./fin.css";

const NATURES = { amical: "Match amical", rivalite: "Rivalité", doublette: "Doublette", tournoi: "Tournoi", bot: "Contre un bot", libre: "Partie libre" };
const de = (nom) => (/^[aeiouàâäéèêëîïôöùûü]/i.test(nom) ? `d'${nom}` : `de ${nom}`);

// Le doigt qui valide la dernière volée est encore posé quand cet écran arrive : son « clic » tomberait
// sur le bouton qui se trouve dessous. Aucun bouton ne répond pendant 400 ms.
const useSourd = () => {
  const ne = useRef(Infinity);
  useEffect(() => { ne.current = performance.now(); }, []);
  return (e) => { if (performance.now() - ne.current < 400) { e.preventDefault(); e.stopPropagation(); } };
};

// ── La fête : brève, une seule fois, coupée par « réduire les animations » ─────
const TEINTES = ["#F5BB43", "#FF851B", "#AE80FF", "#FF9A91"];
const Confettis = () => (
  <span className="fi-confettis" aria-hidden="true">
    {Array.from({ length: 28 }, (_, i) => (
      <i key={i} style={{ left: `${12 + ((i * 37) % 76)}%`, background: TEINTES[i % 4], "--fi-x": `${((i * 53) % 60) - 30}px`, "--fi-r": `${(i * 97) % 360 + 180}deg`, animationDelay: `${(i * 71) % 420}ms`, animationDuration: `${1500 + ((i * 113) % 900)}ms` }}/>
    ))}
  </span>
);
const Laurier = () => (
  <svg className="fi-laurier" viewBox="0 0 26 60" aria-hidden="true"><path d="M22 57C9 49 5 31 9 6" fill="none" stroke="currentColor" strokeWidth="1.6"/>
    {[[18, 52, -60], [12, 44, -35], [8, 34, -14], [7, 23, 2], [9, 12, 14]].map(([x, y, a]) => <g key={y} transform={`translate(${x} ${y}) rotate(${a})`} fill="currentColor"><ellipse cx="-3.6" cy="-4.5" rx="2.5" ry="5.8" transform="rotate(-32)"/><ellipse cx="4" cy="-4.5" rx="2.5" ry="5.8" transform="rotate(34)"/></g>)}
  </svg>
);

// ── Les DRIX ───────────────────────────────────────────────────────────────────
// `d` : { avant, apres, variation }, ou null tant que rien n'est confirmé.
const Delta = ({ v }) => <span className={`fi-delta ${v > 0 ? "plus" : v < 0 ? "moins" : ""}`}>{signe(v)} DRIX</span>;
const sansChiffre = (etat) => (etat === "envoi" ? "Calcul en cours" : etat === "echec" ? "En attente" : "Pas encore arrivé");
const CarteDrix = ({ nom, d, etat }) => (
  <div className="du-cadre bois fi-drix">
    <h2 className="rf-cache">DRIX {de(nom)}</h2>
    {d ? <><strong>{nombre(d.apres)}</strong><Delta v={d.variation}/><small>{nombre(d.avant)} avant</small></>
      : <><strong className="fi-vide" aria-hidden="true"/><span className="fi-delta">{sansChiffre(etat)}</span></>}
  </div>
);
// Une équipe : chacun a son score, donc sa ligne.
const CarteEquipe = ({ nom, joueurs, etat }) => (
  <div className="du-cadre bois fi-drix equipe">
    <h2 className="rf-cache">DRIX {de(nom)}</h2>
    <ul>{joueurs.map((j) => <li key={j.nom}><span title={j.nom}>{j.nom}</span>{j.drix ? <><strong>{nombre(j.drix.apres)}</strong><Delta v={j.drix.variation}/></> : <small>{sansChiffre(etat)}</small>}</li>)}</ul>
  </div>
);

// ── L'état de l'enregistrement ─────────────────────────────────────────────────
const Etat = ({ r, onReessayer }) => {
  if (r.etat === "echec") {
    const lecture = r.source === "base";
    return (
      <div className="rf-carte fi-attend">
        <p><Clock size={20} aria-hidden="true"/><b>Résultat en attente</b></p>
        <p className="pf-leg">{lecture ? "Le match est enregistré, mais on n'arrive pas à relire le résultat." : r.fragile ? "Ce téléphone ne peut pas le garder : laisse l'appli ouverte jusqu'à ce qu'il soit parti."
          : "Il est gardé sur ce téléphone et partira au retour du réseau. Rien ne comptera deux fois."}</p>
        {onReessayer && <button type="button" className="rf-bouton contour plein" onClick={onReessayer}><RotateCw size={18} aria-hidden="true"/>Réessayer</button>}
      </div>
    );
  }
  const fait = r.etat !== "envoi";
  return (
    <div className="fi-etat">
      <p>{fait ? <span className="fi-coche"><Check size={18} strokeWidth={3} aria-hidden="true"/></span> : <LoaderCircle className="fi-tourne" size={24} aria-hidden="true"/>}{fait ? "Match enregistré" : "Enregistrement en cours"}</p>
      {r.etat === "deja" && <p className="pf-mini">Un autre téléphone l'avait déjà enregistré : voici son résultat.</p>}
      {r.etat === "ok" && r.reste?.length > 0 && <p className="pf-mini">{r.reste.includes("carte") ? "La carte du Comptoir partira au retour du réseau." : "Le bonus de bulle partira au retour du réseau."}</p>}
    </div>
  );
};

// ── L'XP : le total du match d'un côté, le bonus de bulle de l'autre, puis les deux ensemble ──
const BULLE = { paye: ["Bonus de bulle", XP_BULLE], plafond: ["Bonus de bulle", 0, "Déjà reçu ce jour-là contre ce joueur."], deja: ["Bonus de bulle", 0, "Déjà versé."] };
const accorder = (t) => t.replace(/^1 manche\(s\) gagnée\(s\)$/, "1 manche gagnée").replace(/\(s\)/g, "s");
const Xp = ({ r, noms, ordre }) => {
  if (r.source !== "telephone" || !r.xp) return null;
  const attente = r.etat === "envoi" ? "Calcul en cours" : "En attente", plus = (n) => `${n > 0 ? "+" : ""}${nombre(n)} XP`;
  return (
    <div className="rf-carte fi-xp"><Deplier titre="XP gagnés">
      {ordre.map((i) => {
        const x = r.xp[i], b = r.bulle?.idx === i && r.bulle.etat !== "sans" ? BULLE[r.bulle.etat] || ["Bonus de bulle", null] : null;
        return (
          <div key={i} className="fi-xp-joueur"><h3 className="pf-h3">{noms[i]}</h3>
            {x ? <Lignes lignes={[...x.lines.map((l) => [accorder(l.label), plus(l.xp)]), ["Total du match", plus(x.total)], b && [b[0], b[1] === null ? attente : plus(b[1]), b[2]], b?.[1] > 0 && ["Match et bulle", plus(x.total + b[1])]]}/>
              : <p className="pf-leg">{attente}</p>}
          </div>
        );
      })}
    </Deplier></div>
  );
};

// ── Les chiffres ───────────────────────────────────────────────────────────────
const LIGNES = [["Moyenne", (s) => (s.moyenne > 0 ? nombre(s.moyenne, 1) : VIDE)], ["Fléchettes", (s) => nombre(s.flechettes || null)], ["Volées", (s) => nombre(s.volees || null)], ["Meilleure volée", (s) => nombre(s.meilleureVolee || null)]];
// Un ancien match relu ne dit pas tout : une ligne inconnue pour les deux joueurs n'est pas montrée.
const Comparer = ({ stats, noms, ordre }) => (
  <table className="du-cadre fi-table">
    <caption className="rf-cache">Les chiffres du match</caption>
    <thead><tr>{ordre.map((i, place) => [place === 1 && <td key="m"/>, <th key={i} scope="col" title={noms[i]} style={{ "--du-j": couleurPlace(place) }}><span>{noms[i]}</span></th>])}</tr></thead>
    <tbody>{LIGNES.filter(([, lire]) => ordre.some((i) => lire(stats[i]) !== VIDE)).map(([nom, lire]) => <tr key={nom}><td>{lire(stats[ordre[0]])}</td><th scope="row">{nom}</th><td>{lire(stats[ordre[1]])}</td></tr>)}</tbody>
  </table>
);
// Trois à six joueurs : une ligne chacun, le vainqueur en tête.
const Classer = ({ stats, noms, photos, scores, ordre }) => (
  <ol className="fi-rangs">
    {ordre.map((i, rang) => (
      <li key={i} className={`du-cadre${rang === 0 ? " bois" : ""}`}>
        <JoueurRond joueur={{ pseudo: noms[i], photo: photos[i] }} place={i} taille={48}/>
        <div><p className="fi-rang-nom">{noms[i]}</p><p className="pf-mini">Moyenne {LIGNES[0][1](stats[i])} · {compte(stats[i].flechettes, "fléchette")} · {compte(stats[i].volees, "volée")} · meilleure {LIGNES[3][1](stats[i])}</p></div>
        <p className="fi-rang-score"><b>{nombre(scores[i])}</b><small>{scores[i] > 1 ? "manches" : "manche"}</small></p>
      </li>
    ))}
  </ol>
);

// ── Le partage WhatsApp : jamais tout seul, et les DRIX seulement s'ils sont confirmés ──
const partager = ({ noms, scores, stats, g, gain, finish }) => {
  const p = scores.map((_, i) => i).filter((i) => i !== g).sort((a, b) => scores[b] - scores[a]), volee = Math.max(...stats.map((s) => s.meilleureVolee || 0));
  const texte = [
    "🎯 *DartPoint — Résultat du match*\n",
    `🏆 *${noms[g]}* l'emporte ${scores[g]}–${scores[p[0]]} face à ${p.map((i) => noms[i]).join(", ")}`,
    stats[g].moyenne > 0 && `📊 Moyenne : ${nombre(stats[g].moyenne, 1)}`,
    finish > 0 && `🎯 Meilleur finish : ${finish}`, volee > 0 && `🔥 Plus grosse volée : ${volee}`, gain > 0 && `💎 *+${gain} DRIX* pour ${noms[g]}`,
    `\n🍻 Rejoins-moi sur DartPoint pour suivre nos duels :\n${window.location.origin}`,
  ].filter(Boolean).join("\n");
  try { window.open(`https://wa.me/?text=${encodeURIComponent(texte)}`, "_blank", "noopener,noreferrer"); } catch { window.dpToast?.("Impossible d'ouvrir WhatsApp", "error"); }
};

// partie : { noms, photos, joueurs (avec leurs volées, null si relu), manches, gagnantIdx, scores, moyennes, premierALaBulle }
//   dans l'ordre du moteur (0 = challenger). resultat : voir finDuel.js, null quand rien ne s'enregistre.
// nature : clé de NATURES, sinon match classé. equipes : les DRIX d'une doublette, [[{ nom, drix }], …].
export const EcranFin = ({ partie, duel = null, nature = null, mode, aGagner = 1, resultat = null, equipes = null, onReessayer = null, onRejouer = null, libelleRejouer = "Revanche", onTerminer, fete = true, children }) => {
  const sourd = useSourd(), titre = useRef(null), [stats, setStats] = useState(false), [part, envoyer] = useEnvoi();
  useEffect(marquerFinie, []);
  useEffect(() => { titre.current?.focus({ preventScroll: true }); }, []);

  // Un autre téléphone a enregistré ce match : c'est SON résultat qui compte, pas celui d'ici.
  const autre = resultat?.source === "base" && resultat.gagnantIdx != null;
  const vue = useMemo(() => (autre ? { noms: partie.noms, manches: resultat.manches, gagnantIdx: resultat.gagnantIdx, scores: resultat.scores.map((n) => Number(n) || 0), moyennes: resultat.moyennes } : partie), [autre, partie, resultat]);
  const { scores, gagnantIdx: g } = vue, photos = partie.photos || [], n = vue.noms.length, deux = n === 2;
  const bilan = useMemo(() => bilanMatch(vue), [vue]), noms = vue.noms, ordre = ordrePlaces(duel, n);
  const type = resultat?.type || duel?.type || "drix", classe = !!duel && !nature && type !== "amical", r = resultat || null;
  const perdant = deux ? 1 - g : null, dx = r?.drix || [], zero = dx[perdant]?.variation === 0, plancher = type !== "rivalite" && dx[perdant]?.apres === PLANCHER_DRIX;
  const etiquette = `${mode} · ${NATURES[nature || (type === "drix" ? "" : type)] || "Match classé"}`;
  const { sortie } = bilan, finish = Math.max(0, ...vue.manches.map((m) => Number(m.winner_finish) || 0), deux ? 0 : sortie?.points || 0);

  return (
    <div className="rf fi" onClickCapture={sourd}>
      <div className="fi-haut">
        <div className="fi-coupe">{fete && <Confettis/>}<Illustration nom="coupe" sizes="132px" prioritaire/></div>
        <h1 className="fi-titre" tabIndex={-1} ref={titre}><Laurier/><span>Victoire {de(noms[g])}</span><Laurier/></h1>
        {deux ? (
          <div className={`fi-duo${equipes ? " equipes" : ""}`}>
            {ordre.map((i, place) => (
              <div key={i} className={`fi-joueur p${place}`}>
                <JoueurRond joueur={{ pseudo: equipes ? noms[i].replace(" / ", " ") : noms[i], photo: photos[i] }} place={place} taille={92}>{i === g && <Illustration nom="blason-victoire" sizes="32px" className="fi-insigne"/>}</JoueurRond>
                <Plaque nom={noms[i]} place={place}/>
              </div>
            ))}
            <p className="fi-score"><span className="rf-cache">{noms[ordre[0]]} {nombre(scores[ordre[0]])}, {noms[ordre[1]]} {nombre(scores[ordre[1]])}</span><span aria-hidden="true">{nombre(scores[ordre[0]])} – {nombre(scores[ordre[1]])}</span></p>
            <p className="fi-nature"><span>{etiquette}</span>{aGagner > 1 && <small>Premier à {aGagner} manches</small>}</p>
          </div>
        ) : <p className="fi-nature seule"><span>{etiquette}</span><small>Premier à {compte(aGagner, "manche")}</small></p>}

        {classe && !r?.conteste && !r?.sansDrix && (
          <div className="fi-cartes">{ordre.map((i) => <CarteDrix key={i} nom={noms[i]} d={dx[i]} etat={r?.etat || "envoi"}/>)}</div>)}
        {equipes && <div className="fi-cartes">{ordre.map((i) => <CarteEquipe key={i} nom={noms[i]} joueurs={equipes[i]} etat={r?.etat}/>)}</div>}
        {classe && zero && type === "rivalite" && <p className="pf-leg fi-note">Rivalité de la semaine : {noms[perdant]} garde ses DRIX.</p>}
        {classe && plancher && <p className="pf-leg fi-note">{noms[perdant]} est au minimum : on ne descend jamais sous {PLANCHER_DRIX} DRIX.</p>}
        {classe && r?.sansDrix && <p className="pf-leg fi-note">Un des deux comptes n'existe plus : ce match ne donne pas de DRIX.</p>}
        {r?.conteste && <p className="pf-leg fi-note">Ce résultat a été contesté ou annulé : il ne compte plus au classement.</p>}
        {type === "amical" && duel && !nature && <p className="pf-leg fi-note">Sans DRIX : ce match compte dans vos statistiques, pas au classement.</p>}
      </div>

      <div className="fi-bas">
        {deux ? <Comparer stats={bilan.stats} noms={noms} ordre={ordre}/> : <Classer stats={bilan.stats} noms={noms} photos={photos} scores={scores} ordre={classer(bilan.stats, scores, g)}/>}
        {sortie && <p className="fi-sortie"><span>{sortie.derniere ? "Dernière sortie" : "Sortie"} à {sortie.points}{sortie.double && ` · ${nomDouble(sortie.double)}`}</span></p>}
        {/* Sur un grand téléphone, ce bloc reste en bas de l'écran : l'état d'enregistrement n'est jamais dessous. */}
        <div className="fi-pied">
          {r && <div role="status"><Etat r={r} onReessayer={onReessayer && (() => { titre.current?.focus({ preventScroll: true }); onReessayer(); })}/></div>}
          <div className="fi-actions">
            {onRejouer && <button type="button" className="du-action" onClick={onRejouer}><RotateCw size={26} aria-hidden="true"/>{libelleRejouer}</button>}
            {deux && bilan.manches.length > 0 && <button type="button" className="du-contour" onClick={() => setStats(true)}><ChartColumn size={22} aria-hidden="true"/>Stats du match</button>}
            <button type="button" className="du-contour" disabled={part} onClick={() => envoyer(async () => { await onTerminer(); })}><Flag size={22} aria-hidden="true"/>Terminer</button>
          </div>
        </div>
        {r && <Xp r={r} noms={noms} ordre={ordre}/>}
        {children}
        <button type="button" className="du-contour fi-partage" onClick={() => partager({ noms, scores, stats: bilan.stats, g, gain: classe ? dx[g]?.variation : 0, finish })}><MessageCircle size={20} aria-hidden="true"/>Partager sur WhatsApp</button>
        {classe && r && ["ok", "deja"].includes(r.etat) && contestable({ type, mode, date: r.date, conteste: r.conteste, duel: r.duel }) && (
          <p className="pf-mini fi-note">Un désaccord ? {noms[perdant]} peut contester ce résultat pendant 24 h, dans l'onglet Rivalité.</p>)}
      </div>

      {stats && (
        <Fenetre titre="Stats du match" onFermer={() => setStats(false)}>
          {bilan.fait && <p className="pf-leg">{bilan.fait}</p>}
          <PanneauStatsMatch manches={bilan.manches} stats={autre || !partie.joueurs ? null : ordre.map((i) => bilan.stats[i])} nomA={bilan.noms[ordre[0]]} nomB={bilan.noms[ordre[1]]} couleurA={couleurPlace(0)} couleurB={couleurPlace(1)}/>
        </Fenetre>
      )}
    </div>
  );
};
