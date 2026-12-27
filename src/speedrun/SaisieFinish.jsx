// ── FINISH SPEEDRUN : TROUVER LES CINQ SORTIES ─────────────────────────────────
import { useEffect, useRef, useState } from "react";
import { Touche } from "../duel/scoreur/Touche";
import { BLOCAGE, PASSAGE, VIDE, estJuste, libelle, saisir, somme, tirsDe } from "./finish.js";

const MULTS = [[1, "Simple"], [2, "Double"], [3, "Triple"]], NOMBRES = Array.from({ length: 20 }, (_, i) => i + 1);

export const SaisieFinish = ({ exercice, pret, lire, enPause, onErreur, onEtape, onFin, chrono }) => {
  const [i, setI] = useState(0), [s, setS] = useState(VIDE), [avis, setAvis] = useState(null), [pourquoi, setPourquoi] = useState("");   // avis : null | "juste" | "faux"
  // Deux appuis très rapprochés arrivent avant le dessin suivant : l'état vivant est ici.
  const vif = useRef({ s: VIDE, i: 0, bloque: false, debut: 0, fautes: 0, etapes: [] }), attente = useRef(null);
  useEffect(() => () => clearTimeout(attente.current), []);
  const poser = (n) => { vif.current.s = n; setS(n); };
  const jouer = (type, valeur) => { if (!enPause() && !vif.current.bloque) poser(saisir(vif.current.s, { type, valeur })); };

  const valider = () => {
    const v = vif.current, tirs = tirsDe(v.s), cible = exercice[v.i];
    if (enPause() || v.bloque || !tirs.length) return;
    const t = lire();
    v.bloque = true;
    if (!estJuste(cible, tirs)) {
      v.fautes++; onErreur(0); setAvis("faux"); setPourquoi(somme(tirs) === cible ? "finis sur un double" : `total ${somme(tirs)}`);
      attente.current = setTimeout(() => { poser(VIDE); setAvis(null); v.bloque = false; }, BLOCAGE);
      return;
    }
    v.etapes.push({ finish: cible, timeMs: Math.round(t - v.debut), mistakes: v.fautes, darts: tirs.map(libelle) });
    setAvis("juste"); onEtape(v.etapes.length);
    if (v.etapes.length === exercice.length) { onFin(v.etapes, PASSAGE); return; }
    v.debut = t + PASSAGE;
    attente.current = setTimeout(() => { v.i++; v.fautes = 0; poser(VIDE); setI(v.i); setAvis(null); v.bloque = false; }, PASSAGE);
  };

  const cible = exercice[i], tirs = tirsDe(s), reste = cible - somme(tirs), plein = s.actif < 0;
  return (
    <>
      <div className="sr-gauche">
        <div className="sr-barre">{chrono}
          <span className="sr-progres" role="img" aria-label={`Sortie ${i + 1} sur ${exercice.length}`}><b>Sortie {i + 1}/{exercice.length}</b><span>{exercice.map((_, k) => <i key={k} className={k < i ? "fait" : k === i ? "ici" : undefined}/>)}</span></span>
        </div>
        <p className="sr-objectif"><span className="rf-cache">Score à sortir : </span>{pret ? cible : "?"}</p>
        <div className={`sr-cases${avis ? ` ${avis}` : ""}`} role="group" aria-label="Tes fléchettes">
          {s.cases.map((c, k) => <Touche key={k} className={`sr-case${k === s.actif ? " choisie" : ""}`} aria-pressed={k === s.actif} aria-label={`Fléchette ${k + 1} : ${c ? libelle(c) : "vide"}`} onAppui={() => jouer("case", k)}>{c ? libelle(c) : <i aria-hidden="true"/>}</Touche>)}
        </div>
        <p className={`sr-ligne${avis ? ` ${avis}` : reste < 0 ? " trop" : ""}`}><span>{avis === "juste" ? <b>Juste !</b> : avis === "faux" ? <b>Raté : {pourquoi}</b> : !pret ? "Reste" : reste < 0 ? <>Dépassé de <b>{-reste}</b></> : <>Reste <b>{reste}</b></>}</span></p>
        <p className="rf-cache" role="status">{avis === "juste" ? "Juste" : avis === "faux" ? `Raté : ${pourquoi}. Les cases s'effacent, recommence.` : ""}</p>
      </div>
      <div className="sr-droite">
        <div className="sr-mults" role="radiogroup" aria-label="Multiplicateur">
          {MULTS.map(([m, nom]) => <Touche key={m} role="radio" aria-checked={s.mult === m} className={s.mult === m ? "actif" : undefined} onAppui={() => jouer("mult", m)}>{nom}</Touche>)}
        </div>
        <div className="sr-pave cinq" role="group" aria-label="Numéro touché">
          {NOMBRES.map((n) => <Touche key={n} inactive={plein} onAppui={() => jouer("num", n)}>{n}</Touche>)}
        </div>
        <div className="sr-pied finish">
          <Touche inactive={plein || s.mult === 3} aria-label={s.mult === 2 ? "Bull, 50 points" : s.mult === 3 ? "25, pas de triple" : "25"} onAppui={() => jouer("num", 25)}>{s.mult === 2 ? "Bull" : 25}</Touche>
          <Touche className="texte" inactive={!tirs.length} onAppui={() => jouer("effacer")}>Effacer</Touche>
          <Touche className="sr-ok" inactive={!tirs.length} onAppui={valider}>Valider</Touche>
        </div>
      </div>
    </>
  );
};
