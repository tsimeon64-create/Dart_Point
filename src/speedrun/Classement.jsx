// ── LE CLASSEMENT D'UN SPEEDRUN ────────────────────────────────────────────────
// Aujourd'hui (provisoire) ou la veille (définitif). L'ordre est celui de la base : le temps au millième,
// puis le premier parti. Un abandon n'a pas de rang. Jamais de joueur inventé pour remplir le podium.
import { useCallback, useEffect, useState } from "react";
import { Calculator, CalendarDays, Crosshair, Crown } from "lucide-react";
import { Branche, Couronne, Visage } from "../classement/Pieces";
import { connaitre, seConnaitre } from "../comptoir/annuaire.js";
import { Attente, Panne, Segments } from "../profil/Composants";
import { compte, rangEcrit } from "../profil/formats.js";
import { pageJoueur } from "../profil/liens.js";
import { garderEtat, useEtatEcran } from "../profil/memoire.js";
import { texteTemps } from "../refonte/defisJour.js";
import { Illustration } from "../refonte/Illustration";
import { Action, Ecran, RetourDefis } from "./Pieces";
import { JEUX, dateEcrite, heureDeFin, jourFini, veille } from "./jeux.js";
import { lireClassement } from "./lectures.js";

const ICONES = { finish: Crosshair, scoreur: Calculator };
const erreursDe = (l) => (l.erreurs > 0 ? compte(l.erreurs, "erreur") : null);

const Podium = ({ liste, moiId, ouvrir }) => {
  const trois = liste.slice(0, 3);
  return (
    <section className="cl-podium-zone" aria-label="Podium">
      <ol className={`cl-podium n${trois.length}`}>
        {trois.map((l, i) => (
          <li key={l.id} className={`p${i + 1}`}>
            <button type="button" className={l.joueur_id === moiId ? "moi" : undefined} onClick={() => ouvrir(l.joueur_id)} aria-label={[`Rang ${l.rang}`, `${l.joueur_pseudo}${l.joueur_id === moiId ? " (moi)" : ""}`, texteTemps(l.temps_ms), erreursDe(l)].filter(Boolean).join(", ")}>
              <span className="cl-podium-visage">{i === 0 && <Crown className="cl-couronne" size={30} aria-hidden="true"/>}<Couronne/><Visage id={l.joueur_id} pseudo={l.joueur_pseudo}/><span className="cl-medaille">{l.rang}</span>{l.joueur_id === moiId && <span className="cl-etiquette">Moi</span>}</span>
              <span className="cl-face"><span className={`cl-podium-nom${l.joueur_pseudo.length > 9 ? " long" : ""}`}>{l.joueur_pseudo}</span><span className="cl-plaque">{texteTemps(l.temps_ms)}</span></span>
            </button>
          </li>
        ))}
      </ol>
      {trois.length === 3 && <img className="cl-socle" alt="" width={355} height={206} decoding="async" srcSet="/grades/podium-360.webp 355w, /grades/podium-720.webp 710w" sizes="(min-width: 430px) 400px, 92vw" src="/grades/podium-720.webp"/>}
    </section>
  );
};

export const ClassementSpeedrun = ({ cle, joueur, aller, onOnglet, auxDefis }) => {
  const J = JEUX[cle], [quand, setQuand] = useEtatEcran(J.classement, "quand", "jour");
  const [aujourdhui, setAujourdhui] = useState(() => J.jour()), jour = quand === "jour" ? aujourdhui : veille(aujourdhui);
  const [lu, setLu] = useState({ jour: null });
  const lire = useCallback(() => {
    let ok = true;
    lireClassement(cle, jour).then((liste) => { if (!ok) return; setLu({ jour, liste }); connaitre({ ids: liste.map((l) => l.joueur_id) }); }, () => { if (ok) setLu((x) => (x.jour === jour && x.liste ? x : { jour, panne: true })); });
    return () => { ok = false; };
  }, [cle, jour]);
  useEffect(() => { seConnaitre(joueur); }, [joueur]);
  useEffect(() => lire(), [lire]);
  // Le classement bouge tant que le défi est ouvert : relu au retour sur l'appli et chaque minute.
  useEffect(() => {
    let arreter = null;
    const voir = () => { if (document.visibilityState !== "visible") return; setAujourdhui(J.jour()); arreter?.(); arreter = lire(); };
    const t = setInterval(voir, 60000); document.addEventListener("visibilitychange", voir);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", voir); arreter?.(); };
  }, [J, lire]);

  const pret = lu.jour === jour && lu.liste, classes = pret ? lu.liste.filter((l) => l.termine) : [], abandons = pret ? lu.liste.length - classes.length : 0;
  const moi = classes.find((l) => l.joueur_id === joueur?.id), definitif = jourFini(cle, jour), verse = classes[0]?.rewarded === true;
  // Deux temps qui se lisent pareil mais n'ont pas le même rang : on dit pourquoi.
  const serres = classes.some((l, i) => i > 0 && texteTemps(l.temps_ms) === texteTemps(classes[i - 1].temps_ms));
  const ouvrir = (id) => { if (id) aller(pageJoueur(id)); };
  // L'autre jeu, sur le même jour : « Hier » reste « Hier ».
  const changer = () => { const autre = JEUX[J.autre].classement; garderEtat(autre, "quand", quand); onOnglet(autre); };
  const fleches = (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); changer(); } };
  return (
    <Ecran cle={cle} classe="sr-classement">
      <div className="cl-titre"><div className="cl-titre-ligne"><Branche/><h1 tabIndex={-1}>Classement du jour</h1><Branche droite/></div></div>
      <div className="sr-onglets" role="tablist" aria-label="Speedrun" onKeyDown={fleches}>
        {Object.values(JEUX).map((j) => { const I = ICONES[j.cle], ici = j.cle === cle; return <button key={j.cle} type="button" role="tab" id={`sr-onglet-${j.cle}`} aria-controls="sr-panneau" aria-selected={ici} tabIndex={ici ? 0 : -1} autoFocus={ici && document.activeElement?.closest?.(".sr-onglets") != null} className={`sr-${j.cle}`} onClick={() => { if (!ici) changer(); }}><I size={20} aria-hidden="true"/>{j.court}</button>; })}
      </div>
      <div id="sr-panneau" role="tabpanel" aria-labelledby={`sr-onglet-${cle}`} className="sr-panneau">
        <div className="sr-quand">
          <p><CalendarDays size={20} aria-hidden="true"/>{dateEcrite(jour)}</p>
          <p className={`sr-statut${definitif ? " final" : ""}`}>{definitif ? "Définitif" : "Provisoire"}</p>
        </div>
        <Segments nom="Jour affiché" liste={[["jour", "Aujourd'hui"], ["veille", "Hier"]]} actif={quand} onChange={setQuand}/>
        {lu.jour === jour && lu.panne ? <Panne texte="Le classement n'a pas pu être lu." onReessayer={() => { setLu({ jour: null }); lire(); }}/> : !pret ? <Attente hauteurs={[240, 66, 66]} texte="Chargement du classement…"/> : <>
          {classes.length === 0 ? <div className="sr-vide"><Illustration nom={J.image} sizes="120px"/><p><b>Aucun temps enregistré.</b> {definitif ? "Personne n'a terminé ce défi." : "La première place est à prendre."}</p></div> : <Podium liste={classes} moiId={joueur?.id} ouvrir={ouvrir}/>}
          {classes.length > 3 && <ol className="sr-liste" start={4}>{classes.slice(3).map((l) => (
            <li key={l.id}><button type="button" className={l.joueur_id === joueur?.id ? "moi" : undefined} onClick={() => ouvrir(l.joueur_id)}><span className="cl-rang">{l.rang}</span><Visage id={l.joueur_id} pseudo={l.joueur_pseudo}/><span className="sr-liste-nom">{l.joueur_pseudo}{l.joueur_id === joueur?.id && <> <span className="cl-etiquette">Moi</span></>}{erreursDe(l) && <small>{erreursDe(l)}</small>}</span><b>{texteTemps(l.temps_ms)}</b></button></li>))}</ol>}
          {(serres || abandons > 0) && <p className="sr-note">{serres && "Quand deux temps se lisent pareil, les millièmes départagent. "}{abandons > 0 && `${compte(abandons, "tentative abandonnée", "tentatives abandonnées")}.`}</p>}
          {moi ? <p className="sr-moi"><span>Ta place</span><b>{rangEcrit(moi.rang)}</b><span>sur {classes.length}</span><b>{texteTemps(moi.temps_ms)}</b></p>
            : joueur && !definitif && <Action fleche onClick={() => aller(J.page)}>{lu.liste.some((l) => l.joueur_id === joueur.id) ? "Voir mon résultat" : "Relever le défi"}</Action>}
          <div className="sr-bonus"><Illustration nom="sr-coupe" sizes="72px"/><p><span>Bonus du vainqueur</span><b>+5 DRIX</b><small>{!definitif ? `Versé après la fin du défi, à ${heureDeFin(cle, jour)}` : verse ? `Versé à ${classes[0].joueur_pseudo}` : classes.length ? "Versement en cours" : "Personne à récompenser"}</small></p></div>
        </>}
        <RetourDefis auxDefis={auxDefis}/>
      </div>
    </Ecran>
  );
};
