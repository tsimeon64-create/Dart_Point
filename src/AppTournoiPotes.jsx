// ── TOURNOI ENTRE POTES ───────────────────────────────────────────────────────
// L'entrée du mode. Les écrans, les règles et la base sont dans src/tournoi/.
import { TournoiPotesDetail as Detail } from "./tournoi/Detail";
import { TournoiDirect as Direct } from "./tournoi/Direct";
import { TournoiRevoir as Revoir } from "./tournoi/Revoir";
import { ScoreurPotesWrapper as LienScoreur } from "./tournoi/LienScoreur";
export { TournoiPotesPage } from "./tournoi/Accueil";

// Une clé par tournoi ou par match : passer de l'un à l'autre repart d'un écran neuf.
export const TournoiPotesDetail = (p) => <Detail key={p.tournoiId} {...p}/>;
export const TournoiDirect = (p) => <Direct key={p.tournoiId} {...p}/>;
export const TournoiRevoir = (p) => <Revoir key={p.tournoiId} {...p}/>;
export const ScoreurPotesWrapper = (p) => <LienScoreur key={p.matchId} {...p}/>;
