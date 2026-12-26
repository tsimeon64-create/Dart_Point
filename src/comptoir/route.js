// ── ADRESSES INTERNES DU COMPTOIR ET DU DIRECT ─────────────────────────────────
// communaute            → fil Amis          communaute-tournee → Général (mur public)
// communaute-direct     → liste des matchs  communaute-<id>    → une carte précise (cloche)
// direct-<id>           → un match en direct, en plein cadre
export const PAGES_FIL = { amis: "communaute", general: "communaute-tournee", direct: "communaute-direct" };

export const lireComptoir = (page) => {
  const p = String(page || "");
  if (p !== "communaute" && !p.startsWith("communaute-")) return null;
  const fil = Object.keys(PAGES_FIL).find((f) => PAGES_FIL[f] === p);
  return fil ? { fil, refId: null } : { fil: "amis", refId: p.slice("communaute-".length) };
};
export const estComptoir = (page) => !!lireComptoir(page);
// Une carte visée se place toute seule : la coquille ne remet pas la position.
export const viseUneCarte = (page) => !!lireComptoir(page)?.refId;

let discussion = null;   // la cloche parle d'un commentaire : la carte visée ouvrira sa discussion, une seule fois
export const viserDiscussion = (id) => { discussion = id ? String(id) : null; };
export const prendreDiscussion = (id) => { const oui = discussion === String(id); discussion = null; return oui; };

export const pageDirect = (id) => `direct-${id}`;
export const idDirect = (page) => (String(page || "").startsWith("direct-") ? String(page).slice("direct-".length) || null : null);
