// ── CE QUI SE CALCULE AVANT LE MATCH (sans React, sans réseau) ─────────────────
import { enjeuDrix, manchesDuel, matchsTermines, vueDuel } from "../profil/statsJoueur.js";
import { compte, nombre } from "../profil/formats.js";
import { chercher, simplifier } from "../classement/calculs.js";

const JOUR = 86400000, meme = (a, b) => a != null && String(a) === String(b);
export const MODES = ["501", "301", "Cricket"];
export const MANCHES = [1, 2, 3, 4, 5];

// ── Choisir un adversaire ──────────────────────────────────────────────────────
// Mes derniers adversaires, du plus récent au plus ancien, chacun une seule fois.
export const recents = (duels, moiId, combien = 8) => {
  const vus = new Set(), l = [];
  for (const d of matchsTermines(duels)) {
    const v = vueDuel(d, moiId), id = String(v.advId ?? "");
    if (!id || meme(id, moiId) || vus.has(id)) continue;
    vus.add(id); l.push({ id: v.advId, pseudo: v.advPseudo, date: v.date });
    if (l.length === combien) break;
  }
  return l;
};
// Sans accents ni majuscules. Les pseudos qui COMMENCENT par le texte passent devant.
export const trouver = (joueurs, texte) => {
  const t = simplifier(texte), debut = (j) => (simplifier(j.pseudo).startsWith(t) ? 0 : 1);
  return chercher(joueurs, texte).sort((a, b) => debut(a) - debut(b) || a.pseudo.localeCompare(b.pseudo, "fr", { sensitivity: "base" }));
};
// Le bilan se lit seul, avec les noms : jamais « 7V - 2D », dont on ne sait pas à qui il est.
export const bilanEcrit = (c, pseudo) => {
  if (!c?.matchs) return null;
  const { victoires: v, defaites: d } = c;
  return v === d ? `${nombre(v)} partout entre vous` : v > d ? `Tu mènes ${nombre(v)} à ${nombre(d)}` : `${pseudo} mène ${nombre(d)} à ${nombre(v)}`;
};
export const faceEcrite = (face, moi, lui) => (face.matchs
  ? `${moi.pseudo} ${compte(face.victoires, "victoire")} · ${lui.pseudo} ${nombre(face.defaites)}` : `Aucun match entre ${moi.pseudo} et ${lui.pseudo} pour l'instant.`);

// ── Régler le match ────────────────────────────────────────────────────────────
// Ce que chacun gagne ou perd, avec le calcul du moteur. null = rien en jeu. `inconnu` = un DRIX
// illisible : on le dit, on ne met jamais 1 000 à la place.
export const enjeux = ({ type, mode, manches, moi, adversaire }) => {
  if (type === "amical") return null;
  if (type === "rivalite") return { moi: { gain: 50, perte: 0 }, lui: { gain: 50, perte: 0 } };
  if (moi.drix == null || adversaire.drix == null) return { inconnu: true };
  const n = mode === "Cricket" ? 1 : manches;   // au Cricket, la partie entière vaut une manche
  return { moi: enjeuDrix(moi.drix, adversaire.drix, n), lui: enjeuDrix(adversaire.drix, moi.drix, n) };
};
export const formatEcrit = (mode, manches) => (mode === "Cricket" ? "Cricket" : `${mode} · premier à ${compte(manches, "manche")}`);
export const NOM_TYPE = { drix: "classé", amical: "amical", rivalite: "rivalité" };
// Ce que le match compte vraiment (AppJeux.jsx, AppCricket.jsx) : les deux jeux n'écrivent pas la même chose.
export const effets = ({ type, mode }) => {
  const cricket = mode === "Cricket";
  if (type !== "amical") return cricket ? "Au Cricket, la partie entière compte comme une manche pour les DRIX, et elle ne rapporte pas d'XP de match." : null;
  return cricket ? "Aucun DRIX en jeu. Le match reste dans votre historique et votre face-à-face, mais il ne rapporte pas d'XP de match."
    : "Aucun DRIX en jeu. Le match compte quand même dans votre historique, vos statistiques et votre XP.";
};

// ── Contester un résultat ──────────────────────────────────────────────────────
// Seul celui qui a PERDU, dans les 24 h, une fois. Au Cricket, un résultat ne se conteste pas.
// Chaque camp a sa case « validé » : celle du gagnant est cochée à la fin du match, celle du perdant attend.
const caseDe = (d, moiId) => (meme(d.defie_id, moiId) ? "valide_defie" : meme(d.challenger_id, moiId) ? "valide_challenger" : null);
export const caseAValider = caseDe;
export const peutContester = (d, moiId, maintenant = Date.now()) => {
  const c = d && caseDe(d, moiId), age = maintenant - Number(d?.date);
  return !!c && d.statut === "termine" && !!d.gagnant_id && !meme(d.gagnant_id, moiId) && d.mode !== "Cricket" && d[c] === false && age < JOUR;
};
export const aContester = (duels, moiId, maintenant = Date.now()) => matchsTermines(duels).filter((d) => peutContester(d, moiId, maintenant));
export const resultatEcrit = (d, moiId) => {
  const { sc, sd } = manchesDuel(d), chal = meme(d.challenger_id, moiId), gagnant = (chal ? d.defie_pseudo : d.challenger_pseudo) || "Ton adversaire";
  return `${gagnant} a gagné ${nombre(chal ? sd : sc)} à ${nombre(chal ? sc : sd)} contre toi`;
};
export const resteEcrit = (d, maintenant = Date.now()) => {
  const min = Math.max(0, Math.floor((Number(d.date) + JOUR - maintenant) / 60000));
  return min >= 60 ? `encore ${nombre(Math.floor(min / 60))} h` : `encore ${nombre(min)} min`;
};

// Ce qui s'est vraiment passé, dit au joueur. Ne jamais annoncer « rien à rendre » quand c'est un échec.
// Ce qui manque repart tout seul (terminerContestations, dans contester.js) : on le dit aussi.
export const bilanContestation = (r) => {
  const suite = "L'appli réessaiera toute seule dès que le réseau revient.";
  const soucis = r.echecs?.length ? `\n\nUn souci est survenu :\n${r.echecs.map((e) => "• " + e).join("\n")}\n${suite} Préviens Thomas avec une capture de ce message si rien n'a changé demain.` : "";
  if (!r.ok) return `Le match est bien contesté, mais les DRIX n'ont pas pu être rendus.\n\nRaison : ${r.raison}\n\n${suite} Préviens Thomas si rien n'a changé demain, il peut le faire depuis l'admin.`;
  if (r.sansEnjeu) return `Match contesté\n\nC'était un match amical : aucun DRIX n'était en jeu, il n'y avait donc rien à rendre.${r.statsFaites ? "\n\nLe match a été retiré de vos statistiques." : ""}${soucis}`;
  if (r.aucunMouvement) return `Match contesté\n\nAucun mouvement de DRIX n'a été retrouvé pour ce match. Si tu penses que des points sont en jeu, préviens Thomas.${soucis}`;
  // Rendus à l'instant par un autre téléphone (celui qui finissait d'enregistrer, l'administrateur) : ils le sont quand même.
  const tous = [...(r.rendus || []), ...(r.dejaRendus || [])];
  if (!tous.length) return `Match contesté\n\nMais aucun DRIX n'a pu être rendu.${soucis || "\n\nPréviens Thomas."}`;
  const detail = tous.map((x) => `• ${x.pseudo} : ${x.delta > 0 ? "−" : "+"}${nombre(Math.abs(x.delta))}, soit ${nombre(x.apres)} DRIX`).join("\n");
  return `Match contesté\n\nLes DRIX ont été rendus :\n${detail}${r.unSeul ? "\nAucun mouvement de DRIX n'a été retrouvé pour l'autre joueur." : ""}\n\nCe match ne compte plus au classement.${soucis}`;
};

// ── Rivalité de la semaine ─────────────────────────────────────────────────────
// Le tirage est le même sur tous les téléphones : mêmes membres, même ordre, même semaine.
export const cleSemaine = (maintenant = new Date()) => {
  const d = new Date(Date.UTC(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const an = d.getUTCFullYear();
  return `${an}-W${String(Math.ceil((((d - Date.UTC(an, 0, 1)) / JOUR) + 1) / 7)).padStart(2, "0")}`;
};
// ⚠️ Ne pas « améliorer » ce mélange : un téléphone resté sur l'ancienne version tirerait d'autres paires.
export const melanger = (liste, graine) => {
  const a = [...liste];
  let s = (graine >>> 0) || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = Math.imul(s ^ (s >>> 15), s | 1) >>> 0;
    s = (s ^ (s + Math.imul(s ^ (s >>> 7), s | 61))) >>> 0;
    s = (s ^ (s >>> 14)) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
// Par paires. À nombre impair, le dernier joue contre le premier, qui a donc deux rivaux.
export const tirerRivaux = (membres, moiId, semaine) => {
  const l = melanger([...membres].sort((a, b) => String(a.id).localeCompare(String(b.id))), parseInt(semaine.replace(/\D/g, ""), 10) || 1);
  const n = l.length, i = l.findIndex((j) => meme(j.id, moiId));
  if (n < 2 || i < 0) return [];
  if (n % 2 && i === n - 1) return [l[0]];
  const rivaux = [l[i % 2 ? i - 1 : i + 1]];
  if (n % 2 && i === 0) rivaux.push(l[n - 1]);
  return rivaux;
};
// Du lundi 0 h au dimanche soir. Le dimanche, la rivalité finit CE soir, pas dans sept jours.
export const debutSemaine = (maintenant = Date.now()) => { const d = new Date(maintenant); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
const finSemaine = (maintenant) => { const d = new Date(debutSemaine(maintenant)); d.setDate(d.getDate() + 7); return d.getTime(); };
export const resteSemaine = (maintenant = Date.now()) => {
  const min = Math.max(0, Math.floor((finSemaine(maintenant) - maintenant) / 60000)), j = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60);
  return j ? `${j} j ${h} h` : h ? `${h} h ${min % 60} min` : `${min} min`;
};
export const semaineEcrite = (maintenant = Date.now()) => {
  const jour = (t) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  const lundi = debutSemaine(maintenant), dimanche = finSemaine(maintenant) - 1;
  return `du ${new Date(lundi).getMonth() === new Date(dimanche).getMonth() ? new Date(lundi).getDate() : jour(lundi)} au ${jour(dimanche)}`;
};
// Déjà jouée cette semaine ? Un match classé ordinaire contre le même joueur ne compte pas ; un match
// contesté non plus. (Les vieux forfaits sont « abandonnés » AVEC un gagnant.)
export const rivaliteJouee = (duels, moiId, rivalId, maintenant = Date.now()) => {
  const d = (duels || []).find((x) => x.type === "rivalite" && x.gagnant_id && (x.statut === "termine" || x.statut === "abandonne")
    && Number(x.date) >= debutSemaine(maintenant) && meme(vueDuel(x, moiId).advId, rivalId));
  return d ? (meme(d.gagnant_id, moiId) ? "gagnee" : "perdue") : null;
};
export const chances = (leMien, leSien) => Math.round(100 / (1 + 10 ** ((leSien - leMien) / 400)));

// ── Doublette ──────────────────────────────────────────────────────────────────
// Deux équipes de deux : l'enjeu se calcule sur la moyenne de chaque équipe, comme à la fin du match (App.jsx).
export const enjeuDoublette = (equipeA, equipeB, manches) => {
  const moy = (l) => Math.round(l.reduce((x, j) => x + j.drix, 0) / l.length), a = moy(equipeA), b = moy(equipeB);
  const k = 32 * Math.max(1, manches), ea = 1 / (1 + 10 ** ((b - a) / 400));
  return { a, b, gain: Math.round(k * (1 - ea)), perte: Math.round(k * ea) };
};
