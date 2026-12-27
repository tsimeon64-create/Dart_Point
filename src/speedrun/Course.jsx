// ── LA PARTIE : DÉCOMPTE, CHRONO, PAVÉ ─────────────────────────────────────────
// Le même cadre pour les deux jeux, classés ou libres. L'écran est mesuré par lui-même (speedrun.css) :
// quand la hauteur manque, le logo et l'air partent d'abord, jamais les touches.
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { inscrireFenetre } from "../profil/memoire.js";
import { Logo } from "../refonte/Illustration";
import { texteDuree } from "../refonte/defisJour.js";
import { confirmer } from "../uiConfirm.jsx";
import { SaisieFinish } from "./SaisieFinish";
import { SaisieScoreur } from "./SaisieScoreur";
import { JEUX } from "./jeux.js";
import "../duel/commun.css";
import "./speedrun.css";

// Le temps écoulé depuis cet appel. L'horloge précise s'arrête parfois quand le téléphone dort : au-delà de
// deux secondes d'écart, l'heure ordinaire fait foi, sinon une mise en veille offrirait une pause.
const demarrerHorloge = () => { const p = performance.now(), d = Date.now(); return () => { const a = performance.now() - p, b = Date.now() - d; return b - a > 2000 ? b : a; }; };

const Chrono = ({ lire }) => {
  const [ms, setMs] = useState(0);
  useEffect(() => { const id = setInterval(() => setMs(lire()), 50); return () => clearInterval(id); }, [lire]);
  return <span className="sr-chrono" role="timer" aria-label="Temps"><img src="/refonte/sr-chrono-128.webp" alt="" width={439} height={464}/>{texteDuree(ms)}</span>;
};

const QUITTER = "Quitter le défi ?\nLe chrono continue pendant que tu lis ceci.\nTa tentative du jour est déjà utilisée : si tu quittes, elle est perdue, sans les +5 DRIX. Prochain essai au prochain défi.";

// `onFini(resultat)` : { temps_ms, erreurs, etapes }. `onQuitter(ou)` : où en était la partie, quand on la quitte.
export const Course = ({ cle, exercice, libre = false, onFini, onQuitter }) => {
  const J = JEUX[cle], [compte, setCompte] = useState(3), pret = compte === 0;
  const cadre = useRef(null), present = useRef(false), question = useRef(false);
  // Ce que les gestes lisent et changent sans attendre le prochain dessin.
  const partie = useRef({ horloge: null, fige: null, penalites: 0, erreurs: 0, nb: 0, fini: false, quitte: false });
  const suites = useRef({ onFini, onQuitter });
  useEffect(() => { suites.current = { onFini, onQuitter }; });
  const [lire] = useState(() => () => { const p = partie.current; return p.fige ?? (p.horloge ? p.horloge() + p.penalites : 0); });

  // 3, 2, 1, GO : la première question et le pavé arrivent avec le chrono, jamais avant.
  useEffect(() => {
    const t = [2, 1, 0].map((n, i) => setTimeout(() => { if (n === 0) partie.current.horloge = demarrerHorloge(); setCompte(n); }, (i + 1) * 1000));
    return () => t.forEach(clearTimeout);
  }, []);

  const ou = () => { const p = partie.current; return { temps_ms: lire(), erreurs: p.erreurs, nb: p.nb }; };
  const [quitter] = useState(() => async () => {
    const p = partie.current;
    if (p.fini || p.quitte || question.current) return;
    if (!libre) {
      question.current = true;
      const oui = await confirmer(QUITTER, { danger: true, ok: "Quitter", annuler: "Continuer" });
      question.current = false;
      if (!oui || p.fini || !present.current) return;
    }
    p.quitte = true; suites.current.onQuitter(ou());
  });

  useEffect(() => {
    present.current = true;
    cadre.current?.focus({ preventScroll: true });
    const sortir = inscrireFenetre(quitter);   // « Retour » du téléphone : la même question que la croix
    const avertir = (e) => { if (!libre && !partie.current.fini && !partie.current.quitte) e.preventDefault(); };
    window.addEventListener("beforeunload", avertir);
    const p = partie.current, s = suites.current;
    return () => {
      sortir(); window.removeEventListener("beforeunload", avertir); present.current = false;
      // Une autre page a pris la place (lien ouvert, déconnexion) : la tentative s'arrête là.
      setTimeout(() => { if (!present.current && !p.fini && !p.quitte) { p.quitte = true; s.onQuitter(ou(), true); } }, 0);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const outils = {
    pret, exercice, lire,
    enPause: () => !partie.current.horloge || partie.current.fini || partie.current.quitte || question.current,
    onErreur: (penalite) => { partie.current.erreurs++; partie.current.penalites += penalite; navigator.vibrate?.([60, 30, 60]); return partie.current.erreurs; },
    onEtape: (nb) => { partie.current.nb = nb; navigator.vibrate?.(20); },
    // `suite` : le temps d'affichage qui reste à courir, et qui compte.
    onFin: (etapes, suite = 0) => {
      const p = partie.current; if (p.fini) return;
      const temps_ms = Math.round(p.horloge() + suite + p.penalites);
      p.fini = true;
      if (suite) setTimeout(() => { p.fige = temps_ms; }, suite); else p.fige = temps_ms;
      suites.current.onFini({ temps_ms, erreurs: p.erreurs, etapes });
    },
  };
  const Saisie = cle === "finish" ? SaisieFinish : SaisieScoreur;
  return (
    <div ref={cadre} className={`rf sr-jeu sr-${cle}`} role="dialog" aria-modal="true" aria-label={`${J.nom}${libre ? ", entraînement libre" : ""}`} tabIndex={-1}>
      <div className="sr-corps">
        <div className="sr-jeu-haut">
          <button type="button" className="sr-quitter" aria-label={libre ? "Arrêter l'exercice" : "Quitter le défi"} onClick={quitter}><X size={24} aria-hidden="true"/></button>
          <div><Logo/><p className="sr-banniere">{J.nom}</p>{libre && <p className="sr-libre">Entraînement libre</p>}</div>
        </div>
        <Saisie {...outils} chrono={<Chrono lire={lire}/>}/>
      </div>
      {!pret && <div className="sr-decompte"><p>Prépare-toi</p><strong key={compte} role="status">{compte}</strong><p>{libre ? "Entraînement libre" : "Le chrono démarre à GO"}</p></div>}
      {pret && <span className="sr-go" role="status">GO !</span>}
    </div>
  );
};
