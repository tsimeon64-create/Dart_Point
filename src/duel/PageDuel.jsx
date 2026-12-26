// ── PAGE « duel-<id> » : préparer un duel contre ce joueur ─────────────────────
// Ouverte depuis « Nouveau duel », une fiche, les statistiques, la recherche. L'ouvrir ne crée rien.
import { sb } from "../base.js";
import { Attente, Panne, Perime } from "../profil/Composants";
import { cleDe, estRelu, useLecture } from "../profil/donnees.js";
import { pageJoueur } from "../profil/liens.js";
import { ReglagesDuel } from "./ReglagesDuel";
import { adversaireDePage, estRivalite } from "./pages.js";
import "./commun.css";

const lireDuo = async (moi, lui) => {
  const l = await sb(`joueurs?id=in.(${moi},${lui})&select=id,pseudo,photo,drix,anonymise`), de = (id) => l.find((j) => String(j.id) === String(id)) || null;
  if (!de(moi)) throw new Error("profil illisible");
  return { moi: de(moi), lui: de(lui) };
};
const Seul = ({ texte, children }) => <div className="rf du-seul"><h1 className="du-titre" style={{ fontSize: 24 }}>Préparer le duel</h1><p>{texte}</p>{children}</div>;

// `remplacer` : le match prend la place de cette page, pour que « Retour » ne revienne pas aux réglages d'un match déjà parti.
export const PageDuel = ({ page, joueur, setPage, remplacer }) => {
  const id = adversaireDePage(page), soi = String(id) === String(joueur.id);
  const lecture = useLecture(cleDe(joueur, id, "duo"), () => lireDuo(joueur.id, id), !!id && !soi);
  const choisir = <button type="button" className="du-action" onClick={() => remplacer("defi")}>Choisir un adversaire</button>;
  if (soi) return <Seul texte="C'est ton propre profil : choisis un autre joueur pour lancer un duel.">{choisir}</Seul>;
  if (id && lecture.etat === "erreur") return <Seul texte="Le duel n'a pas pu être préparé."><Panne texte="Impossible de charger les deux joueurs. Vérifie ta connexion." onReessayer={lecture.relire}/></Seul>;
  if (id && !estRelu(lecture)) return <div className="rf"><Attente hauteurs={[44, 220, 60, 60, 52, 160]} texte="Préparation du duel…"/></div>;
  const lui = id && lecture.valeur.lui;
  if (!lui) return <Seul texte="Ce joueur est introuvable.">{choisir}</Seul>;
  if (lui.anonymise) return <Seul texte="Ce joueur a supprimé son compte : il ne peut plus être défié.">{choisir}</Seul>;
  const vu = (j) => ({ id: j.id, pseudo: j.pseudo, photo: j.photo, drix: j.drix == null ? null : Number(j.drix) }), rivalite = estRivalite(page);
  return (<>
    {lecture.ancien && <div className="rf"><Perime lecture={lecture}/></div>}
    <ReglagesDuel key={page} action="creer" moi={vu(lecture.valeur.moi)} adversaire={vu(lui)} rivalite={rivalite} onPret={({ page: p }) => remplacer(p)}
      onVoirProfil={() => setPage(pageJoueur(id))} onEnLigne={rivalite ? null : () => setPage(`scoreur-online-new-${id}`)}/>
  </>);
};
