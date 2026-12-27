// ── LA SAISIE D'UNE VOLÉE : au total, ou fléchette par fléchette ───────────────
import { useEffect, useRef, useState } from "react";
import { Delete, Star } from "lucide-react";
import { inscrireFenetre } from "../../profil/memoire.js";
import { combinaisonAutorisee } from "../../voleeFlechettes";
import { previsionReste } from "../regles.js";
import { COMMUNS } from "./etat.js";
import { Touche } from "./Touche";

// Les favoris du joueur ont leur propre zone. Sur un petit écran elle s'ouvre avec l'étoile : les quatre
// raccourcis communs, eux, ne bougent jamais.
const Rapides = ({ favoris, nom, onDirect, fige }) => {
  const [ouvert, setOuvert] = useState(false), ref = useRef(null);
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e) => { if (!ref.current?.contains(e.target)) setOuvert(false); };
    const echap = (e) => { if (e.key === "Escape") setOuvert(false); };
    document.addEventListener("pointerdown", dehors); document.addEventListener("keydown", echap);
    const sortir = inscrireFenetre(() => setOuvert(false));
    return () => { sortir(); document.removeEventListener("pointerdown", dehors); document.removeEventListener("keydown", echap); };
  }, [ouvert]);
  const touche = (v) => <Touche key={v} className="sc-touche court" inactive={fige} onAppui={() => onDirect(v)}>{v}</Touche>;
  // Dans la bulle, on attend le clic : si elle se fermait dès l'appui, le doigt qui se lève toucherait ce qu'il y a dessous.
  const choix = (v) => <button type="button" key={v} className="sc-touche court" disabled={fige} onClick={() => { setOuvert(false); onDirect(v, true); }}>{v}</button>;
  return (<>
    <div className="sc-communs" role="group" aria-label="Saisie directe : une touche enregistre la volée">
      <span className="sc-legende" aria-hidden="true">Saisie directe</span>
      {COMMUNS.map(touche)}
      <span ref={ref} className="sc-etoile">
        <button type="button" className="sc-touche court" aria-label={`Favoris de ${nom}`} aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}><Star size={20} aria-hidden="true"/></button>
        {ouvert && <span className="sc-bulle-favoris" role="group" aria-label={`Favoris de ${nom}`}>{favoris.map(choix)}</span>}
      </span>
    </div>
    <div className={`sc-favoris${favoris.length > 6 ? " nombreux" : ""}`} role="group" aria-label={`Favoris de ${nom}, saisie directe`}>
      <Star size={18} aria-hidden="true"/>{favoris.map(touche)}
    </div>
  </>);
};

export const SaisieTotal = ({ nom, reste, doubleOut, saisie, favoris, fige, onChiffre, onEffacer, onValider, onDirect, onNulle }) => {
  const [vide, setVide] = useState(false);   // « OK » touché sans rien avoir tapé
  const p = previsionReste(reste, saisie, doubleOut), refus = p?.etat === "refus";
  const raison = p?.raison || (vide && !p ? "Tape ton score, ou touche « Volée nulle » si rien ne compte." : null);
  const chiffre = (c) => { setVide(false); onChiffre(c); };
  return (<>
    <div className={`sc-rapide${raison ? " muet" : ""}`} onPointerDownCapture={() => setVide(false)}>
      <Rapides favoris={favoris} nom={nom} onDirect={onDirect} fige={fige}/>
      {raison && <p className="sc-raison" role="alert">{raison}</p>}
    </div>
    <div className="sc-ligne">
      <p className="sc-case"><span>Volée</span><b className={saisie === "" ? "rien" : ""}>{saisie === "" ? "–" : saisie}</b></p>
      {!p || p.nulle
        ? <button type="button" className="sc-touche sc-nulle-bouton" disabled={fige} onClick={onNulle}>Volée nulle</button>
        : <p className="sc-case prevu"><span>Reste<small>prévu</small></span><b>{refus ? "–" : p.reste}</b></p>}
    </div>
    <div className="sc-pave" role="group" aria-label={`Volée de ${nom}`}>
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((c) => <Touche key={c} className="sc-touche" inactive={fige} onAppui={() => chiffre(c)}>{c}</Touche>)}
      <Touche className="sc-touche" inactive={fige || saisie === ""} aria-label="Effacer un chiffre" onAppui={onEffacer}><Delete size={30} aria-hidden="true"/></Touche>
      <Touche className="sc-touche" inactive={fige} onAppui={() => chiffre("0")}>0</Touche>
      <Touche className="sc-touche ok" inactive={fige || !p || refus} aria-label="OK, enregistrer la volée" onAppui={() => { if (!p && !fige) setVide(true); onValider(); }}>OK</Touche>
    </div>
  </>);
};

const SECTEURS = Array.from({ length: 20 }, (_, i) => i + 1);
export const SaisieFlechettes = ({ nom, volee, total, reste, mult, fige, onSecteur, onMult, onEffacer }) => {
  const secteur = (n, contenu, plus = {}) => <Touche key={n} className="sc-touche" inactive={fige} onAppui={() => onSecteur(n)} {...plus}>{contenu}</Touche>;
  return (<>
    <div className="sc-apercu" role="status" aria-label={volee.length ? `Fléchettes : ${volee.map((f) => f.label).join(", ")}. Total ${total}, reste ${reste}.` : "Aucune fléchette saisie"}>
      {[0, 1, 2].map((i) => <span key={i} className={volee[i] ? "mise" : ""}>{volee[i]?.label === "MISS" ? "Raté" : volee[i]?.label || "–"}</span>)}
      <p><span>Total <b>{total}</b></span><span>Reste <b>{reste}</b></span></p>
    </div>
    <div className="sc-secteurs" role="group" aria-label={`Fléchettes de ${nom}`}>
      {SECTEURS.map((n) => secteur(n, n))}
      {secteur(25, "25", { disabled: !combinaisonAutorisee(25, mult) })}
      {secteur(0, "Raté", { className: "sc-touche mot" })}
      {[[2, "Double"], [3, "Triple"]].map(([m, t]) => (
        <Touche key={m} className={`sc-touche mot${mult === m ? " arme" : ""}`} inactive={fige} aria-pressed={mult === m} onAppui={() => onMult(mult === m ? 1 : m)}>{t}</Touche>
      ))}
      <Touche className="sc-touche" inactive={fige || !volee.length} aria-label="Effacer la dernière fléchette" onAppui={onEffacer}><Delete size={26} aria-hidden="true"/></Touche>
    </div>
  </>);
};
