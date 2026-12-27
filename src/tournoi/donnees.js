// ── LE TOURNOI, RELU TOUTES LES 5 SECONDES ────────────────────────────────────
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { aggStatsSessions } from "../statsTournoi.js";
import { dbTP } from "./base.js";
import { estFini, lireLive } from "./pilotage.js";
import { avecDelai } from "./saisie.js";

const PAS = 5000;
const DEBUT = { etat: "charge", tournoi: null, joueurs: [], matchs: [], sessions: [], coupe: null };
// etat : « charge », « ok », « panne » (rien à montrer, on peut réessayer), « absent » (supprimé, ou mauvais lien).
// coupe : l'heure des derniers résultats affichés, quand la relecture échoue. On garde ce qu'on a, en le disant.
export const useTournoi = (id, { suivre = true } = {}) => {
  const [d, setD] = useState(DEBUT), numero = useRef(0), affiche = useRef(0), enVol = useRef(0), heure = useRef(0);
  const lire = useCallback(async () => {
    const n = ++numero.current; enVol.current = Date.now();
    // Une réponse plus ancienne que l'écran, ou partie avant un enregistrement, est jetée : elle ferait clignoter l'ancien score.
    const perimee = () => n <= affiche.current;
    try {
      const [tournoi, joueurs, matchs] = await avecDelai(Promise.all([dbTP.getTournoi(id), dbTP.getJoueurs(id), dbTP.getMatchs(id)]));
      if (perimee()) return;
      if (!tournoi) { affiche.current = n; setD((x) => ({ ...x, etat: "absent" })); return; }
      const sessions = suivre ? await avecDelai(dbTP.getScoreurs((joueurs || []).map((j) => j.id)), 8000).catch(() => null) : [];
      if (perimee()) return;
      affiche.current = n; heure.current = Date.now();
      setD((x) => ({ etat: "ok", tournoi, joueurs: joueurs || [], matchs: matchs || [], sessions: sessions || x.sessions, coupe: null }));
    } catch (e) {
      if (perimee()) return;
      const faux = e?.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429;   // adresse abîmée : inutile de réessayer
      setD((x) => (x.tournoi ? { ...x, coupe: heure.current } : { ...x, etat: faux ? "absent" : "panne" }));
    } finally { if (n === numero.current) enVol.current = 0; }
  }, [id, suivre]);
  useEffect(() => {
    const encore = () => { if (!enVol.current || Date.now() - enVol.current > 20000) lire(); };
    const premier = setTimeout(lire, 0); if (!suivre) return () => clearTimeout(premier);
    const t = setInterval(encore, PAS), visible = () => { if (document.visibilityState === "visible") encore(); };
    window.addEventListener("online", lire); document.addEventListener("visibilitychange", visible);
    return () => { clearTimeout(premier); clearInterval(t); window.removeEventListener("online", lire); document.removeEventListener("visibilitychange", visible); };
  }, [lire, suivre]);
  // Avant et après une écriture : les lectures déjà parties ne comptent plus.
  const perimer = useCallback(() => { affiche.current = numero.current; }, []);
  const poser = useCallback((patch) => { affiche.current = numero.current; setD((x) => ({ ...x, tournoi: x.tournoi && { ...x.tournoi, ...patch } })); }, []);
  const relire = useCallback(() => { affiche.current = numero.current; return lire(); }, [lire]);
  const live = useMemo(() => lireLive(d.sessions, d.matchs), [d.sessions, d.matchs]);
  return { ...d, live, relire, perimer, poser };
};

// Les moyennes du scoreur, relues quand un match de plus est fini.
export const useMoyennes = (joueurs, matchs) => {
  const [stats, setStats] = useState(null), ids = joueurs.map((j) => j.id).join(","), n = matchs.filter(estFini).length;
  useEffect(() => {
    if (!ids) return undefined;
    let fini = false; const liste = ids.split(",");
    dbTP.getSessions(liste).then((l) => { if (!fini) setStats(aggStatsSessions(l, liste)); }).catch(() => {});
    return () => { fini = true; };
  }, [ids, n]);
  return stats;
};
export const ecrireMoyenne = (stats, id) => (stats?.[id]?.moy > 0 ? stats[id].moy.toFixed(1).replace(".", ",") : null);
export const chezMoi = {
  lire: (cle) => { try { return localStorage.getItem(cle); } catch { return null; } },
  ecrire: (cle, v) => { try { if (v === null) localStorage.removeItem(cle); else localStorage.setItem(cle, v); } catch { /* stockage indisponible */ } },
};
