// ── L'ÉTAT D'UN MATCH REGARDÉ, REJOUÉ DEPUIS SES VOLÉES ────────────────────────
// Un seul calcul pour le tableau, les stats, les manches et le récit : deux écrans ne peuvent plus
// se contredire (3 busts ici, 2 là). Rien n'est gardé d'un appel à l'autre : une volée corrigée ou
// effacée remet tout à jour. Fichier PUR → node tests/direct.test.mjs
//
// Les VOLÉES font foi tant qu'elles s'enchaînent (chacune dit d'où elle part et où elle arrive).
// La session ne sert que là où elles manquent : son score reste trop haut après un « Retour » du
// scoreur, jusqu'à la volée suivante du même joueur.
import { sortieConseillee } from "./finition.js";

export const SILENCE_MAX = 2 * 3600 * 1000;   // sans nouvelle depuis 2 h, le match n'est plus « en direct »

// null, "" et NaN ne sont pas des zéros.
const lire = (x) => (x === null || x === undefined || x === "" || !Number.isFinite(Number(x)) ? null : Number(x));
const meme = (a, b) => a !== null && a !== undefined && a !== "" && String(a) === String(b);
const dixieme = (x) => Math.round(x * 10) / 10;
const somme = (l, f) => l.reduce((s, x) => s + f(x), 0);
const deux = (f) => [f(0), f(1)];

export const lireDepart = (mode) => { const n = parseInt(mode, 10); return n > 100 ? n : null; };   // « 501 » → 501, « Cricket » → null
// « Bo3 » (au meilleur des 3) → premier à 2 manches.
export const lireFormat = (format) => {
  const n = Number(/^bo\s*(\d+)$/i.exec(String(format ?? "").trim())?.[1]);
  const manches = n > 0 ? Math.floor(n / 2) + 1 : null;
  return { manches, texte: manches === null ? "Format inconnu" : manches === 1 ? "Une seule manche" : `Premier à ${manches} manches` };
};

// « Jouer en ligne » tire le premier lanceur d'après l'id du duel (= celui de la session).
// Recopié de App.jsx (onlineStarterIsChallenger) : les deux doivent rester identiques.
export const premierEnLigne = (id) => parseInt(String(id || "").replace(/[^0-9a-f]/gi, "").slice(0, 8) || "0", 16) % 2;

// ── 1. Les lignes de la base : à ce match, lisibles, une seule fois, dans l'ordre ──
const ordreId = (a, b) => {
  const x = lire(a), y = lire(b);
  if (x !== null && y !== null) return x - y;
  return String(a ?? "") < String(b ?? "") ? -1 : String(a ?? "") > String(b ?? "") ? 1 : 0;
};
const parDate = (a, b) => (a.date - b.date) || ordreId(a.id, b.id);
const parNumero = (a, b) => (a.numero !== null && b.numero !== null && a.numero - b.numero) || parDate(a, b);

const preparer = (session, volees, depart, enLigne) => {
  const illisibles = [false, false];
  let lignes = [];
  for (const v of volees) {
    if (!v || (v.session_id !== undefined && v.session_id !== null && !meme(v.session_id, session.id))) continue;
    const joueur = meme(v.joueur_id, session.joueur1_id) ? 0 : meme(v.joueur_id, session.joueur2_id) ? 1 : null;
    if (joueur === null) continue;
    const score = lire(v.score), reste = lire(v.reste), numero = lire(v.numero_volee);
    if (score === null || score < -1 || score > 180 || (reste ?? 0) + Math.max(0, score) > depart + (enLigne ? 180 : 0)) { illisibles[joueur] = true; continue; }
    lignes.push({ id: v.id ?? `${joueur}-${numero ?? v.date}`, joueur, numero, score, reste, date: lire(v.date) ?? Infinity });
  }
  // Même id, puis même numéro du même joueur : c'est la même volée, on garde la plus récente.
  // Deux busts de suite ont deux numéros : ils restent deux.
  for (const cle of [(l) => String(l.id), (l) => (l.numero === null ? `id${l.id}` : `${l.joueur}/${l.numero}`)]) {
    const vues = new Map();
    for (const l of lignes) { const c = cle(l), avant = vues.get(c); if (!avant || l.date >= avant.date) vues.set(c, l); }
    lignes = [...vues.values()];
  }
  // En ligne le numéro est commun aux deux téléphones, dont les horloges diffèrent. Au scoreur il
  // est propre à chaque joueur : on suit l'ordre de chacun, et la date pour les intercaler.
  if (enLigne) return { lignes: lignes.sort(parNumero), illisibles };
  const [a, b] = deux((i) => lignes.filter((l) => l.joueur === i).sort(parNumero));
  const ordre = [];
  while (a.length || b.length) ordre.push((!b.length || (a.length && parDate(a[0], b[0]) <= 0) ? a : b).shift());
  return { lignes: ordre, illisibles };
};

// ── 2. Une ligne → une volée ─────────────────────────────────────────────────────
// Deux écritures en base. Scoreur : bust = -1, fin = reste 0. En ligne : bust = score tapé et reste
// inchangé, fin = `reste` porte le NOMBRE DE FLÉCHETTES (1 à 3). `attendu` = son reste avant la volée.
const bust = (avant, score) => ({ avant, reste: avant, marque: 0, score, bust: true, finition: false, flechettes: null });
const fin = (avant, flechettes) => ({ avant, reste: 0, marque: avant, score: avant, bust: false, finition: true, flechettes });
const normale = (avant, score) => ({ avant, reste: avant - score, marque: score, score, bust: false, finition: false, flechettes: null });
const interpreter = ({ score, reste }, attendu, mancheFinie, depart, enLigne) => {
  if (score === -1) return bust(reste ?? attendu, null);   // le total tapé n'est pas enregistré
  if (reste === null) return score > attendu || score === attendu - 1 ? bust(attendu, score) : score === attendu ? fin(attendu, null) : normale(attendu, score);
  if (score > 0) {
    if (reste === 0) return fin(score, null);
    if (reste === 1 || (score === attendu && reste <= 3)) return fin(score, reste);
    if (reste === attendu && score >= attendu - 1) return bust(attendu, score);
    if (enLigne && reste + score !== attendu) {
      // Une volée manque juste avant : on s'appuie sur la suite, sinon sur ce qui est possible.
      if (reste <= 3 && mancheFinie) return fin(score, reste);
      if (reste + score > attendu && reste + score !== depart && reste < attendu && score >= reste - 1) return bust(reste, score);
    }
  }
  return normale(reste + score, score);
};

// ── 3. Le rejeu, manche par manche ───────────────────────────────────────────────
// `ecrit` = score de la session : ne sert qu'à lire la toute dernière volée quand celle d'avant
// manque, et à savoir si le bot vient de gagner une manche.
const rejouer = (lignes, depart, aGagner, enLigne, ecrit, bot, premier) => {
  const manches = [], gagnees = [0, 0], trous = [false, false];
  let cur = null, restes = [depart, depart];
  const ouvrir = (saut = false) => { cur = { volees: [], gagnant: null, terminee: false, saut, restes: null }; manches.push(cur); restes = [depart, depart]; };
  const fermer = (gagnant) => { cur.gagnant = gagnant; cur.terminee = true; cur.restes = restes; cur = null; restes = [depart, depart]; };
  lignes.forEach((ligne, n) => {
    const p = ligne.joueur, suivante = lignes[n + 1];
    const lue = () => interpreter(ligne, restes[p], suivante ? suivante.reste + suivante.score === depart : ecrit[p] > gagnees[p], depart, enLigne);
    let v = lue();
    if (!cur && manches.length) {
      const m = manches[manches.length - 1], f = m.volees[m.volees.length - 1];
      if (f.finition && f.joueur === p && v.avant === f.resteAvant) {
        // Il repart du reste d'AVANT sa fermeture : elle a été annulée au scoreur, la manche continue.
        m.volees.pop(); gagnees[p]--; m.terminee = false; m.gagnant = null; restes = m.restes; restes[p] = f.resteAvant; cur = m; v = lue();
      } else if (aGagner && Math.max(...gagnees) >= aGagner) return;   // match déjà gagné
    }
    if (!cur) ouvrir();
    let trou = false;
    if (v.avant !== restes[p]) {
      // Il repart d'un reste où il est déjà passé : les volées d'après ont été annulées mais sont
      // restées en base. Du départ, c'est une nouvelle manche, sauf si seule sa 1re volée est en cause
      // et que le bot n'a pas gagné une manche de plus que celles déjà vues.
      const siennes = cur.volees.filter((x) => x.joueur === p);
      const k = cur.volees.findIndex((x) => x.joueur === p && x.marque > 0 && x.resteAvant === v.avant);
      const auBot = bot !== null && ecrit[bot] > manches.filter((m) => m.terminee && m.gagnant === null).length;
      if (k >= 0 && (v.avant !== depart || (siennes[siennes.length - 1] === cur.volees[k] && !auBot))) {
        cur.volees = cur.volees.filter((x, i) => i < k || x.joueur !== p);
      } else {
        trou = v.avant !== depart;   // il manque au moins une volée avant celle-ci
        if (v.avant > restes[p]) { fermer(null); ouvrir(trou); }   // le reste remonte : la volée qui a fini la manche manque
        if (trou) trous[p] = true;
      }
    }
    // Deux volées de suite du même joueur : il en manque une de l'autre, entre les deux.
    const veille = cur.volees[cur.volees.length - 1];
    if (bot === null && veille && veille.joueur === p) trous[1 - p] = true;
    cur.volees.push({ id: ligne.id, joueur: p, date: ligne.date === Infinity ? null : ligne.date, trou, score: v.score, marque: v.marque, resteAvant: v.avant, reste: v.reste, bust: v.bust, finition: v.finition, flechettes: v.flechettes });
    // La manche s'ouvre sur l'autre joueur que celui qui devait lancer : sa 1re volée n'est pas là.
    const attendu = cur.volees.length > 1 || bot !== null ? null : premier !== null ? (premier + manches.length - 1) % 2 : prochainLanceur(manches.slice(0, -1), depart);
    if (attendu === 1 - p) { cur.absent = attendu; trous[attendu] = true; }
    restes[p] = v.reste;
    if (v.finition) { gagnees[p]++; fermer(p); }
  });
  return { manches, gagnees, trous, ouverte: () => cur, restes: () => restes, fermer: (g) => { gagnees[g]++; fermer(g); } };
};

// Qui commence la prochaine manche au scoreur ? L'alternance, à partir d'une manche dont on a vu le début.
const prochainLanceur = (manches, depart) => {
  for (let k = manches.length - 1; k >= 0; k--) {
    const vs = manches[k].volees, autre = vs.find((x) => x.joueur !== vs[0].joueur);
    if (vs[0].resteAvant === depart && (!autre || autre.resteAvant === depart)) return (vs[0].joueur + manches.length - k) % 2;
    if (manches[k].saut) return null;
  }
  return null;
};

// ── 4. Le résultat écrit ailleurs : le duel, ou la rencontre de tournoi ──────────
const resultatEcrit = (session, duel, rencontre) => {
  for (const [r, a, b, sa, sb] of [[duel, "challenger_id", "defie_id", "score_manches_challenger", "score_manches_defie"], [rencontre, "joueur1_id", "joueur2_id", "score1", "score2"]]) {
    if (!r) continue;
    const droit = meme(r[a], session.joueur1_id) && meme(r[b], session.joueur2_id);
    if (!droit && !(meme(r[a], session.joueur2_id) && meme(r[b], session.joueur1_id))) continue;   // pas ces deux joueurs
    const score = droit ? [lire(r[sa]), lire(r[sb])] : [lire(r[sb]), lire(r[sa])];
    const connu = score[0] !== null && score[1] !== null && score[0] + score[1] > 0 ? score : null;   // 0–0 : jamais rempli (abandon)
    const gagnant = meme(r.gagnant_id, session.joueur1_id) ? 0 : meme(r.gagnant_id, session.joueur2_id) ? 1 : null;
    const statut = String(r.statut || "");
    if (statut.startsWith("annule")) return { gagnant: null, score: connu, raison: "annulation" };
    if (gagnant !== null && ["termine", "conteste", "abandonne"].includes(statut)) return { gagnant, score: connu, raison: statut === "abandonne" ? "abandon" : "victoire" };
    if (statut === "termine" && connu && connu[0] === connu[1]) return { gagnant: null, score: connu, raison: "egalite" };
  }
  return null;
};

// ── 5. Les stats d'un joueur ─────────────────────────────────────────────────────
// Fléchettes réellement lancées. Les volées ne le disent pas toujours (fin en 1 ou 2) : on part du
// compteur du scoreur, recalé quand la session et les volées ont une volée d'écart.
const flechettesLancees = (vs, st, enLigne) => {
  const max = 3 * vs.length, total = lire(st.flech), jouees = lire(st.volees);
  if (enLigne) return max - somme(vs, (v) => 3 - (v.flechettes ?? 3));
  if (total === null || jouees === null) return max;
  const min = max - 2 * vs.filter((v) => v.marque === 0 || v.finition).length;   // une volée normale fait 3 fléchettes
  const busts = vs.filter((v) => v.bust).length;   // le compteur de busts ne redescend jamais : il ne compte que s'il est en retard
  let f = total + 3 * (vs.length - busts - jouees + Math.max(0, busts - (lire(st.busts) ?? 0)));
  if (f > max) f -= 3 * Math.ceil((f - max) / 3);
  if (f < min) f += 3 * Math.ceil((min - f) / 3);
  return Math.min(max, f);
};
// Seuils CUMULATIFS : un 180 compte aussi dans 140+, 100+ et 60+.
// `tentees` = volées commencées sur un reste finissable (comme le « checkout » du bilan), pas des doubles tentés.
const compter = (vs, flechettes, manches, i) => {
  const max = (l) => (l.length ? Math.max(...l.map((v) => v.marque)) : null), fins = vs.filter((v) => v.finition), auMoins = (n) => vs.filter((v) => v.marque >= n).length;
  let p9 = 0, f9 = 0;
  for (const m of manches) {
    const trois = m.volees.filter((v) => v.joueur === i).slice(0, 3), f = trois.find((v) => v.finition);
    const lancees = 3 * trois.length - (f ? 3 - (f.flechettes ?? NaN) : 0);
    if (Number.isFinite(lancees)) { p9 += somme(trois, (v) => v.marque); f9 += lancees; }
  }
  const points = somme(vs, (v) => v.marque);
  return { volees: vs.length, points, moyenne: flechettes > 0 ? dixieme((points / flechettes) * 3) : null, first9: f9 > 0 ? dixieme((p9 / f9) * 3) : null,
    busts: vs.filter((v) => v.bust).length, s180: auMoins(180), s140: auMoins(140), s100: auMoins(100), s60: auMoins(60), meilleure: max(vs),
    finitions: { reussies: fins.length, tentees: vs.filter((v) => sortieConseillee(v.resteAvant)).length, meilleure: max(fins) }, complet: true };
};
// Aucun chiffre à montrer : Cricket (ni reste ni volées en direct), ou joueur pas revu depuis une coupure.
const SANS_STATS = { volees: null, points: null, moyenne: null, first9: null, busts: null, s180: null, s140: null, s100: null, s60: null, meilleure: null,
  finitions: { reussies: null, tentees: null, meilleure: null }, complet: false };

// Des volées manquent (toutes, pour un bot) : on garde ce que le scoreur a compté, le reste est inconnu.
const estimer = (vs, st, jouees, gagnees, bot, reprise) => {
  if (reprise && !bot && !vs.length && !jouees) return SANS_STATS;   // il n'a pas rejoué depuis la coupure : ses zéros n'en sont pas
  const plus = (a, b) => (a === null ? b || null : Math.max(a, b)), fins = vs.filter((v) => v.finition).map((v) => v.marque);
  const vues = Math.max(0, ...fins), finMax = lire(st.max_finish) ?? 0, points = somme(vs, (v) => v.marque);
  const moyenne = lire(st.moy) !== null ? lire(st.moy) : vs.length ? dixieme(points / vs.length) : null, volees = plus(jouees, vs.length);
  return { volees, points: plus(lire(st.total_pts), points), moyenne: volees > 0 ? moyenne : null, first9: null,
    busts: reprise && !st.reprise && !bot ? null : plus(lire(st.busts), vs.filter((v) => v.bust).length),   // anciennes reprises : compteur reparti de zéro
    s180: plus(lire(st.nb180), vs.filter((v) => v.marque === 180).length), s140: null, s100: null, s60: null, meilleure: null,
    finitions: { reussies: gagnees, tentees: null, meilleure: gagnees > 0 && fins.length >= gagnees ? vues : finMax > (bot ? 0 : vues) ? finMax : null }, complet: false };
};

// Fléchettes lancées par un joueur dans UNE manche, ou null si le compte exact est inconnu.
const flechettesManche = (m, i, vs, lancees, exact, detail, enLigne) => {
  const ici = m.volees.filter((v) => v.joueur === i);
  if (!ici.length || ici.some((v) => v.trou)) return null;
  const connues = lire(detail?.[m.gagnant === i ? "winner_flech" : "loser_flech"]);
  if (connues > 0) return connues;
  let f = 3 * ici.length - somme(ici, (v) => 3 - (v.flechettes ?? 3));
  // Peut faire moins de 3 fléchettes : une fin, mais aussi un zéro ou un bust au scoreur (il demande combien).
  const courte = (v) => v.flechettes === null && (v.finition || (v.marque === 0 && !enLigne));
  if (ici.some(courte)) {
    const economie = 3 * vs.length - lancees;
    if (!exact || (economie > 0 && vs.some((v) => courte(v) && !ici.includes(v)))) return null;   // dans quelle manche ? on ne sait pas
    f -= economie;
  }
  return f;
};

// ── L'ÉTAT ───────────────────────────────────────────────────────────────────────
// volees = null : pas lues (liste des directs, seule la session parle) ; [] : lues, il n'y en a pas.
export const etatDuMatch = ({ session, volees = null, duel = null, rencontre = null, maintenant = null } = {}) => {
  if (!session) return null;
  const depart = lireDepart(session.mode), format = lireFormat(session.format), n = format.manches;
  const cote = lire(session.bot_side), bot = cote === 1 ? 0 : cote === 2 ? 1 : null;
  const enLigne = session.en_ligne === true || meme(duel?.id, session.id) || (volees || []).some((v) => lire(v?.numero_volee) === 0);
  const st = [session.stats_j1 || {}, session.stats_j2 || {}], ecrit = deux((i) => lire(session[`score${i + 1}`]) ?? 0);
  // Volées comptées par le scoreur. En ligne `volees` contient déjà les busts, au scoreur non.
  const jouees = deux((i) => (lire(st[i].volees) === null ? null : lire(st[i].volees) + (enLigne ? 0 : lire(st[i].busts) ?? 0)));

  const { lignes, illisibles } = preparer(session, depart === null ? [] : volees || [], depart, enLigne);
  const jeu = rejouer(lignes, depart, n, enLigne, ecrit, bot, enLigne ? premierEnLigne(session.id) : null), { manches, gagnees } = jeu;
  const siennes = deux((i) => manches.flatMap((m) => m.volees.filter((v) => v.joueur === i)));

  // Manches fermées sans volée de fin : le score de la session dit à qui elles sont. Contre un bot,
  // c'est lui : ses volées ne sont jamais enregistrées.
  const orphelines = manches.filter((m) => m.terminee && m.gagnant === null), manque = deux((i) => ecrit[i] - gagnees[i]);
  const pourBot = bot !== null && (manque[bot] >= orphelines.length || manque[1 - bot] <= 0);
  const seul = pourBot ? bot : manque[0] > 0 && manque[1] <= 0 ? 0 : manque[1] > 0 && manque[0] <= 0 ? 1 : null;
  orphelines.forEach((m) => { m.gagnant = seul; if (seul !== null) gagnees[seul]++; });
  // Le bot vient de finir la manche en cours : seul son score le dit. Mais si la dernière volée de
  // l'humain dans CETTE manche a disparu, il a fait « Retour » : celle du bot, jouée juste après, est annulée aussi.
  const annulee = bot !== null && lignes.length > 0 && !jeu.trous[1 - bot] && !illisibles[1 - bot] && (lire(st[1 - bot].reste) ?? Infinity) <= jeu.restes()[1 - bot]
    && (lire(st[1 - bot].volees) ?? 0) > siennes[1 - bot].filter((v) => !v.bust).length;
  if (bot !== null && jeu.ouverte() && ecrit[bot] > gagnees[bot] && !annulee) jeu.fermer(bot);

  // La session et les volées en sont-elles au même point pour ce joueur ? Alors ses compteurs sont à
  // jour. (En ligne, son reste est déjà revenu au départ quand il vient de fermer.)
  const enPhase = deux((i) => {
    const d = siennes[i][siennes[i].length - 1], lu = lire(st[i].reste);
    return !!d && (lu === d.reste || (enLigne && d.finition && lu === depart));
  });
  // « Complet » = aucune de ses volées ne manque. Un compteur en avance alors qu'ils sont en phase :
  // partie reprise après une coupure (nouvelle session, le début du match n'y est pas).
  const coupee = st.some((x) => x.reprise === true);   // le scoreur le dit lui-même
  const vierge = !coupee && !lignes.length && !illisibles[0] && !illisibles[1] && !ecrit[0] && !ecrit[1] && somme([0, 1], (i) => (i === bot ? 0 : jouees[i] ?? 0)) <= (volees ? 2 : 0);   // les deux premières ont pu être annulées
  const complet = deux((i) => i !== bot && depart !== null && !jeu.trous[i] && !illisibles[i] && (lignes.length > 0 || vierge)
    && !orphelines.some((m) => m.gagnant === null || m.gagnant === i)
    && (lire(st[i].volees) ?? 0) - siennes[i].filter((v) => enLigne || !v.bust).length < (enPhase[i] ? 2 : 5));
  // Partie reprise (1re ligne d'un joueur en pleine manche, ou compteur loin devant ses volées) : il
  // manque le début du match des DEUX, même si l'autre n'a encore rien qui le trahisse.
  const reprise = coupee || [0, 1].some((i) => i !== bot && (siennes[i][0]?.trou || (enPhase[i] && (lire(st[i].volees) ?? 0) - siennes[i].filter((v) => enLigne || !v.bust).length > 1)));
  if (reprise) complet.fill(false);
  let partiel = complet.some((c, i) => !c && i !== bot);

  // Un vainqueur doit être PROUVÉ : `termine` est aussi écrit quand on ferme l'appli en plein match.
  const officiel = resultatEcrit(session, duel, rencontre);
  // Le score de la session reste trop haut après un « Retour » : il ne sert qu'à prouver la victoire
  // (dernière volée pas arrivée), à compter les manches du bot, ou quand des volées manquent.
  // Si l'humain vient de fermer la sienne, celles du bot se lisent dans ses volées à lui.
  const botVu = bot !== null && !partiel && manches.length > 0 && manches[manches.length - 1].gagnant === 1 - bot;
  // Sa dernière volée fermait la manche, dit la session, et elle n'y est plus : annulée, son score est en trop.
  const enTrop = (i) => (!enLigne && ecrit[i] < n && lire(st[i].reste) === 0 && jeu.ouverte()?.volees.some((v) => v.joueur === i) ? 1 : 0);
  const score = officiel?.score ?? deux((i) => (partiel || (i === bot && !botVu && !annulee) || (n && ecrit[i] >= n) ? Math.max(gagnees[i], ecrit[i] - enTrop(i)) : gagnees[i]));
  const prouve = n !== null && Math.max(...score) >= n && score[0] !== score[1];
  const resultat = prouve && !["victoire", "annulation"].includes(officiel?.raison) ? { gagnant: score[0] > score[1] ? 0 : 1, score, raison: "victoire" } : officiel && { ...officiel, score };
  const vainqueur = resultat?.raison === "victoire" ? resultat.gagnant : null;

  const dates = [lire(session.debut), ...lignes.map((l) => (l.date === Infinity ? null : l.date))].filter((d) => d !== null);
  const derniereActivite = dates.length ? Math.min(Math.max(...dates), maintenant ?? Infinity) : null;
  const muet = volees !== null && maintenant !== null && derniereActivite !== null && maintenant - derniereActivite > SILENCE_MAX;
  const etape = resultat ? "fini" : muet || ["termine", "abandonne"].includes(session.statut) ? "interrompu" : vierge && depart !== null && !(bot !== null && jouees[bot] > 0) ? "attente" : "en_cours";
  const joue = etape === "en_cours" || etape === "attente";

  // La volée gagnante n'est pas arrivée, mais le vainqueur est prouvé : sa manche est finie.
  if (vainqueur !== null && jeu.ouverte() && (partiel ? lire(st[vainqueur].reste) === 0 : score[vainqueur] === gagnees[vainqueur] + 1 && score[1 - vainqueur] === gagnees[1 - vainqueur])) {
    jeu.fermer(vainqueur);
    complet[vainqueur] = false;
  }
  const ouverte = jeu.ouverte(), fermees = manches.filter((m) => m.terminee).length, total = score[0] + score[1];
  if (total > fermees) { complet.fill(false); partiel = true; }   // des manches entières ont été jouées dans une autre session

  // Les manches d'avant une reprise comptent dans les numéros, même sans leurs volées.
  const decalage = partiel ? Math.max(0, total - fermees) : 0;
  const numero = Math.min(etape === "fini" ? Math.max(1, total) : total + 1, n ? 2 * n - 1 : Infinity);
  const decisive = n > 1 && (etape === "fini" ? Math.min(...score) === n - 1 : score[0] === n - 1 && score[1] === n - 1);

  const derniereManche = manches[manches.length - 1] || null;
  const restes = deux((i) => {
    const lu = lire(st[i].reste);
    if (depart === null) return null;
    if (vierge && i !== bot) return depart;
    if (vainqueur === i) return 0;
    if (i !== bot && lignes.length) {
      if (vainqueur !== null && !ouverte) return partiel ? lu ?? derniereManche.restes[i] : derniereManche.restes[i];
      // Ses dernières volées manquent (l'autre a joué deux fois de suite, ou la manche était déjà
      // commencée quand la session s'est ouverte) : le reste de la session, sinon on ne sait pas.
      const vu = jeu.restes()[i], vs = ouverte?.volees || [], miennes = vs.filter((v) => v.joueur === i), apres = vs.slice(vs.lastIndexOf(miennes[miennes.length - 1]) + 1);
      if (apres.length > 1 || (apres.length === 1 && !miennes.length && (apres[0].trou || ouverte.absent === i || (coupee && manches.length === 1)))) return jouees[i] > 0 && lu > 0 && lu <= vu && (ouverte.absent !== i || lu >= depart - 180) ? lu : null;
      return vu;
    }
    if (!joue || lu === null) return lu;
    if (i === bot && annulee) return null;   // sa dernière volée est annulée : on ne sait plus où il en est, jusqu'à la suivante
    // Le reste écrit dans la session peut dater de la manche d'avant : 0 pour qui l'a gagnée, ou
    // trop bas pour les volées qu'il a pu jouer dans celle-ci.
    const autre = lire(st[1 - i].reste), marques = depart - lu, enFace = depart - autre;
    const tours = i === bot && lignes.length ? (ouverte ? ouverte.volees.length : 0) + 1 : autre === 0 || (autre === depart && total > 0) ? 1 : Infinity;
    // Score seul (liste) : l'autre n'a peut-être lancé qu'une fois dans cette manche, et lui serait déjà
    // très loin devant. C'est le plus souvent son reste de la manche d'avant : on ne l'affiche pas.
    if (lu > 0 && !lignes.length && total > 0 && autre > 0 && enFace > 0 && enFace <= 180 && marques > Math.max(180, 3 * enFace)) return null;
    return lu === 0 || lu < depart - 180 * tours ? depart : lu;
  });

  const auTour = !joue || depart === null || bot !== null ? null
    : ouverte ? 1 - ouverte.volees[ouverte.volees.length - 1].joueur
      : enLigne && (lignes.length || vierge) ? (premierEnLigne(session.id) + numero - 1) % 2
        : prochainLanceur(manches, depart);

  const lancees = deux((i) => flechettesLancees(siennes[i], st[i], enLigne));
  const exact = deux((i) => complet[i] && lire(st[i].flech) === lancees[i] && lire(st[i].volees) === siennes[i].filter((v) => !v.bust).length);
  // Après le match, le duel garde les fléchettes exactes de chaque manche, rangées par pseudo.
  const noms = [session.joueur1_pseudo, session.joueur2_pseudo], md = duel?.manches_detail ?? rencontre?.manches_detail;
  const detail = Array.isArray(md) && noms[0] !== noms[1] && md.length === manches.length && manches.every((m, k) => m.gagnant !== null && md[k]?.winner === noms[m.gagnant]) ? md : [];

  const sortie = manches.map((m, k) => {
    const rang = [0, 0], num = decalage + k + 1, flechettes = deux((i) => flechettesManche(m, i, siennes[i], lancees[i], exact[i], detail[k], enLigne));
    return { numero: num, gagnant: m.gagnant, terminee: m.terminee, finition: m.volees.find((v) => v.finition)?.marque ?? null,
      flechettes, moyennes: deux((i) => (flechettes[i] === null ? null : dixieme((somme(m.volees.filter((v) => v.joueur === i), (v) => v.marque) / flechettes[i]) * 3))),
      volees: m.volees.map((v) => ({ id: v.id, joueur: v.joueur, manche: num, numero: ++rang[v.joueur], score: v.score, marque: v.marque, resteAvant: v.resteAvant, reste: v.reste,
        bust: v.bust, finition: v.finition, flechettes: v.flechettes, detail: null, date: v.date })) };
  });
  const toutes = sortie.flatMap((m) => m.volees), route = auTour === null ? null : sortieConseillee(restes[auTour]);

  return {
    id: session.id, mode: String(session.mode ?? ""), depart, enLigne, format, bot, partiel, etape, resultat, auTour, derniereActivite,
    joueurs: deux((i) => ({
      id: session[`joueur${i + 1}_id`] ?? null, pseudo: noms[i] || (i === bot ? "Bot" : `Joueur ${i + 1}`),
      drix: enLigne || rencontre ? null : lire(session[`joueur${i + 1}_drix`]),   // 1000 y est écrit par défaut : ce n'est pas son vrai DRIX
      manches: score[i], reste: restes[i], resteConnu: restes[i] !== null, peutFinir: joue && !!sortieConseillee(restes[i]),
      stats: depart === null ? SANS_STATS : complet[i] ? compter(siennes[i], lancees[i], manches, i) : estimer(siennes[i], st[i], jouees[i], score[i], i === bot, reprise),
    })),
    manche: { numero, decisive, texte: n === 1 ? "Une seule manche" : decisive ? "Manche décisive" : `Manche ${numero}` },
    derniere: toutes[toutes.length - 1] || null, volees: toutes, manches: sortie,
    chances: route ? { joueur: auTour, reste: restes[auTour], sortie: route, match: n !== null && score[auTour] === n - 1 } : null,
  };
};
