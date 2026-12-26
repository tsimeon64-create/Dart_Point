// ── JOUEUR DE LA SEMAINE DU CLUB ───────────────────────────────────────────────
// Sept jours glissants, trois matchs au moins ; sinon la saison en cours. La moyenne compte le
// plus, la part de victoires ajoute jusqu'à 40 points. Une lecture ratée n'affiche rien, plutôt
// qu'un faux « joueur de la saison ».
import { sb, sbToutes } from "../base.js";
import { JOUR } from "../profil/formats.js";

const TESTS = new Set(["Thomas", "Toto"]);   // comptes d'essai
const MINIMUM = 3;

export const bilanDe = (duels, id) => {
  const l = duels.filter((d) => d.challenger_id === id || d.defie_id === id), victoires = l.filter((d) => d.gagnant_id === id).length;
  // score_challenger et score_defie portent la moyenne du joueur dans ce match.
  const moy = l.map((d) => parseFloat(d.challenger_id === id ? d.score_challenger : d.score_defie)).filter((v) => v > 0);
  return { matchs: l.length, victoires, defaites: l.length - victoires, moyenne: moy.length ? moy.reduce((s, v) => s + v, 0) / moy.length : null };
};
export const meilleurDe = (membres, duels) => membres.map((m) => ({ ...m, ...bilanDe(duels, m.id) })).filter((m) => m.matchs >= MINIMUM)
  .sort((a, b) => (b.moyenne || 0) + (b.victoires / b.matchs) * 40 - (a.moyenne || 0) - (a.victoires / a.matchs) * 40)[0] || null;

export const lireJoueurSemaine = async (slug, { maintenant = Date.now(), lire = sb } = {}) => {
  if (!slug) return null;
  const s = encodeURIComponent(slug);
  const [membres, club] = await Promise.all([lire(`joueurs?asso_slug=eq.${s}&select=id,pseudo,photo`), lire(`associations?slug=eq.${s}&select=nom`).catch(() => [])]);
  const l = (membres || []).filter((m) => !TESTS.has((m.pseudo || "").trim())), ids = l.map((m) => m.id).join(",");
  if (!l.length) return null;
  const duels = (depuis) => sbToutes(`duels?or=(challenger_id.in.(${ids}),defie_id.in.(${ids}))&statut=eq.termine&select=id,challenger_id,defie_id,gagnant_id,score_challenger,score_defie,date&date=gte.${depuis}&order=date.desc,id.desc`, { lire });
  const rendre = (m, periode) => m && { ...m, periode, club: club?.[0]?.nom || null };
  const semaine = meilleurDe(l, await duels(maintenant - 7 * JOUR));
  if (semaine) return rendre(semaine, "semaine");
  // Début de saison : la dernière remise à 1 000, sinon le 1er septembre.
  const remise = Number((await lire("drix_mouvements?resultat=eq.saison&order=date.desc&limit=1&select=date"))?.[0]?.date);
  const d = new Date(maintenant), sept = new Date(d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1, 8, 1).getTime();
  return rendre(meilleurDe(l, await duels(remise || sept)), "saison");
};
