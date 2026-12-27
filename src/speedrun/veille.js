// ── LE BONUS DU VAINQUEUR, VERSÉ UNE FOIS LE DÉFI FERMÉ ────────────────────────
// Appelées par App.jsx au démarrage et à 0 h 01. Sorties telles quelles des deux anciens écrans : c'est
// Supabase qui distribue (src/vainqueursSpeedrun.js) ; la suite ne sert que si sa fonction n'existe pas.
import { SB_KEY, SB_URL, sb as demander } from "../base.js";
import { jourFinish, jourScoreur } from "../refonte/defisJour.js";
import { distribuerVainqueursServeur } from "../vainqueursSpeedrun.js";

// Une demande ratée rend null : ces deux fonctions ne doivent jamais bloquer l'ouverture de l'appli.
const sb = (chemin, options) => demander(chemin, options).catch(() => null);

const getToday = () => jourFinish();
const getYesterday = () => jourFinish(new Date(Date.now() - 86400000));
const todayLocal = () => jourScoreur();
const yesterdayLocal = () => { const d = new Date(); d.setDate(d.getDate() - 1); return jourScoreur(d); };
const dixieme = (ms) => { const t = Math.floor(ms / 100), s = Math.floor(t / 10) % 60, m = Math.floor(t / 600); return m > 0 ? `${m}:${String(s).padStart(2, "0")}.${t % 10}` : `${s}.${t % 10}s`; };

export const checkYesterdayReward = async (joueur, onWin) => {
  const lastCheck = localStorage.getItem("dp_chrono_last_check");
  const today = getToday();
  if (lastCheck === today) return;

  // v155 : tout se fait dans Supabase, d'un seul bloc (src/vainqueursSpeedrun.js). La garde du
  // jour n'est posée qu'APRÈS un appel réussi : un échec passager sera retenté.
  const serveur = await distribuerVainqueursServeur("finish", SB_URL, SB_KEY);
  if (serveur.ok) {
    localStorage.setItem("dp_chrono_last_check", today);
    const gagnants = serveur.res?.gagnants || (serveur.res?.finish ? [serveur.res.finish] : []);
    const w = joueur?.id ? gagnants.find((g) => g?.joueur_id === joueur.id) : null;
    if (w) onWin({ pseudo: w.pseudo, drix: 5 });
    return;
  }
  if (!serveur.absente) return;
  // Fonction pas encore installée (SQL pas lancé) : ancienne méthode, inchangée. On relit la
  // garde : un autre appel du même téléphone a pu recevoir la même réponse en même temps.
  if (localStorage.getItem("dp_chrono_last_check") === today) return;
  localStorage.setItem("dp_chrono_last_check", today);

  const yesterday = getYesterday();
  // CLAIM ATOMIQUE de toute la journée : un seul PATCH flippe rewarded false→true pour
  // tous les scores TERMINÉS d'hier (temps>0, exclut les abandons) et nous renvoie les
  // lignes réellement verrouillées (return=representation). Si vide → un autre client a
  // déjà distribué → on s'arrête. Le vainqueur = meilleur temps PARMI ces lignes : un
  // double crédit devient impossible, même avec deux navigateurs ouverts en parallèle.
  const claimed = await sb(
    `chrono_finish_scores?date_jour=eq.${yesterday}&rewarded=eq.false&statut=eq.termine&temps_ms=gt.0`,
    { method: "PATCH", body: JSON.stringify({ rewarded: true }), prefer: "return=representation" }
  );
  if (!Array.isArray(claimed) || claimed.length === 0) return;
  const winner = claimed.reduce((best, s) => (best == null || s.temps_ms < best.temps_ms ? s : best), null);
  if (!winner) return;

  // Récupérer le DRIX actuel du vainqueur
  const jArr = await sb(`joueurs?id=eq.${winner.joueur_id}&select=id,drix`);
  if (!jArr || jArr.length === 0) return;
  const j = jArr[0];
  const newDrix = (j.drix || 1000) + 5;

  await sb(`joueurs?id=eq.${j.id}`, {
    method: "PATCH",
    body: JSON.stringify({ drix: newDrix }),
    prefer: "return=minimal",
  });
  await sb("drix_mouvements", {
    method: "POST",
    body: JSON.stringify({
      joueur_id:        j.id,
      joueur_pseudo:    winner.joueur_pseudo,
      adversaire_pseudo:"⏱ Finish Speedrun — 🥇 Vainqueur du jour",
      variation:        5,
      drix_avant:       j.drix || 1000,
      drix_apres:       newDrix,
      resultat:         "victoire",
      date:             Date.now(),
    }),
  });

  // Post Comptoir — félicitation vainqueur
  const jInfo = await sb(`joueurs?id=eq.${winner.joueur_id}&select=id,photo`);
  const photo = jInfo?.[0]?.photo || null;
  const [yd, mm, dd] = yesterday.split("-");
  await sb("wall_posts", {
    method: "POST",
    body: JSON.stringify({
      joueur_id:     winner.joueur_id,
      joueur_pseudo: winner.joueur_pseudo,
      joueur_photo:  photo,
      contenu:       `🏆 Finish Speedrun — Vainqueur du ${dd}/${mm}/${yd}\n👑 ${winner.joueur_pseudo} remporte le défi du jour en ${dixieme(winner.temps_ms)} !\n🥇 +5 DRIX`,
      date:          Date.now(),
    }),
  }).catch(() => {});

  // Notifier si c'est le joueur courant
  if (joueur?.id === winner.joueur_id) {
    onWin({ pseudo: winner.joueur_pseudo, drix: 5 });
  }
};

export const checkYesterdayScoreurReward = async (joueur, onWin) => {
  // Garde anti-rejouée : une seule distribution par jour (peu importe qui ouvre l'app).
  const today = todayLocal();
  if (localStorage.getItem("dp_scoreur_last_check") === today) return null;

  // v155 : tout se fait dans Supabase, d'un seul bloc (src/vainqueursSpeedrun.js). La garde du
  // jour n'est posée qu'APRÈS un appel réussi : un échec passager sera retenté.
  const serveur = await distribuerVainqueursServeur("scoreur", SB_URL, SB_KEY);
  if (serveur.ok) {
    localStorage.setItem("dp_scoreur_last_check", today);
    const gagnants = serveur.res?.gagnants || (serveur.res?.scoreur ? [serveur.res.scoreur] : []);
    const w = joueur?.id ? gagnants.find((g) => g?.joueur_id === joueur.id) : null;
    if (w) {
      if (onWin) onWin({ pseudo: w.pseudo, drix: 5 });
      return { drix: 5, label: "🥇 Vainqueur du jour" };
    }
    return null;
  }
  if (!serveur.absente) return null;
  // Fonction pas encore installée (SQL pas lancé) : ancienne méthode, inchangée. On relit la
  // garde : un autre appel du même téléphone a pu recevoir la même réponse en même temps.
  if (localStorage.getItem("dp_scoreur_last_check") === today) return null;
  localStorage.setItem("dp_scoreur_last_check", today);

  const yest = yesterdayLocal();
  // CLAIM ATOMIQUE de toute la journée d'hier (runs terminés, temps>0) : un seul PATCH flippe
  // rewarded false→true et renvoie les lignes verrouillées. Vide → déjà distribué → stop.
  // Vainqueur = meilleur temps PARMI ces lignes → double crédit impossible (même multi-onglets).
  const claimed = await sb(
    `chrono_scoreur_scores?date_jour=eq.${yest}&rewarded=eq.false&statut=eq.termine&temps_ms=gt.0`,
    { method: "PATCH", prefer: "return=representation", body: JSON.stringify({ rewarded: true }) }
  );
  if (!Array.isArray(claimed) || claimed.length === 0) return null;
  const winner = claimed.reduce((best, s) => (best == null || s.temps_ms < best.temps_ms ? s : best), null);
  if (!winner) return null;

  // +5 DRIX au vainqueur (la participation +5 a déjà été versée en fin de partie).
  const jArr = await sb(`joueurs?id=eq.${winner.joueur_id}&select=id,drix,photo`);
  const j = jArr?.[0];
  if (!j) return null;
  const newDrix = (j.drix || 1000) + 5;
  await sb(`joueurs?id=eq.${j.id}`, { method: "PATCH", prefer: "return=minimal", body: JSON.stringify({ drix: newDrix }) });
  await sb("drix_mouvements", { method: "POST", prefer: "return=minimal", body: JSON.stringify({
    joueur_id: j.id, joueur_pseudo: winner.joueur_pseudo,
    adversaire_pseudo: "⏱ Scoreur Speedrun — 🥇 Vainqueur du jour",
    variation: 5, drix_avant: j.drix || 1000, drix_apres: newDrix,
    resultat: "victoire", date: Date.now(),
  }) });

  // Post Comptoir — félicitation vainqueur (format spécial __CHRONO_SCOREUR__)
  const dateFr = yest.split("-").reverse().join("/");
  const payload = { type: "chrono_scoreur_vainqueur", temps_ms: winner.temps_ms, drix: 5, date_jour: yest };
  const contenu = `__CHRONO_SCOREUR__|${JSON.stringify(payload)}\n\n` +
    `🏆 Scoreur Speedrun — Vainqueur du ${dateFr}\n` +
    `👑 ${winner.joueur_pseudo} remporte le défi en ${dixieme(winner.temps_ms)} !\n` +
    `🥇 +5 DRIX`;
  sb("wall_posts", { method: "POST", prefer: "return=minimal", body: JSON.stringify({
    joueur_id: winner.joueur_id, joueur_pseudo: winner.joueur_pseudo, joueur_photo: j.photo || null,
    contenu, date: Date.now(),
  }) }).catch(() => {});

  // Notifier / retourner si le joueur courant est le vainqueur (maj DRIX locale côté App).
  if (joueur?.id && joueur.id === winner.joueur_id) {
    if (onWin) onWin({ pseudo: winner.joueur_pseudo, drix: 5 });
    return { drix: 5, label: "🥇 Vainqueur du jour" };
  }
  return null;
};
