// ── MON QR CODE : un lien vers ma fiche publique, rien d'autre ─────────────────
import { useEffect, useMemo, useState } from "react";
import { Copy, Share2 } from "lucide-react";
import QRCode from "qrcode";
import { Fenetre } from "./Composants";
import { lienProfil } from "./liens.js";

export const QrProfil = ({ joueur, onFermer }) => {
  const [image, setImage] = useState(null), [erreur, setErreur] = useState(false), [copie, setCopie] = useState(null);
  const lien = useMemo(() => lienProfil(joueur.id, window.location.origin), [joueur.id]);
  useEffect(() => {
    let vivant = true;
    QRCode.toDataURL(lien, { width: 480, margin: 1, errorCorrectionLevel: "M", color: { dark: "#0f0f0f", light: "#ffffff" } })
      .then((u) => { if (vivant) setImage(u); }).catch(() => { if (vivant) setErreur(true); });
    return () => { vivant = false; };
  }, [lien]);
  const copier = async () => { try { await navigator.clipboard.writeText(lien); setCopie("Lien copié"); } catch { setCopie("Copie impossible : appuie longuement sur le lien"); } };
  return (
    <Fenetre titre="Mon QR code" onFermer={onFermer}>
      <p className="pf-leg">Un joueur le scanne avec son téléphone et ouvre ta fiche. Il sert aussi à t'inscrire à un tournoi entre potes.</p>
      {erreur ? <p role="alert">Le QR code n'a pas pu être dessiné. Tu peux partager le lien.</p>
        : <div className="pf-qr">{image ? <img src={image} alt={`QR code vers la fiche de ${joueur.pseudo}`}/> : <div style={{ width: "min(236px, 60vw)", aspectRatio: 1 }}/>}</div>}
      <p style={{ textAlign: "center", fontWeight: 800 }}>{joueur.pseudo}</p>
      <p className="pf-mini" style={{ overflowWrap: "anywhere", textAlign: "center", userSelect: "all" }}>{lien}</p>
      <button type="button" className="rf-bouton plein" onClick={copier}><Copy size={18} aria-hidden="true"/>Copier le lien</button>
      {typeof navigator.share === "function" && <button type="button" className="rf-bouton contour plein" onClick={() => navigator.share({ title: `${joueur.pseudo} sur Dart Point`, url: lien }).catch(() => {})}><Share2 size={18} aria-hidden="true"/>Partager</button>}
      <p className="pf-leg" role="status" style={{ textAlign: "center" }}>{copie}</p>
    </Fenetre>
  );
};
