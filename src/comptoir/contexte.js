// Ce que chaque carte doit savoir : qui regarde, où revenir après une connexion, et le magasin
// des j'aime et des commentaires. Évite de le passer de main en main sur quatre niveaux.
import { createContext, useContext } from "react";
export const Fil = createContext(null);   // { joueur, page, reactions, setPage, maintenant }
export const useFil = () => useContext(Fil);
