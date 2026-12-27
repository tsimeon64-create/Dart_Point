// ── CRÉER, MODIFIER, ANNULER, REPRENDRE UN DUEL ────────────────────────────────
// Le seul endroit qui écrit un nouveau duel : écran « Préparer le duel », fiche d'un joueur, Rivalité,
// revanche et invitation en ligne. Tout échec remonte à l'écran ; le double appui se bloque chez
// l'appelant (useEnvoi). Une erreur `pourJoueur` porte un message à afficher tel quel.
import { sb } from "../base.js";
import { oublierDefiCricket } from "../profil/memoire.js";
import { debutSemaine, rivaliteJouee } from "./preparer.js";

const pourJoueur = (message) => Object.assign(new Error(message), { pourJoueur: true });
export const DEJA_PARTI = "Ce match a déjà commencé ou est terminé.", DEJA_FINI = "Ce match est déjà terminé ou abandonné.";
// Ce qu'on dit au joueur : le vrai motif quand on le connaît, sinon la phrase de l'écran.
export const motif = (e, sinon) => (e?.pourJoueur ? e.message : sinon);

const manchesDe = (mode, manches) => (mode === "Cricket" ? 1 : Math.min(5, Math.max(1, Number(manches) || 1)));
const pageDuDuel = (d) => (d.mode === "Cricket" ? "cricket-config" : `scoreur-duel-${d.id}`);

// Les DRIX du moment des deux joueurs. Illisibles = erreur : jamais 1 000 à la place du vrai chiffre,
// le Cricket s'en sert si la base ne répond plus à la fin du match.
const lireDrix = async (a, b) => {
  const l = await sb(`joueurs?id=in.(${a},${b})&select=id,drix`);
  return [a, b].map((id) => {
    const j = (l || []).find((x) => String(x.id) === String(id));
    if (!j) throw new Error("DRIX illisible");
    return Number(j.drix) || 1000;
  });
};
// Le Cricket a son propre écran : il retrouve le duel dans la mémoire du téléphone.
const memoriserCricket = (d, [drixChal, drixDefi]) => {
  try {
    localStorage.setItem("dp_cricket_duel", JSON.stringify({ duelId: d.id, challengerId: d.challenger_id, challengerPseudo: d.challenger_pseudo, challengerDrix: drixChal,
      defiId: d.defie_id, defiPseudo: d.defie_pseudo, defiDrix: drixDefi, type: d.type || "drix" }));
  } catch { throw pourJoueur("Ton téléphone refuse de garder le match : libère un peu de place, puis réessaie."); }
};

// La ligne écrite dans la base. `statut` : « accepte » = joué ici, tout de suite ; « en_attente » = invitation en ligne.
export const inscrireDuel = async ({ moi, adversaire, mode, manches, type, statut = "accepte" }) => {
  const r = await sb("duels", { method: "POST", body: JSON.stringify({ challenger_id: moi.id, challenger_pseudo: moi.pseudo, defie_id: adversaire.id, defie_pseudo: adversaire.pseudo,
    statut, type, mode, manches: manchesDe(mode, manches), date: Date.now(), valide_challenger: false, valide_defie: false, score_manches_challenger: 0, score_manches_defie: 0 }) });
  const d = Array.isArray(r) ? r[0] : r;
  if (!d?.id) throw new Error("duel sans identifiant");
  return d;
};

const entre = (a, b) => `or=(and(challenger_id.eq.${a},defie_id.eq.${b}),and(challenger_id.eq.${b},defie_id.eq.${a}))`;
const refuserRivalite = async (a, b) => { if (rivaliteJouee(await sb(`duels?type=eq.rivalite&date=gte.${debutSemaine()}&${entre(a, b)}&order=date.desc&select=*`) || [], a, b)) throw pourJoueur("Votre rivalité de la semaine est déjà jouée."); };
// `depuis` : l'heure d'un premier appui qui a échoué. Le duel a pu être créé, seule la réponse s'étant perdue :
// on le reprend avec les réglages du moment, au lieu d'en ouvrir un second.
export const creerDuel = async ({ moi, adversaire, mode, manches, type, depuis = null }) => {
  if (String(moi.id) === String(adversaire.id)) throw pourJoueur("Tu ne peux pas jouer un duel contre toi-même.");
  // La rivalité a pu être jouée sur l'autre téléphone pendant que cet écran restait ouvert : une deuxième
  // donnerait encore +50.
  if (type === "rivalite") await refuserRivalite(moi.id, adversaire.id);
  const perdu = depuis && (await sb(`duels?statut=eq.accepte&challenger_id=eq.${moi.id}&defie_id=eq.${adversaire.id}&date=gte.${depuis}&order=date.desc&limit=1&select=*`))?.[0];
  if (perdu) return modifierDuel({ duel: perdu, mode, manches, type });
  const drix = mode === "Cricket" ? await lireDrix(moi.id, adversaire.id) : null;   // avant de créer : si ça échoue, rien n'est parti
  const duel = await inscrireDuel({ moi, adversaire, mode, manches, type });
  if (drix) memoriserCricket(duel, drix);
  return { duel, page: pageDuDuel(duel) };
};

// Seulement tant que le match est ouvert : la base vérifie elle-même. 0 ligne changée = trop tard.
const siOuvert = async (id, champs) => {
  const l = await sb(`duels?id=eq.${id}&statut=eq.accepte`, { method: "PATCH", body: JSON.stringify(champs) });
  if (!l?.length) throw pourJoueur(DEJA_PARTI);
  return l[0];
};
export const modifierDuel = async ({ duel, mode, manches, type }) => {
  const drix = mode === "Cricket" ? await lireDrix(duel.challenger_id, duel.defie_id) : null;
  const d = { ...duel, ...await siOuvert(duel.id, { mode, manches: manchesDe(mode, manches), type }) };
  if (drix) memoriserCricket(d, drix); else oublierDefiCricket(d.id);
  return { duel: d, page: pageDuDuel(d) };
};
export const annulerDuel = async (id) => {
  await siOuvert(id, { statut: "abandonne" });
  oublierDefiCricket(id);
  try { localStorage.removeItem(`dp_game_${id}`); } catch { /* stockage indisponible */ }
};

// Reprendre un match ouvert : on relit d'abord. Rejouer un match déjà fini compterait ses DRIX deux fois.
export const reprendreDuel = async (duel) => {
  const d = (await sb(`duels?id=eq.${duel.id}&select=statut,gagnant_id`))?.[0];
  if (d?.statut !== "accepte" || d.gagnant_id) throw pourJoueur(DEJA_FINI);
  if (duel.type === "rivalite") await refuserRivalite(duel.challenger_id, duel.defie_id);   // deux ont pu être lancées au même instant
  if (duel.mode === "Cricket") memoriserCricket(duel, await lireDrix(duel.challenger_id, duel.defie_id));
  return pageDuDuel(duel);
};
// Y a-t-il déjà un match ouvert entre ces deux joueurs ? Demandé à la base juste avant d'en créer un : une
// création dont la réponse s'est perdue en route ne doit pas donner deux matchs au second essai.
export const dejaOuvert = async (a, b) => (await sb(`duels?statut=eq.accepte&${entre(a, b)}&select=id&limit=1`) || []).length > 0;
