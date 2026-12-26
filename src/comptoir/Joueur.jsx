// Un joueur dans une carte : sa photo et son nom, qui ouvrent son profil.
import { initiales } from "../refonte/Avatar";
import { useJoueur } from "./annuaire.js";
import { useFil } from "./contexte.js";
import { ilYA } from "./fil.js";

export const Portrait = ({ id = null, nom: ecrit, photo = null, classe = "", muet = false, bot = false }) => {
  // Un bot porte le pseudo du joueur qu'il imite : on ne le cherche pas, sinon il ouvrirait SON profil.
  const { setPage } = useFil(), connu = useJoueur(bot ? null : id, bot ? null : ecrit), nom = ecrit || connu?.pseudo || "Joueur", qui = bot ? null : id || connu?.id, img = connu?.photo || photo;
  const visuel = <span aria-hidden="true">{img ? <img src={img} alt="" decoding="async"/> : initiales(nom)}</span>;
  // `muet` : le nom à côté ouvre déjà le profil. Le clavier et le lecteur d'écran n'ont qu'un arrêt.
  return qui ? <button type="button" className={`cp-portrait ${classe}`} onClick={() => setPage(`profil-joueur-${qui}`)} {...(muet ? { tabIndex: -1, "aria-hidden": true } : { "aria-label": `Profil de ${nom}` })}>{visuel}</button>
    : <span className={`cp-portrait ${classe}`}>{visuel}</span>;
};
export const Nom = ({ id = null, nom: ecrit, bot = false }) => {
  const { setPage } = useFil(), connu = useJoueur(id, ecrit), nom = ecrit || connu?.pseudo || "Joueur", qui = bot ? null : id || connu?.id;
  return qui ? <button type="button" className="cp-nom" onClick={() => setPage(`profil-joueur-${qui}`)}>{nom}</button> : <span className="cp-nom">{nom}</span>;
};
export const Quand = ({ date }) => {
  const { maintenant } = useFil(), d = new Date(date);
  return <time dateTime={d.toISOString()} title={d.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}>{ilYA(date, maintenant)}</time>;
};
