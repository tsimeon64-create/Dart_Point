// ── LES RÈGLES DU TOURNOI ENTRE POTES ─────────────────────────────────────────
// Calculs purs (aucun réseau, aucun écran) : placement, génération des matchs, avancement,
// rotation des anciens tournois « optimisés ». Sorti d'AppTournoiPotes.jsx en V9, sans rien
// changer aux règles ; src/bracket.test.mjs et src/dispo.test.mjs en gardent un miroir.
import { nextPow2, phaseName, ROUND_LABEL } from "../tournoiConfig.js";
export { nextPow2, phaseName, ROUND_LABEL };

export const genCode=()=>Math.random().toString(36).slice(2,8).toUpperCase();

// Ordre de placement STANDARD d'un tableau : les têtes de série sont réparties (seed 1 et seed 2
// dans des moitiés opposées → ils ne peuvent se croiser qu'en finale). Ex. taille 8 → [1,8,4,5,2,7,3,6].
export const seedOrder=(size)=>{
  let order=[1];
  while(order.length<size){ const n=order.length*2; order=order.flatMap(s=>[s,n+1-s]); }
  return order;
};
// Place les joueurs classés (ranked[0]=meilleur) dans les slots selon l'ordre standard.
// Les seeds manquants (> nb de joueurs) restent null → ce sont les exempts (byes), attribués aux MEILLEURS
// et répartis dans le tableau (jamais 2 exempts collés dans la même paire).
export const seedBracket=(ranked,size)=>seedOrder(size).map(s=>ranked[s-1]||null);

// Tirage tenant compte des poules : les 1ers de poule = têtes de série (affrontent des 2es
// d'une AUTRE poule, fort vs faible), et on évite que 2 joueurs d'une même poule se croisent
// au 1er tour. Les exempts (byes) vont aux mieux classés.
export const seedPoolAware=(qualifiers,size)=>{
  const byRank=(a,b)=>(b.victoires-a.victoires)||(a.defaites-b.defaites)||((b.manches_pour-b.manches_contre)-(a.manches_pour-a.manches_contre));
  const firsts=qualifiers.filter(q=>q.poolRank===1).sort(byRank);
  const seconds=qualifiers.filter(q=>q.poolRank!==1).sort(byRank);
  const seeded=seedBracket([...firsts,...seconds],size); // têtes de série en haut
  for(let i=0;i<seeded.length;i+=2){
    const a=seeded[i],b=seeded[i+1];
    if(a&&b&&a.groupe===b.groupe){ // derby de poule → on échange
      for(let j=0;j<seeded.length;j+=2){
        if(j===i)continue;
        const c=seeded[j],d=seeded[j+1];
        if(d&&d.groupe!==a.groupe&&c&&c.groupe!==b.groupe){ seeded[i+1]=d; seeded[j+1]=b; break; }
        if(c&&c.groupe!==a.groupe&&d&&d.groupe!==b.groupe){ seeded[i+1]=c; seeded[j]=b; break; }
      }
    }
  }
  return seeded;
};

export const MAIN_PHASES=["seizieme","huitieme","quart","demi","finale"];

// Generate all poule matches (round-robin)
export const genPouleMatchs=(joueurs,groupe,tournoi_id,manches=2)=>{
  const matchs=[];
  for(let i=0;i<joueurs.length;i++){
    for(let j=i+1;j<joueurs.length;j++){
      matchs.push({tournoi_id,joueur1_id:joueurs[i].id,joueur2_id:joueurs[j].id,score1:0,score2:0,phase:"poules",groupe,statut:"en_attente",round_bracket:0,position_bracket:i*100+j,manches_max:manches});
    }
  }
  return matchs;
};

// Generate bracket matches from ordered seeded list
// opts : { consolante:bool (repêchage des perdants du 1er tour), petiteFinale:bool (3e place) }
export const genBracketMatchs=(seeded,tournoi_id,manchesMap={},opts={})=>{
  const n=seeded.length; // power of 2
  const totalRounds=Math.log2(n);
  const mm=(phase)=>manchesMap[phase]||(phase==="finale"?5:2);
  const matchs=[];
  // Round 1
  for(let pos=0;pos<n/2;pos++){
    const j1=seeded[pos*2];
    const j2=seeded[pos*2+1];
    const phase=phaseName(1,totalRounds);
    const statut=j1&&j2?"en_attente":j1?"bye_j2":j2?"bye_j1":"vide";
    matchs.push({tournoi_id,joueur1_id:j1?.id||null,joueur2_id:j2?.id||null,score1:0,score2:0,gagnant_id:j1&&!j2?j1.id:j2&&!j1?j2.id:null,phase,groupe:0,statut,round_bracket:1,position_bracket:pos,manches_max:mm(phase)});
  }
  // Subsequent rounds (empty placeholders)
  for(let r=2;r<=totalRounds;r++){
    const nb=n/Math.pow(2,r);
    const phase=phaseName(r,totalRounds);
    for(let pos=0;pos<nb;pos++){
      matchs.push({tournoi_id,joueur1_id:null,joueur2_id:null,score1:0,score2:0,gagnant_id:null,phase,groupe:0,statut:"attente_avancement",round_bracket:r,position_bracket:pos,manches_max:mm(phase)});
    }
  }
  // Petite finale (3e place) : remplie par les 2 perdants des demies. Même colonne que la finale (position 1).
  // On ne la crée QUE si les deux demies auront un VRAI perdant : un exempt n'a pas de perdant, donc la case
  // resterait vide à vie et "Terminer le tournoi" répondrait éternellement "tous les matchs ne sont pas finis".
  const demiesAurontDeuxPerdants=(()=>{
    if(totalRounds<2)return false;
    const r1=matchs.filter(m=>m.round_bracket===1);
    if(r1.some(m=>m.statut==="vide"))return false;                  // case morte : un tour n'aura pas 2 alimentateurs
    if(totalRounds===2)return r1.every(m=>m.statut==="en_attente"); // les demies SONT le 1er tour → aucun exempt admis
    return true;                                                     // demies alimentées par des vainqueurs → 2 perdants
  })();
  if(opts.petiteFinale&&demiesAurontDeuxPerdants){
    matchs.push({tournoi_id,joueur1_id:null,joueur2_id:null,score1:0,score2:0,gagnant_id:null,phase:"petite_finale",groupe:0,statut:"attente_avancement",round_bracket:totalRounds,position_bracket:1,manches_max:mm("petite_finale")});
  }
  // (La consolante n'est PLUS générée ici : c'est un tableau séparé alimenté par les milieux de poule — voir genConsolanteMatchs.)
  return matchs;
};

// Consolante = tableau séparé pour les nbConso PREMIÈRES équipes NON qualifiées de chaque poule
// (voir lancerEliminatoires : jG.slice(nbQual,nbQual+nbConso)). ATTENTION : il n'y a AUCUNE exclusion
// de la dernière de poule — avec des poules de 4, 2 qualifiés et 2 repêchés, la dernière rejoue ici.
// VRAI TABLEAU à taille puissance de 2, comme le tableau principal : TOUS les exempts sont au 1er tour
// et vont aux MIEUX classés (seedBracket). Chaque branche demande donc le même nombre de victoires.
// Avant, on appariait au maximum au 1er tour puis on réduisait par ceil(cases/2) : les exempts
// apparaissaient aux tours SUIVANTS, au petit bonheur, et une branche pouvait gagner la consolante en
// 2 victoires là où les autres en demandaient 4 (mesuré sur 13 tirages sur 20).
export const genConsolanteMatchs=(teams,tournoi_id,manches=2)=>{
  const N=teams.length; // vraies équipes ordonnées (meilleures d'abord), SANS null
  if(N<2)return [];
  let size=2; while(size<N)size*=2;              // taille du tableau = puissance de 2 immédiatement ≥ N
  const seeded=seedBracket(teams,size);          // exempts (slots manquants) attribués aux mieux classés
  const totalRounds=Math.log2(size);
  const matchs=[];
  // Tour 1 : paires (graine s contre graine size+1-s). Comme size/2 < N ≤ size, aucune paire n'est vide
  // des deux côtés → aucune case morte, et le tableau va toujours jusqu'au bout.
  for(let pos=0;pos<size/2;pos++){
    const j1=seeded[pos*2], j2=seeded[pos*2+1];
    const statut=j1&&j2?"en_attente":j1?"bye_j2":j2?"bye_j1":"vide";
    matchs.push({tournoi_id,joueur1_id:j1?.id||null,joueur2_id:j2?.id||null,score1:0,score2:0,gagnant_id:j1&&!j2?j1.id:j2&&!j1?j2.id:null,phase:"consolante",groupe:0,statut,round_bracket:1,position_bracket:pos,manches_max:manches});
  }
  // Tours suivants : cases vides, alimentées par floor(pos/2) — exactement 2 alimentateurs chacune.
  for(let r=2;r<=totalRounds;r++){
    const nb=size/Math.pow(2,r);
    for(let pos=0;pos<nb;pos++){
      matchs.push({tournoi_id,joueur1_id:null,joueur2_id:null,score1:0,score2:0,gagnant_id:null,phase:"consolante",groupe:0,statut:"attente_avancement",round_bracket:r,position_bracket:pos,manches_max:manches});
    }
  }
  return matchs;
};

// Cases du tableau à corriger si on INVERSE le vainqueur d'un match déjà terminé (mêmes cibles que
// l'avancement normal, mais renvoyées pour vérif/patch). {target, slotJ1, val} : val = joueur à mettre dans la case.
export const ciblesAvancement=(match,nouveauGagnant,allMatchs)=>{
  const r=match.round_bracket, nextPos=Math.floor(match.position_bracket/2), slotJ1=match.position_bracket%2===0;
  const nouveauPerdant=match.joueur1_id===nouveauGagnant?match.joueur2_id:match.joueur1_id;
  const cibles=[];
  if(match.phase==="consolante"){
    const t=allMatchs.find(m=>m.phase==="consolante"&&m.round_bracket===r+1&&m.position_bracket===nextPos);
    if(t)cibles.push({target:t,slotJ1,val:nouveauGagnant});
    return cibles;
  }
  if(match.phase==="petite_finale"||match.phase==="finale")return cibles; // terminal → aucune suite
  const principal=allMatchs.find(m=>MAIN_PHASES.includes(m.phase)&&m.round_bracket===r+1&&m.position_bracket===nextPos);
  if(principal)cibles.push({target:principal,slotJ1,val:nouveauGagnant});
  const finaleMatch=allMatchs.find(m=>m.phase==="finale");
  const finaleRound=finaleMatch?finaleMatch.round_bracket:r;
  if(r===finaleRound-1){
    const petite=allMatchs.find(m=>m.phase==="petite_finale");
    if(petite)cibles.push({target:petite,slotJ1,val:nouveauPerdant}); // le perdant (corrigé) va en petite finale
  }
  return cibles;
};

// Planning des cibles : renvoie l'ensemble des ids de matchs à jouer MAINTENANT.
// Au plus nbCibles matchs en même temps, jamais un même joueur sur 2 cibles à la fois.
// Priorité aux matchs dont les joueurs ont le moins joué (pour que tout le monde joue, peu d'attente).
export const matchsSurCibles=(pending,nbCibles,allMatchs,live=null)=>{
  // Historique : combien chaque joueur a joué, et depuis quand il n'a pas joué (pour la rotation)
  const termines=[...allMatchs].filter(m=>m.statut==="termine").sort((a,b)=>new Date(a.date_fin||0)-new Date(b.date_fin||0));
  const played={}, lastIdx={};
  termines.forEach((m,idx)=>{ [m.joueur1_id,m.joueur2_id].forEach(id=>{ if(id!=null){ played[id]=(played[id]||0)+1; lastIdx[id]=idx; } }); });
  const nbT=termines.length;
  const attente=(id)=> lastIdx[id]===undefined ? nbT+1 : nbT-lastIdx[id]; // grand = attend depuis longtemps (jamais joué = max)
  const cmp=(a,b)=>{
    const pa=(played[a.joueur1_id]||0)+(played[a.joueur2_id]||0), pb=(played[b.joueur1_id]||0)+(played[b.joueur2_id]||0);
    if(pa!==pb)return pa-pb;                                                                  // 1) le moins joué d'abord → tout le monde joue
    const wa=Math.max(attente(a.joueur1_id),attente(a.joueur2_id)), wb=Math.max(attente(b.joueur1_id),attente(b.joueur2_id));
    if(wa!==wb)return wb-wa;                                                                  // 2) celui qui attend depuis le + longtemps passe
    return (a.position_bracket||0)-(b.position_bracket||0);                                   // 3) ordre stable
  };
  const ordered=[...pending].sort(cmp);
  const busy=new Set(), actifs=new Set();
  // Un joueur "occupé" = il est en train de scorer un match EN LIVE (live_sessions en_cours).
  const occupe=(id)=> !!live&&!!live.occ&&(live.occ.has(id)||live.occ.has(String(id)));
  const enCours=(m)=> !!live&&!!live.pairs&&live.pairs.has([String(m.joueur1_id),String(m.joueur2_id)].sort().join("|"));
  // 0) On VERROUILLE les matchs déjà en cours (les 2 joueurs scorent le même match) : ils restent
  //    actifs et leurs joueurs occupés → un match en cours ne disparaît pas de l'affichage.
  for(const m of ordered){
    if(enCours(m)&&!busy.has(m.joueur1_id)&&!busy.has(m.joueur2_id)){
      actifs.add(m.id); busy.add(m.joueur1_id); busy.add(m.joueur2_id);
    }
  }
  // 0bis) Tout joueur occupé (même sur un autre match) est indisponible → on ne le rappellera jamais.
  for(const m of ordered){
    if(occupe(m.joueur1_id))busy.add(m.joueur1_id);
    if(occupe(m.joueur2_id))busy.add(m.joueur2_id);
  }
  // 1) On remplit les cibles restantes avec des matchs dont les 2 joueurs sont disponibles.
  for(const m of ordered){
    if(actifs.size>=nbCibles)break;
    if(actifs.has(m.id))continue;
    if(busy.has(m.joueur1_id)||busy.has(m.joueur2_id))continue;                               // jamais 2 fois le même joueur en même temps
    actifs.add(m.id); busy.add(m.joueur1_id); busy.add(m.joueur2_id);
  }
  return actifs;
};

// Vrai tirage au sort (Fisher-Yates) : mélange UNIFORME.
// (sort(()=>Math.random()-.5) est biaisé et garde souvent l'ordre de départ sur de petits groupes.)
export const melangerAleatoire=(arr)=>{
  const a=[...arr];
  for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
};
