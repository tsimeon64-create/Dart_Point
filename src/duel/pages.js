// ── ADRESSES DU PARCOURS DE DUEL ───────────────────────────────────────────────
// « duel-<id de l'adversaire> » : l'écran « Préparer le duel ». Rien n'est créé en l'ouvrant.
// Le match lui-même garde sa page : « scoreur-duel-<id du duel> ».
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PREFIXE = "duel-";
export const pageDuel = (idAdversaire) => PREFIXE + idAdversaire;
export const adversaireDePage = (page) => { const p = String(page); return p.startsWith(PREFIXE) && UUID.test(p.slice(PREFIXE.length)) ? p.slice(PREFIXE.length) : null; };
