import { useState, useEffect, useRef } from "react";
import { SCORER } from "./theme";
import { Search, Swords, Check, X } from "lucide-react";
import { EmoIcon, EmoText } from "./icons";
import { calculerProfilBot, genererScoreBot, BOT_LUCKY_LITTLER } from "./botFleche";
import { useRaccourcis, RACCOURCIS_DEFAUT } from "./raccourcisScores";
import { calculerStatsMatch, statsParManche, BANDES } from "./statsMatch";
import { texteDernieresManches } from "./moyenneRecente";
import { verserBonusBulleFinDeMatch, bonusDejaVerseCeJour, debutDuJour, nouvelEtatBulle, XP_BULLE } from "./bulleXp";
import { BoutonPartagerComptoir } from "./partageComptoir";
import { texteContoure, epaisseurContour, FOND_CARTE_JAUNE, KEYFRAMES_CARTE_JAUNE } from "./contourTexte";

// ── Fiche d'un bot : ce qu'on MONTRE au joueur avant d'affronter ──────────────
// ⚠️ La moyenne du champion (122) est un RÉGLAGE interne du générateur, pas sa
// moyenne réalisée (~96, celle de Luke Littler). Afficher 122 serait faux.
const ficheMoyenne = (p) => (p?.source === "champion" ? 96 : Math.round(p?.moyenne || 0));

// Réussite au finish. Réelle quand on a rejoué ses volées (mode replay) ou pour
// le champion ; sinon ESTIMÉE depuis la moyenne, et on le dit.
const ficheCheckout = (p) => {
  if (typeof p?.checkoutRate === "number") return { pct: Math.round(p.checkoutRate * 100), reel: true };
  const m = ficheMoyenne(p);
  return { pct: Math.round(Math.min(45, Math.max(5, (m - 30) / 1.6))), reel: false };
};

// ⚠️ La dangerosité n'est PAS calculée ici : elle vient d'analyserJoueur, le
// même calcul que la fiche du joueur. Une première version avait inventé une
// échelle à flammes d'après la moyenne : le même joueur affichait « Régulier »
// ici et « Joueur dangereux » sur son profil.

// Un vrai duel de la table duels (pour relier sa partie live : live_sessions.duel_id).
const UUID_DUEL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES_DUEL_REEL = ["drix", "rivalite", "amical", "bull"];

// « ses 10 dernières manches », « sa dernière manche » (sans compte : « ses dernières manches »)
const texteManchesBot = (n) => (!n ? "ses dernières manches" : n === 1 ? "sa dernière manche" : `ses ${n} dernières manches`);

const ficheSource = (p) => {
  if (!p) return "";
  if (p.source === "champion") return "Calé sur les vraies stats d'un pro";
  // ⚠️ Le mode « replay » du moteur s'appelle source: "volees" (mode: "replay") :
  // tester "replay" ici affichait « estimé d'après son DRIX » à un joueur dont on
  // avait pourtant rejoué les vraies volées.
  // Le bot rejoue (ou imite) ses dernières manches de matchs DRIX : on dit combien.
  if (p.source === "volees" || p.mode === "replay") return `Rejoue ${texteManchesBot(p.manches)} de matchs DRIX (${p.volees} volées réelles)`;
  if (p.source === "stats") return `D'après ${texteManchesBot(p.manches)} de matchs DRIX (${p.volees} volées)`;
  return "Estimé d'après son DRIX — il a peu joué";
};

// Le champion n'a pas de fiche en base : dangerosité maximale, assumée, et les
// vraies stats du pro (moyenne réalisée ~96, checkout 43 %).
const ANALYSE_CHAMPION = { winRate: 100, formePct: 1, A: { avgReel: 96, checkoutPct: 43, n180: 5 },
  dangerScore: 100, dangerColor: "#ef4444", dangerLabel: "Joueur dangereux", dangerDriver: "calé sur les vraies stats d'un pro" };

// La moyenne MONTRÉE dans la liste des bots : celle de ses 10 dernières manches de matchs
// DRIX (choix de Thomas, nov. 2026 : les manches mêmes que son bot rejoue), sa forme du
// moment, plus parlante que la moyenne de toute sa carrière.
// Repli sur la moyenne générale seulement quand ce chiffre n'EXISTE pas : vue SQL pas
// encore remise à jour (pas de colonne avg_10m, bots_2_moyenne_10_manches.sql) ou champion (profil fixe). Si la colonne
// existe mais qu'il n'a aucune manche DRIX, on montre « — » plutôt que de glisser sa
// moyenne générale sous l'étiquette « 10 dernières manches ».
// La dangerosité, elle, garde la moyenne générale : c'est la même jauge que sur son profil.
const moyenneMontree = (an) => {
  const A = an?.A;
  if (A?.avg10Dispo) return { moy: A.avg10 ?? null, recente: true, n: A.n10 || 0 };
  return { moy: A?.avgReel ?? null, recente: false, n: 0 };
};
import { confirmer } from "./uiConfirm.jsx";
// Logique PURE du pavé « fléchette par fléchette » (testée : src/voleeFlechettes.test.mjs)
import {
  creerFlechette as mkFlechette, totalVolee as sommeVolee,
  verdictApresFlechette, doubleDuFinish, combinaisonAutorisee, doublesPossiblesFinish,
} from "./voleeFlechettes";
import { FriendNameInput } from "./FriendPicker";
import { retenirX01 } from "./refonte/dernierePartie";

// Moyenne (pts/volée) affichée AU CENTIÈME (2 décimales, virgule FR). "—" si absente.
const fmtMoy = (m) => (m == null || m === "" ? "—" : Number(m).toFixed(2).replace(".", ","));


// ── Confetti ──────────────────────────────────────────────────────────────────
const Confetti = () => {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width = window.innerWidth;
    const H = canvas.height = window.innerHeight;
    const cols = ["#f97316","#22c55e","#60a5fa","#a78bfa","#f59e0b","#ec4899","#ef4444","#fff","#fde047"];
    const particles = Array.from({ length: 140 }, () => ({
      x: Math.random() * W,
      y: -10 - Math.random() * 200,
      vx: (Math.random() - 0.5) * 5,
      vy: 1.5 + Math.random() * 4,
      color: cols[Math.floor(Math.random() * cols.length)],
      w: 7 + Math.random() * 9,
      h: 4 + Math.random() * 5,
      rot: Math.random() * 360,
      rotV: (Math.random() - 0.5) * 8,
      circle: Math.random() > 0.6,
      active: true, // false = ne recycle plus, continue à tomber jusqu'en bas
    }));
    // burst initial depuis le centre
    particles.slice(0, 60).forEach(p => { p.x = W / 2 + (Math.random() - 0.5) * W * 0.8; p.y = -5; });

    let running = true;
    let frame;

    const draw = () => {
      if (!running) return;
      ctx.clearRect(0, 0, W, H);
      let anyVisible = false;
      particles.forEach(p => {
        if (p.y > H + 40) {
          // Recycle si encore actif, sinon disparaît
          if (p.active) { p.y = -10; p.x = Math.random() * W; p.vy = 1.5 + Math.random() * 3; }
          else return; // hors écran et inactif → skip
        }
        p.x += p.vx; p.y += p.vy; p.rot += p.rotV; p.vy += 0.04;
        if (p.y <= H + 40) anyVisible = true;
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot * Math.PI / 180);
        ctx.fillStyle = p.color;
        if (p.circle) { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2); ctx.fill(); }
        else { ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
        ctx.restore();
      });
      // Si plus rien de visible → arrêter
      if (!anyVisible && particles.every(p => !p.active)) { running = false; ctx.clearRect(0, 0, W, H); return; }
      frame = requestAnimationFrame(draw);
    };

    draw();

    // Après 3s : stopper le recyclage → les particules tombent hors écran et disparaissent
    const tStop = setTimeout(() => { particles.forEach(p => { p.active = false; }); }, 3000);

    return () => { running = false; cancelAnimationFrame(frame); clearTimeout(tStop); };
  }, []);
  return <canvas ref={canvasRef} style={{ position:"fixed",inset:0,zIndex:9999,pointerEvents:"none" }}/>;
};

// ── Nombre animé (compte de 0 → target) ──────────────────────────────────────
const AnimCount = ({ target, duration=1400, prefix="", suffix="" }) => {
  const [val, setVal] = useState(0);
  useEffect(() => {
    let start = null;
    const step = ts => {
      if (!start) start = ts;
      const p = Math.min((ts - start) / duration, 1);
      const e = 1 - Math.pow(1 - p, 3); // ease-out cubic
      setVal(Math.round(e * target));
      if (p < 1) requestAnimationFrame(step);
    };
    const id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [target, duration]);
  return <>{prefix}{val}{suffix}</>;
};

// ── PILE OU FACE — tire au sort qui commence ──────────────────────────────────
// Une pièce avec la photo d'un joueur sur chaque face. Le gagnant est tiré AVANT
// l'animation : on calcule l'angle d'arrivée pour que la pièce s'arrête pile sur sa
// face. Sans ça, une animation « au hasard » finirait par mentir sur le résultat.
// La rotation se fait par une TRANSITION (pas des keyframes) : l'angle final change
// à chaque lancer, une keyframe CSS ne saurait pas s'y adapter.
const FacePiece = ({ j, dos = false }) => (
  <div style={{
    position:"absolute", inset:0, borderRadius:"50%", backfaceVisibility:"hidden",
    transform: dos ? "rotateY(180deg)" : "none",
    background:"radial-gradient(circle at 32% 28%, #fde68a, #f59e0b 55%, #b45309)",
    border:"5px solid #fbbf24", boxShadow:"inset 0 0 22px #78350f88",
    display:"flex", alignItems:"center", justifyContent:"center", overflow:"hidden",
  }}>
    {j?.photo
      ? <img src={j.photo} alt="" style={{ width:"78%", height:"78%", borderRadius:"50%", objectFit:"cover", border:"3px solid #78350f" }}/>
      : <span style={{ fontSize:52, fontWeight:900, color:"#78350f" }}>{(j?.nom?.[0] || "?").toUpperCase()}</span>}
  </div>
);

const PileOuFace = ({ joueurs, onFini, onFermer }) => {
  const [angle, setAngle] = useState(0);
  const [gagnant, setGagnant] = useState(null);   // index une fois la pièce posée
  const choixRef = useRef(null);

  useEffect(() => {
    const choix = Math.random() < 0.5 ? 0 : 1;     // le tirage, une seule fois
    choixRef.current = choix;
    const final = 360 * 5 + (choix === 1 ? 180 : 0);   // 5 tours + demi-tour si c'est le 2e
    // ⚠️ Téléphone réglé sur « réduire les animations » : l'appli impose partout
    // `transition-duration:.001ms !important` (le <style> de Nav). La pièce saute alors
    // à son angle final dès la 1re image — soit elle montre le gagnant 2,4 s AVANT
    // qu'on l'annonce, soit elle ne bouge pas du tout et l'écran a l'air planté, sans
    // bouton pour sortir. Dans ce cas on annonce TOUT DE SUITE : pas de faux suspense.
    const reduit = !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduit) { setAngle(final); setGagnant(choix); return undefined; }
    const id = requestAnimationFrame(() => setAngle(final));
    const fin = setTimeout(() => setGagnant(choix), 2400);   // filet : voir aussi onTransitionEnd
    return () => { cancelAnimationFrame(id); clearTimeout(fin); };
  }, []);

  const nomGagnant = gagnant != null ? (joueurs[gagnant]?.nom || `Joueur ${gagnant + 1}`) : "";

  return (
    <div style={{ position:"fixed", inset:0, zIndex:100000, background:"#000000ee",
      display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:24 }}>
      <style>{`@keyframes pofPop{from{opacity:0;transform:translateY(14px) scale(.9)}to{opacity:1;transform:none}}`}</style>

      <div style={{ fontSize:13, fontWeight:800, color:"#fbbf24", letterSpacing:2, marginBottom:26 }}>
        {gagnant == null ? "PILE OU FACE…" : "ET C'EST…"}
      </div>

      {/* perspective sur le PARENT, preserve-3d sur la pièce : sans les deux, la pièce
          resterait plate et on ne verrait jamais le dos tourner. */}
      <div style={{ perspective:900 }}>
        {/* L'annonce suit la VRAIE fin de la rotation ; le setTimeout ne sert que de filet
            si l'événement n'arrive pas (onglet mis en arrière-plan, transition sautée…). */}
        <div onTransitionEnd={() => { if (choixRef.current != null) setGagnant(choixRef.current); }}
          style={{
          width:190, height:190, position:"relative", transformStyle:"preserve-3d",
          transform:`rotateY(${angle}deg)`,
          transition:"transform 2.4s cubic-bezier(.17,.85,.3,1)",
        }}>
          <FacePiece j={joueurs[0]}/>
          <FacePiece j={joueurs[1]} dos/>
        </div>
      </div>

      <div style={{ height:96, marginTop:28, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center" }}>
        {gagnant == null ? (
          <div style={{ color:"#94a3b8", fontSize:14 }}>La pièce tourne…</div>
        ) : (
          <div style={{ textAlign:"center", animation:"pofPop .3s ease-out both" }}>
            <div style={{ fontWeight:900, fontSize:26, color:"#fbbf24", marginBottom:4 }}>{nomGagnant}</div>
            <div style={{ color:"#f1f5f9", fontSize:15, fontWeight:700 }}>commence la partie 🎯</div>
          </div>
        )}
      </div>

      {gagnant != null && (
        <div style={{ display:"flex", flexDirection:"column", gap:10, width:"100%", maxWidth:330, marginTop:8 }}>
          <button onClick={() => onFini(gagnant)}
            style={{ width:"100%", padding:"16px", borderRadius:14, border:"none", fontWeight:900, fontSize:17,
              cursor:"pointer", background:"linear-gradient(135deg,#f97316,#ea580c)", color:"#fff", touchAction:"manipulation" }}>
            C'est parti 🎯
          </button>
          <button onClick={onFermer}
            style={{ background:"none", border:"none", color:"#94a3b8", fontSize:13, cursor:"pointer", padding:8, touchAction:"manipulation" }}>
            Annuler — choisir à la main
          </button>
        </div>
      )}
    </div>
  );
};

// ── Écran de fin (composant séparé pour pouvoir utiliser des hooks) ────────────
const SB_URL_J = "https://secuyejzngzhnnuweuwm.supabase.co";
const SB_KEY_J = "sb_publishable_kx6R8ywhyheCFwYMlYwSdA_L9MfqWyC";

const FinScreen = ({ gagnant, duel, drixData, drixBreakdown=null, modeDuel, moyenne, demarrer, quitterPartie, onRejouer=null, joueurs: joueursData=[], manchesDetail=[], premierALaBulle=0, manchesAGagner=null, publierBot=null, etatPublication="attente", partageLibre=null, joueurConnecte=null }) => {
  const [show, setShow] = useState(false);
  const [drixShow, setDrixShow] = useState(false);
  const [winnerPhoto, setWinnerPhoto] = useState(null);
  const [loserPhoto, setLoserPhoto]   = useState(null);
  const [showStats, setShowStats] = useState(false);
  const [showShareToast, setShowShareToast] = useState(false);

  useEffect(() => {
    setShow(true);
    const t = setTimeout(() => setDrixShow(true), 800);
    // Fetch les photos des deux joueurs si en mode duel
    if (modeDuel && duel) {
      const wId = gagnant?.nom === duel.challenger_pseudo ? duel.challenger_id : duel.defie_id;
      const lId = gagnant?.nom === duel.challenger_pseudo ? duel.defie_id      : duel.challenger_id;
      if (wId) {
        fetch(`${SB_URL_J}/rest/v1/joueurs?id=eq.${wId}&select=photo`, {
          headers: { apikey: SB_KEY_J, Authorization: `Bearer ${SB_KEY_J}` }
        }).then(r => r.json()).then(d => { if (d?.[0]?.photo) setWinnerPhoto(d[0].photo); }).catch(() => {});
      }
      if (lId) {
        fetch(`${SB_URL_J}/rest/v1/joueurs?id=eq.${lId}&select=photo`, {
          headers: { apikey: SB_KEY_J, Authorization: `Bearer ${SB_KEY_J}` }
        }).then(r => r.json()).then(d => { if (d?.[0]?.photo) setLoserPhoto(d[0].photo); }).catch(() => {});
      }
    }
    return () => clearTimeout(t);
  }, []);

  const gagnantIsChallenger = gagnant?.nom === duel?.challenger_pseudo;
  const dxGagnant = drixData ? (gagnantIsChallenger ? drixData.challenger : drixData.defie) : null;
  const dxPerdant = drixData ? (gagnantIsChallenger ? drixData.defie : drixData.challenger) : null;

  // ── Stats helpers ──────────────────────────────────────────────────────────
  const computeStats = (j) => {
    const tours = j?.tours || [];
    const moy = j?.flechettes > 0 ? Math.round((j.totalPoints / j.flechettes) * 3 * 10) / 10 : 0;
    return {
      moy,
      nb180:   tours.filter(v=>v===180).length,
      nb140:   tours.filter(v=>v>=140&&v<180).length,
      nb100:   tours.filter(v=>v>=100&&v<140).length,
      nb80:    tours.filter(v=>v>=80&&v<100).length,
      nb60:    tours.filter(v=>v>=60&&v<80).length,
      bestVolee: tours.length > 0 ? Math.max(...tours) : 0,
    };
  };

  // Reconstruit j0/j1 depuis joueursData ou fallback depuis duel+gagnant
  const j0 = joueursData[0] || { nom: duel?.challenger_pseudo||"Joueur 1", manchesGagnees:0, tours:[], flechettes:0, totalPoints:0 };
  const j1 = joueursData[1] || { nom: duel?.defie_pseudo||"Joueur 2", manchesGagnees:0, tours:[], flechettes:0, totalPoints:0 };
  const s0 = computeStats(j0);
  const s1 = computeStats(j1);
  // Fiche détaillée (First 9, tranches, checkout, keep/break…) — tout est recalculé à partir
  // des volées et du détail des manches, rien n'est stocké en plus (voir src/statsMatch.js).
  const [d0, d1] = calculerStatsMatch({ joueurs: [j0, j1], manches: manchesDetail, premierALaBulle });
  const pct1 = (v) => Math.round((v || 0) * 10) / 10;
  const fraction = (o) => `${pct1(o?.pct)}%` + (o?.total ? ` (${o.gagnes ?? o.reussis}/${o.total ?? o.tentatives})` : "");
  const checkoutTxt = (o) => (o?.tentatives ? `${pct1(o.pct)}% (${o.reussis}/${o.tentatives})` : "—");
  const gagnantIdx = gagnant?.nom === j0.nom ? 0 : 1;
  // Nom du perdant. On part du duel officiel quand il existe, SINON des joueurs réellement
  // présents dans la partie : sans ce repli, une partie contre un bot (ou une partie libre)
  // n'a pas de `duel`, et le partage WhatsApp affichait « face à — ».
  const perdantNom = (gagnantIsChallenger ? duel?.defie_pseudo : duel?.challenger_pseudo)
    || (gagnantIdx === 0 ? j1?.nom : j0?.nom) || "";

  const hi = (a, b, highIsBetter=true) => {
    if (a === b || a == null || b == null) return -1;
    return highIsBetter ? (a > b ? 0 : 1) : (a < b ? 0 : 1);
  };

  const StatRow = ({ label, v0, v1, h=-1 }) => (
    <div style={{ display:"grid", gridTemplateColumns:"1fr 110px 1fr", alignItems:"center", padding:"7px 0", borderBottom:"1px solid #1e1e2e" }}>
      <div style={{ textAlign:"right", fontWeight: h===0?"900":"500", color: h===0?"#22c55e":"#e2e8f0", fontSize:14 }}>{v0 ?? "—"}</div>
      <div style={{ textAlign:"center", fontSize:11, color:"#64748b" }}>{label}</div>
      <div style={{ textAlign:"left", fontWeight: h===1?"900":"500", color: h===1?"#22c55e":"#e2e8f0", fontSize:14 }}>{v1 ?? "—"}</div>
    </div>
  );

  // ── Highlights du match ────────────────────────────────────────────────────
  const bestVolee = Math.max(s0.bestVolee||0, s1.bestVolee||0);
  const bestMoy   = Math.max(s0.moy||0, s1.moy||0);
  const bestFinish = manchesDetail.reduce((m,x)=>{
    const f = x.winner_finish ? parseInt(x.winner_finish) : 0;
    return Math.max(m, f||0);
  }, 0);
  const score = `${gagnantIdx===0?j0.manchesGagnees:j1.manchesGagnees} – ${gagnantIdx===0?j1.manchesGagnees:j0.manchesGagnees}`;

  // ── Analyse IA dynamique ───────────────────────────────────────────────────
  const analyseIA = (() => {
    const winner = gagnantIdx===0 ? j0 : j1;
    const loser  = gagnantIdx===0 ? j1 : j0;
    const winMoy = gagnantIdx===0 ? s0.moy : s1.moy;
    const loseMoy = gagnantIdx===0 ? s1.moy : s0.moy;
    const winM = winner.manchesGagnees||0;
    const loseM = loser.manchesGagnees||0;
    const ecart = winM - loseM;
    if (ecart >= 3 && winMoy > 70) return { emoji:"🔥", text:`${winner.nom} a dominé de bout en bout avec une moyenne exceptionnelle.` };
    if (ecart >= 3) return { emoji:"⚡", text:`${winner.nom} n'a laissé aucune chance à ${loser.nom}.` };
    if (ecart === 1 && winM >= 3) return { emoji:"⚔️", text:`Match très serré, tout s'est joué dans la dernière manche.` };
    if (bestFinish >= 100) return { emoji:"🎯", text:`Finish de classe à ${bestFinish}. Du grand art.` };
    if (winMoy > loseMoy * 1.2) return { emoji:"💎", text:`${winner.nom} a aligné les volées de qualité.` };
    if (loseM > 0 && winM - loseM <= 1) return { emoji:"💀", text:`${loser.nom} a craqué dans les moments clés.` };
    return { emoji:"🏆", text:`Belle victoire de ${winner.nom}. Que la revanche commence.` };
  })();

  // ── Bonus chips (gagnant + perdant) ────────────────────────────────────────
  const winnerBonuses = drixBreakdown ? (gagnantIsChallenger ? drixBreakdown.challenger.bonus : drixBreakdown.defie.bonus) : null;
  const loserBonuses  = drixBreakdown ? (gagnantIsChallenger ? drixBreakdown.defie.bonus      : drixBreakdown.challenger.bonus) : null;
  const winnerTotal   = drixBreakdown ? Math.abs((gagnantIsChallenger ? drixBreakdown.challenger.totalVariation : drixBreakdown.defie.totalVariation)) : (dxGagnant?.gain || 0);
  const loserTotal    = drixBreakdown ? Math.abs((gagnantIsChallenger ? drixBreakdown.defie.totalVariation     : drixBreakdown.challenger.totalVariation)) : (dxPerdant?.perte || 0);
  const loserSign     = drixBreakdown ? ((gagnantIsChallenger ? drixBreakdown.defie.totalVariation : drixBreakdown.challenger.totalVariation) >= 0) : false;
  const hasAnyBonus = (b) => b && ((b.bonusManches||0)>0 || (b.nbGrossesVolees||0)>0 || (b.nbGrosFinish||0)>0);
  const winnerHasBonus = hasAnyBonus(winnerBonuses);
  const loserHasBonus  = hasAnyBonus(loserBonuses);
  // XP gagné par le match (les performances 180/finish/moyenne sont désormais versées en XP, pas en DRIX)
  const winnerXp = drixBreakdown ? (gagnantIsChallenger ? drixBreakdown.challenger.xp : drixBreakdown.defie.xp) : null;
  const loserXp  = drixBreakdown ? (gagnantIsChallenger ? drixBreakdown.defie.xp      : drixBreakdown.challenger.xp) : null;

  // Partage WhatsApp — ouvre WhatsApp avec un résumé du match
  const partagerWhatsApp = () => {
    const winnerNom = gagnant?.nom || "—";
    const loserNom = perdantNom || "—";
    const scoreW = gagnantIdx === 0 ? j0.manchesGagnees : j1.manchesGagnees;
    const scoreL = gagnantIdx === 0 ? j1.manchesGagnees : j0.manchesGagnees;
    const moyW = moyenne(gagnant);
    const drixLine = modeDuel && duel?.type !== "amical" && winnerTotal > 0
      ? `\n💎 *+${winnerTotal} DRIX* pour ${winnerNom}`
      : "";
    const finishLine = bestFinish ? `\n🎯 Meilleur finish : ${bestFinish}` : "";
    const voleeLine  = bestVolee  ? `\n🔥 Plus grosse volée : ${bestVolee}` : "";
    const appUrl = (typeof window !== "undefined" && window.location?.origin) || "https://dartpoint.netlify.app";

    const text =
      `🎯 *DartPoint — Résultat du match*\n\n` +
      `🏆 *${winnerNom}* l'emporte ${scoreW}–${scoreL} face à ${loserNom}\n` +
      `📊 Moyenne : ${moyW}` +
      finishLine + voleeLine + drixLine +
      `\n\n🍻 Rejoins-moi sur DartPoint pour suivre nos duels :\n${appUrl}`;

    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    try {
      window.open(waUrl, "_blank", "noopener,noreferrer");
    } catch {
      setShowShareToast(true);
      setTimeout(()=>setShowShareToast(false), 2200);
    }
  };

  return (
    <div style={{ maxWidth:520,margin:"0 auto",padding:"12px 14px 80px",fontFamily:"Inter,sans-serif",position:"relative",zIndex:1 }}>
      <Confetti/>
      <style>{`
        @keyframes finHeroIn   { 0%{opacity:0;transform:translateY(-12px) scale(.9)} 60%{transform:translateY(2px) scale(1.04)} 100%{opacity:1;transform:translateY(0) scale(1)} }
        @keyframes finTitleGlow{ 0%,100%{text-shadow:0 0 24px #fbbf2466,0 0 48px #f9731644} 50%{text-shadow:0 0 36px #fbbf24cc,0 0 72px #f97316aa} }
        @keyframes finScoreIn  { 0%{opacity:0;transform:scale(.4)} 70%{transform:scale(1.15)} 100%{opacity:1;transform:scale(1)} }
        @keyframes finAvatarIn { 0%{opacity:0;transform:translateY(20px) scale(.8)} 100%{opacity:1;transform:translateY(0) scale(1)} }
        @keyframes finCardIn   { 0%{opacity:0;transform:translateY(14px)} 100%{opacity:1;transform:translateY(0)} }
        @keyframes finRejouerGlow { 0%,100%{box-shadow:0 0 18px #f9731555,0 4px 20px #ea580c44} 50%{box-shadow:0 0 48px #f97316dd,0 6px 36px #ea580caa} }
        @keyframes finCheckPop { 0%{transform:scale(0) rotate(-90deg)} 60%{transform:scale(1.3) rotate(10deg)} 100%{transform:scale(1) rotate(0)} }
        @keyframes finBgPulse  { 0%,100%{opacity:.4} 50%{opacity:.7} }
        @keyframes finChipIn   { 0%{opacity:0;transform:translateX(-12px)} 100%{opacity:1;transform:translateX(0)} }
        @keyframes finSwords   { 0%,100%{transform:rotate(-8deg) scale(1)} 50%{transform:rotate(8deg) scale(1.1)} }
        @keyframes finShine    { 0%{transform:translateX(-120%) skewX(-18deg)} 60%,100%{transform:translateX(320%) skewX(-18deg)} }
        @keyframes finProgBar  { from{width:0} }
      `}</style>

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* 1. HERO VICTOIRE — Titre énorme avec glow                          */}
      {/* ════════════════════════════════════════════════════════════════ */}
      <div style={{
        position:"relative", overflow:"hidden", borderRadius:24, padding:"24px 16px 18px",
        marginBottom:14, textAlign:"center",
        background:"radial-gradient(ellipse at center top, #14532d 0%, #052010 60%, #0a0a0a 100%)",
        border:"1px solid #22c55e44",
        boxShadow:"0 0 60px #22c55e22, inset 0 1px 0 #ffffff14",
        animation:"finHeroIn .7s cubic-bezier(.34,1.56,.64,1) both",
      }}>
        {/* Orbes lumineuses fond */}
        <div style={{ position:"absolute",top:-40,left:"30%",width:160,height:160,borderRadius:"50%",background:"radial-gradient(circle,#fbbf2433,transparent 70%)",animation:"finBgPulse 3s ease-in-out infinite",pointerEvents:"none" }}/>
        <div style={{ position:"absolute",bottom:-40,right:"20%",width:140,height:140,borderRadius:"50%",background:"radial-gradient(circle,#22c55e33,transparent 70%)",animation:"finBgPulse 3.5s ease-in-out infinite",pointerEvents:"none" }}/>
        {/* Shine balayage */}
        <div style={{ position:"absolute",top:0,left:0,bottom:0,width:120,background:"linear-gradient(90deg,transparent,#ffffff1a,transparent)",animation:"finShine 5s ease-in-out infinite",pointerEvents:"none" }}/>

        {/* Trophée */}
        <div style={{ marginBottom:6, animation:"finAvatarIn .6s .15s both", filter:"drop-shadow(0 0 16px #fbbf24cc)", display:"flex", justifyContent:"center" }}><EmoIcon e="🏆" size={54} color="#fbbf24"/></div>

        {/* Titre VICTOIRE */}
        <div style={{
          fontWeight:900, fontSize:42, lineHeight:1, letterSpacing:4,
          background:"linear-gradient(180deg,#fde047,#f97316)",
          WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent",
          animation:"finTitleGlow 2.6s ease-in-out infinite",
        }}>VICTOIRE</div>

        {/* Nom gagnant */}
        <div style={{ fontWeight:800, fontSize:20, color:"#fff", marginTop:8, letterSpacing:.5 }}>{gagnant?.nom}</div>

        {/* Score central — gros */}
        <div style={{ marginTop:14, display:"flex", alignItems:"center", justifyContent:"center", gap:18, animation:"finScoreIn .8s .35s cubic-bezier(.34,1.56,.64,1) both" }}>
          <div style={{ fontSize:54, fontWeight:900, color:"#fff", lineHeight:1, fontVariantNumeric:"tabular-nums", textShadow:"0 0 24px #22c55e66" }}>
            {gagnantIdx===0 ? j0.manchesGagnees : j1.manchesGagnees}
          </div>
          <div style={{ animation:"finSwords 1.4s ease-in-out infinite", filter:"drop-shadow(0 0 8px #fbbf24cc)" }}>
            <Swords size={28} color="#fbbf24"/>
          </div>
          <div style={{ fontSize:54, fontWeight:900, color:"#475569", lineHeight:1, fontVariantNumeric:"tabular-nums" }}>
            {gagnantIdx===0 ? j1.manchesGagnees : j0.manchesGagnees}
          </div>
        </div>
        <div style={{ fontSize:10, fontWeight:700, color:"#86efac", letterSpacing:2, marginTop:6, textTransform:"uppercase" }}>{/* En partie libre `duel` est vide : on affichait « 3 » par défaut même pour un match en 1 manche */}
          {(() => { const n = manchesAGagner || duel?.manches || 1; return `Score final · Premier à ${n} manche${n > 1 ? "s" : ""}`; })()}</div>
      </div>

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* 2. AVATARS PREMIUM — Gagnant vs Perdant                            */}
      {/* ════════════════════════════════════════════════════════════════ */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr auto 1fr", gap:8, alignItems:"center", marginBottom:14, animation:"finCardIn .5s .4s both" }}>
        {/* Gagnant */}
        <div style={{ textAlign:"center", animation:"finAvatarIn .5s .5s both" }}>
          <div style={{ position:"relative", display:"inline-block", marginBottom:6 }}>
            <div style={{ width:78, height:78, borderRadius:"50%", border:"3px solid #22c55e", overflow:"hidden", boxShadow:"0 0 30px #22c55e88, inset 0 0 16px #22c55e33", background:"#0f1a0f", display:"flex", alignItems:"center", justifyContent:"center" }}>
              {winnerPhoto
                ? <img src={winnerPhoto} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/>
                : <EmoIcon e="🏆" size={32} color="#fbbf24"/>}
            </div>
            <div style={{ position:"absolute", bottom:-6, left:"50%", transform:"translateX(-50%)", background:"linear-gradient(135deg,#22c55e,#16a34a)", borderRadius:8, padding:"3px 10px", fontSize:9, fontWeight:900, color:"#0a0a0a", whiteSpace:"nowrap", letterSpacing:.6, boxShadow:"0 4px 12px #22c55e66" }}><EmoText s="🏆 GAGNANT" size={9} gap={3}/></div>
          </div>
          <div style={{ marginTop:10, fontWeight:900, fontSize:14, color:"#fff", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{gagnant?.nom}</div>
        </div>

        {/* VS */}
        <div style={{ textAlign:"center", padding:"0 4px" }}>
          <div style={{ width:38, height:38, borderRadius:"50%", background:"linear-gradient(135deg,#fbbf24,#f97316)", display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto", boxShadow:"0 0 20px #fbbf2488", animation:"finSwords 1.6s ease-in-out infinite" }}>
            <Swords size={16} color="#0a0a0a"/>
          </div>
          <div style={{ fontSize:9, fontWeight:900, color:"#fbbf24", letterSpacing:2, marginTop:5 }}>VS</div>
        </div>

        {/* Perdant */}
        <div style={{ textAlign:"center", animation:"finAvatarIn .5s .65s both" }}>
          <div style={{ position:"relative", display:"inline-block", marginBottom:6 }}>
            <div style={{ width:78, height:78, borderRadius:"50%", border:"3px solid #ef4444", overflow:"hidden", boxShadow:"0 0 24px #ef444466", background:"#1a0a0a", display:"flex", alignItems:"center", justifyContent:"center", opacity:.85, filter:"grayscale(.3)" }}>
              {loserPhoto
                ? <img src={loserPhoto} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/>
                : <EmoIcon e="💔" size={32} color="#ef4444"/>}
            </div>
            <div style={{ position:"absolute", bottom:-6, left:"50%", transform:"translateX(-50%)", background:"linear-gradient(135deg,#ef4444,#b91c1c)", borderRadius:8, padding:"3px 10px", fontSize:9, fontWeight:900, color:"#fff", whiteSpace:"nowrap", letterSpacing:.6, boxShadow:"0 4px 12px #ef444466" }}><EmoText s="💔 PERDANT" size={9} gap={3}/></div>
          </div>
          <div style={{ marginTop:10, fontWeight:800, fontSize:14, color:"#94a3b8", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{perdantNom||"—"}</div>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* 3. MINI STATS CARTES PREMIUM                                       */}
      {/* ════════════════════════════════════════════════════════════════ */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:8, marginBottom:14, animation:"finCardIn .5s .55s both" }}>
        {[
          { icon:"🎯", label:"Moyenne", val:moyenne(gagnant), col:"#22c55e" },
          { icon:"⚡", label:"Fléchettes", val:gagnant?.flechettes||0, col:"#f97316" },
          { icon:"🔥", label:"Tours", val:gagnant?.tours?.length||0, col:"#a78bfa" },
        ].map(s => (
          <div key={s.label} style={{ background:"linear-gradient(135deg,#0f0f1a,#0a0a14)", border:`1px solid ${s.col}33`, borderRadius:14, padding:"12px 8px", textAlign:"center", boxShadow:`0 0 18px ${s.col}11, inset 0 1px 0 #ffffff08` }}>
            <div style={{ marginBottom:3, filter:`drop-shadow(0 0 6px ${s.col}66)`, display:"flex", justifyContent:"center" }}><EmoIcon e={s.icon} size={18} color={s.col}/></div>
            <div style={{ fontSize:20, fontWeight:900, color:s.col, lineHeight:1, fontVariantNumeric:"tabular-nums" }}>{s.val}</div>
            <div style={{ fontSize:9, color:"#64748b", fontWeight:700, letterSpacing:1, marginTop:3, textTransform:"uppercase" }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* 4. SECTION DRIX — Cartes visuelles gagnant/perdant                */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {modeDuel && duel?.type !== "amical" && (drixData || drixBreakdown) && (
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:14, animation:"finCardIn .5s .7s both" }}>
          {/* Gagnant */}
          <div style={{ position:"relative", overflow:"hidden", background:"linear-gradient(135deg,#14532d,#0f1a0f)", border:"1px solid #22c55e55", borderRadius:16, padding:"14px 10px 12px", textAlign:"center", boxShadow:"0 0 28px #22c55e22, inset 0 1px 0 #ffffff14" }}>
            <div style={{ position:"absolute", inset:0, background:"radial-gradient(ellipse at top, #22c55e22, transparent 70%)", pointerEvents:"none" }}/>
            <div style={{ position:"relative", marginBottom:2, display:"flex", justifyContent:"center" }}><EmoIcon e="🔥" size={18} color="#f97316"/></div>
            <div style={{ position:"relative", fontSize:30, fontWeight:900, color:"#4ade80", lineHeight:1, textShadow:"0 0 12px #22c55e88" }}>
              +<AnimCount target={winnerTotal} duration={1600}/>
            </div>
            <div style={{ position:"relative", fontSize:11, color:"#86efac", fontWeight:800, marginTop:4, letterSpacing:1 }}>DRIX GAGNÉS</div>
          </div>
          {/* Perdant */}
          <div style={{ position:"relative", overflow:"hidden", background:"linear-gradient(135deg,#1a0a0a,#0f0608)", border:"1px solid #ef444444", borderRadius:16, padding:"14px 10px 12px", textAlign:"center" }}>
            <div style={{ position:"absolute", inset:0, background:"radial-gradient(ellipse at top, #ef444411, transparent 70%)", pointerEvents:"none" }}/>
            <div style={{ position:"relative", marginBottom:2, display:"flex", justifyContent:"center" }}><EmoIcon e={loserSign?"🔥":"💔"} size={18} color={loserSign?"#f97316":"#ef4444"}/></div>
            <div style={{ position:"relative", fontSize:30, fontWeight:900, color:loserSign?"#4ade80":"#fca5a5", lineHeight:1 }}>
              {loserSign?"+":"−"}<AnimCount target={loserTotal} duration={1600}/>
            </div>
            <div style={{ position:"relative", fontSize:11, color:loserSign?"#86efac":"#fca5a5", fontWeight:800, marginTop:4, letterSpacing:1 }}>{loserSign?"DRIX GAGNÉS":"DRIX PERDUS"}</div>
          </div>
        </div>
      )}

      {/* Cas partie amicale — célébration premium, sans DRIX */}
      {modeDuel && duel?.type === "amical" && (
        <div style={{
          position:"relative", overflow:"hidden",
          background:"linear-gradient(135deg,#1a0f2e,#0f0a1a)",
          border:"1px solid #a78bfa55", borderRadius:16,
          padding:"16px 14px 14px", marginBottom:14,
          boxShadow:"0 0 28px #a78bfa22, inset 0 1px 0 #ffffff14",
          animation:"finCardIn .5s .7s both",
        }}>
          {/* Orbes */}
          <div style={{ position:"absolute",top:-30,left:"20%",width:120,height:120,borderRadius:"50%",background:"radial-gradient(circle,#a78bfa33,transparent 70%)",pointerEvents:"none" }}/>
          <div style={{ position:"absolute",bottom:-30,right:"15%",width:100,height:100,borderRadius:"50%",background:"radial-gradient(circle,#f9731622,transparent 70%)",pointerEvents:"none" }}/>
          {/* Shine */}
          <div style={{ position:"absolute",top:0,left:0,bottom:0,width:80,background:"linear-gradient(90deg,transparent,#ffffff15,transparent)",animation:"finShine 4.5s ease-in-out infinite",pointerEvents:"none" }}/>

          <div style={{ position:"relative", display:"flex", alignItems:"center", gap:14 }}>
            {/* Icône */}
            <div style={{ width:54,height:54,borderRadius:14,background:"linear-gradient(135deg,#7c3aed,#a78bfa)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,boxShadow:"0 0 22px #a78bfa55" }}><EmoIcon e="🤝" size={28} color="#fff"/></div>
            {/* Texte */}
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontSize:10,fontWeight:800,color:"#a78bfa",letterSpacing:2,textTransform:"uppercase",marginBottom:3 }}>Partie amicale</div>
              <div style={{ fontSize:16,fontWeight:900,color:"#fff",lineHeight:1.15 }}>Match enregistré · sans DRIX</div>
              <div style={{ fontSize:11,color:"#94a3b8",marginTop:3 }}>Le résultat compte dans tes stats, mais le classement n'est pas impacté</div>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* 5. BONUS DE PERFORMANCE — Chips pour les 2 joueurs                */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {modeDuel && (winnerHasBonus || loserHasBonus) && (() => {
        const BonusChips = ({ b, delay=0 }) => (
          <div style={{ display:"flex", flexWrap:"wrap", gap:6, justifyContent:"center" }}>
            {b.bonusManches > 0 && (
              <div style={{ background:"#1a1200", border:"1px solid #f59e0b55", borderRadius:10, padding:"6px 10px", display:"flex", alignItems:"center", gap:6, animation:`finChipIn .4s ${delay}s both` }}>
                <EmoIcon e="💎" size={15} color="#a78bfa"/>
                <div>
                  <div style={{ fontSize:11, fontWeight:700, color:"#fbbf24", lineHeight:1 }}>+{b.bonusManches} DRIX</div>
                  <div style={{ fontSize:9, color:"#92400e", marginTop:2 }}>{b.bonusManches/5} manche(s)</div>
                </div>
              </div>
            )}
            {b.nbGrossesVolees > 0 && (
              <div style={{ background:"#1a0a00", border:"1px solid #f9731655", borderRadius:10, padding:"6px 10px", display:"flex", alignItems:"center", gap:6, animation:`finChipIn .4s ${delay+0.1}s both` }}>
                <EmoIcon e="🔥" size={15} color="#f97316"/>
                <div>
                  <div style={{ fontSize:11, fontWeight:700, color:"#f97316", lineHeight:1 }}>+{b.bonusVolees} DRIX</div>
                  <div style={{ fontSize:9, color:"#9a3412", marginTop:2 }}>{b.nbGrossesVolees} grosse(s) volée(s)</div>
                </div>
              </div>
            )}
            {b.nbGrosFinish > 0 && (
              <div style={{ background:"#0a0014", border:"1px solid #a78bfa55", borderRadius:10, padding:"6px 10px", display:"flex", alignItems:"center", gap:6, animation:`finChipIn .4s ${delay+0.2}s both` }}>
                <EmoIcon e="🏆" size={15} color="#fbbf24"/>
                <div>
                  <div style={{ fontSize:11, fontWeight:700, color:"#a78bfa", lineHeight:1 }}>+{b.bonusFinish} DRIX</div>
                  <div style={{ fontSize:9, color:"#6b21a8", marginTop:2 }}>{b.nbGrosFinish} gros finish</div>
                </div>
              </div>
            )}
          </div>
        );
        const winnerNom = gagnant?.nom;
        return (
          <div style={{ marginBottom:14, animation:"finCardIn .5s .85s both" }}>
            <div style={{ fontSize:10, fontWeight:800, color:"#64748b", letterSpacing:2, marginBottom:8, textTransform:"uppercase", textAlign:"center", display:"flex", alignItems:"center", justifyContent:"center", gap:5 }}><EmoIcon e="⭐" size={11}/>Bonus de performance</div>
            {/* Deux colonnes si les 2 joueurs ont des bonus, sinon 1 colonne */}
            {(winnerHasBonus && loserHasBonus) ? (
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
                <div style={{ background:"#0f1a0f", border:"1px solid #22c55e33", borderRadius:12, padding:"10px 8px" }}>
                  <div style={{ fontSize:10, fontWeight:800, color:"#86efac", textAlign:"center", marginBottom:6, display:"flex", alignItems:"center", justifyContent:"center", gap:4 }}><EmoIcon e="🏆" size={11} color="#86efac"/>{winnerNom}</div>
                  <BonusChips b={winnerBonuses} delay={0.9}/>
                </div>
                <div style={{ background:"#1a0a0a", border:"1px solid #ef444433", borderRadius:12, padding:"10px 8px" }}>
                  <div style={{ fontSize:10, fontWeight:800, color:"#fca5a5", textAlign:"center", marginBottom:6, display:"flex", alignItems:"center", justifyContent:"center", gap:4 }}><EmoIcon e="💔" size={11} color="#fca5a5"/>{perdantNom}</div>
                  <BonusChips b={loserBonuses} delay={1.0}/>
                </div>
              </div>
            ) : winnerHasBonus ? (
              <div style={{ background:"#0f1a0f", border:"1px solid #22c55e33", borderRadius:12, padding:"10px 8px" }}>
                <div style={{ fontSize:10, fontWeight:800, color:"#86efac", textAlign:"center", marginBottom:6, display:"flex", alignItems:"center", justifyContent:"center", gap:4 }}><EmoIcon e="🏆" size={11} color="#86efac"/>{winnerNom}</div>
                <BonusChips b={winnerBonuses} delay={0.9}/>
              </div>
            ) : (
              <div style={{ background:"#1a0a0a", border:"1px solid #ef444433", borderRadius:12, padding:"10px 8px" }}>
                <div style={{ fontSize:10, fontWeight:800, color:"#fca5a5", textAlign:"center", marginBottom:6, display:"flex", alignItems:"center", justifyContent:"center", gap:4 }}><EmoIcon e="💔" size={11} color="#fca5a5"/>{perdantNom}</div>
                <BonusChips b={loserBonuses} delay={0.9}/>
              </div>
            )}
          </div>
        );
      })()}

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* 5bis. XP GAGNÉ — total + détail (180, finishes, moyenne, manches…) */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {modeDuel && ((winnerXp?.total || 0) > 0 || (loserXp?.total || 0) > 0) && (() => {
        const XpCard = ({ nom, xp, sub }) => (
          <div style={{ background:`${sub}0d`, border:`1px solid ${sub}33`, borderRadius:12, padding:"10px 9px" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:6, marginBottom:6 }}>
              <span style={{ fontSize:10, fontWeight:800, color:sub, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{nom}</span>
              <span style={{ fontSize:14, fontWeight:900, color:"#fbbf24", fontVariantNumeric:"tabular-nums", flexShrink:0 }}>+{xp?.total||0} XP</span>
            </div>
            {(xp?.lines||[]).map((ln,i)=>(
              <div key={i} style={{ display:"flex", justifyContent:"space-between", fontSize:9.5, padding:"1.5px 0", color:"#94a3b8", gap:6 }}>
                <span style={{ overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{ln.label}</span>
                <span style={{ fontWeight:700, color:"#fbbf24", flexShrink:0 }}>+{ln.xp}</span>
              </div>
            ))}
          </div>
        );
        return (
          <div style={{ marginBottom:14, animation:"finCardIn .5s .85s both" }}>
            <div style={{ fontSize:10, fontWeight:800, color:"#fbbf24", letterSpacing:2, marginBottom:8, textTransform:"uppercase", textAlign:"center", display:"flex", alignItems:"center", justifyContent:"center", gap:5 }}><EmoIcon e="⭐" size={11}/>XP gagné</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
              <XpCard nom={gagnant?.nom} xp={winnerXp} sub="#22c55e"/>
              <XpCard nom={perdantNom} xp={loserXp} sub="#ef4444"/>
            </div>
          </div>
        );
      })()}

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* 6. PLUS DE STATS (fiche détaillée) puis HIGHLIGHTS DU MATCH       */}
      {/* ════════════════════════════════════════════════════════════════ */}
      <button onClick={()=>setShowStats(true)}
        style={{ width:"100%", padding:"12px 10px", borderRadius:14, border:"1px solid #fbbf2455", marginBottom:14,
          background:"linear-gradient(135deg,#1a1200,#2a1a00)", color:"#fbbf24", fontWeight:800, fontSize:13.5,
          cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:8,
          touchAction:"manipulation", animation:"finCardIn .5s .95s both" }}>
        <EmoIcon e="📊" size={16} color="#fbbf24"/>
        <span>Plus de stats</span>
        <span style={{ fontSize:12, color:"#a16207" }}>▾</span>
      </button>

      <div style={{ background:"linear-gradient(135deg,#0a0a14,#050510)", border:"1px solid #ffffff10", borderRadius:14, padding:"12px 14px", marginBottom:14, animation:"finCardIn .5s 1s both" }}>
        <div style={{ fontSize:10, fontWeight:800, color:"#64748b", letterSpacing:2, marginBottom:10, textTransform:"uppercase", textAlign:"center", display:"flex", alignItems:"center", justifyContent:"center", gap:5 }}><EmoIcon e="📌" size={11}/>Highlights du match</div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
          <div style={{ display:"flex", alignItems:"center", gap:8, background:"#0f0f1a", borderRadius:10, padding:"8px 10px" }}>
            <EmoIcon e="🏆" size={18} color="#fbbf24"/>
            <div style={{ minWidth:0 }}>
              <div style={{ fontSize:9, color:"#475569", letterSpacing:.5 }}>PLUS GROSSE VOLÉE</div>
              <div style={{ fontSize:15, fontWeight:800, color:"#fff" }}>{bestVolee||"—"}</div>
            </div>
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:8, background:"#0f0f1a", borderRadius:10, padding:"8px 10px" }}>
            <EmoIcon e="🎯" size={18} color="#60a5fa"/>
            <div style={{ minWidth:0 }}>
              <div style={{ fontSize:9, color:"#475569", letterSpacing:.5 }}>MEILLEUR FINISH</div>
              <div style={{ fontSize:15, fontWeight:800, color:"#fff" }}>{bestFinish||"—"}</div>
            </div>
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:8, background:"#0f0f1a", borderRadius:10, padding:"8px 10px" }}>
            <EmoIcon e="🔥" size={18} color="#f97316"/>
            <div style={{ minWidth:0 }}>
              <div style={{ fontSize:9, color:"#475569", letterSpacing:.5 }}>SCORE FINAL</div>
              <div style={{ fontSize:15, fontWeight:800, color:"#fff" }}>{score}</div>
            </div>
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:8, background:"#0f0f1a", borderRadius:10, padding:"8px 10px" }}>
            <EmoIcon e="⚡" size={18} color="#fbbf24"/>
            <div style={{ minWidth:0 }}>
              <div style={{ fontSize:9, color:"#475569", letterSpacing:.5 }}>MOYENNE MAX</div>
              <div style={{ fontSize:15, fontWeight:800, color:"#fff" }}>{bestMoy||"—"}</div>
            </div>
          </div>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* 7. ANALYSE IA                                                     */}
      {/* ════════════════════════════════════════════════════════════════ */}
      <div style={{ background:"linear-gradient(135deg,#0a0a14,#050510)", border:"1px solid #60a5fa33", borderRadius:14, padding:"14px 16px", marginBottom:14, display:"flex", alignItems:"flex-start", gap:12, animation:"finCardIn .5s 1.15s both" }}>
        <div style={{ lineHeight:1, filter:"drop-shadow(0 0 8px #60a5fa66)", display:"flex" }}><EmoIcon e={analyseIA.emoji} size={24} color="#60a5fa"/></div>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:9, fontWeight:800, color:"#60a5fa", letterSpacing:2, marginBottom:3, textTransform:"uppercase" }}>Analyse du match</div>
          <div style={{ fontSize:13, color:"#cbd5e1", lineHeight:1.45, fontStyle:"italic" }}>"{analyseIA.text}"</div>
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* 8. MATCH VALIDÉ                                                   */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {modeDuel && (
        <div style={{ background:"#0a1a0a", border:"1px solid #22c55e44", borderRadius:14, padding:"12px 16px", marginBottom:14, display:"flex", alignItems:"center", gap:12, animation:"finCardIn .5s 1.25s both" }}>
          <div style={{ width:36, height:36, borderRadius:"50%", background:"linear-gradient(135deg,#22c55e,#16a34a)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, boxShadow:"0 0 16px #22c55e88", animation:"finCheckPop .6s 1.4s both" }}>
            <Check size={20} color="#fff" strokeWidth={3}/>
          </div>
          <div style={{ flex:1 }}>
            <div style={{ fontSize:13, fontWeight:900, color:"#22c55e", letterSpacing:1, display:"flex", alignItems:"center", justifyContent:"center", gap:5 }}><EmoIcon e="✔" size={14} strokeWidth={3}/>MATCH VALIDÉ</div>
            <div style={{ fontSize:11, color:"#86efac", marginTop:2 }}>L'adversaire peut contester dans les 24h</div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* 9. REVANCHE / REJOUER LE MATCH — CTA principal                    */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {(onRejouer || demarrer) && (
        <button onClick={onRejouer || demarrer} style={{
          width:"100%", padding:"18px", borderRadius:18, border:"2px solid #fbbf2477",
          background:"linear-gradient(135deg,#f97316,#ea580c)", color:"#fff",
          fontWeight:900, fontSize:19, cursor:"pointer", marginBottom:10,
          animation:"finRejouerGlow 2s ease-in-out infinite",
          letterSpacing:.5, position:"relative", overflow:"hidden",
          display:"flex", alignItems:"center", justifyContent:"center", gap:10,
          touchAction:"manipulation",
        }}>
          <div style={{ position:"absolute", top:0, left:0, bottom:0, width:80, background:"linear-gradient(90deg,transparent,#ffffff22,transparent)", animation:"finShine 3s ease-in-out infinite", pointerEvents:"none" }}/>
          <span style={{ position:"relative", display:"inline-flex" }}><EmoIcon e="⚔️" size={22}/></span>
          <span style={{ position:"relative" }}>{modeDuel ? "REJOUER LE MATCH" : "REVANCHE"}</span>
        </button>
      )}

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* 10. BOUTON VALIDER (gros bouton vert, équivalent au Rejouer)      */}
      {/* ════════════════════════════════════════════════════════════════ */}
      <style>{`@keyframes finValiderGlow{0%,100%{box-shadow:0 0 18px #22c55e55,0 4px 20px #16a34a44}50%{box-shadow:0 0 48px #22c55edd,0 6px 36px #16a34aaa}}`}</style>
      <button onClick={quitterPartie} style={{
        width:"100%", padding:"18px", borderRadius:18, border:"2px solid #4ade8077",
        background:"linear-gradient(135deg,#22c55e,#16a34a)", color:"#fff",
        fontWeight:900, fontSize:19, cursor:"pointer", marginBottom:10,
        animation:"finValiderGlow 2s ease-in-out infinite",
        letterSpacing:.5, position:"relative", overflow:"hidden",
        display:"flex", alignItems:"center", justifyContent:"center", gap:10,
        touchAction:"manipulation",
      }}>
        <div style={{ position:"absolute", top:0, left:0, bottom:0, width:80, background:"linear-gradient(90deg,transparent,#ffffff22,transparent)", animation:"finShine 3s ease-in-out infinite", pointerEvents:"none" }}/>
        <span style={{ position:"relative", display:"inline-flex" }}><EmoIcon e={modeDuel ? "✅" : "🏠"} size={22}/></span>
        <span style={{ position:"relative" }}>{modeDuel ? "VALIDER LE MATCH" : "RETOUR ACCUEIL"}</span>
      </button>

      {/* ════════════════════════════════════════════════════════════════ */}
      {/* 11. ACTIONS SECONDAIRES                                           */}
      {/* ════════════════════════════════════════════════════════════════ */}
      {/* Publier au Comptoir — SEULEMENT en partie bot, et c'est un filet de sécurité :
          une partie contre un bot n'est enregistrée nulle part (pas de duel, donc rien dans
          l'historique), la publication est sa SEULE trace. Si la fenêtre de fin de partie a été
          ratée, ou si on a répondu « Non » puis changé d'avis, tout se rejoue depuis ici tant
          qu'on n'a pas quitté l'écran. */}
      {publierBot && (
        <button onClick={etatPublication === "attente" ? publierBot : undefined}
          disabled={etatPublication !== "attente"}
          style={{ width:"100%", padding:"13px", borderRadius:14, marginBottom:8,
            border:`1px solid ${etatPublication === "publie" ? "#22c55e77" : "#f9731677"}`,
            background: etatPublication === "publie" ? "#0a1a0a" : "linear-gradient(135deg,#1a0f00,#241300)",
            color: etatPublication === "publie" ? "#22c55e" : "#f97316",
            fontWeight:800, fontSize:13, cursor: etatPublication === "attente" ? "pointer" : "default",
            display:"flex", alignItems:"center", justifyContent:"center", gap:8, touchAction:"manipulation" }}>
          <EmoIcon e={etatPublication === "publie" ? "✅" : "🍻"} size={16}/>
          <span>{etatPublication === "publie" ? "Publié au Comptoir" : etatPublication === "envoi" ? "Publication…" : "Publier au Comptoir"}</span>
        </button>
      )}
      {/* Partie LIBRE : la partager au Comptoir (un duel publie sa carte tout seul, un match
          contre un bot a son bouton juste au-dessus). Format : src/partageComptoir.jsx. */}
      {partageLibre && (
        <BoutonPartagerComptoir joueur={joueurConnecte} style={{ marginBottom:8 }} construire={() => {
          const js = (joueursData || []).filter(Boolean);
          const moy = (j) => (j.flechettes > 0 ? Math.round((j.totalPoints / j.flechettes) * 3 * 10) / 10 : 0);
          // Le gagnant d'abord, puis par manches gagnées, puis par moyenne.
          const tri = [...js].sort((a, b) =>
            ((b.nom === gagnant?.nom) - (a.nom === gagnant?.nom)) || ((b.manchesGagnees || 0) - (a.manchesGagnees || 0)) || (moy(b) - moy(a)));
          const tours = js.flatMap((j) => j.tours || []);
          const nb180 = tours.filter((v) => v === 180).length;
          const meilleureVolee = tours.length ? Math.max(...tours) : 0;
          const grosFinish = (manchesDetail || []).reduce((m, x) => Math.max(m, x?.winner_finish || 0), 0);
          const n = partageLibre.manches || 1;
          const deux = tri.length === 2 && (manchesDetail || []).length > 0;
          // Pour la fiche « Plus de stats » (501 à deux) : celui qui a commencé, dans l'ordre de tri.
          const pb = Math.max(0, tri.indexOf(js[premierALaBulle]));
          return {
            jeu: "x01", titre: String(partageLibre.mode || "501"),
            details: `Premier à ${n} manche${n > 1 ? "s" : ""} · ${partageLibre.doubleOut ? "Double out" : "Simple out"}`,
            classement: tri.map((j) => ({
              nom: j.nom, score: j.manchesGagnees || 0, unite: `manche${(j.manchesGagnees || 0) > 1 ? "s" : ""}`,
              detail: `moy ${String(moy(j)).replace(".", ",")} · ${j.flechettes || 0} fléch.`,
              gagnant: j.nom === gagnant?.nom,
            })),
            faits: [
              meilleureVolee > 0 ? { label: "Meilleure volée", valeur: String(meilleureVolee) } : null,
              nb180 > 0 ? { label: "180", valeur: `${nb180}×` } : null,
              grosFinish > 0 ? { label: "Plus gros finish", valeur: String(grosFinish) } : null,
            ].filter(Boolean),
            ...(deux ? { manches: manchesDetail, stats: calculerStatsMatch({ joueurs: tri, manches: manchesDetail, premierALaBulle: pb }) } : {}),
          };
        }}/>
      )}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
        <button onClick={()=>setShowStats(true)} style={{ padding:"11px 6px", borderRadius:12, border:"1px solid #22c55e44", fontWeight:700, fontSize:12, cursor:"pointer", background:"#0a1a0a", color:"#22c55e", display:"flex", flexDirection:"column", alignItems:"center", gap:3 }}>
          <EmoIcon e="📊" size={16}/>
          <span>Stats</span>
        </button>
        <button onClick={partagerWhatsApp} style={{ padding:"11px 6px", borderRadius:12, border:"1px solid #22c55e55", fontWeight:700, fontSize:12, cursor:"pointer", background:"linear-gradient(135deg,#0a1a0a,#0f1f15)", color:"#22c55e", display:"flex", flexDirection:"column", alignItems:"center", gap:3, boxShadow:"0 0 12px #22c55e22" }}>
          <EmoIcon e="💬" size={16}/>
          <span>WhatsApp</span>
        </button>
      </div>

      {/* Toast partage */}
      {showShareToast && (
        <div style={{ position:"fixed", bottom:80, left:"50%", transform:"translateX(-50%)", background:"linear-gradient(135deg,#16a34a,#22c55e)", color:"#fff", padding:"12px 20px", borderRadius:24, fontSize:13, fontWeight:700, boxShadow:"0 8px 24px #22c55e88", zIndex:9999 }}>
          <EmoIcon e="⚠️" size={13} color="#fff" style={{verticalAlign:"-2px",marginRight:5}}/>Impossible d'ouvrir WhatsApp
        </div>
      )}

      {/* ── Modal stats ─────────────────────────────────────────────────────── */}
      {showStats && (
        <div
          onClick={()=>setShowStats(false)}
          style={{ position:"fixed",inset:0,background:"#000000cc",zIndex:1000,display:"flex",alignItems:"flex-end",justifyContent:"center" }}
        >
          <div
            onClick={e=>e.stopPropagation()}
            style={{ width:"100%",maxWidth:520,background:"#0d0d18",borderRadius:"20px 20px 0 0",padding:"0 0 32px",maxHeight:"88vh",overflowY:"auto",boxShadow:"0 -8px 40px #000a" }}
          >
            {/* Handle + titre */}
            <div style={{ position:"sticky",top:0,background:"#0d0d18",padding:"14px 20px 10px",borderBottom:"1px solid #1e1e2e",zIndex:1 }}>
              <div style={{ width:40,height:4,borderRadius:2,background:"#2a2a3e",margin:"0 auto 12px" }}/>
              <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                <div style={{ fontWeight:900,fontSize:18,color:"#e2e8f0" }}><EmoText s="📊 Stats de la partie" size={17}/></div>
                <button onClick={()=>setShowStats(false)} style={{ background:"none",border:"none",color:"#64748b",cursor:"pointer",lineHeight:1,display:"inline-flex" }}><EmoIcon e="✕" size={20}/></button>
              </div>
            </div>

            <div style={{ padding:"16px 20px" }}>
              {/* En-têtes joueurs */}
              <div style={{ display:"grid",gridTemplateColumns:"1fr 110px 1fr",marginBottom:4 }}>
                <div style={{ textAlign:"right",fontWeight:800,fontSize:13,color: gagnantIdx===0?"#22c55e":"#94a3b8" }}>
                  {j0.nom} {gagnantIdx===0?<EmoIcon e="🏆" size={13} color="#fbbf24" style={{verticalAlign:"-1px"}}/>:""}
                </div>
                <div/>
                <div style={{ textAlign:"left",fontWeight:800,fontSize:13,color: gagnantIdx===1?"#22c55e":"#94a3b8" }}>
                  {gagnantIdx===1?<EmoIcon e="🏆" size={13} color="#fbbf24" style={{verticalAlign:"-1px"}}/>:""} {j1.nom}
                </div>
              </div>

              <StatRow label="Manches" v0={j0.manchesGagnees} v1={j1.manchesGagnees} h={hi(j0.manchesGagnees,j1.manchesGagnees)}/>
              <StatRow label="Moyenne" v0={s0.moy} v1={s1.moy} h={hi(s0.moy,s1.moy)}/>
              <StatRow label="Fléchettes" v0={j0.flechettes} v1={j1.flechettes} h={hi(j0.flechettes,j1.flechettes,false)}/>
              <StatRow label="Volées" v0={(j0.tours||[]).length} v1={(j1.tours||[]).length} h={hi((j0.tours||[]).length,(j1.tours||[]).length,false)}/>
              <StatRow label="Meilleure volée" v0={s0.bestVolee||"—"} v1={s1.bestVolee||"—"} h={hi(s0.bestVolee,s1.bestVolee)}/>
              <StatRow label="First 9" v0={d0.first9||"—"} v1={d1.first9||"—"} h={hi(d0.first9,d1.first9)}/>
              {/* Les tranches de volées, comme sur les appli de fléchettes : « 60+ » = de 60 à 79. */}
              {/* Les petites volées d'abord : « <30 » et le fameux « 26 ». */}
              <StatRow label="<30" v0={d0.moins30} v1={d1.moins30} h={hi(d0.moins30,d1.moins30,false)}/>
              <StatRow label="26" v0={d0.n26} v1={d1.n26} h={hi(d0.n26,d1.n26,false)}/>
              {BANDES.map(b => (
                <StatRow key={b.cle} label={b.label} v0={d0[b.cle]} v1={d1[b.cle]} h={hi(d0[b.cle],d1[b.cle])}/>
              ))}
              <StatRow label="Plus gros finish" v0={d0.highFinish||"—"} v1={d1.highFinish||"—"} h={hi(d0.highFinish,d1.highFinish)}/>
              <StatRow label="Finishs 100+" v0={d0.finishs100} v1={d1.finishs100} h={hi(d0.finishs100,d1.finishs100)}/>
              <StatRow label="Meilleure manche" v0={d0.meilleureManche ? `${d0.meilleureManche} fléch.` : "—"} v1={d1.meilleureManche ? `${d1.meilleureManche} fléch.` : "—"} h={hi(d0.meilleureManche,d1.meilleureManche,false)}/>
              <StatRow label="Pire manche" v0={d0.pireManche ? `${d0.pireManche} fléch.` : "—"} v1={d1.pireManche ? `${d1.pireManche} fléch.` : "—"} h={hi(d0.pireManche,d1.pireManche,false)}/>
              <StatRow label="Checkout" v0={checkoutTxt(d0.checkout)} v1={checkoutTxt(d1.checkout)} h={hi(d0.checkout.pct,d1.checkout.pct)}/>
              {/* Keep = je commence la manche et je la gagne · Break = je gagne celle de l'adversaire */}
              <StatRow label="Keep" v0={d0.keep.total?fraction(d0.keep):"—"} v1={d1.keep.total?fraction(d1.keep):"—"} h={hi(d0.keep.pct,d1.keep.pct)}/>
              <StatRow label="Break" v0={d0.brk.total?fraction(d0.brk):"—"} v1={d1.brk.total?fraction(d1.brk):"—"} h={hi(d0.brk.pct,d1.brk.pct)}/>

              {/* Détail manches */}
              {manchesDetail.length > 0 && (
                <div style={{ marginTop:20 }}>
                  <div style={{ fontSize:11,fontWeight:700,color:"#475569",textTransform:"uppercase",letterSpacing:1,marginBottom:10 }}>Détail des manches</div>
                  {manchesDetail.map((m,i)=>(
                    <div key={i} style={{ background:"#13131f",borderRadius:12,padding:"12px 14px",marginBottom:8 }}>
                      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6 }}>
                        <div style={{ fontSize:11,color:"#475569" }}>Manche {i+1}</div>
                        <div style={{ fontSize:12,fontWeight:700,color:"#22c55e",display:"flex",alignItems:"center",gap:4 }}><EmoIcon e="🏆" size={11} color="#22c55e"/>{m.winner}</div>
                      </div>
                      <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:6 }}>
                        <div style={{ background:"#0a0a14",borderRadius:8,padding:"8px 10px" }}>
                          <div style={{ fontSize:11,color:"#22c55e",fontWeight:700,marginBottom:2 }}>{m.winner}</div>
                          <div style={{ fontSize:12,color:"#94a3b8" }}>{m.winner_volees} volées · moy {fmtMoy(m.winner_moy)}</div>
                          {m.winner_180>0 && <div style={{ fontSize:11,color:"#f97316",display:"flex",alignItems:"center",gap:3 }}><EmoIcon e="💥" size={11} color="#f97316"/>{m.winner_180}×180</div>}
                          <div style={{ fontSize:11,color:"#64748b" }}>Finish : {m.winner_finish||"—"}</div>
                        </div>
                        <div style={{ background:"#0a0a14",borderRadius:8,padding:"8px 10px" }}>
                          <div style={{ fontSize:11,color:"#94a3b8",fontWeight:700,marginBottom:2 }}>{m.loser}</div>
                          <div style={{ fontSize:12,color:"#94a3b8" }}>{m.loser_volees} volées · moy {fmtMoy(m.loser_moy)}</div>
                          {m.loser_180>0 && <div style={{ fontSize:11,color:"#f97316",display:"flex",alignItems:"center",gap:3 }}><EmoIcon e="💥" size={11} color="#f97316"/>{m.loser_180}×180</div>}
                          <div style={{ fontSize:11,color:"#64748b" }}>Reste : {m.reste_loser}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
import { finaliserDuel, dbJ, analyserJoueur, analyseDepuisVue, chancesContre, CircleGauge, STYLE_JAUGE, depuisReset } from "./AppJoueurs";

// ── AppJeux.jsx ───────────────────────────────────────────────────────────────
// Scores depuis lesquels un checkout (finish) est possible : tous les scores de 2 à
// 170, SAUF les « bogey numbers » 159, 162, 163, 165, 166, 168, 169.
const BOGEY_FINISH = new Set([159, 162, 163, 165, 166, 168, 169]);
const isFinishable = (s) => s >= 2 && s <= 170 && !BOGEY_FINISH.has(s);

// Table de checkout exacte — source : darts501.com
const CHECKOUTS = {
  // ── 3 fléchettes ──────────────────────────────────────────────────────────
  170:"T20 T20 Bull",                                          // 60+60+50
  167:"T20 T19 Bull", 164:"T20 T18 Bull", 161:"T20 T17 Bull", // Bull finishes
  160:"T20 T20 D20",                                          // 60+60+40
  158:"T20 T20 D19", 157:"T20 T19 D20",                       // 60+60+38 | 60+57+40
  156:"T20 T20 D18", 155:"T20 T19 D19", 154:"T20 T18 D20",
  153:"T20 T19 D18", 152:"T20 T20 D16", 151:"T20 T17 D20",
  150:"T20 T18 D18", 149:"T20 T19 D16", 148:"T20 T16 D20",
  147:"T20 T17 D18", 146:"T20 T18 D16", 145:"T20 T15 D20",
  144:"T20 T20 D12", 143:"T20 T17 D16", 142:"T20 T14 D20",
  141:"T20 T19 D12",                                          // 60+57+24
  140:"T20 T16 D16", 139:"T19 T14 D20",                       // 57+42+40
  138:"T20 T18 D12",                                          // 60+54+24
  137:"T19 T16 D16",                                          // 57+48+32
  136:"T20 T20 D8",  135:"T20 T17 D12", 134:"T20 T14 D16",
  133:"T20 T19 D8",  132:"T20 T16 D12", 131:"T20 T13 D16",
  130:"T20 20 Bull",                                          // 60+20+50
  129:"T19 T16 D12", 128:"T18 T14 D16",                       // 57+48+24 | 54+42+32
  127:"T20 T17 D8",                                           // 60+51+16
  126:"T19 T19 D6",                                           // 57+57+12
  125:"25 T20 D20",                                           // 25+60+40 (Bull simple)
  124:"T20 T16 D8",  123:"T19 T16 D9",                        // 60+48+16 | 57+48+18
  122:"T18 T20 D4",                                           // 54+60+8
  121:"T17 T10 D20",                                          // 51+30+40
  120:"T20 20 D20",                                           // 60+20+40
  119:"T19 T10 D16",                                          // 57+30+32
  118:"T20 18 D20",  117:"T20 17 D20",  116:"T20 16 D20",
  115:"T20 15 D20",  114:"T20 14 D20",  113:"T20 13 D20",
  112:"T20 12 D20",
  111:"T20 19 D16",                                           // 60+19+32
  110:"T20 18 D16",                                           // 60+18+32
  109:"T19 20 D16",                                           // 57+20+32
  108:"T20 16 D16",                                           // 60+16+32
  107:"T19 18 D16",                                           // 57+18+32
  106:"T20 14 D16",                                           // 60+14+32
  105:"T19 16 D16",                                           // 57+16+32
  104:"T18 18 D16",                                           // 54+18+32
  103:"T20 3 D20",                                            // 60+3+40
  102:"T20 10 D16",                                           // 60+10+32
  101:"T20 1 D20",                                            // 60+1+40
  99:"T19 10 D16",                                            // 57+10+32
  // ── 2 fléchettes ──────────────────────────────────────────────────────────
  100:"T20 D20",
  98:"T20 D19",  97:"T19 D20",  96:"T20 D18",  95:"T19 D19",
  94:"T18 D20",  93:"T19 D18",  92:"T20 D16",  91:"T17 D20",
  90:"T20 D15",                                               // 60+30
  89:"T19 D16",
  88:"T16 D20",                                               // 48+40
  87:"T17 D18",  86:"T18 D16",  85:"T15 D20",  84:"T20 D12",
  83:"T17 D16",  82:"T14 D20",  81:"T19 D12",  80:"T20 D10",
  79:"T13 D20",  78:"T18 D12",  77:"T19 D10",  76:"T20 D8",
  75:"T17 D12",  74:"T14 D16",  73:"T19 D8",   72:"T16 D12",
  71:"T13 D16",
  70:"T10 D20",                                               // 30+40
  69:"T15 D12",                                               // 45+24
  68:"T20 D4",   67:"T17 D8",   66:"T10 D18",  65:"T19 D4",
  64:"T16 D8",
  63:"T13 D12",                                               // 39+24
  62:"T10 D16",  61:"T15 D8",
  60:"20 D20",                                                // 20+40
  // ── 1–2 fléchettes (simple + double) ─────────────────────────────────────
  59:"19 D20",  58:"18 D20",  57:"17 D20",  56:"16 D20",
  55:"15 D20",  54:"14 D20",  53:"13 D20",  52:"12 D20",
  51:"11 D20",  50:"Bull",
  49:"9 D20",   48:"8 D20",   47:"7 D20",   46:"6 D20",
  45:"5 D20",   44:"4 D20",   43:"3 D20",   42:"2 D20",
  41:"1 D20",   40:"D20",
  38:"D19", 36:"D18", 34:"D17", 32:"D16", 30:"D15", 28:"D14",
  26:"D13", 24:"D12", 22:"D11", 20:"D10", 18:"D9",  16:"D8",
  14:"D7",  12:"D6",  10:"D5",   8:"D4",   6:"D3",   4:"D2",  2:"D1",
};

const SB_URL = "https://secuyejzngzhnnuweuwm.supabase.co";
const SB_KEY = "sb_publishable_kx6R8ywhyheCFwYMlYwSdA_L9MfqWyC";
// Lecture PostgREST toute simple : sert aux raccourcis personnalisés du scoreur.
const lireSb = (chemin) => fetch(`${SB_URL}/rest/v1/${chemin}`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` } })
  .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));

// ── Composant : section JOUEURS de la config (dynamique 2-6 joueurs + recherche) ─
const JoueursConfigSection = ({ config, setConfig, modeDuel, joueur }) => {
  const setNom = (idx, val) => setConfig(c => {
    const noms = [...c.noms];
    noms[idx] = val;
    return { ...c, noms };
  });

  const addJoueur = () => {
    if (config.noms.length >= 6) return;
    setConfig(c => ({ ...c, noms: [...c.noms, `Joueur ${c.noms.length + 1}`] }));
  };

  const removeJoueur = (idx) => {
    if (config.noms.length <= 2) return;
    setConfig(c => { const noms = c.noms.filter((_, i) => i !== idx); return { ...c, noms }; });
  };


  return (
    <div>
      <div style={{ marginBottom:10 }}>
        <label style={{ fontSize:13, fontWeight:600, color:"#94a3b8" }}>
          JOUEURS <span style={{ color:"#f97316", fontWeight:700 }}>{config.noms.length}</span>
        </label>
      </div>
      <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
        {config.noms.map((nom, idx) => (
          <div key={idx} style={{ display:"flex", gap:8, alignItems:"center" }}>
            {/* Numéro joueur */}
            <div style={{ width:28, height:28, borderRadius:"50%", background:"#f97316", display:"flex", alignItems:"center", justifyContent:"center", fontWeight:800, fontSize:13, color:"#fff", flexShrink:0 }}>
              {idx + 1}
            </div>
            {/* Champ nom + sélecteur d'amis (icône ami à l'intérieur) */}
            {modeDuel ? (
              <input value={nom} onChange={e => setNom(idx, e.target.value)} placeholder={`Joueur ${idx + 1}`}
                style={{ flex:1, background:"#111", border:"1px solid #2a2a2a", borderRadius:10, padding:"13px 14px", color:"#f1f5f9", fontSize:16, fontWeight:600, boxSizing:"border-box" }} />
            ) : (
              <FriendNameInput
                value={nom}
                onChange={v => setNom(idx, v)}
                placeholder={`Joueur ${idx + 1}`}
                joueurId={joueur?.id}
                fontSize={16}
                inputStyle={{ fontWeight:600, padding:"13px 40px 13px 14px" }}
                theme={{ bg:"#111", border:"#2a2a2a", text:"#f1f5f9", muted:"#94a3b8", accent:"#f97316" }}
              />
            )}
            {/* Supprimer joueur 3+ */}
            {!modeDuel && idx >= 2 && (
              <button onClick={() => removeJoueur(idx)}
                style={{ background:"#1a1a1a", border:"1px solid #2a2a2a", borderRadius:10, padding:"13px 10px", color:"#ef4444", cursor:"pointer", flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center" }}>
                <X size={16}/>
              </button>
            )}
          </div>
        ))}
        {/* Bouton ajouter un joueur */}
        {!modeDuel && config.noms.length < 6 && (
          <button onClick={addJoueur}
            style={{ width:"100%", padding:"13px", borderRadius:10, border:"1px dashed #f9731655", background:"#f9731608", color:"#f97316", fontWeight:700, fontSize:14, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}>
            + Ajouter un joueur
          </button>
        )}
      </div>
    </div>
  );
};

export const Scoreur = ({ duel = null, drixData = null, onDuelTermine = null, setPage = null, onResultat = null, onRejouer = null, joueur = null, setJoueur = null, botStart = false, initBotAmiId = null, onQuitter = null, modeInitial = null, configInitiale = null }) => {
  // Partie libre seulement : `modeInitial` (« 501 » / « 301 ») préréglé par les cartes de jeu,
  // `configInitiale` = réglages de la dernière partie (« Rejouer ») → on ouvre directement la bulle.
  const modeDuel = !!duel;

  // ── REPRISE AUTO : si une partie (duel/tournoi) a été coupée (appel, appli tuée, plantage…),
  //    on restaure exactement l'état sauvegardé. Clé unique par duel/match. Aucune sauvegarde = comportement normal.
  const resumeKey = (modeDuel && duel?.id) ? "dp_game_" + duel.id : null;
  const resume = (() => {
    if (!resumeKey) return null;
    try {
      const raw = localStorage.getItem(resumeKey);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!(s && s.v === 1 && s.etape === "jeu" && Array.isArray(s.joueurs) && s.joueurs.length && (Date.now() - (s.ts || 0)) < 6 * 3600 * 1000)) return null;
      // On ne reprend QUE si la partie a VRAIMENT commencé (≥ 1 fléchette / manche jouée). Sinon (ex. on s'est
      // trompé de joueur au départ et on revient), on laisse ré-afficher « Qui commence ? » pour re-choisir.
      const aProgresse = s.joueurs.some(j => (j.flechettes || 0) > 0) || (Array.isArray(s.historique) && s.historique.length > 0) || (Array.isArray(s.manchesHistory) && s.manchesHistory.length > 0);
      return aProgresse ? s : null;
    } catch (e) {}
    return null;
  })();

  // Signale globalement qu'un scoreur est AFFICHÉ (battement de cœur toutes les 4 s).
  // → un tournoi ne déclenchera pas l'alerte « c'est à toi de jouer » (vibration/son/pop-up/notif)
  //   tant qu'on est en train de scorer une partie sur ce téléphone, pour ne pas polluer la partie.
  useEffect(() => {
    const ping = () => { try { window.__dpScoreurTs = Date.now(); } catch (e) {} };
    ping();
    const id = setInterval(ping, 4000);
    return () => { clearInterval(id); try { window.__dpScoreurTs = 0; } catch (e) {} };
  }, []);

  const [etape, setEtape] = useState(resume ? "jeu" : (modeDuel || configInitiale ? "bulle" : botStart ? "amis" : "config"));
  const [config, setConfig] = useState(resume?.config || {
    mode: duel?.mode || configInitiale?.mode || modeInitial || "501",
    manches: duel?.manches || configInitiale?.manches || 1,
    // Libre mode : tableau dynamique (2-6 joueurs). Duel mode utilise duel.challenger_pseudo / defie_pseudo.
    noms: configInitiale?.noms || [duel?.challenger_pseudo || "Joueur 1", duel?.defie_pseudo || "Joueur 2"],
    // Double Out : il faut finir sur un double. Applicable seulement au pavé
    // « fléchette par fléchette » (au pavé total, l'appli ne connaît pas la dernière fléchette).
    doubleOut: configInitiale ? configInitiale.doubleOut !== false : true,
  });
  const [input, setInput] = useState("");
  const [joueurs, setJoueurs] = useState(resume ? resume.joueurs : null);
  const [actifIdx, setActifIdx] = useState(resume?.actifIdx ?? 0);
  const [numPartie, setNumPartie] = useState(0);   // +1 à chaque partie (revanche comprise) → raccourcis refigés
  const [bulleStartIdx, setBulleStartIdx] = useState(resume?.bulleStartIdx ?? 0); // qui commence la manche 1
  const [ordreBulle, setOrdreBulle] = useState([]); // mode libre : ordre de passage choisi à la bulle (indices de config.noms)
  const [pofOuvert, setPofOuvert] = useState(false); // pile ou face : tirage de celui qui commence
  // ── Mode bot (mode libre) : affronter le « fantôme » d'un ami ──────────────────
  const [botPseudo, setBotPseudo] = useState(null); // pseudo de l'ami simulé (identifie le bot dans `joueurs`)
  const [botSelf, setBotSelf] = useState(false);    // « contre soi-même » : pas de diffusion live/fil
  const [botProfil, setBotProfil] = useState(null); // { moyenne, source, volees }
  const [botAnnonce, setBotAnnonce] = useState(null); // pop-up « le bot a fait X » (2s)
  const [botAmi, setBotAmi]       = useState(null); // { id, pseudo, photo, drix } pour l'affichage
  const [amisListe, setAmisListe] = useState([]);   // liste d'amis pour le sélecteur
  const [loadingAmis, setLoadingAmis] = useState(false);
  const [loadingBot, setLoadingBot]   = useState(null); // id de l'ami en cours de préparation
  const [ficheOuverte, setFicheOuverte] = useState(null); // clé de l'ami dont la fiche est dépliée
  const [fiches, setFiches] = useState({});                // profils déjà calculés, par clé d'ami
  const [ficheEnCharge, setFicheEnCharge] = useState(null);
  // Les chiffres du PROFIL (moyenne réelle, dangerosité, chances) de toute la liste,
  // lus en une requête dans la vue v_analyse_joueurs : visibles sans déplier, triables.
  // Un miroir en ref pour les fonctions async (l'état capturé serait périmé).
  const [analyses, setAnalyses] = useState({ champ: { analyse: ANALYSE_CHAMPION, chances: 5 } });
  const analysesRef = useRef(analyses);
  const poserAnalyses = (maj) => setAnalyses((prev) => { const v = typeof maj === "function" ? maj(prev) : maj; analysesRef.current = v; return v; });
  const [analysesEtat, setAnalysesEtat] = useState("idle"); // idle | charge | ok | erreur
  const [tri, setTri] = useState(() => { try { return localStorage.getItem("dp_bot_tri") || "drix"; } catch { return "drix"; } });
  const [botPreparing, setBotPreparing] = useState(!!initBotAmiId); // entrée directe « Affronte son bot » depuis une fiche joueur
  const botXpRef = useRef(false);                       // évite de créditer l'XP deux fois
  const bulleXpRef = useRef({});                       // bonus de la bulle : état par duel (src/bulleXp.js)
  // Publication du match bot au Comptoir : la charge utile est gardée pour que l'écran de fin
  // puisse la renvoyer, la fenêtre de confirmation n'étant plus la seule occasion.
  const [postBot, setPostBot] = useState(null);
  const [etatPostBot, setEtatPostBot] = useState("attente"); // attente | envoi | publie
  const postBotRef = useRef(null); postBotRef.current = postBot;   // pour ne dépendre d'aucun rendu
  const etatPostRef = useRef("attente"); etatPostRef.current = etatPostBot;
  // Envoie le match bot au Comptoir. Appelée soit par la fenêtre de fin de partie, soit par le
  // bouton de l'écran de fin — d'où le garde : on ne publie jamais le même match deux fois.
  const publierPostBot = (charge) => {
    const p = charge || postBotRef.current;
    if (!p || !joueur?.id || etatPostRef.current !== "attente") return;
    setEtatPostBot("envoi"); etatPostRef.current = "envoi";
    fetch(`${SB_URL}/rest/v1/wall_posts`, {
      method: "POST",
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ joueur_id: joueur.id, joueur_pseudo: joueur.pseudo, joueur_photo: joueur.photo || null, contenu: `__DUEL__|${JSON.stringify(p)}`, date: Date.now() }),
    }).then(() => { setEtatPostBot("publie"); etatPostRef.current = "publie"; window.dpToast?.("Match publié au Comptoir 🍻", "success"); })
      .catch(() => { setEtatPostBot("attente"); etatPostRef.current = "attente"; window.dpToast?.("Publication impossible — réessaie", "error"); });
  };
  const [mancheEnCours, setMancheEnCours] = useState(resume?.mancheEnCours ?? 0); // 0-based
  const [gagnant, setGagnant] = useState(null);
  const [resultEnregistre, setResultEnregistre] = useState(false);
  const [showConfirmQuitter, setShowConfirmQuitter] = useState(false);
  const [showHistorique, setShowHistorique] = useState(false);
  const [historique, setHistorique] = useState(resume?.historique || []);
  const [manchesHistory, setManchesHistory] = useState(resume?.manchesHistory || []);
  // Valeurs cumulatives au début de la manche courante (tours/flechettes/points sont cumulatifs)
  const [mancheStart, setMancheStart] = useState(resume?.mancheStart || { vol:[0,0], pts:[0,0], nbtours:[0,0], flechettes:[0,0] }); // redimensionné au démarrage
  const [pendingVolee, setPendingVolee] = useState(null); // { val, type:"finish"|"zero" }
  // ── Mode de saisie : "total" (clavier historique) | "flech" (fléchette par fléchette) ──
  // Hooks déclarés ICI, au-dessus des sorties anticipées du composant (règle des hooks).
  // Le pavé est une préférence PAR JOUEUR : en doublette/tournoi, chacun garde le sien
  // et le pavé affiché suit automatiquement celui qui a la main.
  // Stocké dans une map { clé joueur → "total"|"flech" } (localStorage "dp_paves").
  const [paves, setPaves] = useState(() => {
    try {
      const m = JSON.parse(localStorage.getItem("dp_paves") || "{}");
      return m && typeof m === "object" ? m : {};
    } catch { return {}; }
  });
  // Ancien réglage global (avant la préférence par joueur) → sert de valeur par défaut.
  const paveParDefaut = (() => {
    try { return localStorage.getItem("dp_pave_saisie") === "flech" ? "flech" : "total"; } catch { return "total"; }
  })();
  const [volee, setVolee] = useState([]);   // fléchettes de la volée EN COURS (mode "flech")
  const [mult, setMult] = useState(1);      // multiplicateur armé : 1 simple, 2 double, 3 triple
  const [rienAAnnuler, setRienAAnnuler] = useState(false); // message « rien à annuler »
  const [confirmBascule, setConfirmBascule] = useState(false); // volée en cours → confirmer le changement de pavé
  const [bustDouble, setBustDouble] = useState(false); // message « il faut finir sur un double »
  // Bulle d'aide « change de pavé » : montrée UNE SEULE FOIS, puis plus jamais.
  const [aidePave, setAidePave] = useState(() => {
    try { return localStorage.getItem("dp_aide_pave") !== "1"; } catch { return false; }
  });
  const fermerAidePave = () => {
    setAidePave(false);
    try { localStorage.setItem("dp_aide_pave", "1"); } catch { /* stockage indispo */ }
  };
  // Sécurité : une volée en cours appartient au joueur qui l'a commencée — elle ne
  // doit jamais « suivre » le joueur suivant (qui peut d'ailleurs utiliser l'autre pavé).
  useEffect(() => { setVolee([]); setMult(1); }, [actifIdx, mancheEnCours]);
  const [finishDblPrompt, setFinishDblPrompt] = useState(null);
  // Double choisi mais PAS encore valide. Le testeur ne pouvait pas revenir en arriere :
  // un simple appui finalisait tout. Il faut maintenant confirmer, donc on peut se raviser.
  const [finishSel, setFinishSel] = useState(null); // { val, nb, name, profileId } → fenêtre « sur quel double as-tu fini ? »
  const [drixBreakdown, setDrixBreakdown] = useState(null); // breakdown détaillé post-match
  const [liveBadgeNotif, setLiveBadgeNotif] = useState(null); // { emoji, nom, desc, couleur }
  const [liveXpNotif, setLiveXpNotif] = useState(null); // célébration XP live { label, xp }

  // ── Live session tracking ──
  const liveIdRef = useRef(null);
  const liveIdsRef = useRef([null, null]); // ids des 2 joueurs de la session live (duel OU bot)
  const liveVoleeNumRef = useRef([0, 0]);
  const dernierEnvoiRef = useRef(null);   // TOUS les envois de volées en route (« Retour » les attend avant d'effacer)
  const suivreEnvoi = (p) => { dernierEnvoiRef.current = Promise.allSettled([dernierEnvoiRef.current, p]); return p; };
  const liveMaxFinishRef = useRef([0, 0]);
  const liveRepriseRef = useRef(false);   // session ouverte en cours de partie : ses chiffres reprennent ceux de la précédente

  // ── Anti double-déclenchement (double-tap / multitouch) d'une volée ou d'une validation ──
  //   Verrou posé au début de l'action, relâché dès que l'état a réellement avancé (via les effets ci-dessous).
  const lockRef = useRef({ envoi: false, confirm: false });
  useEffect(() => { lockRef.current.envoi = false; }, [joueurs, actifIdx, pendingVolee]);
  useEffect(() => { lockRef.current.confirm = false; }, [pendingVolee]);

  // ── Reprise : ferme l'ANCIENNE session live du brouillon (sinon 2 sessions live si l'appli a été tuée à froid) ──
  useEffect(() => {
    if (!resume || !resume.liveId) return;
    try {
      fetch(`${SB_URL}/rest/v1/live_sessions?id=eq.${resume.liveId}`, {
        method: "PATCH", keepalive: true,
        headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ statut: "termine" }),
      }).catch(() => {});
    } catch (e) {}
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Sauvegarde auto de la partie (duel/tournoi) → reprise exacte si l'appli est coupée (appel, plantage, fermeture) ──
  useEffect(() => {
    if (!resumeKey) return;
    try {
      if (etape === "jeu" && Array.isArray(joueurs) && joueurs.length) {
        localStorage.setItem(resumeKey, JSON.stringify({ v: 1, ts: Date.now(), etape: "jeu", joueurs, actifIdx, bulleStartIdx, mancheEnCours, historique, manchesHistory, mancheStart, config, liveId: liveIdRef.current }));
      } else {
        localStorage.removeItem(resumeKey); // partie finie / quittée → on efface le brouillon de reprise
      }
    } catch (e) {}
  }, [resumeKey, etape, joueurs, actifIdx, bulleStartIdx, mancheEnCours, historique, manchesHistory, mancheStart, config]);

  // ── Scroll auto vers le joueur actif (déclaré ici pour respecter les Rules of Hooks) ──
  const scoresGridRef = useRef(null);
  const activeCardRef = useRef(null);
  useEffect(() => {
    if (!scoresGridRef.current || !activeCardRef.current) return;
    const grid = scoresGridRef.current;
    const card = activeCardRef.current;
    const cardLeft = card.offsetLeft;
    const cardRight = cardLeft + card.offsetWidth;
    const visibleLeft = grid.scrollLeft;
    const visibleRight = visibleLeft + grid.clientWidth;
    if (cardLeft < visibleLeft || cardRight > visibleRight) {
      grid.scrollTo({ left: cardLeft - grid.clientWidth / 2 + card.offsetWidth / 2, behavior: "smooth" });
    }
  }, [actifIdx]);

  // ── Wake Lock : empêche la mise en veille pendant le jeu ──
  useEffect(() => {
    if (etape !== "jeu") return;
    let wakeLock = null;
    const requestWakeLock = async () => {
      try { wakeLock = await navigator.wakeLock?.request("screen"); } catch {}
    };
    requestWakeLock();
    // Re-acquérir si l'onglet revient au premier plan (le wake lock est libéré en arrière-plan)
    const onVisibility = () => { if (document.visibilityState === "visible") requestWakeLock(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      wakeLock?.release().catch(() => {});
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [etape]);

  // ── Live session : démarre quand etape passe à "jeu" ──
  useEffect(() => {
    if (etape === "jeu" && !liveIdRef.current && ((modeDuel && duel?.id) || (botPseudo && !botSelf && !botAmi?.champion))) {
      createLiveSession(); // pas de session live pour le bot champion (id fictif, pas un vrai joueur à diffuser)
    }
    if (etape === "fin" || etape === "config") {
      closeLiveSession();
    }
  }, [etape]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Anti-live-fantôme : ferme la session live même si l'onglet est fermé brutalement ──
  // Si l'utilisateur tue l'appli sans finir, closeLiveSession() normal ne part pas.
  // Ici on envoie une petite requête « keepalive » (qui part même pendant la fermeture)
  // pour marquer la session comme terminée. On le fait UNIQUEMENT si une session est vraiment ouverte.
  useEffect(() => {
    const fermerLiveFantome = (e) => {
      // ⚠️ Appel téléphonique / changement d'appli : le téléphone met la page en CACHE (pagehide avec
      // persisted=true) et peut la REVENIR ensuite. Dans ce cas on NE ferme PAS la session : la partie
      // continue quand l'utilisateur revient, et la session doit rester « en cours » (sinon session
      // fantôme fermée à tort, ou zombie si le PATCH échoue). On ne ferme que sur une VRAIE fermeture.
      if (e && e.type === "pagehide" && e.persisted) return;
      if (!liveIdRef.current) return; // rien d'ouvert → on ne touche à rien
      const id = liveIdRef.current;
      liveIdRef.current = null; // évite un double envoi (l'id reste dans le brouillon de reprise → nettoyé à la relance si besoin)
      try {
        fetch(`${SB_URL}/rest/v1/live_sessions?id=eq.${id}`, {
          method: "PATCH",
          keepalive: true, // laisse la requête partir même quand l'onglet se ferme
          headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ statut: "termine" }),
        }).catch(() => {});
      } catch {}
    };
    // pagehide = fermeture d'onglet / mise en arrière-plan sur mobile (plus fiable que beforeunload sur téléphone)
    window.addEventListener("pagehide", fermerLiveFantome);
    window.addEventListener("beforeunload", fermerLiveFantome);
    return () => {
      window.removeEventListener("pagehide", fermerLiveFantome);
      window.removeEventListener("beforeunload", fermerLiveFantome);
      fermerLiveFantome(); // si le Scoreur est démonté (retour, navigation), on ferme aussi la session ouverte
    };
  }, []);

  // ── Plein écran auto + blocage scroll pendant le jeu ──
  useEffect(() => {
    if (etape !== "jeu") return;
    // Plein écran automatique
    document.documentElement.requestFullscreen?.().catch(() => {});
    // Bloquer tout scroll
    document.body.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.width = "100%";
    document.body.style.height = "100%";
    document.body.style.touchAction = "none";
    return () => {
      document.body.style.overflow = "";
      document.body.style.position = "";
      document.body.style.width = "";
      document.body.style.height = "";
      document.body.style.touchAction = "";
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, [etape]);

  // Bouton retour téléphone géré par App.jsx (modale globale)

  function initJoueursFromDuel(d) {
    const sv = parseInt(d?.mode || "501");
    return [
      { nom:d?.challenger_pseudo||"Joueur 1", score:sv, manchesGagnees:0, tours:[], flechettes:0, totalPoints:0, scorePrecedent:null },
      { nom:d?.defie_pseudo||"Joueur 2", score:sv, manchesGagnees:0, tours:[], flechettes:0, totalPoints:0, scorePrecedent:null },
    ];
  }

  const startVal = parseInt(config.mode);

  const initJoueurs = () => config.noms.map((nom, i) => ({
    nom: nom || `Joueur ${i + 1}`,
    score: startVal, manchesGagnees: 0, tours: [], flechettes: 0, totalPoints: 0, scorePrecedent: null,
  }));

  // ── +100 XP au joueur qui a gagné la bulle (duel et match de tournoi seulement) ──────
  // Versé à la PREMIÈRE VOLÉE réellement jouée, pas au clic sur « X commence » : un faux départ
  // (mauvais joueur désigné, on ressort de l'écran) ne paie donc rien, et on ne peut pas répéter
  // le bonus en relançant le même match. Rien non plus si le joueur qui commence n'a pas de
  // compte (équipe de doublette, invité tapé à la main).
  // Réservation + versement : src/bulleXp.js (partagé avec le Cricket, testé à part). Appelé à la
  // FIN d'un match terminé (enregistrerResultatDuel), plus au 1er lancer : on pouvait créer un
  // défi, lancer une fléchette, toucher 100 XP et recommencer (anti-farm, nov. 2026). Règle de
  // Thomas, pour TOUS les matchs : au plus un bonus par jour contre le même adversaire.
  const crediterBulleXp = async (startIdx) => {
    if (!modeDuel || !duel) return;
    const estTournoi = duel.challenger_compte_id !== undefined || duel.defie_compte_id !== undefined;
    const compteId = startIdx === 0
      ? (estTournoi ? duel.challenger_compte_id : duel.challenger_id)
      : (estTournoi ? duel.defie_compte_id : duel.defie_id);
    const adversaireId = startIdx === 0
      ? (estTournoi ? duel.defie_compte_id : duel.defie_id)
      : (estTournoi ? duel.challenger_compte_id : duel.challenger_id);
    const nomQuiCommence = startIdx === 0 ? (duel.challenger_pseudo || "Joueur 1") : (duel.defie_pseudo || "Joueur 2");
    // Pas de bonus sans compte des DEUX côtés : contre un invité de tournoi (sans compte), on pouvait
    // créer des mini-tournois à la chaîne contre « Bob » et toucher le bonus à chaque fois.
    if (!compteId || !adversaireId) return;
    const etat = bulleXpRef.current[duel.id] || (bulleXpRef.current[duel.id] = nouvelEtatBulle());
    const estPotes = String(duel.id || "").startsWith("potes-");
    const matchId = estPotes ? String(duel.id).slice(6) : null;
    const cible = estPotes ? `tournois_potes_matchs?id=eq.${matchId}` : `duels?id=eq.${duel.id}`;
    const plafond = () => bonusDejaVerseCeJour({ sbUrl: SB_URL, sbKey: SB_KEY, compteId, adversaireId,
      duelId: estPotes ? null : duel.id, matchId, debutJour: debutDuJour() });
    const res = await verserBonusBulleFinDeMatch({ sbUrl: SB_URL, sbKey: SB_KEY, cible, compteId, cleLocale: `dp_bulle_xp_${duel.id}`, etat, plafond });
    if (res === "paye") window.dpToast?.(`+${XP_BULLE} XP pour ${nomQuiCommence} — gagnant de la bulle 🎯`, "success");
  };

  // nomsOverride : en mode libre, ordre de passage choisi à la bulle (sinon ordre de config).
  const demarrerAvecBulle = (startIdx, nomsOverride = null) => {
    const sv = modeDuel ? parseInt(duel?.mode || "501") : startVal;
    if (!modeDuel && !botPseudo) retenirX01(config, joueur?.id);   // pour « Rejouer »
    const noms = nomsOverride || (modeDuel
      ? [duel?.challenger_pseudo || "Joueur 1", duel?.defie_pseudo || "Joueur 2"]
      : config.noms);
    const n = noms.length;
    setJoueurs(noms.map((nom, i) => ({
      nom: nom || `Joueur ${i + 1}`,
      score: sv, manchesGagnees: 0, tours: [], flechettes: 0, totalPoints: 0, scorePrecedent: null,
    })));
    setBulleStartIdx(startIdx);
    setNumPartie((k) => k + 1);   // les raccourcis prennent la rangée mise à jour par la partie d'avant
    setMancheEnCours(0);
    setActifIdx(startIdx);
    setGagnant(null);
    setInput("");
    setResultEnregistre(false);
    setHistorique([]);
    setManchesHistory([]);
    setMancheStart({ vol:Array(n).fill(0), pts:Array(n).fill(0), nbtours:Array(n).fill(0), flechettes:Array(n).fill(0) });
    botXpRef.current = false; // chaque nouvelle partie bot peut re-créditer l'XP (rejeu contre le même bot)
    // Remise à zéro de la publication : sans ça, la revanche afficherait « Publié au Comptoir »
    // pour le match PRÉCÉDENT, et le bouton refuserait d'envoyer le nouveau.
    setPostBot(null); postBotRef.current = null;
    setEtatPostBot("attente"); etatPostRef.current = "attente";
    setEtape("jeu");
  };

  // Construit le détail d'une manche à partir des données courantes vs. début de manche
  // `numManche` (0 = la 1re) sert à savoir qui a commencé cette manche : elles alternent à partir
  // du gagnant de la bulle.
  const buildMancheDetail = (updated, winnerIdx, start, startScore = 501, numManche = 0) => {
    const w = updated[winnerIdx];
    const l = updated[1-winnerIdx];
    const wFlech = w.flechettes - (start.flechettes?.[winnerIdx] ?? start.vol[winnerIdx]*3);
    const lFlech = l.flechettes - (start.flechettes?.[1-winnerIdx] ?? start.vol[1-winnerIdx]*3);
    const wPts = w.totalPoints - start.pts[winnerIdx];
    const lPts = l.totalPoints - start.pts[1-winnerIdx];

    // Volées de cette manche uniquement (slice depuis le début de manche)
    const wTours = w.tours.slice(start.nbtours[winnerIdx]);
    const lTours = l.tours.slice(start.nbtours[1-winnerIdx]);
    const cnt = (arr, min, max=Infinity) => arr.filter(v=>v>=min&&v<=max).length;

    // Les 9 premières fléchettes de la manche (3 volées) : si la manche s'est pliée avant,
    // on compte les fléchettes RÉELLEMENT lancées.
    const f9pts = (tours) => tours.slice(0, 3).reduce((a, v) => a + v, 0);
    const f9flech = (tours, flechManche) => (tours.length <= 3 && flechManche > 0 ? Math.min(9, flechManche) : tours.slice(0, 3).length * 3);

    // Tentatives de checkout : volées où le score restant au DÉBUT de la volée était ≤ 170
    const countCheckoutAttempts = (tours) => {
      let remaining = startScore;
      let attempts = 0;
      for (const t of tours) {
        // On ne compte que les volées RÉELLEMENT finissables : les « bogey numbers »
        // (159, 162, 163, 165, 166, 168, 169) sont ≤ 170 mais impossibles à terminer,
        // les compter ferait baisser le checkout % à tort.
        if (isFinishable(remaining)) attempts++;
        remaining -= t;
      }
      return attempts;
    };

    return {
      winner: w.nom, loser: l.nom,
      winner_volees: Math.round(wFlech/3), loser_volees: Math.round(lFlech/3),
      winner_flech: wFlech, loser_flech: lFlech, // nb EXACT de fléchettes tirées (pour affichage du détail)
      winner_moy: wFlech > 0 ? Math.round((wPts/wFlech)*3*100)/100 : 0, // moyenne au centième
      loser_moy: lFlech > 0 ? Math.round((lPts/lFlech)*3*100)/100 : 0,
      reste_loser: l.score,
      // Scoring stats par manche
      winner_180:    cnt(wTours, 180),
      winner_140plus: cnt(wTours, 140, 179),
      winner_100plus: cnt(wTours, 100, 139),
      winner_80plus:  cnt(wTours, 80, 99),
      winner_60plus:  cnt(wTours, 60, 79),
      winner_max:     wTours.length > 0 ? Math.max(...wTours) : 0,
      winner_finish:  wTours.length > 0 ? wTours[wTours.length-1] : 0,
      loser_180:     cnt(lTours, 180),
      loser_140plus:  cnt(lTours, 140, 179),
      loser_100plus:  cnt(lTours, 100, 139),
      loser_80plus:   cnt(lTours, 80, 99),
      loser_60plus:   cnt(lTours, 60, 79),
      loser_max:      lTours.length > 0 ? Math.max(...lTours) : 0,
      winner_26:      cnt(wTours, 26, 26),
      loser_26:       cnt(lTours, 26, 26),
      // Checkout % réel : tentatives (score RÉELLEMENT finissable en début de volée,
      // donc 2→170 hors bogey numbers) vs. succès (leg gagnée = 1)
      winner_checkout_attempts: countCheckoutAttempts(wTours),
      loser_checkout_attempts:  countCheckoutAttempts(lTours),
      // ── Ajouts d'octobre 2026 : de quoi réafficher les mêmes stats partout, plus tard ──
      winner_moins30: wTours.filter(v=>v<30).length,
      loser_moins30:  lTours.filter(v=>v<30).length,
      winner_120plus: cnt(wTours, 120, 139),
      loser_120plus:  cnt(lTours, 120, 139),
      winner_170plus: cnt(wTours, 170, 179),
      loser_170plus:  cnt(lTours, 170, 179),
      // 9 premières fléchettes de la manche : on garde points ET fléchettes pour pouvoir
      // additionner plusieurs manches sans fausser la moyenne.
      winner_f9_pts: f9pts(wTours), winner_f9_flech: f9flech(wTours, wFlech),
      loser_f9_pts:  f9pts(lTours), loser_f9_flech:  f9flech(lTours, lFlech),
      // Qui a commencé cette manche (les manches alternent depuis le gagnant de la bulle).
      starter: (updated[(bulleStartIdx + numManche) % updated.length] || {}).nom || null,
    };
  };

  // Mode libre : DÉMARRER ouvre l'écran « bulle » (partie normale, sans bot).
  const demarrer = () => { setBotPseudo(null); setBotSelf(false); setBotAmi(null); setOrdreBulle([]); setEtape("bulle"); };

  // Revanche en mode bot : relance proprement le MÊME adversaire (recharge profil + réglages).
  const rejouerBot = () => { if (botAmi) choisirAmiBot(botAmi); else setEtape("config"); };

  // ── Mode bot : charger la liste d'amis (le bot s'ouvre depuis la page Défis) ──
  const chargerAmis = async () => {
    if (!joueur?.id) { setAmisListe([]); setLoadingAmis(false); return; }
    setLoadingAmis(true); setAmisListe([]);
    try {
      const liens = (await dbJ.getAmis(joueur.id)) || [];
      const pseudoMap = {};
      const ids = liens.map((l) => {
        const fid = l.joueur_id === joueur.id ? l.ami_id : l.joueur_id;
        pseudoMap[fid] = l.joueur_id === joueur.id ? l.ami_pseudo : l.joueur_pseudo;
        return fid;
      });
      const profils = (await dbJ.getJoueursByIds(ids)) || [];
      const amis = profils
        .map((p) => ({ id: p.id, pseudo: p.pseudo || pseudoMap[p.id] || "Ami", photo: p.photo || null, drix: p.drix ?? 1000 }))
        .sort((a, b) => (b.drix || 0) - (a.drix || 0)); // amis triés par DRIX décroissant
      // Bot CHAMPION « Lucky Tillter » en tête de liste (calé sur les vraies stats de Luke Littler).
      const luckyLittler = { id: "__lucky_littler__", pseudo: "Lucky Tillter", photo: null, drix: 3000, champion: true };
      // « Toi-même » ensuite : jouer contre ton propre bot.
      const moi = { id: joueur.id, pseudo: joueur.pseudo, photo: joueur.photo || null, drix: joueur.drix ?? 1000, self: true };
      setAmisListe([luckyLittler, moi, ...amis]);
      chargerAnalyses([moi, ...amis]); // en arrière-plan : la liste s'affiche tout de suite
    } catch { setAmisListe([]); }
    setLoadingAmis(false);
  };
  // Au montage en mode bot : soit on prépare direct le bot d'un joueur précis (bouton « Affronte son bot »
  // depuis sa fiche), soit on ouvre le sélecteur d'amis (entrée depuis la page Défis).
  useEffect(() => {
    if (!botStart) return;
    if (initBotAmiId) lancerBotDirect(initBotAmiId);
    else chargerAmis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Choisir un ami → calculer le profil du bot (stats réelles ou DRIX) → écran réglages.
  // Le profil d'un bot, calculé une seule fois puis gardé : la fiche ET la
  // partie s'en servent, inutile de recharger ses volées deux fois.
  const cleAmi = (ami) => (ami.champion ? "champ" : ami.self ? "self" : String(ami.id));

  // Les chiffres du profil de TOUTE la liste, en une requête (vue SQL, voir
  // bots_1_vue_analyse.sql). Si la vue manque ou tombe, la liste reste utilisable :
  // DRIX seul, et chaque fiche dépliée recalcule ses chiffres dans l'appli.
  const chargerAnalyses = async (liste) => {
    setAnalysesEtat("charge");
    try {
      const rows = await dbJ.getAnalysesJoueurs(liste.map((a) => a.id));
      const parId = {};
      for (const r of rows) parId[r.joueur_id] = r;
      const map = {};
      for (const a of liste) {
        const r = parId[a.id];
        if (!r) continue;
        const analyse = analyseDepuisVue(r, a.drix ?? 1000); // le DRIX affiché dans la liste
        map[cleAmi(a)] = { analyse, chances: a.self ? null : chancesContre({ drix: a.drix ?? 1000, monDrix: joueur?.drix || 1000, formePct: analyse.formePct }) };
      }
      poserAnalyses((prev) => ({ ...prev, ...map }));
      setAnalysesEtat("ok");
    } catch { setAnalysesEtat("erreur"); }
  };

  // `avecAnalyse` : seule la fiche dépliée en a besoin ; l'entrée directe « Affronte
  // son bot » et la revanche vont droit aux réglages, sans requête de plus.
  const calculerProfil = async (ami, { avecAnalyse = false } = {}) => {
    const cle = cleAmi(ami);
    if (fiches[cle]) return fiches[cle];
    let profil;
    if (ami.champion) {
      profil = { ...BOT_LUCKY_LITTLER };   // profil FIXE du champion — aucun historique à charger
    } else {
      const manque = avecAnalyse && !analysesRef.current[cle];
      // Sa remise à zéro des stats sert aussi au bot : il rejoue ses 10 dernières manches DRIX
      // DEPUIS cette date, les mêmes que la moyenne affichée (vue SQL : même filtre).
      const [duels, stats, reset] = await Promise.all([
        dbJ.getDuels(ami.id).catch(() => []),
        manque ? dbJ.getStats(ami.id).catch(() => null) : Promise.resolve(null),
        dbJ.getStatsResetAt(ami.id),
      ]);
      // Ses volées APRÈS ses duels : c'est dans ses duels qu'on trouve ses 10 dernières manches DRIX.
      const volees = await dbJ.getVoleesReelles(ami.id, { duels, pseudo: ami.pseudo, depuis: reset }).catch(() => []);
      profil = calculerProfilBot({ drix: ami.drix, duels, amiPseudo: ami.pseudo, amiId: ami.id, depuis: reset, volees });
      // Ses chiffres de profil ne sont pas là (vue SQL absente ou en erreur) : on les
      // calcule ici comme la fiche joueur, avec la MÊME préparation des duels (terminés,
      // du plus récent au plus ancien, depuis sa remise à zéro des stats comme la vue),
      // sinon forme, dangerosité et moyenne des 10 dernières manches divergeraient.
      if (manque) {
        const termines = depuisReset((duels || []).filter((d) => d.statut === "termine").sort((a, b) => (b.date || 0) - (a.date || 0)), reset);
        const analyse = analyserJoueur({ joueurId: ami.id, pseudo: ami.pseudo, drix: ami.drix, stats, duels: termines });
        // La vue a pu répondre pendant ce calcul : ses chiffres priment, on ne les écrase pas.
        poserAnalyses((prev) => (prev[cle] ? prev : { ...prev, [cle]: { analyse,
          chances: ami.self ? null : chancesContre({ drix: ami.drix, monDrix: joueur?.drix || 1000, formePct: analyse.formePct }) } }));
      }
    }
    setFiches((f) => ({ ...f, [cle]: profil }));
    return profil;
  };

  // Un clic sur un bot DÉPLIE sa fiche (moyenne, finish, dangerosité). Un
  // second clic la replie. On ne lance la partie que depuis le bouton de la fiche.
  const ouvrirFiche = async (ami) => {
    const cle = cleAmi(ami);
    if (ficheOuverte === cle) { setFicheOuverte(null); return; }
    setFicheOuverte(cle);
    if (fiches[cle]) return;
    setFicheEnCharge(cle);
    try { await calculerProfil(ami, { avecAnalyse: true }); }
    catch { window.dpToast?.("Impossible de charger cet ami", "error"); setFicheOuverte(null); }
    setFicheEnCharge(null);
  };

  const choisirAmiBot = async (ami) => {
    setLoadingBot(ami.id);
    try {
      const profil = await calculerProfil(ami);
      const botNom = ami.self ? `${ami.pseudo} (bot)` : ami.pseudo; // « contre soi-même » : nom distinct pour ne pas confondre les 2 joueurs
      botXpRef.current = false;
      setBotSelf(!!ami.self);
      setBotPseudo(botNom);
      setBotProfil(profil);
      setBotAmi(ami);
      setConfig((c) => ({ ...c, noms: [joueur?.pseudo || "Moi", botNom] }));
      setOrdreBulle([]);
      setEtape("config"); // écran de réglages (mode + manches) avant la bulle
    } catch { window.dpToast?.("Impossible de charger cet ami", "error"); }
    setLoadingBot(null);
  };

  // Entrée directe « Affronte son bot » (depuis une fiche joueur) : on prépare le bot de CE joueur précis,
  // sans passer par le sélecteur d'amis. On récupère ses infos par son id puis on calcule son profil.
  const lancerBotDirect = async (id) => {
    try {
      const profils = (await dbJ.getJoueursByIds([id])) || [];
      const p = profils[0];
      if (!p) throw new Error("joueur introuvable");
      const ami = { id: p.id, pseudo: p.pseudo || "Joueur", photo: p.photo || null, drix: p.drix ?? 1000, self: p.id === joueur?.id };
      await choisirAmiBot(ami); // calcule le profil (stats réelles / DRIX) → écran réglages
    } catch {
      window.dpToast?.("Impossible de préparer ce bot", "error");
      chargerAmis(); // repli : on montre le sélecteur classique
    }
    setBotPreparing(false);
  };

  // C'est au tour du bot de jouer ? (utilisé pour bloquer la saisie humaine)
  const estTourBot = () => !!(botPseudo && joueurs && !gagnant && actifIdx === joueurs.findIndex((j) => j.nom === botPseudo));

  // Clic sur un joueur pendant la bulle (mode libre) : on l'ajoute à l'ordre de passage.
  // Quand il ne reste qu'un seul joueur, il est placé automatiquement (ordre déterminé).
  const clicBulleJoueur = (idx) => {
    const dejaPlace = ordreBulle.indexOf(idx);
    // Re-clic sur un joueur DÉJÀ placé → on l'annule (lui + tous ceux placés après) pour pouvoir corriger l'ordre.
    if (dejaPlace >= 0) { setOrdreBulle(ordreBulle.slice(0, dejaPlace)); return; }
    let next = [...ordreBulle, idx];
    const restants = config.noms.map((_, i) => i).filter((i) => !next.includes(i));
    if (restants.length === 1) next = [...next, restants[0]];
    setOrdreBulle(next);
  };

  const quitterPartie = async () => {
    setShowConfirmQuitter(false);
    // Une doublette ou un match libre n'ont pas de numéro : il n'y a rien à annuler en base, mais on quitte
    // quand même. Sinon « Valider le match » menait à un « Mode libre » qui rejouait la doublette pour de vrai.
    if (modeDuel && setPage) {
      await closeLiveSession();
      // ⚠ Ne JAMAIS marquer abandonne si le match est déjà terminé !
      // Sinon clic 'Valider' sur l'écran de fin écrasait statut=termine → abandonne
      // (ce qui créait des duels avec gagnant_id set + statut=abandonne en base)
      const matchDejaTermine = resultEnregistre || etape === "fin";
      if (duel.id && !matchDejaTermine) {
        try {
          await fetch(`${SB_URL}/rest/v1/duels?id=eq.${duel.id}`, {
            method: "PATCH",
            headers: { "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}`, "Content-Type": "application/json", "Prefer": "return=minimal" },
            body: JSON.stringify({ statut: "abandonne" }),
          });
        } catch {}
      }
      if (onQuitter) onQuitter(); else setPage("mon-profil");
      return;
    }
    setJoueurs(null); setGagnant(null); setInput("");
    setResultEnregistre(false); setHistorique([]);
    setEtape("config");
  };

  const appuyer = (val) => {
    if (estTourBot()) return; // saisie bloquée pendant le tour du bot
    if (val === "del") { setInput(p => p.slice(0, -1)); return; }
    if (input.length >= 3) return;
    const next = input + val;
    if (parseInt(next) > 180) return;
    setInput(next);
  };

  const [annulMsg, setAnnulMsg] = useState(null);

  // ── « Retour » : effacer AUSSI en base les volées envoyées après l'état où l'on revient ──
  // Sinon la faute de frappe corrigée restait dans live_volees et faussait l'historique du joueur
  // (réglage de son bot, raccourcis personnalisés). Chaque photo d'état retient la session live et
  // le dernier n° envoyé par joueur : on efface ce qui est au-delà. Les n° ne sont jamais réutilisés
  // (comme en ligne) : une vue live qui a déjà lu une volée ne la confond pas avec la suivante.
  // Après une reprise de partie, la session live est NOUVELLE : tout ce qu'elle contient a été
  // envoyé après une photo prise dans l'ancienne → on l'efface aussi.
  const effacerVoleesLiveApres = (snap) => {
    if (!snap || !Array.isArray(snap.liveNums)) return;   // photo d'avant ce mécanisme : on ne sait pas
    const courante = liveIdRef.current;
    const ids = liveIdsRef.current || [];
    const cibles = [];
    (joueurs || []).forEach((j, idx) => {
      if (botPseudo && j.nom === botPseudo) return;       // le bot n'écrit jamais de volées
      const jid = ids[idx];
      if (!jid) return;
      const dernier = Number(snap.liveNums[idx]) || 0;
      // Borne haute FIGÉE maintenant : sur un réseau lent, l'effacement part après les envois en
      // route, et la volée corrigée, tapée entre-temps, ne doit pas partir avec (n° jamais réutilisés).
      const haut = liveVoleeNumRef.current[idx] || 0;
      const apres = `numero_volee=gt.${dernier}`;
      if (snap.liveSess && snap.liveSess === courante) {
        if (dernier >= haut) return;   // rien envoyé depuis : rien à effacer
        cibles.push(`session_id=eq.${courante}&joueur_id=eq.${jid}&${apres}&numero_volee=lte.${haut}`);
        return;
      }
      // Photo prise dans une AUTRE session (partie reprise après une fermeture de l'appli) :
      // ce qui suit la photo dans l'ancienne, et TOUT ce qu'il y a dans la nouvelle.
      if (snap.liveSess) cibles.push(`session_id=eq.${snap.liveSess}&joueur_id=eq.${jid}&${apres}`);
      if (courante && haut > 0) cibles.push(`session_id=eq.${courante}&joueur_id=eq.${jid}&numero_volee=lte.${haut}`);
    });
    if (!cibles.length) return;
    // APRÈS le dernier envoi : un effacement qui doublerait l'envoi encore en route le raterait.
    Promise.resolve(dernierEnvoiRef.current).catch(() => {}).then(() => Promise.all(cibles.map((q) =>
      fetch(`${SB_URL}/rest/v1/live_volees?${q}`, { method:"DELETE",
        headers:{ apikey:SB_KEY, Authorization:`Bearer ${SB_KEY}`, Prefer:"return=minimal" } }).catch(() => {}))));
  };

  const annulerDernierCoup = () => {
    if (historique.length === 0 && !pendingVolee) return;
    // Si popup finish/zero ouverte → on annule d'abord sans dépiler (l'entrée a déjà été pushée)
    const wasFinishPopup = !!pendingVolee;
    setPendingVolee(null);
    if (botPseudo) setBotAnnonce(null); // enlève l'éventuelle pop-up « le bot a fait X »
    if (historique.length === 0) { setInput(""); return; }

    // Combien de volées on dépile (normalement 1).
    // ── MODE BOT UNIQUEMENT : le bot joue automatiquement juste après nous. Si on fait « Retour »
    //    pour corriger NOTRE volée, il faut aussi dépiler celle du bot pour retomber sur la nôtre
    //    (sinon on n'annulerait que celle du bot, sans pouvoir corriger la nôtre).
    let nbPop = 1;
    let annuleNotreVolee = false;
    const botIdx = botPseudo ? joueurs.findIndex(j => j.nom === botPseudo) : -1;
    if (botIdx >= 0 && !wasFinishPopup && historique.length >= 2
        && historique[historique.length - 1].actifIdx === botIdx) {
      nbPop = 2; // on retire la volée du bot + la nôtre → on peut ressaisir la nôtre
      annuleNotreVolee = true;
    }

    const prev = historique[historique.length - nbPop];
    effacerVoleesLiveApres(prev);   // la volée annulée disparaît aussi de la base
    // Rollback TOTAL : scores + joueur actif + manche + starter + historique manches
    setJoueurs(prev.joueurs.map(j => ({ ...j, tours: [...j.tours] })));
    setActifIdx(prev.actifIdx);
    if (prev.mancheEnCours !== undefined) setMancheEnCours(prev.mancheEnCours);
    if (prev.mancheStart  !== undefined) setMancheStart(prev.mancheStart);
    if (prev.manchesHistory !== undefined) setManchesHistory(prev.manchesHistory);
    setHistorique(h => h.slice(0, -nbPop));
    setInput("");

    // Message UX bref
    if (wasFinishPopup) {
      setAnnulMsg("↩️ Finish annulé — état précédent restauré.");
      setTimeout(() => setAnnulMsg(null), 2500);
    } else if (annuleNotreVolee) {
      setAnnulMsg("↩️ Ta volée annulée — à toi de rejouer.");
      setTimeout(() => setAnnulMsg(null), 2500);
    }
  };

  const enregistrerResultatDuel = async (gagnantNom, scoreC, scoreD, moyC, moyD, manchesDetail=[], joueursData=[]) => {
    try { if (resumeKey) localStorage.removeItem(resumeKey); } catch (e) {} // partie FINIE → efface le brouillon de reprise (sinon "partie fantôme" en rouvrant le match)
    if (onResultat) {
      // sessionId = la partie live de ce match : c'est le SEUL lien fiable entre un match de
      // tournoi et ses stats fines (avant, on devait deviner par les noms et l'heure).
      onResultat({ gagnantNom, scoreC, scoreD, moyC, moyD, joueurs: joueursData, manchesDetail, sessionId: liveIdRef.current || null });
      setResultEnregistre(true);
      crediterBulleXp(bulleStartIdx);   // match de tournoi TERMINÉ : bonus du gagnant de la bulle
      if (onDuelTermine) onDuelTermine();
      return;
    }
    if (!duel || resultEnregistre) return;
    const gagnantId = gagnantNom === duel.challenger_pseudo ? duel.challenger_id : duel.defie_id;
    const gagnantIsChallenger = gagnantId === duel.challenger_id;
    try {
      await fetch(`${SB_URL}/rest/v1/duels?id=eq.${duel.id}`, {
        method: "PATCH",
        headers: { "apikey":SB_KEY, "Authorization":`Bearer ${SB_KEY}`, "Content-Type":"application/json", "Prefer":"return=minimal" },
        body: JSON.stringify({
          statut: "termine",
          gagnant_id: gagnantId,
          gagnant_pseudo: gagnantNom,
          score_manches_challenger: scoreC,
          score_manches_defie: scoreD,
          score_challenger: moyC,
          score_defie: moyD,
          manches_detail: manchesDetail,
          valide_challenger: gagnantIsChallenger,
          valide_defie: !gagnantIsChallenger,
          date: Date.now(),
        })
      });

      // DRIX = ELO pur (bonus de performance désactivé). Le 2e argument porte les
      // données du match → attribution d'XP (match, manches, volées, finishes, moyenne).
      const breakdown = await finaliserDuel(
        { ...duel, gagnant_id: gagnantId },
        { joueursData, manchesDetail, moyennes: [moyC, moyD] }
      );
      if (breakdown) setDrixBreakdown(breakdown);
      // Duel TERMINÉ : bonus du gagnant de la bulle — APRÈS finaliserDuel, qui vient d'écrire l'XP
      // du match (relue par le bonus ; en parallèle, une écriture aurait effacé l'autre).
      crediterBulleXp(bulleStartIdx);

      // ── Post Comptoir (TOUS les duels — y compris amicaux) ──
      {
        const isAmical = duel.type === "amical";
        const perdantNom = gagnantIsChallenger ? duel.defie_pseudo : duel.challenger_pseudo;
        const j0 = joueursData[0]; const j1 = joueursData[1];
        const all180 = [...(j0?.tours||[]),...(j1?.tours||[])].filter(v=>v===180).length;
        const highlights = [
          all180 > 0 ? `💥 ${all180}×180 dans ce match` : "",
          manchesDetail.some(m=>(m.winner_finish||0)>=160) ? `🐟 Big Fish ≥ 160 !` : "",
        ].filter(Boolean).join("  ");

        // Pour les amicales : pas de breakdown DRIX, on construit un objet minimal
        const bkC = breakdown?.challenger;
        const bkD = breakdown?.defie;
        const bkW = bkC ? (gagnantIsChallenger ? bkC : bkD) : null;
        const bkL = bkC ? (gagnantIsChallenger ? bkD : bkC) : null;

        const duelPost = {
          duel_id:    duel.id,
          isAmical:   isAmical,
          isRivalite: breakdown?.isRivalite || false,
          mode:       duel.mode || "501",
          headline: `🏆 ${gagnantNom} bat ${perdantNom} ${scoreC}-${scoreD}`,
          highlights: highlights || null,
          winner: {
            nom: gagnantNom,
            nbManches: gagnantIsChallenger ? scoreC : scoreD,
            // DRIX info seulement si pas amical
            elo: bkW?.eloVariation || 0,
            bonusManches: bkW?.bonus?.bonusManches || 0,
            bonusVolees: bkW?.bonus?.bonusVolees || 0,
            nbVolees: bkW?.bonus?.nbGrossesVolees || 0,
            bonusFinish: bkW?.bonus?.bonusFinish || 0,
            nbFinish: bkW?.bonus?.nbGrosFinish || 0,
            total: bkW?.totalVariation || 0,
            xp: bkW?.xp?.total || 0,
            xpLines: bkW?.xp?.lines || [],
          },
          loser: {
            nom: perdantNom,
            nbManches: gagnantIsChallenger ? scoreD : scoreC,
            elo: bkL?.eloVariation || 0,
            bonusManches: bkL?.bonus?.bonusManches || 0,
            bonusVolees: bkL?.bonus?.bonusVolees || 0,
            nbVolees: bkL?.bonus?.nbGrossesVolees || 0,
            bonusFinish: bkL?.bonus?.bonusFinish || 0,
            nbFinish: bkL?.bonus?.nbGrosFinish || 0,
            total: bkL?.totalVariation || 0,
            xp: bkL?.xp?.total || 0,
            xpLines: bkL?.xp?.lines || [],
          },
          manches: manchesDetail || [],
          // Stats complètes (First 9, tranches, keep/break…) : calculées ICI, tant qu'on a encore
          // les volées. Une carte déjà publiée n'en a pas : le Comptoir les recalcule alors depuis
          // « manches », en moins complet (voir statsDepuisManches).
          stats: calculerStatsMatch({ joueurs: [j0, j1], manches: manchesDetail || [], premierALaBulle: bulleStartIdx }),
          statsManches: statsParManche({ joueurs: [j0, j1], manches: manchesDetail || [] }),
        };
        const contenu = `__DUEL__|${JSON.stringify(duelPost)}`;
        const gagnantPhotoArr = await fetch(`${SB_URL}/rest/v1/joueurs?id=eq.${gagnantId}&select=photo`, {
          headers:{ "apikey":SB_KEY,"Authorization":`Bearer ${SB_KEY}` }
        }).then(r=>r.json()).catch(()=>[]);
        const gagnantPhoto = gagnantPhotoArr?.[0]?.photo || null;
        fetch(`${SB_URL}/rest/v1/wall_posts`, {
          method:"POST",
          headers:{ "apikey":SB_KEY,"Authorization":`Bearer ${SB_KEY}`,"Content-Type":"application/json","Prefer":"return=minimal" },
          body: JSON.stringify({ joueur_id:gagnantId, joueur_pseudo:gagnantNom, joueur_photo:gagnantPhoto, contenu, date:Date.now() }),
        }).catch(()=>{});
      }

      setResultEnregistre(true);
      if (onDuelTermine) onDuelTermine({ gagnantId });
    } catch(e) { console.error("Erreur enregistrement duel:", e); }
  };

  // ── Suivi live session ────────────────────────────────────────────────────
  const createLiveSession = async () => {
    // Détermine les 2 joueurs : vrai duel OU partie bot (toi vs le « fantôme » d'un ami).
    let p1, p2, botSide = 0, mode, manches, duelId = null;
    if (modeDuel && duel?.id) {
      mode = duel.mode || "501"; manches = duel.manches || 1;
      p1 = { id:String(duel.challenger_id), pseudo:duel.challenger_pseudo, drix:duel.challenger_drix||1000 };
      p2 = { id:String(duel.defie_id), pseudo:duel.defie_pseudo, drix:duel.defie_drix||1000 };
      // Un VRAI duel (une ligne de la table duels : id uuid + type) : on relie la partie à son
      // duel (duel_id). C'est par ce lien que le bot retrouve les volées de ses 10 dernières
      // manches DRIX. Les faux duels (match de tournoi « potes-… », doublette, partie libre)
      // n'ont pas d'id de duel : rien à relier.
      if (UUID_DUEL.test(String(duel.id)) && TYPES_DUEL_REEL.includes(duel.type)) duelId = String(duel.id);
    } else if (botPseudo && joueurs?.length >= 2) {
      mode = config.mode; manches = config.manches;
      const slot = (j) => j.nom === botPseudo
        ? { id:String(botAmi?.id || ""), pseudo:botPseudo, drix:botAmi?.drix || 1000, bot:true }
        : { id:String(joueur?.id || ""), pseudo:joueur?.pseudo || j.nom, drix:joueur?.drix || 1000, bot:false };
      p1 = slot(joueurs[0]); p2 = slot(joueurs[1]);
      botSide = p1.bot ? 1 : 2; // quel côté est le bot (pour la mention « bot »)
    } else {
      return;
    }
    try {
      const format = manches === 1 ? "Bo1" : `Bo${manches * 2 - 1}`;
      const sv = parseInt(mode) || 501;
      // Partie reprise après une coupure : la nouvelle session part du vrai score, pas de 0–0.
      const reprise = (joueurs || []).some((j) => (j?.flechettes || 0) > 0);
      const etatInitial = (j) => {
        const flech = j?.flechettes || 0, tours = j?.tours || [];
        return { moy: flech > 0 ? Math.round(j.totalPoints / flech * 3 * 10) / 10 : 0, volees: tours.length, flech, total_pts: j?.totalPoints || 0, nb180: tours.filter(v => v === 180).length, reste: j?.score ?? sv, max_finish:0, busts: j?.busts || 0, ...(reprise ? { reprise:true } : {}) };
      };
      const body = {
        mode, format,
        joueur1_id:p1.id, joueur1_pseudo:p1.pseudo, joueur1_drix:p1.drix,
        joueur2_id:p2.id, joueur2_pseudo:p2.pseudo, joueur2_drix:p2.drix,
        debut:Date.now(), statut:"en_cours",
        score1: joueurs?.[0]?.manchesGagnees || 0, score2: joueurs?.[1]?.manchesGagnees || 0,
        stats_j1: etatInitial(joueurs?.[0]), stats_j2: etatInitial(joueurs?.[1]),
        ...(botSide ? { bot_side: botSide } : {}), // colonne ajoutée par migration ; seulement en mode bot
        ...(duelId ? { duel_id: duelId } : {}),     // seulement pour un vrai duel
      };
      const postLive = (b) => fetch(`${SB_URL}/rest/v1/live_sessions`, {
        method:"POST",
        headers:{ "apikey":SB_KEY, "Authorization":`Bearer ${SB_KEY}`, "Content-Type":"application/json", "Prefer":"return=representation" },
        body: JSON.stringify(b),
      });
      let r = await postLive(body);
      let text = await r.text();
      // Filet : si la colonne bot_side n'existe pas encore en base, on réessaie sans elle
      // (la diffusion live marche, seul le petit badge BOT manquera tant que la migration n'est pas passée).
      if (!r.ok && botSide && /bot_side/.test(text)) {
        const { bot_side, ...sansBot } = body; // eslint-disable-line no-unused-vars
        r = await postLive(sansBot);
        text = await r.text();
      }
      // Même filet pour duel_id : si la base le refuse (colonne absente, lien refusé…), la partie
      // live part quand même — le bot retrouvera ce duel à l'heure, comme les anciens.
      if (!r.ok && duelId && /duel_id/.test(text)) {
        const { duel_id, ...sansLien } = body; // eslint-disable-line no-unused-vars
        r = await postLive(sansLien);
        text = await r.text();
      }
      if (!r.ok) { console.error("createLiveSession HTTP error:", r.status, text); return; }
      const d = text ? JSON.parse(text) : null;
      const row = Array.isArray(d) ? d[0] : d;
      if (row?.id) {
        liveIdRef.current = row.id;
        liveIdsRef.current = [p1.id, p2.id];
        liveVoleeNumRef.current = [0,0];
        liveMaxFinishRef.current = [0,0];
        liveRepriseRef.current = reprise;
        console.log("✅ Live session créée:", row.id);
      } else {
        console.error("createLiveSession: pas d'id dans la réponse", d);
      }
    } catch(e) { console.error("createLiveSession exception:", e); }
  };

  const pushLiveVolee = async (joueurIdx, score, isBust, isFinish, updatedJoueurs) => {
    if (!liveIdRef.current) return;
    // ⚠️ NE JAMAIS enregistrer les fléchettes du BOT. La place du bot porte l'id du VRAI ami
    // (liveIdsRef, voir createLiveSession) : écrire ses volées revenait à les ranger dans
    // l'historique de cette personne. Or c'est exactement cet historique que calculerProfilBot
    // relit pour calibrer le bot (mode « replay ») — le bot se recalibrait donc sur ses propres
    // exploits et devenait plus fort à chaque partie (constaté : 50 → 86 → 113 → 167 de moyenne
    // en trois soirées, pour un joueur qui tourne à 50). Seules les vraies fléchettes comptent.
    const estLeBot = !!botPseudo && updatedJoueurs?.[joueurIdx]?.nom === botPseudo;
    liveVoleeNumRef.current[joueurIdx]++;
    if (isFinish && score > 0) liveMaxFinishRef.current[joueurIdx] = Math.max(liveMaxFinishRef.current[joueurIdx], score);
    const j = updatedJoueurs[joueurIdx];
    const flech = j.flechettes;
    const moy = flech > 0 ? Math.round(j.totalPoints / flech * 3 * 10) / 10 : 0;
    const nb180 = (j.tours||[]).filter(v => v===180).length;
    const reste = isBust ? j.score : j.score; // j.score already updated correctly
    const statsKey = joueurIdx === 0 ? "stats_j1" : "stats_j2";
    const scoreKey = joueurIdx === 0 ? "score1" : "score2";
    try {
      await Promise.all([
        fetch(`${SB_URL}/rest/v1/live_sessions?id=eq.${liveIdRef.current}`, {
          method:"PATCH",
          headers:{ apikey:SB_KEY, Authorization:`Bearer ${SB_KEY}`, "Content-Type":"application/json", Prefer:"return=minimal" },
          body: JSON.stringify({ [statsKey]:{ moy, volees:j.tours.length, flech, total_pts:j.totalPoints, nb180, reste, max_finish:liveMaxFinishRef.current[joueurIdx], busts:j.busts || 0, ...(liveRepriseRef.current ? { reprise:true } : {}) }, [scoreKey]:j.manchesGagnees }),
        }),
        estLeBot ? Promise.resolve() : suivreEnvoi(fetch(`${SB_URL}/rest/v1/live_volees`, {
          method:"POST",
          headers:{ apikey:SB_KEY, Authorization:`Bearer ${SB_KEY}`, "Content-Type":"application/json", Prefer:"return=minimal" },
          body: JSON.stringify({ session_id:liveIdRef.current, joueur_id:liveIdsRef.current[joueurIdx], numero_volee:liveVoleeNumRef.current[joueurIdx], score:isBust?-1:score, reste, date:Date.now() }),
        })),
      ]);
    } catch(e) { console.warn("pushLiveVolee:", e); }
  };

  const closeLiveSession = async () => {
    if (!liveIdRef.current) return;
    try {
      await fetch(`${SB_URL}/rest/v1/live_sessions?id=eq.${liveIdRef.current}`, {
        method:"PATCH",
        headers:{ apikey:SB_KEY, Authorization:`Bearer ${SB_KEY}`, "Content-Type":"application/json", Prefer:"return=minimal" },
        body: JSON.stringify({ statut:"termine" }),
      });
    } catch(e) { console.warn("closeLiveSession:", e); }
    liveIdRef.current = null;
  };

  // Snapshot COMPLET pour rollback total (scores + tours + ordre + manche + historique manches)
  const snapshot = () => ({
    joueurs: joueurs.map(j => ({
      nom: j.nom, score: j.score, manchesGagnees: j.manchesGagnees,
      flechettes: j.flechettes, totalPoints: j.totalPoints,
      scorePrecedent: j.scorePrecedent, tours: [...j.tours], busts: j.busts || 0,
    })),
    actifIdx,
    // Pour « Retour » : la session live et le dernier n° de volée envoyé par joueur à cet instant.
    liveSess: liveIdRef.current, liveNums: [...liveVoleeNumRef.current],
    mancheEnCours,
    mancheStart: { vol:[...mancheStart.vol], pts:[...mancheStart.pts], nbtours:[...mancheStart.nbtours], flechettes:[...mancheStart.flechettes] },
    manchesHistory: [...manchesHistory],
  });

  // ⚠️ La photo est prise TOUT DE SUITE, pas dans la fonction passée à setHistorique : React
  // l'exécute plus tard, APRÈS l'envoi de la volée, et elle lisait alors le n° de volée suivant
  // (« Retour » effaçait à partir du mauvais n° et laissait la volée annulée en base).
  const pushHistorique = () => { const snap = snapshot(); setHistorique(h => [...h.slice(-14), snap]); };

  // opts (mode « fléchette par fléchette » uniquement) : { darts, dbl }
  //   darts = nombre RÉEL de fléchettes lancées (1..3) au lieu des 3 assumées
  //   dbl   = double du finish déjà connu ("1".."20" | "B" | null) → aucune popup
  // Sans opts, le comportement est STRICTEMENT identique à avant (mode « score total »).
  const envoyer = (overrideVal, opts) => {
    if (!joueurs || lockRef.current.envoi) return;
    const val = overrideVal !== undefined ? overrideVal : parseInt(input);
    // overrideVal autorise val=0 (bouton NO SCORE) sans avoir tapé "0"
    if (overrideVal === undefined && (!input || isNaN(val) || val < 0 || val > 180)) { setInput(""); return; }
    if (overrideVal !== undefined && (isNaN(val) || val < 0 || val > 180)) return;
    lockRef.current.envoi = true; // verrou anti double-tap : relâché par l'effet quand joueurs/actifIdx/pendingVolee change

    const nbReel = opts && opts.darts >= 1 && opts.darts <= 3 ? opts.darts : null;
    // bust forcé : Double Out non respecté (le total est valide, mais la manche ne
    // peut pas se terminer sur autre chose qu'un double) → on garde le VRAI total.
    const bustForce = !!(opts && opts.bust);
    const joueur = joueurs[actifIdx];
    const nouveau = joueur.score - val;

    // Bust → 3 fléchettes assumées, ou le nombre réel si on le connaît
    if (bustForce || nouveau < 0 || nouveau === 1) {
      pushHistorique();
      const updated = joueurs.map((j, i) => i === actifIdx ? { ...j, scorePrecedent: val, flechettes: j.flechettes + (nbReel ?? 3), busts: (j.busts || 0) + 1 } : j);
      setJoueurs(updated); setActifIdx((actifIdx + 1) % joueurs.length); setInput(""); setVolee([]); setMult(1);
      pushLiveVolee(actifIdx, val, true, false, updated);
      return;
    }

    // Finish (score → 0) ou zéro pointé (NO SCORE)
    if (nouveau === 0 || val === 0) {
      pushHistorique();
      setInput("");
      if (nbReel) {
        // Mode fléchette : on connaît déjà le nombre de fléchettes ET le double →
        // aucune des deux popups, on finalise directement.
        setVolee([]); setMult(1);
        if (nouveau === 0) {
          finaliserFinish(val, nbReel);
          enregistrerFinishDouble(opts?.dbl ?? null, joueur.nom);
        } else {
          const updatedZ = joueurs.map((j, i) => i === actifIdx
            ? { ...j, tours: [...j.tours, 0], flechettes: j.flechettes + nbReel, scorePrecedent: 0 } : j);
          setJoueurs(updatedZ); setActifIdx((actifIdx + 1) % joueurs.length);
          pushLiveVolee(actifIdx, 0, false, false, updatedZ);
        }
        return;
      }
      setPendingVolee({ val, type: nouveau === 0 ? "finish" : "zero" });
      return;
    }

    // Volée normale — 3 fléchettes assumées, ou le nombre réel si on le connaît
    pushHistorique();
    setVolee([]); setMult(1);
    const updatedN = joueurs.map((j, i) => i === actifIdx
      ? { ...j, score: nouveau, tours: [...j.tours, val], flechettes: j.flechettes + (nbReel ?? 3), totalPoints: j.totalPoints + val, scorePrecedent: val }
      : j
    );
    setJoueurs(updatedN);
    setActifIdx((actifIdx + 1) % joueurs.length); setInput("");
    pushLiveVolee(actifIdx, val, false, false, updatedN);
    // ⭐ Célébration XP live — grosse volée ≥ 120 (180 → +50, 140-179 → +20, 120-139 → +10)
    if (val >= 120 && modeDuel) {
      const xp = val >= 180 ? 180 : val >= 140 ? 20 : 10;
      setLiveXpNotif({ label:`🔥 ${val} pts ! Grosse volée`, xp });
      setTimeout(() => setLiveXpNotif(null), 2500);
    }
  };

  // Finalise réellement un FINISH. Extrait de confirmerVolee pour pouvoir être appelé
  // APRÈS la fenêtre « sur quel double as-tu fini ? » — la logique de jeu est inchangée.
  const finaliserFinish = (val, nbFlechettes) => {
    const joueur = joueurs[actifIdx];
    const newManches = joueur.manchesGagnees + 1;
    const updated = joueurs.map((j, i) => i === actifIdx
      ? { ...j, score: 0, manchesGagnees: newManches, tours: [...j.tours, val], flechettes: j.flechettes + nbFlechettes, totalPoints: j.totalPoints + val, scorePrecedent: val }
      : j
    );
    const manchesTotal = modeDuel ? (duel?.manches || 1) : config.manches;
    const startScore = modeDuel ? parseInt(duel?.mode || "501") : startVal;
    // Détail par manche : en duel DRIX ET en partie bot (2 joueurs) → stats manche par manche.
    // buildMancheDetail compare DEUX joueurs (le gagnant et l'autre) : on le construit dès qu'ils
    // sont deux, y compris en partie libre — c'est ce qui alimente la fiche « Plus de stats »
    // (First 9, checkout, keep/break, meilleure manche). À 3 joueurs ou plus, on ne peut pas.
    const mancheDetail = (modeDuel || botPseudo || updated.length === 2) ? buildMancheDetail(updated, actifIdx, mancheStart, startScore, mancheEnCours) : null;
    if (newManches >= manchesTotal) {
      const allManches = mancheDetail ? [...manchesHistory, mancheDetail] : manchesHistory;
      setJoueurs(updated);
      setManchesHistory(allManches);
      const scoreC = actifIdx === 0 ? newManches : updated[0].manchesGagnees;
      const scoreD = actifIdx === 1 ? newManches : updated[1].manchesGagnees;
      const moyC = parseFloat(moyenneCalc(updated[0]));
      const moyD = parseFloat(moyenneCalc(updated[1]));
      setGagnant({ ...joueur, manchesGagnees:newManches, tours:[...joueur.tours,val], totalPoints:joueur.totalPoints+val, flechettes:joueur.flechettes+nbFlechettes });
      pushLiveVolee(actifIdx, val, false, true, updated);
      setEtape("fin");
      if (modeDuel || onResultat) enregistrerResultatDuel(joueur.nom, scoreC, scoreD, moyC, moyD, allManches, updated);
      return;
    }
    if (mancheDetail) setManchesHistory(h => [...h, mancheDetail]);
    setMancheStart({
      vol:      updated.map(j => Math.round(j.flechettes / 3)),
      pts:      updated.map(j => j.totalPoints),
      nbtours:  updated.map(j => j.tours.length),
      flechettes: updated.map(j => j.flechettes),
    });
    const nextManche = mancheEnCours + 1;
    const nextStart = (bulleStartIdx + nextManche) % updated.length;
    setMancheEnCours(nextManche);
    setJoueurs(updated.map(j => ({ ...j, score: modeDuel ? parseInt(duel?.mode||"501") : startVal, scorePrecedent: null })));
    pushLiveVolee(actifIdx, val, false, true, updated);
    // ⭐ Célébration XP live — gros finish ≥ 120 (XP de la volée + 30 du finish)
    if (val >= 120 && modeDuel) {
      const volXp = val >= 180 ? 180 : val >= 140 ? 20 : 10;
      setLiveXpNotif({ label:`🏆 Finish ${val} !`, xp: volXp + 30 });
      setTimeout(() => setLiveXpNotif(null), 2800);
    }
    setActifIdx(nextStart);
  };

  // Appelé après sélection du nb de fléchettes dans la popup
  const confirmerVolee = (nbFlechettes) => {
    if (lockRef.current.confirm || !pendingVolee || !joueurs) return;
    // Anti-double validation : si pendingVolee est déjà null on sort immédiatement
    if (nbFlechettes < 1 || nbFlechettes > 3) return;
    lockRef.current.confirm = true; // verrou anti double-tap : relâché par l'effet quand pendingVolee repasse à null
    const { val, type } = pendingVolee;
    const joueur = joueurs[actifIdx];
    setPendingVolee(null);

    if (type === "finish") {
      const isBotFin = botPseudo && joueur.nom === botPseudo;
      if (!isBotFin) {
        // Ouvre la fenêtre « sur quel double as-tu fini ? ». La partie N'AVANCE PAS
        // tant qu'on n'a pas choisi (finalisation dans pickFinishDouble).
        const pid = modeDuel ? (actifIdx === 0 ? duel?.challenger_id : duel?.defie_id) : null;
        lockRef.current.finishDbl = false;
        setFinishSel(null);
        setFinishDblPrompt({ val, nb: nbFlechettes, name: joueur.nom, profileId: pid || null });
        return;
      }
      finaliserFinish(val, nbFlechettes); // le bot : pas de fenêtre
      return;
    }

    // type === "zero" : NO SCORE — volée à 0 point avec nb de fléchettes réel
    const updatedZ = joueurs.map((j, i) => i === actifIdx
      ? { ...j, tours: [...j.tours, 0], flechettes: j.flechettes + nbFlechettes, scorePrecedent: 0 }
      : j
    );
    setJoueurs(updatedZ); setActifIdx((actifIdx + 1) % joueurs.length);
    pushLiveVolee(actifIdx, 0, false, false, updatedZ);
  };

  // Enregistre la stat « finish favori » sur le profil. Best-effort : n'impacte JAMAIS la partie.
  // Partagé par la popup (mode total) et par le mode fléchette (où le double est déduit tout seul).
  const enregistrerFinishDouble = (dbl, nomJoueur, profileIdConnu) => {
    if (dbl == null) return;                        // pas un double (autorisé) ou « Passer »
    (async () => {
      try {
        let id = profileIdConnu ?? (modeDuel ? (actifIdx === 0 ? duel?.challenger_id : duel?.defie_id) : null);
        if (!id) { const prof = await dbJ.getJoueurByPseudo(nomJoueur); id = prof?.id; } // partie libre : profil retrouvé par pseudo
        if (!id) return;                            // joueur anonyme (« Joueur 1 ») → rien à noter
        const m = { ...(await dbJ.getFinishs(id)) };
        m[dbl] = (m[dbl] || 0) + 1;
        await dbJ.updateJoueur(id, { finishs_doubles: m });
      } catch { /* stat best-effort */ }
    })();
  };

  // Choix du double de finish → finalise la partie + enregistre la stat sur le profil.
  const pickFinishDouble = (dbl) => {
    if (lockRef.current.finishDbl) return;
    lockRef.current.finishDbl = true;
    const pfd = finishDblPrompt;
    setFinishDblPrompt(null);
    setFinishSel(null);
    if (!pfd) return;
    finaliserFinish(pfd.val, pfd.nb);              // la partie avance MAINTENANT
    enregistrerFinishDouble(dbl, pfd.name, pfd.profileId);
  };

  // ── Mode bot : quand c'est au tour du bot, il joue tout seul (petit délai « suspense ») ──
  useEffect(() => {
    if (!botPseudo || etape !== "jeu" || gagnant || !joueurs || botAnnonce) return; // pause pendant l'annonce
    const botIdx = joueurs.findIndex((j) => j.nom === botPseudo);
    if (botIdx < 0 || actifIdx !== botIdx) return;
    const t = setTimeout(() => {
      if (pendingVolee) {
        // Le bot confirme sa volée tout seul (finish : 2-3 fléchettes, sinon 3).
        confirmerVolee(pendingVolee.type === "finish" ? (Math.random() < 0.5 ? 2 : 3) : 3);
      } else {
        const reste = joueurs[botIdx].score;
        const score = genererScoreBot(reste, botProfil);
        const bust = score > reste || (reste - score) === 1;
        // Pop-up « le bot a fait X » pendant 2 s, puis on enchaîne.
        setBotAnnonce({ nom: botPseudo, score, bust, finish: score === reste, reste });
        setTimeout(() => setBotAnnonce(null), 2000);
        envoyer(score);
      }
    }, pendingVolee ? 650 : 850 + Math.floor(Math.random() * 450));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botPseudo, etape, gagnant, joueurs, actifIdx, pendingVolee, botProfil, botAnnonce]);

  // ── Mode bot : à la fin de la partie, créditer un peu d'XP au joueur (jamais de DRIX) ──
  useEffect(() => {
    if (etape !== "fin" || !botPseudo || botXpRef.current) return;
    botXpRef.current = true;
    const humainGagne = !!(gagnant && gagnant.nom !== botPseudo);
    // ⚠️ AUCUN XP contre SON PROPRE bot : on pourrait en gagner a volonte (anti-farm).
    // La PUBLICATION, elle, est proposee dans les deux cas — c'est au joueur de decider
    // s'il veut partager, y compris un entrainement contre lui-meme.
    const delta = botSelf ? 0 : 15 + (humainGagne ? 15 : 0);
    if (joueur?.id) {
      if (delta > 0) {
        // On RELIT l'XP en base juste avant d'écrire : celle gardée en mémoire peut être périmée
        // (bonus de bulle gagné dans un duel juste avant, badges…) et écrire « mémoire + delta »
        // effaçait ces points. Sans vraie ligne lue, on n'écrit rien.
        (async () => {
          try {
            const rows = await lireSb(`joueurs?id=eq.${joueur.id}&select=xp`);
            if (!Array.isArray(rows) || rows.length === 0) return;
            const newXp = (Number(rows[0].xp) || 0) + delta;
            await dbJ.updateJoueur(joueur.id, { xp: newXp });
            if (setJoueur) setJoueur((p) => ({ ...p, xp: newXp }));
          } catch { /* hors ligne : rien d'écrit plutôt qu'une XP fausse */ }
        })();
        window.dpToast?.(`+${delta} XP ${humainGagne ? "— victoire contre le bot 🎯" : "— bien joué 👍"}`, "success");
      }

      // Le résultat n'est PLUS publié tout seul : on DEMANDE au joueur s'il veut le partager.
      // Un match contre un bot n'intéresse pas forcément le fil, et c'est à lui de choisir.
      if (joueurs?.length >= 2) {
        const botJ = joueurs.find((j) => j.nom === botPseudo);
        const humJ = joueurs.find((j) => j.nom !== botPseudo);
        const winnerJ = humainGagne ? humJ : botJ;
        const loserJ  = humainGagne ? botJ : humJ;
        const moyOf = (j) => (j && j.flechettes > 0) ? Math.round(j.totalPoints / j.flechettes * 3) : 0;
        // Photo de chaque côté : le bot = la photo de l'ami simulé (botAmi), l'humain = la sienne.
        const photoDe = (j) => j?.nom === botPseudo ? (botAmi?.photo || null) : (joueur.photo || null);
        // Détail XP côté HUMAIN (le bot ne gagne pas d'XP) : match joué (+15) + victoire (+15).
        // Contre son propre bot il n'y a pas d'XP : la carte ne doit donc afficher
        // aucune ligne d'XP, sinon elle annoncerait des points jamais credites.
        const xpLinesHum = botSelf
          ? []
          : humainGagne
            ? [{ label: "Match joué contre le bot", xp: 15 }, { label: "Victoire", xp: 15 }]
            : [{ label: "Match joué contre le bot", xp: 15 }];
        const duelPost = {
          bot: true, botNom: botPseudo, mode: config.mode,
          headline: botSelf
            ? `🪞 Entraînement — ${winnerJ?.nom} bat ${loserJ?.nom} ${winnerJ?.manchesGagnees || 0}-${loserJ?.manchesGagnees || 0}`
            : `🤖 ${winnerJ?.nom} bat ${loserJ?.nom} ${winnerJ?.manchesGagnees || 0}-${loserJ?.manchesGagnees || 0}`,
          winner: { nom: winnerJ?.nom, nbManches: winnerJ?.manchesGagnees || 0, total: 0, elo: 0, xp: humainGagne ? delta : 0, xpLines: humainGagne ? xpLinesHum : [], moy: moyOf(winnerJ), photo: photoDe(winnerJ) },
          loser:  { nom: loserJ?.nom,  nbManches: loserJ?.manchesGagnees || 0,  total: 0, elo: 0, xp: humainGagne ? 0 : delta, xpLines: humainGagne ? [] : xpLinesHum, moy: moyOf(loserJ), photo: photoDe(loserJ) },
          manches: manchesHistory || [],
          // premierALaBulle est un indice dans le tableau PASSÉ (gagnant, perdant), pas dans `joueurs` :
          // sinon keep et break s'inversaient quand celui qui avait commencé perdait.
          stats: calculerStatsMatch({ joueurs: [winnerJ, loserJ].filter(Boolean), manches: manchesHistory || [],
            premierALaBulle: Math.max(0, [winnerJ, loserJ].filter(Boolean).findIndex((j) => j.nom === joueurs[bulleStartIdx]?.nom)) }),
          statsManches: statsParManche({ joueurs: [winnerJ, loserJ].filter(Boolean), manches: manchesHistory || [] }),
        };
        // La charge utile est mise DE CÔTÉ, pas seulement capturée dans cette fonction : le bouton
        // « Publier au Comptoir » de l'écran de fin doit pouvoir la renvoyer plus tard, si la
        // fenêtre a été ratée ou si le joueur change d'avis après avoir dit « Non ».
        setPostBot(duelPost);
        confirmer("Veux-tu publier ce match sur le Comptoir ?", { ok: "Publier", annuler: "Non" })
          .then((oui) => { if (oui) publierPostBot(duelPost); });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etape, botPseudo, gagnant]);

  // ── Raccourcis 26…180 PERSONNALISÉS : les scores que CHAQUE joueur marque le plus ──
  // Duel (et tournoi) : les deux comptes du duel. Contre le bot : ton siège (le bot tape
  // tout seul). Partie libre : un nom tapé identique au pseudo d'un inscrit → ses scores.
  // ⚠️ Avant les écrans conditionnels plus bas : un hook après un `return` ferait planter React.
  const siegesRaccourcis = (joueurs || []).map((j, i) => {
    // Duel : en mode duel, `joueurs` vaut toujours [challenger, défié], dans cet ordre (on ne
    // se fie PAS aux noms : deux équipes de tournoi peuvent s'appeler pareil).
    // Tournoi : le COMPTE est fourni à part (challenger_compte_id) — ses challenger_id sont des
    // inscriptions, et une équipe de doublette n'a pas de compte unique (→ rangée par défaut).
    // Un « duel » sans aucun identifiant (scoreur de l'accueil) est une partie libre : noms tapés.
    if (modeDuel && duel && ("challenger_compte_id" in duel || duel.challenger_id || duel.defie_id)) {
      const compte = "challenger_compte_id" in duel
        ? (i === 0 ? duel.challenger_compte_id : duel.defie_compte_id)
        : (i === 0 ? duel.challenger_id : duel.defie_id);
      return compte ? { id: String(compte) } : {};
    }
    if (botPseudo && j.nom === botPseudo) return { bot: true };
    if (joueur?.id && j.nom === joueur.pseudo) return { id: String(joueur.id) };
    return { pseudo: j.nom };   // nom tapé → le compte qui a exactement ce pseudo, s'il existe
  });
  const raccourcis = useRaccourcis(siegesRaccourcis, lireSb, numPartie);

  // Moyenne globale (pour écran fin)
  const moyenneCalc = (j) => {
    if (!j || j.flechettes === 0) return "0.00";
    return ((j.totalPoints / j.flechettes) * 3).toFixed(2);
  };
  const moyenne = moyenneCalc;

  // Moyenne par manche en cours (repart à 0 à chaque nouvelle manche)
  const moyenneManche = (j, idx) => {
    const flech = j.flechettes - (mancheStart.flechettes?.[idx] ?? 0);
    const pts   = j.totalPoints - mancheStart.pts[idx];
    if (flech === 0) return "—";
    return ((pts / flech) * 3).toFixed(1);
  };
  const checkout = joueurs ? CHECKOUTS[joueurs[actifIdx]?.score] : null;

  // ── MODAL QUITTER ─────────────────────────────────────────────────────────
  const ModalConfirmQuitter = () => (
    <div style={{ position:"fixed", inset:0, background:"#000c", zIndex:9999, display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
      <div style={{ background:"#1a1a1a", border:"2px solid #ef4444", borderRadius:16, padding:28, maxWidth:340, width:"100%", textAlign:"center" }}>
        <div style={{ marginBottom:12, display:"flex", justifyContent:"center" }}><EmoIcon e="⚠️" size={44} color="#fbbf24"/></div>
        <h3 style={{ fontWeight:800, fontSize:18, color:"#f1f5f9", marginBottom:8 }}>Abandonner la partie ?</h3>
        <p style={{ color:"#94a3b8", fontSize:14, marginBottom:24, lineHeight:1.6 }}>
          {modeDuel ? "Le duel sera annulé et les DRIX ne seront pas mis à jour." : "La partie en cours sera perdue."}
        </p>
        <div style={{ display:"flex", gap:10 }}>
          <button onClick={()=>setShowConfirmQuitter(false)}
            style={{ flex:1, padding:"14px", borderRadius:10, border:"1px solid #2a2a2a", background:"#111", color:"#f1f5f9", fontWeight:700, fontSize:15, cursor:"pointer" }}>
            ← Continuer
          </button>
          <button onClick={quitterPartie}
            style={{ flex:1, padding:"14px", borderRadius:10, border:"none", background:"#7f1d1d", color:"#ef4444", fontWeight:700, fontSize:15, cursor:"pointer" }}>
            Quitter
          </button>
        </div>
      </div>
    </div>
  );

  // ── ÉCRAN BULLE — MODE LIBRE : choisir l'ordre de passage en cliquant ──────────
  if (etape === "bulle" && !modeDuel) {
    const complet = ordreBulle.length === config.noms.length;
    return (
      <div style={{ maxWidth:480, margin:"0 auto", padding:"40px 20px", fontFamily:"Inter,sans-serif", textAlign:"center" }}>
        <div style={{ marginBottom:16, display:"flex", justifyContent:"center" }}><EmoIcon e="🎯" size={60} color="#f97316"/></div>
        <h2 style={{ fontWeight:900, fontSize:24, color:"#f1f5f9", marginBottom:8 }}>La bulle</h2>
        <p style={{ color:"#94a3b8", fontSize:14, marginBottom:8, lineHeight:1.6 }}>
          Faites la bulle, puis cliquez sur les joueurs <strong style={{ color:"#f1f5f9" }}>dans l'ordre de passage</strong> :
          d'abord celui qui commence, puis le suivant…
        </p>
        <p style={{ color:"#f97316", fontSize:13, fontWeight:700, marginBottom:24 }}>
          {complet ? "✅ Ordre défini — clique sur « C'est parti »"
            : ordreBulle.length === 0 ? "👉 Clique sur le joueur qui commence"
            : `${ordreBulle.length} / ${config.noms.length} placés`}
        </p>
        <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
          {config.noms.map((nom, idx) => {
            const pos = ordreBulle.indexOf(idx);
            const place = pos >= 0;
            return (
              <button key={idx} onClick={() => clicBulleJoueur(idx)}
                style={{ padding:"18px 20px", borderRadius:16, border:`2px solid ${place ? "#22c55e" : "#f97316"}`, background: place ? "#22c55e18" : "#f9731622", color:"#f1f5f9", fontWeight:800, fontSize:18, cursor:"pointer", display:"flex", alignItems:"center", gap:12, transition:"all .15s", textAlign:"left" }}>
                <span style={{ width:30, height:30, borderRadius:"50%", background: place ? "#22c55e" : "#3a3a3a", color:"#fff", display:"flex", alignItems:"center", justifyContent:"center", fontWeight:900, fontSize:15, flexShrink:0 }}>
                  {place ? pos + 1 : "?"}
                </span>
                <span style={{ flex:1 }}>{nom || `Joueur ${idx + 1}`}{pos === 0 && <span style={{ fontSize:13, color:"#94a3b8", fontWeight:500, marginLeft:8 }}>commence</span>}</span>
                {place && <span style={{ fontSize:12.5, color:"#86efac", fontWeight:700, flexShrink:0 }}>✕ corriger</span>}
              </button>
            );
          })}
        </div>
        {complet && (
          <button onClick={() => demarrerAvecBulle(0, ordreBulle.map((i) => config.noms[i] || `Joueur ${i + 1}`))}
            style={{ width:"100%", marginTop:22, padding:"18px", borderRadius:14, border:"none", fontWeight:900, fontSize:18, cursor:"pointer", background:"linear-gradient(135deg,#f97316,#ea580c)", color:"#fff" }}>
            <EmoIcon e="🎯" size={18} style={{ verticalAlign:"-3px", marginRight:8 }}/>C'est parti
          </button>
        )}
        {ordreBulle.length > 0 && (
          <button onClick={() => setOrdreBulle([])}
            style={{ marginTop:14, background:"none", border:"none", color:"#94a3b8", cursor:"pointer", fontSize:13 }}>
            ↺ Recommencer l'ordre
          </button>
        )}
        <div>
          <button onClick={() => setEtape("config")}
            style={{ marginTop:8, background:"none", border:"none", color:"#94a3b8", cursor:"pointer", fontSize:13 }}>
            ← Retour aux réglages
          </button>
        </div>
      </div>
    );
  }

  // ── ÉCRAN BULLE (duel) ─────────────────────────────────────────────────────────
  if (etape === "bulle") {
    const n0 = duel?.challenger_pseudo || "Joueur 1";
    const n1 = duel?.defie_pseudo || "Joueur 2";
    return (
      <div style={{ maxWidth:480, margin:"0 auto", padding:"40px 20px", fontFamily:"Inter,sans-serif", textAlign:"center" }}>
        <div style={{ marginBottom:16, display:"flex", justifyContent:"center" }}><EmoIcon e="🎯" size={60} color="#f97316"/></div>
        <h2 style={{ fontWeight:900, fontSize:24, color:"#f1f5f9", marginBottom:8 }}>Qui commence ?</h2>
        <p style={{ color:"#94a3b8", fontSize:14, marginBottom:32, lineHeight:1.6 }}>
          Le joueur qui a gagné la bulle commence la première manche.<br/>
          <span style={{ fontSize:12 }}>L'adversaire commencera la manche suivante, et ainsi de suite.</span>
        </p>
        <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
          {[n0, n1].map((nom, idx) => (
            <button key={idx} onClick={() => demarrerAvecBulle(idx)}
              style={{ padding:"22px 20px", borderRadius:16, border:`2px solid ${idx===0?"#f97316":"#60a5fa"}`, background:`${idx===0?"#f97316":"#60a5fa"}22`, color:"#f1f5f9", fontWeight:800, fontSize:20, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:12, transition:"all .15s" }}
              onMouseEnter={e=>{e.currentTarget.style.background=`${idx===0?"#f97316":"#60a5fa"}44`;}}
              onMouseLeave={e=>{e.currentTarget.style.background=`${idx===0?"#f97316":"#60a5fa"}22`;}}>
              <EmoIcon e={idx===0?"🟠":"🔵"} size={28} color={idx===0?"#f97316":"#60a5fa"} fill={idx===0?"#f97316":"#60a5fa"}/>
              {nom}
              <span style={{ fontSize:14, color:"#94a3b8", fontWeight:500 }}>commence</span>
            </button>
          ))}
        </div>
        <button onClick={()=>{ if(onQuitter) onQuitter(); else if(setPage) setPage("defi"); }}
          style={{ marginTop:24, background:"none", border:"none", color:"#94a3b8", cursor:"pointer", fontSize:13 }}>
          ← Annuler
        </button>
      </div>
    );
  }

  // ── Tri de la liste des bots : DRIX (ordre d'origine), moyenne (celle affichée : ses
  // 10 dernières manches DRIX) ou dangerosité. Sans chiffre (fiche pas encore là) = en bas ;
  // à égalité, le DRIX départage.
  const valeurTri = (a) => {
    const an = analyses[cleAmi(a)]?.analyse;
    return tri === "moyenne" ? (moyenneMontree(an).moy ?? -1) : tri === "danger" ? (an?.dangerScore ?? -1) : (a.drix || 0);
  };
  const listeTriee = tri === "drix" ? amisListe
    : [...amisListe].sort((a, b) => (valeurTri(b) - valeurTri(a)) || ((b.drix || 0) - (a.drix || 0)));
  const changerTri = (k) => { setTri(k); try { localStorage.setItem("dp_bot_tri", k); } catch { /* stockage indisponible */ } };

  // ── ÉCRAN SÉLECTION D'UN AMI (mode bot) ────────────────────────────────────
  if (etape === "amis") return (
    <div style={{ maxWidth:480, margin:"0 auto", padding:"16px 16px 24px", fontFamily:"Inter,sans-serif" }}>
      <button onClick={()=>{ if (initBotAmiId) setPage?.("profil-joueur-"+initBotAmiId); else if (botStart) setPage?.("defi"); else setEtape("config"); }}
        style={{ background:"#1a1a1a", border:"1px solid #2a2a2a", borderRadius:10, color:"#cbd5e1", cursor:"pointer", fontSize:14, fontWeight:700, padding:"9px 14px", marginBottom:14, display:"inline-flex", alignItems:"center", gap:6 }}>← Retour</button>
      <h1 style={{ fontWeight:900, fontSize:24, marginBottom:4, color:"#f1f5f9", textAlign:"center" }}>🤖 Affronter un ami</h1>
      <p style={{ color:"#94a3b8", fontSize:13, marginBottom:22, textAlign:"center", lineHeight:1.5 }}>
        Choisis un ami : le bot jouera à son niveau, d'après ses vraies stats (ou son DRIX s'il a peu joué).
        {/* Seulement quand la liste montre vraiment cette moyenne (vue SQL à jour) */}
        {Object.values(analyses).some((x) => x?.analyse?.A?.avg10Dispo) && (
          <><br/><span style={{ color:"#64748b", fontSize:12 }}>MOY = sa moyenne sur ses 10 dernières manches de matchs DRIX.</span></>
        )}
      </p>
      {botPreparing ? (
        <p style={{ color:"#64748b", textAlign:"center", padding:"30px 0" }}>🤖 Préparation du bot…</p>
      ) : loadingAmis ? (
        <p style={{ color:"#64748b", textAlign:"center", padding:"30px 0" }}>Chargement de tes amis…</p>
      ) : amisListe.length === 0 ? (
        <div style={{ textAlign:"center", padding:"24px 16px", color:"#94a3b8" }}>
          <div style={{ fontSize:42, marginBottom:10 }}>🫂</div>
          <p style={{ fontSize:14, lineHeight:1.6 }}>Tu n'as pas encore d'amis dans l'app.<br/>Ajoutes-en pour pouvoir les affronter en bot !</p>
        </div>
      ) : (<>
        {/* Tri : DRIX, moyenne réelle ou dangerosité — les chiffres du profil */}
        <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:12, flexWrap:"wrap" }}>
          <span style={{ fontSize:11, color:"#64748b", fontWeight:700, marginRight:2 }}>Trier :</span>
          {[["drix", "DRIX"], ["moyenne", "Moyenne"], ["danger", "Dangerosité"]].map(([k, l]) => {
            const actif = tri === k;
            return (
              <button key={k} onClick={()=>changerTri(k)} aria-pressed={actif}
                style={{ padding:"7px 12px", borderRadius:999, cursor:"pointer", fontSize:12, fontWeight:800, transition:"background .15s, color .15s",
                  border:`1px solid ${actif ? "#f97316" : "#2a2a2a"}`, background: actif ? "#f9731622" : "#1a1a1a", color: actif ? "#f97316" : "#94a3b8" }}>
                {l}
              </button>
            );
          })}
          {analysesEtat === "charge" && <span style={{ fontSize:11, color:"#475569", marginLeft:"auto" }}>Calcul des fiches…</span>}
          {analysesEtat === "erreur" && <span style={{ fontSize:11, color:"#f59e0b", marginLeft:"auto" }}>Fiches indisponibles</span>}
        </div>
        <style>{STYLE_JAUGE}</style>
        <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
          {listeTriee.map((ami) => {
            const champ = !!ami.champion;
            const cle = cleAmi(ami);
            const an = analyses[cle]?.analyse; // ses chiffres de profil (vue SQL, ou calcul de repli)
            const couleur = champ ? "#fbbf24" : ami.drix>=1800?"#fbbf24":ami.drix>=1400?"#a78bfa":ami.drix>=1100?"#60a5fa":"#94a3b8";
            const enCours = loadingBot===ami.id;
            const ouverte = ficheOuverte === cle;
            const fiche = fiches[cle];
            const bord = champ ? "#fbbf24" : ami.self ? "#f97316" : couleur;
            return (
              <div key={cle} style={{ borderRadius:14, overflow:"hidden",
                  border: `1px solid ${ouverte ? bord + "aa" : champ ? "#fbbf2488" : ami.self ? "#f9731566" : "#2a2a2a"}`,
                  boxShadow: ouverte ? `0 0 26px ${bord}22` : champ ? "0 0 22px #fbbf2426, inset 0 1px 0 #fbbf2422" : "none",
                  transition:"border-color .2s, box-shadow .2s" }}>
              <button onClick={()=>ouvrirFiche(ami)} disabled={!!loadingBot}
                aria-expanded={ouverte}
                style={{ width:"100%", display:"flex", alignItems:"center", gap:10, padding:"12px 14px", border:"none",
                  background: champ ? "linear-gradient(135deg,#2a1e05,#1a1200)" : ami.self ? "#f9731610" : "#1a1a1a",
                  cursor: loadingBot?"default":"pointer", textAlign:"left", opacity: loadingBot && !enCours ? 0.5 : 1 }}>
                {champ
                  ? <div style={{ width:46, height:46, borderRadius:"50%", background:"radial-gradient(circle,#fbbf2455,#7c2d1233)", border:"1px solid #fbbf24aa", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, boxShadow:"0 0 14px #fbbf2455" }}><EmoIcon e="👑" size={22} color="#fbbf24"/></div>
                  : ami.photo
                    ? <img src={ami.photo} alt="" style={{ width:46, height:46, borderRadius:"50%", objectFit:"cover", flexShrink:0 }}/>
                    : <div style={{ width:46, height:46, borderRadius:"50%", background:"#f9731633", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}><EmoIcon e="🎯" size={20} color="#f97316"/></div>}
                <div style={{ flex:1, minWidth:0 }}>
                  {/* Le nom s'ellipse (« … ») ; le badge passe dessous s'il ne tient pas sur un petit écran. */}
                  <div style={{ fontWeight:800, fontSize:16, color:"#f1f5f9", display:"flex", flexWrap:"wrap", alignItems:"center", gap:"2px 6px" }}>
                    <span style={{ minWidth:0, maxWidth:"100%", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                      {champ ? "Lucky Tillter" : ami.self ? "Toi-même" : ami.pseudo}
                    </span>
                    {champ && <span style={{ fontSize:9, fontWeight:900, color:"#fbbf24", background:"#fbbf2422", border:"1px solid #fbbf2488", borderRadius:5, padding:"1px 6px", letterSpacing:.5, flexShrink:0, display:"inline-flex", alignItems:"center", gap:3 }}><EmoIcon e="👑" size={9}/>CHAMPION</span>}
                    {ami.self && <span style={{ fontSize:9, fontWeight:900, color:"#f97316", background:"#f9731622", border:"1px solid #f9731566", borderRadius:5, padding:"1px 5px", letterSpacing:.5, flexShrink:0 }}>TON BOT</span>}
                  </div>
                  <div style={{ fontSize:12, color:couleur, fontWeight:700, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{champ ? "Le prodige · sort des 180 · checkout 43%" : ami.self ? `${ami.drix} DRIX · affronte ton propre niveau` : `${ami.drix} DRIX`}</div>
                </div>
                {/* Ses chiffres de profil, visibles SANS déplier : moyenne réelle + dangerosité */}
                {an ? (
                  <div style={{ display:"flex", alignItems:"center", gap:8, flexShrink:0 }}>
                    <div style={{ textAlign:"center" }}>
                      <div style={{ fontSize:18, fontWeight:900, color:"#f1f5f9", lineHeight:1 }}>{moyenneMontree(an).moy ?? "—"}</div>
                      <div style={{ fontSize:8, fontWeight:800, color:"#64748b", letterSpacing:1, marginTop:3 }}>MOY</div>
                    </div>
                    <div role="img" aria-label={`Dangerosité ${an.dangerScore} sur 100, ${an.dangerLabel}`} title={an.dangerLabel}
                      style={{ width:34, height:34, flexShrink:0 }}>
                      <CircleGauge value={an.dangerScore} color={an.dangerColor} size={34} strokeWidth={4} compact />
                    </div>
                  </div>
                ) : analysesEtat === "charge" ? (
                  <span style={{ fontSize:11, color:"#475569", flexShrink:0 }}>…</span>
                ) : null}
                <span style={{ color: champ ? "#fbbf24" : "#a78bfa", fontWeight:900, fontSize:18,
                  display:"inline-block", transition:"transform .25s", transform: ouverte ? "rotate(90deg)" : "none" }}>
                  {enCours ? "…" : "→"}
                </span>
              </button>

              {/* ── La fiche dépliée ── */}
              {ouverte && (
                <div style={{ padding:"4px 14px 14px", background: champ ? "#1a1200" : "#141414",
                    borderTop:`1px solid ${bord}33`, animation:"dpFicheOuvre .22s ease-out both" }}>
                  <style>{`@keyframes dpFicheOuvre{0%{opacity:0;transform:translateY(-6px)}100%{opacity:1;transform:none}}`}</style>
                  {!an && !fiche ? (
                    <p style={{ color:"#64748b", fontSize:13, textAlign:"center", padding:"14px 0 6px" }}>
                      {ficheEnCharge === cle ? "Je regarde ses dernières parties…" : "…"}
                    </p>
                  ) : (() => {
                    // Les chiffres du PROFIL d'abord (les mêmes que sur sa fiche joueur) ;
                    // ceux du bot seulement en repli, quand le profil n'a rien.
                    const montree = moyenneMontree(an);
                    const moyProfil = montree.moy != null;
                    const moy = moyProfil ? montree.moy : fiche ? ficheMoyenne(fiche) : null;
                    // Sa moyenne de toute sa carrière, rappelée sous celle des 10 dernières manches
                    // quand elle est différente (c'est elle que cite la dangerosité).
                    const moyGenerale = montree.recente && an.A.avgReel != null && an.A.avgReel !== montree.moy ? an.A.avgReel : null;
                    const ck = an?.A?.checkoutPct != null ? { pct: an.A.checkoutPct, reel: true } : fiche ? ficheCheckout(fiche) : null;
                    const chances = analyses[cle]?.chances ?? 50;
                    const colChances = chances >= 50 ? "#22c55e" : "#ef4444";
                    return (
                      <>
                        <div style={{ display:"flex", gap:10, marginTop:10 }}>
                          {/* Moyenne */}
                          <div style={{ flex:1, background:"#0f0f0f", border:"1px solid #2a2a2a", borderRadius:12, padding:"10px 12px" }}>
                            <div style={{ fontSize:10, fontWeight:800, color:"#64748b", letterSpacing:1 }}>MOYENNE</div>
                            <div style={{ fontSize:32, fontWeight:900, color:"#f1f5f9", lineHeight:1.1, marginTop:2 }}>{moy ?? "…"}</div>
                            <div style={{ fontSize:11, color:"#94a3b8" }}>
                              {montree.recente && moyProfil ? texteDernieresManches(montree.n, !!ami.self) : moyProfil ? "par volée · comme son profil" : "par volée · estimée"}
                            </div>
                            {moyGenerale != null && (
                              <div style={{ fontSize:10.5, color:"#64748b", marginTop:2 }}>
                                {moyGenerale} en général{montree.moy == null ? "" : montree.moy > moyGenerale ? " · en forme" : " · en petite forme"}
                              </div>
                            )}
                          </div>
                          {/* Réussite au finish */}
                          <div style={{ flex:1.3, background:"#0f0f0f", border:"1px solid #2a2a2a", borderRadius:12, padding:"10px 12px" }}>
                            <div style={{ fontSize:10, fontWeight:800, color:"#64748b", letterSpacing:1 }}>RÉUSSITE AU FINISH</div>
                            <div style={{ display:"flex", alignItems:"baseline", gap:4, marginTop:2 }}>
                              <span style={{ fontSize:26, fontWeight:900, color: bord, lineHeight:1.1 }}>{ck ? ck.pct : "…"}</span>
                              <span style={{ fontSize:14, fontWeight:800, color: bord }}>%</span>
                            </div>
                            <div style={{ height:6, borderRadius:3, background:"#2a2a2a", marginTop:6, overflow:"hidden" }}>
                              <div style={{ width:`${ck ? Math.min(100, ck.pct * 2) : 0}%`, height:"100%", borderRadius:3,
                                background:`linear-gradient(90deg,${bord}88,${bord})`, transition:"width .5s ease-out" }} />
                            </div>
                            <div style={{ fontSize:10.5, color:"#64748b", marginTop:4 }}>{!ck ? "…" : ck.reel ? "taux réel" : "estimé"}</div>
                          </div>
                        </div>

                        {/* Les DEUX jauges du profil, calculées par la même formule que lui (scoreDanger) */}
                        <div style={{ display:"flex", gap:10, marginTop:8 }}>
                          <div style={{ flex:1.4, display:"flex", gap:10, alignItems:"center", borderRadius:12, padding:"10px 12px",
                              border:`1px solid ${an?.dangerColor || "#2a2a2a"}55`,
                              background:`linear-gradient(135deg, ${an?.dangerColor || "#2a2a2a"}18, #0f0f0f 65%)` }}>
                            <CircleGauge value={an?.dangerScore ?? 0} color={an?.dangerColor || "#94a3b8"} size={72} strokeWidth={8} />
                            <div style={{ flex:1, minWidth:0 }}>
                              <div style={{ fontSize:10, fontWeight:800, color:"#64748b", letterSpacing:1 }}>DANGEROSITÉ</div>
                              <div style={{ fontSize:14, fontWeight:900, color: an?.dangerColor || "#94a3b8", lineHeight:1.15, marginTop:2 }}>{an?.dangerLabel || "…"}</div>
                              <div style={{ fontSize:10.5, color:"#94a3b8", lineHeight:1.35, marginTop:3 }}>{an?.dangerDriver || ""}</div>
                            </div>
                          </div>
                          {!ami.self && (
                            <div style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center",
                                textAlign:"center", borderRadius:12, padding:"10px 8px", background:"#0f0f0f", border:"1px solid #2a2a2a" }}>
                              <div style={{ fontSize:10, fontWeight:800, color:"#64748b", letterSpacing:1, marginBottom:6 }}>VOS CHANCES</div>
                              <CircleGauge value={chances} color={colChances} size={64} strokeWidth={8} />
                              <div style={{ fontSize:10, color:"#94a3b8", fontWeight:700, marginTop:6 }}>
                                {chances >= 60 ? "Vous partez favori" : chances <= 40 ? "Vous êtes outsider" : "Match serré"}
                              </div>
                            </div>
                          )}
                        </div>

                        <div style={{ fontSize:11, color:"#64748b", textAlign:"center", marginTop:8 }}>
                          {fiche ? ficheSource(fiche) : "Je regarde ses dernières parties…"}
                        </div>

                        <button onClick={()=>choisirAmiBot(ami)} disabled={!!loadingBot || ficheEnCharge === cle}
                          style={{ width:"100%", marginTop:10, padding:"13px", borderRadius:12, border:"none", cursor:"pointer",
                            opacity: ficheEnCharge === cle ? 0.6 : 1,
                            fontWeight:900, fontSize:15, color: champ ? "#1a1200" : "#fff",
                            background: champ ? "linear-gradient(135deg,#fbbf24,#f59e0b)" : "linear-gradient(135deg,#f97316,#ea580c)",
                            display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}>
                          <EmoIcon e="⚔️" size={16} color={champ ? "#1a1200" : "#fff"} />
                          {enCours || ficheEnCharge === cle ? "Préparation…" : ami.self ? "AFFRONTER MON BOT" : "AFFRONTER SON BOT"}
                        </button>
                      </>
                    );
                  })()}
                </div>
              )}
              </div>
            );
          })}
        </div>
      </>)}
      <button onClick={()=>{ if (initBotAmiId) setPage?.("profil-joueur-"+initBotAmiId); else if (botStart) setPage?.("defi"); else setEtape("config"); }}
        style={{ marginTop:18, width:"100%", background:"none", border:"none", color:"#94a3b8", cursor:"pointer", fontSize:13, padding:8 }}>
        ← Retour
      </button>
    </div>
  );

  // ── ÉCRAN CONFIG ──────────────────────────────────────────────────────────
  if (etape === "config") return (
    <div style={{ maxWidth:480, margin:"0 auto", padding:"16px 16px 24px", fontFamily:"Inter,sans-serif" }}>
      <button onClick={()=>{ if (initBotAmiId) setPage?.("profil-joueur-"+initBotAmiId); else if (botPseudo) setEtape("amis"); else setPage?.("jeux"); }}
        style={{ background:"#1a1a1a", border:"1px solid #2a2a2a", borderRadius:10, color:"#cbd5e1", cursor:"pointer", fontSize:14, fontWeight:700, padding:"9px 14px", marginBottom:14, display:"inline-flex", alignItems:"center", gap:6 }}>← Retour</button>
      <h1 style={{ fontWeight:900, fontSize:26, marginBottom:4, color:"#f1f5f9", textAlign:"center", display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}><EmoIcon e="🎯" size={24} color="#f97316"/>Scoreur</h1>
      <p style={{ color:"#94a3b8", fontSize:14, marginBottom:28, textAlign:"center" }}>{botPseudo ? "Mode bot · réglages" : "Mode libre"}</p>
      <div style={{ background:"#1a1a1a", border:"1px solid #2a2a2a", borderRadius:14, padding:24, display:"flex", flexDirection:"column", gap:14 }}>
        <div>
          <label style={{ fontSize:13, fontWeight:600, color:"#94a3b8", display:"block", marginBottom:10 }}>MODE DE JEU</label>
          <div style={{ display:"flex", gap:8 }}>
            {["301","501"].map(m=>(
              <button key={m} onClick={()=>setConfig(c=>({...c,mode:m}))}
                style={{ flex:1, padding:"16px", borderRadius:12, border:"none", fontWeight:900, fontSize:22, cursor:"pointer",
                  background:config.mode===m?"linear-gradient(135deg,#f97316,#ea580c)":"#111", color:config.mode===m?"#fff":"#94a3b8" }}>
                {m}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label style={{ fontSize:13, fontWeight:600, color:"#94a3b8", display:"block", marginBottom:10 }}>PREMIER À ... MANCHES</label>
          <div style={{ display:"flex", gap:8 }}>
            {[1,2,3,4,5].map(n=>(
              <button key={n} onClick={()=>setConfig(c=>({...c,manches:n}))}
                style={{ flex:1, padding:"14px 0", borderRadius:10, border:"none", fontWeight:800, fontSize:18, cursor:"pointer",
                  background:config.manches===n?"linear-gradient(135deg,#f97316,#ea580c)":"#111", color:config.manches===n?"#fff":"#94a3b8" }}>
                {n}
              </button>
            ))}
          </div>
        </div>

        {/* ── Règle de sortie ── */}
        <div>
          <label style={{ fontSize:13, fontWeight:600, color:"#94a3b8", display:"block", marginBottom:10 }}>RÈGLE DE SORTIE</label>
          <div style={{ display:"flex", gap:8 }}>
            {[[true,"Double out","Finir sur un double"],[false,"Simple out","Finir comme on veut"]].map(([v,lab,sub])=>{
              const on = (config.doubleOut !== false) === v;
              return (
                <button key={lab} onClick={()=>setConfig(c=>({...c,doubleOut:v}))}
                  style={{ flex:1, padding:"11px 8px", borderRadius:10, border:"none", cursor:"pointer",
                    background: on ? "linear-gradient(135deg,#22c55e,#16a34a)" : "#111",
                    color: on ? "#fff" : "#94a3b8" }}>
                  <div style={{ fontWeight:800, fontSize:14 }}>{lab}</div>
                  <div style={{ fontSize:10.5, opacity:.85, marginTop:2 }}>{sub}</div>
                </button>
              );
            })}
          </div>
          <div style={{ fontSize:11, color:"#64748b", marginTop:8, lineHeight:1.5 }}>
            Le Double out est vérifié automatiquement avec le pavé <strong style={{color:"#94a3b8"}}>fléchette par fléchette</strong>.
            Au clavier « score total », l'appli ne connaît pas ta dernière fléchette : c'est à toi d'appliquer la règle.
          </div>
        </div>

        {botPseudo ? (
          <>
            {/* Adversaire bot choisi */}
            <div style={{ display:"flex", alignItems:"center", gap:12, padding:"12px 14px", borderRadius:12, background:"#a78bfa10", border:"1px solid #a78bfa33" }}>
              {botAmi?.photo
                ? <img src={botAmi.photo} alt="" style={{ width:48, height:48, borderRadius:"50%", objectFit:"cover", flexShrink:0 }}/>
                : <div style={{ width:48, height:48, borderRadius:"50%", background:"#a78bfa33", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}><EmoIcon e="🎯" size={22} color="#a78bfa"/></div>}
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:11, color:"#a78bfa", fontWeight:800, letterSpacing:.5 }}>🤖 ADVERSAIRE (BOT)</div>
                <div style={{ fontWeight:800, fontSize:17, color:"#f1f5f9", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{botPseudo}</div>
                <div style={{ fontSize:12, color:"#94a3b8" }}>{botProfil?.source==="champion" ? "👑 Champion · calé sur les vraies stats d'un pro" : `${botAmi?.drix} DRIX · ${(botProfil?.source==="stats" || botProfil?.source==="volees" || botProfil?.mode==="replay") ? "joue à son vrai niveau" : "niveau estimé (DRIX)"}`}</div>
              </div>
            </div>
            {/* Tirage au sort — au-dessus du choix à la main : c'est le geste le plus rapide
                quand on est deux, et ça évite la discussion de « qui commence ». */}
            <button onClick={()=>setPofOuvert(true)}
              style={{ width:"100%", padding:"16px", borderRadius:14, border:"2px solid #fbbf24",
                fontWeight:900, fontSize:17, cursor:"pointer", touchAction:"manipulation",
                background:"linear-gradient(135deg,#f59e0b22,#78350f22)", color:"#fbbf24", marginTop:4,
                display:"flex", alignItems:"center", justifyContent:"center", gap:9 }}>
              <EmoIcon e="🪙" size={19}/>Pile ou face
            </button>
            <button onClick={()=>{ setOrdreBulle([]); setEtape("bulle"); }}
              style={{ width:"100%", padding:"18px", borderRadius:14, border:"none", fontWeight:900, fontSize:18, cursor:"pointer",
                background:"linear-gradient(135deg,#a78bfa,#7c3aed)", color:"#fff", marginTop:4 }}>
              <EmoIcon e="🎯" size={18} style={{verticalAlign:"-3px",marginRight:8}}/>Choisir qui commence →
            </button>
            <button onClick={()=>{ if (!amisListe.length) chargerAmis(); setEtape("amis"); }}
              style={{ width:"100%", background:"none", border:"none", color:"#94a3b8", cursor:"pointer", fontSize:13, padding:6 }}>
              ← Changer d'adversaire
            </button>
            {pofOuvert && (
              <PileOuFace
                joueurs={[
                  { nom: config.noms[0] || joueur?.pseudo || "Moi", photo: joueur?.photo },
                  { nom: botPseudo, photo: botAmi?.photo },
                ]}
                onFermer={()=>setPofOuvert(false)}
                onFini={(g)=>{
                  // Le gagnant du tirage passe en PREMIER dans la liste, et commence donc
                  // (`startIdx` 0). Le bot reste reconnu par son nom, pas par sa position.
                  const noms = [config.noms[0] || joueur?.pseudo || "Moi", botPseudo];
                  setPofOuvert(false);
                  demarrerAvecBulle(0, g === 0 ? noms : [noms[1], noms[0]]);
                }}/>
            )}
          </>
        ) : (
          <>
            <JoueursConfigSection config={config} setConfig={setConfig} modeDuel={modeDuel} joueur={joueur} />
            <button onClick={demarrer}
              style={{ width:"100%", padding:"18px", borderRadius:14, border:"none", fontWeight:900, fontSize:18, cursor:"pointer",
                background:"linear-gradient(135deg,#f97316,#ea580c)", color:"#fff", marginTop:4 }}>
              <EmoIcon e="🎯" size={18} style={{verticalAlign:"-3px",marginRight:8}}/>DÉMARRER LA PARTIE
            </button>
          </>
        )}
      </div>
      <div style={{ background:"#1a1a1a", border:"1px solid #2a2a2a", borderRadius:12, padding:18, marginTop:20 }}>
        <h3 style={{ fontWeight:700, fontSize:14, marginBottom:10, color:"#f97316" }}><EmoText s="📋 Règles rapides" size={14}/></h3>
        <p style={{ color:"#94a3b8", fontSize:13, lineHeight:1.7 }}>
          Partez de {config.mode} et descendez à 0. {config.doubleOut !== false
            ? <>Le dernier lancer doit finir sur un <strong style={{ color:"#f1f5f9" }}>double</strong>.</>
            : "Le dernier lancer peut finir sur n'importe quelle case."}
          Si le score descend en dessous de 0 ou égale 1, le tour est <strong style={{ color:"#ef4444" }}>bust</strong>.
        </p>
      </div>
    </div>
  );

  // ── ÉCRAN FIN ─────────────────────────────────────────────────────────────
  if (etape === "fin") return (
    <FinScreen
      gagnant={gagnant}
      duel={duel}
      drixData={drixData}
      drixBreakdown={drixBreakdown}
      modeDuel={modeDuel}
      moyenne={moyenne}
      demarrer={demarrer}
      quitterPartie={quitterPartie}
      onRejouer={botPseudo ? rejouerBot : onRejouer}
      joueurs={joueurs}
      manchesDetail={manchesHistory}
      premierALaBulle={bulleStartIdx}
      manchesAGagner={modeDuel ? (duel?.manches || 1) : config.manches}
      publierBot={postBot ? () => publierPostBot() : null}
      etatPublication={etatPostBot}
      // Partie LIBRE seulement (ni duel, ni tournoi, ni bot) : bouton « Partager au Comptoir »
      partageLibre={!modeDuel && !onResultat && !botPseudo ? { mode: config.mode, manches: config.manches, doubleOut: config.doubleOut !== false } : null}
      joueurConnecte={joueur}
    />
  );

  // ── ÉCRAN JEU — position fixed, plein écran, zero scroll ─────────────────
  if (!joueurs) return null;
  // Le joueur qui a gagné la bulle est TOUJOURS affiché en premier
  const displayOrder = Array.from({ length: joueurs.length }, (_, i) => (bulleStartIdx + i) % joueurs.length);
  const actif = joueurs[actifIdx];
  const botIdxJeu = botPseudo ? joueurs.findIndex((j) => j.nom === botPseudo) : -1;
  const botJoue = botIdxJeu >= 0 && actifIdx === botIdxJeu && !gagnant; // c'est au bot de jouer
  const manchesTotal = modeDuel ? (duel?.manches || 1) : config.manches;

  // ── PAVÉ « FLÉCHETTE PAR FLÉCHETTE » ─────────────────────────────────────
  // ⚠️ Déclaré ICI, APRÈS `actif`/`botJoue` : ces consts sont évaluées au rendu,
  // les placer plus haut provoquerait un ReferenceError (écran noir).
  // Clé stable d'un joueur : son profil s'il est identifié (duel), sinon son pseudo.
  const clePave = (idx) => {
    if (modeDuel) {
      const id = idx === 0 ? duel?.challenger_id : duel?.defie_id;
      if (id) return "id:" + id;
    }
    const j = joueurs[idx];
    return "nom:" + ((j?.nom || "").trim().toLowerCase() || idx);
  };
  // Le pavé affiché est TOUJOURS celui du joueur qui a la main.
  const modeFlech   = (paves[clePave(actifIdx)] ?? paveParDefaut) === "flech";
  const cumulVolee  = sommeVolee(volee);
  const resteVirtuel = Math.max(0, actif.score - cumulVolee);
  const saisieFigee = botJoue || !!pendingVolee || !!finishDblPrompt || !!gagnant;
  // Double Out : appliqué UNIQUEMENT au pavé fléchette (au pavé total, on ne connaît
  // pas la dernière fléchette lancée — c'est le joueur qui applique la règle au mur).
  const doubleOut = config.doubleOut !== false;
  // Volée close (bust/finish/3 fléchettes) → on n'accepte plus de fléchette parasite.
  const voleeFermee = volee.length > 0 && verdictApresFlechette(actif.score, volee, doubleOut) !== "continue";

  // Pose une fléchette. Ferme et envoie la volée dès que la règle l'impose.
  const poserFlechette = (secteur) => {
    if (saisieFigee || voleeFermee || volee.length >= 3) return;
    if (!combinaisonAutorisee(secteur, mult)) return;   // T25 interdit
    const suite = [...volee, mkFlechette(secteur, mult)];
    setMult(1);                                          // retour auto au SIMPLE
    const total = sommeVolee(suite);
    const v = verdictApresFlechette(actif.score, suite, doubleOut);
    if (v === "continue") { setVolee(suite); return; }
    setVolee(suite);
    // Double Out : tomber pile à 0 sans double final = BUST → on prévient clairement,
    // et on envoie 0 point (le score du début de volée est conservé par envoyer()).
    if (v === "bust" && doubleOut && actif.score - total === 0) {
      setBustDouble(true);
      setTimeout(() => setBustDouble(false), 2200);
      envoyer(total, { darts: suite.length, bust: true }); // vrai total, mais bust
      return;
    }
    // bust / finish / 3e fléchette → on envoie avec le nb RÉEL de fléchettes
    envoyer(total, { darts: suite.length, dbl: v === "finish" ? doubleDuFinish(suite) : null });
  };

  // Pas de bouton « valider » : la volée part TOUTE SEULE à la 3e fléchette,
  // et plus tôt encore si c'est un finish ou un bust.

  // RETOUR : enlève la dernière fléchette ; si la volée est vide → annule la volée précédente.
  const retourFlechette = () => {
    if (saisieFigee) return;
    if (volee.length > 0) { setVolee(volee.slice(0, -1)); setMult(1); return; }
    if (historique.length === 0) { setRienAAnnuler(true); setTimeout(() => setRienAAnnuler(false), 1600); return; }
    annulerDernierCoup();
  };

  // Bascule de pavé : ne change QUE la préférence du joueur qui a la main,
  // ne touche JAMAIS la partie, et vide seulement la volée en cours.
  const appliquerBascule = () => {
    const suivant = modeFlech ? "total" : "flech";
    const maj = { ...paves, [clePave(actifIdx)]: suivant };
    setPaves(maj);
    setVolee([]); setMult(1); setInput(""); setConfirmBascule(false);
    // On n'écrit QUE la préférence de ce joueur : un autre joueur ne doit jamais
    // hériter du choix de son adversaire (l'ancienne clé globale n'est plus écrite).
    try { localStorage.setItem("dp_paves", JSON.stringify(maj)); } catch { /* stockage indispo */ }
  };
  // Une volée est commencée → on demande confirmation (les volées VALIDÉES ne bougent jamais).
  const basculerPave = () => { if (volee.length > 0) setConfirmBascule(true); else appliquerBascule(); };

  return (
    <div className="scoreur-wrap" style={{
      position: "fixed",
      top: 0, left: 0, right: 0, bottom: 0,
      background: "#0f0f0f",
      fontFamily: "Inter,sans-serif",
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
      zIndex: 500,
      touchAction: "none",
    }}>
      <style>{`.scoreur-wrap button { touch-action: manipulation; -webkit-tap-highlight-color: transparent; user-select: none; } .scoreur-wrap button:active { opacity: 0.7; transform: scale(0.95); }`}</style>
      {showConfirmQuitter && <ModalConfirmQuitter/>}

      {/* ── CÉLÉBRATION XP EN LIVE — grosse volée / finish ── */}
      {liveXpNotif && (
        <div style={{ position:"fixed",top:260,left:"50%",transform:"translateX(-50%)",zIndex:10001,
          background:"linear-gradient(135deg,#2a1c00,#3d2a00)",border:"1px solid #fbbf2466",
          borderRadius:14,padding:"10px 18px",textAlign:"center",boxShadow:"0 4px 30px #fbbf2455",
          pointerEvents:"none",minWidth:200, animation:"sxpIn .3s ease-out both" }}>
          <style>{`@keyframes sxpIn{from{opacity:0;transform:translate(-50%,-8px)}to{opacity:1;transform:translate(-50%,0)}}`}</style>
          <div style={{ fontSize:12,color:"#e2e8f0",fontWeight:700,marginBottom:2 }}><EmoText s={liveXpNotif.label} size={12}/></div>
          <div style={{ fontSize:19,fontWeight:900,color:"#fbbf24",display:"flex",alignItems:"center",justifyContent:"center",gap:5 }}>+{liveXpNotif.xp} XP <EmoIcon e="⭐" size={16}/></div>
        </div>
      )}

      {/* ── BADGE DÉBLOQUÉ EN LIVE ── */}
      {liveBadgeNotif && (
        <div style={{ position:"fixed",top:0,left:0,right:0,bottom:0,zIndex:10002,
          display:"flex",alignItems:"center",justifyContent:"center",
          background:"rgba(0,0,0,0.7)",pointerEvents:"none" }}>
          <div style={{ background:"linear-gradient(135deg,#0f2a1a,#1a4d2e)",
            border:`2px solid ${liveBadgeNotif.couleur}`,borderRadius:24,
            padding:"32px 40px",textAlign:"center",
            boxShadow:`0 0 60px ${liveBadgeNotif.couleur}66, 0 8px 40px rgba(0,0,0,0.6)`,
            animation:"badgePop .35s cubic-bezier(.34,1.56,.64,1)" }}>
            <div style={{ marginBottom:10,display:"flex",justifyContent:"center" }}><EmoIcon e={liveBadgeNotif.emoji} size={60} color={liveBadgeNotif.couleur}/></div>
            <div style={{ fontSize:10,color:"#86efac",fontWeight:800,letterSpacing:3,marginBottom:6 }}>BADGE DÉBLOQUÉ !</div>
            <div style={{ fontSize:22,fontWeight:900,color:liveBadgeNotif.couleur,marginBottom:6 }}>{liveBadgeNotif.nom}</div>
            <div style={{ fontSize:14,color:"#a7f3d0" }}>{liveBadgeNotif.desc}</div>
          </div>
          <style>{`@keyframes badgePop{0%{transform:scale(.4);opacity:0}100%{transform:scale(1);opacity:1}}`}</style>
        </div>
      )}

      {/* ── MESSAGE ANNULATION ── */}
      {annulMsg && (
        <div style={{ position:"fixed",top:16,left:"50%",transform:"translateX(-50%)",zIndex:10000,background:"#14532d",border:"1px solid #22c55e55",borderRadius:12,padding:"12px 20px",color:"#22c55e",fontWeight:700,fontSize:14,boxShadow:"0 4px 20px #000a",whiteSpace:"nowrap" }}>
          {annulMsg}
        </div>
      )}

      {/* ── POPUP ANNONCE BOT — « X a fait Y » pendant 2 s ── */}
      {botAnnonce && (
        <div style={{ position:"fixed",inset:0,background:"#000000cc",zIndex:9999,display:"flex",alignItems:"center",justifyContent:"center",padding:24 }}>
          <style>{`@keyframes botPop{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.08)}100%{transform:scale(1);opacity:1}}`}</style>
          <div style={{ background:"linear-gradient(160deg,#15001f,#0a0014)",border:"2px solid #a78bfa77",borderRadius:24,padding:"26px 36px 30px",textAlign:"center",boxShadow:"0 0 50px #a78bfa55",minWidth:240,animation:"botPop .25s cubic-bezier(.34,1.56,.64,1) both" }}>
            {botAmi?.photo
              ? <img src={botAmi.photo} alt="" style={{ width:72,height:72,borderRadius:"50%",objectFit:"cover",border:"2px solid #a78bfa",boxShadow:"0 0 20px #a78bfa66",margin:"0 auto 10px",display:"block" }}/>
              : <div style={{ width:72,height:72,borderRadius:"50%",background:"#a78bfa33",border:"2px solid #a78bfa",display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 10px" }}><EmoIcon e="🎯" size={30} color="#a78bfa"/></div>}
            <div style={{ fontSize:14,fontWeight:800,color:"#c4b5fd",letterSpacing:.5,marginBottom:8 }}>🤖 {botAnnonce.nom}</div>
            {botAnnonce.bust ? (
              <div style={{ fontSize:46,fontWeight:900,color:"#ef4444",lineHeight:1 }}>BUST !</div>
            ) : (botAnnonce.score === 0 && (botAnnonce.reste ?? 0) <= 50) ? (
              <div style={{ fontSize:30,fontWeight:900,color:"#f59e0b",lineHeight:1.1 }}>raté le double 😤</div>
            ) : (
              <>
                <div style={{ fontSize:13,color:"#94a3b8",marginBottom:4 }}>a fait</div>
                <div style={{ fontSize:68,fontWeight:900,color:"#fff",lineHeight:1,textShadow:"0 0 28px #a78bfaaa" }}>{botAnnonce.score}</div>
                {botAnnonce.finish && <div style={{ marginTop:8,fontSize:13,fontWeight:900,color:"#fbbf24",letterSpacing:1 }}>🏆 FINISH !</div>}
              </>
            )}
          </div>
        </div>
      )}

      {/* ── POPUP FLÉCHETTES — uniquement NO SCORE / FINISH ── */}
      {pendingVolee && !botJoue && (
        <div style={{ position:"fixed",inset:0,background:"#000000dd",zIndex:9998,display:"flex",alignItems:"center",justifyContent:"center",padding:24 }}>
          <div style={{ background:"#1a1a1a",border:`2px solid ${pendingVolee.type==="finish"?"#22c55e":"#f59e0b"}`,borderRadius:20,padding:28,maxWidth:340,width:"100%",textAlign:"center" }}>
            <div style={{ marginBottom:10,display:"flex",justifyContent:"center" }}><EmoIcon e={pendingVolee.type==="finish"?"🏆":"🎯"} size={48} color={pendingVolee.type==="finish"?"#fbbf24":"#f97316"}/></div>
            <h3 style={{ fontWeight:900,fontSize:19,color:"#f1f5f9",marginBottom:8 }}>
              {pendingVolee.type==="finish" ? <EmoText s="🏆 FINISH !" size={16}/> : "Volée à 0 point"}
            </h3>
            <p style={{ color:"#94a3b8",fontSize:14,marginBottom:20,lineHeight:1.6 }}>
              {pendingVolee.type==="finish"
                ? "Combien de fléchettes as-tu utilisées pour finir ?"
                : "Combien de fléchettes as-tu réellement lancées ?"
              }
            </p>
            <div style={{ display:"flex",gap:10,justifyContent:"center",marginBottom:14 }}>
              {[1,2,3].map(n => (
                <button key={n}
                  onPointerDown={e=>{ e.preventDefault(); confirmerVolee(n); }}
                  style={{
                    flex:1, padding:"18px 0", borderRadius:14, border:"none", fontWeight:900, fontSize:24, cursor:"pointer",
                    background: pendingVolee.type==="finish"
                      ? "linear-gradient(135deg,#14532d,#16a34a)"
                      : "linear-gradient(135deg,#78350f,#d97706)",
                    color:"#fff", touchAction:"manipulation", WebkitTapHighlightColor:"transparent",
                  }}>
                  {n}
                </button>
              ))}
            </div>
            <p style={{ color:"#4b5563",fontSize:11,marginBottom:14 }}>
              Appuie sur le nombre de fléchettes utilisées
            </p>
            <button
              onPointerDown={e=>{ e.preventDefault(); annulerDernierCoup(); }}
              style={{ width:"100%",padding:"12px",borderRadius:12,border:"1px solid #ef444466",background:"#1a0000",color:"#ef4444",fontWeight:700,fontSize:15,cursor:"pointer",touchAction:"manipulation",WebkitTapHighlightColor:"transparent" }}>
              <EmoIcon e="⬅" size={15} style={{verticalAlign:"-2px",marginRight:6}}/>Retour — j'ai fait une erreur
            </button>
          </div>
        </div>
      )}

      {/* ── POPUP « QUEL EST TON FINISH ? » — premium, s'ouvre APRÈS la fenêtre fléchettes ── */}
      {/* Les doubles réellement jouables pour CETTE volée. Si l'ensemble est vide (volée
          incohérente), on réactive tout plutôt que de bloquer la partie. */}
      {finishDblPrompt && (() => { const _p = doublesPossiblesFinish(finishDblPrompt.val, finishDblPrompt.nb);
        const finishPossibles = _p.size ? _p : new Set([...Array.from({length:20},(_,i)=>String(i+1)),"B"]);
        return (
        <div style={{ position:"fixed",inset:0,zIndex:9998,display:"flex",alignItems:"center",justifyContent:"center",padding:16,
          background:"rgba(6,7,12,.72)",backdropFilter:"blur(6px)",WebkitBackdropFilter:"blur(6px)",animation:"finFade .18s ease both" }}>
          <style>{`
            @keyframes finFade{from{opacity:0}to{opacity:1}}
            @keyframes finPop{from{opacity:0;transform:translateY(14px) scale(.93)}to{opacity:1;transform:translateY(0) scale(1)}}
            @keyframes finBull{0%,100%{box-shadow:0 6px 22px rgba(239,68,68,.42),inset 0 1px 0 rgba(255,255,255,.30)}50%{box-shadow:0 6px 34px rgba(239,68,68,.75),inset 0 1px 0 rgba(255,255,255,.30)}}
            .fin-btn{transition:transform .08s ease,box-shadow .15s ease,filter .15s ease;-webkit-tap-highlight-color:transparent}
            .fin-btn:active{transform:scale(.9);filter:brightness(1.25)}
            .fin-bull{animation:finBull 2.2s ease-in-out infinite;transition:transform .08s ease,filter .15s ease;-webkit-tap-highlight-color:transparent}
            .fin-bull:active{transform:scale(.96);filter:brightness(1.12)}
            .fin-pass{transition:transform .08s ease,opacity .15s;-webkit-tap-highlight-color:transparent}
            .fin-pass:active{transform:scale(.97);opacity:.7}
          `}</style>
          <div style={{ maxWidth:366,width:"100%",maxHeight:"94vh",overflowY:"auto",textAlign:"center",
            borderRadius:26,padding:"22px 18px 18px",
            background:"linear-gradient(165deg,rgba(24,26,40,.94),rgba(9,10,18,.97))",
            backdropFilter:"blur(18px)",WebkitBackdropFilter:"blur(18px)",
            border:"1px solid rgba(255,255,255,.12)",
            boxShadow:"0 26px 64px rgba(0,0,0,.62),0 0 46px rgba(34,197,94,.14),inset 0 1px 0 rgba(255,255,255,.12)",
            animation:"finPop .26s cubic-bezier(.34,1.42,.5,1) both" }}>

            {/* ── Hiérarchie : icône · NOM · titre · sous-titre ── */}
            <div style={{ display:"flex",justifyContent:"center",marginBottom:6 }}>
              <div style={{ width:52,height:52,borderRadius:16,display:"flex",alignItems:"center",justifyContent:"center",
                background:"radial-gradient(circle at 50% 35%,rgba(34,197,94,.28),rgba(34,197,94,.05))",
                border:"1px solid rgba(34,197,94,.45)",boxShadow:"0 0 22px rgba(34,197,94,.3),inset 0 1px 0 rgba(255,255,255,.15)" }}>
                <EmoIcon e="🎯" size={28} color="#4ade80"/>
              </div>
            </div>
            <div style={{ fontWeight:900,fontSize:25,lineHeight:1.05,color:"#fff",letterSpacing:.3,textShadow:"0 0 20px rgba(34,197,94,.45)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",padding:"0 6px" }}>{finishDblPrompt.name}</div>
            <div style={{ fontWeight:900,fontSize:20,color:"#4ade80",marginTop:3,letterSpacing:.2 }}>Quel est ton finish ?</div>
            <p style={{ color:"#8b93a7",fontSize:12.5,marginTop:4,marginBottom:4,lineHeight:1.5 }}>Choisis le <b style={{ color:"#cbd5e1" }}>double</b> sur lequel tu as terminé, puis valide.</p>
            <p style={{ color:"#5b6472",fontSize:11.5,marginTop:0,marginBottom:14 }}>
              Finish de <b style={{ color:"#94a3b8" }}>{finishDblPrompt.val}</b> en {finishDblPrompt.nb} fléchette{finishDblPrompt.nb>1?"s":""} · seuls les doubles jouables sont actifs
            </p>

            {/* ── Grille des doubles 1-20. Les doubles IMPOSSIBLES pour ce finish sont
                   grisés : un testeur avait pu valider « D2 » sur un finish à 3 points. ── */}
            <div style={{ display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:9 }}>
              {Array.from({length:20},(_,i)=>i+1).map(n => {
                const fav = n===16 || n===18 || n===20;
                const dispo = finishPossibles.has(String(n));
                const choisi = finishSel === String(n);
                return (
                  <button key={n} className={dispo?"fin-btn":undefined} disabled={!dispo}
                    aria-pressed={choisi}
                    onPointerDown={dispo ? (e=>{ e.preventDefault(); setFinishSel(String(n)); }) : undefined}
                    style={{ padding:"15px 0",borderRadius:14,cursor:dispo?"pointer":"not-allowed",fontWeight:800,fontSize:15.5,touchAction:"manipulation",
                      color: dispo ? "#f1f5f9" : "#3a3f4c", opacity: dispo ? 1 : .45,
                      background: choisi ? "linear-gradient(180deg,#22c55e,#15803d)" : "linear-gradient(180deg,#282838,#161620)",
                      border:`1px solid ${choisi?"#4ade80":(dispo&&fav)?"rgba(34,197,94,.55)":"rgba(255,255,255,.08)"}`,
                      boxShadow: choisi
                        ? "0 0 0 2px rgba(74,222,128,.45),0 4px 14px rgba(34,197,94,.5)"
                        : (dispo&&fav)
                          ? "0 3px 7px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.10),0 0 13px rgba(34,197,94,.30)"
                          : "0 3px 7px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.09)" }}>D{n}</button>
                );
              })}
            </div>

            {/* ── BULL — séparé, spectaculaire (finish fréquent) ── */}
            <button className={finishPossibles.has("B")?"fin-bull":undefined} disabled={!finishPossibles.has("B")}
              aria-pressed={finishSel==="B"}
              onPointerDown={finishPossibles.has("B") ? (e=>{ e.preventDefault(); setFinishSel("B"); }) : undefined}
              style={{ width:"100%",marginTop:12,padding:"15px 0",borderRadius:15,fontWeight:900,fontSize:16,letterSpacing:1,touchAction:"manipulation",
                cursor:finishPossibles.has("B")?"pointer":"not-allowed",
                opacity:finishPossibles.has("B")?1:.4, color:finishPossibles.has("B")?"#fff":"#6b7280",
                display:"flex",alignItems:"center",justifyContent:"center",gap:8,
                background: finishSel==="B" ? "linear-gradient(135deg,#22c55e,#15803d)" : "linear-gradient(135deg,#f0524a,#b91c1c)",
                border:finishSel==="B"?"1px solid #4ade80":"1px solid rgba(255,150,150,.5)",
                boxShadow: finishSel==="B" ? "0 0 0 2px rgba(74,222,128,.45),0 4px 14px rgba(34,197,94,.5)" : "none" }}>
              <EmoIcon e="🎯" size={20} color={finishPossibles.has("B")?"#fff":"#6b7280"}/>BULL
            </button>

            {/* ── Valider — rien n'est enregistre avant cet appui, on peut donc changer d'avis ── */}
            <button disabled={!finishSel}
              onPointerDown={finishSel ? (e=>{ e.preventDefault(); pickFinishDouble(finishSel); }) : undefined}
              style={{ width:"100%",marginTop:14,padding:"15px 0",borderRadius:14,fontWeight:900,fontSize:15.5,letterSpacing:.6,touchAction:"manipulation",
                cursor:finishSel?"pointer":"not-allowed",
                color: finishSel ? "#04140a" : "#4b5563",
                background: finishSel ? "linear-gradient(135deg,#4ade80,#16a34a)" : "rgba(255,255,255,.05)",
                border: finishSel ? "1px solid #86efac" : "1px solid rgba(255,255,255,.08)",
                boxShadow: finishSel ? "0 6px 20px rgba(34,197,94,.45)" : "none" }}>
              {finishSel ? `Valider ${finishSel==="B" ? "BULL" : "D"+finishSel}` : "Choisis ton double"}
            </button>

            {/* ── Passer — secondaire, discret ── */}
            <button className="fin-pass" onPointerDown={e=>{ e.preventDefault(); pickFinishDouble(null); }}
              style={{ width:"100%",marginTop:11,padding:"11px 0",borderRadius:12,cursor:"pointer",fontWeight:600,fontSize:12.5,color:"#5b6472",touchAction:"manipulation",
                background:"transparent",border:"1px solid rgba(255,255,255,.08)" }}>Passer</button>
          </div>
        </div>
      ); })()}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* HEADER COMPACT — 1 ligne                                          */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <style>{`
        @keyframes scActiveGlow { 0%,100%{box-shadow:0 0 0 1px #f9731666,0 0 18px #f9731633,inset 0 1px 0 #ffffff14} 50%{box-shadow:0 0 0 1px #f97316cc,0 0 36px #f9731666,inset 0 1px 0 #ffffff14} }
        @keyframes scScoreFlash { 0%{transform:scale(1)} 30%{transform:scale(1.08);text-shadow:0 0 24px #f9731699} 100%{transform:scale(1)} }
        @keyframes scShine     { 0%{transform:translateX(-120%) skewX(-18deg)} 60%,100%{transform:translateX(320%) skewX(-18deg)} }
        @keyframes scPulse     { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.6;transform:scale(1.25)} }
        ${KEYFRAMES_CARTE_JAUNE}
      `}</style>
      <div style={{ background:"#0a0a0a", padding:"6px 12px", display:"flex", justifyContent:"space-between", alignItems:"center", borderBottom:"1px solid #1a1a1a", flexShrink:0 }}>
        <button onClick={()=>setShowConfirmQuitter(true)}
          style={{ background:"#1a0000", border:"1px solid #7f1d1d", color:"#ef4444", cursor:"pointer", fontSize:11, fontWeight:800, padding:"5px 10px", borderRadius:8, letterSpacing:.3 }}>
          <EmoIcon e="⚠" size={11} style={{verticalAlign:"-1px",marginRight:4}}/>QUITTER
        </button>
        <div style={{ textAlign:"center", display:"flex", alignItems:"center", gap:8 }}>
          <span style={{ fontWeight:900, fontSize:12, color:"#fbbf24", letterSpacing:1.5 }}>
            {modeDuel?duel?.mode:config.mode}
          </span>
          <span style={{ color:"#475569", fontSize:10 }}>·</span>
          <span style={{ fontWeight:700, fontSize:11, color:"#94a3b8" }}>
            {/* On gagne en atteignant manchesTotal manches gagnées → « Premier à X » est plus clair que « BO » */}
            Premier à {manchesTotal} manche{manchesTotal > 1 ? "s" : ""}
          </span>
          <span style={{ color:"#475569", fontSize:10 }}>·</span>
          <span style={{ fontWeight:600, fontSize:10, color: doubleOut ? "#4ade80" : "#64748b" }}>
            {doubleOut ? "Double out" : "Simple out"}
          </span>
        </div>
        <button
          onClick={()=>setShowHistorique(true)}
          style={{ background:"#0f0a1a", border:"1px solid #4c1d9544", color:"#a78bfa", cursor:"pointer", fontSize:11, fontWeight:800, padding:"5px 10px", borderRadius:8, letterSpacing:.3, touchAction:"manipulation" }}>
          <EmoIcon e="📊" size={11} style={{verticalAlign:"-1px",marginRight:4}}/>VOLÉES
        </button>
      </div>

      {/* Correction du départ : tant qu'AUCUNE fléchette n'a été lancée, on peut revenir choisir qui commence. */}
      {modeDuel && Array.isArray(joueurs) && mancheEnCours === 0 && (historique?.length || 0) === 0 && joueurs.every(j => (j.flechettes || 0) === 0) && (
        <div style={{ background:"#1a1206", borderBottom:"1px solid #3a2a0a", padding:"7px 12px", display:"flex", alignItems:"center", justifyContent:"space-between", gap:8, flexShrink:0 }}>
          <span style={{ fontSize:12, color:"#94a3b8" }}><b style={{color:"#fbbf24"}}>{joueurs[actifIdx]?.nom}</b> commence.</span>
          <button onClick={()=>setEtape("bulle")}
            style={{ background:"#f9731622", border:"1px solid #f97316", color:"#f97316", cursor:"pointer", fontSize:11.5, fontWeight:800, padding:"5px 11px", borderRadius:8, touchAction:"manipulation", whiteSpace:"nowrap" }}>
            ← Changer qui commence
          </button>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* PLAYER CARDS PREMIUM — glow joueur actif + score massif         */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <div ref={scoresGridRef} style={{
        display:"grid",
        gridTemplateColumns: joueurs.length === 2
          ? "1fr auto 1fr"
          : `repeat(${joueurs.length}, minmax(${joueurs.length <= 3 ? "0" : "90px"}, 1fr))`,
        flexShrink:0, padding:"10px 10px", gap:8, alignItems:"stretch",
        background:"linear-gradient(180deg,#0a0a0a,#0f0f12)",
        borderBottom:"1px solid #1a1a1a",
        overflowX: joueurs.length > 3 ? "auto" : "visible",
      }}>
        {displayOrder.map((realIdx, displayI) => {
          const j = joueurs[realIdx];
          const isActif = realIdx === actifIdx;
          const fin = isFinishable(j.score); // finish possible → FOND de la carte en rouge
          // Le joueur qui joue : carte JAUNE à anneau noir (rouge si un finish est possible), et
          // tout son texte en blanc cerné de noir (contourTexte.js).
          const jaune = isActif && !fin;
          // 4 joueurs : cartes de 90 px (72 de place) → 34 px, sinon « 501 » (81 px en 42) dépassait
          // et le bord de la carte coupait le contour du dernier chiffre.
          const tailleScore = joueurs.length <= 2 ? 64 : joueurs.length === 3 ? 42 : joueurs.length === 4 ? 34 : 30;
          const tailleNom = joueurs.length <= 2 ? 13 : 12;   // nom du joueur qui joue
          const card = (
            <div key={displayI} ref={isActif ? activeCardRef : null} style={{
              position:"relative", overflow:"hidden",
              borderRadius:14, padding:"10px 8px",
              background: fin
                ? (isActif ? "linear-gradient(135deg,#8f1d1d,#3a0808)" : "linear-gradient(135deg,#3a1010,#1a0707)")
                : (isActif ? FOND_CARTE_JAUNE : "linear-gradient(135deg,#0a0a14,#070710)"),
              animation: jaune ? "scActiveJaune 2.4s ease-in-out infinite" : "none",
              border: fin ? `1px solid ${isActif ? "#ef4444" : "#ef444455"}` : (isActif ? "1px solid #000" : "1px solid #1a1a1a"),
              // l'anneau noir est posé EN DUR : si le téléphone « réduit les animations », l'animation
              // (qui le dessine aussi) s'arrête tout de suite et il disparaissait.
              boxShadow: fin && isActif ? "0 0 22px #ef444466, inset 0 0 24px #ef444426" : jaune ? "0 0 0 2px #000" : "none",
              transition:"all .3s",
              opacity: isActif ? 1 : .55,
              transform: isActif ? "scale(1)" : "scale(0.96)",
            }}>

              {/* Header carte : le nom. Plus de point orange devant quand c'est son tour : la carte
                  jaune (ou rouge) le dit déjà, et ça laisse la place au nom en plus gros.
                  Hauteur FIXE : sinon le score sautait de quelques px à chaque changement de tour. */}
              <div style={{ position:"relative", display:"flex", alignItems:"center", height:18, marginBottom:2 }}>
                {/* padding : le contour dépasse de la lettre, sans lui l'« overflow » le couperait */}
                <span style={{ fontWeight:800, fontSize: isActif ? tailleNom : 11, lineHeight:"16px", color: isActif ? "#fbbf24" : "#64748b", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", letterSpacing:.5, textTransform:"uppercase",
                  ...(isActif ? { ...texteContoure(1.5), padding:"1px 1.5px" } : {}) }}>
                  {j.nom}
                </span>
              </div>

              {/* Score MASSIF — sans effet (lisibilité max en jeu) */}
              <div style={{
                fontSize: tailleScore,
                fontWeight:900, lineHeight:.95,
                color: isActif ? "#fff" : "#475569",
                textAlign:"center", margin:"2px 0",
                fontVariantNumeric:"tabular-nums",
                ...(isActif ? texteContoure(epaisseurContour(tailleScore)) : {}),
              }}>
                {j.score}
              </div>

              {/* Dernière volée du joueur, en petit sous le reste */}
              <div style={{
                textAlign:"center", marginTop:1, marginBottom:3,
                fontSize:10.5, lineHeight:"15px", fontWeight:800, letterSpacing:.3,
                fontVariantNumeric:"tabular-nums",
                color: j.scorePrecedent == null ? "#3a3a46" : isActif ? "#fbbf24" : "#64748b",
                ...(isActif ? { fontSize:12, ...texteContoure(1.5) } : {}),
              }}>
                {j.scorePrecedent == null ? "—" : `▸ ${j.scorePrecedent}`}
              </div>

              {/* Manches : dots compactes */}
              <div style={{ display:"flex", gap:4, justifyContent:"center", marginBottom:6 }}>
                {Array.from({length: manchesTotal}).map((_,mi)=>(
                  <div key={mi} style={{
                    width:8, height:8, borderRadius:"50%",
                    // sur le jaune : manche gagnée = rond noir plein, manche à gagner = rond noir vide ;
                    // sur le rouge (finish) : rond jaune plein / rond blanc vide
                    background: mi < j.manchesGagnees
                      ? (jaune ? "#000" : isActif?"#fbbf24":"#f97316aa")
                      : (isActif ? "transparent" : "#1a1a1a"),
                    boxShadow: jaune
                      ? (mi < j.manchesGagnees ? "none" : "inset 0 0 0 1.5px #000")
                      : isActif
                        ? (mi < j.manchesGagnees ? "0 0 8px #fbbf24" : "inset 0 0 0 1.5px #ffffffaa")
                        : "none",
                  }}/>
                ))}
              </div>

              {/* DRIX live compact */}
              {modeDuel && drixData && (() => {
                const d = realIdx === 0 ? drixData.challenger : drixData.defie;
                return (
                  <div style={{ display:"flex", gap:3, justifyContent:"center", flexWrap:"wrap" }}>
                    <span style={{ background:"#14532d", color:"#4ade80", borderRadius:5, padding:"1px 5px", fontWeight:800, fontSize:10, opacity: isActif?1:.7,
                      ...(isActif ? { fontSize:11, border:"1px solid #000", ...texteContoure(1) } : {}) }}>+{d.gain}</span>
                    <span style={{ background:"#7f1d1d", color:"#f87171", borderRadius:5, padding:"1px 5px", fontWeight:800, fontSize:10, opacity: isActif?1:.7,
                      ...(isActif ? { fontSize:11, border:"1px solid #000", ...texteContoure(1) } : {}) }}>−{d.perte}</span>
                  </div>
                );
              })()}
            </div>
          );
          // Insère le séparateur VS au milieu pour 2 joueurs uniquement
          if (joueurs.length === 2 && displayI === 0) {
            return [card, (
              <div key="vs" style={{ display:"flex", alignItems:"center", justifyContent:"center", padding:"0 4px" }}>
                <div style={{ width:28, height:28, borderRadius:"50%", background:"linear-gradient(135deg,#f97316,#7c3aed)", display:"flex", alignItems:"center", justifyContent:"center", boxShadow:"0 0 12px #f9731644" }}>
                  <Swords size={14} color="#fff"/>
                </div>
              </div>
            )];
          }
          return card;
        })}
      </div>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* STATS LIVE COMPACTES + FINISH HELPER (1 ligne)                   */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <div style={{ padding:"6px 12px", background:"#0a0a0a", borderBottom:"1px solid #1a1a1a", flexShrink:0, display:"flex", alignItems:"center", gap:8, fontSize:11, position:"relative" }}>
        <span style={{ color:"#64748b", fontWeight:700 }}><EmoIcon e="🎯" size={11} style={{verticalAlign:"-1px",marginRight:3}}/>Moy <strong style={{ color:"#94a3b8" }}>{moyenneManche(actif, actifIdx)}</strong></span>
        <span style={{ color:"#475569" }}>·</span>
        <span style={{ color:"#64748b", fontWeight:700 }}>Préc <strong style={{ color:"#94a3b8" }}>{actif.scorePrecedent ?? "—"}</strong></span>
        <span style={{ color:"#475569" }}>·</span>
        <span style={{ color:"#64748b", fontWeight:700 }}><EmoIcon e="🎯" size={11} style={{verticalAlign:"-1px",marginRight:3}}/><strong style={{ color:"#94a3b8" }}>{actif.flechettes}</strong></span>
        {checkout && (
          <div style={{ marginLeft:"auto", display:"flex", alignItems:"center", gap:5, background:"linear-gradient(90deg,#1a1200,#2a1a00)", border:"1px solid #fbbf2466", borderRadius:8, padding:"3px 9px" }}>
            <span style={{ fontSize:11, color:"#fbbf24", fontWeight:900,display:"inline-flex",alignItems:"center",gap:3 }}><EmoIcon e="🎯" size={11}/>{checkout}</span>
          </div>
        )}
        {/* Bascule de pavé — TOUJOURS visible (hors du bloc checkout), tout à droite */}
        <button onPointerDown={e=>{ e.preventDefault(); basculerPave(); }}
          aria-label="Changer le mode de saisie"
          title={`Mode de saisie de ${actif.nom} — chaque joueur garde le sien`}
          style={{ marginLeft: checkout ? 6 : "auto", flexShrink:0, width:32, height:28, borderRadius:8,
            border:`1px solid ${modeFlech ? "#a78bfa77" : "#2a2a2a"}`,
            background: modeFlech ? "linear-gradient(135deg,#241a3a,#15101f)" : "linear-gradient(135deg,#1f1f25,#0f0f15)",
            color: modeFlech ? "#c4b5fd" : "#94a3b8", fontSize:14, cursor:"pointer",
            display:"flex", alignItems:"center", justifyContent:"center",
            boxShadow:"inset 0 1px 0 #ffffff12, 0 2px 5px #00000055" }}>
          {modeFlech ? "⌨" : <EmoIcon e="🎯" size={14}/>}
        </button>

        {/* Bulle d'aide — une seule fois dans la vie du joueur */}
        {aidePave && (
          <div style={{ position:"absolute", top:"calc(100% + 10px)", right:8, zIndex:9990, width:246,
            background:"linear-gradient(180deg,#1a1426,#100b18)", border:"1px solid #a78bfa66",
            borderRadius:14, padding:"12px 13px", boxShadow:"0 16px 40px #000d, 0 0 22px #a78bfa22" }}>
            {/* petite flèche qui pointe vers le bouton, juste au-dessus */}
            <div style={{ position:"absolute", top:-7, right:12, width:12, height:12, transform:"rotate(45deg)",
              background:"#1a1426", borderLeft:"1px solid #a78bfa66", borderTop:"1px solid #a78bfa66" }}/>
            <div style={{ fontSize:12.5, fontWeight:900, color:"#c4b5fd", marginBottom:5, display:"flex", alignItems:"center", gap:5 }}>
              <span style={{ fontSize:14 }}>☝️</span> Ce bouton change ton pavé
            </div>
            <div style={{ fontSize:11.5, color:"#cbd5e1", lineHeight:1.5, marginBottom:10 }}>
              Saisis ton <strong style={{color:"#fff"}}>score total</strong> au clavier, ou <strong style={{color:"#fff"}}>fléchette par fléchette</strong>.
              Chaque joueur garde son propre pavé : il change tout seul quand la main passe.
            </div>
            <button onPointerDown={e=>{ e.preventDefault(); fermerAidePave(); }}
              style={{ width:"100%", minHeight:38, borderRadius:10, border:"none",
                background:"linear-gradient(135deg,#a78bfa,#7c3aed)", color:"#fff",
                fontWeight:900, fontSize:12.5, cursor:"pointer", touchAction:"manipulation" }}>
              Compris
            </button>
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* RACCOURCIS RAPIDES — les scores que CE joueur marque le plus      */}
      {/* (raccourcisScores.js), les 8 sur UNE rangée                       */}
      {/* sans défilement, 44 px de haut (taille conseillée pour un pouce)  */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {!modeFlech && (<>
      <div style={{ display:"flex", gap:4, padding:"6px 8px", background:"#0a0a0a", flexShrink:0, borderBottom:"1px solid #1a1a1a" }}>
        {(raccourcis[actifIdx] || RACCOURCIS_DEFAUT).map(qs => (
          <button key={qs}
            onPointerDown={e=>{ e.preventDefault(); if(botJoue) return; envoyer(qs); }}
            style={{
              flex:"1 1 0", minWidth:0, height:"min(44px, 7.2vh)", padding:0,
              borderRadius:10, border:"1px solid #2a2a2a",
              background:"linear-gradient(135deg,#1a1a1a,#0f0f0f)",
              color:"#fbbf24", fontWeight:900, fontSize:"clamp(14px, 4.3vw, 18px)", fontVariantNumeric:"tabular-nums", cursor:"pointer",
              touchAction:"manipulation", WebkitTapHighlightColor:"transparent",
              boxShadow:"inset 0 1px 0 #ffffff10, 0 2px 4px #00000044",
            }}>
            {qs}
          </button>
        ))}
      </div>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* INPUT + VALIDATE BUTTON                                          */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <div style={{ padding:"8px 12px", background:"#0a0a0a", flexShrink:0, borderBottom:"1px solid #1a1a1a" }}>
        <div style={{ display:"flex", gap:8, alignItems:"center" }}>
          <div style={{
            flex:1, background:"linear-gradient(135deg,#0f0f0f,#1a1a1a)",
            border:`1px solid ${input?"#f97316aa":"#2a2a2a"}`,
            borderRadius:12, padding:"10px 16px",
            display:"flex", alignItems:"center", gap:8,
            boxShadow: input ? "inset 0 0 20px #f9731622, 0 0 0 1px #f9731644" : "inset 0 1px 3px #00000088",
            transition:"all .2s",
          }}>
            <span style={{ fontSize:14, color: botJoue ? "#a78bfa" : input ? "#f97316" : "#475569" }}>{botJoue ? "🤖" : "⌨️"}</span>
            <span style={{ fontSize: botJoue ? 16 : 22, fontWeight:900, color: botJoue ? "#a78bfa" : input ? "#fff" : "#475569", flex:1, fontVariantNumeric:"tabular-nums", letterSpacing:1 }}>
              {botJoue ? `${botPseudo} joue…` : (input || "Tape un score…")}
            </span>
          </div>
          <button
            onPointerDown={e=>{ e.preventDefault(); if(botJoue) return; input ? envoyer() : envoyer(0); }}
            style={{
              minWidth: input ? 96 : 92,
              background: input
                ? "linear-gradient(135deg,#22c55e,#16a34a)"
                : "linear-gradient(135deg,#9a3412,#ea580c)",
              border:"none", borderRadius:12, padding:"11px 16px",
              fontWeight:900, fontSize: input ? 14 : 11.5,
              color:"#fff", cursor:"pointer",
              touchAction:"manipulation", letterSpacing:.5, whiteSpace:"nowrap",
              boxShadow: input
                ? "0 0 20px #22c55e88, 0 4px 12px #00000066, inset 0 1px 0 #ffffff33"
                : "0 0 16px #f9731566, 0 4px 12px #00000066, inset 0 1px 0 #ffffff33",
            }}>
            {input ? <EmoText s="✓ VALIDER" size={16} gap={6} strokeWidth={3}/> : "NO SCORE"}
          </button>
        </div>
      </div>
      </>)}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* CLAVIER PREMIUM                                                  */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <div style={{ padding:"8px 10px 10px", background:"#0a0a0a", flex:1, display:"flex", flexDirection:"column", gap:6, minHeight:0 }}>
        {modeFlech ? (<>
          {/* ── Aperçu de la volée en cours ── */}
          <div style={{ display:"flex", alignItems:"center", gap:8, background:"linear-gradient(135deg,#12121a,#0b0b11)", border:"1px solid #24243040", borderRadius:12, padding:"6px 10px", flexShrink:0 }}>
            <div style={{ display:"flex", gap:6, flex:1 }}>
              {[0,1,2].map(i => {
                const f = volee[i];
                return (
                  <div key={i} style={{ flex:1, textAlign:"center", padding:"4px 2px", borderRadius:8,
                    background: f ? "linear-gradient(135deg,#2a1a00,#1a1200)" : "#0f0f15",
                    border:`1px solid ${f ? "#fbbf2466" : "#22222c"}` }}>
                    <div style={{ fontSize:14, fontWeight:900, color: f ? "#fbbf24" : "#3a3a46", lineHeight:1.15 }}>{f ? f.label : "—"}</div>
                    <div style={{ fontSize:9, color: f ? "#94a3b8" : "#2f2f3a", lineHeight:1.2 }}>{f ? f.points : ""}</div>
                  </div>
                );
              })}
            </div>
            <div style={{ textAlign:"right", flexShrink:0, minWidth:62 }}>
              {bustDouble ? (
                <div style={{ fontSize:10.5, fontWeight:900, color:"#ef4444", lineHeight:1.3 }}>BUST<br/>finis sur<br/>un double</div>
              ) : rienAAnnuler ? (
                <div style={{ fontSize:11, fontWeight:800, color:"#ef4444", lineHeight:1.3 }}>Rien<br/>à annuler</div>
              ) : (<>
                <div style={{ fontSize:9, color:"#64748b", fontWeight:700, letterSpacing:.6 }}>TOTAL</div>
                <div style={{ fontSize:17, fontWeight:900, color:"#22c55e", lineHeight:1 }}>{cumulVolee}</div>
                <div style={{ fontSize:9, color:"#64748b" }}>reste {resteVirtuel}</div>
              </>)}
            </div>
          </div>

          {/* ── Pavé 5×5 : 1-20 sur 4 lignes, puis 25 · MISS · DOUBLE · TRIPLE · RETOUR ──
              25 cases exactement, toutes CARRÉES. La grille est plafonnée en largeur
              pour que ses 5 lignes tiennent toujours dans la hauteur d'un téléphone. */}
          <div style={{ flex:1, minHeight:0, display:"flex", alignItems:"center", justifyContent:"center" }}>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(5, 1fr)", gap:6, width:"100%", maxWidth:340 }}>
              {[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20].map(n => (
                <button key={n}
                  onPointerDown={e=>{ e.preventDefault(); poserFlechette(n); }}
                  style={{ aspectRatio:"1 / 1", width:"100%", borderRadius:12,
                    border:"1px solid #2a2a2a",
                    background:"linear-gradient(135deg,#1f1f25,#0f0f15)", color:"#f1f5f9",
                    fontSize:26, fontWeight:800, cursor:"pointer", padding:0,
                    display:"flex", alignItems:"center", justifyContent:"center",
                    WebkitTapHighlightColor:"transparent", touchAction:"manipulation",
                    boxShadow:"inset 0 1px 0 #ffffff10, 0 1px 3px #00000055", fontVariantNumeric:"tabular-nums" }}>
                  {n}
                </button>
              ))}
              {/* 25 (bull) — interdit si TRIPLE est armé */}
              {(() => {
                const interdit = !combinaisonAutorisee(25, mult);
                return (
                  <button disabled={interdit}
                    onPointerDown={e=>{ e.preventDefault(); poserFlechette(25); }}
                    style={{ aspectRatio:"1 / 1", width:"100%", borderRadius:12,
                      border:"1px solid #22c55e66", background:"linear-gradient(135deg,#0d2417,#0a1a10)",
                      color: interdit ? "#3a3a46" : "#4ade80", opacity: interdit ? .35 : 1,
                      fontSize:26, fontWeight:800, cursor: interdit ? "not-allowed" : "pointer", padding:0,
                      display:"flex", alignItems:"center", justifyContent:"center",
                      WebkitTapHighlightColor:"transparent", touchAction:"manipulation",
                      boxShadow:"inset 0 1px 0 #ffffff10, 0 1px 3px #00000055", fontVariantNumeric:"tabular-nums" }}>
                    25
                  </button>
                );
              })()}
              {/* MISS — rouge */}
              <button onPointerDown={e=>{ e.preventDefault(); poserFlechette(0); }}
                style={{ aspectRatio:"1 / 1", width:"100%", borderRadius:12,
                  border:"1px solid #ef444477", background:"linear-gradient(135deg,#2a0a0a,#1a0608)",
                  color:"#ef4444", fontSize:13, fontWeight:900, cursor:"pointer", padding:0,
                  display:"flex", alignItems:"center", justifyContent:"center",
                  touchAction:"manipulation", boxShadow:"inset 0 1px 0 #ffffff10, 0 0 10px #ef444422" }}>MISS</button>
              {/* DOUBLE / TRIPLE — verts, ORANGE quand armés */}
              {[[2,"DOUBLE"],[3,"TRIPLE"]].map(([m,lab]) => {
                const arme = mult === m;
                const col  = arme ? "#f97316" : "#22c55e";
                return (
                  <button key={m} onPointerDown={e=>{ e.preventDefault(); setMult(arme ? 1 : m); }}
                    style={{ aspectRatio:"1 / 1", width:"100%", borderRadius:12,
                      border:`1px solid ${arme ? col : "#22c55e55"}`,
                      background: arme ? `linear-gradient(135deg,${col}44,${col}14)` : "linear-gradient(135deg,#0d2417,#0a1a10)",
                      color: col, fontSize:12, fontWeight:900, cursor:"pointer", padding:0,
                      display:"flex", alignItems:"center", justifyContent:"center",
                      touchAction:"manipulation",
                      boxShadow: arme ? `0 0 14px ${col}66, inset 0 1px 0 #ffffff26` : "inset 0 1px 0 #ffffff10" }}>
                    {lab}
                  </button>
                );
              })}
              {/* RETOUR */}
              <button onPointerDown={e=>{ e.preventDefault(); retourFlechette(); }}
                style={{ aspectRatio:"1 / 1", width:"100%", borderRadius:12,
                  border:"1px solid #7f1d1d55", background:"linear-gradient(135deg,#241018,#160a0e)",
                  color:"#fca5a5", fontSize:22, fontWeight:900, cursor:"pointer", padding:0,
                  display:"flex", alignItems:"center", justifyContent:"center",
                  touchAction:"manipulation" }}>⬅</button>
            </div>
          </div>
        </>) : (
        <div style={{ display:"grid", gridTemplateColumns:"repeat(3, 1fr)", gap:6, flex:1 }}>
          {["1","2","3","4","5","6","7","8","9"].map(n=>(
            <button key={n}
              onPointerDown={e=>{ e.preventDefault(); appuyer(n); }}
              style={{
                borderRadius:14, border:"1px solid #2a2a2a",
                background:"linear-gradient(135deg,#1f1f25,#0f0f15)",
                color:"#f1f5f9", fontSize:30, fontWeight:800, cursor:"pointer",
                WebkitTapHighlightColor:"transparent", touchAction:"manipulation",
                boxShadow:"inset 0 1px 0 #ffffff14, inset 0 -2px 0 #00000044, 0 2px 6px #00000066",
                fontVariantNumeric:"tabular-nums",
              }}>
              {n}
            </button>
          ))}
          {/* DEL */}
          <button
            onPointerDown={e=>{ e.preventDefault(); if(botJoue) return; historique.length>0 && !input ? annulerDernierCoup() : appuyer("del"); }}
            style={{
              borderRadius:14, border:"1px solid #7f1d1d44",
              background:"linear-gradient(135deg,#2a0a0a,#1a0608)",
              color:"#ef4444", fontSize:24, fontWeight:800, cursor:"pointer",
              WebkitTapHighlightColor:"transparent", touchAction:"manipulation",
              boxShadow:"inset 0 1px 0 #ffffff10, inset 0 -2px 0 #00000044, 0 0 14px #ef444422",
              display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:0,
            }}>
            <span style={{ lineHeight:1 }}>⬅</span>
            <span style={{ fontSize:9, fontWeight:900, letterSpacing:1, marginTop:2 }}>RETOUR</span>
          </button>
          {/* 0 */}
          <button
            onPointerDown={e=>{ e.preventDefault(); appuyer("0"); }}
            style={{
              borderRadius:14, border:"1px solid #2a2a2a",
              background:"linear-gradient(135deg,#1f1f25,#0f0f15)",
              color:"#f1f5f9", fontSize:30, fontWeight:800, cursor:"pointer",
              WebkitTapHighlightColor:"transparent", touchAction:"manipulation",
              boxShadow:"inset 0 1px 0 #ffffff14, inset 0 -2px 0 #00000044, 0 2px 6px #00000066",
            }}>
            0
          </button>
          {/* VALIDATE (gros bouton glow) */}
          <button
            onPointerDown={e=>{ e.preventDefault(); if(botJoue) return; input ? envoyer() : envoyer(0); }}
            style={{
              borderRadius:14, border:"none",
              background: input
                ? "linear-gradient(135deg,#22c55e,#16a34a)"
                : "linear-gradient(135deg,#9a3412,#ea580c)",
              color:"#fff",
              fontSize: input ? 32 : 13,
              fontWeight: 900,
              lineHeight: 1,
              cursor:"pointer", WebkitTapHighlightColor:"transparent", touchAction:"manipulation",
              letterSpacing: input ? 0 : .5, padding:"0 4px",
              boxShadow: input
                ? "0 0 24px #22c55eaa, inset 0 1px 0 #ffffff33, inset 0 -2px 0 #00000044"
                : "0 0 20px #f9731566, inset 0 1px 0 #ffffff33, inset 0 -2px 0 #00000044",
              display:"flex", alignItems:"center", justifyContent:"center",
              flexDirection: input ? "row" : "column",
              gap:2,
            }}>
            {input ? <EmoIcon e="✓" size={20} strokeWidth={3}/> : <><span style={{fontSize:18}}>0</span><span style={{fontSize:9,fontWeight:900,letterSpacing:1}}>NO SCORE</span></>}
          </button>
        </div>
        )}
      </div>

      {/* ── Confirmation : changer de pavé alors qu'une volée est commencée ── */}
      {confirmBascule && (
        <div style={{ position:"fixed", inset:0, background:"#000c", zIndex:9998, display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
          <div style={{ width:"100%", maxWidth:340, background:"linear-gradient(180deg,#14141c,#0b0b11)", border:"1px solid #2a2a3e", borderRadius:18, padding:"18px 16px", boxShadow:"0 20px 60px #000c" }}>
            <div style={{ fontWeight:900, fontSize:15, color:"#fbbf24", marginBottom:8 }}>Une volée est en cours</div>
            <div style={{ fontSize:13, color:"#cbd5e1", lineHeight:1.5, marginBottom:16 }}>
              Changer de mode annulera uniquement les fléchettes actuellement saisies ({volee.map(f=>f.label).join(" · ")}).<br/>
              Les volées déjà validées ne bougent pas.
            </div>
            <div style={{ display:"flex", gap:8 }}>
              <button onPointerDown={e=>{ e.preventDefault(); setConfirmBascule(false); }}
                style={{ flex:1, minHeight:44, borderRadius:11, border:"1px solid #2a2a3e", background:"#15151d", color:"#94a3b8", fontWeight:800, fontSize:13, cursor:"pointer" }}>Annuler</button>
              <button onPointerDown={e=>{ e.preventDefault(); appliquerBascule(); }}
                style={{ flex:1, minHeight:44, borderRadius:11, border:"none", background:"linear-gradient(135deg,#f97316,#ea580c)", color:"#fff", fontWeight:900, fontSize:13, cursor:"pointer" }}>Changer de mode</button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* DRAWER VOLÉES                                                    */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {showHistorique && (
        <div onClick={()=>setShowHistorique(false)} style={{ position:"fixed", inset:0, background:"#000c", zIndex:9997, display:"flex", alignItems:"flex-end", justifyContent:"center" }}>
          <div onClick={e=>e.stopPropagation()} style={{ width:"100%", maxWidth:520, background:"linear-gradient(180deg,#0f0f15,#0a0a0a)", borderRadius:"20px 20px 0 0", padding:"0 0 24px", maxHeight:"75vh", overflowY:"auto", boxShadow:"0 -12px 50px #000c", border:"1px solid #2a2a3e", borderBottom:"none" }}>
            <div style={{ position:"sticky", top:0, background:"#0a0a0a", padding:"12px 18px 10px", borderBottom:"1px solid #1a1a1a", zIndex:1 }}>
              <div style={{ width:40, height:4, borderRadius:2, background:"#2a2a3e", margin:"0 auto 10px" }}/>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                <div style={{ fontWeight:900, fontSize:15, color:"#fbbf24" }}><EmoText s="📊 Historique des volées" size={15}/></div>
                <button onPointerDown={e=>{ e.preventDefault(); setShowHistorique(false); }} style={{ background:"none", border:"none", color:"#64748b", cursor:"pointer", display:"inline-flex" }}><EmoIcon e="✕" size={20}/></button>
              </div>
            </div>
            <div style={{ padding:"14px 18px" }}>
              {joueurs.map((j, ji) => (
                <div key={ji} style={{ marginBottom:16 }}>
                  <div style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}>
                    <span style={{ fontWeight:800, fontSize:13, color: ji===actifIdx ? "#fbbf24" : "#94a3b8" }}>{j.nom}</span>
                    <span style={{ fontSize:11, color:"#475569" }}>{j.tours.length} volée(s) · {j.flechettes} fléchettes</span>
                  </div>
                  <div style={{ display:"flex", flexWrap:"wrap", gap:4 }}>
                    {j.tours.length === 0 ? (
                      <span style={{ fontSize:12, color:"#475569", fontStyle:"italic" }}>Aucune volée jouée</span>
                    ) : j.tours.map((v, vi) => (
                      <span key={vi} style={{
                        padding:"3px 8px", borderRadius:6, fontSize:12, fontWeight:700,
                        background: v >= 100 ? "#1a0a00" : v >= 60 ? "#1a1200" : "#0f0f15",
                        color: v >= 140 ? "#a78bfa" : v >= 100 ? "#f97316" : v >= 60 ? "#fbbf24" : v === 0 ? "#64748b" : "#94a3b8",
                        border: `1px solid ${v >= 100 ? "#f9731644" : "#2a2a3e"}`,
                      }}>
                        {v}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};