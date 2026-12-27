// ── LA MÉDAILLE D'UN BADGE ─────────────────────────────────────────────────────
// Image trouvée par l'identifiant du badge. Fichier absent ou illisible : une icône de l'appli prend sa place.
// Le nom est toujours écrit à côté : l'image, elle, reste muette pour un lecteur d'écran.
import { useState } from "react";
import { Medal } from "lucide-react";
import { EMOJI_ICON } from "../icons";

export const imageDuBadge = (id) => `/badges/${encodeURIComponent(id)}.webp`;

// size : en pixels ; null = toute la place disponible. unlocked=false : en gris (l'état est aussi écrit, jamais dit par la couleur seule).
export const Medaille = ({ b, size = 42, unlocked = true }) => {
  const [panne, setPanne] = useState(false), I = EMOJI_ICON[b.emoji] || Medal;
  const boite = { width: size ?? "100%", height: size ?? "auto", aspectRatio: "1", display: "block", ...(unlocked ? {} : { filter: "grayscale(1)", opacity: .45 }) };
  if (panne) return <span style={{ ...boite, display: "grid", placeItems: "center", border: "2px solid #8a6a26", borderRadius: "50%" }}><I style={{ width: "46%", height: "46%" }} strokeWidth={1.8} color="var(--rf-dore, #F5BB43)" aria-hidden="true"/></span>;
  return <img src={imageDuBadge(b.id)} alt="" width={336} height={336} loading="lazy" decoding="async" onError={() => setPanne(true)} style={{ ...boite, objectFit: "contain" }}/>;
};
