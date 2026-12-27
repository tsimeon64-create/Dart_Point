// ── UN SPEEDRUN CLASSÉ EST-IL EN COURS ? ───────────────────────────────────────
// Un simple témoin, lu par App.jsx : pendant une tentative, l'appli ne se met pas à jour toute seule (elle
// rechargeait la page, et la tentative était perdue), et aucune invitation ne s'ouvre par-dessus le pavé.
let course = false;
export const speedrunEnCours = () => course;
export const noterCourse = (oui) => { course = oui; };
