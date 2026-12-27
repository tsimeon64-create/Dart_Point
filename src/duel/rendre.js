// ── RENDRE LES DRIX D'UN DUEL À UN JOUEUR : JAMAIS DEUX FOIS ───────────────────
// Fichier PUR, sans React, réseau injecté : node tests/contester.test.mjs
//
// Trois téléphones peuvent rendre les DRIX du même duel au même instant : celui qui conteste, celui qui
// finit d'enregistrer le match (finDuel.js) et l'administrateur. La base n'a pas d'opération groupée : on
// change le score, PUIS on écrit sa trace. Entre les deux, un autre téléphone croirait que rien n'est rendu.
// D'où trois règles :
//   1. On rend le SOLDE du duel (somme de ses lignes, annulations comprises), relu avant CHAQUE essai :
//      une fois la trace écrite il vaut zéro, et personne ne rend plus rien.
//   2. Le score ne change que s'il vaut encore ce qu'on a lu.
//   3. Un score qui a déjà reculé sans sa trace se reconnaît à l'historique du joueur : on écrit alors la
//      trace manquante, sans retoucher au score. Son numéro est le même sur tous les téléphones.
import { sb } from "../base.js";
import { attendre, borner } from "../classement/ecrireDoublette.js";

const VUES = 30;   // lignes d'historique relues pour savoir si un score est passé

export const egal = (colonne, v) => `${colonne}=${v === null || v === undefined ? "is.null" : `eq.${v}`}`;
export const codeDe = (x) => { try { return JSON.parse(x.message).code; } catch { return null; } };
// La base a répondu « non » : rien n'est écrit. Une coupure ou une erreur du serveur, elle, ne dit rien.
export const refus = (x) => x?.status >= 400 && x.status < 500 && x.status !== 408;

// ── La réponse d'un score s'est perdue : est-il passé ? ────────────────────────
// Le score ne suffit pas à le dire : entre-temps, le joueur a pu gagner ou perdre un autre match. Mais
// chaque changement de score laisse sa ligne (avant → après) dans drix_mouvements. `pas` : les lignes
// apparues depuis notre lecture. En remontant depuis le score actuel, une seule histoire tient debout :
// avec notre changement, ou sans lui. Rend true (passé), false (pas passé), null (on ne sait pas).
const remonter = (ici, pas, bon) => (pas.length ? pas.some(([de, a], i) => a === ici && remonter(de, pas.filter((_, k) => k !== i), bon)) : bon(ici));
const remonterPar = (ici, pas, par) => ici === par || pas.some(([de, a], i) => a === ici && remonterPar(de, pas.filter((_, k) => k !== i), par));
export const scorePasse = ({ avant, apres, actuel, pas }) => {
  const depuisAvant = (x) => x === avant, avec = [...pas, [avant, apres]];
  let oui = remonter(actuel, avec, depuisAvant), non = remonter(actuel, pas, depuisAvant);
  // Une ligne plus vieille que notre lecture a pu arriver après elle : l'histoire commence alors plus tôt.
  if (oui === non) { oui = remonter(actuel, avec, () => true); non = remonter(actuel, pas, () => true) && remonterPar(actuel, pas, avant); }
  return oui === non ? null : oui;
};

const pasDe = (m) => [Number(m.drix_avant), Number(m.drix_apres)];
const reculer = (score, solde) => Math.max(0, score - solde);
// Un AUTRE téléphone a-t-il déjà rendu ce solde, sans que sa trace soit arrivée ? On rejoue l'histoire autour
// de la ligne du match (un résultat envoyé en retard porte une vieille date : d'autres lignes ont pu passer
// avant elle). Rend le recul [de, à] s'il a eu lieu, false s'il n'a pas eu lieu, null si l'on ne sait pas.
export const dejaRendu = ({ actuel, solde, ligne, lignes }) => {
  const pas = lignes.filter((m) => m.id !== ligne.id && Number(m.date) >= Number(ligne.date)).map(pasDe), [debut, bout] = pasDe(ligne);
  if (pas.length > 8 || !lignes.some((m) => m.id === ligne.id)) return null;
  const tient = (...recul) => {
    for (let b = 0; b < 1 << pas.length; b++) {
      if (remonter(actuel, [...pas.filter((_, i) => (b >> i) & 1), ...recul], (x) => x === bout) && remonter(debut, pas.filter((_, i) => !((b >> i) & 1)), () => true)) return true;
    }
    return false;
  };
  const sans = tient(), recul = [...new Set([bout, ...pas.map(([, a]) => a)])].map((x) => [x, reculer(x, solde)]).find((r) => tient(r));
  // Un autre match, envoyé en retard avec une vieille date, peut expliquer à lui seul le score : on ne conclut plus.
  if (recul && remonterPar(actuel, lignes.filter((m) => m.id !== ligne.id && m.drix_avant !== m.drix_apres).map(pasDe), bout)) return null;
  return sans === !!recul ? null : recul || false;
};

// Le même numéro sur tous les téléphones, pour la même annulation (ou le même speedrun) : la base refuse la seconde trace.
export const numeroDe = (texte) => {
  const h = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35].map((g) => { let x = g; for (const c of texte) { x = Math.imul(x ^ c.codePointAt(0), 0x5bd1e995); x ^= x >>> 15; } return (x >>> 0).toString(16).padStart(8, "0"); }).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20)}`;
};

// Rend au joueur ce que le duel lui a laissé. `memoire` : où ranger l'essai en cours, pour qu'une réponse
// perdue ne compte pas deux fois au prochain appel ; `noter` la garde sur le téléphone.
// Rend { etat } : "rendu" (par nous), "deja" (par un autre), "rien" (rien à rendre), "absent" (plus de compte).
// `trace: false` : le score est rendu, mais pas encore sa trace. Lève une erreur si rien n'est sûr.
export const rendreA = async (duelId, joueurId, { appel = sb, parQui, memoire: m = {}, noter = () => {}, pause = 700, delai = 12000, horloge = Date.now } = {}) => {
  const demander = (chemin, opts) => borner(appel(chemin, opts), delai);
  const lireDuel = async () => await demander(`drix_mouvements?duel_id=eq.${duelId}&joueur_id=eq.${joueurId}&select=id,date,resultat,variation,drix_avant,drix_apres`) || [];
  const soldeDe = (l) => l.reduce((s, x) => s + Number(x.variation || 0), 0);
  const finir = (r) => { delete m.essai; delete m.retard; noter(); return r; };

  const tracer = async (l) => {
    for (let n = 1; ; n++) {
      try {
        // Si la base refuse qu'on choisisse le numéro, la preuve devient « le solde est déjà à zéro ».
        if (!l.id && !soldeDe(await lireDuel())) return true;
        await demander("drix_mouvements", { method: "POST", prefer: "return=minimal", body: JSON.stringify(l) });
        return true;
      } catch (x) {
        if (x?.status === 409 && codeDe(x) !== "23503") return true;
        if (l.id && ["22P02", "428C9"].includes(codeDe(x))) { delete l.id; continue; }
        if (n >= 3) { console.error("Trace de l'annulation :", x); return false; }
        await attendre(pause * n);
      }
    }
  };

  let pannes = 0, attendu = false;
  const panne = (x) => { if (refus(x) || ++pannes === 3) throw x; };
  for (let tour = 1; tour <= 8; tour++) {
    if (tour > 1) await attendre(pause);
    let j, lignes, duel;
    // ⚠️ Le score d'abord, les lignes ensuite : dans l'autre sens, un remboursement glissé entre les deux
    // passerait inaperçu et serait fait une seconde fois. Puis le score encore : s'il a bougé, une ligne « déjà
    // vue » pourrait être en avance sur lui, et plus aucune reprise ne s'y retrouverait.
    try {
      j = (await demander(`joueurs?id=eq.${joueurId}&select=drix,pseudo,anonymise`))?.[0];
      if (!j || j.anonymise) return finir({ etat: "absent" });
      lignes = await demander(`drix_mouvements?joueur_id=eq.${joueurId}&select=id,date,drix_avant,drix_apres&order=date.desc,id.desc&limit=${VUES}`) || [];
      duel = await lireDuel();
      if (((await demander(`joueurs?id=eq.${joueurId}&select=drix`))?.[0]?.drix ?? null) !== (j.drix ?? null)) continue;
    } catch (x) { panne(x); continue; }

    const solde = soldeDe(duel), traces = duel.filter((x) => x.resultat === "annule"), actuel = j.drix ?? 1000, pseudo = j.pseudo || "?";
    if (!solde) {
      const t = traces.sort((a, b) => Number(b.date) - Number(a.date))[0];
      return finir(t ? { etat: "deja", pseudo, delta: -Number(t.variation || 0), avant: Number(t.drix_avant), apres: Number(t.drix_apres) } : { etat: "rien", pseudo });
    }

    let fait = null, mien = false;
    if (m.essai) {   // une réponse perdue : notre changement est-il passé ?
      const { avant, apres, vues, borne } = m.essai, neuves = lignes.filter((l) => !vues.includes(l.id) && Number(l.date) >= borne);
      const passe = neuves.length === VUES ? null : scorePasse({ avant, apres, actuel, pas: neuves.map(pasDe) });
      if (passe === null) continue;
      if (passe) { fait = [avant, apres]; mien = true; } else delete m.essai;
    }
    if (!fait) {
      const ligne = duel.filter((x) => x.resultat !== "annule").sort((a, b) => Number(b.date) - Number(a.date))[0];
      const autre = ligne ? dejaRendu({ actuel, solde, ligne, lignes }) : null;
      // Rendu par un autre, ou histoire qui ne se lit pas : sa trace est peut-être en route, on relit une fois.
      if (autre !== false && !attendu) { attendu = true; continue; }
      if (autre) fait = autre;
    }
    if (!fait) {
      const apres = reculer(actuel, solde);
      if (apres !== actuel) {
        m.essai = { avant: actuel, apres, vues: lignes.map((l) => l.id), borne: lignes.length === VUES ? Number(lignes[VUES - 1].date) : 0 }; noter();
        let pris;
        try { pris = await demander(`joueurs?id=eq.${joueurId}&${egal("drix", j.drix)}&select=id`, { method: "PATCH", body: JSON.stringify({ drix: apres }) }); }
        catch (x) { if (!refus(x)) m.retard = true; else if (!m.retard) finir(); panne(x); continue; }
        // Le score a bougé entre-temps : on relit tout. Après une réponse perdue, c'était peut-être nous.
        if (!pris?.length) { if (!m.retard) finir(); continue; }
      }
      fait = [actuel, apres]; mien = true;
    }
    const trace = await tracer({ id: numeroDe(`${duelId}|${joueurId}|${traces.length}`), joueur_id: joueurId, joueur_pseudo: pseudo, adversaire_pseudo: `${parQui} (annulation)`,
      variation: -solde, drix_avant: fait[0], drix_apres: fait[1], resultat: "annule", duel_id: duelId, date: horloge() });
    const r = { etat: mien ? "rendu" : "deja", pseudo, delta: solde, avant: fait[0], apres: fait[1], trace };
    return trace ? finir(r) : r;
  }
  throw new Error("score incertain");
};
