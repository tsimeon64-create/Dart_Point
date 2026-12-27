// ── « C'EST À TOI DE JOUER » ──────────────────────────────────────────────────
// Le téléphone vibre et sonne quand un match conseillé est le mien. Montée une fois pour tout le tournoi.
// L'alerte ne lance pas le scoreur toute seule : on y va, puis on touche « Jouer ».
import { useEffect, useRef, useState } from "react";
import { Fenetre } from "../profil/Composants";
import { Illustration } from "../refonte/Illustration";

// Gardé au niveau du module : revenir sur la page ne doit pas refaire sonner le même match. Un match qui
// cesse d'être le mien (la cible est allée à d'autres) redevient « sonnable », au plus une fois par minute.
const sonnes = new Map(), relaches = new Set(), PAUSE = 60000;
const scoreurOuvert = () => window.__dpScoreurTs && Date.now() - window.__dpScoreurTs < 12000;
const prevenir = (contre) => {
  try {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    navigator.serviceWorker?.ready.then((r) => r.showNotification("C'est à toi de jouer !", { body: `Ton match${contre ? ` contre ${contre}` : ""} est prêt. Va à la cible.`, vibrate: [500, 220, 500, 220, 700], tag: "tp-turn", renotify: true, requireInteraction: true, icon: "/logo.png", badge: "/logo.png" })).catch(() => {});
  } catch { /* téléphone sans notification */ }
};

export const Alerte = ({ match, contre }) => {
  const [ouverte, setOuverte] = useState(null), [essai, setEssai] = useState(0), minuteur = useRef(null), son = useRef(null), dernier = useRef(null), nom = useRef(contre), id = match?.id ?? null;
  useEffect(() => { nom.current = contre; });
  const taire = () => { clearInterval(minuteur.current); minuteur.current = null; try { navigator.vibrate?.(0); } catch { /* rien */ } };
  useEffect(() => {
    if (dernier.current && dernier.current !== id) { relaches.add(dernier.current); dernier.current = null; }
    if (id === null) return;
    const avant = sonnes.get(id);
    if (avant !== undefined && !(relaches.has(id) && Date.now() - avant >= PAUSE)) { dernier.current = id; return; }
    // Je marque encore, ou je sors tout juste du scoreur : on regarde de nouveau dans un instant.
    if (scoreurOuvert()) { const t = setTimeout(() => setEssai((n) => n + 1), 12500); return () => clearTimeout(t); }
    const bip = () => {
      try { navigator.vibrate?.([500, 220, 500, 220, 700]); } catch { /* rien */ }
      try {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        son.current ||= new AC(); const x = son.current, t = x.currentTime, o = x.createOscillator(), g = x.createGain();
        x.resume?.().catch(() => {}); o.frequency.value = 880; o.connect(g); g.connect(x.destination);
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.3, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .4); o.start(t); o.stop(t + .42);
      } catch { /* pas de son */ }
    };
    // Le premier signal part après l'affichage de la fenêtre, puis toutes les 2 secondes jusqu'à la réponse.
    const debut = setTimeout(() => { relaches.delete(id); sonnes.set(id, Date.now()); dernier.current = id; setOuverte({ id, contre: nom.current }); bip(); clearInterval(minuteur.current); minuteur.current = setInterval(bip, 2200); prevenir(nom.current); }, 0);
    return () => clearTimeout(debut);
  }, [id, essai]);
  useEffect(() => () => { taire(); son.current?.close?.().catch?.(() => {}); son.current = null; }, []);
  if (!ouverte) return null;
  const fermer = () => { taire(); setOuverte(null); try { if (window.Notification?.permission === "default") Notification.requestPermission(); } catch { /* rien */ } };
  return (
    <Fenetre titre="C'est à toi de jouer !" onFermer={fermer} classe="tn">
      <div className="tn-tour-moi" style={{ justifySelf: "center" }}><Illustration nom="tp-duel" sizes="120px" className="tn-alerte-image"/></div>
      <p style={{ fontSize: 17, lineHeight: 1.4 }}>Ton match contre <b>{ouverte.contre || "ton adversaire"}</b> est prêt. Va à la cible, puis touche « Jouer » sur la ligne de ton match.</p>
      <button type="button" className="tn-bouton" onClick={fermer}>J'y vais</button>
    </Fenetre>
  );
};
