// Le blason d'un grade : le seul dessin de grade de toute l'appli (images de public/grades).
import { gradeDe } from "./grades.js";

// `nomme` : à mettre quand le grade n'est PAS écrit juste à côté. Sinon l'image est muette, pour
// qu'un lecteur d'écran ne le dise pas deux fois.
export const Blason = ({ drix, grade = gradeDe(drix), size = 32, nomme = false, className = "", style }) => (
  <img className={className} alt={nomme ? `Grade ${grade.titre}` : ""} width={size} height={size} decoding="async"
    style={{ flex: "none", display: "inline-block", width: size, height: size, objectFit: "contain", ...style }}
    srcSet={[64, 128, 256].map((l) => `/grades/${grade.cle}-${l}.webp ${l}w`).join(", ")} sizes={`${size}px`} src={`/grades/${grade.cle}-128.webp`}/>
);
