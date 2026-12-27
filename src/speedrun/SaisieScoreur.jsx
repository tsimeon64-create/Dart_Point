// ── SCOREUR SPEEDRUN : DE 501 À 0, UNE SOUSTRACTION À LA FOIS ──────────────────
import { useEffect, useRef, useState } from "react";
import { Delete } from "lucide-react";
import { Touche } from "../duel/scoreur/Touche";
import { compte } from "../profil/formats.js";
import { DEPART, PENALITE, impacts, reponseLue, taper } from "./scoreur.js";

const CHIFFRES = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export const SaisieScoreur = ({ exercice, pret, lire, enPause, onErreur, onEtape, onFin, chrono }) => {
  const [etat, setEtat] = useState({ i: 0, avant: DEPART, saisie: "", erreurs: 0, alerte: 0 });
  const vif = useRef({ i: 0, avant: DEPART, saisie: "", debut: 0, penalites: 0, fautes: [], etapes: [] }), fin = useRef(null);
  useEffect(() => () => clearTimeout(fin.current), []);
  const dessiner = (plus = {}) => { const { i, avant, saisie } = vif.current; setEtat((e) => ({ ...e, i, avant, saisie, ...plus })); };

  const ecrire = (f) => { if (enPause()) return; vif.current.saisie = f(vif.current.saisie); dessiner(); };
  const valider = () => {
    const v = vif.current, reponse = reponseLue(v.saisie), volee = exercice[v.i];
    if (enPause() || reponse === null) return;   // rien de tapé : ni erreur, ni pénalité (et le second appui d'un « OK » doublé tombe ici)
    const t = lire(), reste = v.avant - volee.score;
    v.saisie = "";
    if (reponse !== reste) {
      v.fautes.push(reponse);
      const erreurs = onErreur(PENALITE); v.penalites += PENALITE;
      dessiner({ erreurs, alerte: erreurs });
      clearTimeout(fin.current); fin.current = setTimeout(() => setEtat((e) => ({ ...e, alerte: 0 })), 900);
      return;
    }
    // Le temps de la volée sans ses pénalités : elles sont écrites à part.
    v.etapes.push({ score: volee.score, label: volee.label, timeMs: Math.round(t - v.penalites - v.debut), fautes: v.fautes });
    onEtape(v.etapes.length);
    if (v.etapes.length === exercice.length) { onFin(v.etapes); dessiner({ termine: true }); return; }
    Object.assign(v, { i: v.i + 1, avant: reste, debut: t - v.penalites, fautes: [] });
    dessiner({ alerte: 0 });
  };

  // Clavier d'ordinateur : chiffres, retour arrière, Entrée. Une touche du pavé choisie avec Tab garde son Entrée.
  const gestes = useRef({});
  useEffect(() => { gestes.current = { ecrire, valider }; });
  useEffect(() => {
    const touche = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("[role=alertdialog]")) return;
      const surUneTouche = document.activeElement?.closest?.(".sr-jeu button"), { ecrire: dire, valider: ok } = gestes.current;
      if (/^\d$/.test(e.key)) { if (!e.repeat) dire((s) => taper(s, e.key)); }
      else if (e.key === "Backspace") dire((s) => s.slice(0, -1));
      else if (e.key === "Enter" && !surUneTouche) { if (!e.repeat) ok(); }
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, []);

  const { i, avant, saisie, erreurs, alerte } = etat, tirs = impacts(exercice[i].label);
  return (
    <>
      <div className="sr-gauche">
        <div className="sr-barre">{chrono}<span className="sr-progres"><b>Volée {i + 1}/{exercice.length}</b></span></div>
        <p className="sr-avant">Score avant</p>
        <p className="sr-objectif">{pret ? avant : "?"}</p>
        <ul className="sr-cases" aria-label="La volée">{tirs.map((t, k) => <li key={k} className="sr-case">{pret ? t : "?"}</li>)}</ul>
      </div>
      <div className="sr-droite">
        <p className="sr-ligne"><span>Score restant ?</span></p>
        <p className={`sr-champ${alerte ? " faux" : ""}`} key={`f${alerte}`}><output aria-label="Ta réponse">{saisie}</output><i aria-hidden="true"/></p>
        <div className="sr-pave trois" role="group" aria-label="Pavé">
          {CHIFFRES.map((c) => <Touche key={c} onAppui={() => ecrire((s) => taper(s, c))}>{c}</Touche>)}
          <Touche aria-label="Effacer un chiffre" onAppui={() => ecrire((s) => s.slice(0, -1))}><Delete size={30} aria-hidden="true"/></Touche>
          <Touche onAppui={() => ecrire((s) => taper(s, "0"))}>0</Touche>
          <Touche className="sr-ok" inactive={!saisie} onAppui={valider}>OK</Touche>
        </div>
        <div className="sr-pied scoreur"><span>{compte(erreurs, "erreur")}</span><span className={alerte ? "faux" : undefined}>{alerte ? "Faux : +3 s" : "Erreur +3 s"}</span></div>
        <p className="rf-cache" role="alert">{alerte ? `Faux, 3 secondes de pénalité. Même question, ${compte(alerte, "erreur")} en tout.` : ""}</p>
      </div>
    </>
  );
};
