// ── LA BASE DU TOURNOI ENTRE POTES ────────────────────────────────────────────
// Toutes les lectures et écritures du mode, au même endroit. Passe par `sb` (src/base.js), dont les
// erreurs portent le code du serveur : on distingue ainsi une coupure réseau d'un refus.
import { sb } from "../base.js";

// Colonnes d'une ligne d'equipe, SANS la photo. Tout ce que l'appli lit vraiment.
// La photo en est volontairement absente : voir l'avertissement sur getJoueurs.
const JOUEUR_COLS = "id,tournoi_id,joueur_id,nom,membres,groupe,ordre,points,victoires,defaites,manches_pour,manches_contre";

export const dbTP = {
  getTournoi:(id)=>sb(`tournois_potes?id=eq.${id}&select=*`).then(r=>r?.[0]),
  getTournois:(createur_id)=>sb(`tournois_potes?createur_id=eq.${createur_id}&order=date.desc&select=*`),
  getTournoisParticipant:(joueur_id)=>{
    // 1) Tournois où je suis inscrit directement (capitaine d'équipe ou joueur solo).
    const parId=sb(`tournois_potes_joueurs?joueur_id=eq.${joueur_id}&select=tournoi_id,tournois_potes(*)`).then(r=>(r||[]).map(x=>x.tournois_potes).filter(Boolean));
    // 2) Doublette : mon binôme m'a inscrit → mon id est dans le tableau JSON "membres" (pas dans joueur_id).
    //    Recherche par contenance JSON (cs) pour que le tournoi apparaisse AUSSI chez le 2e binôme.
    const filtreMembre="cs."+encodeURIComponent(`[{"id":"${joueur_id}"}]`);
    const parMembre=sb(`tournois_potes_joueurs?membres=${filtreMembre}&select=tournoi_id,tournois_potes(*)`).then(r=>(r||[]).map(x=>x.tournois_potes).filter(Boolean)).catch(()=>[]); // repli si la colonne "membres" n'existe pas
    return Promise.all([parId,parMembre]).then(([a,b])=>[...a,...b]);
  },
  // Le plus récent d'abord : les codes sont tirés au hasard, deux vieux tournois peuvent porter le même.
  getTournoiByCode:(code)=>sb(`tournois_potes?code=eq.${encodeURIComponent(code)}&order=date.desc&limit=1&select=*`).then(r=>r?.[0]),
  createTournoi:(d)=>sb("tournois_potes",{method:"POST",body:JSON.stringify(d)}).then(r=>r?.[0]),
  // Écriture conditionnelle : rend la ligne si `filtre` était encore vrai, une liste vide sinon.
  modifierTournoi:(id,d,filtre)=>sb(`tournois_potes?id=eq.${id}&${filtre}`,{method:"PATCH",body:JSON.stringify(d)}),
  updateTournoi:(id,d)=>sb(`tournois_potes?id=eq.${id}`,{method:"PATCH",body:JSON.stringify(d),prefer:"return=minimal"}),
  // ⚠️ SURTOUT PAS select=* : la colonne `photo` contient une image en base64 et cette
  // requete part TOUTES LES 5 SECONDES sur chaque telephone (sondage du tournoi).
  // 20 equipes x ~40 Ko rechargees 12 fois par minute = plusieurs centaines de Mo par
  // soiree et par telephone. Les photos sont chargees a part, via getPhotos ci-dessous.
  getJoueurs:(tid)=>sb(`tournois_potes_joueurs?tournoi_id=eq.${tid}&order=groupe.asc,ordre.asc&select=${JOUEUR_COLS}`)
    // Repli si une colonne manque encore sur cette base (ex. `photo` jamais creee) :
    // sans ca, l'ecran du tournoi resterait bloque sur son chargement.
    .catch(()=>sb(`tournois_potes_joueurs?tournoi_id=eq.${tid}&order=groupe.asc,ordre.asc&select=id,tournoi_id,joueur_id,nom,groupe,ordre,points,victoires,defaites,manches_pour,manches_contre`)),
  // Les photos, une seule fois : rechargees uniquement quand la LISTE des inscrits change.
  getPhotos:(tid)=>sb(`tournois_potes_joueurs?tournoi_id=eq.${tid}&select=id,photo`).catch(()=>[]),
  addJoueur:(d)=>sb("tournois_potes_joueurs",{method:"POST",body:JSON.stringify(d)}).then(r=>r?.[0]),
  updateJoueur:(id,d)=>sb(`tournois_potes_joueurs?id=eq.${id}`,{method:"PATCH",body:JSON.stringify(d),prefer:"return=minimal"}),
  removeJoueur:(id)=>sb(`tournois_potes_joueurs?id=eq.${id}`,{method:"DELETE",prefer:"return=minimal"}),
  getMatchs:(tid)=>sb(`tournois_potes_matchs?tournoi_id=eq.${tid}&order=round_bracket.asc,position_bracket.asc&select=*`),
  addMatchs:(arr)=>sb("tournois_potes_matchs",{method:"POST",body:JSON.stringify(arr)}),
  updateMatch:(id,d)=>sb(`tournois_potes_matchs?id=eq.${id}`,{method:"PATCH",body:JSON.stringify(d),prefer:"return=minimal"}),
  // Écriture CONDITIONNELLE : ne touche la ligne que si `filtre` est encore vrai au moment d'écrire, et
  // rend la ligne modifiée (liste vide = quelqu'un d'autre est passé avant).
  modifierMatch:(id,d,filtre="")=>sb(`tournois_potes_matchs?id=eq.${id}${filtre?"&"+filtre:""}`,{method:"PATCH",body:JSON.stringify(d)}),
  // Supprime le TABLEAU seulement. On garde les poules ET les barrages 701 : ces 701 ont été joués
  // pour de vrai par les équipes, et "Revenir aux poules" est justement la porte de sortie quand le
  // tableau pose problème — les effacer obligeait à refaire jouer les barrages devant tout le club,
  // avec un résultat possiblement différent et donc d'autres qualifiés.
  deleteMatchs:(tid)=>sb(`tournois_potes_matchs?tournoi_id=eq.${tid}`,{method:"DELETE",prefer:"return=minimal"}),
  deleteMatchsTableau:(tid)=>sb(`tournois_potes_matchs?tournoi_id=eq.${tid}&phase=not.in.(poules,barrage)`,{method:"DELETE",prefer:"return=minimal"}),
  // Les scoreurs ouverts depuis moins de 45 min entre deux équipes de ce tournoi. Au-delà, un téléphone
  // déchargé bloquerait une cible toute la soirée ; en dessous, un vrai 501 n'aurait pas le temps de finir.
  getScoreurs:(ids)=>ids.length?sb(`live_sessions?statut=eq.en_cours&debut=gt.${Date.now()-45*60*1000}&or=(joueur1_id.in.(${ids.join(",")}),joueur2_id.in.(${ids.join(",")}))&select=id,joueur1_id,joueur2_id`):Promise.resolve([]),
  fermerScoreur:(id)=>sb(`live_sessions?id=eq.${id}`,{method:"PATCH",body:JSON.stringify({statut:"termine"}),prefer:"return=minimal"}),
  getSessions:(ids)=>sb(`live_sessions?or=(joueur1_id.in.(${ids.join(",")}),joueur2_id.in.(${ids.join(",")}))&select=joueur1_id,joueur2_id,stats_j1,stats_j2&order=debut.asc`),
  getMatch:(id)=>sb(`tournois_potes_matchs?id=eq.${id}&select=*`).then(r=>r?.[0]),
  getAmis:(id)=>sb(`amis?or=(joueur_id.eq.${id},ami_id.eq.${id})&statut=eq.accepte&select=*`),
  deleteTournoi:(id)=>sb(`tournois_potes?id=eq.${id}`,{method:"DELETE",prefer:"return=minimal"}),
};
