// ── S'INSCRIRE ────────────────────────────────────────────────────────────────
// Une seule règle pour tout le monde : organisateur, invité sans compte, ami. Le nom d'équipe est
// facultatif, deux joueurs font une doublette, et personne n'est inscrit deux fois.
import { personnesDe } from "./comptes.js";

const propre = (t) => String(t || "").replace(/\s+/g, " ").trim();
const cle = (t) => propre(t).toLocaleLowerCase("fr");
export const nomEquipe = (nom, membres) => propre(nom) || membres.map((m) => propre(m.nom)).filter(Boolean).join(" & ");

// La ligne à écrire. `equipe` = { nom, membres: [{ nom, id }, …] } ; en simple, un seul membre.
export const ligneDe = (equipe, doublette) => {
  const membres = equipe.membres.map((m) => ({ nom: propre(m.nom), id: m.id || null }));
  return doublette ? { nom: nomEquipe(equipe.nom, membres), membres, joueur_id: equipe.compte || null } : { nom: membres[0].nom, membres: null, joueur_id: membres[0].id };
};
const memePersonne = (a, b) => (a.id && b.id ? String(a.id) === String(b.id) : cle(a.nom) === cle(b.nom));

// Rend null si tout va bien, sinon { champ, texte } : « j1 », « j2 » ou « nom », pour écrire l'erreur au bon endroit.
export const verifierEquipe = (equipe, joueurs, doublette, sauf = null) => {
  const [a, b] = equipe.membres, autres = joueurs.filter((j) => j.id !== sauf);
  if (!propre(a?.nom)) return { champ: "j1", texte: doublette ? "Écris le nom du premier joueur." : "Écris un nom." };
  if (doublette && !propre(b?.nom)) return { champ: "j2", texte: "Une doublette se joue à deux : écris le deuxième nom." };
  if (doublette && memePersonne(a, b)) return { champ: "j2", texte: "Il faut deux personnes différentes." };
  for (const [i, m] of equipe.membres.entries()) {
    const chez = m.id && autres.find((j) => String(j.joueur_id || "") === String(m.id) || personnesDe(j, doublette).some((p) => p.id && String(p.id) === String(m.id)));
    if (chez) return { champ: `j${i + 1}`, texte: doublette ? `${propre(m.nom)} joue déjà dans l'équipe « ${chez.nom} ».` : `${propre(m.nom)} est déjà dans la liste.` };
  }
  const nom = cle(ligneDe(equipe, doublette).nom), pareil = autres.find((j) => cle(j.nom) === nom);
  // En simple, un compte garde son pseudo même si un invité a pris le même nom.
  if (pareil && (doublette || !a.id)) {
    if (doublette && propre(equipe.nom)) return { champ: "nom", texte: "Ce nom d'équipe est déjà pris." };
    return doublette ? { champ: "j2", texte: "Cette doublette est déjà inscrite." } : { champ: "j1", texte: `« ${pareil.nom} » est déjà dans la liste. Ajoute une lettre pour les distinguer.` };
  }
  return null;
};
export const incomplet = (equipe, doublette) => !propre(equipe.membres[0]?.nom) || (doublette && !propre(equipe.membres[1]?.nom));

const memeEquipe = (j, l) => j.nom === l.nom && String(j.joueur_id || "") === String(l.joueur_id || "") && JSON.stringify(j.membres || null) === JSON.stringify(l.membres);
// Le serveur a répondu « non » (une colonne manque…) : on peut réessayer autrement. Sans réponse, surtout pas :
// la première écriture est peut-être passée, et l'équipe serait là deux fois.
const refuse = (e) => !!e?.status;

// `reprise` : on réessaie après une coupure. Si l'équipe est déjà arrivée, c'est gagné.
// Rend { etat: "ok" | "ferme" | "erreur", joueur, erreur, statut }.
export const inscrire = async (db, { tournoiId, equipe, doublette, photo = null, reprise = false }) => {
  // Le tournoi a pu être lancé pendant que ce formulaire était ouvert : sans match à jouer, l'équipe serait un fantôme.
  const t = await db.getTournoi(tournoiId);
  if (!t) return { etat: "ferme", statut: null };
  if (t.statut !== "attente") return { etat: "ferme", statut: t.statut };
  const joueurs = (await db.getJoueurs(tournoiId)) || [], l = ligneDe(equipe, doublette);
  const deja = reprise && joueurs.find((j) => memeEquipe(j, l));
  if (deja) return { etat: "ok", joueur: deja, joueurs };
  const erreur = verifierEquipe(equipe, joueurs, doublette);
  if (erreur) return { etat: "erreur", erreur, joueurs };
  const base = { tournoi_id: tournoiId, nom: l.nom, joueur_id: l.joueur_id, groupe: 1, ordre: joueurs.length, points: 0, victoires: 0, defaites: 0, manches_pour: 0, manches_contre: 0 };
  const essais = [photo && { ...base, membres: l.membres, photo }, l.membres && { ...base, membres: l.membres }, base].filter(Boolean);
  for (const [i, essai] of essais.entries()) {
    try { return { etat: "ok", joueur: await db.addJoueur(essai), sansPhoto: !!photo && i > 0 }; }
    catch (e) { if (!refuse(e) || i === essais.length - 1) throw e; }
  }
  return null;
};

export const modifierEquipe = async (db, { tournoiId, id, equipe, doublette }) => {
  const t = await db.getTournoi(tournoiId);
  if (t?.statut !== "attente") return { etat: "ferme", statut: t?.statut || null };
  const joueurs = (await db.getJoueurs(tournoiId)) || [], erreur = verifierEquipe(equipe, joueurs, doublette, id);
  if (erreur) return { etat: "erreur", erreur };
  await db.updateJoueur(id, ligneDe(equipe, doublette));
  return { etat: "ok" };
};
// Une fois les poules tirées, retirer une équipe laisserait des matchs sans adversaire.
export const retirer = async (db, { tournoiId, id }) => {
  const t = await db.getTournoi(tournoiId);
  if (t && t.statut !== "attente") return { etat: "ferme", statut: t.statut };
  await db.removeJoueur(id);
  return { etat: "ok" };
};
