// ── LES TOUCHES DU SCOREUR ─────────────────────────────────────────────────────
import { useCallback, useEffect, useRef } from "react";
import { JoueurRond } from "../JoueurRond";

// Au doigt, la touche part dès l'appui, sans attendre le relâchement : on tape vite devant une cible.
// Au clavier ou avec un lecteur d'écran, elle part au « clic ». Jamais les deux pour un même geste.
// `inactive` : la touche a l'air éteinte, mais elle répond encore (elle explique pourquoi elle ne fait rien).
export const Touche = ({ onAppui, inactive = false, ...reste }) => {
  const auDoigt = useRef(false);
  return (
    <button type="button" aria-disabled={inactive || undefined} {...reste}
      onPointerDown={(e) => { if (e.button) return; e.preventDefault(); auDoigt.current = true; onAppui(); }}
      onClick={(e) => { if (e.detail === 0 || !auDoigt.current) onAppui(); auDoigt.current = false; }}/>
  );
};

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
