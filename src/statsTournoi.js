// ── MOYENNE DE JEU DU TOURNOI par équipe, sur TOUS les matchs joués au scoreur ───────────────
// La moyenne d'un match = 3 × points / fléchettes (moyenne aux 3 fléchettes). La moyenne du tournoi
// est donc pondérée : 3 × Σpoints / Σfléchettes. Pour les vieux matchs sans "flech" enregistré,
// on approxime 3 fléchettes par volée. Renvoie { [equipeId]: { moy, best, finish, nb180, pts, flech } }.
export const aggStatsSessions=(rows,ids)=>{
  const idset=new Set((ids||[]).map(String)); const agg={};
  // Un match quitté puis rouvert ouvre une session « reprise », dont les chiffres contiennent déjà ceux
  // de la précédente : on ne compte que la dernière. `rows` arrive dans l'ordre du début.
  const derniere={}, remplacees=new Set();
  (rows||[]).forEach(s=>{
    const paire=[s.joueur1_id,s.joueur2_id].map(String).sort().join("/");
    if((s.stats_j1?.reprise||s.stats_j2?.reprise)&&derniere[paire])remplacees.add(derniere[paire]);
    derniere[paire]=s;
  });
  (rows||[]).forEach(s=>{
    [[s.joueur1_id,s.stats_j1],[s.joueur2_id,s.stats_j2]].forEach(([pid,st])=>{
      if(!pid||!st||!idset.has(String(pid)))return;
      const pts=parseFloat(st.total_pts)||0, vol=parseInt(st.volees)||0;
      const fl=(parseInt(st.flech)||0)||vol*3; // fléchettes exactes si dispo, sinon ≈ 3/volée
      if(!agg[pid])agg[pid]={pts:0,flech:0,best:0,finish:0,nb180:0};
      agg[pid].finish=Math.max(agg[pid].finish,parseFloat(st.max_finish)||0);   // lui repart de zéro : toutes les sessions comptent
      if(remplacees.has(s))return;
      agg[pid].pts+=pts; agg[pid].flech+=fl;
      agg[pid].best=Math.max(agg[pid].best,parseFloat(st.moy)||0);
      agg[pid].nb180+=parseInt(st.nb180)||0;
    });
  });
  Object.values(agg).forEach(a=>{ a.moy=a.flech>0?(3*a.pts/a.flech):0; }); // moyenne pondérée du tournoi
  return agg;
};
