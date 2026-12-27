// Illustrations de la refonte, en WebP (public/refonte). Les PNG d'origine restent hors du site.
// Largeur et hauteur réelles : le navigateur réserve la place avant que l'image arrive.
const TAILLES = {
  "301": [997, 1176], "501": [902, 1192], ami: [1104, 864], calcul: [945, 991], capital: [1113, 1146],
  comptoir: [1176, 1058], cricket: [895, 1230], defis: [1041, 1099], drix: [1008, 1014],
  "finish-speedrun": [931, 1078], lieux: [1224, 1086], rush: [1165, 1200],
  "scoreur-speedrun": [1086, 1059], tournoi: [1040, 1061],
};
const LARGEURS = [256, 512, 768];
// Illustrations du duel, des statistiques (V6.3) et des speedruns : plus petites à l'origine, donc jamais agrandies.
const PETITES = {
  activite: [310, 402], "blason-victoire": [626, 627], bulle: [613, 606], choc: [627, 604], coach: [387, 361],
  coupe: [627, 627], duels: [350, 367], finitions: [369, 373], medaille: [271, 391], progression: [369, 380],
  records: [403, 371], scoring: [364, 378],
  // Speedruns du jour (V8)
  "sr-calculatrice": [440, 390], "sr-chrono": [439, 464], "sr-cible": [445, 424], "sr-coupe": [449, 447],
  "sr-flechettes": [480, 409], "sr-medaille": [326, 458],
  // Tournois entre potes (V9)
  "tp-cibles": [396, 361], "tp-coupe": [395, 392], "tp-doublette": [395, 359], "tp-duel": [396, 363], "tp-mvp": [256, 381],
  "tp-podium": [392, 256], "tp-scan": [395, 396], "tp-simple": [396, 374], "tp-tableau": [396, 396], "tp-tirage": [396, 369],
};

// Toujours décorative (alt vide) : le nom est porté par le bouton qui la contient.
export const Illustration = ({ nom, sizes = "(min-width: 768px) 190px, 120px", className = "", prioritaire = false }) => {
  const petite = PETITES[nom], [w, h] = petite || TAILLES[nom];
  const largeurs = petite ? [128, 256, 512] : LARGEURS, reelle = (l) => (petite ? Math.min(l, w) : l);
  return (
    <img className={`rf-illu ${className}`} alt="" width={w} height={h} decoding={prioritaire ? "sync" : "async"}
      loading={prioritaire ? "eager" : "lazy"} sizes={sizes}
      srcSet={largeurs.map((l) => `/refonte/${nom}-${l}.webp ${reelle(l)}w`).join(", ")}
      src={`/refonte/${nom}-512.webp`}/>
  );
};

export const Logo = ({ className = "" }) => (
  <img className={`rf-logo ${className}`} alt="Dart Point" width={1999} height={414} decoding="async"
    srcSet="/refonte/logo-400.webp 400w, /refonte/logo-800.webp 800w" sizes="190px" src="/refonte/logo-400.webp"/>
);

// Le même pub, en décor discret d'une carte (voile sombre posé par la feuille de style).
export const Decor = ({ className, sizes = "480px" }) => (
  <img className={className} alt="" aria-hidden="true" width={1983} height={793} decoding="async" loading="lazy" sizes={sizes}
    srcSet="/refonte/banniere-800.webp 800w, /refonte/banniere-1200.webp 1200w" src="/refonte/banniere-800.webp"/>
);

// Bannière du pub : chargée en priorité (voir aussi le <link rel="preload"> d'index.html,
// dont `imagesrcset` et `imagesizes` doivent rester identiques à ceux d'ici).
export const Banniere = () => (
  <img className="rf-banniere-img" alt="" width={1983} height={793} decoding="async" loading="eager" fetchPriority="high"
    srcSet="/refonte/banniere-800.webp 800w, /refonte/banniere-1200.webp 1200w, /refonte/banniere-1600.webp 1600w"
    sizes="(min-width: 1040px) 1008px, (min-width: 510px) 100vw, 476px" src="/refonte/banniere-1200.webp"/>
);
