// ── « NOUVEAU DUEL » : choisir un adversaire ───────────────────────────────────
// Un appui sur un joueur ouvre ses réglages (« Préparer le duel »). Rien ne s'ouvre tout seul ici : la
// rivalité est un bandeau, l'aide se demande. `choisirAmi` : ouverte par « Défier un ami », les amis d'abord.
import { useEffect, useMemo, useState } from "react";
import { ChevronRight, CircleHelp, Search, Trophy, User, X } from "lucide-react";
import { parPaquets, sb, sbToutes } from "../base.js";
import { Blason } from "../classement/Blason";
import { visible } from "../classement/calculs.js";
import { Attente, AvatarRang, Panne, Perime, Segments, Vide, VoirPlus, useEnvoi } from "../profil/Composants";
import { Etoile, TRIS, useAmis, useListeAmis } from "../profil/Amis";
import { cleDe, estRelu, lireMonDrix, useLecture } from "../profil/donnees.js";
import { bilansContre } from "../profil/statsJoueur.js";
import { compte, delai, nombre } from "../profil/formats.js";
import { useEtatEcran } from "../profil/memoire.js";
import { pageJoueur } from "../profil/liens.js";
import { Doublette } from "./Doublette";
import { MatchOuvert } from "./MatchOuvert";
import { Rivalite } from "./Rivalite";
import { NOM_TYPE, aContester, bilanEcrit, caseAValider, formatEcrit, recents, resteEcrit, resultatEcrit, trouver } from "./preparer.js";
import { contesterResultat } from "./contester.js";
import { pageDuel } from "./pages.js";
import "../profil/profil.css";
import "./commun.css";
import "./preparer.css";

const PAR_PAGE = 30, TROUVES = 10, memeId = (a, b) => String(a) === String(b);
const COLONNES = "id,date,statut,type,mode,manches,gagnant_id,challenger_id,challenger_pseudo,defie_id,defie_pseudo,score_manches_challenger,score_manches_defie,valide_challenger,valide_defie";
const lireMesMatchs = async (id) => {
  const [duels, drix] = await Promise.all([sbToutes(`duels?or=(challenger_id.eq.${id},defie_id.eq.${id})&order=date.desc,id.desc&select=${COLONNES}`), lireMonDrix(id)]);
  return { duels, drix };
};
const lireVisages = (ids) => parPaquets(ids, (l) => sb(`joueurs?id=in.(${l})&select=id,pseudo,photo,drix,anonymise`));
// La valeur, une fois qu'on a fini de taper.
const useApres = (v, ms) => { const [r, setR] = useState(v); useEffect(() => { const t = setTimeout(() => setR(v), ms); return () => clearTimeout(t); }, [v, ms]); return r; };

const Ligne = ({ p, monDrix, bilan, rival, setPage, children }) => {
  const connu = p.drix != null, e = connu && monDrix != null ? p.drix - monDrix : null;
  return (
    <li className="rf-carte pf-joueur">
      <button type="button" onClick={() => setPage(pageDuel(p.id))}>
        <AvatarRang joueur={p}/>
        <span className="pf-joueur-corps"><b><span className="rf-cache">Préparer un duel contre </span>{p.pseudo}{rival && <> <span className="pf-etiquette">Rival</span></>}</b>
          <span className="pf-mini" style={{ display: "block" }}>{connu ? <><Blason drix={p.drix} nomme size={18} style={{ verticalAlign: "-4px", marginRight: 5 }}/>{nombre(p.drix)} DRIX</> : "DRIX illisible"}{e != null && <> · <span style={{ whiteSpace: "nowrap" }}>{e ? `${nombre(Math.abs(e))} de ${e > 0 ? "plus" : "moins"}` : "comme toi"}</span></>}</span>
          {bilan && <span className="pf-mini" style={{ display: "block" }}>{bilan}</span>}</span>
      </button>
      {children}
      <button type="button" className="rf-icone" aria-label={`Voir la fiche de ${p.pseudo}`} onClick={() => setPage(pageJoueur(p.id))}><User size={22} aria-hidden="true" style={{ color: "var(--rf-second)" }}/></button>
    </li>
  );
};

const Resultat = ({ d, joueur, onFait }) => {
  const [enCours, envoyer] = useEnvoi();
  const accepter = () => envoyer(async () => {
    try { await sb(`duels?id=eq.${d.id}`, { method: "PATCH", prefer: "return=minimal", body: JSON.stringify({ [caseAValider(d, joueur.id)]: true }) }); onFait(); }
    catch { window.dpToast?.("Impossible de valider pour l'instant. Réessaie.", "error"); }
  });
  return (
    <div className="pf-carte">
      <h3 className="pf-h3">{resultatEcrit(d, joueur.id)}</h3>
      <p className="pf-leg">{formatEcrit(d.mode, d.manches || 1)} · {NOM_TYPE[d.type] || "classé"} · {delai(d.date)} · {resteEcrit(d)} pour contester</p>
      <div className="pr-deux" style={{ marginTop: 10 }}>
        <button type="button" className="rf-bouton contour petit" disabled={enCours} onClick={accepter}>C'est exact</button>
        <button type="button" className="rf-bouton danger petit" disabled={enCours} onClick={() => envoyer(async () => { if (await contesterResultat(d, joueur)) onFait(); })}>Contester</button>
      </div>
    </div>
  );
};

export const NouveauDuel = ({ page, joueur, setPage, onAide, choisirAmi = false }) => {
  const [onglet, setOnglet] = useEtatEcran(page, "onglet", "seul"), [q, setQ] = useEtatEcran(page, "q", ""), [n, setN] = useEtatEcran(page, "n", PAR_PAGE);
  const [vu, setVu] = useState(false), [faits, setFaits] = useState([]);
  const amis = useAmis(joueur), matchs = useLecture(cleDe(joueur, joueur.id, "mes-matchs"), () => lireMesMatchs(joueur.id));
  const duels = matchs.valeur?.duels, monDrix = matchs.valeur?.drix ?? joueur.drix ?? null;
  const bilans = useMemo(() => bilansContre(duels, joueur.id), [duels, joueur.id]), derniers = useMemo(() => recents(duels, joueur.id), [duels, joueur.id]);
  const { liste, tri, setTri, favori, rival } = useListeAmis(page, joueur, amis.valeur, bilans);
  const amisIds = useMemo(() => new Set(liste.map((a) => String(a.id))), [liste]);

  // Tous les pseudos, lus une seule fois, au premier mot cherché : ensuite tout se passe sur le téléphone.
  // Aucune réponse ne peut donc arriver en retard, et « Zoe » trouve « Zoé », ce que la base ne sait pas faire.
  const cherche = q.trim(), large = cherche.length >= 2;
  const tous = useLecture(cleDe(joueur, "tous", "pseudos"), () => sbToutes("joueurs?select=id,pseudo,drix,anonymise&order=pseudo.asc,id.asc"), large);
  const mesAmis = cherche ? trouver(liste, cherche) : liste;
  const autres = useMemo(() => (large ? trouver((tous.valeur || []).filter((j) => visible(j) && !memeId(j.id, joueur.id) && !amisIds.has(String(j.id))), cherche) : []), [large, tous.valeur, cherche, amisIds, joueur.id]);
  // Les photos sont lourdes : on ne lit que celles des visages montrés, une fois qu'on a fini de taper.
  const sansPhoto = [...derniers.filter((r) => !amisIds.has(String(r.id))), ...autres.slice(0, TROUVES)].map((j) => j.id).sort().join(",");
  const aLire = useApres(sansPhoto, 350), visages = useLecture(cleDe(joueur, aLire, "visages"), () => lireVisages(aLire.split(",")), !!aLire);
  const profils = useMemo(() => new Map([...(visages.valeur || []), ...Object.values(amis.valeur?.profils || {})].map((p) => [String(p.id), p])), [visages.valeur, amis.valeur]);

  // Un match abandonné ou terminé sur l'autre téléphone quitte la liste tout seul.
  const ouverts = useMemo(() => (duels || []).filter((d) => d.statut === "accepte"), [duels]), relireMatchs = matchs.relire;
  // Une carte traitée s'en va tout de suite, sans attendre la relecture, qui dira ensuite le vrai état.
  const fini = (id) => { setFaits((l) => [...l, id]); relireMatchs(); }, reste = (d) => matchs.frais || !faits.includes(d.id);
  useEffect(() => {
    if (!ouverts.length) return undefined;
    const t = setInterval(() => {
      if (document.hidden) return;
      sb(`duels?id=in.(${ouverts.slice(0, 60).map((d) => d.id).join(",")})&select=id,statut`).then((l) => { if (l.some((d) => d.statut !== "accepte")) relireMatchs(); }).catch(() => { /* au prochain tour */ });
    }, 15000);
    return () => clearInterval(t);
  }, [ouverts, relireMatchs]);

  const titre = <div className="pr-tete"><h1 tabIndex={-1} style={{ outline: "none" }}>{choisirAmi ? "Défier un ami" : "Nouveau duel"}</h1>
    <button type="button" className="rf-icone" aria-label="Aide" onClick={onAide}><CircleHelp size={26} strokeWidth={1.8} aria-hidden="true"/></button></div>;
  if (amis.etat === "erreur" || matchs.etat === "erreur") return <div className="rf pf pr-page">{titre}<Panne texte="Impossible de charger tes amis et tes matchs." onReessayer={() => { amis.relire(); matchs.relire(); }}/></div>;
  // On attend la PREMIÈRE relecture : un match tout juste fini serait encore « ouvert », et la liste bougerait sous
  // le doigt. Les suivantes se font sans vider la page : on perdrait sa place, et le clavier en pleine recherche.
  const relus = estRelu(amis) && estRelu(matchs);
  if (relus && !vu) setVu(true);
  if (!relus && !vu) return <div className="rf pf pr-page">{titre}<Attente hauteurs={[46, 50, 96, 76, 76, 76]} texte="Chargement de tes amis et de tes matchs…"/></div>;

  const contests = matchs.ancien ? [] : aContester(duels, joueur.id).filter(reste), aReprendre = matchs.ancien ? [] : ouverts.filter(reste), contre = new Map(bilans.map((b) => [String(b.id), b]));
  // `lu` : la fiche telle que la base la donne. Un ami dont la fiche n'est pas revenue n'a pas « 1 000 DRIX ».
  const lu = (p) => profils.get(String(p.id));
  const ligne = (p, extra) => <Ligne key={p.id} p={{ ...p, photo: p.photo || lu(p)?.photo, drix: (amisIds.has(String(p.id)) ? lu(p)?.drix : p.drix) ?? null }} monDrix={monDrix} bilan={bilanEcrit(contre.get(String(p.id)), p.pseudo)} setPage={setPage} {...extra}/>;
  const ligneAmi = (a) => ligne(a, { rival: a === rival, children: <Etoile ami={a} favori={favori}/> });
  const favoris = mesAmis.filter((a) => a.fav), sansFavoris = mesAmis.filter((a) => !a.fav), visibles = derniers.filter((r) => !profils.get(String(r.id))?.anonymise);

  const enCours = !cherche && aReprendre.length > 0 && (
    <section className="pf-col" key="ouverts"><h2 className="pf-h2">{aReprendre.length > 1 ? "Matchs à reprendre" : "Match à reprendre"}</h2>
      {aReprendre.map((d) => <MatchOuvert key={d.id} duel={d} titre={`Contre ${(memeId(d.challenger_id, joueur.id) ? d.defie_pseudo : d.challenger_pseudo) || "un joueur"}`} setPage={setPage} onFini={() => fini(d.id)}/>)}</section>
  );
  const aVoir = !cherche && contests.length > 0 && (
    <section className="pf-col" key="contests"><h2 className="pf-h2">{contests.length > 1 ? "Résultats à vérifier" : "Résultat à vérifier"}</h2>
      {contests.map((d) => <Resultat key={d.id} d={d} joueur={joueur} onFait={() => fini(d.id)}/>)}</section>
  );
  const rivalite = !cherche && <Rivalite key="rivalite" page={page} joueur={joueur} monDrix={monDrix} duels={duels} setPage={setPage}/>;
  const recherche = (
    <div className="pf-recherche" key="recherche">
      <Search size={20} aria-hidden="true"/>
      <input className="pf-saisie" type="search" autoComplete="off" enterKeyHint="search" value={q} onChange={(e) => { setQ(e.target.value); setN(PAR_PAGE); }} placeholder="Rechercher un joueur" aria-label="Rechercher un joueur à défier"/>
      {q && <button type="button" aria-label="Effacer la recherche" onClick={() => setQ("")}><X size={20} aria-hidden="true"/></button>}
    </div>
  );
  const blocRecents = !cherche && visibles.length > 0 && (
    <section key="recents"><h2 className="pf-h2">Récents</h2>
      <ul className="pr-suite">{visibles.map((r) => { const p = profils.get(String(r.id)) || r; return (
        <li key={r.id}><button type="button" onClick={() => setPage(pageDuel(r.id))}><AvatarRang joueur={p}/><b title={p.pseudo}><span className="rf-cache">Préparer un duel contre </span>{p.pseudo}</b><span className="pf-mini">{delai(r.date)}</span></button></li>); })}</ul></section>
  );
  const blocAmis = (
    <section className="pf-col" key="amis">
      {favoris.length > 0 && (<><h2 className="pf-h2">Favoris</h2><ul className="pr-liste">{favoris.map(ligneAmi)}</ul></>)}
      {liste.length > 0 ? (<>
        <div className="pf-entre"><h2 className="pf-h2">{favoris.length ? "Mes autres amis" : "Mes amis"}</h2>
          {!cherche && liste.length > 1 && <select className="pf-saisie" style={{ width: 176, textOverflow: "ellipsis" }} aria-label="Trier mes amis" value={tri} onChange={(e) => setTri(e.target.value)}>{Object.entries(TRIS).map(([k, nom]) => <option key={k} value={k}>{k === "drix" || k === "nom" ? `Par ${nom === "DRIX" ? nom : "nom"}` : nom}</option>)}</select>}</div>
        {sansFavoris.length > 0 ? <ul className="pr-liste">{sansFavoris.slice(0, n).map(ligneAmi)}</ul> : cherche ? <p className="pf-leg">{favoris.length ? "Aucun autre ami" : "Aucun ami"} pour « {cherche} ».</p> : <p className="pf-leg">Tous tes amis sont en favoris.</p>}
        <VoirPlus reste={sansFavoris.length - n} onClick={() => setN(n + PAR_PAGE)}/>
      </>) : !cherche && <Vide titre="Aucun ami pour l'instant" texte="Pas besoin d'être amis pour jouer : cherche un joueur par son pseudo, puis touche-le pour préparer le duel."/>}
    </section>
  );
  const blocAutres = large && (
    <section className="pf-col" key="autres"><h2 className="pf-h2">Autres joueurs</h2>
      {tous.etat === "charge" ? <p className="pf-leg" role="status">Recherche…</p> : tous.etat === "erreur" ? <Panne texte="La recherche n'a pas abouti. Vérifie ta connexion." onReessayer={tous.relire}/>
        : !autres.length ? <p className="pf-leg">Aucun autre joueur pour « {cherche} ».</p> : (<>
          <ul className="pr-liste">{autres.slice(0, TROUVES).map((p) => ligne(p))}</ul>
          {autres.length > TROUVES && <p className="pf-leg">{compte(autres.length, "joueur trouvé", "joueurs trouvés")} : continue à écrire pour préciser.</p>}
        </>)}</section>
  );
  const doublette = onglet === "doublette";
  return (
    <div className="rf pf pr-page">
      {titre}
      <Segments nom="Type de duel" liste={[["seul", "1 contre 1"], ["doublette", "Doublette 2 contre 2"]]} actif={onglet} onChange={setOnglet}/>
      {doublette ? <Doublette joueur={joueur} monDrix={monDrix ?? 1000} amis={liste} setPage={setPage}/> : (<>
        <Perime lecture={matchs.ancien ? matchs : amis}/>
        {choisirAmi ? [recherche, blocAmis, blocAutres, enCours, aVoir, blocRecents, rivalite] : [recherche, enCours, aVoir, blocRecents, rivalite, blocAmis, blocAutres]}
        {!cherche && <button type="button" className="rf-carte pr-ligne" onClick={() => setPage("drix")}><Trophy size={24} aria-hidden="true" style={{ color: "var(--rf-dore)" }}/><span style={{ textAlign: "left" }}>Classement DRIX</span><ChevronRight size={22} aria-hidden="true"/></button>}
      </>)}
    </div>
  );
};
