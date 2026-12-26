// ── J'AIME ET COMMENTAIRES ─────────────────────────────────────────────────────
// Un magasin par fil. Les compteurs ne sont plus figés à l'ouverture d'une carte : relire le
// fil ou une discussion met à jour toutes les cartes affichées.
// `wall_likes` sert aux publications ET aux commentaires : ref_id porte l'un ou l'autre.
import { callWall, parPaquets, sb, sbToutes } from "../base.js";
import { creerMagasin } from "./magasin.js";
import { connaitre } from "./annuaire.js";
import { estFabriquee } from "./fil.js";

const VIDE = Object.freeze({ n: 0, moi: false, coms: Object.freeze([]) });
export const reactionDe = (etat, id) => etat.ref[id] || VIDE;
const COMS = "select=id,ref_id,joueur_id,joueur_pseudo,contenu,date";

export const creerReactions = ({ lire = sb, appeler = callWall, connus = connaitre } = {}) => {
  const m = creerMagasin({ ref: {}, erreur: false }), enVol = new Set(), gestes = new Map();
  const rates = new Set();   // cartes dont la lecture a échoué : relues avec la suivante
  const ajouts = [], otes = new Set();   // ce que j'ai écrit ou supprimé : une lecture partie avant ne doit pas l'effacer
  const poser = (id, f) => m.poser((e) => ({ ...e, ref: { ...e.ref, [id]: { ...reactionDe(e, id), ...f(reactionDe(e, id)) } } }));
  const tout = (chemin) => sbToutes(chemin, { lire });

  const lireAimes = async (ids, moiId) => {
    const avant = new Map(gestes), partis = new Set(enVol), lignes = await parPaquets(ids, (l) => tout(`wall_likes?ref_id=in.(${l})&order=date.asc,id.asc&select=id,ref_id,joueur_id`));
    const r = Object.fromEntries(ids.map((id) => [id, { n: 0, moi: false }]));
    lignes.forEach((l) => { const e = r[l.ref_id]; if (!e) return; if (moiId && l.joueur_id === moiId) e.moi = true; else e.n++; });
    // Un pouce touché pendant la lecture : c'est le geste du joueur qui compte, pas la photo
    // d'avant. Le nombre, lui, vient toujours du serveur : les autres, plus moi si j'aime.
    // Rendu sous forme de fonction : on ne tranche qu'au moment d'afficher.
    return (e, id) => { const moi = partis.has(id) || gestes.get(id) !== avant.get(id) ? reactionDe(e, id).moi : r[id].moi; return { n: r[id].n + (moi ? 1 : 0), moi }; };
  };
  const siens = (id, lus, avant) => [...lus.filter((c) => !otes.has(c.id)), ...ajouts.slice(avant).filter((a) => a.id === id && !otes.has(a.c.id) && !lus.some((c) => c.id === a.c.id)).map((a) => a.c)];
  const charger = async (tous, moiId) => {
    const demandes = [...new Set(tous)].filter((id) => id && !estFabriquee(id));
    if (!demandes.length) return;
    const ids = [...new Set([...demandes, ...rates])];
    const avant = ajouts.length;
    try {
      const [aimes, coms] = await Promise.all([lireAimes(ids, moiId), parPaquets(ids, (l) => tout(`wall_comments?ref_id=in.(${l})&order=date.asc,id.asc&${COMS}`))]);
      const parRef = Object.fromEntries(ids.map((id) => [id, []]));
      coms.forEach((c) => parRef[c.ref_id]?.push(c));
      ids.forEach((id) => rates.delete(id));
      m.poser((e) => {
        const ref = { ...e.ref };
        ids.forEach((id) => { ref[id] = { ...reactionDe(e, id), ...aimes(e, id), coms: siens(id, parRef[id], avant) }; });
        return { ref, erreur: rates.size > 0 };
      });
      connus({ ids: coms.map((c) => c.joueur_id) }, lire);
    } catch { demandes.forEach((id) => rates.add(id)); m.poser((e) => ({ ...e, erreur: true })); throw new Error("reactions"); }
  };

  return {
    magasin: m, charger,
    // Les j'aime posés sur les commentaires d'une discussion : lus à son ouverture.
    ouvrirDiscussion: async (id, moiId) => {
      await charger([id], moiId);
      const coms = reactionDe(m.lire(), id).coms.map((c) => c.id);
      if (!coms.length) return;
      const aimes = await lireAimes(coms, moiId);
      m.poser((e) => { const ref = { ...e.ref }; coms.forEach((k) => { ref[k] = { ...reactionDe(e, k), ...aimes(e, k) }; }); return { ...e, ref }; });
    },
    // Le pouce répond tout de suite, et revient en arrière si le serveur refuse. Deux touchers
    // rapprochés n'envoient qu'une demande : sinon l'écran et la base pourraient se contredire.
    aimer: async (id) => {
      if (enVol.has(id)) return;
      enVol.add(id); gestes.set(id, (gestes.get(id) || 0) + 1);
      const { n, moi } = reactionDe(m.lire(), id);
      poser(id, () => ({ n: Math.max(0, n + (moi ? -1 : 1)), moi: !moi }));
      try { await appeler(moi ? "unlike" : "like", { refId: id }); }
      catch (e) { poser(id, (r) => (r.moi === moi ? {} : { n: Math.max(0, r.n + (moi ? 1 : -1)), moi })); throw e; }
      finally { enVol.delete(id); }
    },
    commenter: async (id, contenu) => {
      const c = (await appeler("addComment", { refId: id, contenu }))?.comment;
      if (!c?.id) throw new Error("commentaire non enregistré");   // sans ligne rendue, pas de bulle vide
      ajouts.push({ id, c });
      poser(id, (r) => ({ coms: [...r.coms.filter((x) => x.id !== c.id), c] }));
      return c;
    },
    effacer: async (id, comId) => {
      await appeler("deleteComment", { commentId: comId });
      otes.add(comId);
      poser(id, (r) => ({ coms: r.coms.filter((x) => x.id !== comId) }));
    },
    quiAime: async (id) => {
      const l = await tout(`wall_likes?ref_id=eq.${id}&order=date.desc,id.desc&select=id,joueur_id,joueur_pseudo`);
      await connus({ ids: l.map((x) => x.joueur_id) }, lire);
      return l;
    },
  };
};
