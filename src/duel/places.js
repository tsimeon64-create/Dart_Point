// ── PLACES ET COULEURS DES DEUX JOUEURS ────────────────────────────────────────
// Une place par joueur, de la préparation au résultat, quel que soit celui qui commence ou qui gagne.
// À gauche en orange, à droite en bleu, comme dans le match regardé en direct.
// Un vrai duel : l'adversaire à gauche, celui qui a lancé le duel à droite (maquettes V6.3).
// Tournoi, doublette, partie libre, bot : l'ordre déjà affiché avant le match.
// ⚠️ Ceci ne change QUE l'affichage : l'indice 0 reste le challenger pour le moteur et pour la base.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const vraiDuel = (duel) => !!duel && UUID.test(String(duel.id ?? "")) && !!duel.challenger_id && !!duel.defie_id && !("challenger_compte_id" in duel);

// Les indices des joueurs, de gauche à droite.
export const ordrePlaces = (duel, combien = 2) => (combien === 2 && vraiDuel(duel) ? [1, 0] : Array.from({ length: combien }, (_, i) => i));
export const placeDe = (duel, indice, combien = 2) => ordrePlaces(duel, combien).indexOf(indice);

const COULEURS = ["#FF851B", "#5AA9FF", "#AE80FF", "#4FC98A", "#F5BB43", "#FF9A91"];
export const couleurPlace = (place) => COULEURS[place] || COULEURS[0];
