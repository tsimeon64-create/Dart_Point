// ── DÉFIER UN JOUEUR ───────────────────────────────────────────────────────────
// Rien ne part avant « Commencer le match ». Mêmes données que l'ancien défi : un duel accepté,
// joué tout de suite sur ce téléphone (l'adversaire est à côté).
import { useState } from "react";
import { sbJ } from "../AppJoueurs";
import { Fenetre, Segments, useEnvoi } from "./Composants";
import { enjeuDrix, formatDuel } from "./statsJoueur.js";
import { compte, delai, nombre } from "./formats.js";

const memoriserCricket = (d, drixChal, drixDefi) => {
  try {
    localStorage.setItem("dp_cricket_duel", JSON.stringify({ duelId: d.id, challengerId: d.challenger_id, challengerPseudo: d.challenger_pseudo, challengerDrix: drixChal || 1000,
      defiId: d.defie_id, defiPseudo: d.defie_pseudo, defiDrix: drixDefi || 1000, type: d.type || "drix" }));
  } catch { /* stockage indisponible */ }
};

export const FenetreDefi = ({ moi, monDrix, joueur, setPage, onFermer }) => {
  const [f, setF] = useState({ mode: "501", manches: 1, type: "drix" }), [enCours, envoyer] = useEnvoi(), [erreur, setErreur] = useState(null);
  const cricket = f.mode === "Cricket", manches = cricket ? 1 : f.manches, sien = joueur.drix ?? 1000;
  const enjeu = f.type === "drix" ? enjeuDrix(monDrix, sien, manches) : null;
  const lancer = () => envoyer(async () => {
    setErreur(null);
    try {
      const r = await sbJ("duels", { method: "POST", body: JSON.stringify({ challenger_id: moi.id, challenger_pseudo: moi.pseudo, defie_id: joueur.id, defie_pseudo: joueur.pseudo,
        statut: "accepte", type: f.type, mode: f.mode, manches, date: Date.now(), valide_challenger: false, valide_defie: false, score_manches_challenger: 0, score_manches_defie: 0 }) });
      const d = Array.isArray(r) ? r[0] : r;
      if (!d?.id) throw new Error("duel sans identifiant");
      window.dpToast?.(`Match créé contre ${joueur.pseudo}`, "success");
      if (cricket) memoriserCricket(d, monDrix, sien);
      onFermer(); setPage(cricket ? "cricket-config" : `scoreur-duel-${d.id}`);
    } catch { setErreur("Le match n'a pas pu être créé. Vérifie ta connexion et réessaie."); }
  });
  return (
    <Fenetre titre={`Défier ${joueur.pseudo}`} onFermer={() => { if (!enCours) onFermer(); }}>
      <div className="pf-champ"><span className="pf-label">Jeu</span><Segments nom="Jeu" liste={[["501", "501"], ["301", "301"], ["Cricket", "Cricket"]]} actif={f.mode} onChange={(mode) => setF({ ...f, mode })}/></div>
      {!cricket && <div className="pf-champ"><span className="pf-label">Manches gagnantes</span><Segments nom="Manches gagnantes" liste={[1, 2, 3, 4, 5].map((n) => [n, nombre(n)])} actif={f.manches} onChange={(n) => setF({ ...f, manches: n })}/></div>}
      <div className="pf-champ"><span className="pf-label">Type de match</span><Segments nom="Type de match" liste={[["drix", "Classé"], ["amical", "Amical"]]} actif={f.type} onChange={(type) => setF({ ...f, type })}/>
        <span className="pf-leg">{enjeu ? `Si tu gagnes : environ +${nombre(enjeu.gain)} DRIX. Si tu perds : environ −${nombre(enjeu.perte)} DRIX.` : "Aucun effet sur vos DRIX."}</span></div>
      <p className="pf-leg">{cricket ? "Cricket" : `${f.mode}, ${compte(manches, "manche gagnante", "manches gagnantes")}`}, {f.type === "drix" ? "classé" : "amical"}. Le match commence tout de suite, sur ce téléphone.</p>
      {erreur && <p className="pf-erreur" role="alert">{erreur}</p>}
      <button type="button" className="rf-bouton plein" disabled={enCours} onClick={lancer}>{enCours ? "Création…" : "Commencer le match"}</button>
    </Fenetre>
  );
};

// ── Match déjà ouvert entre nous : reprendre ou abandonner (mêmes règles que dans Rivalité) ──
export const MatchOuvert = ({ duel: d, setPage, onFini }) => {
  const [confirme, setConfirme] = useState(false), [enCours, envoyer] = useEnvoi();
  const reprendre = async () => {
    if (d.mode !== "Cricket") { setPage(`scoreur-duel-${d.id}`); return; }
    const drix = {};
    try { (await sbJ(`joueurs?id=in.(${d.challenger_id},${d.defie_id})&select=id,drix`) || []).forEach((j) => { drix[j.id] = j.drix; }); } catch { /* hors ligne : 1000, comme à la création */ }
    memoriserCricket(d, drix[d.challenger_id], drix[d.defie_id]);
    setPage("cricket-config");
  };
  const abandonner = () => envoyer(async () => {
    try {
      // Terminé entre-temps sur l'autre téléphone ? Alors on n'y touche pas.
      const l = await sbJ(`duels?id=eq.${d.id}&select=statut,gagnant_id`);
      if (l?.[0] && l[0].statut !== "termine" && !l[0].gagnant_id) await sbJ(`duels?id=eq.${d.id}`, { method: "PATCH", body: JSON.stringify({ statut: "abandonne" }), prefer: "return=minimal" });
      onFini();
    } catch { window.dpToast?.("Impossible d'abandonner pour l'instant. Réessaie.", "error"); }
  });
  return (
    <div className="pf-carte" style={{ borderColor: "var(--rf-violet)" }}>
      <h2 className="pf-h3">Un match est déjà ouvert entre vous</h2>
      <p className="pf-leg">{formatDuel(d)}{d.type === "amical" ? " · amical" : " · classé"} · créé {delai(d.date) || "à une date inconnue"}</p>
      {confirme && <p style={{ marginTop: 8 }}>Abandonner ? Le match sera annulé, sans aucun DRIX.</p>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
        {confirme ? (<><button type="button" className="rf-bouton contour petit" onClick={() => setConfirme(false)}>Non</button><button type="button" className="rf-bouton danger petit" disabled={enCours} onClick={abandonner}>Oui, abandonner</button></>)
          : (<><button type="button" className="rf-bouton petit" onClick={reprendre}>Reprendre</button><button type="button" className="rf-bouton contour petit" onClick={() => setConfirme(true)}>Abandonner</button></>)}
      </div>
    </div>
  );
};
