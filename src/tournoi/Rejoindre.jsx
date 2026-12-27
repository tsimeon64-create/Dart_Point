// ── REJOINDRE UN TOURNOI : scanner son QR, ou entrer son code ─────────────────
import { useState } from "react";
import { ScanLine } from "lucide-react";
import { Fenetre, useEnvoi, useVivant } from "../profil/Composants";
import { dbTP } from "./base.js";
import { chezMoi } from "./donnees.js";
import { avecDelai } from "./saisie.js";
import { Scanner } from "./Scanner";

// L'identifiant caché dans le lien d'un tournoi (celui du QR code), ou null.
export const idTournoi = (texte) => String(texte || "").match(/#t=([0-9a-fA-F-]{6,})/)?.[1] || null;

export const Rejoindre = ({ onOuvrir, onFermer }) => {
  const [camera, setCamera] = useState(false), [code, setCode] = useState(""), [erreur, setErreur] = useState(null), [enCours, envoyer] = useEnvoi(), vivant = useVivant();
  const valider = (e) => {
    e.preventDefault();
    const lien = idTournoi(code), propre = code.replace(/[\s-]/g, "").toUpperCase();
    if (lien) { onOuvrir(lien); return; }
    if (propre.length < 4) { setErreur("Le code fait 6 lettres ou chiffres. L'organisateur le voit dans « Inviter »."); return; }
    envoyer(async () => {
      setErreur(null);
      try {
        const t = await avecDelai(dbTP.getTournoiByCode(propre));
        if (!vivant.current) return;
        if (!t) { setErreur("Aucun tournoi avec ce code. Vérifie les lettres auprès de l'organisateur."); return; }
        chezMoi.ecrire(`dp_tp_player_${t.id}`, "1");   // le code donne le droit de marquer les scores, comme avant
        onOuvrir(t.id);
      } catch { if (vivant.current) setErreur("Pas de réponse du serveur. Vérifie le réseau, puis réessaie."); }
    });
  };
  return (
    <Fenetre titre="Rejoindre un tournoi" onFermer={onFermer} classe="tn">
      {camera ? <Scanner aide="Vise le QR code affiché par l'organisateur." onLu={(texte) => { const id = idTournoi(texte); if (!id) return "Ce n'est pas le QR code d'un tournoi."; setTimeout(() => { if (vivant.current) onOuvrir(id); }, 300); return "Tournoi trouvé."; }}/>
        : <button type="button" className="tn-bouton" onClick={() => setCamera(true)}><ScanLine size={20} aria-hidden="true"/>Scanner le QR code</button>}
      <form className="pf-champs" onSubmit={valider} noValidate>
        <div className="pf-champ"><label htmlFor="tn-code">Ou entre le code du tournoi</label>
          <input id="tn-code" className="pf-saisie" value={code} maxLength={200} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="Exemple : K7P2QX" aria-invalid={!!erreur} aria-describedby={erreur ? "tn-code-err" : undefined} onChange={(e) => { setCode(e.target.value); setErreur(null); }}/>
          {erreur && <p className="pf-erreur" id="tn-code-err" role="alert">{erreur}</p>}</div>
        <button type="submit" className={`tn-bouton${camera ? "" : " contour"}`} disabled={enCours || !code.trim()}>{enCours ? "Recherche…" : "Ouvrir le tournoi"}</button>
      </form>
      <p className="tn-sous">Pas besoin de compte pour s'inscrire et jouer.</p>
    </Fenetre>
  );
};
