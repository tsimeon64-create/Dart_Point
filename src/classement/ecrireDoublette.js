// ── FIN D'UNE DOUBLETTE 2V2 : LES SCORES, L'HISTORIQUE, LA CARTE DU COMPTOIR ───
// Quatre scores changent, et chaque joueur reçoit sa ligne dans drix_mouvements. La carte et les
// quatre lignes portent la MÊME heure, à la milliseconde : c'est ce qui dit à doublettes.js qu'elles
// racontent la même partie, et que les points ne comptent qu'une fois.
// `resultat` et `duel_id` restent vides : ce n'est pas un match classé à deux. Une doublette ne compte
// donc ni dans les victoires, ni dans les séries, ni pour entrer au classement, ni pour un badge.
import { sb } from "../base.js";

const PLANCHER = 100;
export const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
// Une demande restée sans réponse ne doit pas bloquer la fin de partie pour toujours.
export const borner = (demande, ms) => { let t; return Promise.race([demande, new Promise((_, non) => { t = setTimeout(() => non(new Error("sans réponse")), ms); })]).finally(() => clearTimeout(t)); };
// crypto.randomUUID n'existe pas sur une adresse sans https (essais sur le téléphone, en wifi).
export const identifiant = () => {
  const o = crypto.getRandomValues(new Uint8Array(16)); o[6] = (o[6] & 15) | 64; o[8] = (o[8] & 63) | 128;
  const h = [...o].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

// « THO / ALE » : trois lettres par joueur, et davantage si les deux équipes donnaient le même nom.
export const nomsEquipes = (...equipes) => {
  const noms = (n) => equipes.map((e) => [0, 1].map((i) => (e[i]?.pseudo || "?").slice(0, n).toUpperCase()).join(" / "));
  for (let n = 3; n < 20; n++) { const [a, b] = noms(n); if (a !== b) return [a, b]; }
  return noms(3);
};

// Ce que gagne (ou perd) chaque équipe, d'après la moyenne de ses deux joueurs.
export const variations = (drixA, drixB, manches, gagneA) => {
  const moy = ([a, b]) => Math.round((a + b) / 2), K = 32 * Math.max(1, manches || 1), attendu = 1 / (1 + Math.pow(10, (moy(drixB) - moy(drixA)) / 400));
  const a = Math.round(K * (1 - attendu)), b = Math.round(K * attendu);
  return gagneA ? [a, -a] : [-b, b];
};

const annonce = ({ teamA, teamB, mode, manches, gagneA }, [a, b]) => {
  const [g, p] = gagneA ? [teamA, teamB] : [teamB, teamA], noms = (e) => e.map((j) => j.pseudo).join(" & ");
  return `👥 Doublette 2v2 — ${mode} · ${manches} manche${manches > 1 ? "s" : ""}\n🏆 ${noms(g)} remportent la partie !\n💀 ${noms(p)} s'inclinent\n📈 +${Math.max(a, b)} DRIX / ${Math.min(a, b)} DRIX`;
};

// Une partie après l'autre : la revanche attend que la première soit enregistrée (ou abandonnée), sinon
// les deux liraient les mêmes scores de départ.
let file = Promise.resolve();
export const aLaSuite = (travail) => { const fait = file.then(travail); file = fait.catch(() => {}); return fait; };

// Rend une fonction à appeler, et à rappeler si elle échoue : elle reprend où elle s'était arrêtée,
// sans jamais compter deux fois la même chose. Elle échoue tant qu'un des quatre scores manque, ou
// que rien (ni toutes les lignes, ni la carte) ne raconte la partie.
// `auScore(id, drix)` est appelé dès qu'un score est enregistré.
export const creerEnregistrement = (partie, { appel = sb, pause = 700, delai = 12000, horloge = Date.now, auScore = () => {} } = {}) => {
  const { teamA, teamB, manches, gagneA, auteur } = partie, tous = [...teamA, ...teamB];
  let lignes = null, contenu = "", publiee = false;
  const carte = identifiant(), gains = new Map(), bruts = new Map(), essais = new Map(), scores = new Set(), ecrites = new Set();
  const demander = (...a) => borner(appel(...a), delai);
  // Le numéro d'une ligne ou de la carte est choisi ici, une fois pour toutes : si la réponse s'est
  // perdue, la seconde demande est refusée (409, « déjà là ») au lieu d'écrire un doublon.
  const ajouter = (table, l) => insister(() => demander(table, { method: "POST", prefer: "return=minimal", body: JSON.stringify(l) }).catch((e) => { if (e?.status !== 409) throw e; }));
  const insister = async (f) => { for (let n = 1; ; n++) { try { return await f(); } catch (e) { if (n === 3) throw e; await attendre(pause * n); } } };
  // Le score lu en base et ce qu'il devient. `bruts` garde la valeur telle quelle (vide = 1 000).
  const partirDe = (l, brut) => { const avant = brut || 1000, apres = Math.max(PLANCHER, avant + gains.get(l.joueur_id)); bruts.set(l.joueur_id, brut); return Object.assign(l, { variation: apres - avant, drix_avant: avant, drix_apres: apres }); };
  const lire = async (ids) => {
    const lus = await demander(`joueurs?id=in.(${ids.join(",")})&select=id,drix`);
    // ⚠️ Un score qu'on n'a pas pu lire n'est PAS 1 000 : on écraserait le vrai.
    return ids.map((id) => { const l = lus?.find((x) => x.id === id); if (!l) throw new Error("score illisible"); return l.drix; });
  };
  const preparer = async () => {
    const lus = await lire(tous.map((j) => j.id)), avant = lus.map((x) => x || 1000);
    const v = variations(avant.slice(0, 2), avant.slice(2), manches, gagneA), date = horloge();
    contenu = annonce(partie, v);
    return tous.map((j, i) => {
      const amis = i < 2 ? teamA : teamB, contre = i < 2 ? teamB : teamA; gains.set(j.id, v[i < 2 ? 0 : 1]);
      return partirDe({
        id: identifiant(), joueur_id: j.id, joueur_pseudo: j.pseudo,
        adversaire_pseudo: `Doublette avec ${amis.find((x) => x.id !== j.id)?.pseudo}, contre ${contre.map((x) => x.pseudo).join(" et ")}`,
        resultat: null, duel_id: null, date,
      }, lus[i]);
    });
  };
  // ⚠️ On n'écrit que si le score est toujours celui qu'on a lu : entre deux essais, le joueur a pu
  // gagner un match sur son téléphone. Dans ce cas, le même gain repart de son nouveau score.
  // `essais` : vrai si une demande est restée sans réponse, donc peut-être passée quand même.
  const passerScore = async (l) => {
    const id = l.joueur_id;
    if (essais.has(id)) {
      const [brut] = await lire([id]);
      if (brut === l.drix_apres && essais.get(id)) return;   // déjà fait : seule la réponse s'était perdue
      if (brut !== bruts.get(id)) partirDe(l, brut);
    }
    essais.set(id, essais.get(id) || false); const brut = bruts.get(id);
    const pris = await demander(`joueurs?id=eq.${id}&drix=${brut == null ? "is.null" : `eq.${brut}`}&select=id`, { method: "PATCH", body: JSON.stringify({ drix: l.drix_apres }) }).catch((e) => { essais.set(id, true); throw e; });
    if (!pris?.length) throw new Error("score changé entre-temps");
  };
  // Le score d'un joueur, puis aussitôt sa ligne, sans attendre les trois autres.
  const unJoueur = async (l) => {
    const id = l.joueur_id;
    if (!scores.has(id)) { await insister(() => passerScore(l)); scores.add(id); auScore(id, l.drix_apres); }
    if (ecrites.has(id)) return;
    // Une demande par ligne : un refus « déjà là » ne parle que d'elle.
    await ajouter("drix_mouvements", l).then(() => ecrites.add(id), (e) => console.error("Historique doublette :", e));
  };
  return async () => {
    lignes ??= await insister(preparer);
    await Promise.allSettled(lignes.map(unJoueur));
    if (scores.size < lignes.length) throw new Error("scores incomplets");
    if (!publiee) await ajouter("wall_posts", { id: carte, joueur_id: auteur.id, joueur_pseudo: auteur.pseudo, joueur_photo: auteur.photo || null, contenu, date: lignes[0].date }).then(() => { publiee = true; }, (e) => console.error("Comptoir doublette :", e));
    // La carte peut raconter la partie à la place des lignes (doublettes.js), et inversement.
    if (!publiee && ecrites.size < lignes.length) throw new Error("partie sans trace");
    return lignes;
  };
};
