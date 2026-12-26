// Un champ de texte qui grandit avec ce qu'on écrit, jusqu'à `max`. `grand` : false = une ligne.
import { useEffect } from "react";
export const useHauteur = (champ, texte, max, grand = true) => {
  useEffect(() => {
    const c = champ.current; if (!c) return;
    c.style.height = "auto";
    if (grand) c.style.height = `${Math.min(max, c.scrollHeight + 2)}px`;
  }, [champ, texte, max, grand]);
};
