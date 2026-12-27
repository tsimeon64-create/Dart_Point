// ── UN MATCH DÉJÀ CRÉÉ, PAS ENCORE JOUÉ : le reprendre ou l'abandonner ─────────
// Sur la fiche d'un joueur, dans « Nouveau duel » et avant de créer un deuxième match contre lui.
import { useState } from "react";
import { useEnvoi, useVivant } from "../profil/Composants";
import { delai } from "../profil/formats.js";
import { oublierDefiCricket } from "../profil/memoire.js";
import { NOM_TYPE, formatEcrit } from "./preparer.js";
import { annulerDuel, motif, reprendreDuel } from "./creerDuel.js";

export const MatchOuvert = ({ duel: d, titre = "Un match est déjà ouvert entre vous", setPage, onFini }) => {
  const [confirme, setConfirme] = useState(false), [enCours, envoyer] = useEnvoi(), vivant = useVivant();
  // Terminé ou annulé entre-temps, ici ou sur l'autre téléphone : on le dit et on relit la liste.
  const agir = (f, sinon) => envoyer(async () => {
    try { await f(); }
    catch (e) { window.dpToast?.(motif(e, sinon), e.pourJoueur ? "info" : "error"); if (e.pourJoueur) onFini(); }
  });
  const reprendre = () => agir(async () => { const page = await reprendreDuel(d); if (vivant.current) setPage(page); else oublierDefiCricket(d.id); }, "Impossible de reprendre pour l'instant. Vérifie ta connexion et réessaie.");
  const abandonner = () => agir(async () => { await annulerDuel(d.id); onFini(); }, "Impossible d'abandonner pour l'instant. Réessaie.");
  return (
    <div className="pf-carte" style={{ borderColor: "var(--rf-violet)" }}>
      <h2 className="pf-h3">{titre}</h2>
      <p className="pf-leg">{formatEcrit(d.mode, d.manches || 1)} · {NOM_TYPE[d.type] || "classé"} · créé {delai(d.date) || "à une date inconnue"}</p>
      {confirme && <p style={{ marginTop: 8 }}>Abandonner ? Le match sera annulé, sans aucun DRIX.</p>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
        {confirme ? (<><button type="button" className="rf-bouton contour petit" onClick={() => setConfirme(false)}>Non</button><button type="button" className="rf-bouton danger petit" disabled={enCours} onClick={abandonner}>Oui, abandonner</button></>)
          : (<><button type="button" className="rf-bouton petit" disabled={enCours} onClick={reprendre}>{enCours ? "Ouverture…" : "Reprendre"}</button><button type="button" className="rf-bouton contour petit" onClick={() => setConfirme(true)}>Abandonner</button></>)}
      </div>
    </div>
  );
};
