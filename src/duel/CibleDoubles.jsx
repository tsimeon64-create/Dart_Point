// ── LA CIBLE POUR CHOISIR UN DOUBLE ────────────────────────────────────────────
// Sert à la sortie d'une manche et à l'onglet Finitions des statistiques. Géométrie et couleurs
// réglementaires : 20 en haut, 18° par secteur, double à l'extérieur, le D16 est vert.
// Tout le quartier (numéro compris) se touche, pas seulement le mince anneau du double. Une liste de
// vrais boutons doit toujours exister à côté : c'est elle qui a des zones de 44 px.
// Clés : « 1 » à « 20 », et « B » pour le bull (50). `compte` : { cle: nombre } à dire à voix haute.
import { useRef } from "react";
import { enToutesLettres } from "./regles.js";
import "./commun.css";

export const ORDRE_CIBLE = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const C = 130, R = { centre: 6, bull: 14, triple: [54, 62], double: [92, 101], bord: 122, numeros: 112 };
const point = (r, deg) => { const a = (deg * Math.PI) / 180; return `${(C + r * Math.cos(a)).toFixed(2)} ${(C + r * Math.sin(a)).toFixed(2)}`; };
const secteur = (r0, r1, a0, a1) => `M${point(r1, a0)} A${r1} ${r1} 0 0 1 ${point(r1, a1)} L${point(r0, a1)} A${r0} ${r0} 0 0 0 ${point(r0, a0)} Z`;
const QUARTIERS = ORDRE_CIBLE.map((n, i) => {
  const a0 = -99 + i * 18, a1 = a0 + 18, d = (r0, r1) => secteur(r0, r1, a0, a1), [x, y] = point(R.numeros, -90 + i * 18).split(" ");
  return { cle: String(n), n, c: i % 2 ? "b" : "a", x, y, dedans: d(R.bull, R.triple[0]), triple: d(...R.triple), dehors: d(R.triple[1], R.double[0]), double: d(...R.double), zone: d(R.triple[1], R.bord) };
});
// Au clavier, on tourne autour de la cible ; le bull vient après le dernier quartier.
const TOUR = [...QUARTIERS.map((q) => q.cle), "B"];

export const CibleDoubles = ({ nom = "Choisis un double sur la cible", choisi = null, onChoisir, possibles = null, compte = null, className = "" }) => {
  const refs = useRef({});
  const permis = (cle) => !possibles || possibles.has(cle), jouables = TOUR.filter(permis);
  const accueil = choisi && permis(choisi) ? choisi : jouables[0];   // une seule étape au clavier, puis les flèches
  const clavier = (e, cle) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onChoisir(cle); return; }
    const i = jouables.indexOf(cle), n = jouables.length;
    const vers = { ArrowRight: (i + 1) % n, ArrowDown: (i + 1) % n, ArrowLeft: (i + n - 1) % n, ArrowUp: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (vers === undefined) return;
    e.preventDefault(); refs.current[jouables[vers]]?.focus(); onChoisir(jouables[vers]);
  };
  const bouton = (cle) => {
    const n = compte?.[cle], ok = permis(cle);
    return {
      ref: (el) => { refs.current[cle] = el; }, role: "radio", "aria-checked": cle === choisi, "aria-disabled": ok ? undefined : true, tabIndex: cle === accueil ? 0 : -1,
      "aria-label": `${enToutesLettres(cle)}${compte ? `, ${n ? `${n} sortie${n > 1 ? "s" : ""}` : "aucune sortie notée"}` : ""}`,
      onClick: ok ? () => onChoisir(cle) : undefined, onKeyDown: ok ? (e) => clavier(e, cle) : undefined,
    };
  };
  const classe = (cle) => `${cle === choisi ? " choisi" : ""}${permis(cle) ? "" : " eteint"}${compte?.[cle] ? " note" : ""}`;
  // Le quartier choisi se dessine en dernier : son contour passe au-dessus des voisins.
  const dessin = [...QUARTIERS].sort((a, b) => (a.cle === choisi) - (b.cle === choisi));
  return (
    <svg className={`du-cible ${className}`} viewBox="4 4 252 252" role="radiogroup" aria-label={nom}>
      <circle cx={C} cy={C} r="125" className="fond"/>
      <g aria-hidden="true">
        {QUARTIERS.map((q) => <g key={q.cle}><path d={q.dedans} className={`simple ${q.c}`}/><path d={q.triple} className={`anneau ${q.c}`}/><path d={q.dehors} className={`simple ${q.c}`}/></g>)}
      </g>
      {dessin.map((q) => (
        <g key={q.cle} className={`quartier${classe(q.cle)}`} {...bouton(q.cle)}>
          <path d={q.zone} className="zone"/><path d={q.double} className={`anneau ${q.c}`}/><text x={q.x} y={q.y}>{q.n}</text>
        </g>
      ))}
      <g className={`quartier${classe("B")}`} {...bouton("B")}>
        <circle cx={C} cy={C} r="24" className="zone"/><circle cx={C} cy={C} r={R.bull} className="anneau b"/><circle cx={C} cy={C} r={R.centre} className="anneau a"/>
      </g>
    </svg>
  );
};
