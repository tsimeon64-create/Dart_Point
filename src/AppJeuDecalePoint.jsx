import { useState, useEffect, useRef } from "react";
import { EmoIcon, EmoText } from "./icons";
import { FriendNameInput } from "./FriendPicker";
import { BoutonPartagerComptoir } from "./partageComptoir";
import { retenirCapital } from "./refonte/dernierePartie";

const C = {
  bg:"#0f0f0f", card:"#1a1a1a", border:"#2a2a2a",
  accent:"#f97316", text:"#f1f5f9", muted:"#94a3b8",
  green:"#22c55e", red:"#ef4444", yellow:"#f59e0b", purple:"#a78bfa", blue:"#60a5fa",
};

const OBJECTIFS = [
  { id:0,  nom:"💰 Capital",       desc:"3 fléchettes — marquer le maximum de points" },
  { id:1,  nom:"🎯 Le 20",        desc:"Toucher le 20" },
  { id:2,  nom:"↔️ Côte à côte",  desc:"3 fléchettes dans segments adjacents" },
  { id:3,  nom:"🎯 Le 19",        desc:"Toucher le 19" },
  { id:4,  nom:"➡️ La suite",     desc:"3 fléchettes consécutives (ex: 1-2-3)" },
  { id:5,  nom:"🎯 Le 18",        desc:"Toucher le 18" },
  { id:6,  nom:"🎨 La couleur",   desc:"Une fléchette dans chaque couleur" },
  { id:7,  nom:"🎯 Le 17",        desc:"Toucher le 17" },
  { id:8,  nom:"✌️ Le double",    desc:"Compter les fléchettes dans un double" },
  { id:9,  nom:"🎯 Le 16",        desc:"Toucher le 16" },
  { id:10, nom:"✖️ Le triple",    desc:"Compter les fléchettes dans un triple" },
  { id:11, nom:"🎯 Le 15",        desc:"Toucher le 15" },
  { id:12, nom:"5️⃣7️⃣ Le 57",     desc:"Faire exactement 57 points" },
  { id:13, nom:"🎯 Le 14",        desc:"Toucher le 14" },
  { id:14, nom:"🎱 Le centre",    desc:"Bull (25) ou Bullseye (50)" },
];

const ROW_H = 52;
const NB_OBJ = OBJECTIFS.length;

// Recalcule tous les totaux depuis les scores bruts
function calculerTotaux(scores, nbJoueurs) {
  const result = [];
  for (let ji = 0; ji < nbJoueurs; ji++) {
    let total = 0;
    for (let oi = 0; oi < NB_OBJ; oi++) {
      const s = scores[ji * NB_OBJ + oi];
      if (s === undefined || s === null) continue;
      if (s === -1) {
        total = Math.floor(total / 2);
      } else {
        total += s;
      }
    }
    result.push(total);
  }
  return result;
}

// ── SETUP ─────────────────────────────────────────────────────────────────────
function Setup({ onStart, joueur, onRetour }) {
  const [joueurs, setJoueurs] = useState(() => [joueur?.pseudo || "", ""]);
  const valid = joueurs.every(j => j.trim().length > 0);
  return (
    <div style={{ maxWidth:480, margin:"0 auto", padding:"16px 20px 40px" }}>
      <button onClick={onRetour} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:10, color:C.text, cursor:"pointer", fontSize:14, fontWeight:700, padding:"0 14px", minHeight:44, marginBottom:14 }}>← Retour</button>
      <div style={{ textAlign:"center", marginBottom:32 }}>
        <div style={{ marginBottom:8, display:"flex", justifyContent:"center" }}><EmoIcon e="🎯" size={48} color={C.accent}/></div>
        <h1 style={{ fontWeight:800, fontSize:26, color:C.accent }}>Le Capital</h1>
        <p style={{ color:C.muted, fontSize:14, marginTop:6 }}>15 objectifs · une volée chacun · meilleur score gagne</p>
      </div>
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:24, marginBottom:20 }}>
        <h2 style={{ fontWeight:700, fontSize:16, marginBottom:16 }}><EmoText s="👥 Joueurs" size={16}/></h2>
        <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
          {joueurs.map((nom, i) => (
            <div key={i} style={{ display:"flex", gap:8, alignItems:"center" }}>
              <FriendNameInput
                value={nom}
                onChange={v => setJoueurs(j => j.map((n,idx) => idx===i ? v : n))}
                placeholder={`Joueur ${i+1}`}
                joueurId={joueur?.id}
                fontSize={14}
                theme={{ bg:"#111", border:C.border, text:C.text, muted:C.muted, accent:C.accent }}
              />
              {joueurs.length > 1 && (
                <button onClick={() => setJoueurs(j => j.filter((_,idx) => idx!==i))}
                  style={{ background:"#1a0000", border:`1px solid ${C.red}44`, borderRadius:8, color:C.red, cursor:"pointer", padding:"8px 12px", display:"inline-flex" }}><EmoIcon e="✕" size={16}/></button>
              )}
            </div>
          ))}
        </div>
        {joueurs.length < 8 && (
          <button onClick={() => setJoueurs(j => [...j, ""])}
            style={{ marginTop:12, width:"100%", background:"transparent", border:`1px dashed ${C.border}`, borderRadius:8, color:C.muted, cursor:"pointer", padding:"10px", fontSize:13 }}>
            + Ajouter un joueur
          </button>
        )}
      </div>
      <button onClick={() => valid && onStart(joueurs.map(j => j.trim()))} disabled={!valid}
        style={{ width:"100%", background:valid?C.accent:"#333", color:"#fff", border:"none", borderRadius:12, padding:"16px", fontSize:16, fontWeight:700, cursor:valid?"pointer":"not-allowed", opacity:valid?1:0.5 }}>
        <EmoIcon e="🎮" size={16} style={{verticalAlign:"-2px",marginRight:6}}/>Lancer la partie
      </button>
    </div>
  );
}

// ── PAD ───────────────────────────────────────────────────────────────────────
function Pad({ joueur, objectif, scoreActuel, onValider, onDiviser, onFermer }) {
  const [saisie, setSaisie] = useState("");
  const estModif = scoreActuel !== null && scoreActuel !== undefined;
  function appuyer(v) {
    if (v === "⌫") { setSaisie(s => s.slice(0,-1)); return; }
    if (saisie.length >= 3) return;
    setSaisie(s => s + v);
  }
  return (
    <div style={{ position:"fixed", inset:0, background:"#000c", zIndex:500, display:"flex", alignItems:"flex-end", justifyContent:"center" }} onClick={onFermer}>
      <div onClick={e => e.stopPropagation()} style={{ background:"#1a1a1a", border:`1px solid ${C.border}`, borderRadius:"20px 20px 0 0", padding:24, width:"100%", maxWidth:480 }}>
        <div style={{ textAlign:"center", marginBottom:16 }}>
          <div style={{ fontWeight:700, fontSize:16, color:C.accent }}>{joueur}</div>
          <div style={{ color:C.muted, fontSize:13, marginTop:2 }}><EmoText s={objectif.nom} size={13}/></div>
          <div style={{ color:"#555", fontSize:11, marginTop:2 }}>
            {estModif ? `Score actuel : ${scoreActuel === -1 ? "÷2" : "+"+scoreActuel} — modifier ?` : objectif.desc}
          </div>
        </div>
        <div style={{ background:"#111", border:`1px solid ${C.border}`, borderRadius:10, padding:"14px 20px", textAlign:"center", fontSize:32, fontWeight:800, color:C.text, marginBottom:16, minHeight:60 }}>
          {saisie || <span style={{ color:"#333" }}>0</span>}
        </div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:8, marginBottom:12 }}>
          {["1","2","3","4","5","6","7","8","9","⌫","0",""].map((t, i) => (
            t === "" ? <div key={i}/> :
            <button key={i} onClick={() => appuyer(t)}
              style={{ background:"#111", border:`1px solid ${C.border}`, borderRadius:10, color:C.text, fontSize:30, fontWeight:700, padding:"16px", cursor:"pointer" }}>
              {t}
            </button>
          ))}
        </div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
          <button onClick={() => { onDiviser(); onFermer(); }}
            style={{ background:"#1a0f00", border:`1px solid ${C.yellow}`, borderRadius:10, color:C.yellow, fontSize:15, fontWeight:700, padding:"14px", cursor:"pointer" }}>
            ÷2 Raté
          </button>
          <button onClick={() => { onValider(parseInt(saisie) || 0); onFermer(); }}
            style={{ background:C.accent, border:"none", borderRadius:10, color:"#fff", fontSize:15, fontWeight:700, padding:"14px", cursor:"pointer" }}>
            <EmoIcon e="✅" size={15} style={{verticalAlign:"-2px",marginRight:6}}/>Valider
          </button>
        </div>
      </div>
    </div>
  );
}

// ── MODAL QUITTER ─────────────────────────────────────────────────────────────
function ModalQuitter({ onRester, onQuitter }) {
  return (
    <div style={{ position:"fixed", inset:0, background:"#000c", zIndex:600, display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:16, padding:28, maxWidth:340, width:"100%", textAlign:"center" }}>
        <div style={{ marginBottom:12, display:"flex", justifyContent:"center" }}><EmoIcon e="⚠️" size={40} color={C.red}/></div>
        <h2 style={{ fontWeight:700, fontSize:18, marginBottom:8 }}>Quitter la partie ?</h2>
        <p style={{ color:C.muted, fontSize:14, marginBottom:24 }}>Les scores en cours seront perdus.</p>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
          <button onClick={onRester} style={{ background:"#14532d", border:`1px solid ${C.green}44`, borderRadius:10, color:C.green, fontSize:14, fontWeight:700, padding:"12px", cursor:"pointer" }}>▶ Continuer</button>
          <button onClick={onQuitter} style={{ background:"#7f1d1d", border:`1px solid ${C.red}44`, borderRadius:10, color:C.red, fontSize:14, fontWeight:700, padding:"12px", cursor:"pointer", display:"inline-flex", alignItems:"center", justifyContent:"center", gap:6 }}><EmoIcon e="🚪" size={14}/>Quitter</button>
        </div>
      </div>
    </div>
  );
}

// ── JEU CAPITAL ───────────────────────────────────────────────────────────────
// On stocke les scores dans un tableau plat 1D : scores[ji * NB_OBJ + oi]
// Cela garantit que React détecte tous les changements correctement
function Capital({ joueurs, onFin, joueur = null }) {
  const nbJ = joueurs.length;
  const [scores, setScores] = useState(() => new Array(nbJ * NB_OBJ).fill(null));
  const [objIdx, setObjIdx] = useState(0);
  const [joueurIdx, setJoueurIdx] = useState(0);
  const [padOpen, setPadOpen] = useState(false);
  const [padCible, setPadCible] = useState(null);
  const [fini, setFini] = useState(false);
  const [modalQuitter, setModalQuitter] = useState(false);
  const [historique, setHistorique] = useState([]);

  const leftColRef = useRef(null);
  const rightColRef = useRef(null);
  const headerRef  = useRef(null);
  const footerRef  = useRef(null);
  const syncing = useRef(false);

  const colWidth = Math.max(90, Math.floor((window.innerWidth - 130) / Math.min(nbJ, 5)));
  const totalMinWidth = nbJ * colWidth;
  const totaux = calculerTotaux(scores, nbJ);

  const getScore = (ji, oi) => scores[ji * NB_OBJ + oi];
  const setScore = (ji, oi, val) => {
    setScores(prev => {
      const next = [...prev];
      next[ji * NB_OBJ + oi] = val;
      return next;
    });
  };

  // Plein écran + blocage scroll body
  useEffect(() => {
    document.documentElement.requestFullscreen?.().catch(() => {});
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
  }, []);

  // Partie terminée : on rend le défilement à la page. Le blocage ci-dessus restait actif sur
  // l'écran de fin, dont le bas (classement à 7-8 joueurs, boutons) était coupé sur téléphone.
  useEffect(() => {
    if (!fini) return;
    document.body.style.overflow = "";
    document.body.style.position = "";
    document.body.style.width = "";
    document.body.style.height = "";
    document.body.style.touchAction = "";
  }, [fini]);

  // Bouton retour téléphone géré par App.jsx (modale globale)

  // Sync scroll vertical
  const onLeftScroll = e => {
    if (syncing.current) return;
    syncing.current = true;
    if (rightColRef.current) rightColRef.current.scrollTop = e.target.scrollTop;
    syncing.current = false;
  };
  const onRightScroll = e => {
    if (syncing.current) return;
    syncing.current = true;
    if (leftColRef.current) leftColRef.current.scrollTop  = e.target.scrollTop;
    if (headerRef.current)  headerRef.current.scrollLeft  = e.target.scrollLeft;
    if (footerRef.current)  footerRef.current.scrollLeft  = e.target.scrollLeft;
    syncing.current = false;
  };

  const caseActive = (oi, ji) => oi === objIdx && ji === joueurIdx && !fini;
  const caseCliquable = (oi, ji) => caseActive(oi, ji) || getScore(ji, oi) !== null;

  const ouvrirPad = (oi, ji) => {
    if (!caseCliquable(oi, ji)) return;
    setPadCible({ oi, ji });
    setPadOpen(true);
  };

  const avancer = (oi, ji) => {
    let nextJi = ji + 1;
    let nextOi = oi;
    if (nextJi >= nbJ) { nextJi = 0; nextOi = oi + 1; }
    if (nextOi >= NB_OBJ) { setFini(true); return; }
    setJoueurIdx(nextJi);
    setObjIdx(nextOi);
  };

  const valider = points => {
    const { oi, ji } = padCible;
    const estModif = getScore(ji, oi) !== null;
    setHistorique(h => [...h, { scores: [...scores], objIdx, joueurIdx }]);
    setScore(ji, oi, points);
    if (!estModif) avancer(oi, ji);
  };

  const diviser = () => {
    const { oi, ji } = padCible;
    const estModif = getScore(ji, oi) !== null;
    setHistorique(h => [...h, { scores: [...scores], objIdx, joueurIdx }]);
    setScore(ji, oi, -1);
    if (!estModif) avancer(oi, ji);
  };

  const annuler = () => {
    if (historique.length === 0) return;
    const prev = historique[historique.length - 1];
    setScores(prev.scores);
    setObjIdx(prev.objIdx);
    setJoueurIdx(prev.joueurIdx);
    setHistorique(h => h.slice(0, -1));
  };

  const classement = joueurs.map((nom, i) => ({ nom, total: totaux[i] })).sort((a,b) => b.total - a.total);

  // La carte « partie » du Comptoir (format : src/partageComptoir.jsx), construite au clic.
  const partieAPartager = () => {
    const parJoueur = joueurs.map((nom, ji) => {
      let reussis = 0, rates = 0, meilleur = 0, meilleurObj = null;
      for (let oi = 0; oi < NB_OBJ; oi++) {
        const s = getScore(ji, oi);
        if (s === -1) rates++;
        else if (s > 0) { reussis++; if (s > meilleur) { meilleur = s; meilleurObj = oi; } }
      }
      return { nom, total: totaux[ji], reussis, rates, meilleur, meilleurObj };
    }).sort((a, b) => b.total - a.total);
    const haut = parJoueur[0]?.total;
    const record = parJoueur.reduce((best, j) => (j.meilleur > (best?.meilleur || 0) ? j : best), null);
    const objNom = (oi) => (oi == null ? "" : OBJECTIFS[oi].nom.replace(/^\S+\s/, ""));   // sans l'emoji
    return {
      jeu: "capital", titre: "Le Capital", details: "15 objectifs",
      classement: parJoueur.map((j) => ({
        nom: j.nom, score: j.total, unite: "pts",
        detail: `${j.reussis}/15 réussis · ${j.rates} ÷2`,
        gagnant: parJoueur.length > 1 && j.total === haut,
      })),
      faits: [
        record && record.meilleur > 0 ? { label: "Plus gros coup", valeur: `${record.meilleur} pts · ${objNom(record.meilleurObj)}` } : null,
        { label: "Divisions ÷2", valeur: String(parJoueur.reduce((s, j) => s + j.rates, 0)) },
      ].filter(Boolean),
    };
  };

  if (fini) return (
    <div style={{ maxWidth:480, margin:"0 auto", padding:"40px 20px" }}>
      <div style={{ textAlign:"center", marginBottom:28 }}>
        <div style={{ marginBottom:8, display:"flex", justifyContent:"center" }}><EmoIcon e="🏆" size={50} color="#fbbf24"/></div>
        <h1 style={{ fontWeight:800, fontSize:24 }}>Partie terminée !</h1>
      </div>
      {classement.map((j, i) => (
        <div key={j.nom} style={{ background:C.card, border:`1px solid ${i===0?C.yellow:C.border}`, borderRadius:12, padding:"16px 20px", marginBottom:10, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <div style={{ display:"flex", alignItems:"center", gap:12 }}>
            <EmoIcon e={i===0?"🥇":i===1?"🥈":i===2?"🥉":"👤"} size={22} color={i===0?"#fbbf24":i===1?"#cbd5e1":i===2?"#d97706":C.muted}/>
            <span style={{ fontWeight:700, fontSize:16 }}>{j.nom}</span>
          </div>
          <span style={{ fontWeight:800, fontSize:20, color:i===0?C.yellow:C.text }}>{j.total} pts</span>
        </div>
      ))}
      <BoutonPartagerComptoir joueur={joueur} construire={partieAPartager} style={{ marginTop:20 }}/>
      <button onClick={onFin} style={{ marginTop:12, width:"100%", background:C.accent, color:"#fff", border:"none", borderRadius:12, padding:"16px", fontSize:15, fontWeight:700, cursor:"pointer" }}>
        <EmoIcon e="🔄" size={15} style={{verticalAlign:"-2px",marginRight:6}}/>Nouvelle partie
      </button>
    </div>
  );

  return (
    <div style={{ position:"fixed", inset:0, background:C.bg, display:"flex", flexDirection:"column", zIndex:100 }}>
      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}`}</style>

      {modalQuitter && <ModalQuitter onRester={() => setModalQuitter(false)} onQuitter={onFin}/>}

      {/* HEADER */}
      <div style={{ background:"#111", borderBottom:`1px solid ${C.border}`, padding:"10px 16px", flexShrink:0, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
        <div>
          <h2 style={{ fontWeight:800, fontSize:15, color:C.accent }}><EmoText s="🎯 Le Capital" size={15}/></h2>
          <p style={{ color:C.muted, fontSize:11, marginTop:1 }}>
            Obj. {objIdx+1}/{OBJECTIFS.length} — <span style={{ color:C.text, fontWeight:600 }}>{joueurs[joueurIdx]}</span> joue
          </p>
        </div>
        <div style={{ display:"flex", gap:8, alignItems:"center" }}>
          <button onClick={annuler} disabled={historique.length === 0}
            style={{ background:"#1a1200", border:`1px solid ${C.yellow}44`, borderRadius:6, color:historique.length>0?C.yellow:"#444", fontSize:11, cursor:historique.length>0?"pointer":"not-allowed", padding:"4px 10px", opacity:historique.length>0?1:0.4 }}>
            ↩️ Annuler
          </button>
          <button onClick={() => setModalQuitter(true)}
            style={{ background:"#1a0000", border:`1px solid ${C.red}33`, borderRadius:6, color:C.red, fontSize:11, cursor:"pointer", padding:"4px 10px" }}>
            <EmoIcon e="⚠️" size={11} style={{verticalAlign:"-2px",marginRight:4}}/>Quitter
          </button>
        </div>
      </div>

      {/* TABLEAU — scroll unique, sticky CSS, zéro sync JS */}
      <div style={{ flex:1, overflow:"auto", WebkitOverflowScrolling:"touch" }}>
        <div style={{ minWidth: 130 + totalMinWidth, display:"flex", flexDirection:"column" }}>

          {/* ── Ligne header (noms) — sticky top ── */}
          <div style={{ display:"flex", position:"sticky", top:0, zIndex:20 }}>
            <div style={{ width:130, flexShrink:0, height:44, borderRight:`1px solid ${C.border}`, borderBottom:`1px solid ${C.border}`, background:"#111", display:"flex", alignItems:"center", padding:"0 10px", position:"sticky", left:0, zIndex:21 }}>
              <span style={{ fontSize:10, color:C.muted, fontWeight:600 }}>OBJECTIF</span>
            </div>
            {joueurs.map((nom, ji) => (
              <div key={ji} style={{ width:colWidth, flexShrink:0, height:44, borderRight:`1px solid ${C.border}`, borderBottom:`1px solid ${C.border}`, display:"flex", alignItems:"center", justifyContent:"center", background:ji===joueurIdx?"#1a0800":"#111", padding:"0 6px", overflow:"hidden" }}>
                <span style={{ fontSize:12, fontWeight:700, color:ji===joueurIdx?C.accent:C.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", display:"block", width:"100%", textAlign:"center" }}>{nom}</span>
              </div>
            ))}
          </div>

          {/* ── Lignes objectifs ── */}
          {OBJECTIFS.map((obj, oi) => (
            <div key={oi} style={{ display:"flex", height:ROW_H, flexShrink:0 }}>
              {/* Cellule gauche — sticky left */}
              <div style={{ width:130, flexShrink:0, borderRight:`1px solid ${C.border}`, borderBottom:`1px solid ${C.border}`, display:"flex", alignItems:"center", padding:"0 10px", background:oi===objIdx?"#1a1a1a":"#111", position:"sticky", left:0, zIndex:10 }}>
                <span style={{ fontSize:14, fontWeight:oi===objIdx?700:500, color:oi===objIdx?C.accent:oi<objIdx?"#444":C.text, lineHeight:1.2, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis", display:"block" }}>
                  <EmoText s={obj.nom} size={14}/>
                </span>
              </div>
              {/* Cellules joueurs */}
              {joueurs.map((nom, ji) => {
                const score = scores[ji * NB_OBJ + oi];
                const actif = caseActive(oi, ji);
                const cliquable = caseCliquable(oi, ji);
                const joue = score !== null;
                const rate = score === -1;
                return (
                  <div key={ji} onClick={() => ouvrirPad(oi, ji)} style={{
                    width:colWidth, flexShrink:0,
                    borderRight:`1px solid ${C.border}`, borderBottom:`1px solid ${C.border}`,
                    display:"flex", alignItems:"center", justifyContent:"center",
                    cursor:cliquable?"pointer":"default",
                    background:actif?"#1a0f00":joue?"#111":"#0f0f0f",
                    outline:actif?`2px solid ${C.accent}`:"none",
                    outlineOffset:"-2px",
                  }}>
                    {actif && !joue && <EmoIcon e="👆" size={18} style={{ animation:"pulse 1s infinite" }}/>}
                    {joue && !rate && <span style={{ fontWeight:700, fontSize:14, color:C.green }}>+{score}</span>}
                    {rate && <span style={{ fontWeight:700, fontSize:12, color:C.red }}>÷2</span>}
                    {!joue && !actif && <span style={{ color:"#333" }}>—</span>}
                  </div>
                );
              })}
            </div>
          ))}

          {/* ── Ligne footer (totaux) — sticky bottom ── */}
          <div style={{ display:"flex", position:"sticky", bottom:0, zIndex:20 }}>
            <div style={{ width:130, flexShrink:0, height:52, borderRight:`1px solid ${C.border}`, borderTop:`2px solid ${C.yellow}44`, background:"#0f0f0f", display:"flex", alignItems:"center", padding:"0 10px", position:"sticky", left:0, zIndex:21 }}>
              <span style={{ fontSize:12, fontWeight:700, color:C.yellow }}>TOTAL</span>
            </div>
            {joueurs.map((nom, ji) => (
              <div key={ji} style={{ width:colWidth, flexShrink:0, height:52, borderRight:`1px solid ${C.border}`, borderTop:`2px solid ${C.yellow}44`, background:"#0f0f0f", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center" }}>
                <span style={{ fontSize:9, color:C.muted, marginBottom:2, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", display:"block", width:colWidth-10, textAlign:"center" }}>{nom}</span>
                <span style={{ fontWeight:800, fontSize:18, color:C.yellow }}>{totaux[ji]}</span>
              </div>
            ))}
          </div>

        </div>
      </div>

      {padOpen && padCible && (
        <Pad
          joueur={joueurs[padCible.ji]}
          objectif={OBJECTIFS[padCible.oi]}
          scoreActuel={getScore(padCible.ji, padCible.oi)}
          onValider={valider}
          onDiviser={diviser}
          onFermer={() => setPadOpen(false)}
        />
      )}
    </div>
  );
}

// ── EXPORT ────────────────────────────────────────────────────────────────────
// `nomsInitiaux` : joueurs de la dernière partie (« Rejouer ») → la partie démarre, scores à zéro.
export function JeuCapital({ setPage, joueur, nomsInitiaux = null }) {
  const [phase, setPhase] = useState(nomsInitiaux ? "jeu" : "setup");
  const [joueurs, setJoueurs] = useState(nomsInitiaux || []);
  if (phase === "setup") return <Setup onStart={j => { retenirCapital(j, joueur?.id); setJoueurs(j); setPhase("jeu"); }} joueur={joueur} onRetour={() => setPage?.("jeux")}/>;
  return <Capital joueurs={joueurs} joueur={joueur} onFin={() => setPhase("setup")}/>;
}