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
//   { ok: false }       → échec passager : on réessaiera à la prochaine ouverture.
export const distribuerVainqueursServeur = async (kind, sbUrl, sbKey) => {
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
    // PGRST202 = fonction inconnue de l'API (SQL pas encore lancé)
    if (r.status === 404 || corps?.code === "PGRST202") return { absente: true };
    return { ok: false };
  } catch {
    return { ok: false };
  }
};
