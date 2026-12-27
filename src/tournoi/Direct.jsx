// ── LE TOURNOI EN DIRECT ──────────────────────────────────────────────────────
// Les matchs ouverts sur un scoreur, relus toutes les 8 secondes. Lecture seule : les mêmes cartes qu'au Comptoir.
import { useEffect, useState } from "react";
import { sb } from "../base.js";
import { CarteDirect } from "../direct/ListeDirect";
import { lireVoleesDe } from "../direct/lectures.js";
import { Attente, Panne } from "../profil/Composants";
import { pluriel } from "./comptes.js";
import { dbTP } from "./base.js";
import { Ecran, Panneau } from "./Pieces";
import { avecDelai } from "./saisie.js";

export const TournoiDirect = ({ tournoiId, joueur, setPage, onRetour }) => {
  const [d, setD] = useState({ etat: "charge", nom: "", sessions: [] }), [essai, setEssai] = useState(0);
  useEffect(() => {
    let la = true, ids = null, nom = "";
    const lire = async () => {
      try {
        // Les équipes ne changent plus une fois les poules lancées : lues une seule fois, dès qu'il y en a.
        if (!ids?.length) { const [t, js] = await avecDelai(Promise.all([dbTP.getTournoi(tournoiId), dbTP.getJoueurs(tournoiId)])); nom = t?.nom || ""; ids = (js || []).map((j) => j.id); }
        const l = ids.length ? await avecDelai(sb(`live_sessions?statut=eq.en_cours&or=(joueur1_id.in.(${ids.join(",")}),joueur2_id.in.(${ids.join(",")}))&order=debut.desc`)) : [];
        const vives = (l || []).filter((s) => Date.now() - (s.debut || Date.now()) < 2 * 3600e3);
        const volees = vives.length ? await lireVoleesDe(vives.map((s) => s.id)).catch(() => null) : null;   // ratées : la carte reste, sans dire qui joue
        if (la) setD({ etat: "ok", nom, sessions: vives.map((s) => ({ ...s, volees: volees && volees.filter((v) => v.session_id === s.id) })) });
      } catch { if (la) setD((x) => (x.etat === "ok" ? x : { ...x, etat: "panne" })); }
    };
    lire(); const t = setInterval(lire, 8000);
    return () => { la = false; clearInterval(t); };
  }, [tournoiId, essai]);
  const n = d.sessions.length;
  return (
    <Ecran titre="En direct" ou={d.nom || "Entre potes"} onRetour={onRetour}>
      {d.etat === "charge" ? <Attente hauteurs={[150, 160]} texte="Chargement du direct"/> : d.etat === "panne" ? <Panne texte="Le direct n'a pas pu être chargé." onReessayer={() => { setD({ etat: "charge", nom: "", sessions: [] }); setEssai((x) => x + 1); }}/> : <>
        <Panneau sur={["Tournoi en direct"]} titre={n ? pluriel(n, "match en cours", "matchs en cours") : "Aucun match en cours"} texte={n ? "Touche un match pour le suivre" : "Les matchs apparaissent ici dès qu'un scoreur est ouvert"} image="tp-duel"/>
        {n > 0 && <div className="pf tn-direct-liste">{d.sessions.map((s) => <CarteDirect key={s.id} session={s} joueur={joueur} setPage={setPage} tournoi/>)}</div>}</>}
    </Ecran>
  );
};
