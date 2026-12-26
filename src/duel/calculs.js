// ── CE QUE RAPPORTE UN DUEL : DRIX ET XP ───────────────────────────────────────
// Fichier PUR, sans React ni réseau. Sorti d'AppJoueurs.jsx pour que la fin d'un duel (finDuel.js) et
// le jeu en ligne (appliquerDrixDuel) comptent exactement pareil, et pour pouvoir l'essayer à part.

export const PLANCHER_DRIX = 100;   // un joueur ne descend jamais plus bas
export const GAIN_RIVALITE = 50;

// Rend [challenger, défié]. `drix` : leurs scores au moment du calcul (vide = 1 000).
// Match classé : ELO, avec au moins 7 points par manche dans les deux sens.
// Rivalité de la semaine : +50 au vainqueur, le perdant ne perd rien.
// Un match n'est une rivalité QUE s'il a été créé comme telle (duels.type).
export const variationsDuel = ({ type, manches, drix: [c, d], gagnantIdx }) => {
  if (type === "rivalite") return gagnantIdx === 0 ? [GAIN_RIVALITE, 0] : [0, GAIN_RIVALITE];
  const n = Math.max(1, manches || 1), K = 32 * n, plancher = 7 * n;
  const attendu = 1 / (1 + Math.pow(10, ((d || 1000) - (c || 1000)) / 400));
  const enjeu = Math.max(plancher, Math.round(K * (gagnantIdx === 0 ? 1 - attendu : attendu)));
  return gagnantIdx === 0 ? [enjeu, -enjeu] : [-enjeu, enjeu];
};

// XP gagné par un duel terminé. Retourne [{total,lines}, {total,lines}] = [challenger, défié].
// joueursData[i] = { nom, manchesGagnees, tours:[volées] } ; moyennes[i] = moyenne pts/volée du match.
export const calculerXP = (joueursData = [], manchesDetail = [], duel = {}, moyennes = []) => {
  const ids = [duel.challenger_id, duel.defie_id];
  return joueursData.slice(0, 2).map((j, i) => {
    const lines = [];
    const add = (xp, label) => { if (xp > 0) lines.push({ label, xp }); };
    const won = ids[i] === duel.gagnant_id;
    const monManches = j.manchesGagnees || 0;
    const advManches = joueursData[1 - i]?.manchesGagnees || 0;
    const tours = j.tours || [];
    const moyenne = moyennes[i] != null ? Number(moyennes[i]) : (tours.length ? tours.reduce((a, b) => a + b, 0) / tours.length : 0);

    add(25, "Match joué");
    add(15, "Défi accepté");
    if (won) add(100, "Match gagné");
    if (won && monManches >= 3 && advManches === 0) add(100, "Victoire 3-0");
    add(monManches * 25, `${monManches} manche(s) gagnée(s)`);

    let v180 = 0, v140 = 0, v120 = 0;
    for (const v of tours) { if (v >= 180) v180++; else if (v >= 140) v140++; else if (v >= 120) v120++; }
    add(v180 * 180, `${v180} × 180`);
    add(v140 * 20, `${v140} × 140-179`);
    add(v120 * 10, `${v120} × 120-139`);

    const finishes = manchesDetail.filter(m => m.winner === j.nom && (m.winner_finish || 0) >= 120).length;
    add(finishes * 30, `${finishes} finish ≥ 120`);

    if (moyenne >= 90) add(75, "Moyenne ≥ 90");
    else if (moyenne >= 70) add(40, "Moyenne ≥ 70");
    else if (moyenne >= 50) add(20, "Moyenne ≥ 50");

    return { total: lines.reduce((s, l) => s + l.xp, 0), lines };
  });
};

// Deux joueurs peuvent porter le même pseudo, et le détail des manches ne connaît que des noms. Dans ce
// seul cas, on les renomme « 0 » et « 1 » pour compter. Qui a gagné la manche : `winner_idx` s'il est là,
// sinon ce qui est certain (la dernière va au vainqueur, et toutes si l'autre n'en a aucune).
export const sansHomonymes = (joueurs = [], manches = [], gagnantIdx = 0) => {
  if (joueurs.length !== 2 || joueurs[0]?.nom !== joueurs[1]?.nom) return { joueurs, manches };
  const toutes = !joueurs[1 - gagnantIdx].manchesGagnees;
  return {
    joueurs: joueurs.map((j, i) => ({ ...j, nom: String(i) })),
    manches: manches.map((m, i) => {
      const w = m.winner_idx ?? (toutes || i === manches.length - 1 ? gagnantIdx : null);
      return { ...m, winner: w === null ? null : String(w), loser: w === null ? null : String(1 - w), starter: null };
    }),
  };
};
