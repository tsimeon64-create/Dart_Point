// ── MES STATISTIQUES ───────────────────────────────────────────────────────────
// Cinq onglets, une seule période et un seul mode pour tous. L'onglet, la période et le mode sont retrouvés
// en revenant d'un match, d'un exercice ou d'un profil. Les calculs sont dans calculs.js et statsJoueur.js.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChartNoAxesColumn, User } from "lucide-react";
import { lireDebut } from "../classement/lectures.js";
import { libelleSaison, numeroSaison } from "../classement/calculs.js";
import { Attente, Onglets, Panne, Perime, Vide } from "../profil/Composants";
import { cleDe, estRelu, lireBadges, lireBase, lireMouvements, lireRang, lireSorties, lireVisites, preparer, useLecture } from "../profil/donnees.js";
import { JOUR } from "../profil/formats.js";
import { useEtatEcran } from "../profil/memoire.js";
import { calculerStats, variationsParDuel } from "../profil/statsJoueur.js";
import { PERIODES, choixModes, datesEcrites, ecarts, estCricket, filtrerDuels, modeActif } from "./calculs.js";
import { ChoixPeriode } from "./ChoixPeriode";
import { useObjectif } from "./Coach";
import { DetailMatch } from "./DetailMatch";
import { OngletBilan } from "./OngletBilan";
import { OngletDuels } from "./OngletDuels";
import { OngletFinitions } from "./OngletFinitions";
import { OngletRecords } from "./OngletRecords";
import { OngletScores } from "./OngletScores";
import "../duel/commun.css";
import "./stats.css";

const PAGE = "profil-stats";
const ONGLETS = [["bilan", "Bilan", OngletBilan], ["scores", "Scores", OngletScores], ["finitions", "Finitions", OngletFinitions], ["duels", "Duels", OngletDuels], ["records", "Records", OngletRecords]];

export const PageStats = ({ joueur: moi, setPage, onRetour }) => {
  const id = moi.id, cle = (quoi) => cleDe(moi, id, quoi);
  const [onglet, setOnglet] = useEtatEcran(PAGE, "onglet", "bilan"), [periode, setPeriode] = useEtatEcran(PAGE, "periode", "10"), [voulu, setMode] = useEtatEcran(PAGE, "mode", null);
  const [match, setMatch] = useState(null), suite = useRef(null);

  const base = useLecture(cle("base"), () => lireBase(id)), b = base.valeur?.joueur ? base.valeur : null, resetAt = b?.resetAt || 0;
  const mvts = useLecture(cle("mouvements"), () => lireMouvements(id)), rang = useLecture(cle("rang"), () => lireRang(id)), saison = useLecture(cle("debut-saison"), lireDebut);
  const sorties = useLecture(cle("sorties"), () => lireSorties(id), !!b && onglet === "finitions", resetAt);   // relu après une remise à zéro
  const visites = useLecture(cle("visites"), () => lireVisites(id), onglet === "records"), badges = useLecture(cle("badges"), () => lireBadges(b), !!b && onglet === "records" && estRelu(base), b);

  // Tout se calcule sur les matchs déjà lus : changer vite de période ne peut pas afficher un autre résultat.
  const prep = useMemo(() => (b ? preparer(b) : null), [b]), officiels = useMemo(() => prep?.stats.vues.map((v) => v.duel) || [], [prep]);
  const modes = useMemo(() => choixModes(officiels), [officiels]), mode = modeActif(voulu, modes), debutSaison = saison.valeur || 0;
  const par = useMemo(() => Object.fromEntries(PERIODES.map(([p]) => [p, p === "saison" && !debutSaison ? null : filtrerDuels({ officiels, periode: p, mode, debutSaison, resetAt })])), [officiels, mode, debutSaison, resetAt]);
  const f = par[periode], pseudo = b?.joueur.pseudo || moi.pseudo;
  const chiffrer = useCallback((duels) => ({ ...calculerStats({ duels, id, pseudo }), resetAt }), [id, pseudo, resetAt]);
  const s = useMemo(() => chiffrer(f?.duels || []), [f, chiffrer]), avant = useMemo(() => chiffrer(par.tout.duels), [par, chiffrer]);
  const e = useMemo(() => ecarts(s, f?.precedents ? chiffrer(f.precedents.duels) : null), [s, f, chiffrer]);
  const variations = useMemo(() => variationsParDuel(mvts.valeur?.mouvements), [mvts.valeur]);
  const objectif = useObjectif(id, avant.fermeture.taux);

  // Aller dans un autre onglet depuis une carte : on repart du haut (ou de la partie demandée), clavier compris.
  const aller = (o, vers = null) => { suite.current = vers || `st-panneau-${o}`; setOnglet(o); };
  useEffect(() => {
    if (!suite.current) return;
    const el = document.getElementById(suite.current), partie = !suite.current.startsWith("st-panneau"); suite.current = null;
    if (partie) el?.scrollIntoView({ block: "start" }); else window.scrollTo(0, 0);
    el?.focus({ preventScroll: true });
  }, [onglet]);
  const onglets = (o) => { if (o !== onglet) { setOnglet(o); window.scrollTo(0, 0); } };

  const reperes = { debutSaison, resetAt }, nomMode = modes.find(([m]) => m === mode)?.[1] || mode, joue = officiels.length > 0;
  const sur = f ? `${periode === "10" ? (f.duels.length === 10 ? "sur tes 10 derniers matchs" : "sur tes derniers matchs") : periode === "30j" ? "sur 30 jours" : datesEcrites(periode, f, reperes)}, en ${nomMode}` : "";
  const nomSaison = debutSaison ? libelleSaison(numeroSaison(new Date(debutSaison + 31 * JOUR))) : null;   // comme le Classement
  const ctx = b && { page: PAGE, id, joueur: b.joueur, base: b, pseudo, s, avant, e, f, tout: prep.stats, mode, periode, sur, mvts, variations, rang, nomSaison, sorties, visites, badges, resetAt, objectif,
    setPage, aller, ouvrir: setMatch, onPeriode: setPeriode, onRemise: base.relire };

  // Pourquoi l'onglet n'a rien à montrer : jamais joué, remis à zéro, saison illisible, période vide, Cricket.
  const jouer = (texte) => <button type="button" className="rf-bouton" onClick={() => setPage("jeux")}>{texte}</button>;
  const historique = <button type="button" className="rf-bouton" onClick={() => setPeriode("tout")}>Voir tout mon historique</button>;
  const vide = !b ? null
    : !joue ? (resetAt > 0 ? <Vide titre="Aucun match depuis ta remise à zéro" texte="Tes courbes et tes chiffres repartiront à ta prochaine partie.">{jouer("Jouer une partie")}</Vide>
      : <Vide titre="Pas encore de match" texte="Tes courbes et tes chiffres arriveront dès ta première partie.">{jouer("Jouer ma première partie")}</Vide>)
      : !f ? (saison.etat === "charge" ? <Attente hauteurs={[180, 220]} texte="Je cherche la date de début de saison…"/>
        : <Vide titre="Saison indisponible" texte="La date de début de saison n'a pas pu être lue. Je préfère ne rien inventer."><div className="st-duo"><button type="button" className="rf-bouton contour" onClick={saison.relire}>Réessayer</button>{historique}</div></Vide>)
        : !f.duels.length ? <Vide titre="Aucun match sur cette période" texte={`${nomMode}, ${datesEcrites(periode, f, reperes)}.`}>{historique}</Vide>
          : estCricket(mode) && (onglet === "scores" || onglet === "finitions") ? <Vide titre="Le Cricket ne se compte pas en points par volée" texte="Tes victoires et tes adversaires sont dans Bilan et Duels.">{modes.length > 1 && <button type="button" className="rf-bouton" onClick={() => setMode(modes[0][0])}>Voir mes {modes[0][1]}</button>}</Vide> : null;
  const Contenu = ONGLETS.find(([c]) => c === onglet)[2];

  return (
    <div className="rf pf st">
      <div className="st-haut">
        <button type="button" className="rf-icone" aria-label="Retour" onClick={onRetour}><ArrowLeft size={24} aria-hidden="true"/></button>
        <h1 tabIndex={-1}><ChartNoAxesColumn size={26} aria-hidden="true" className="st-orange"/>Mes statistiques</h1>
        <button type="button" className="rf-icone" aria-label="Mon profil" title="Mon profil" onClick={() => setPage("mon-profil")}><User size={24} aria-hidden="true"/></button>
      </div>
      <div className="st-onglets"><Onglets nom="Mes statistiques" panneau="st-panneau" actif={onglet} onChange={onglets} liste={ONGLETS.map(([c, nom]) => ({ cle: c, nom }))}/></div>
      {base.etat === "charge" ? <Attente/> : !b ? <Panne texte="Impossible de charger tes statistiques." onReessayer={base.relire}/> : (<>
        <Perime lecture={base}/>
        {joue && <ChoixPeriode periode={periode} onPeriode={setPeriode} mode={mode} onMode={setMode} modes={modes} par={par} saison={saison} reperes={reperes}/>}
        <div id="st-panneau" role="tabpanel" aria-labelledby={`st-panneau-${onglet}`}><Contenu ctx={ctx} vide={vide}/></div>
      </>)}
      {match && <DetailMatch v={match} variation={variations[match.id]} setPage={setPage} onFermer={() => setMatch(null)}/>}
    </div>
  );
};
