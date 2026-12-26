// L'écran de fin est-il affiché ? « Retour » demande d'habitude « Quitter la partie ? Les scores ne seront
// pas sauvegardés ». Une fois le match fini, c'est faux : on quitte alors sans question (voir App.jsx).
let ecrans = 0;
export const partieFinie = () => ecrans > 0;
export const marquerFinie = () => { ecrans++; return () => { ecrans--; }; };
