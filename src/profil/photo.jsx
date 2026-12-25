// ── CHANGER SA PHOTO : choisir, recadrer, enregistrer ──────────────────────────
import { useRef, useState } from "react";
import { CropPhotoModal, dbJ, sbJ, syncIdentiteComptoir } from "../AppJoueurs";
import { fusionnerJoueur } from "./donnees.js";

const COTE_MAX = 900;   // avant le recadrage, pour ménager la mémoire du téléphone

export const useChangerPhoto = (joueur, setJoueur) => {
  const champ = useRef(null);
  const [image, setImage] = useState(null);
  const lire = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const rate = () => window.dpToast?.("Cette image ne peut pas être lue. Essaie une photo JPG ou PNG.", "error");
    const lecteur = new FileReader();
    lecteur.onerror = rate;
    lecteur.onload = () => {
      const img = new Image();
      img.onerror = rate;
      img.onload = () => {
        const k = Math.min(1, COTE_MAX / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        setImage(c.toDataURL("image/jpeg", 0.9));
      };
      img.src = lecteur.result;
    };
    lecteur.readAsDataURL(f);
  };
  const enregistrer = async (photo) => {
    setImage(null);
    try {
      await dbJ.updateJoueur(joueur.id, { photo });
      fusionnerJoueur(setJoueur, { id: joueur.id, photo });
      window.dpToast?.("Photo de profil mise à jour", "success");
      // La photo est aussi recopiée sur mes publications du Comptoir : par le serveur, sinon l'ancien chemin.
      syncIdentiteComptoir(joueur.id).then((ok) => { if (!ok) ["wall_posts", "wall_comments"].forEach((t) => sbJ(`${t}?joueur_id=eq.${joueur.id}`, { method: "PATCH", body: JSON.stringify({ joueur_photo: photo }), prefer: "return=minimal" }).catch(() => {})); }).catch(() => {});
    } catch { window.dpToast?.("La photo n'a pas pu être enregistrée. Réessaie.", "error"); }
  };
  return {
    choisir: () => champ.current?.click(),
    element: (<>
      <input ref={champ} type="file" accept="image/*" hidden onChange={lire}/>
      {image && <CropPhotoModal imageDataUrl={image} onSave={enregistrer} onClose={() => setImage(null)} label="Cadrer ta photo"/>}
    </>),
  };
};
