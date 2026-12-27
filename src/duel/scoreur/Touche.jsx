// ── LES TOUCHES DU SCOREUR ─────────────────────────────────────────────────────
import { useCallback, useEffect, useRef } from "react";
import { JoueurRond } from "../JoueurRond";

// Au doigt, la touche part dès l'appui, sans attendre le relâchement : on tape vite devant une cible.
// Le « clic » qui suit, quand le doigt se lève, ne doit alors plus rien faire, OÙ QU'IL TOMBE : la main a pu passer, et
// une autre touche arriver dessous (favori de l'adversaire, autre pavé, « Changer qui commence », panneau de sortie).
// `muet` : jusqu'à quand ce clic est avalé. `ailleurs` : l'inverse, un doigt posé sur autre chose (l'annonce du bot, qui
// s'efface sous lui) ne tape pas la touche où il se lève. Un seul témoin pour tout l'écran ; chaque nouvel appui repart de
// zéro, et il s'éteint une demi-seconde après le relâchement : un doigt qui glisse dehors ne mange pas un clic plus tard.
let muet = 0, ailleurs = 0;
const ecouter = (nom, f) => window.addEventListener(nom, f, true);
// VoiceOver (iPhone) envoie un appui sans taille, parfois au mauvais endroit : seul son clic est juste.
const sansDoigt = (e) => !e.width && !e.height && !/Android/.test(navigator.userAgent);
ecouter("pointerdown", (e) => { muet = 0; ailleurs = sansDoigt(e) ? 0 : Infinity; });
for (const fin of ["pointerup", "pointercancel"]) ecouter(fin, () => { const t = performance.now() + 500; if (muet) muet = t; if (ailleurs) ailleurs = t; });
ecouter("click", (e) => { if (e.detail > 0 && performance.now() < muet) { e.preventDefault(); e.stopPropagation(); } });

// Au clavier ou avec un lecteur d'écran, elle part au « clic ». Jamais les deux pour un même geste, et une seule
// fois si Entrée reste enfoncée (le navigateur répète alors le clic).
// `inactive` : la touche a l'air éteinte, mais elle répond encore (elle explique pourquoi elle ne fait rien).
export const Touche = ({ onAppui, inactive = false, ...reste }) => (
  <button type="button" aria-disabled={inactive || undefined} {...reste}
    onPointerDown={(e) => { if (e.button || sansDoigt(e)) return; e.preventDefault(); muet = Infinity; ailleurs = 0; onAppui(); }}
    onKeyDown={(e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); }}
    onClick={(e) => { if (!e.detail || performance.now() >= ailleurs) onAppui(); }}/>
);

// Un écran qui vient d'apparaître ne doit pas recevoir le clic du doigt qui se lève : 400 ms de garde.
export const useGarde = () => {
  const debut = useRef(Infinity);
  useEffect(() => { debut.current = performance.now(); }, []);
  return useCallback(() => performance.now() - debut.current > 400, []);
};

// Photo ou initiales. Une équipe s'appelle « MAÉ / MOR » : la barre n'est pas une initiale.
export const Rond = ({ nom, photo, place }) => <JoueurRond joueur={{ pseudo: nom.replace("/", " "), photo }} place={place}/>;

// Une seule fléchette : lucide n'en a pas. Décorative, le tour est toujours écrit à côté.
export const Flechette = ({ taille = 20 }) => (
  <svg className="sc-flechette" width={taille} height={taille} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M2.5 21.5l7.6-7.6M9 12.6l2.4 2.4 5.2-5.2-2.4-2.4zM14.6 7.6l-.5-3.8L18 .8l1.1 4.1 4.1 1.1-3 3.9-3.8-.5z" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);
