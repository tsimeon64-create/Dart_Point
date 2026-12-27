// ── LA PHOTO D'UNE ÉQUIPE ─────────────────────────────────────────────────────
import { useEffect, useState } from "react";
import { dbTP } from "./base.js";

// Carré de 320 px : assez net en grand, assez léger pour vingt équipes gardées en mémoire.
const COTE = 320;
export const compresserPhoto = (fichier) => new Promise((ok, ko) => {
  if (!fichier?.type?.startsWith("image/")) return ko(new Error("Ce fichier n'est pas une image."));
  const lecteur = new FileReader();
  lecteur.onerror = () => ko(new Error("Cette photo ne se laisse pas lire."));
  lecteur.onload = () => {
    const img = new Image();
    img.onerror = () => ko(new Error("Cette photo ne se laisse pas lire."));
    img.onload = () => {
      try {
        const c = document.createElement("canvas"), cote = Math.min(img.width, img.height), ctx = c.getContext("2d");
        c.width = c.height = COTE; ctx.fillStyle = "#101315"; ctx.fillRect(0, 0, COTE, COTE);
        ctx.drawImage(img, (img.width - cote) / 2, (img.height - cote) / 2, cote, cote, 0, 0, COTE, COTE);
        ok(c.toDataURL("image/jpeg", .85));
      } catch (e) { ko(e); }
    };
    img.src = lecteur.result;
  };
  lecteur.readAsDataURL(fichier);
});

// Chargées À PART de la lecture toutes les 5 secondes, et relues seulement quand la liste des inscrits change :
// vingt photos douze fois par minute, ce seraient des centaines de Mo par soirée et par téléphone.
export const usePhotos = (tournoiId, joueurs) => {
  const [photos, setPhotos] = useState({}), ids = joueurs.map((j) => j.id).join(",");
  useEffect(() => {
    if (!tournoiId || !ids) return undefined;
    let fini = false;
    dbTP.getPhotos(tournoiId).then((l) => { if (!fini) setPhotos(Object.fromEntries((l || []).filter((r) => r?.photo).map((r) => [r.id, r.photo]))); }).catch(() => {});
    return () => { fini = true; };
  }, [tournoiId, ids]);
  return photos;
};
