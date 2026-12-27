// ── LES CARTES DU FIL ──────────────────────────────────────────────────────────
// Premier regard : l'essentiel. Le reste se déplie. Aucun nombre n'est dessiné dans une image.
import { useEffect, useId, useState } from "react";
import { ChevronDown, ChevronRight, Dumbbell, Gem, Handshake, Bot, MapPin, Swords, Trash2 } from "lucide-react";
import { ALL_BADGES, BadgeVisual } from "../AppJoueurs";
import { Blason } from "../classement/Blason";
import { gradeDe } from "../classement/grades.js";
import { PanneauStatsMatch } from "../StatsMatchPanel";
import { sbToutes } from "../base.js";
import { trierClassement } from "../classementSpeedrun.js";
import { Fenetre } from "../profil/Composants";
import { compte, nombre, signe } from "../profil/formats.js";
import { useEtatEcran } from "../profil/memoire.js";
import { texteTemps } from "../refonte/defisJour.js";
import { Illustration } from "../refonte/Illustration";
import { NOM_DEFI, NOM_MATCH, jourDefi, modeleDuel, modelePartie, tempsDefi } from "./modeles.js";
import { useFil } from "./contexte.js";
import { dateDefi, estFabriquee } from "./fil.js";
import { Nom, Portrait, Quand } from "./Joueur";
import { Photo } from "./Photo";
import { Reactions } from "./Reactions";

// Au retour d'un profil, ce qui était déplié l'est encore : sinon on arriverait plusieurs cartes trop bas.
// Fermés au départ ; un onglet touché une deuxième fois se referme. volets : [{ cle, titre, contenu() }], les vides sont sautés.
const Volets = ({ id, volets }) => {
  const { page } = useFil(), [actif, setActif] = useEtatEcran(page, `details-${id}`, null), zone = useId();
  const liste = volets.filter(Boolean), vu = liste.find((v) => v.cle === actif);
  return liste.length > 0 && (
    <div className="cp-volets">
      <div className="cp-volets-choix" role="group" aria-label="Voir le match de plus près">
        {liste.map(({ cle, titre }) => <button key={cle} type="button" aria-expanded={cle === actif} aria-controls={zone} onClick={() => setActif(cle === actif ? null : cle)}><span>{titre}</span><ChevronDown size={18} aria-hidden="true"/></button>)}
      </div>
      <div id={zone}>{vu?.contenu()}</div>
    </div>
  );
};

// ── Un message, avec ou sans photo ─────────────────────────────────────────────
const Message = ({ e, onSupprimer }) => {
  const { joueur } = useFil(), p = e.data, { texte } = e.carte, court = texte.length <= 70 && !texte.includes("\n");
  return (
    <article className="pf-carte cp-carte" aria-label={`Publication de ${p.joueur_pseudo}`}>
      <div className="cp-tete">
        <Portrait id={p.joueur_id} nom={p.joueur_pseudo} photo={p.joueur_photo} muet/>
        <div className="cp-tete-texte">
          <p className="cp-qui"><Nom id={p.joueur_id} nom={p.joueur_pseudo}/> <span aria-hidden="true">·</span> <Quand date={e.date}/></p>
          {texte && court && <p className="cp-titre">{texte}</p>}
        </div>
        {joueur && p.joueur_id === joueur.id && <button type="button" className="rf-icone cp-poubelle" aria-label="Supprimer ma publication" onClick={() => onSupprimer(e)}><Trash2 size={20} aria-hidden="true"/></button>}
      </div>
      {texte && !court && <p className="cp-texte">{texte}</p>}
      {p.image_url && <Photo id={p.id} src={p.image_url} auteur={p.joueur_pseudo}/>}
      {!texte && !p.image_url && <p className="pf-leg">La photo n'est plus disponible.</p>}
      <Reactions id={p.id} quoi={`la publication de ${p.joueur_pseudo}`}/>
    </article>
  );
};

// ── Deux joueurs face à face ───────────────────────────────────────────────────
export const Affiche = ({ a, b, score, sousA = null, sousB = null }) => (
  <div className="cp-affiche">
    <Portrait id={a.id} nom={a.nom} photo={a.photo} classe={a.gagne ? "or" : ""} bot={a.bot} muet/>
    <div className="cp-camp"><Nom id={a.id} nom={a.nom} bot={a.bot}/>{sousA && <small>{sousA}</small>}</div>
    <p className="cp-score">{score}</p>
    <div className="cp-camp droite"><Nom id={b.id} nom={b.nom} bot={b.bot}/>{sousB && <small>{sousB}</small>}</div>
    <Portrait id={b.id} nom={b.nom} photo={b.photo} classe={b.gagne ? "or" : ""} bot={b.bot} muet/>
  </div>
);
const Faits = ({ faits }) => { const l = faits.filter(Boolean); return l.length ? <ul className="cp-faits">{l.map((f) => <li key={f}>{f}</li>)}</ul> : null; };

// ── Un match terminé ───────────────────────────────────────────────────────────
const ICONES = { rivalite: Swords, drix: Gem, amical: Handshake, bot: Bot };
const coup = (m, c) => [m[`${c}_flech`] ?? (m[`${c}_volees`] != null ? m[`${c}_volees`] * 3 : null), m[`${c}_moy`]];
const Manches = ({ manches }) => (
  <ol className="cp-manches">
    {manches.map((m, i) => {
      const [fg, mg] = coup(m, "winner"), [fp, mp] = coup(m, "loser");
      const dit = (nom, f, moy, plus) => <p><b>{nom}</b><span>{[f != null && compte(f, "fléchette"), Number(moy) > 0 && `moyenne ${nombre(Number(moy), 1)}`, plus].filter(Boolean).join(" · ")}</span></p>;
      return <li key={i}><span className="pf-mini">Manche {i + 1}</span>{dit(m.winner || "Vainqueur", fg, mg, m.winner_finish > 0 && `sortie ${m.winner_finish}`)}{dit(m.loser || "Perdant", fp, mp, m.reste_loser != null && `reste ${m.reste_loser}`)}</li>;
    })}
  </ol>
);
const Gains = ({ m, j, gagne }) => {
  if (m.sansEnjeu) return null;
  const v = j.drix, protege = m.type === "rivalite" && !gagne && !v;
  if (v === null && !protege) return null;
  return <span className={`cp-gain ${v > 0 ? "plus" : ""}`}>{protege ? "DRIX protégés" : `${signe(v)} DRIX`}</span>;
};
const Match = ({ e }) => {
  // Entre joueurs, c'est toujours le vainqueur qui publie ; contre un bot, c'est l'humain. Son
  // identifiant le retrouve même s'il a changé de pseudo depuis.
  const m = modeleDuel(e.carte.d), auteur = e.data.joueur_id, [idG, idP] = e.carte.ids || [auteur, m.type === "bot" ? auteur : null], { gagnant: g, perdant: p } = m, I = ICONES[m.type], conteste = !!e.conteste;
  const camp = (j, id, gagne) => ({ ...j, id: j.bot ? null : id, gagne: gagne && !conteste });
  const moy = (j) => (j.moyenne ? `moy.\u00a0${nombre(j.moyenne, Number.isInteger(j.moyenne) ? 0 : 1)}` : null), xp = [g, p].filter((j) => j.xp > 0 && !j.bot), drix = [g, p].filter((j) => !conteste && !m.sansEnjeu && j.detail.length > 1), xpEcrits = xp.filter((j) => j.xpLignes.length);
  // Le Cricket n'a pas ces statistiques : ses manches se lisent en liste.
  const stats = m.manches.length > 0 && !m.cricket ? { manches: m.manches, stats: m.stats, nomA: g.nom, nomB: p.nom } : null;
  return (
    <article className={`pf-carte cp-carte cp-match ${m.type}`} aria-label={`Match : ${g.nom} contre ${p.nom}`}>
      <p className="cp-genre"><I size={18} aria-hidden="true"/><b>{NOM_MATCH[m.type]}</b><span>{[m.mode, m.enLigne && "en ligne", m.format].filter(Boolean).map((x) => ` · ${x}`).join("")}</span><Quand date={e.date}/></p>
      <Affiche a={camp(g, idG, true)} b={camp(p, idP, false)} score={<><span className="rf-cache">{g.nom} a gagné </span>{g.manches ?? "–"}<i aria-hidden="true"> : </i><span className="rf-cache"> à </span>{p.manches ?? "–"}</>} sousA={moy(g)} sousB={moy(p)}/>
      {conteste ? <p className="cp-conteste">{e.conteste.statut === "annule_admin" ? "Match annulé" : "Résultat contesté"} : ce match ne compte plus{e.conteste.rendus && !m.sansEnjeu ? " et les DRIX ont été rendus" : ""}.</p> : (
        <div className="cp-gains"><Gains m={m} j={g} gagne/>{m.sansEnjeu && <span className="cp-gain">{["Sans enjeu DRIX", ...xp.map((j) => `+${nombre(j.xp)} XP${xp.length > 1 ? ` ${j.nom}` : ""}`)].join(" · ")}</span>}<Gains m={m} j={p}/></div>)}
      <Faits faits={[m.sortie && `Meilleure sortie ${m.sortie}`, m.n180 > 0 && `${m.n180} × 180`, m.type === "bot" && m.botNom && `${m.botNom} est joué par l'ordinateur`]}/>
      <Volets id={e.id} volets={[
        (stats || drix.length > 0 || xpEcrits.length > 0) && { cle: "match", titre: "Détails du match", contenu: () => (<>
          {m.type === "bot" && m.botNom && <p className="pf-leg">L'ordinateur a joué à la place de {m.botNom}, en imitant son vrai niveau.</p>}
          {drix.map((j) => <div key={j.nom} className="cp-detail"><h3>DRIX de {j.nom}</h3><dl className="pf-lignes">{j.detail.map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{signe(v)}</dd></div>)}<div><dt>Total</dt><dd>{signe(j.drix)}</dd></div></dl></div>)}
          {xpEcrits.map((j) => <div key={j.nom} className="cp-detail"><h3>XP de {j.nom}</h3><dl className="pf-lignes">{j.xpLignes.map((l, i) => <div key={i}><dt>{l.label}</dt><dd>+{nombre(Number(l.xp))}</dd></div>)}{j.xpLignes.length > 1 && <div><dt>Total</dt><dd>+{nombre(j.xp)}</dd></div>}</dl></div>)}
          {stats && <div className="cp-detail"><h3>Statistiques</h3><PanneauStatsMatch vue="match" {...stats}/></div>}
        </>) },
        m.manches.length > 0 && { cle: "manches", titre: "Manche par manche", contenu: () => (stats ? <PanneauStatsMatch vue="manches" {...stats}/> : <Manches manches={m.manches}/>) },
      ]}/>
      <Reactions id={e.id} quoi={`le match ${g.nom} contre ${p.nom}`}/>
    </article>
  );
};

// ── Une partie partagée depuis un jeu ──────────────────────────────────────────
const ILLUSTRATIONS = { x01: "501", cricket: "cricket", capital: "capital", "horloge-double": "rush" };
const Partie = ({ e }) => {
  const m = modelePartie(e.carte.d), p = e.data;
  return (
    <article className="pf-carte cp-carte" aria-label={`${m.titre}, partagé par ${p.joueur_pseudo}`}>
      <div className="cp-tete">
        <Portrait id={p.joueur_id} nom={p.joueur_pseudo} photo={p.joueur_photo} muet/>
        <div className="cp-tete-texte"><p className="cp-qui"><Nom id={p.joueur_id} nom={p.joueur_pseudo}/> <span aria-hidden="true">·</span> <Quand date={e.date}/></p><h3 className="cp-titre">{m.titre}</h3>{m.details && <p className="pf-leg">{m.details}</p>}</div>
        {ILLUSTRATIONS[m.jeu] && <Illustration nom={ILLUSTRATIONS[m.jeu]} sizes="52px" className="cp-vignette"/>}
      </div>
      <ol className="cp-podium">
        {m.joueurs.map((j, i) => <li key={i} className={j.gagnant && !m.solo ? "or" : ""}><span>{j.nom}{j.gagnant && !m.solo && <small>{m.egalite ? "à égalité" : "vainqueur"}</small>}{j.detail && <small>{j.detail}</small>}</span><b>{j.score}{j.unite && ` ${j.unite}`}</b></li>)}
      </ol>
      <Faits faits={m.faits.map(([n, v]) => (n ? `${n} : ${v}` : v))}/>
      {m.stats && <Volets id={e.id} volets={[["match", "Détails du match"], ["manches", "Manche par manche"]].map(([cle, titre]) => ({ cle, titre, contenu: () => <PanneauStatsMatch vue={cle} manches={m.stats.manches} stats={m.stats.stats} nomA={m.stats.noms[0]} nomB={m.stats.noms[1]}/> }))}/>}
      <Reactions id={e.id} quoi={`la partie de ${p.joueur_pseudo}`}/>
    </article>
  );
};

// ── Récompense du jour : un défi, ou les deux d'un même joueur ─────────────────
const TABLES = { finish: "chrono_finish_scores", scoreur: "chrono_scoreur_scores" };
const Classement = ({ carte, onFermer }) => {
  const { joueur } = useFil(), jour = jourDefi(carte), [lignes, setLignes] = useState(null), [essai, setEssai] = useState(0);
  useEffect(() => {
    let ok = true;
    sbToutes(`${TABLES[carte.jeu]}?date_jour=eq.${jour}&select=id,joueur_id,joueur_pseudo,temps_ms,erreurs,statut&order=temps_ms.asc,id.asc`)
      .then((l) => { if (ok) setLignes(trierClassement(l)); }).catch(() => { if (ok) setLignes("panne"); });
    return () => { ok = false; };
  }, [carte.jeu, jour, essai]);
  return (
    <Fenetre titre={NOM_DEFI[carte.jeu]} onFermer={onFermer}>
      <p className="pf-leg">Classement du défi du {carte.jour}</p>
      {lignes === null ? <p className="pf-leg" role="status">Chargement du classement…</p>
        : lignes === "panne" ? <div className="rf-message" role="alert"><span>Le classement n'a pas pu être lu.</span><button type="button" onClick={() => { setLignes(null); setEssai((n) => n + 1); }}>Réessayer</button></div>
          : lignes.length === 0 ? <p className="pf-leg">Aucun temps enregistré ce jour-là.</p>
            : <ol className="cp-classement">{lignes.map((l, i) => {
              const moi = joueur && l.joueur_id === joueur.id;
              return <li key={l.joueur_id || i} className={moi ? "moi" : ""}><span>{l.rang ?? "–"}</span><Portrait id={l.joueur_id} nom={l.joueur_pseudo} muet/><Nom id={l.joueur_id} nom={moi ? `${l.joueur_pseudo} (toi)` : l.joueur_pseudo}/><b>{l.rang ? texteTemps(l.temps_ms) : "Abandon"}{l.rang && l.erreurs > 0 && <small>{compte(l.erreurs, "erreur")}</small>}</b></li>;
            })}</ol>}
    </Fenetre>
  );
};
const Defis = ({ e }) => {
  const { maintenant } = useFil(), parts = e.parts || [e], p = e.data, double = parts.length > 1, [ouvert, setOuvert] = useState(null);
  const drix = parts.map((x) => x.carte.drix).filter((v) => v > 0), quand = dateDefi(parts[0].carte, Math.max(...parts.map((x) => x.date)), maintenant);
  const titre = double ? <><Nom id={p.joueur_id} nom={p.joueur_pseudo}/> réalise le doublé !</> : <><Nom id={p.joueur_id} nom={p.joueur_pseudo}/> remporte le défi !</>;
  return (
    <article className="pf-carte cp-carte cp-defis" aria-label={double ? `${p.joueur_pseudo} remporte les deux défis du jour` : `${p.joueur_pseudo} remporte le ${NOM_DEFI[parts[0].carte.jeu]}`}>
      <div className="cp-trophee" aria-hidden="true"><Illustration nom="tournoi" sizes="130px"/></div>
      <div className="cp-defis-corps">
        <h3 className="cp-titre">{titre}</h3>
        {parts.map(({ id, carte }) => {
          const contenu = <><span>{NOM_DEFI[carte.jeu]}</span>{tempsDefi(carte) && <b>{tempsDefi(carte)}</b>}</>;
          return jourDefi(carte) ? <button key={id} type="button" className="cp-defi" aria-haspopup="dialog" onClick={() => setOuvert(carte)}>{contenu}<ChevronRight size={18} aria-hidden="true"/><span className="rf-cache">, voir le classement</span></button> : <p key={id} className="cp-defi">{contenu}</p>;
        })}
        <p className="pf-mini">{parts[0].carte.jour ? "Défi du " : ""}{quand}{drix.length > 0 && ` · ${drix.map((d) => `+${d}`).join(" et ")} DRIX`}</p>
      </div>
      {parts.some((x) => !estFabriquee(x.id)) && <div className={`cp-deux${double ? "" : " seul"}`}>{parts.map((x) => <Reactions key={x.id} id={x.id} nom={double ? NOM_DEFI[x.carte.jeu].split(" ")[0] : null} quoi={`la victoire de ${p.joueur_pseudo} au ${NOM_DEFI[x.carte.jeu]}`}/>)}</div>}
      {ouvert && <Classement carte={ouvert} onFermer={() => setOuvert(null)}/>}
    </article>
  );
};

// ── Les petites nouvelles ──────────────────────────────────────────────────────
const Breve = ({ e, visuel, quoi, nom, children, detail }) => (
  <article className="pf-carte cp-carte" aria-label={`${nom} : ${quoi}`}>
    <div className="cp-tete">
      <Portrait id={e.data.joueur_id} nom={nom} photo={e.data.joueur_photo} muet/>
      <div className="cp-tete-texte"><p className="cp-qui"><Nom id={e.data.joueur_id} nom={nom}/> <span aria-hidden="true">·</span> <Quand date={e.date}/></p><p className="cp-titre">{children}</p>{detail && <p className="pf-leg">{detail}</p>}</div>
      {visuel && <span className="cp-visuel" aria-hidden="true">{visuel}</span>}
    </div>
    <Reactions id={e.id} quoi={quoi}/>
  </article>
);
// Le nom écrit dans une ancienne publication peut avoir changé depuis : on prend celui d'aujourd'hui.
const Badge = ({ e }) => { const b = { ...e.carte.badge, ...(({ nom, desc } = {}) => (nom ? { nom, desc } : {}))(ALL_BADGES.find((x) => x.id === e.carte.badge.id)) }; return <Breve e={e} nom={e.data.joueur_pseudo} quoi={`le badge de ${e.data.joueur_pseudo}`} detail={b.desc} visuel={<BadgeVisual b={b} size={56}/>}>Badge débloqué : {b.nom}</Breve>; };
const Palier = ({ e }) => {
  const m = e.data, haut = m.sens === "haut", { titre } = gradeDe(m.drix_apres || 1000);
  return <Breve e={e} nom={m.joueur_pseudo} quoi={`le palier de ${m.joueur_pseudo}`} detail={`${titre} · ${nombre(m.drix_avant || 1000)} → ${nombre(m.drix_apres || 1000)} DRIX`} visuel={<Blason drix={m.drix_apres || 1000} size={52}/>}>{haut ? `Franchit les ${nombre(m.palier)} DRIX` : `Repasse sous les ${nombre(m.palier)} DRIX`}</Breve>;
};
const Entrainement = ({ e }) => <Breve e={e} nom={e.data.joueur_pseudo} quoi={`l'entraînement de ${e.data.joueur_pseudo}`} detail={e.data.drix_apres ? `${nombre(e.data.drix_apres)} DRIX au total` : null} visuel={<Dumbbell size={30} color="#F5BB43"/>}>Comptage de finish{e.data.variation ? ` : ${signe(e.data.variation)} DRIX` : ""}</Breve>;
const Presence = ({ e }) => {
  const { bars, ouvrirBar, maintenant } = useFil(), slug = e.data.bar_slug, bar = bars?.find((b) => b.slug === slug), nom = bar?.nom || slug || "un bar de fléchettes";
  // « Présent » seulement quelques heures : la semaine d'après, la personne n'y est plus.
  const y = maintenant - e.date < 4 * 3600000;
  return <Breve e={e} nom={e.data.joueur_pseudo} quoi={`la sortie de ${e.data.joueur_pseudo}`} visuel={<MapPin size={30} color="#F5BB43"/>}>{y ? "Est à " : "Était à "}{bar ? <button type="button" className="cp-nom cp-bar" onClick={() => ouvrirBar(slug)}>{nom}</button> : nom}</Breve>;
};
const Doublette = ({ e }) => {
  const c = e.carte, p = e.data;
  return (
    <article className="pf-carte cp-carte cp-match drix" aria-label={`Doublette partagée par ${p.joueur_pseudo}`}>
      <p className="cp-genre"><Swords size={18} aria-hidden="true"/><b>Doublette</b><span> · {c.format}</span><Quand date={e.date}/></p>
      <ol className="cp-podium">
        <li className="or"><span>{c.gagnants}<small>vainqueurs</small></span>{c.drix && <b>{signe(c.drix[0])} DRIX</b>}</li>
        <li><span>{c.perdants}</span>{c.drix && <b>{signe(c.drix[1])} DRIX</b>}</li>
      </ol>
      <Reactions id={e.id} quoi={`la doublette de ${p.joueur_pseudo}`}/>
    </article>
  );
};

const GENRES = { texte: Message, duel: Match, partie: Partie, badge: Badge, defi: Defis, doublette: Doublette };
const TYPES = { defis: Defis, palier: Palier, entrainement: Entrainement, presence: Presence };
export const Carte = ({ e, onSupprimer }) => { const C = TYPES[e.type] || GENRES[e.carte?.genre]; return C ? <C e={e} onSupprimer={onSupprimer}/> : null; };
