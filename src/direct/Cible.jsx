// ── LA CIBLE DU SPECTATEUR : elle montre, elle ne touche à rien ────────────────
// Géométrie réglementaire recopiée d'AppToucheCoule.jsx (non exportée). Deux dessins différents :
// une zone CONSEILLÉE est cernée, un secteur TOUCHÉ est plein. Le scoreur ne connaît que le secteur :
// jamais de point précis, et rien du tout si seul le total de la volée est connu.
const ORDRE = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const C = 130, R = { centre: 3.7, bull: 9.4, triple: [58.2, 62.9], double: [95.3, 100], numeros: 113 };
const point = (r, deg) => { const a = (deg * Math.PI) / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)].map((x) => x.toFixed(2)).join(" "); };
const secteur = (r0, r1, a0, a1) => `M${point(r1, a0)} A${r1} ${r1} 0 0 1 ${point(r1, a1)} L${point(r0, a1)} A${r0} ${r0} 0 0 0 ${point(r0, a0)} Z`;
const CASES = ORDRE.flatMap((n, i) => {
  const a0 = -99 + i * 18, a1 = a0 + 18, pair = i % 2 ? "b" : "a";
  return [[`${n}`, R.bull, R.triple[0]], [`T${n}`, ...R.triple], [`${n}`, R.triple[1], R.double[0]], [`D${n}`, ...R.double]]
    .map(([zone, r0, r1]) => ({ zone, d: secteur(r0, r1, a0, a1), classe: `${zone === `${n}` ? "simple" : "anneau"} ${pair}` }));
});

// « T20 » → « triple 20 »
export const enMots = (z) => (z === "Bull" ? "bull (50)" : z === "25" ? "simple bull (25)" : z[0] === "T" ? `triple ${z.slice(1)}` : z[0] === "D" ? `double ${z.slice(1)}` : `simple ${z}`);
const liste = (l) => l.map(enMots).join(", puis ");

// conseil et touches : tableaux de secteurs, « T20 », « D8 », « 5 », « 25 », « Bull ».
export const Cible = ({ conseil = [], touches = [] }) => {
  const etat = (zone) => (touches.includes(zone) ? "touche" : conseil.includes(zone) ? "conseil" : "");
  const dites = [conseil.length > 0 && `Sortie conseillée : ${liste(conseil)}.`, touches.length > 0 && `Secteurs touchés : ${liste(touches)}.`].filter(Boolean).join(" ");
  // Les cases marquées se dessinent en dernier : leur contour passe au-dessus des voisines.
  const cases = [...CASES].sort((a, b) => !!etat(a.zone) - !!etat(b.zone));
  return (
    <figure className="dl-cible">
      <svg viewBox="8 8 244 244" role="img" aria-label={`Cible. ${dites}`}>
        <circle cx={C} cy={C} r="121" className="fond"/>
        {cases.map((k, i) => <path key={i} d={k.d} className={`${k.classe} ${etat(k.zone)}`}/>)}
        <circle cx={C} cy={C} r={R.bull} className={`anneau b ${etat("25")}`}/>
        <circle cx={C} cy={C} r={R.centre} className={`anneau a ${etat("Bull")}`}/>
        {ORDRE.map((n, i) => { const [x, y] = point(R.numeros, -90 + i * 18).split(" "); return <text key={n} x={x} y={y}>{n}</text>; })}
      </svg>
      <figcaption>
        {conseil.length > 0 && <p><i className="dl-puce conseil" aria-hidden="true"/><span>Conseillé : {liste(conseil)}</span></p>}
        {touches.length > 0 && <p><i className="dl-puce touche" aria-hidden="true"/><span>Touché : {liste(touches)}</span></p>}
        {conseil.length > 0 && <p className="pf-mini">Une idée de sortie, pas un tir enregistré.</p>}
      </figcaption>
    </figure>
  );
};
