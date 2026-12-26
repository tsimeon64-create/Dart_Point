// ── Remise à zéro : rien n'est effacé en base, on repart d'une date (dbJ.resetStats) ──
import { useState } from "react";
import { dbJ } from "../AppJoueurs";
import { confirmer } from "../uiConfirm";
import { Section } from "../profil/Composants";
import { dateLongue } from "../profil/formats.js";

export const RemiseAZero = ({ joueur, base, onFait }) => {
  const [enCours, setEnCours] = useState(false);
  const lancer = async () => {
    if (enCours) return;
    if (!(await confirmer("Repartir à 0 ?\nEs-tu sûr de vouloir repartir à 0 ?\nTes matchs, victoires, défaites, moyennes et séries seront remis à zéro.", { danger: true, ok: "Oui, continuer", annuler: "Annuler" }))) return;
    if (!(await confirmer("Vraiment sûr ?\nEs-tu vraiment sûr ? C'est définitif : tes statistiques repartent de zéro.\nTes DRIX, ton XP et tes badges sont conservés.", { danger: true, ok: "Oui, je remets à zéro", annuler: "Non, je garde tout" }))) return;
    setEnCours(true);
    try {
      await dbJ.resetStats(joueur.id, await dbJ.getStats(joueur.id));   // compteurs relus : un match joué depuis serait perdu
      window.dpToast?.("C'est fait : tes stats repartent de zéro", "success");
    } catch {
      // Deux écritures (la date, puis les compteurs) : la première a pu passer. On le dit.
      const t = await dbJ.getStatsResetAt(joueur.id).catch(() => 0);
      window.dpToast?.(t > 0 && t !== base.resetAt ? "Remise à zéro faite à moitié (réseau ?) : appuie encore une fois pour finir" : "Impossible de remettre à zéro pour l'instant. Réessaie plus tard.", "error");
    }
    setEnCours(false); onFait();
  };
  return (
    <Section titre="Repartir à zéro" note={base.resetAt > 0 ? `Dernière remise à zéro : ${dateLongue(base.resetAt)}` : null}>
      <p className="pf-leg" style={{ marginBottom: 10 }}>Remet tes matchs, victoires, défaites, moyennes et séries à zéro. Tes DRIX, ton XP et tes badges restent.</p>
      <button type="button" className="rf-bouton contour danger" disabled={enCours} onClick={lancer}>{enCours ? "Remise à zéro…" : "Réinitialiser mes stats"}</button>
    </Section>
  );
};
