// ── DOUBLETTE : deux contre deux, entre amis, sur ce téléphone ─────────────────
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, Flag } from "lucide-react";
import { Blason } from "../classement/Blason";
import { gradeDe } from "../classement/grades.js";
import { Flechettes } from "../refonte/Icones";
import { Illustration } from "../refonte/Illustration";
import { AvatarRang, Vide } from "../profil/Composants";
import { compte, nombre, signe } from "../profil/formats.js";
import { inscrireFenetre } from "../profil/memoire.js";
import { JoueurRond } from "./JoueurRond";
import { enjeuDoublette, formatEcrit } from "./preparer.js";

const MANCHES = [1, 2, 3, 5];
const Joueur = ({ j, choisi, bloque, onClick }) => (
  <li><button type="button" aria-pressed={choisi} disabled={bloque} onClick={onClick}>
    <AvatarRang joueur={j}/>
    <span className="pf-joueur-corps"><b>{j.pseudo}</b><span className="pf-mini"><Blason drix={j.drix} size={18} style={{ verticalAlign: "-4px", marginRight: 5 }}/>{gradeDe(j.drix).titre} · {nombre(j.drix)} DRIX</span></span>
    {choisi && <Check size={24} aria-hidden="true"/>}
  </button></li>
);
const Equipe = ({ nom, joueurs, place, moyenne }) => (
  <div className="pr-equipe"><div>{joueurs.map((j) => <JoueurRond key={j.id} joueur={j} place={place} taille={52}/>)}</div>
    <p className="pf-leg">{nom}</p>{joueurs.map((j) => <b key={j.id}>{j.pseudo}</b>)}<p className="pf-leg">{nombre(moyenne)} DRIX en moyenne</p></div>
);

// `amis` : useListeAmis (id, pseudo, drix, photo).
export const Doublette = ({ joueur, monDrix, amis, setPage }) => {
  const [etape, setEtape] = useState(1), [allie, setAllie] = useState(null), [contre, setContre] = useState([]), [f, setF] = useState({ mode: "501", manches: 1 });
  const titre = useRef(null), monte = useRef(false);
  // « Retour » du téléphone recule d'une étape au lieu de quitter la page.
  useEffect(() => (etape > 1 ? inscrireFenetre(() => setEtape((n) => n - 1)) : undefined), [etape]);
  useEffect(() => { if (monte.current) { titre.current?.focus({ preventScroll: true }); titre.current?.scrollIntoView({ block: "center" }); } monte.current = true; }, [etape]);

  if (amis.length < 3) return (
    <Vide titre="Il te faut au moins 3 amis" texte={`Une doublette se joue à quatre : toi, un équipier et deux adversaires, choisis parmi tes amis. Tu en as ${amis.length ? nombre(amis.length) : "aucun"} pour l'instant.`}>
      <button type="button" className="rf-bouton" onClick={() => setPage("joueurs")}>Trouver des joueurs</button></Vide>
  );
  const de = ({ id, pseudo, drix, photo }) => ({ id, pseudo, drix, photo: photo || null }), moi = de({ ...joueur, drix: monDrix });
  const haut = (texte, note) => (
    <div className="pf-col" style={{ gap: 2 }}>
      {etape > 1 && <button type="button" className="pf-lien neutre" style={{ justifySelf: "start" }} onClick={() => setEtape(etape - 1)}><ArrowLeft size={20} aria-hidden="true"/>Étape précédente</button>}
      <h2 className="pf-h2" ref={titre} tabIndex={-1} style={{ outline: "none" }}>{texte}</h2><p className="pf-leg">{note}</p>
    </div>
  );
  if (etape === 1) return (<>
    {haut("Choisis ton équipier", "Étape 1 sur 3 · vous jouez ensemble")}
    <ul className="pr-liste pr-choisir">{amis.map((a) => <Joueur key={a.id} j={a} choisi={allie?.id === a.id} onClick={() => { setAllie(allie?.id === a.id ? null : a); setContre(contre.filter((x) => x.id !== a.id)); }}/>)}</ul>
    <div className="pr-bas"><button type="button" className="du-action" disabled={!allie} onClick={() => setEtape(2)}>{allie ? "Choisir les adversaires" : "Choisis un équipier"}</button></div>
  </>);
  if (etape === 2) return (<>
    {haut("Choisis vos deux adversaires", `Étape 2 sur 3 · ${contre.length} sur 2`)}
    <ul className="pr-liste pr-choisir">{amis.filter((a) => a.id !== allie.id).map((a) => { const choisi = contre.some((x) => x.id === a.id);
      return <Joueur key={a.id} j={a} choisi={choisi} bloque={!choisi && contre.length === 2} onClick={() => setContre(choisi ? contre.filter((x) => x.id !== a.id) : [...contre, a])}/>; })}</ul>
    <div className="pr-bas"><button type="button" className="du-action" disabled={contre.length < 2} onClick={() => setEtape(3)}>{contre.length === 2 ? "Régler le match" : contre.length ? "Encore un adversaire" : "Choisis deux adversaires"}</button></div>
  </>);

  const A = [moi, de(allie)], B = contre.map(de), e = enjeuDoublette(A, B, f.manches);
  const lancer = () => {
    const config = { teamA: A, teamB: B, ...f };
    window.__dpDoublette = config;
    try { localStorage.setItem("dp_doublette", JSON.stringify(config)); } catch { /* lue dans window juste après */ }
    setPage("scoreur-doublette");
  };
  return (<>
    {haut("Règle le match", "Étape 3 sur 3 · toujours classé")}
    <div className="pf-carte pr-equipes"><Equipe nom="Votre équipe" joueurs={A} place={1} moyenne={e.a}/><Illustration nom="choc" sizes="72px"/><Equipe nom="En face" joueurs={B} place={0} moyenne={e.b}/></div>
    <div className="pr-choix du-cadre" role="group" aria-label="Jeu">{["501", "301"].map((m) => <button key={m} type="button" aria-pressed={f.mode === m} onClick={() => setF({ ...f, mode: m })}>{m}</button>)}</div>
    <label className="pr-ligne pr-select du-cadre"><Flag size={24} aria-hidden="true"/>
      <select aria-label="Manches à gagner" value={f.manches} onChange={(x) => setF({ ...f, manches: Number(x.target.value) })}>{MANCHES.map((n) => <option key={n} value={n}>Premier à {compte(n, "manche")}</option>)}</select>
      <ChevronDown size={22} aria-hidden="true"/></label>
    <div className="pr-bas"><p className="pr-recap"><b>{formatEcrit(f.mode, f.manches)} · classé</b><span>Pour chacun de vous : {signe(e.gain)} DRIX si vous gagnez, {signe(-e.perte)} si vous perdez. L'inverse en face.</span></p>
      <button type="button" className="du-action" onClick={lancer}><Flechettes size={30}/>Lancer la doublette</button></div>
  </>);
};
