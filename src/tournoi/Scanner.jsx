// ── LA CAMÉRA ──────────────────────────────────────────────────────────────────
// Un seul scanner, pour le QR d'un tournoi et pour celui d'un joueur. `onLu(texte)` rend la phrase à afficher.
import { useEffect, useId, useRef, useState } from "react";

const PANNES = { NotAllowedError: "L'appareil photo est refusé. Autorise-le dans les réglages du navigateur, puis réessaie.", NotFoundError: "Cet appareil n'a pas de caméra.", NotReadableError: "La caméra est déjà utilisée par une autre application." };
export const Scanner = ({ aide, onLu }) => {
  const id = `scan-${useId().replace(/[^a-z0-9]/gi, "")}`, [phrase, setPhrase] = useState(null), [panne, setPanne] = useState(null), [essai, setEssai] = useState(0), lu = useRef(onLu);
  useEffect(() => { lu.current = onLu; });
  useEffect(() => {
    let qr, demarre = null, arrete = false, dernier = 0;
    const lancer = async () => {
      const { Html5Qrcode } = await import("html5-qrcode");
      if (arrete) return;
      qr = new Html5Qrcode(id);
      demarre = qr.start({ facingMode: "environment" }, { fps: 10, qrbox: (l, h) => { const c = Math.max(60, Math.min(230, l - 20, h - 20)); return { width: c, height: c }; } }, async (texte) => {
        if (arrete || Date.now() - dernier < 1400) return;
        dernier = Date.now(); const dit = await lu.current(texte); if (!arrete && dit) setPhrase(dit);
      }, () => {});
      await demarre;
    };
    lancer().catch((e) => { if (!arrete) setPanne(PANNES[e?.name] || Object.entries(PANNES).find(([n]) => String(e).includes(n))?.[1] || "La caméra ne s'ouvre pas. Tu peux entrer le code à la place."); });
    // On ferme la caméra seulement après son démarrage : sinon le voyant restait allumé.
    return () => { arrete = true; (demarre || Promise.resolve()).then(() => qr?.stop()).then(() => qr?.clear()).catch(() => {}); };
  }, [id, essai]);
  if (panne) return <div className="tn-alerte" role="alert"><span>{panne}</span><button type="button" className="tn-lien" onClick={() => { setPanne(null); setEssai((n) => n + 1); }}>Réessayer la caméra</button></div>;
  return (<><p className="tn-sous">{aide}</p><div className="tn-camera" id={id}/><p role="status" className="tn-etat" style={{ minHeight: 20 }}>{phrase}</p></>);
};
