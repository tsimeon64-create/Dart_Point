// ── CONFIGURER LES POULES, PUIS LE TABLEAU FINAL (maquette 03) ────────────────
// Mêmes étapes qu'avant : Poules, Qualification, Cibles, Résumé. Les réglages vivent chez l'écran du tournoi :
// revenir en arrière, ou fermer pour ajouter une équipe, ne les perd pas.
import { useEffect, useRef, useState } from "react";
import { inscrireFenetre } from "../profil/memoire.js";
import { formatDuration, ROUND_LABEL, roundsForBracket } from "../tournoiConfig.js";
import { pluriel } from "./comptes.js";
import { Action, Choix, Compteur, Contre, Ecran, Panneau, Rangee, ReglesPoule } from "./Pieces";
import { computeConsolationCount, consequence, COURT, departEn, direExempts, MINUTES, reglagePoules, reglageTableau } from "./reglages.js";


const deux = (n) => String(n).padStart(2, "0"), manche = (n) => `Premier à ${pluriel(n, "manche")}`;
const Bloc = ({ titre, sous, children }) => <section className="tn-carte" aria-label={titre}><div className="tn-corps"><h2 className="tn-titre">{titre}</h2>{sous && <p className="tn-sous">{sous}</p>}</div>{children}</section>;
const Manches = ({ nom, valeur, onChange }) => <div className="tn-manches" role="group" aria-label={nom}>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={n === valeur} aria-label={`${nom} : premier à ${pluriel(n, "manche")}`} onClick={() => onChange(n)}>{n}</button>)}</div>;
const Inter = ({ titre, sous, actif, possible = true, onChange }) => <button type="button" className="tn-inter" role="switch" aria-checked={actif} aria-disabled={!possible || undefined} onClick={() => possible && onChange(!actif)}><span><b className="tn-titre">{titre}</b><span className="tn-sous">{sous}</span></span><i aria-hidden="true"/></button>;

// `depart` : { config, etape } gardé par l'écran du tournoi. `contexte` : ce que les poules ont donné (tableau seulement).
export const Assistant = ({ phase, ou, inscrits = 0, personnes = 0, doublette, mode, depart = null, contexte = null, enCours = false, onGarder, onFermer, onLancer }) => {
  const [config, setConfig] = useState(depart?.config || {}), [etape, setEtape] = useState(depart?.etape || 0), garder = useRef(onGarder), change = useRef(0);
  const tableau = phase === "tableau", etapes = tableau ? ["Réglages", "Résumé"] : ["Poules", "Qualification", "Cibles", "Résumé"], fin = etapes.length - 1;
  const uniteS = doublette ? "équipe" : "joueur", unites = `${uniteS}s`, qualifiees = (n) => (doublette ? pluriel(n, "équipe qualifiée", "équipes qualifiées") : pluriel(n, "qualifié"));
  useEffect(() => { garder.current = onGarder; });
  useEffect(() => { garder.current?.({ config, etape }); }, [config, etape]);
  const poser = (x) => setConfig((c) => ({ ...c, ...x })), aller = (n) => { change.current = Date.now(); setEtape(n); window.scrollTo(0, 0); };
  const reculer = useRef(null); useEffect(() => { reculer.current = () => (etape ? aller(etape - 1) : onFermer()); });
  useEffect(() => inscrireFenetre(() => reculer.current()), [etape]);   // « Retour » du téléphone : l'étape d'avant
  const r = tableau ? reglageTableau(config, contexte) : reglagePoules(config, inscrits);
  const suivant = () => {
    if (etape < fin) { aller(etape + 1); return; }
    if (Date.now() - change.current < 700) return;   // un double appui sur « Voir le résumé » ne lance pas le tournoi
    onLancer(tableau ? { bracketSize: r.taille, manchesMap: r.manchesMap, petiteFinale: r.petiteFinale, consolante: r.consolante, nbConso: r.nbConso, finalTargets: r.cibles }
      : { poolCount: r.nbPoules, qualifiersPerPool: r.parPoule, manches: r.manches, availableTargets: r.cibles, ciblesMode: "par_poule" });
  };
  const libelle = enCours ? "Lancement…" : etape === fin ? (tableau ? "Lancer le tableau" : "Lancer les poules") : tableau ? "Voir le résumé" : ["Continuer : qualification", "Continuer : cibles", "Voir le résumé"][etape];
  const cadre = (panneau, corps) => (
    <Ecran key={etape} titre={tableau ? "Tableau final" : "Configurer les poules"} ou={ou} onRetour={enCours ? undefined : () => reculer.current()} retour={etape ? etapes[etape - 1] : "Retour"} focus bas={<Action inactive={enCours || !r.valide} onClick={suivant}>{libelle}</Action>}>
      <Panneau sur={[`${deux(etape + 1)} / ${deux(etapes.length)}`, etapes[etape]]} {...panneau}/>{corps}
    </Ecran>
  );

  if (!tableau) {
    const effectif = [mode, pluriel(inscrits, uniteS), doublette && pluriel(personnes, "joueur")].filter(Boolean).join(" · ");
    if (etape === 0) return cadre({ titre: r.titre, texte: effectif, image: "tp-tirage" }, <>
      <div className="tn-carte"><Compteur titre="Nombre de poules" sous={r.conseil ? `Conseillé : ${r.conseil}` : null} valeur={r.nbPoules} min={r.min} max={r.max} noms={["Une poule de moins", "Une poule de plus"]} onChange={(n) => poser({ poolCount: n, poolCountChoisi: true })}/>
        {r.conseil && r.conseil !== r.nbPoules && <button type="button" className="tn-lien" onClick={() => poser({ poolCountChoisi: false })}>Revenir au conseil</button>}</div>
      <Bloc titre="Ce que ça donne"><ul className="tn-puces"><li>{pluriel(r.matchs, "match", "matchs")} de poule en tout</li><li>{r.inegales ? "Au moins " : ""}{pluriel(r.garantis, "match garanti", "matchs garantis")} par {uniteS}</li><li>{qualifiees(r.qualifies)}, tableau final {departEn(r.taille)}</li>{r.inegales && <li>Les poules n'ont pas toutes la même taille.</li>}{r.voulu !== r.parPoule && <li>La plus petite poule n'a que {r.plusPetite} {unites} : {pluriel(r.parPoule, "qualifié")} par poule au lieu de {r.voulu}.</li>}</ul></Bloc>
      {r.dePoules2 > 0 && <p className="tn-alerte">{pluriel(r.dePoules2, "poule")} de 2 {unites} : un seul match, et la soirée s'arrête là pour qui le perd.</p>}
      <p className="tn-note">Dans une poule, tout le monde se rencontre. La composition est tirée au sort au lancement.</p></>);
    if (etape === 1) return cadre({ titre: qualifiees(r.qualifies), texte: `Tableau final ${departEn(r.taille)}`, image: "tp-coupe" }, <>
      {/* Choisir les qualifiés fige le nombre de poules affiché : sinon le conseil bougerait sous le doigt. */}
      <Bloc titre={doublette ? "Équipes qualifiées par poule" : "Qualifiés par poule"}><Choix un nom="Qualifiés par poule" actif={r.parPoule} onChange={(q) => poser({ qualifiersPerPool: q, qualifiersPerPoolVoulu: q, poolCount: r.nbPoules, poolCountChoisi: true })}
        liste={[1, 2, 3].filter((q) => q < r.plusPetite).map((q) => { const x = consequence(r.groupes, q); return [q, q === 1 ? (doublette ? "La 1re" : "Le 1er") : `Les ${q} ${doublette ? "premières" : "premiers"}`, [`${qualifiees(x.qualifies)}`, x.exempts ? pluriel(x.exempts, "exempt") : "aucun exempt", q === r.conseilQualifies && "conseillé"].filter(Boolean).join(" · ")]; })}/>
        <p className="tn-sous">{direExempts(r.exempts, r.taille, uniteS)}{r.exempts > 0 && ` ${doublette ? "Les mieux classées" : "Les mieux classés"} des poules en profitent.`}</p></Bloc>
      <Bloc titre="Manches par match" sous={`Il faut gagner ${pluriel(r.manches, "manche")} pour remporter un match de poule.`}><Manches nom="Match de poule" valeur={r.manches} onChange={(n) => poser({ manches: n })}/></Bloc></>);
    if (etape === 2) return cadre({ titre: pluriel(r.cibles, "cible"), texte: `Poules : environ ${formatDuration(r.duree)}`, image: "tp-cibles" }, <>
      <div className="tn-carte"><Compteur titre="Cibles disponibles" sous={`Conseillé : ${pluriel(r.groupes.length, "cible")}, une par poule`} valeur={r.cibles} min={1} max={12} noms={["Une cible de moins", "Une cible de plus"]} onChange={(n) => poser({ availableTargets: n })}/></div>
      <Bloc titre="Une poule, une cible"><ul className="tn-puces"><li>Chaque poule reste sur la même cible et joue à son rythme.</li>{r.cibles < r.groupes.length && <li>{pluriel(r.groupes.length - r.cibles, "poule devra", "poules devront")} attendre ou partager une cible.</li>}{r.cibles > r.groupes.length && <li>{pluriel(r.cibles - r.groupes.length, "cible ne servira", "cibles ne serviront")} pas pendant les poules.</li>}<li>L'appli conseille un match par cible libre, et évite les matchs à la suite quand c'est possible.</li><li>Pas d'alerte sur les téléphones pendant les poules : tout le monde est déjà autour de sa cible.</li></ul></Bloc>
      <p className="tn-note">Durée indicative : {MINUTES} minutes par match. Tu pourras changer le nombre de cibles pendant le tournoi.</p></>);
    const options = [r.suite.petiteFinale && "petite finale", r.suite.consolante && "consolante"].filter(Boolean);
    return cadre({ titre: r.titre, texte: effectif, image: "tp-tableau" }, <>
      <div className="tn-liste large">
        <Rangee cible="r0" image={doublette ? "tp-doublette" : "tp-simple"} titre={doublette ? "Doublettes" : "Simple"} sous={`${r.inegales ? "Au moins " : ""}${pluriel(r.garantis, "match garanti", "matchs garantis")} par ${uniteS}`} action={mode} onClick={() => aller(0)}/>
        <Rangee cible="r1" image="tp-duel" titre={pluriel(r.matchs, "rencontre")} sous={manche(r.manches)} action={r.manches > 1 ? `${r.manches} à ${2 * r.manches - 1} manches` : "1 manche"} onClick={() => aller(1)}/>
        <Rangee cible="r2" image="tp-cibles" titre={pluriel(r.cibles, "cible")} sous={r.cibles >= r.groupes.length ? "Une cible par poule" : "Les poules se partagent les cibles"} action={formatDuration(r.duree)} onClick={() => aller(2)}/>
        <Rangee cible="r3" image="tp-coupe" titre={qualifiees(r.qualifies)} sous={`${r.parPoule === 1 ? (doublette ? "La 1re" : "Le 1er") : `Les ${r.parPoule} ${doublette ? "premières" : "premiers"}`} de chaque poule${r.exempts ? ` · ${pluriel(r.exempts, "exempt")}` : ""}`} action={COURT[roundsForBracket(r.taille)[0]]} onClick={() => aller(1)}/>
      </div>
      <p className="tn-note">Touche une ligne pour la modifier.</p>
      <Bloc titre={`Environ ${formatDuration(r.duree + r.suite.duree)} pour tout le tournoi`}><dl className="tn-rangees">{[["Poules, hors barrages", r.duree], [`Tableau final${options.length ? `, avec ${options.join(" et ")}` : ""}`, r.suite.duree]].map(([t, d]) => <div key={t} className="tn-paire"><dt className="tn-sous">{t}</dt><dd>{formatDuration(d)}</dd></div>)}</dl><p className="tn-sous">Durées indicatives, à {MINUTES} minutes par match. Une égalité parfaite peut ajouter 1 à 3 barrages en 701. Le tableau se règle après les poules : sa durée peut changer.</p></Bloc>
      <ReglesPoule mots={unites}/></>);
  }

  const depart1 = COURT[roundsForBracket(r.taille)[0]];
  if (etape === 0) {
    const paires = contexte.croisements(r.taille);
    return cadre({ titre: `Départ ${departEn(r.taille)}`, texte: `${qualifiees(r.qualifies)} · environ ${formatDuration(r.duree)}`, image: "tp-tableau" }, <>
      {r.tailles.length > 1 && <Bloc titre="Taille du tableau"><Choix un nom="Taille du tableau" actif={r.taille} onChange={(n) => poser({ bracketSize: n })} liste={r.tailles.map((t) => [t, `Départ ${departEn(t)}`, t === r.qualifies ? "Tout le monde joue le premier tour" : direExempts(t - r.qualifies, t, uniteS)])}/></Bloc>}
      <Bloc titre="Les premiers matchs" sous={r.exempts ? direExempts(r.exempts, r.taille, uniteS) : `Les ${unites} d'une même poule sont ${doublette ? "séparées" : "séparés"} le plus longtemps possible.`}><ul className="tn-rangees">{paires.map(([a, b], i) => <li key={i} style={{ padding: "10px 0" }}>{a && b ? <b><Contre a={a.nom} b={b.nom}/></b> : <><b>{(a || b)?.nom || "Place libre"}</b> <span className="tn-sous">Qualifié d'office</span></>}</li>)}</ul></Bloc>
      <Bloc titre="Options">
        <Inter titre="Petite finale" sous={r.petitePossible ? "Les deux perdants des demies jouent la 3e place." : r.taille < 4 ? "Possible à partir des demi-finales." : "Impossible ici : il n'y aura pas deux perdants en demi-finale."} actif={r.petiteFinale} possible={r.petitePossible} onChange={(v) => poser({ petiteFinale: v })}/>
        <Inter titre="Consolante" sous={r.consoPossible ? `Un second tableau pour ${pluriel(r.repeches, `${uniteS} non qualifié${doublette ? "e" : ""}`, `${unites} non qualifié${doublette ? "es" : "s"}`)}.` : `Il faut au moins 2 ${unites} non ${doublette ? "qualifiées" : "qualifiés"}.`} actif={r.consolante} possible={r.consoPossible} onChange={(v) => poser({ consolante: v })}/>
        {r.consolante && computeConsolationCount(contexte.groupes, contexte.parPoule, 3) > computeConsolationCount(contexte.groupes, contexte.parPoule, 2) && <Choix nom="Places en consolante" actif={r.nbConso} onChange={(n) => poser({ nbConso: n })} liste={[2, 3].map((n) => [n, `${n} par poule`, `${pluriel(computeConsolationCount(contexte.groupes, contexte.parPoule, n), uniteS)}`])}/>}
        {r.consolante && r.exemptsConso > 0 && <p className="tn-sous">Dans la consolante, {pluriel(r.exemptsConso, "qualification d'office", "qualifications d'office")} au premier tour, faute d'adversaire.</p>}</Bloc>
      <Bloc titre="Manches par tour" sous="Le nombre de manches à gagner. Des matchs plus longs vers la fin, c'est plus de suspense."><div className="tn-rangees">{r.tours.map((t) => <div key={t} className="tn-tour-manches"><span>{ROUND_LABEL[t]}</span><Manches nom={ROUND_LABEL[t]} valeur={r.manchesMap[t]} onChange={(n) => poser({ manchesMap: { ...r.manchesMap, [t]: n } })}/></div>)}<div className="tn-tour-manches"><span>Tous les tours</span><Manches nom="Tous les tours" valeur={new Set(r.tours.map((t) => r.manchesMap[t])).size === 1 ? r.manchesMap[r.tours[0]] : null} onChange={(n) => poser({ manchesMap: { ...r.manchesMap, ...Object.fromEntries(r.tours.map((t) => [t, n])) } })}/></div></div></Bloc>
      <div className="tn-carte"><Compteur titre="Cibles pour le tableau" sous={r.consolante ? "Partagées entre le tableau principal et la consolante." : null} valeur={r.cibles} min={1} max={12} noms={["Une cible de moins", "Une cible de plus"]} onChange={(n) => poser({ finalTargets: n })}/></div></>);
  }
  return cadre({ titre: `Tableau de ${r.taille}`, texte: `${qualifiees(r.qualifies)} · ${pluriel(r.matchs, "match", "matchs")}`, image: "tp-tableau" }, <>
    <div className="tn-liste large">
      <Rangee cible="t0" image="tp-coupe" titre={qualifiees(r.qualifies)} sous={r.exempts ? `${pluriel(r.exempts, "exempt")} au premier tour` : "Tout le monde joue le premier tour"} action={depart1} onClick={() => aller(0)}/>
      <Rangee cible="t1" image="tp-mvp" titre="Petite finale" sous={r.petiteFinale ? `Pour la 3e place · ${manche(r.manchesMap.petite_finale).toLowerCase()}` : "Pas de 3e place"} action={r.petiteFinale ? "Oui" : "Non"} onClick={() => aller(0)}/>
      <Rangee cible="t2" image="tp-duel" titre="Consolante" sous={r.consolante ? `${pluriel(r.repeches, uniteS)} · ${manche(r.manchesMap.consolante).toLowerCase()}` : "Pas de second tableau"} action={r.consolante ? "Oui" : "Non"} onClick={() => aller(0)}/>
      <Rangee cible="t3" image="tp-cibles" titre={pluriel(r.cibles, "cible")} sous={r.consolante ? "Partagées entre les deux tableaux" : "Pour le tableau principal"} action={formatDuration(r.duree)} onClick={() => aller(0)}/>
    </div>
    <p className="tn-note">Grande finale : {manche(r.manchesMap.finale).toLowerCase()}. Durée indicative du tableau, à {MINUTES} minutes par match de 2 manches. Une fois le tableau lancé, les scores de poule ne changent plus.</p></>);
};
