// ── RÉCOMPENSE « VAINQUEUR DU JOUR » DES SPEEDRUNS, DANS SUPABASE ──────────────
// Avant (jusqu'à v154), le téléphone qui ouvrait l'appli distribuait la récompense en 5 étapes
// séparées (marquer la journée, lire le DRIX, +5, mouvement, carte). Une étape ratée = la suite
// perdue pour toujours : Beub, Finish du 10/11/2026, ni +5 DRIX ni carte. Désormais la fonction
// SQL distribuer_vainqueurs_speedrun (speedrun_1_vainqueur_serveur.sql) fait tout d'un seul bloc.
//
// Renvoie :
//   { ok: true, res }   → appel réussi ; res = { finish: {...} } ou { scoreur: {...} } si CET appel
//                         a payé un vainqueur, sinon {} ;
//   { absente: true }   → la fonction n'existe pas encore (SQL pas lancé) : l'appelant garde
//                         l'ancienne méthode ;
//   { ok: false }       → échec : on réessaiera à la prochaine ouverture.
// Un seul appel à la fois par type sur ce téléphone (démarrage + ouverture de la page Finish
// au même moment = le même appel partagé).
const enCours = {};
export const distribuerVainqueursServeur = (kind, sbUrl, sbKey) => {
  if (!enCours[kind]) {
    enCours[kind] = appeler(kind, sbUrl, sbKey).finally(() => { delete enCours[kind]; });
  }
  return enCours[kind];
};

const appeler = async (kind, sbUrl, sbKey) => {
  try {
    const r = await fetch(`${sbUrl}/rest/v1/rpc/distribuer_vainqueurs_speedrun`, {
      method: "POST",
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_kind: kind }),
    });
    if (r.ok) {
      const res = await r.json().catch(() => null);
      return { ok: true, res: res && typeof res === "object" ? res : {} };
    }
    const corps = await r.json().catch(() => null);
    // PGRST202 = fonction inconnue de l'API (SQL pas encore lancé). Seulement ce code : un 404
    // peut aussi venir d'une erreur DANS la fonction (table inconnue…), et dans ce cas il ne faut
    // surtout pas relancer l'ancienne méthode, qui n'est pas d'un seul bloc.
    if (corps?.code === "PGRST202") return { absente: true };
    console.warn("[speedrun] distribution du vainqueur refusée", kind, r.status, corps?.code, corps?.message);
    return { ok: false };
  } catch (e) {
    console.warn("[speedrun] distribution du vainqueur impossible", kind, e?.message);
    return { ok: false };
  }
};
