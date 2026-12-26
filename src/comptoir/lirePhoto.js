// Une photo du téléphone, réduite à 1 000 px et envoyée avec le message.
const PLACE = 2_500_000;
export const lirePhoto = (fichier) => new Promise((ok, ko) => {
  const non = (t) => ko(new Error(t));
  if (!fichier?.type?.startsWith("image/")) return non("Choisis une image.");
  const lecteur = new FileReader();
  lecteur.onerror = () => non("Cette photo ne s'ouvre pas. Essaie avec une autre.");
  lecteur.onload = () => {
    const img = new Image();
    img.onerror = () => non("Ce format de photo n'est pas reconnu. Essaie avec une photo JPEG ou PNG.");
    img.onload = () => {
      const r = Math.min(1, 1000 / Math.max(img.width, img.height)), toile = document.createElement("canvas");
      toile.width = Math.max(1, Math.round(img.width * r)); toile.height = Math.max(1, Math.round(img.height * r));
      toile.getContext("2d").drawImage(img, 0, 0, toile.width, toile.height);
      const data = toile.toDataURL("image/jpeg", 0.82);
      if (data.length > PLACE) return non("Cette photo est trop lourde. Essaie avec une autre.");
      ok(data);
    };
    img.src = lecteur.result;
  };
  lecteur.readAsDataURL(fichier);
});
