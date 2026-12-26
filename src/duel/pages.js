// ── ADRESSES DU PARCOURS DE DUEL ───────────────────────────────────────────────
// « duel-<id de l'adversaire> » : l'écran « Préparer le duel ». Rien n'est créé en l'ouvrant.
// Le match lui-même garde sa page : « scoreur-duel-<id du duel> ».
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PREFIXE = "duel-", RIVALITE = "-rivalite";   // « duel-<id>-rivalite » : le défi de la semaine
export const pageDuel = (idAdversaire, rivalite = false) => PREFIXE + idAdversaire + (rivalite ? RIVALITE : "");
export const estPageDuel = (page) => String(page).startsWith(PREFIXE);
export const estRivalite = (page) => estPageDuel(page) && String(page).endsWith(RIVALITE);
export const adversaireDePage = (page) => { const id = estPageDuel(page) ? String(page).slice(PREFIXE.length).replace(RIVALITE, "") : ""; return UUID.test(id) ? id : null; };
