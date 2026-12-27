// ── LES BADGES : LA LISTE ET LA RÈGLE DE CHACUN ────────────────────────────────
// Le seul endroit qui dit quand un badge est gagné. Son image est public/badges/<id>.webp : on la trouve par
// l'identifiant, jamais par la place dans la liste.
// « Confirmé » et « Élite » sont des succès : un record de DRIX atteint une fois, gardé pour toujours. Ils n'ont rien à
// voir avec les grades du même nom (classement/grades.js), qui montent et descendent avec les DRIX du jour.
export const BADGE_CATS = [
  { id:"scoring",   label:"🎯 Précision / Scoring" },
  { id:"finish",    label:"👑 Finish" },
  { id:"duels",     label:"⚔️ Duels" },
  { id:"parties",   label:"🎮 Parties" },
  { id:"anti26",    label:"😂 Anti-26" },
  { id:"drix",      label:"🏆 DRIX" },
  { id:"social",    label:"🫂 Social" },
  { id:"streak",    label:"🔥 Streak" },
  { id:"doublette", label:"👥 Doublette" },
];

export const ALL_BADGES = [
  // Scoring
  { id:"s_180_1",   cat:"scoring",   emoji:"🎯",  nom:"Premier 180",           desc:"Marquer un 180",               seuil:1,   couleur:"#ef4444", val:d=>d.nb180 },
  { id:"s_180_10",  cat:"scoring",   emoji:"💥",  nom:"Machine à triples",     desc:"10 × 180",                     seuil:10,  couleur:"#ef4444", val:d=>d.nb180 },
  { id:"s_180_50",  cat:"scoring",   emoji:"🔥",  nom:"Canonnier",             desc:"50 × 180",                     seuil:50,  couleur:"#ef4444", val:d=>d.nb180 },
  { id:"s_180_100", cat:"scoring",   emoji:"⚡",  nom:"Mitrailleur",            desc:"100 × 180",                    seuil:100, couleur:"#ef4444", val:d=>d.nb180 },
  { id:"s_100_100", cat:"scoring",   emoji:"🎯",  nom:"Centurion",             desc:"100 scores à 100+",            seuil:100, couleur:"#f59e0b", val:d=>d.nb100 },
  { id:"s_140_50",  cat:"scoring",   emoji:"🚀",  nom:"Lance-flammes",         desc:"50 scores à 140+",             seuil:50,  couleur:"#f59e0b", val:d=>d.nb140 },
  { id:"s_140_100", cat:"scoring",   emoji:"💣",  nom:"Bombardier",            desc:"100 scores à 140+",            seuil:100, couleur:"#f59e0b", val:d=>d.nb140 },
  // Finish
  { id:"f_bigfish", cat:"finish",    emoji:"🐟",  nom:"Big Fish",              desc:"Finish 170",                   seuil:1,   couleur:"#22c55e", val:d=>d.plusGrosFinish>=170?1:0 },
  { id:"f_100_10",  cat:"finish",    emoji:"🎯",  nom:"Chirurgien",            desc:"10 finishes 100+",             seuil:10,  couleur:"#22c55e", val:d=>d.nbFinishes100 },
  { id:"f_100_50",  cat:"finish",    emoji:"🔥",  nom:"Bourreau",              desc:"50 finishes 100+",             seuil:50,  couleur:"#22c55e", val:d=>d.nbFinishes100 },
  { id:"f_67",      cat:"finish",    emoji:"🍀",  nom:"Six Seven",             desc:"Finish 67",                    seuil:1,   couleur:"#22c55e", val:d=>d.hasSixSevenFinish?1:0 },
  // Duels
  { id:"d_first",   cat:"duels",     emoji:"🥊",  nom:"Premier sang",          desc:"Premier duel joué",            seuil:1,   couleur:"#60a5fa", val:d=>d.parties },
  { id:"d_win1",    cat:"duels",     emoji:"🏆",  nom:"Première victoire",     desc:"Gagner son premier duel",      seuil:1,   couleur:"#22c55e", val:d=>d.victoires },
  { id:"d_win10",   cat:"duels",     emoji:"⚔️",  nom:"Gladiateur",            desc:"10 victoires",                 seuil:10,  couleur:"#22c55e", val:d=>d.victoires },
  { id:"d_win50",   cat:"duels",     emoji:"🛡️",  nom:"Vétéran",               desc:"50 victoires",                 seuil:50,  couleur:"#22c55e", val:d=>d.victoires },
  { id:"d_win100",  cat:"duels",     emoji:"👑",  nom:"Conquérant",            desc:"100 victoires",                seuil:100, couleur:"#fbbf24", val:d=>d.victoires },
  { id:"d_serie3",  cat:"duels",     emoji:"🔥",  nom:"Sur série",             desc:"3 victoires d'affilée",        seuil:3,   couleur:"#f97316", val:d=>d.meilleureSerieW },
  { id:"d_serie5",  cat:"duels",     emoji:"💀",  nom:"Intouchable",           desc:"5 victoires d'affilée",        seuil:5,   couleur:"#f97316", val:d=>d.meilleureSerieW },
  { id:"d_serie10", cat:"duels",     emoji:"☠️",  nom:"Légende noire",         desc:"10 victoires d'affilée",       seuil:10,  couleur:"#f97316", val:d=>d.meilleureSerieW },
  { id:"d_giant",   cat:"duels",     emoji:"🦁",  nom:"Tueur de géants",       desc:"Battre un joueur +200 DRIX",   seuil:1,   couleur:"#fbbf24", val:d=>d.hasGiantKill?1:0 },
  // Parties
  { id:"p_10",      cat:"parties",   emoji:"🎮",  nom:"Échauffement",          desc:"10 parties jouées",            seuil:10,  couleur:"#a78bfa", val:d=>d.parties },
  { id:"p_50",      cat:"parties",   emoji:"🕹️",  nom:"Habitué",               desc:"50 parties jouées",            seuil:50,  couleur:"#a78bfa", val:d=>d.parties },
  { id:"p_100",     cat:"parties",   emoji:"🎲",  nom:"Marathonien",           desc:"100 parties jouées",           seuil:100, couleur:"#a78bfa", val:d=>d.parties },
  { id:"p_500",     cat:"parties",   emoji:"🏆",  nom:"Pilier du bar",         desc:"500 parties jouées",           seuil:500, couleur:"#fbbf24", val:d=>d.parties },
  // Anti-26
  { id:"a26_10",    cat:"anti26",    emoji:"🍌",  nom:"As du 26",              desc:"10 fois 26",                   seuil:10,  couleur:"#f59e0b", val:d=>d.nb26 },
  { id:"a26_50",    cat:"anti26",    emoji:"🤡",  nom:"Abonné au 26",          desc:"50 fois 26",                   seuil:50,  couleur:"#f59e0b", val:d=>d.nb26 },
  { id:"a26_100",   cat:"anti26",    emoji:"💩",  nom:"Roi du 26",             desc:"100 fois 26",                  seuil:100, couleur:"#f59e0b", val:d=>d.nb26 },
  { id:"a26_500",   cat:"anti26",    emoji:"🎪",  nom:"Légende du 26",         desc:"500 fois 26",                  seuil:500, couleur:"#f59e0b", val:d=>d.nb26 },
  // DRIX
  { id:"dr_1200",   cat:"drix",      emoji:"📈",  nom:"Ascension",             desc:"Atteindre 1200 DRIX",          seuil:1,   couleur:"#22c55e", val:d=>d.maxDrix>=1200?1:0 },
  { id:"dr_1500",   cat:"drix",      emoji:"💎",  nom:"Confirmé",              desc:"Atteindre 1500 DRIX",          seuil:1,   couleur:"#a78bfa", val:d=>d.maxDrix>=1500?1:0 },
  { id:"dr_2000",   cat:"drix",      emoji:"🚀",  nom:"Élite",                 desc:"Atteindre 2000 DRIX",          seuil:1,   couleur:"#fbbf24", val:d=>d.maxDrix>=2000?1:0 },
  // Social
  { id:"soc_1",     cat:"social",    emoji:"🤝",  nom:"Premier pote",          desc:"Premier ami ajouté",           seuil:1,   couleur:"#10b981", val:d=>d.nbAmis },
  { id:"soc_5",     cat:"social",    emoji:"👥",  nom:"Petit cercle",          desc:"5 amis",                       seuil:5,   couleur:"#10b981", val:d=>d.nbAmis },
  { id:"soc_10",    cat:"social",    emoji:"🫂",  nom:"La bande",              desc:"10 amis",                      seuil:10,  couleur:"#10b981", val:d=>d.nbAmis },
  { id:"soc_20",    cat:"social",    emoji:"🌍",  nom:"Le réseau",             desc:"20 amis",                      seuil:20,  couleur:"#10b981", val:d=>d.nbAmis },
  { id:"soc_trn",   cat:"social",    emoji:"🎯",  nom:"Tournoi entre potes",   desc:"Participer à un tournoi privé",seuil:1,   couleur:"#10b981", val:d=>d.nbTournois },
  { id:"soc_wtrn",  cat:"social",    emoji:"🏆",  nom:"Boss de la bande",      desc:"Gagner un tournoi privé",      seuil:1,   couleur:"#fbbf24", val:d=>d.nbTournoisGagnes },
  // Streak
  { id:"str_7",     cat:"streak",    emoji:"📆",  nom:"Régulier",              desc:"7 jours avec au moins 1 duel", seuil:7,   couleur:"#06b6d4", val:d=>d.streakJours },
  { id:"str_30",    cat:"streak",    emoji:"🗓️",  nom:"Accroché au comptoir",  desc:"30 jours avec un duel",        seuil:30,  couleur:"#06b6d4", val:d=>d.streakJours },
  { id:"str_100",   cat:"streak",    emoji:"📅",  nom:"Impossible à décrocher",desc:"100 jours avec un duel",       seuil:100, couleur:"#06b6d4", val:d=>d.streakJours },
  // Doublette
  { id:"dbl_1",     cat:"doublette", emoji:"🤝",  nom:"Premier duo",           desc:"Première doublette jouée",     seuil:1,   couleur:"#8b5cf6", val:d=>d.nbDoublettes },
  { id:"dbl_10",    cat:"doublette", emoji:"⚔️",  nom:"Binôme solide",         desc:"10 victoires en doublette",    seuil:10,  couleur:"#8b5cf6", val:d=>d.nbWinsDoublette },
  { id:"dbl_50",    cat:"doublette", emoji:"🏆",  nom:"Duo légendaire",        desc:"50 victoires en doublette",    seuil:50,  couleur:"#8b5cf6", val:d=>d.nbWinsDoublette },
];

// `extremes` (facultatif) = extremesDrix(id) : record DRIX et giant kill lus sur TOUT l'historique.
export const computeBadgeValues = (joueur, stats, duels, drixMvts, amis, nbTournois=0, nbTournoisGagnes=0, nbDoublettes=0, nbWinsDoublette=0, extremes=null) => {
  const termines = (duels||[]).filter(d=>d.statut==="termine");
  // Les badges comptent TOUT l'historique : après une remise à zéro des stats, les
  // anciens compteurs sont dans …_avant_reset (voir dbJ.resetStats).
  const victoires = (stats?.victoires??0) + (stats?.victoires_avant_reset??0);
  const parties   = (stats?.parties??0)   + (stats?.parties_avant_reset??0);

  let nb180=0, nb140=0, nb100=0, nb26=0, nbFinishes100=0, plusGrosFinish=0;
  let hasSixSevenFinish=false;

  termines.forEach(d=>{
    (d.manches_detail||[]).forEach(m=>{
      // Gère le changement de pseudo : comparer au pseudo stocké dans le duel au moment de la partie
      const isChallenger = d.challenger_id === joueur.id;
      const myPseudoAtTime = isChallenger ? (d.challenger_pseudo || joueur.pseudo) : (d.defie_pseudo || joueur.pseudo);
      const isW = m.winner === myPseudoAtTime || m.winner === joueur.pseudo;
      nb180 += isW?(m.winner_180||0):(m.loser_180||0);
      nb140 += isW?(m.winner_140plus||0):(m.loser_140plus||0);
      nb100 += isW?(m.winner_100plus||0):(m.loser_100plus||0);
      nb26  += isW?(m.winner_26||0):(m.loser_26||0);
      if(isW){
        const fin = m.winner_finish||0;
        if(fin>=100) nbFinishes100++;
        if(fin>plusGrosFinish) plusGrosFinish=fin;
        if(fin===67) hasSixSevenFinish=true;
      }
    });
  });

  // Meilleure série de victoires
  const sortedChron=[...termines].sort((a,b)=>(a.date||0)-(b.date||0));
  let meilleureSerieW=0, tmp=0;
  sortedChron.forEach(d=>{ if(d.gagnant_id===joueur.id){tmp++;meilleureSerieW=Math.max(meilleureSerieW,tmp);}else tmp=0; });

  // Max DRIX atteint (ever)
  const mvtsMax=(drixMvts||[]).map(m=>m.drix_apres||0);
  const maxDrix=Math.max(joueur.drix||1000,...mvtsMax, extremes?.maxDrix||0);

  // Streak jours consécutifs (jours avec au moins 1 duel)
  let streakJours=0;
  if(termines.length>0){
    const duelDays=[...new Set(termines.map(d=>new Date(d.date||0).toDateString()))].map(s=>new Date(s)).sort((a,b)=>a-b);
    let curr=1, best=1;
    for(let i=1;i<duelDays.length;i++){
      const diff=(duelDays[i]-duelDays[i-1])/(1000*3600*24);
      if(diff<=1) { curr++; best=Math.max(best,curr); } else curr=1;
    }
    // Streak actuel = seulement si le dernier duel remonte à aujourd'hui ou hier
    const lastDay=duelDays[duelDays.length-1];
    const today=new Date(); today.setHours(0,0,0,0);
    const daysSinceLast=(today-lastDay)/(1000*3600*24);
    streakJours=daysSinceLast<=1?curr:0;
  }

  // Amis acceptés
  const nbAmis=(amis||[]).filter(a=>a.statut==="accepte").length;

  // 🦁 Tueur de géants : a battu un joueur +200 DRIX
  // Proxy via formule ELO (K=32) : battre qqn +200 DRIX donne ~+24 DRIX au gagnant.
  // On considère un giant kill si on a au moins 1 victoire avec gain >= 24 DRIX.
  const hasGiantKill = !!extremes?.giantKill || (drixMvts||[]).some(m =>
    m.resultat === "victoire" && (m.variation || 0) >= 24
  );

  return {
    nb180, nb140, nb100, nb26, nbFinishes100, plusGrosFinish,
    hasSixSevenFinish,
    victoires, parties, meilleureSerieW, maxDrix, streakJours,
    nbAmis, nbTournois, nbTournoisGagnes, nbDoublettes, nbWinsDoublette,
    hasGiantKill,
  };
};
