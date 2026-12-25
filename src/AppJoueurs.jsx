import { useState, useMemo, useEffect, useId, useRef } from "react";
import { moyenneDernieresManches, dernieresManchesDrix, MANCHES_RECENTES } from "./moyenneRecente";
import { creneauDuDuel, sessionsDuDuel, manchesDrixDepuisVolees } from "./botFleche";
import { Users, Trophy, Target, ChevronRight, ChevronDown, TrendingUp, TrendingDown, Crown, Swords, Gem, Globe, Building2, Shield, Settings, MapPin, Crosshair, Star, Zap, Flame, Sparkles, Snowflake, Minus, ArrowUp, ArrowDown, List, History } from "lucide-react";
import { LIGUES, DEPARTEMENTS, nomDepartement, chercherDepartementVille } from "./ffdarts";
import { confirmer } from "./uiConfirm.jsx";
import { useEtatEcran } from "./profil/memoire.js";

// ── Modal de crop circulaire (zoom + drag) — réutilisable ─────────────────────
export const CropPhotoModal = ({ imageDataUrl, onSave, onClose, label="Cadrer la photo" }) => {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x:0, y:0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x:0, y:0, ox:0, oy:0 });
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgNat, setImgNat] = useState({ w:0, h:0 });
  const BOX = 260;

  useEffect(() => {
    if (!imageDataUrl) return;
    const img = new Image();
    img.onload = () => { setImgNat({ w:img.width, h:img.height }); setImgLoaded(true); };
    img.src = imageDataUrl;
  }, [imageDataUrl]);

  const onPointerDown = (e) => {
    e.preventDefault();
    dragStart.current = { x:e.clientX, y:e.clientY, ox:offset.x, oy:offset.y };
    setDragging(true);
  };
  const onPointerMove = (e) => {
    if (!dragging) return;
    setOffset({ x: dragStart.current.ox + (e.clientX - dragStart.current.x), y: dragStart.current.oy + (e.clientY - dragStart.current.y) });
  };
  const onPointerUp = () => setDragging(false);

  const baseScale = imgNat.w && imgNat.h ? Math.max(BOX/imgNat.w, BOX/imgNat.h) : 1;
  const totalScale = baseScale * zoom;

  const handleSave = () => {
    if (!imgLoaded) return;
    const OUT = 320;
    const canvas = document.createElement("canvas");
    canvas.width = OUT; canvas.height = OUT;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#0a0a14";
    ctx.fillRect(0, 0, OUT, OUT);
    const ratio = OUT / BOX;
    const drawW = imgNat.w * totalScale * ratio;
    const drawH = imgNat.h * totalScale * ratio;
    const dx = (OUT - drawW)/2 + offset.x * ratio;
    const dy = (OUT - drawH)/2 + offset.y * ratio;
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, dx, dy, drawW, drawH);
      onSave(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.src = imageDataUrl;
  };

  return (
    <div style={{ position:"fixed", inset:0, background:"#000000ee", zIndex:1500, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:16 }}>
      <div style={{ background:"#0d0d14", border:"1px solid #2a2a2a", borderRadius:18, padding:18, maxWidth:340, width:"100%" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:14 }}>
          <div style={{ fontWeight:900, fontSize:15, color:"#f1f5f9" }}>📷 {label}</div>
          <button onClick={onClose} style={{ background:"none", border:"none", color:"#64748b", fontSize:20, cursor:"pointer", lineHeight:1 }}>✕</button>
        </div>
        <div
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={onPointerUp}
          style={{
            position:"relative", width:BOX, height:BOX, margin:"0 auto 12px",
            background:"#000", borderRadius:12, overflow:"hidden",
            cursor: dragging ? "grabbing" : "grab", touchAction:"none",
            border:"1px solid #2a2a2a",
          }}>
          {imageDataUrl && (
            <img src={imageDataUrl} alt="" draggable={false}
              style={{
                position:"absolute", left:"50%", top:"50%",
                transform:`translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) scale(${totalScale})`,
                transformOrigin:"center center",
                userSelect:"none", pointerEvents:"none", maxWidth:"none",
              }}/>
          )}
          <div aria-hidden style={{
            position:"absolute", inset:0,
            boxShadow:"0 0 0 9999px #000000bb inset",
            borderRadius:"50%",
            pointerEvents:"none",
            border:"2px solid #f97316aa",
          }}/>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:14 }}>
          <button onClick={()=>setZoom(z => Math.max(0.4, +(z - 0.1).toFixed(2)))}
            style={{ background:"#1a1a1a", border:"1px solid #2a2a2a", color:"#f1f5f9", borderRadius:8, padding:"4px 10px", fontWeight:900, fontSize:14, cursor:"pointer", lineHeight:1 }}>−</button>
          <input type="range" min={0.4} max={3} step={0.02} value={zoom}
            onChange={e=>setZoom(parseFloat(e.target.value))}
            style={{ flex:1, accentColor:"#f97316" }}/>
          <button onClick={()=>setZoom(z => Math.min(3, +(z + 0.1).toFixed(2)))}
            style={{ background:"#1a1a1a", border:"1px solid #2a2a2a", color:"#f1f5f9", borderRadius:8, padding:"4px 10px", fontWeight:900, fontSize:14, cursor:"pointer", lineHeight:1 }}>+</button>
          <span style={{ fontSize:11, color:"#f1f5f9", minWidth:38, textAlign:"right" }}>{zoom.toFixed(2)}x</span>
        </div>
        <div style={{ fontSize:10, color:"#64748b", textAlign:"center", marginBottom:12 }}>
          Glisse pour positionner · Zoom pour ajuster
        </div>
        <div style={{ display:"flex", gap:8 }}>
          <button onClick={onClose} style={{ flex:1, background:"#1a1a1a", border:"1px solid #2a2a2a", color:"#64748b", borderRadius:10, padding:"10px", fontWeight:700, fontSize:13, cursor:"pointer" }}>Annuler</button>
          <button onClick={handleSave} disabled={!imgLoaded} style={{ flex:1, background:"linear-gradient(135deg,#f97316,#ea580c)", border:"none", color:"#fff", borderRadius:10, padding:"10px", fontWeight:900, fontSize:13, cursor: imgLoaded?"pointer":"not-allowed", boxShadow:"0 4px 14px #f9731666" }}>
            ✓ Sauvegarder
          </button>
        </div>
      </div>
    </div>
  );
};

// ── AppJoueurs.jsx ────────────────────────────────────────────────────────────
// Système joueurs DartPoint : inscription, profils, duels, présence, scoreur
// Importé depuis App.jsx

const SB_URL = "https://secuyejzngzhnnuweuwm.supabase.co";
const SB_KEY = "sb_publishable_kx6R8ywhyheCFwYMlYwSdA_L9MfqWyC";

export const sbJ = async (path, opts = {}) => {
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
    headers: { "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}`, "Content-Type": "application/json", "Prefer": opts.prefer || "return=representation", ...opts.headers },
    ...opts,
  });
  if (!res.ok) { const e = await res.text(); throw new Error(e); }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
};

// ⚠️ Le serveur renvoie AU PLUS 1000 lignes par demande, sans prévenir (même avec un
// limit plus grand). Pour une liste qui peut dépasser 1000 : la lire page par page.
// `chemin` DOIT contenir un `order=` stable (ex. date.desc,id.desc), et ni limit ni offset.
export const sbToutesJ = async (chemin, { max = 20000 } = {}) => {
  const PAGE = 1000;
  const toutes = [];
  for (let offset = 0; offset < max; offset += PAGE) {
    const page = await sbJ(`${chemin}&limit=${PAGE}&offset=${offset}`);
    if (!Array.isArray(page)) break;
    toutes.push(...page);
    if (page.length < PAGE) break;
  }
  // Une ligne ajoutée entre deux pages décale tout d'un cran : la dernière ligne d'une page
  // revient en tête de la suivante. On retire ces doublons (d'où `id` dans les select).
  const vus = new Set();
  return toutes.filter((l) => { if (l?.id == null) return true; if (vus.has(l.id)) return false; vus.add(l.id); return true; });
};

// Record DRIX (de toujours) et « Tueur de géants », demandés au serveur : 1 ligne chacun.
// Les déduire des 200 derniers mouvements faisait perdre les badges dont l'exploit est plus
// ancien (PATOX avait perdu « Élite » : son record de 2518 DRIX date d'août 2026).
// null = la question a échoué → computeBadgeValues retombe sur les mouvements fournis.
export const extremesDrix = async (joueurId) => {
  if (!joueurId) return null;
  const [mx, gk] = await Promise.all([
    sbJ(`drix_mouvements?joueur_id=eq.${joueurId}&or=(resultat.is.null,resultat.neq.saison)&drix_apres=not.is.null&order=drix_apres.desc&limit=1&select=drix_apres`).catch(() => null),
    sbJ(`drix_mouvements?joueur_id=eq.${joueurId}&resultat=eq.victoire&variation=gte.24&limit=1&select=id`).catch(() => null),
  ]);
  return {
    maxDrix: Array.isArray(mx) && mx[0] ? Number(mx[0].drix_apres) || 0 : null,
    giantKill: Array.isArray(gk) ? gk.length > 0 : null,
  };
};

// Appel de l'Edge Function `auth` (login / register / reset). Le mot de passe est vérifié
// CÔTÉ SERVEUR (PBKDF2) ; le hash ne transite jamais au client. Retourne { ok, error?, joueur? }.
export const callAuth = async (action, payload = {}) => {
  try {
    const res = await fetch(`${SB_URL}/functions/v1/auth`, {
      method: "POST",
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...payload }),
    });
    const data = await res.json().catch(() => ({}));
    // ⚠️ `status` est indispensable à l'appelant : sans le code HTTP, impossible de
    // distinguer « ton jeton est mort » (401) d'une panne serveur (404/500). Placé
    // APRÈS le spread pour que ce soit toujours le vrai code HTTP qui gagne.
    return { ok: res.ok && data?.ok === true, ...data, status: res.status };
  } catch {
    return { ok: false, error: "Connexion au serveur impossible" };
  }
};

// Corrige les scores de manches corrompus (ancien bug : loser score = winner score)
const fixManches = (d) => {
  let sc = d.score_manches_challenger ?? 0;
  let sd = d.score_manches_defie ?? 0;
  if (sc === sd && sc > 0 && d.gagnant_id) {
    if (d.gagnant_id === d.challenger_id) sd = 0;
    else sc = 0;
  }
  return { sc, sd };
};

// Recopie le pseudo/la photo du joueur sur SES anciennes traces du Comptoir.
// Passe par la fonction Edge `wall` : c'est le jeton de session qui decide de qui il
// s'agit, pas le filtre envoye par le telephone. Le repli garde l'ancien chemin tant
// que la fonction n'est pas deployee (git push ne deploie pas les fonctions Edge).
export const syncIdentiteComptoir = async (joueurId) => {
  const token = (typeof localStorage !== "undefined" && localStorage.getItem("dp_token")) || "";
  try {
    const res = await fetch(`${SB_URL}/functions/v1/wall`, {
      method: "POST",
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "syncIdentite", token }),
    });
    if (res.ok) { const j = await res.json().catch(() => ({})); if (j?.ok) return true; }
  } catch { /* on retombe sur l'ancien chemin */ }
  return false;
};

export const hashPwd = async (pwd) => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pwd));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
};

export const todayStr = () => new Date().toISOString().slice(0, 10);

// Pseudo : lettres (y compris accentuées), chiffres, tiret, underscore, point — pas de caractères spéciaux
export const PSEUDO_REGEX = /^[a-zA-ZÀ-ÿ0-9_\-.]+$/;
export const validerPseudo = (pseudo) => {
  const p = pseudo.trim();
  if (p.length < 3)  return "Pseudo trop court (min 3 caractères)";
  if (p.length > 20) return "Pseudo trop long (max 20 caractères)";
  if (!PSEUDO_REGEX.test(p)) return "Caractères spéciaux non autorisés (lettres, chiffres, - _ . uniquement)";
  return null; // ok
};

// Colonnes publiques de `joueurs` (TOUT sauf password_hash) — pour ne jamais demander le hash
// au client (permet de le verrouiller côté base sans casser ces requêtes).
// NB : email/nom/prénom volontairement EXCLUS (PII non exposée à la clé publique). Le joueur
// récupère SES propres infos au login (fonction `auth`) ; l'admin les lit via `admin-ops`.
// NB : finishs_doubles n'est PAS dans JOUEUR_COLS exprès — la colonne peut ne pas
// encore exister (SQL à lancer par l'utilisateur). On la lit à part via dbJ.getFinishs
// (qui renvoie {} en cas d'erreur), pour ne JAMAIS casser login/profils/classement.
const JOUEUR_COLS = "id,pseudo,bar_slug,asso_slug,date_inscription,actif,drix,photo,age,ville,style_jeu,bull_balance,last_daily_reward,bull_reserved,niveau,cgu_accepte,cgu_date,anonymise,anonymise_date,xp,xp_badges_credited";

export const dbJ = {
  getJoueurs: () => sbJ(`joueurs?order=pseudo.asc&select=${JOUEUR_COLS}`),
  getJoueur: (id) => sbJ(`joueurs?id=eq.${id}&select=${JOUEUR_COLS}`).then(r => r?.[0]),
  getJoueurByPseudo: (pseudo) => sbJ(`joueurs?pseudo=eq.${encodeURIComponent(pseudo)}&select=${JOUEUR_COLS}`).then(r => r?.[0]),
  getJoueurByPseudoIlike: (pseudo) => sbJ(`joueurs?pseudo=ilike.${encodeURIComponent(pseudo)}&select=id,pseudo`).then(r => r?.[0]),
  addJoueur: (d) => sbJ("joueurs", { method: "POST", body: JSON.stringify(d) }),
  updateJoueur: (id, d) => sbJ(`joueurs?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(d), prefer: "return=minimal" }),
  // Compteur des doubles de finish (stat « finish favori ») — { "1":n, ..., "20":n, "B":n }
  getFinishs: (id) => sbJ(`joueurs?id=eq.${id}&select=finishs_doubles`).then(r => r?.[0]?.finishs_doubles || {}).catch(() => ({})),
  getJoueursByBar: (slug) => sbJ(`joueurs?bar_slug=eq.${encodeURIComponent(slug)}&select=${JOUEUR_COLS}`),
  // order=id.asc : si un joueur a deux lignes (course à l'inscription), on lit la MÊME que la vue SQL.
  getStats: (joueur_id) => sbJ(`stats_joueurs?joueur_id=eq.${joueur_id}&select=*&order=id.asc&limit=1`).then(r => r?.[0]),
  // ── Remise à zéro des stats par le joueur (bouton de la page Stats) ──
  // Rien n'est effacé : joueurs.stats_reset_at (ms) marque le moment, et les écrans
  // n'affichent que ce qui est postérieur. Sans la colonne (SQL stats_1_reset_colonne.sql
  // pas lancé), la lecture rend 0 et l'écriture échoue proprement (rien ne change).
  getStatsResetAt: (id) => sbJ(`joueurs?id=eq.${id}&select=stats_reset_at`).then(r => Number(r?.[0]?.stats_reset_at) || 0).catch(() => 0),
  resetStats: async (id, statsRow) => {
    const t = Date.now();
    // La date d'abord : si la colonne manque, on s'arrête ici, les compteurs restent intacts.
    // finishs_doubles (« finish favori ») repart aussi de zéro : c'est une stat.
    await sbJ(`joueurs?id=eq.${id}`, { method:"PATCH", body:JSON.stringify({ stats_reset_at: t, finishs_doubles: {} }), prefer:"return=minimal" });
    if (statsRow?.id) {
      // Les anciens compteurs sont GARDÉS (…_avant_reset) : les badges continuent de
      // compter tout l'historique, seules les stats affichées repartent de zéro.
      await sbJ(`stats_joueurs?id=eq.${statsRow.id}`, { method:"PATCH", prefer:"return=minimal", body:JSON.stringify({
        parties_avant_reset:   (statsRow.parties_avant_reset   || 0) + (statsRow.parties   || 0),
        victoires_avant_reset: (statsRow.victoires_avant_reset || 0) + (statsRow.victoires || 0),
        defaites_avant_reset:  (statsRow.defaites_avant_reset  || 0) + (statsRow.defaites  || 0),
        parties: 0, victoires: 0, defaites: 0,
      }) });
    }
    return t;
  },
  addStats: (d) => sbJ("stats_joueurs", { method: "POST", body: JSON.stringify(d) }),
  updateStats: (id, d) => sbJ(`stats_joueurs?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(d), prefer: "return=minimal" }),
  // id.desc en second : deux duels à la même milliseconde sont départagés comme dans la vue SQL (forme).
  getDuels: (joueur_id) => sbJ(`duels?or=(challenger_id.eq.${joueur_id},defie_id.eq.${joueur_id})&order=date.desc,id.desc&select=*`),
  // Amis acceptés d'un joueur (pour le mode bot) + profils par lot (pseudo/photo/drix).
  getAmis: (id) => sbJ(`amis?or=(joueur_id.eq.${id},ami_id.eq.${id})&statut=eq.accepte&select=*`),
  getJoueursByIds: (ids) => (ids && ids.length ? sbJ(`joueurs?id=in.(${ids.join(",")})&select=${JOUEUR_COLS}`) : Promise.resolve([])),
  // Les sommes du profil (moyenne réelle, finish, 180, forme…) pour TOUTE une liste
  // de joueurs, calculées par Supabase (vue v_analyse_joueurs — bots_1_vue_analyse.sql).
  // Par paquets de 60 ids : l'URL reste courte et on ne dépend pas du plafond de
  // 1000 lignes. Si la vue n'existe pas (SQL pas encore lancé), ça rejette : l'appelant
  // retombe sur le calcul dans l'appli, joueur par joueur.
  getAnalysesJoueurs: async (ids) => {
    const uniques = [...new Set((ids || []).filter(Boolean))];
    const paquets = [];
    for (let i = 0; i < uniques.length; i += 60) paquets.push(uniques.slice(i, i + 60));
    const rows = await Promise.all(paquets.map((pq) => sbJ(`v_analyse_joueurs?joueur_id=in.(${pq.join(",")})&select=*`)));
    return rows.flat().filter(Boolean);
  },
  // Les vraies volées de ses 10 DERNIÈRES MANCHES DRIX, pour son bot (mode « replay »).
  // Choix de Thomas (nov. 2026) : le bot rejoue exactement les manches qui font la moyenne
  // affichée dans la liste des bots (moyenneRecente.js) — jamais une partie contre un bot,
  // une partie libre, un amical ou du Cricket. Avant, on prenait ses 5 dernières parties
  // live de n'importe quel genre, parties contre un bot comprises.
  //   1) ses 10 dernières manches DRIX, dans ses duels ;
  //   2) les parties live de ces duels : par duel_id (rempli depuis nov. 2026), sinon à
  //      l'heure (voir sessionsDuDuel dans botFleche.js) ;
  //   3) SES volées de ces parties, remises en manches (manchesDrixDepuisVolees).
  // Renvoie les volées, la manche la plus récente d'abord. `duels` : ses duels s'ils sont
  // déjà chargés (sinon on les lit), `depuis` : sa remise à zéro des stats.
  // ⚠️ Plafond de 1000 lignes par réponse : créneaux de quelques heures seulement, listes
  // d'ids par 60, volées lues page par page.
  getVoleesReelles: async (joueur_id, { duels = null, pseudo = "", depuis = 0 } = {}) => {
    if (!joueur_id) return [];
    const liste = Array.isArray(duels) ? duels : await dbJ.getDuels(joueur_id).catch(() => []);
    const choisies = dernieresManchesDrix({ joueurId: joueur_id, pseudo, duels: liste, depuis });
    if (!choisies.length) return [];
    const concernes = [...new Set(choisies.map((c) => c.duel))];
    // Les créneaux où chercher, fusionnés quand ils se chevauchent (une soirée = une requête).
    const creneaux = concernes.map((d) => creneauDuDuel(d, liste)).sort((a, b) => a.debutMin - b.debutMin);
    const fusion = [];
    for (const c of creneaux) {
      const der = fusion[fusion.length - 1];
      if (der && c.debutMin <= der.fin) der.fin = Math.max(der.fin, c.fin);
      else fusion.push({ ...c });
    }
    const COLS = "id,duel_id,joueur1_id,joueur2_id,debut,bot_side";
    const lots = await Promise.all([
      ...fusion.map((c) => sbJ(`live_sessions?or=(joueur1_id.eq.${joueur_id},joueur2_id.eq.${joueur_id})&debut=gt.${Math.floor(c.debutMin)}&debut=lt.${Math.ceil(c.fin)}&select=${COLS}&order=debut.desc,id.desc&limit=1000`).catch(() => [])),
      // Les parties reliées à leur duel (duel_id), même si elles sortent du créneau.
      sbJ(`live_sessions?duel_id=in.(${concernes.map((d) => d.id).join(",")})&select=${COLS}&order=debut.desc,id.desc&limit=1000`).catch(() => []),
    ]);
    const sessions = lots.flat().filter(Boolean);
    const ids = [...new Set(concernes.flatMap((d) => sessionsDuDuel(d, sessions, liste).map((s) => s.id)))];
    if (!ids.length) return [];
    const paquets = [];
    for (let i = 0; i < ids.length; i += 60) paquets.push(ids.slice(i, i + 60));
    const vol = (await Promise.all(paquets.map((pq) =>
      sbToutesJ(`live_volees?session_id=in.(${pq.join(",")})&joueur_id=eq.${joueur_id}&select=id,session_id,joueur_id,numero_volee,score,reste&order=session_id.asc,numero_volee.asc,id.asc`).catch(() => [])
    ))).flat();
    return manchesDrixDepuisVolees({ joueurId: joueur_id, pseudo, duels: liste, sessions, volees: vol, depuis });
  },
  addDuel: (d) => sbJ("duels", { method: "POST", body: JSON.stringify(d) }),
  updateDuel: (id, d) => sbJ(`duels?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(d), prefer: "return=minimal" }),
  getDuelsEnAttente: (joueur_id) => sbJ(`duels?defie_id=eq.${joueur_id}&statut=eq.en_attente&select=*`),
  deleteDuel: (id) => sbJ(`duels?id=eq.${id}`, { method: "DELETE", prefer: "return=minimal" }),
  getPresences: (bar_slug) => sbJ(`presences?bar_slug=eq.${encodeURIComponent(bar_slug)}&date_jour=eq.${todayStr()}&select=*`),
  addPresence: (d) => sbJ("presences", { method: "POST", body: JSON.stringify(d) }),
  deletePresence: (id) => sbJ(`presences?id=eq.${id}`, { method: "DELETE", prefer: "return=minimal" }),
  getMyPresence: (joueur_id, bar_slug) => sbJ(`presences?joueur_id=eq.${joueur_id}&bar_slug=eq.${encodeURIComponent(bar_slug)}&date_jour=eq.${todayStr()}&select=*`).then(r => r?.[0]),
  getBarsActifs: () => sbJ(`presences?date_jour=eq.${todayStr()}&select=bar_slug`),
};

// Ne garde que les duels / mouvements postérieurs à la remise à zéro des stats
// (0 = jamais remis à zéro → tout). Les dates de l'appli sont en millisecondes.
export const depuisReset = (liste, resetAt) => (resetAt ? (liste || []).filter(x => (Number(x?.date) || 0) >= resetAt) : (liste || []));

// ── Couleurs ──────────────────────────────────────────────────────────────────
const CJ = {
  bg:"#0B0B0F", card:"#17171F", border:"#34343E",
  accent:"#f97316", text:"#FFF3D9", muted:"#C9C6C1",
  green:"#22c55e", red:"#ef4444", yellow:"#f59e0b", purple:"#a78bfa", blue:"#60a5fa",
};

const BtnJ = ({ children, onClick, variant="primary", style={}, disabled=false }) => {
  const variants = {
    primary:{ background:"#FF851B", color:"#0B0B0F", WebkitTextFillColor:"#0B0B0F", border:"none" },
    ghost:{ background:"transparent", color:CJ.accent, border:`1px solid ${CJ.accent}` },
    dark:{ background:CJ.card, color:CJ.text, border:`1px solid ${CJ.border}` },
    danger:{ background:"#7f1d1d", color:CJ.red, border:`1px solid ${CJ.red}44` },
    success:{ background:"#14532d", color:CJ.green, border:`1px solid ${CJ.green}44` },
    yellow:{ background:"#78350f", color:CJ.yellow, border:`1px solid ${CJ.yellow}44` },
  };
  const variantStyle = variants[variant];
  const disabledStyle = disabled ? { background:"#2a2a33", color:"#B9B6B1", WebkitTextFillColor:"#B9B6B1", border:"1px solid #3d3d48" } : {};
  // Entrée et Espace envoient un `click` sans appui (detail 0) ; un vrai appui est déjà traité.
  return <button onPointerDown={disabled?undefined:(e)=>{e.preventDefault();onClick&&onClick(e);}} onClick={disabled?undefined:(e)=>{ if(e.detail===0) onClick&&onClick(e); }} style={{ cursor:disabled?"not-allowed":"pointer",borderRadius:8,fontWeight:600,fontSize:14,padding:"10px 20px",transition:"all .15s",touchAction:"manipulation",WebkitTapHighlightColor:"transparent",minHeight:44,...variantStyle,...disabledStyle,...style,...(style.color&&!disabled?{WebkitTextFillColor:style.color}:{}) }}>{children}</button>;
};

// ⚠️ `width:100%` et `minWidth:0` OBLIGATOIRES : un champ garde sinon sa largeur naturelle, et
// Prénom / Nom côte à côte dépassaient de la carte sur un téléphone.
const FieldJ = ({ label, value, onChange, placeholder, type="text", as="input", options, onEntree, autoComplete }) => {
  const id = useId();
  return (
  <div style={{ display:"flex", flexDirection:"column", gap:6, minWidth:0 }}>
    {label && <label htmlFor={id} style={{ fontSize:13, fontWeight:500, color:CJ.muted }}>{label}</label>}
    {as==="select"
      ? <select id={id} value={value} onChange={e=>onChange(e.target.value)} style={{ width:"100%",minWidth:0,minHeight:44,background:CJ.card,border:`1px solid ${CJ.border}`,borderRadius:8,padding:"10px 14px",color:CJ.text,fontSize:16 }}>{options.map(o=><option key={o.v} value={o.v}>{o.l}</option>)}</select>
      : <input id={id} type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete}
          onKeyDown={onEntree ? e=>{ if(e.key==="Enter") onEntree(); } : undefined} style={{ width:"100%",minWidth:0,minHeight:44,background:CJ.card,border:`1px solid ${CJ.border}`,borderRadius:8,padding:"10px 14px",color:CJ.text,fontSize:16 }}/>}
  </div>
  );
};

const SpinnerJ = () => <div style={{ display:"flex",alignItems:"center",justifyContent:"center",padding:40 }}><div style={{ width:32,height:32,border:`3px solid ${CJ.border}`,borderTop:`3px solid ${CJ.accent}`,borderRadius:"50%",animation:"spin 0.8s linear infinite" }}/></div>;

const BadgeJ = ({ children, color=CJ.accent }) => <span style={{ background:color+"22",color,border:`1px solid ${color}44`,borderRadius:20,padding:"2px 10px",fontSize:11,fontWeight:600,whiteSpace:"nowrap" }}>{children}</span>;

// Titres DRIX — 9 rangs
const RANGS = [
  { titre:"Débutant",    min:0,    max:900,      emoji:"🎯",   color:"#64748b", icon:Target     },
  { titre:"Amateur",     min:900,  max:1100,     emoji:"🎯🎯", color:"#60a5fa", icon:Crosshair  },
  { titre:"Confirmé",    min:1100, max:1300,     emoji:"⭐",   color:"#22c55e", icon:Star       },
  { titre:"Expert",      min:1300, max:1500,     emoji:"⭐⭐", color:"#f59e0b", icon:Zap        },
  { titre:"Élite",       min:1500, max:1700,     emoji:"💎",   color:"#a78bfa", icon:Gem        },
  { titre:"Légende",     min:1700, max:2500,     emoji:"🏆",   color:"#f97316", icon:Trophy     },
  { titre:"Master Bull", min:2500, max:3200,     emoji:"👑",   color:"#ef4444", icon:Crown      },
  { titre:"Titan",       min:3200, max:4000,     emoji:"🔥",   color:"#dc2626", icon:Flame      },
  { titre:"Mythique",    min:4000, max:Infinity, emoji:"✨",   color:"#fbbf24", icon:Sparkles   },
];
const getDrixTitreLocal = (drix) => {
  for (const r of RANGS) { if (drix < r.max) return r; }
  return RANGS[RANGS.length - 1];
};
// Helper : icône Lucide du rang — remplace {emoji} dans toute l'UI
export const RankIcon = ({ drix, size=16, color:colorOverride }) => {
  const { icon:I, color } = getDrixTitreLocal(drix ?? 1000);
  return <I size={size} color={colorOverride ?? color}/>;
};
const getProgression = (drix) => {
  const cur = getDrixTitreLocal(drix);
  const idx = RANGS.findIndex(r => r.titre === cur.titre);
  if (cur.max === Infinity) return { pct:100, restant:0, prochain:null };
  const prochain = RANGS[idx + 1];
  const pct = Math.min(100, Math.round(((drix - cur.min) / (cur.max - cur.min)) * 100));
  return { pct, restant: cur.max - drix, prochain };
};


// ── CONNEXION / INSCRIPTION ───────────────────────────────────────────────────
export const Connexion = ({ onLogin, setPage, associations=[], initMode="login" }) => {
  const [mode, setMode] = useState(initMode); // "login" | "register" | "reset"
  // Pre-rempli avec le dernier pseudo connu : apres une reconnexion imposee par la
  // securite, le joueur n'a plus que son mot de passe a taper.
  // Inscription : infos qui servent a la cartographie des joueurs.
  const [regNaissance, setRegNaissance] = useState("");
  const [regDep, setRegDep]     = useState("");
  const [regLigue, setRegLigue] = useState("");
  const [regDepPropose, setRegDepPropose] = useState(null);

  const [pseudo, setPseudo] = useState(() => {
    try { return localStorage.getItem("dp_dernier_pseudo") || ""; } catch { return ""; }
  });
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [adminCode, setAdminCode] = useState("");
  const [resetStep, setResetStep] = useState("request"); // "request" (e-mail) | "confirm" (code + nouveau mdp)
  const [codeRecu, setCodeRecu] = useState("");          // code à 6 chiffres reçu par mail
  const [err, setErr] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  // Champs inscription
  const [nom, setNom] = useState("");
  const [prenom, setPrenom] = useState("");
  const [email, setEmail] = useState("");
  const [ville, setVille] = useState("");
  const [assoQuery, setAssoQuery] = useState("");
  const [selectedAsso, setSelectedAsso] = useState(null);
  const [assoOpen, setAssoOpen] = useState(false);
  const [niveau, setNiveau] = useState("");
  const [acceptCgu, setAcceptCgu] = useState(false);
  const [acceptAge, setAcceptAge] = useState(false);

  const assoSuggestions = assoQuery.length >= 1
    ? associations.filter(a => a.nom.toLowerCase().includes(assoQuery.toLowerCase()) || (a.ville||"").toLowerCase().includes(assoQuery.toLowerCase())).slice(0, 6)
    : [];

  const resetFields = () => { setErr(""); setSuccess(""); setPseudo(""); setPwd(""); setPwd2(""); setAdminCode(""); setResetStep("request"); setCodeRecu(""); setNom(""); setPrenom(""); setEmail(""); setVille(""); setAssoQuery(""); setSelectedAsso(null); setNiveau(""); setAcceptCgu(false); setAcceptAge(false); };

  const login = async () => {
    if (!pseudo.trim() || !pwd) return;
    setLoading(true); setErr("");
    try {
      const r = await callAuth("login", { pseudo: pseudo.trim(), password: pwd });
      if (!r.ok || !r.joueur) { setErr(r.error || "Pseudo ou mot de passe incorrect"); setLoading(false); return; }
      if (r.token) localStorage.setItem("dp_token", r.token);
      try { if (r.joueur?.pseudo) localStorage.setItem("dp_dernier_pseudo", r.joueur.pseudo); } catch { /* ignore */ }
      onLogin(r.joueur);
    } catch { setErr("Erreur de connexion"); }
    setLoading(false);
  };

  // Meme suggestion qu'en modification de profil : la ville propose le departement.
  useEffect(() => {
    const v = (ville || "").trim();
    if (v.length < 2) { setRegDepPropose(null); return; }
    let vivant = true;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      const r = await chercherDepartementVille(v, ctrl.signal);
      if (!vivant) return;
      setRegDepPropose(r?.departement || null);
      // ⚠️ On ne choisit JAMAIS a la place du joueur. « Bay » est une vraie commune
      // de Haute-Saone : quelqu'un qui tape « Bayonne » lentement se retrouvait avec
      // le 70 selectionne tout seul, puis verrouille. La suggestion reste un bouton.
    }, 600);
    return () => { vivant = false; ctrl.abort(); clearTimeout(t); };
  }, [ville]);

  const register = async () => {
    if (!prenom.trim() || !nom.trim()) { setErr("Prénom et nom obligatoires"); return; }
    if (!email.trim() || !email.includes("@")) { setErr("Adresse e-mail invalide"); return; }
    if (!pseudo.trim() || !pwd || pwd !== pwd2) { setErr(pwd !== pwd2 ? "Les mots de passe ne correspondent pas" : "Pseudo et mots de passe obligatoires"); return; }
    const pseudoErr = validerPseudo(pseudo);
    if (pseudoErr) { setErr(pseudoErr); return; }
    // Ville et departement sont obligatoires : sans eux, impossible de placer le
    // joueur sur la carte, et c'est tout l'interet de ces nouveaux champs.
    if (!ville.trim()) { setErr("La ville est obligatoire : elle sert à trouver des joueurs près de chez toi"); return; }
    if (!regDep) { setErr("Le département est obligatoire"); return; }
    if (!acceptAge) { setErr("Tu dois confirmer avoir au moins 13 ans"); return; }
    if (!acceptCgu) { setErr("Tu dois accepter les Conditions d'utilisation et la Politique de confidentialité"); return; }
    setLoading(true); setErr("");
    try {
      const r = await callAuth("register", {
        pseudo: pseudo.trim(),
        password: pwd,
        profil: {
          nom: nom.trim(),
          prenom: prenom.trim(),
          email: email.trim().toLowerCase(),
          ville: ville.trim() || null,
          asso_slug: selectedAsso?.slug || null,
          niveau: niveau || null,
          departement: regDep || null,
          ligue: regLigue || null,
          date_naissance: regNaissance || null,
        },
      });
      if (!r.ok || !r.joueur) { setErr(r.error || "Erreur lors de l'inscription"); setLoading(false); return; }
      if (r.token) localStorage.setItem("dp_token", r.token);
      try { if (r.joueur?.pseudo) localStorage.setItem("dp_dernier_pseudo", r.joueur.pseudo); } catch { /* ignore */ }
      await dbJ.addStats({ joueur_id: r.joueur.id, saison: "2025", victoires: 0, defaites: 0, parties: 0 }).catch(() => {});
      onLogin(r.joueur);
    } catch { setErr("Erreur lors de l'inscription"); }
    setLoading(false);
  };

  // Étape 1 : demander un code de réinitialisation par e-mail.
  const demanderCode = async () => {
    setErr(""); setSuccess("");
    if (!email.trim() || !email.includes("@")) { setErr("Entre ton adresse e-mail"); return; }
    setLoading(true);
    try {
      const r = await callAuth("requestReset", { email: email.trim().toLowerCase() });
      if (!r.ok) { setErr(r.error || "Impossible d'envoyer le code"); setLoading(false); return; }
      setResetStep("confirm");
      setSuccess("📩 Si un compte existe avec cet e-mail, un code vient d'être envoyé. Regarde ta boîte mail (et tes spams).");
    } catch { setErr("Erreur réseau"); }
    setLoading(false);
  };

  // Étape 2 : vérifier le code reçu et définir le nouveau mot de passe.
  const confirmerReset = async () => {
    setErr(""); setSuccess("");
    if (!codeRecu.trim()) { setErr("Entre le code reçu par mail"); return; }
    if (!pwd || pwd.length < 4) { setErr("Nouveau mot de passe trop court (min 4 caractères)"); return; }
    if (pwd !== pwd2) { setErr("Les mots de passe ne correspondent pas"); return; }
    setLoading(true);
    try {
      const r = await callAuth("confirmReset", { email: email.trim().toLowerCase(), resetCode: codeRecu.trim(), newPassword: pwd });
      if (!r.ok) { setErr(r.error || "Code incorrect"); setLoading(false); return; }
      setSuccess("✅ Mot de passe réinitialisé ! Redirection vers la connexion…");
      setTimeout(() => { setMode("login"); resetFields(); }, 1600);
    } catch { setErr("Erreur réseau"); }
    setLoading(false);
  };

  return (
    <div style={{ maxWidth:440, margin:"40px auto", padding:"0 16px 40px" }}>
      <div style={{ background:CJ.card, border:`1px solid ${CJ.border}`, borderRadius:16, padding:"24px 20px" }}>
        <div style={{ fontSize:36, textAlign:"center", marginBottom:14 }}>🎯</div>

        {mode !== "reset" ? (<>
          <div style={{ display:"flex", gap:4, marginBottom:20, background:"#111", borderRadius:10, padding:4 }}>
            {[["login","Connexion"],["register","Inscription"]].map(([m,l])=>(
              <button key={m} onClick={()=>{setMode(m);setErr("");}} aria-pressed={mode===m} style={{ flex:1,background:mode===m?"#FF851B":"transparent",color:mode===m?"#0B0B0F":CJ.muted,WebkitTextFillColor:mode===m?"#0B0B0F":CJ.muted,border:"none",borderRadius:8,padding:"8px",minHeight:44,cursor:"pointer",fontWeight:700,fontSize:15 }}>{l}</button>
            ))}
          </div>

          {/* ── CONNEXION ── */}
          {mode === "login" && (
            <div style={{ display:"flex",flexDirection:"column",gap:12 }}>
              <FieldJ label="Pseudo" value={pseudo} onChange={setPseudo} placeholder="TonPseudo" autoComplete="username"/>
              <FieldJ label="Mot de passe" value={pwd} onChange={setPwd} placeholder="••••••••" type="password" autoComplete="current-password" onEntree={()=>{ if(!loading) login(); }}/>
              {err && <p style={{ color:CJ.red, fontSize:13 }}>⚠️ {err}</p>}
              <BtnJ onClick={login} disabled={loading} style={{ marginTop:4 }}>
                {loading ? "Chargement…" : "Se connecter →"}
              </BtnJ>
              <button onClick={()=>{setMode("reset");resetFields();}} style={{ background:"none",border:"none",color:CJ.muted,fontSize:14,cursor:"pointer",textAlign:"center",minHeight:44 }}>
                Mot de passe oublié ?
              </button>
            </div>
          )}

          {/* ── INSCRIPTION ── */}
          {mode === "register" && (
            <div style={{ display:"flex",flexDirection:"column",gap:11 }}>
              {/* Identité */}
              <div style={{ fontSize:11,fontWeight:700,color:CJ.muted,letterSpacing:.5,marginBottom:2 }}>IDENTITÉ</div>
              <div style={{ display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:10 }}>
                <FieldJ label="Prénom *" value={prenom} onChange={setPrenom} placeholder="Jean" autoComplete="given-name"/>
                <FieldJ label="Nom *" value={nom} onChange={setNom} placeholder="Dupont" autoComplete="family-name"/>
              </div>
              <FieldJ label="Adresse e-mail *" value={email} onChange={setEmail} placeholder="jean@email.com" type="email"/>
              <FieldJ label="Ville de résidence *" value={ville} onChange={setVille} placeholder="Bayonne"/>

              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                <div style={{ minWidth:0 }}>
                  <div style={{ fontSize:12,color:CJ.muted,fontWeight:600,marginBottom:4 }}>Département *</div>
                  <select value={regDep} onChange={e=>setRegDep(e.target.value)}
                    style={{ width:"100%",background:CJ.bg,border:`1px solid ${regDep?CJ.border:"#f9731655"}`,borderRadius:10,padding:"11px 12px",color:regDep?CJ.text:CJ.muted,fontSize:13,outline:"none",boxSizing:"border-box",minHeight:44 }}>
                    <option value="">— À choisir —</option>
                    {DEPARTEMENTS.map(([num,nom]) => <option key={num} value={num}>{num} · {nom}</option>)}
                  </select>
                  {regDepPropose && regDepPropose !== regDep && (
                    <button type="button" onClick={()=>setRegDep(regDepPropose)}
                      style={{ marginTop:5, background:"#f9731618", border:`1px solid ${CJ.accent}55`, borderRadius:8, padding:"5px 9px", color:CJ.accent, fontSize:11, fontWeight:700, cursor:"pointer", width:"100%", minHeight:32 }}>
                      D'après ta ville : {regDepPropose} — utiliser
                    </button>
                  )}
                </div>
                <div style={{ minWidth:0 }}>
                  <div style={{ fontSize:12,color:CJ.muted,fontWeight:600,marginBottom:4 }}>Date de naissance</div>
                  <input value={regNaissance} onChange={e=>setRegNaissance(e.target.value)} type="date" max={new Date().toISOString().slice(0,10)}
                    style={{ width:"100%",background:CJ.bg,border:`1px solid ${CJ.border}`,borderRadius:10,padding:"11px 12px",color:CJ.text,fontSize:13,outline:"none",boxSizing:"border-box",minHeight:44 }}/>
                </div>
              </div>

              <div>
                <div style={{ fontSize:12,color:CJ.muted,fontWeight:600,marginBottom:4 }}>Ligue de fléchettes</div>
                <select value={regLigue} onChange={e=>setRegLigue(e.target.value)}
                  style={{ width:"100%",background:CJ.bg,border:`1px solid ${CJ.border}`,borderRadius:10,padding:"11px 12px",color:regLigue?CJ.text:CJ.muted,fontSize:13,outline:"none",boxSizing:"border-box",minHeight:44 }}>
                  <option value="">— Aucune / je ne sais pas —</option>
                  {LIGUES.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>

              {/* Association */}
              <div style={{ position:"relative" }}>
                <div style={{ fontSize:12,color:CJ.muted,fontWeight:600,marginBottom:4 }}>Association</div>
                {selectedAsso ? (
                  <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",background:"#1a1a2a",border:`1px solid ${CJ.accent}66`,borderRadius:8,padding:"9px 12px" }}>
                    <div>
                      <div style={{ fontWeight:700,fontSize:13,color:CJ.text }}>{selectedAsso.nom}</div>
                      {selectedAsso.ville && <div style={{ fontSize:11,color:CJ.muted }}>📍 {selectedAsso.ville}</div>}
                    </div>
                    <button onClick={()=>{ setSelectedAsso(null); setAssoQuery(""); }} style={{ background:"none",border:"none",color:CJ.muted,cursor:"pointer",fontSize:16,padding:0 }}>✕</button>
                  </div>
                ) : (
                  <>
                    <div style={{ display:"flex",alignItems:"center",gap:8,background:CJ.bg,border:`1px solid ${CJ.border}`,borderRadius:8,padding:"9px 12px" }}>
                      <span style={{ fontSize:13,flexShrink:0 }}>🏛️</span>
                      <input
                        value={assoQuery}
                        onChange={e=>{ setAssoQuery(e.target.value); setAssoOpen(true); }}
                        onFocus={()=>setAssoOpen(true)}
                        placeholder="Rechercher une association…"
                        style={{ flex:1,background:"transparent",border:"none",color:CJ.text,fontSize:13,outline:"none",minWidth:0 }}
                      />
                      {assoQuery && <button onClick={()=>{ setAssoQuery(""); setAssoOpen(false); }} style={{ background:"none",border:"none",color:CJ.muted,cursor:"pointer",fontSize:14,padding:0 }}>✕</button>}
                    </div>
                    {assoOpen && assoSuggestions.length > 0 && (
                      <div style={{ position:"absolute",top:"100%",left:0,right:0,background:"rgba(15,15,24,0.98)",border:`1px solid ${CJ.border}`,borderRadius:10,zIndex:200,boxShadow:"0 8px 32px #000000aa",marginTop:4,overflow:"hidden" }}>
                        {assoSuggestions.map(a => (
                          <div key={a.slug} onClick={()=>{ setSelectedAsso(a); setAssoQuery(a.nom); setAssoOpen(false); }}
                            style={{ padding:"10px 14px",cursor:"pointer",borderBottom:`1px solid ${CJ.border}`,transition:"background .1s" }}
                            onMouseEnter={e=>e.currentTarget.style.background="#1a1a2a"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                            <div style={{ fontWeight:600,fontSize:13 }}>{a.nom}</div>
                            {a.ville && <div style={{ fontSize:11,color:CJ.muted }}>📍 {a.ville}</div>}
                          </div>
                        ))}
                      </div>
                    )}
                    {assoOpen && assoQuery.length >= 2 && assoSuggestions.length === 0 && (
                      <div style={{ position:"absolute",top:"100%",left:0,right:0,background:"rgba(15,15,24,0.98)",border:`1px solid ${CJ.border}`,borderRadius:10,zIndex:200,padding:"10px 14px",marginTop:4,fontSize:12,color:CJ.muted }}>
                        Aucune association trouvée
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Niveau */}
              <div>
                <div style={{ fontSize:12,color:CJ.muted,fontWeight:600,marginBottom:6 }}>Niveau de jeu</div>
                <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:6 }}>
                  {[["debutant","🎯 Débutant"],["intermediaire","⚡ Intermédiaire"],["confirme","🏆 Confirmé"],["expert","👑 Expert"]].map(([val,label])=>(
                    <button key={val} type="button" onClick={()=>setNiveau(v=>v===val?"":val)}
                      style={{ background:niveau===val?`${CJ.accent}22`:"#111",border:`1px solid ${niveau===val?CJ.accent:"#2a2a2a"}`,borderRadius:8,padding:"8px 6px",fontSize:12,fontWeight:700,color:niveau===val?CJ.accent:CJ.muted,cursor:"pointer",transition:"all .15s",textAlign:"center" }}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Compte */}
              <div style={{ fontSize:11,fontWeight:700,color:CJ.muted,letterSpacing:.5,marginTop:4,marginBottom:2 }}>COMPTE</div>
              <FieldJ label="Pseudo *" value={pseudo} onChange={setPseudo} placeholder="VotrePseudo"/>
              <FieldJ label="Mot de passe *" value={pwd} onChange={setPwd} placeholder="••••••••" type="password"/>
              <FieldJ label="Confirmer le mot de passe *" value={pwd2} onChange={setPwd2} placeholder="••••••••" type="password"/>

              {/* Conformité Play Store / RGPD */}
              <div style={{ display:"flex",flexDirection:"column",gap:10,marginTop:4,padding:"12px",background:"#0a0a0f",border:"1px solid #1a1a2a",borderRadius:10 }}>
                {/* Age */}
                <label style={{ display:"flex",alignItems:"flex-start",gap:10,cursor:"pointer" }}>
                  <input type="checkbox" checked={acceptAge} onChange={e=>setAcceptAge(e.target.checked)}
                    style={{ marginTop:2,width:16,height:16,accentColor:CJ.accent,flexShrink:0,cursor:"pointer" }}/>
                  <span style={{ fontSize:12,color:CJ.muted,lineHeight:1.5 }}>
                    J'ai au moins <strong style={{ color:CJ.text }}>13 ans</strong>
                  </span>
                </label>
                {/* CGU + Politique */}
                <label style={{ display:"flex",alignItems:"flex-start",gap:10,cursor:"pointer" }}>
                  <input type="checkbox" checked={acceptCgu} onChange={e=>setAcceptCgu(e.target.checked)}
                    style={{ marginTop:2,width:16,height:16,accentColor:CJ.accent,flexShrink:0,cursor:"pointer" }}/>
                  <span style={{ fontSize:12,color:CJ.muted,lineHeight:1.5 }}>
                    J'accepte les{" "}
                    <a href="#" onClick={e=>{e.preventDefault(); if(window.setPageGlobal) window.setPageGlobal("mentions");}}
                      style={{ color:CJ.accent,textDecoration:"underline" }}>
                      Conditions d'utilisation
                    </a>
                    {" "}et la{" "}
                    <a href="/confidentialite.html" target="_blank" rel="noopener noreferrer"
                      style={{ color:CJ.accent,textDecoration:"underline" }}>
                      Politique de confidentialité
                    </a>
                    {" "}de DartPoint *
                  </span>
                </label>
                {/* RGPD */}
                <p style={{ fontSize:11,color:"#334155",lineHeight:1.5,margin:0 }}>
                  Conformément au RGPD, tes données ne sont utilisées que pour le fonctionnement de DartPoint. Tu peux demander leur suppression à t.simeon64@gmail.com.
                </p>
              </div>

              {err && <p style={{ color:CJ.red, fontSize:13 }}>⚠️ {err}</p>}
              <BtnJ onClick={register} disabled={loading||!acceptAge||!acceptCgu} style={{ marginTop:6,opacity:(!acceptAge||!acceptCgu)?.5:1 }}>
                {loading ? "Création en cours…" : "Créer mon compte →"}
              </BtnJ>
              <p style={{ fontSize:11,color:CJ.muted,textAlign:"center",marginTop:2 }}>* Champs obligatoires</p>
            </div>
          )}
        </>) : (<>
          <div style={{ marginBottom:20 }}>
            <div style={{ fontWeight:700,fontSize:16,marginBottom:4 }}>🔑 Mot de passe oublié</div>
            <div style={{ fontSize:12,color:CJ.muted }}>
              {resetStep === "request"
                ? "Entre ton e-mail : on t'envoie un code pour réinitialiser ton mot de passe."
                : "Entre le code reçu par mail, puis choisis un nouveau mot de passe."}
            </div>
          </div>
          <div style={{ display:"flex",flexDirection:"column",gap:12 }}>
            {resetStep === "request" ? (<>
              <FieldJ label="E-mail" value={email} onChange={setEmail} placeholder="ton@email.fr" type="email"/>
              {err && <p style={{ color:CJ.red, fontSize:13 }}>⚠️ {err}</p>}
              {success && <p style={{ color:"#22c55e", fontSize:13 }}>{success}</p>}
              <BtnJ onClick={demanderCode} disabled={loading} style={{ marginTop:4 }}>
                {loading ? "Envoi…" : "Envoyer le code →"}
              </BtnJ>
            </>) : (<>
              <FieldJ label="Code reçu par mail" value={codeRecu} onChange={setCodeRecu} placeholder="6 chiffres"/>
              <FieldJ label="Nouveau mot de passe" value={pwd} onChange={setPwd} placeholder="••••••••" type="password"/>
              <FieldJ label="Confirmer le mot de passe" value={pwd2} onChange={setPwd2} placeholder="••••••••" type="password"/>
              {err && <p style={{ color:CJ.red, fontSize:13 }}>⚠️ {err}</p>}
              {success && <p style={{ color:"#22c55e", fontSize:13 }}>{success}</p>}
              <BtnJ onClick={confirmerReset} disabled={loading} style={{ marginTop:4 }}>
                {loading ? "Validation…" : "Réinitialiser le mot de passe"}
              </BtnJ>
              <button onClick={()=>{ setResetStep("request"); setErr(""); setSuccess(""); }} style={{ background:"none",border:"none",color:CJ.muted,fontSize:12,cursor:"pointer",textAlign:"center" }}>
                ↩ Je n'ai pas reçu le code
              </button>
            </>)}
            <button onClick={()=>{setMode("login");resetFields();}} style={{ background:"none",border:"none",color:CJ.muted,fontSize:12,cursor:"pointer",textAlign:"center" }}>
              ← Retour à la connexion
            </button>
          </div>
        </>)}
      </div>
    </div>
  );
};

// ── PAGE HISTORIQUE ────────────────────────────────────────────────────────────
// Détail manche par manche (même présentation que le Comptoir). Autonome (couleurs en dur)
// pour éviter un import circulaire avec App.jsx où vit le MancheDetailList d'origine.
const fmtMoyJ = (m) => (m == null || m === "" ? "—" : Number(m).toFixed(2).replace(".", ","));

// ── BADGES SYSTÈME ────────────────────────────────────────────────────────────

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

// localStorage helpers
export const getBadgesStored = (joueurId) => {
  try { return new Set(JSON.parse(localStorage.getItem(`dp_badges_${joueurId}`)||"[]")); }
  catch { return new Set(); }
};
export const storeBadgesSet = (joueurId, badgeSet) => {
  try { localStorage.setItem(`dp_badges_${joueurId}`, JSON.stringify([...badgeSet])); } catch {}
};

// ── PAGE BADGES ───────────────────────────────────────────────────────────────
// Visuel d'un badge : image personnalisée /badges/<id>.webp si présente,
// sinon repli automatique sur l'emoji du badge (les barres de progression
// et le check sont gérés à part par les cartes, on ne touche qu'au visuel).
// ⚠️ Les visuels sont fournis en PNG de 400 Ko à 1,6 Mo pièce : en l'état, une page
// de badges aurait pesé plusieurs Mo. D'où le WebP (≈35 Ko l'unité, même rendu,
// transparence conservée) — c'est la raison du changement d'extension.
export const BadgeVisual = ({ b, size = 42, fill = false, unlocked = true, secours = null }) => {
  const [imgErr, setImgErr] = useState(false);
  const fil = unlocked ? "none" : "grayscale(1)";
  if (imgErr) {
    if (secours) return secours;
    return <span style={{ fontSize: fill ? 76 : Math.round(size * 0.72), lineHeight: 1, filter: fil }}>{b.emoji}</span>;
  }
  return <img src={`/badges/${encodeURIComponent(b.id)}.webp`} alt="" loading="lazy" decoding="async" onError={() => setImgErr(true)}
    style={fill
      ? { width: "100%", height: "auto", objectFit: "contain", display: "block", filter: fil }
      : { width: size, height: size, objectFit: "contain", display: "block", filter: fil }}/>;
};

// ── PAGE JOUEURS (liste publique) ─────────────────────────────────────────────
export const PageJoueurs = ({ joueur, setPage }) => {
  const [joueurs, setJoueurs] = useState([]);
  const [loading, setLoading] = useState(true);
  // Gardés quand on revient d'une fiche.
  const [search, setSearch] = useEtatEcran("joueurs", "recherche", "");
  const [fLigue, setFLigue] = useEtatEcran("joueurs", "ligue", "");
  const [fDep, setFDep]     = useEtatEcran("joueurs", "dep", "");
  const [tri, setTri]       = useEtatEcran("joueurs", "tri", "alpha");   // alpha | drix | recent
  // Ligue et departement ne sont PAS dans JOUEUR_COLS (colonnes recentes) : on les
  // charge en UNE requete a part, avec un catch. Une seule requete pour toute la
  // liste, pas une par joueur.
  const [carto, setCarto]   = useState({});

  useEffect(() => { dbJ.getJoueurs().then(j=>{setJoueurs(j||[]);setLoading(false);}).catch(()=>setLoading(false)); }, []);

  useEffect(() => {
    sbJ("joueurs?select=id,ligue,departement")
      .then(r => {
        const m = {};
        (Array.isArray(r) ? r : []).forEach(x => { m[x.id] = x; });
        setCarto(m);
      })
      .catch(() => { /* colonnes inaccessibles : les filtres restent caches */ });
  }, []);

  // On ne propose que les ligues et departements qui ont VRAIMENT des joueurs :
  // une liste de 108 departements dont 3 utilises serait inutilisable.
  const { ligues, deps } = useMemo(() => {
    const L = new Map(), D = new Map();
    joueurs.forEach(j => {
      const c = carto[j.id];
      if (c?.ligue) L.set(c.ligue, (L.get(c.ligue) || 0) + 1);
      if (c?.departement) D.set(c.departement, (D.get(c.departement) || 0) + 1);
    });
    return {
      ligues: [...L.entries()].sort((a,b)=>a[0].localeCompare(b[0],"fr")),
      deps:   [...D.entries()].sort((a,b)=>a[0].localeCompare(b[0],"fr")),
    };
  }, [joueurs, carto]);

  const filtered = useMemo(()=>{
    const q = search.trim().toLowerCase();
    // ⚠️ localeCompare avec "fr" : sans lui, « Élodie » se retrouve apres « Zoe ».
    const parNom = (a,b) => String(a.pseudo||"").localeCompare(String(b.pseudo||""), "fr", { sensitivity:"base" });
    const liste = joueurs.filter(j => {
      if (q && !String(j.pseudo||"").toLowerCase().includes(q)) return false;
      const c = carto[j.id];
      if (fLigue && c?.ligue !== fLigue) return false;
      if (fDep && c?.departement !== fDep) return false;
      return true;
    });
    // ⚠️ On trie une COPIE : sort() modifie le tableau sur place, et trier `joueurs`
    // directement corromprait l'etat a chaque rendu.
    return [...liste].sort(
      tri === "drix"   ? (a,b) => (b.drix||1000) - (a.drix||1000)
      : tri === "recent" ? (a,b) => (Number(b.date_inscription)||0) - (Number(a.date_inscription)||0)
      : parNom
    );
  },[joueurs,search,fLigue,fDep,tri,carto]);

  const selStyle = (actif) => ({
    background:CJ.card, border:`1px solid ${actif?CJ.accent:CJ.border}`, borderRadius:8,
    padding:"9px 11px", color:actif?CJ.text:CJ.muted, fontSize:13, outline:"none",
    minHeight:42, minWidth:0, flex:1, boxSizing:"border-box", cursor:"pointer",
  });

  return (
    <div style={{ maxWidth:900, margin:"0 auto", padding:"36px 20px" }}>
      <h1 style={{ fontWeight:800,fontSize:26,marginBottom:6 }}>👥 Joueurs</h1>
      <p style={{ color:CJ.muted,marginBottom:16 }}>
        {filtered.length === joueurs.length
          ? `${joueurs.length} joueurs inscrits`
          : `${filtered.length} joueur${filtered.length>1?"s":""} sur ${joueurs.length}`}
      </p>
      {/* ── Filtres ── */}
      <div style={{ display:"flex", gap:8, marginBottom:12, flexWrap:"wrap" }}>
        <select value={tri} onChange={e=>setTri(e.target.value)} style={selStyle(tri!=="alpha")}>
          <option value="alpha">A → Z</option>
          <option value="drix">DRIX (meilleurs d'abord)</option>
          <option value="recent">Derniers inscrits</option>
        </select>
        {deps.length > 0 && (
          <select value={fDep} onChange={e=>setFDep(e.target.value)} style={selStyle(!!fDep)}>
            <option value="">Tous les départements</option>
            {deps.map(([num,n]) => <option key={num} value={num}>{num} · {nomDepartement(num)} ({n})</option>)}
          </select>
        )}
        {ligues.length > 0 && (
          <select value={fLigue} onChange={e=>setFLigue(e.target.value)} style={selStyle(!!fLigue)}>
            <option value="">Toutes les ligues</option>
            {ligues.map(([l,n]) => <option key={l} value={l}>{l} ({n})</option>)}
          </select>
        )}
        {(fDep || fLigue || tri!=="alpha") && (
          <button onClick={()=>{ setFDep(""); setFLigue(""); setTri("alpha"); }}
            style={{ background:"transparent", border:`1px solid ${CJ.border}`, borderRadius:8, padding:"9px 14px", color:CJ.muted, fontSize:13, cursor:"pointer", minHeight:42 }}>
            Tout effacer
          </button>
        )}
      </div>

      <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="🔍 Rechercher un pseudo…"
        style={{ width:"100%",background:CJ.card,border:`1px solid ${CJ.border}`,borderRadius:8,padding:"10px 14px",color:CJ.text,fontSize:14,marginBottom:20 }}/>
      {loading ? <SpinnerJ/> : (
        <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(220px,1fr))",gap:12 }}>
          {filtered.map(j=>{
            const drix = j.drix||1000;
            const {titre,color} = getDrixTitreLocal(drix);
            return (
              <div key={j.id} onClick={()=>setPage("profil-joueur-"+j.id)}
                style={{ background:CJ.card,border:`1px solid ${CJ.border}`,borderRadius:12,padding:16,cursor:"pointer",transition:"border-color .15s" }}
                onMouseEnter={e=>e.currentTarget.style.borderColor=color} onMouseLeave={e=>e.currentTarget.style.borderColor=CJ.border}>
                <div style={{ display:"flex",alignItems:"center",gap:12,marginBottom:8 }}>
                  <div style={{ width:44,height:44,background:color+"22",borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,border:`2px solid ${color}44`,flexShrink:0,overflow:"hidden" }}>
                    {j.photo ? <img src={j.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <RankIcon drix={drix} size={20}/>}
                  </div>
                  <div>
                    <div style={{ fontWeight:700,fontSize:14 }}>{j.pseudo}</div>
                    <div style={{ color,fontSize:11,fontWeight:600 }}>{drix} DRIX · {titre}</div>
                    {carto[j.id]?.departement && (
                      <div style={{ color:CJ.muted,fontSize:10.5,marginTop:1 }}>📍 {carto[j.id].departement} · {nomDepartement(carto[j.id].departement)}</div>
                    )}
                  </div>
                </div>
                {joueur && joueur.id!==j.id && <div style={{ fontSize:11,color:CJ.accent }}>⚔️ Voir le profil →</div>}
              </div>
            );
          })}
        </div>
      )}
      {!joueur && (
        <div style={{ background:CJ.card,border:`1px solid ${CJ.border}`,borderRadius:12,padding:20,marginTop:28,textAlign:"center" }}>
          <p style={{ color:CJ.muted,fontSize:14,marginBottom:12 }}>Rejoignez la communauté !</p>
          <BtnJ onClick={()=>setPage("inscription")}>Créer mon compte</BtnJ>
        </div>
      )}
    </div>
  );
};

// ── SYSTÈME D'AMIS ────────────────────────────────────────────────────────────
export const dbAmis = {
  getAmis: (id) => sbJ(`amis?or=(joueur_id.eq.${id},ami_id.eq.${id})&statut=eq.accepte&select=*`),
  getDemandesRecues: (id) => sbJ(`amis?ami_id=eq.${id}&statut=eq.en_attente&select=*`),
  accepterAmi: (id) => sbJ(`amis?id=eq.${id}`, { method:"PATCH", body:JSON.stringify({ statut:"accepte" }), prefer:"return=minimal" }),
  refuserAmi: (id) => sbJ(`amis?id=eq.${id}`, { method:"DELETE", prefer:"return=minimal" }),
};

// ── FICHE JOUEUR PUBLIC ───────────────────────────────────────────────────────
// Couleur d'une valeur selon son niveau (vert = bon, orange = moyen, rouge = faible).
// invert=true pour les métriques où « moins c'est mieux » (ex. déchets).
const statColor = (v, good, mid, invert=false) => {
  if (v==null) return "#94a3b8";
  return invert ? (v<=good ? "#22c55e" : v<=mid ? "#f59e0b" : "#ef4444")
                : (v>=good ? "#22c55e" : v>=mid ? "#f59e0b" : "#ef4444");
};

// ═══════════════════════════════════════════════════════════════════════════
// LA DANGEROSITÉ, EN UN SEUL ENDROIT.
// Elle était calculée en double (fiche d'un joueur ET page « mes stats »), et la
// fiche du bot avait fini par inventer une troisième échelle. Trois écrans, trois
// chiffres différents pour le même joueur. Désormais tout le monde appelle ceci.
//
// duels : les duels TERMINÉS, du plus récent au plus ancien.
// ═══════════════════════════════════════════════════════════════════════════
// ⚠️ LA formule de dangerosité, à un seul endroit. Elle ne lit que des sommes :
// la fiche profil les calcule depuis les duels (analyserJoueur), la liste des
// bots les reçoit de Supabase (vue v_analyse_joueurs). Même entrée → même chiffre.
export const scoreDanger = ({ winRate = 0, formePct = 0, drix = 1000, avgReel = null, checkoutPct = null, n180 = 0 }) => {
  // Dangerosité — composite des signaux réels (max 100)
  const dangerScore = Math.min(100, Math.round(
      (winRate*0.30) +
      (formePct*20) +
      Math.min(20, Math.max(0,(drix-900)/50)) +
      (avgReel!=null ? Math.min(15, Math.max(0,(avgReel-30)/3)) : 0) +
      (checkoutPct!=null ? Math.min(10, checkoutPct/10) : 0) +
      Math.min(5, n180)
  ));
  const dangerColor = dangerScore>=75?"#ef4444":dangerScore>=50?"#f97316":dangerScore>=25?"#f59e0b":"#22c55e";
  const dangerLabel = dangerScore>=75?"Joueur dangereux":dangerScore>=50?"Adversaire solide":dangerScore>=30?"À surveiller":"Accessible";
  // Ce qui porte sa dangerosité (driver principal), à la troisième personne.
  const dangerDriver =
      (checkoutPct!=null && checkoutPct>=45) ? `porté par son checkout (${checkoutPct}%)` :
      (avgReel!=null && avgReel>=52)         ? `porté par son scoring (moy ${avgReel})` :
      (winRate>=58)                          ? `porté par son taux de victoire (${winRate}%)` :
      (formePct>=0.6)                        ? `porté par sa forme du moment` :
      (dangerScore<30)                       ? `profil encore tendre, à ta portée` : `profil équilibré`;
  return { dangerScore, dangerColor, dangerLabel, dangerDriver };
};

// Une ligne de la vue v_analyse_joueurs → la même forme que ce que rend analyserJoueur
// (winRate, formePct, A.avgReel…, dangerScore…). `drix` peut être forcé (celui de la liste).
export const analyseDepuisVue = (row, drix = null) => {
  const num = (v) => (v == null || v === "" || isNaN(Number(v)) ? null : Number(v));
  const winRate = num(row.win_rate) ?? 0;
  const formePct = num(row.forme_pct) ?? 0;
  const A = { avgReel: num(row.avg_reel), checkoutPct: num(row.checkout_pct), n180: num(row.n180) ?? 0,
              coAttempts: num(row.co_attempts) ?? 0, coWon: num(row.co_won) ?? 0,
              legsWon: num(row.legs_won) ?? 0, legsLost: num(row.legs_lost) ?? 0, totalLegs: (num(row.legs_won) ?? 0) + (num(row.legs_lost) ?? 0),
              // Moyenne sur ses 10 dernières manches DRIX et combien de manches elle couvre :
              // colonnes avg_10m / n_10m, ajoutées par bots_2_moyenne_10_manches.sql. ⚠️ PAS
              // avg_10 / n_10 : celles-là existent depuis octobre avec un autre sens (10 derniers
              // MATCHS) ; les lire mettrait l'ancien chiffre sous « 10 dernières manches » tant
              // que le SQL n'est pas lancé. Sans avg_10m : avg10Dispo faux → la liste retombe
              // sur avgReel, comme avant.
              avg10Dispo: "avg_10m" in row, avg10: num(row.avg_10m),
              n10: Math.min(MANCHES_RECENTES, num(row.n_10m) ?? 0) };
  const d = drix ?? num(row.drix) ?? 1000;
  return { winRate, formePct, moyenneDuels: null, A, nbDuels: num(row.nb_duels) ?? 0, drix: d,
           ...scoreDanger({ winRate, formePct, drix: d, avgReel: A.avgReel, checkoutPct: A.checkoutPct, n180: A.n180 }) };
};

export const analyserJoueur = ({ joueurId, pseudo = "", drix = 1000, stats = null, duels = [] }) => {
  // ⚠️ Arrondis EXACTS, identiques à la vue SQL v_analyse_joueurs (qui calcule en
  // numeric) : on divise en DERNIER, sur des entiers, pour que 57,5 donne bien 58
  // (en flottant, 23/40*100 = 57,4999… → 57, et la liste des bots dirait 58).
  const winRate = stats?.parties > 0 ? Math.round(stats.victoires * 100 / stats.parties) : 0;

  const getScores = (list, id) => list
    .map(d => parseFloat(d.challenger_id === id ? d.score_challenger : d.score_defie))
    .filter(sc => !isNaN(sc) && sc > 0);
  const moyAll = getScores(duels, joueurId);
  // En centièmes entiers, puis arrondi à 1 décimale : même résultat que round(avg, 1) en SQL.
  const moyenneDuels = moyAll.length > 0
    ? (Math.round(moyAll.reduce((a, b) => a + Math.round(b * 100), 0) / (moyAll.length * 10)) / 10).toFixed(1) : null;

  const derniers10 = duels.slice(0, 10);
  const victoires10 = derniers10.filter(d => d.gagnant_id === joueurId).length;
  const formePct = derniers10.length > 0 ? victoires10 / derniers10.length : 0;

  const A = (() => {
    let legsWon=0, legsLost=0, legVol=0, sumMoyW=0, volMoy=0;
    let n180=0, n140=0, n100=0, n26=0, coAttempts=0, coWon=0;
    const legMoys=[]; const finishes=[];
    let firstPlayed=0, firstWon=0, decPlayed=0, decWon=0;
    for (const d of duels) {
      const isChal = d.challenger_id === joueurId;
      const myP = isChal ? (d.challenger_pseudo || pseudo) : (d.defie_pseudo || pseudo);
      const md = d.manches_detail || [];
      md.forEach(m => {
        const isW = m.winner === myP || m.winner === pseudo;
        const vol = (isW ? m.winner_volees : m.loser_volees) || 0;
        const moy = (isW ? m.winner_moy    : m.loser_moy)    || 0;
        if (isW) legsWon++; else legsLost++;
        if (moy>0){ legMoys.push(moy); sumMoyW += Math.round(moy*10000)*Math.max(1,vol); volMoy += Math.max(1,vol); } // en dix-millièmes entiers (exact)
        legVol += vol;
        n180 += (isW?m.winner_180:m.loser_180)||0;
        n140 += (isW?m.winner_140plus:m.loser_140plus)||0;
        n100 += (isW?m.winner_100plus:m.loser_100plus)||0;
        n26  += (isW?m.winner_26:m.loser_26)||0;
        const coAtt = (isW?m.winner_checkout_attempts:m.loser_checkout_attempts)||0; coAttempts += coAtt;
        // Checkout % = manches gagnées AVEC tentative / total tentatives (même population que PageProfilStats).
        if (isW){ if (coAtt>0) coWon++; if ((m.winner_finish||0)>0) finishes.push(m.winner_finish); }
      });
      if (md.length>=1){ firstPlayed++; const f=md[0]; if (f.winner===myP||f.winner===pseudo) firstWon++; }
      if (md.length>=3){ decPlayed++; const last=md[md.length-1]; if (last.winner===myP||last.winner===pseudo) decWon++; }
    }
    const totalLegs = legsWon+legsLost;
    const avgReel = volMoy>0 ? Math.round(sumMoyW/(10000*volMoy)) : (moyenneDuels?Math.round(parseFloat(moyenneDuels)):null);
    const checkoutPct = coAttempts>0 ? Math.round(coWon*100/coAttempts) : null;
    const tonPlus = n180+n140+n100;
    const tonRate = legVol>0 ? Math.round(tonPlus/legVol*100) : null;
    const rate180 = totalLegs>0 ? +(n180/totalLegs).toFixed(2) : 0;
    const mean = legMoys.length ? legMoys.reduce((a,b)=>a+b,0)/legMoys.length : 0;
    const stdev = legMoys.length>1 ? Math.sqrt(legMoys.map(x=>(x-mean)**2).reduce((a,b)=>a+b,0)/legMoys.length) : null;
    const regularite = stdev==null ? null : Math.max(0,Math.min(100,Math.round(100-stdev*4)));
    const dechetRate = legVol>0 ? Math.round(n26/legVol*100) : null;
    const firstLegPct = firstPlayed>=4 ? Math.round(firstWon/firstPlayed*100) : null;
    const deciderPct  = decPlayed>=3  ? Math.round(decWon/decPlayed*100)    : null;
    const bestFinish  = finishes.length ? Math.max(...finishes) : 0;
    // Sa moyenne sur ses 10 dernières manches DRIX (liste des bots) — même pondération,
    // limitée à ces manches-là (moyenneRecente.js, colonnes avg_10m / n_10m de la vue).
    const recente = moyenneDernieresManches({ joueurId, pseudo, duels });
    return { totalLegs, legsWon, legsLost, avgReel, checkoutPct, coAttempts, coWon, n180, tonRate, rate180,
             regularite, stdev, dechetRate, firstLegPct, firstPlayed, firstWon, deciderPct, decPlayed, decWon, bestFinish,
             avg10Dispo: true, avg10: recente.moyenne, n10: recente.nbManches };
  })();

  const { dangerScore, dangerColor, dangerLabel, dangerDriver } =
    scoreDanger({ winRate, formePct, drix, avgReel: A.avgReel, checkoutPct: A.checkoutPct, n180: A.n180 });

  return { winRate, formePct, moyenneDuels, A, dangerScore, dangerColor, dangerLabel, dangerDriver };
};

// Mes chances de le battre, en pourcentage (5 à 95). Formule Elo sur le DRIX,
// corrigée par SA forme du moment. Même calcul que « VOS CHANCES » sur sa fiche.
export const chancesContre = ({ drix, monDrix, formePct = 0.5 }) =>
  Math.round(Math.min(95, Math.max(5, (1 / (1 + Math.pow(10, (drix - monDrix) / 400))) * 100 + (formePct < 0.4 ? 8 : formePct > 0.7 ? -8 : 0))));

// La jauge ronde des profils, partagée. Respecte « réduire les animations ».
const REDUIRE_ANIM = typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
// `compact` : version miniature (liste des bots) — seulement le chiffre, dans la
// couleur de la jauge, sans le « /100 » qui serait illisible à cette taille.
export const CircleGauge = ({ value, max=100, color, size=90, strokeWidth=9, compact=false }) => {
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const fill = Math.min(1, value / max) * circ;
  const off  = circ - fill;
  // Pas d'animation en compact : 150 lignes qui se redessinent à chaque tri, ça clignote.
  const fixe = REDUIRE_ANIM || compact;
  return (
    <svg width={size} height={size} style={{ display:"block" }}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#ffffff10" strokeWidth={strokeWidth}/>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={strokeWidth}
        strokeDasharray={circ} strokeDashoffset={fixe ? off : circ} strokeLinecap="round"
        transform={`rotate(-90 ${size/2} ${size/2})`}
        style={fixe ? undefined : { ["--dp-circ"]: circ, ["--dp-off"]: off, animation:"dpDraw 1.1s ease forwards" }}/>
      {compact ? (
        <text x={size/2} y={size/2+1} textAnchor="middle" dominantBaseline="middle"
          style={{ fill:color, fontWeight:900, fontSize:size*0.32 }}>{value}</text>
      ) : (<>
        <text x={size/2} y={size/2+1} textAnchor="middle" dominantBaseline="middle"
          style={{ fill:"#f1f5f9", fontWeight:900, fontSize:size*0.24 }}>{value}</text>
        <text x={size/2} y={size/2+size*0.22} textAnchor="middle" dominantBaseline="middle"
          style={{ fill:"#94a3b8", fontWeight:400, fontSize:size*0.13 }}>/{max}</text>
      </>)}
    </svg>
  );
};
// Le trait de la jauge qui se dessine. À inclure dans le <style> de tout écran
// qui affiche une CircleGauge.
export const STYLE_JAUGE = "@keyframes dpDraw{from{stroke-dashoffset:var(--dp-circ)}to{stroke-dashoffset:var(--dp-off)}}";

// ── PRÉSENCE CE SOIR ──────────────────────────────────────────────────────────
export const PresenceSection = ({ barSlug, joueur }) => {
  const [presences, setPresences] = useState([]);
  const [maPresence, setMaPresence] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const [p, mp] = await Promise.all([
        dbJ.getPresences(barSlug),
        joueur ? dbJ.getMyPresence(joueur.id, barSlug) : Promise.resolve(null)
      ]);
      setPresences(p||[]); setMaPresence(mp||null); setLoading(false);
    };
    load().catch(() => setLoading(false));
  }, [barSlug, joueur?.id]);

  const togglePresence = async () => {
    if (!joueur) return;
    if (maPresence) {
      await dbJ.deletePresence(maPresence.id);
      setMaPresence(null);
      setPresences(x => x.filter(p => p.id !== maPresence.id));
    } else {
      const r = await dbJ.addPresence({ joueur_id:joueur.id, joueur_pseudo:joueur.pseudo, bar_slug:barSlug, date_jour:todayStr(), heure:Date.now() });
      if (r?.[0]) { setMaPresence(r[0]); setPresences(x => [...x, r[0]]); ajouterXP(joueur.id, 5).catch(()=>{}); } // +5 XP présence
    }
  };

  return (
    <div style={{ background:CJ.card,border:`1px solid ${presences.length>0?CJ.green+"44":CJ.border}`,borderRadius:12,padding:18,marginBottom:16 }}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12,flexWrap:"wrap",gap:8 }}>
        <h3 style={{ fontWeight:700,fontSize:15,color:presences.length>0?CJ.green:CJ.text }}>
          🟢 Ce soir{presences.length>0?` — ${presences.length} joueur${presences.length>1?"s":""}` : ""}
        </h3>
        {joueur
          ? <button onClick={togglePresence} style={{ background:maPresence?"#14532d":"#111",border:`1px solid ${maPresence?CJ.green:CJ.border}`,color:maPresence?CJ.green:CJ.muted,borderRadius:20,padding:"6px 14px",cursor:"pointer",fontSize:12,fontWeight:600 }}>
              {maPresence?"✅ Je serai là":"📍 Je serai là ce soir"}
            </button>
          : <span style={{ color:CJ.muted,fontSize:12 }}>Connectez-vous pour signaler votre présence</span>
        }
      </div>
      {loading ? <SpinnerJ/> : presences.length===0
        ? <p style={{ color:CJ.muted,fontSize:13 }}>Aucun joueur annoncé pour ce soir.</p>
        : <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
            {presences.map(p=>(
              <span key={p.id} style={{ background:CJ.accent+"22",color:CJ.accent,border:`1px solid ${CJ.accent}44`,borderRadius:20,padding:"4px 12px",fontSize:12,fontWeight:600 }}>
                🎯 {p.joueur_pseudo}
              </span>
            ))}
          </div>
      }
    </div>
  );
};

// ── MEMBRES DU BAR ────────────────────────────────────────────────────────────
export const MembresBarSection = ({ barSlug, setPage }) => {
  const [membres, setMembres] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    dbJ.getJoueursByBar(barSlug).then(j=>{setMembres(j||[]);setLoading(false);}).catch(()=>setLoading(false));
  }, [barSlug]);

  if (loading) return null;
  if (membres.length===0) return (
    <div style={{ background:CJ.card,border:`1px solid ${CJ.border}`,borderRadius:12,padding:16,marginBottom:16,textAlign:"center" }}>
      <p style={{ color:CJ.muted,fontSize:13 }}>🏆 Aucun joueur affilié à ce bar pour l'instant.</p>
    </div>
  );

  return (
    <div style={{ background:CJ.card,border:`1px solid ${CJ.border}`,borderRadius:12,padding:18,marginBottom:16 }}>
      <h3 style={{ fontWeight:700,fontSize:15,marginBottom:12,color:CJ.accent }}>
        🏆 Équipe du bar <BadgeJ color={CJ.accent}>{membres.length}</BadgeJ>
      </h3>
      <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
        {membres.map(m=>(
          <div key={m.id} onClick={()=>setPage("profil-joueur-"+m.id)}
            style={{ background:"#111",border:`1px solid ${CJ.border}`,borderRadius:20,padding:"5px 14px",cursor:"pointer",fontSize:13,fontWeight:500,display:"flex",alignItems:"center",gap:6 }}
            onMouseEnter={e=>e.currentTarget.style.borderColor=CJ.accent} onMouseLeave={e=>e.currentTarget.style.borderColor=CJ.border}>
            🎯 {m.pseudo}
          </div>
        ))}
      </div>
    </div>
  );
};

// ── SYSTÈME DRIX ──────────────────────────────────────────────────────────────
export const getDrixTitre = getDrixTitreLocal;
export const getDrixProgression = getProgression;

// ── Formule DRIX asymétrique ───────────────────────────────────────────────────
//
//   EA = P(A gagne) = 1 / (1 + 10^((DRIX_B − DRIX_A) / 400))
//   EB = P(B gagne) = 1 − EA
//   K  = 32 × manches (double à chaque manche supplémentaire)
//
//   Si A gagne :  variationA = +K × EB   (gagne selon la proba de l'adversaire)
//                 variationB = −K × EA   (perd selon sa propre proba de victoire)
//
//   Conséquences :
//   • Battre un favori rapporte beaucoup, lui fait perdre peu
//   • Battre un outsider rapporte peu, lui fait perdre beaucoup
//   • Perdre contre plus fort → perd peu | Perdre contre plus faible → perd beaucoup
//
//   Architecture extensible via options = { K, bonusA, bonusB }
//   pour futurs bonus (finish parfait, moyenne élevée, série de victoires…)

export const getKFactor = () => 32; // réservé — pourra évoluer par niveau

export const calculerDrix = (drixA, drixB, aGagne, options = {}) => {
  const K      = options.K      ?? 32;
  const bonusA = options.bonusA ?? 0;  // futur : bonus finish / moyenne / série
  const bonusB = options.bonusB ?? 0;

  const EA = 1 / (1 + Math.pow(10, (drixB - drixA) / 400)); // P(A gagne)
  const EB = 1 - EA;                                         // P(B gagne)

  // Règle protection favori (uniquement sur le Défi de la Semaine) :
  // si le plus fort perd contre sa cible hebdo, il ne perd que la moitié
  const isDefiSemaine = options.isDefiSemaine ?? false;
  const aEstPlusFort  = drixA >= drixB;

  const perteA = Math.round(K * EA);
  const perteB = Math.round(K * EB);

  const variationA = aGagne
    ? +Math.round(K * EB) + bonusA
    : -(isDefiSemaine && aEstPlusFort ? Math.round(perteA / 2) : perteA) + bonusA;
  const variationB = aGagne
    ? -(isDefiSemaine && !aEstPlusFort ? Math.round(perteB / 2) : perteB) + bonusB
    : +Math.round(K * EA) + bonusB;

  return { variationA, variationB };
};

// Animations du ladder DRIX (injectées une fois via <style> dans PageDrix)
const LADDER_CSS = `
@keyframes dxRise  { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:none; } }
@keyframes dxGlow  { 0%,100% { box-shadow:0 0 18px #fbbf2433; } 50% { box-shadow:0 0 34px #fbbf2466, 0 0 10px #fbbf2433; } }
@keyframes dxPulse { 0%,100% { transform:scale(1); } 50% { transform:scale(1.05); } }
@keyframes dxShine { 0% { transform:translateX(-130%) skewX(-18deg); } 60%,100% { transform:translateX(240%) skewX(-18deg); } }
@keyframes dxFlame { 0%,100% { transform:scale(1) rotate(0deg); } 50% { transform:scale(1.18) rotate(-5deg); } }
@keyframes dxBar   { from { width:0; } }
`;

const dbDrix = {
  updateDrix: (id, drix) => sbJ(`joueurs?id=eq.${id}`, { method:"PATCH", body:JSON.stringify({ drix }), prefer:"return=minimal" }),
  updateXP: (id, xp) => sbJ(`joueurs?id=eq.${id}`, { method:"PATCH", body:JSON.stringify({ xp }), prefer:"return=minimal" }),
  addMouvement: (d) => sbJ("drix_mouvements", { method:"POST", body:JSON.stringify(d) }),
  // pseudo.asc en second : en début de saison tout le monde est à 1000, sans ça
  // le podium et le « #N national » changeaient d'une ouverture à l'autre.
  getClassement: () => sbJ("joueurs?order=drix.desc,pseudo.asc&select=id,pseudo,drix,bar_slug,asso_slug,photo,xp"),
  getClassementBar: (slug) => sbJ(`joueurs?bar_slug=eq.${encodeURIComponent(slug)}&order=drix.desc,pseudo.asc&select=id,pseudo,drix,photo,xp`),
  getClassementAsso: (slug) => sbJ(`joueurs?asso_slug=eq.${encodeURIComponent(slug)}&order=drix.desc,pseudo.asc&select=id,pseudo,drix,photo,xp`),
  getHistorique: (joueur_id) => sbJ(`drix_mouvements?joueur_id=eq.${joueur_id}&order=date.desc&limit=10&select=*`),
  getHallOfFame: () => sbJ("drix_historique?order=saison.desc,classement.asc&select=*"),
};

// ── Saisons DRIX ──────────────────────────────────────────────────────────────
// Une saison va de début septembre à fin août et porte le numéro de l'année où
// elle se termine : septembre 2026 → août 2027 = saison 2027, affichée « 2026-2027 ».
// Exception : la toute première (janvier → septembre 2026) est archivée sous 2026
// et s'affiche « 2026 » tout court. La clôture se fait par SQL (saison_2_cloture.sql).
export const numeroSaison = (d = new Date()) => (d.getMonth() >= 8 ? d.getFullYear() + 1 : d.getFullYear());
export const libelleSaison = (n) => (Number(n) <= 2026 ? String(n) : `${Number(n) - 1}-${n}`);

// ── Bonus de performance (manches + grosses volées + gros finishes) ───────────
// joueursData: [{nom, manchesGagnees, tours:[],...}, ...]  (index 0=challenger, 1=defie)
// manchesDetail: [{winner, winner_finish,...}, ...]
export const calculerBonusPerformance = (joueursData = [], manchesDetail = []) => {
  const BONUS_MANCHE = 5;   // par manche gagnée
  const BONUS_FINISH = 10;  // par finish ≥ 120
  // Bonus par volée selon le palier : 120–139 → 5, 140–179 → 7, 180 → 15
  const bonusVolee = (v) => v >= 180 ? 15 : v >= 140 ? 7 : v >= 120 ? 5 : 0;

  return joueursData.map(j => {
    const manchesGagnees = j.manchesGagnees || 0;
    const bonusManches   = manchesGagnees * BONUS_MANCHE;

    // Grosses volées ≥ 120 (bonus par palier, y compris les finishes)
    const toutes = j.tours || [];
    const grossesVolees = toutes.filter(v => v >= 120);
    const bonusVolees   = toutes.reduce((s, v) => s + bonusVolee(v), 0);

    // Gros finishes ≥ 120 (manches gagnées par ce joueur avec finish ≥ 120)
    const grossesFinishes = manchesDetail.filter(
      m => m.winner === j.nom && (m.winner_finish || 0) >= 120
    );
    const bonusFinish = grossesFinishes.length * BONUS_FINISH;

    const total = bonusManches + bonusVolees + bonusFinish;   // plus de plafond

    return {
      bonusManches,
      bonusVolees,
      bonusFinish,
      nbGrossesVolees: grossesVolees.length,
      nbGrosFinish:    grossesFinishes.length,
      total,
    };
  });
};

// ════ SYSTÈME XP ════════════════════════════════════════════════════════════
// XP = expérience (parallèle au DRIX qui, lui, est l'ELO pur du niveau réel).
// Niveaux CONTINUS 1 → 100. Coût d'XP pour passer du niveau L au niveau L+1 :
//   niv 1→10  : 100,150,…,500   (+50/niv)
//   niv 10→20 : 600,700,…,1500  (+100/niv)
//   niv 20→30 : 1650,…,3000     (+150/niv)
//   niv 30→50 : 3200,…,7000     (+200/niv)
//   niv 50→100: 7500,…,32000    (+500/niv)
export const NIVEAU_MAX = 100;
const coutNiveau = (L) =>
  L <= 9  ? 100  + 50  * (L - 1)  :
  L <= 19 ? 600  + 100 * (L - 10) :
  L <= 29 ? 1650 + 150 * (L - 20) :
  L <= 49 ? 3200 + 200 * (L - 30) :
            7500 + 500 * (L - 50);
// SEUILS_XP[n] = XP cumulé requis pour ATTEINDRE le niveau n (niveau 1 = 0 XP).
export const SEUILS_XP = (() => {
  const s = [0, 0]; // index 0 inutilisé ; s[1] = niveau 1 = 0 XP
  for (let L = 1; L < NIVEAU_MAX; L++) s[L + 1] = s[L] + coutNiveau(L);
  return s;
})();
// Titres conservés, attribués par tranche de niveau (continuité avec l'ancien système).
export const titreNiveau = (n) =>
  n >= 50 ? "Légende" : n >= 20 ? "Vétéran" : n >= 10 ? "Habitué" : n >= 5 ? "Régulier" : "Rookie";

// Niveau (1-100) + titre + progression vers le niveau suivant, à partir d'un total d'XP.
export const getNiveauXP = (xp = 0) => {
  const x = Math.max(0, Math.floor(xp || 0));
  let niveau = 1;
  for (let L = 2; L <= NIVEAU_MAX; L++) { if (x >= SEUILS_XP[L]) niveau = L; else break; }
  const base = SEUILS_XP[niveau];
  const next = niveau < NIVEAU_MAX ? SEUILS_XP[niveau + 1] : null;
  const progres = next != null ? Math.min(100, Math.max(0, Math.round(((x - base) / (next - base)) * 100))) : 100;
  return {
    niveau, titre: titreNiveau(niveau), xp: x,
    palierProchain: next, prochainTitre: next != null ? titreNiveau(niveau + 1) : null,
    restant: next != null ? Math.max(0, next - x) : 0, progres,
  };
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

// Bulle de niveau XP à superposer sur une photo de profil (le conteneur doit être position:relative).
export const NiveauBulle = ({ xp = 0, size = 22, corner = "bottom-right", style = {} }) => {
  const niveau = getNiveauXP(xp).niveau;
  const pos = corner === "top-right" ? { top: -3, right: -3 } : corner === "top-left" ? { top: -3, left: -3 } : { bottom: -3, right: -3 };
  return (
    <div title={`Niveau ${niveau}`} aria-label={`Niveau ${niveau}`} style={{
      position: "absolute", ...pos,
      minWidth: size, height: size, padding: "0 3px", boxSizing: "border-box",
      background: "linear-gradient(135deg,#fbbf24,#f59e0b)", color: "#1a1200",
      border: "2px solid #0f0f0f", borderRadius: 99,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: Math.max(9, Math.round(size * 0.48)), fontWeight: 900, lineHeight: 1,
      boxShadow: "0 1px 5px rgba(0,0,0,.55)", fontVariantNumeric: "tabular-nums",
      zIndex: 3, pointerEvents: "none", ...style,
    }}>{niveau}</div>
  );
};

// Ajoute du XP à un joueur (lecture-écriture ; échelle de l'app, cf. updateBarVues).
export const ajouterXP = async (joueurId, delta, joueurConnu = null) => {
  if (!delta || delta <= 0) return null;
  const j = joueurConnu || await dbJ.getJoueur(joueurId);
  const newXp = (j?.xp || 0) + delta;
  await dbDrix.updateXP(joueurId, newXp).catch(() => {});
  return newXp;
};

// Vérifie si les deux joueurs sont rivaux cette semaine (rivalité hebdo localStorage)
const isRivaliteMatch = (_myId, adversaireId) => {
  try {
    const weekKey = (() => {
      const now = new Date();
      const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
      d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
      const y = d.getUTCFullYear();
      const w = Math.ceil((((d - Date.UTC(y,0,1)) / 86400000) + 1) / 7);
      return `dp_rivalite_${y}-W${String(w).padStart(2,"0")}`;
    })();
    const stored = localStorage.getItem(weekKey);
    if (!stored) return false;
    const data = JSON.parse(stored);
    // rival ou rival2 (pour les joueurs qui jouent 2 fois)
    return data?.rival?.id === adversaireId || data?.rival2?.id === adversaireId;
  } catch { return false; }
};

export const appliquerDrixDuel = async (duel, perfBonus = null) => {
  // Partie amicale → aucune variation DRIX
  if (duel.type === "amical") return null;
  try {
    const [jC, jD] = await Promise.all([dbJ.getJoueur(duel.challenger_id), dbJ.getJoueur(duel.defie_id)]);
    if (!jC || !jD) return null;
    const drixC = jC.drix || 1000;
    const drixD = jD.drix || 1000;
    const challengerGagne = duel.gagnant_id === duel.challenger_id;
    const manches = Math.max(1, duel.manches || 1);
    const K = 32 * manches;

    // ── Rivalité hebdo ? ────────────────────────────────────────────────────────
    // Détection désormais basée sur duel.type === 'rivalite' (champ persistant en base)
    // au lieu d'un check localStorage. Cela garantit qu'un duel n'est traité comme
    // rivalité QUE s'il a explicitement été créé via le bouton 'Défier mon rival'.
    const isRivalite = duel.type === "rivalite";

    // ── Probabilités ELO (utilisées seulement si pas rivalité) ─────────────────
    const EA = 1 / (1 + Math.pow(10, (drixD - drixC) / 400));
    const EB = 1 - EA;

    // Plancher : un gain / une perte ne descend jamais sous 7 DRIX PAR MANCHE.
    const plancher  = 7 * manches;
    const gainBaseC = Math.max(plancher, Math.round(K * EB));
    const gainBaseD = Math.max(plancher, Math.round(K * EA));
    const perteC    = Math.max(plancher, Math.round(K * EA));
    const perteD    = Math.max(plancher, Math.round(K * EB));

    // ── Calcul ELO / Rivalité ────────────────────────────────────────────────────
    // Rivalité hebdo : vainqueur +50 plat, perdant 0 (pas de perte ELO)
    // Match normal  : ELO standard
    let eloC, eloD;
    if (isRivalite) {
      eloC = challengerGagne ? 50 : 0;
      eloD = challengerGagne ? 0  : 50;
    } else {
      eloC = challengerGagne ? gainBaseC : -perteC;
      eloD = challengerGagne ? -perteD   : gainBaseD;
    }

    // Bonus de performance : DÉSACTIVÉ — l'appelant (AppJeux) passe désormais perfBonus=null,
    // donc bonus = 0 → DRIX = ELO pur (victoire/défaite). Code conservé pour réactivation éventuelle.
    const bonusC = perfBonus?.[0]?.total || 0;
    const bonusD = perfBonus?.[1]?.total || 0;

    const variationC = eloC + bonusC;
    const variationD = eloD + bonusD;

    const newDrixC = Math.max(100, drixC + variationC);
    const newDrixD = Math.max(100, drixD + variationD);

    const resultatC = challengerGagne ? "victoire" : "defaite";
    const resultatD = challengerGagne ? "defaite"  : "victoire";
    const tagRival  = isRivalite ? " ⚔️ Rivalité Hebdo" : "";

    await Promise.all([
      dbDrix.updateDrix(jC.id, newDrixC),
      dbDrix.updateDrix(jD.id, newDrixD),
      dbDrix.addMouvement({ joueur_id:jC.id, joueur_pseudo:jC.pseudo, adversaire_pseudo:jD.pseudo+tagRival, variation:variationC, drix_avant:drixC, drix_apres:newDrixC, resultat:resultatC, duel_id:duel.id, date:Date.now() }),
      dbDrix.addMouvement({ joueur_id:jD.id, joueur_pseudo:jD.pseudo, adversaire_pseudo:jC.pseudo+tagRival, variation:variationD, drix_avant:drixD, drix_apres:newDrixD, resultat:resultatD, duel_id:duel.id, date:Date.now() }),
    ]);

    // Retourne le détail pour affichage
    return {
      isRivalite,
      challenger: { eloVariation:eloC, bonus:perfBonus?.[0]||{bonusManches:0,bonusVolees:0,bonusFinish:0,total:0}, participation:0, totalVariation:variationC },
      defie:      { eloVariation:eloD, bonus:perfBonus?.[1]||{bonusManches:0,bonusVolees:0,bonusFinish:0,total:0}, participation:0, totalVariation:variationD },
    };
  } catch(e) { console.error("Erreur DRIX:", e); return null; }
};

// Finalise un duel : DRIX + stats en un seul appel (utilisé par AppJeux)
// Crée la ligne stats_joueurs si absente, sinon update
const upsertStatsRow = async (statsRow, joueurId, isWinner) => {
  if (statsRow) {
    return dbJ.updateStats(statsRow.id, {
      parties:   (statsRow.parties || 0) + 1,
      victoires: isWinner ? (statsRow.victoires || 0) + 1 : (statsRow.victoires || 0),
      defaites:  !isWinner ? (statsRow.defaites || 0) + 1 : (statsRow.defaites || 0),
    });
  }
  // 🆕 Pas de stats → on crée la ligne avec la 1ère partie
  return dbJ.addStats({
    joueur_id: joueurId,
    saison: String(new Date().getFullYear()),
    parties:   1,
    victoires: isWinner ? 1 : 0,
    defaites:  isWinner ? 0 : 1,
  });
};

// Tournois entre potes GAGNÉS par un compte (badge « Boss de la bande »). La table tournois_potes
// n'a PAS de colonne gagnant_id : les 4 lectures qui la demandaient échouaient en silence et le
// badge ne se débloquait jamais. Le vainqueur est celui de la FINALE (tournois_potes_matchs,
// phase « finale » terminée), et son gagnant_id est l'id de l'INSCRIPTION, pas du compte : on
// cherche donc d'abord mes inscriptions (solo ou capitaine par joueur_id, binôme par « membres »).
// `lire` = sb ou sbJ. Renvoie la liste des tournoi_id gagnés (sans doublon).
export const tournoisGagnes = async (lire, compteId) => {
  if (!compteId) return [];
  const filtreMembre = "cs." + encodeURIComponent(`[{"id":"${compteId}"}]`);
  const [parId, parMembre] = await Promise.all([
    lire(`tournois_potes_joueurs?joueur_id=eq.${compteId}&select=id`).catch(() => []),
    lire(`tournois_potes_joueurs?membres=${filtreMembre}&select=id`).catch(() => []),
  ]);
  const ids = [...new Set([...(parId || []), ...(parMembre || [])].map((i) => i.id).filter(Boolean))];
  if (!ids.length) return [];
  const finales = await lire(`tournois_potes_matchs?phase=eq.finale&statut=eq.termine&gagnant_id=in.(${ids.join(",")})&select=tournoi_id`).catch(() => []);
  return [...new Set((finales || []).map((m) => m.tournoi_id))];
};

export const finaliserDuel = async (duel, matchData = null) => {
  // DRIX = ELO pur (perfBonus toujours null désormais).
  const breakdown = await appliquerDrixDuel(duel, null);
  const gagnantId = duel.gagnant_id;
  const [sC, sD] = await Promise.all([dbJ.getStats(duel.challenger_id), dbJ.getStats(duel.defie_id)]);
  await Promise.all([
    upsertStatsRow(sC, duel.challenger_id, gagnantId === duel.challenger_id).catch(()=>{}),
    upsertStatsRow(sD, duel.defie_id,      gagnantId === duel.defie_id).catch(()=>{}),
  ]);
  // ── XP du duel (volées, finishes, moyenne… calculés depuis les données du match) ──
  let xpOnly = null; // pour les amicales : appliquerDrixDuel renvoie null (pas de DRIX),
  //                     mais l'XP est bien crédité → on le renvoie quand même pour l'afficher.
  if (matchData?.joueursData?.length >= 2) {
    try {
      const xps = calculerXP(matchData.joueursData, matchData.manchesDetail || [], duel, matchData.moyennes || []);
      const [jCx, jDx] = await Promise.all([dbJ.getJoueur(duel.challenger_id), dbJ.getJoueur(duel.defie_id)]);
      await Promise.all([
        ajouterXP(duel.challenger_id, xps[0].total, jCx).catch(()=>{}),
        ajouterXP(duel.defie_id,      xps[1].total, jDx).catch(()=>{}),
      ]);
      if (breakdown) { breakdown.challenger.xp = xps[0]; breakdown.defie.xp = xps[1]; }
      else { xpOnly = { challenger: { xp: xps[0] }, defie: { xp: xps[1] } }; }
    } catch(e) { /* XP best-effort : n'empêche jamais la finalisation du duel */ }
  }
  return breakdown || xpOnly;
};

// ── HISTORIQUE DES SAISONS ───────────────────────────────────────────────────
// Le classement FINAL des saisons passées, lu dans l'archive drix_historique
// (remplie par saison_2_cloture.sql à chaque début septembre). Top 10, national
// ou par asso. Les photos viennent du classement vivant : l'archive ne les copie
// pas (elles pèsent lourd, et un joueur peut en changer).
const HistoriqueSaison = ({ archives = [], classement = [], joueur, associations = [], setPage, loading = false }) => {
  const saisons = useMemo(() => [...new Set(archives.map(h => Number(h.saison)))].filter(Number.isFinite).sort((a, b) => b - a), [archives]);
  const [saisonVoulue, setSaisonVoulue] = useState(null);
  const saison = saisonVoulue ?? saisons[0] ?? null;
  const [filtre, setFiltre] = useState("national"); // le classement final est d'abord national ; « Asso » à un tap
  const [assoVoulue, setAssoVoulue] = useState(joueur?.asso_slug || "");
  const lignes = useMemo(() => archives.filter(h => Number(h.saison) === saison).sort((a, b) => (a.classement || 0) - (b.classement || 0)), [archives, saison]);
  // Les assos présentes dans cette saison archivée, avec leur nom et leur effectif
  const assos = useMemo(() => {
    const m = new Map();
    for (const h of lignes) if (h.asso_slug) m.set(h.asso_slug, (m.get(h.asso_slug) || 0) + 1);
    return [...m.entries()].map(([slug, nb]) => ({ slug, nb, nom: associations.find(a => a.slug === slug)?.nom || slug })).sort((a, b) => b.nb - a.nb);
  }, [lignes, associations]);
  const asso = assos.some(a => a.slug === assoVoulue) ? assoVoulue : (assos[0]?.slug || "");
  const photos = useMemo(() => { const m = {}; for (const j of classement) m[j.id] = j.photo || null; return m; }, [classement]);
  const visibles = useMemo(() => (filtre === "asso" ? lignes.filter(h => h.asso_slug === asso) : lignes), [lignes, filtre, asso]);
  const top = visibles.slice(0, 10);
  const maLigne = joueur ? visibles.find(h => h.joueur_id === joueur.id) : null;
  const monRang = maLigne ? visibles.indexOf(maLigne) + 1 : null;
  const nomAsso = (slug) => associations.find(a => a.slug === slug)?.nom || slug || "";

  if (loading && !archives.length) return <SpinnerJ/>;
  if (!saisons.length) return (
    <div style={{ background:CJ.card, border:`1px solid ${CJ.border}`, borderRadius:14, padding:"28px 16px", textAlign:"center", marginBottom:12 }}>
      <History size={30} color={CJ.muted} style={{ margin:"0 auto 10px", display:"block" }}/>
      <div style={{ fontWeight:800, color:CJ.text, fontSize:14 }}>Pas encore de saison archivée</div>
      <div style={{ color:CJ.muted, fontSize:12, marginTop:5, lineHeight:1.5 }}>Le classement final de chaque saison apparaîtra ici, dès la première clôture (début septembre).</div>
    </div>
  );

  const chip = (actif, couleur) => ({ padding:"7px 12px", borderRadius:999, cursor:"pointer", fontSize:12, fontWeight:800, transition:"background .15s, color .15s",
    border:`1px solid ${actif ? couleur : CJ.border}`, background: actif ? `${couleur}22` : "#1a1a1a", color: actif ? couleur : CJ.muted });
  return (
    <div style={{ background:CJ.card, border:"1px solid #a78bfa33", borderRadius:14, padding:16, marginBottom:12 }}>
      <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:12, flexWrap:"wrap" }}>
        <History size={16} color="#a78bfa"/>
        <span style={{ fontWeight:900, fontSize:13, color:"#a78bfa", letterSpacing:.5 }}>SAISON {libelleSaison(saison)} · CLASSEMENT FINAL</span>
        {saisons.length > 1 && (
          <select value={saison} onChange={(e) => setSaisonVoulue(Number(e.target.value))} aria-label="Choisir la saison"
            style={{ marginLeft:"auto", background:"#1a1a1a", border:`1px solid ${CJ.border}`, borderRadius:8, padding:"6px 8px", color:CJ.text, fontSize:12, fontWeight:700 }}>
            {saisons.map(s => <option key={s} value={s}>{libelleSaison(s)}</option>)}
          </select>
        )}
      </div>
      {/* National / Asso */}
      <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:12, flexWrap:"wrap" }}>
        <button onClick={() => setFiltre("national")} aria-pressed={filtre === "national"} style={chip(filtre === "national", "#a78bfa")}>National</button>
        {assos.length > 0 && <button onClick={() => setFiltre("asso")} aria-pressed={filtre === "asso"} style={chip(filtre === "asso", CJ.accent)}>Asso</button>}
        {filtre === "asso" && assos.length > 1 && (
          <select value={asso} onChange={(e) => setAssoVoulue(e.target.value)} aria-label="Choisir l'association"
            style={{ flex:1, minWidth:120, background:"#1a1a1a", border:`1px solid ${CJ.accent}66`, borderRadius:8, padding:"6px 8px", color:CJ.text, fontSize:12, fontWeight:700 }}>
            {assos.map(a => <option key={a.slug} value={a.slug}>{a.nom} ({a.nb})</option>)}
          </select>
        )}
        {filtre === "asso" && assos.length === 1 && <span style={{ fontSize:12, color:CJ.muted, fontWeight:700 }}>{assos[0].nom}</span>}
      </div>
      <div style={{ fontSize:10, fontWeight:800, color:CJ.muted, letterSpacing:1, marginBottom:8 }}>
        TOP {Math.min(10, top.length)} {filtre === "asso" ? nomAsso(asso).toUpperCase() : "NATIONAL"} · {visibles.length} CLASSÉS
      </div>
      {top.map((h, i) => {
        const rang = i + 1;
        const isMe = joueur && h.joueur_id === joueur.id;
        const medal = rang === 1 ? "#fbbf24" : rang === 2 ? "#cbd5e1" : rang === 3 ? "#d97706" : null;
        const photo = photos[h.joueur_id];
        const sousTitre = [
          filtre === "national" && h.asso_slug ? nomAsso(h.asso_slug) : null,
          h.parties != null ? `${h.parties} match${h.parties > 1 ? "s" : ""}` : null,
          h.victoires != null ? `${h.victoires} V` : null,
        ].filter(Boolean).join(" · ");
        return (
          <div key={h.id || h.joueur_id} onClick={() => h.joueur_id && setPage("profil-joueur-" + h.joueur_id)}
            style={{ display:"flex", alignItems:"center", gap:10, padding:"9px 10px", marginBottom:6, borderRadius:12, cursor:"pointer",
              background: isMe ? "#a78bfa14" : "#0f0f0f", border:`1px solid ${isMe ? "#a78bfa88" : medal ? medal + "55" : CJ.border}` }}>
            <div style={{ width:28, textAlign:"center", fontWeight:900, fontSize: medal ? 18 : 13, color: medal || CJ.muted, flexShrink:0 }}>
              {rang === 1 ? "🥇" : rang === 2 ? "🥈" : rang === 3 ? "🥉" : rang}
            </div>
            {photo
              ? <img src={photo} alt="" style={{ width:36, height:36, borderRadius:"50%", objectFit:"cover", flexShrink:0 }}/>
              : <div style={{ width:36, height:36, borderRadius:"50%", background:"#a78bfa22", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}><Target size={16} color="#a78bfa"/></div>}
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontWeight:800, fontSize:14, color:CJ.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{h.joueur_pseudo}{isMe ? " (toi)" : ""}</div>
              {sousTitre && <div style={{ fontSize:11, color:CJ.muted, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{sousTitre}</div>}
            </div>
            <div style={{ fontWeight:900, fontSize:15, color:"#a78bfa", flexShrink:0 }}>{h.score_final} <span style={{ fontSize:10, color:CJ.muted }}>DRIX</span></div>
          </div>
        );
      })}
      {maLigne && monRang > 10 && (
        <div style={{ marginTop:8, padding:"9px 12px", borderRadius:12, background:"#a78bfa14", border:"1px solid #a78bfa55", display:"flex", justifyContent:"space-between", alignItems:"center", fontSize:13 }}>
          <span style={{ fontWeight:800, color:CJ.text }}>Toi : {monRang}{monRang === 1 ? "er" : "e"} sur {visibles.length}</span>
          <span style={{ fontWeight:900, color:"#a78bfa" }}>{maLigne.score_final} DRIX</span>
        </div>
      )}
      {!top.length && <p style={{ color:CJ.muted, fontSize:12, textAlign:"center", margin:"10px 0 0" }}>Aucun joueur classé pour ce filtre.</p>}
    </div>
  );
};

// ── PAGE CLASSEMENT DRIX ──────────────────────────────────────────────────────
export const PageDrix = ({ setPage, bars=[], associations=[], joueur, setJoueurId }) => {
  const [classement, setClassement]   = useState([]);
  const [hallOfFame, setHallOfFame]   = useState([]);
  const [mouvements, setMouvements]   = useState([]);
  const [amis, setAmis]               = useState([]);
  const [monHistorique, setMonHistorique] = useState([]);
  const [loading, setLoading]         = useState(true);
  const [filtre, setFiltre]           = useEtatEcran("drix", "filtre", joueur?.asso_slug ? "asso" : "national"); // défaut : mon asso (repli national si aucune asso)
  const [view, setView]               = useEtatEcran("drix", "vue", "classement"); // classement|evolution
  const [showVoisinage, setShowVoisinage] = useEtatEcran("drix", "voisinage", false);
  const [showNonClasses, setShowNonClasses] = useEtatEcran("drix", "nonClasses", false);
  // Cartes déroulantes (MON CLASSEMENT / CIBLES / FILTRES) — fermées par défaut, état mémorisé entre les visites
  const [cardsOpen, setCardsOpen] = useState(() => {
    try { return { mon:false, cibles:false, filtres:false, ...JSON.parse(localStorage.getItem("drix_cards_open_v2") || "{}") }; }
    catch { return { mon:false, cibles:false, filtres:false }; }
  });
  useEffect(() => { try { localStorage.setItem("drix_cards_open_v2", JSON.stringify(cardsOpen)); } catch { /* ignore */ } }, [cardsOpen]);
  const toggleCard = (k) => setCardsOpen(o => ({ ...o, [k]: !o[k] }));
  const saisonActuelle = libelleSaison(numeroSaison()); // « 2026-2027 »

  useEffect(() => {
    // Début de la saison en cours = la dernière remise à 1000 (ligne « saison »).
    const debutSaison = sbJ("drix_mouvements?resultat=eq.saison&order=date.desc&limit=1&select=date")
      .then(deb => Number(deb?.[0]?.date) || 0).catch(() => 0);
    Promise.all([
      dbDrix.getClassement(),
      // On charge aussi les annulations : sans elles, un match contesté continuait
      // d'alimenter « DRIX cette semaine », le compteur de matchs et les séries,
      // alors que les DRIX, eux, avaient bien été rendus.
      // ⚠️ Seulement la saison en cours, page par page : le serveur coupe à 1000 lignes, et
      // avant on lisait toute la table → les 2 premières semaines de septembre manquaient
      // (5 joueurs « non classés », compteurs de matchs trop bas).
      debutSaison.then(debut => sbToutesJ(`drix_mouvements?resultat=in.(victoire,defaite,annule)${debut ? `&date=gte.${debut}` : ""}&order=date.desc,id.desc&select=id,joueur_id,joueur_pseudo,variation,resultat,date,duel_id`)).catch(() => []),
      dbDrix.getHallOfFame().catch(() => []),
      debutSaison,
    ]).then(([c, mvts, hof, debut]) => {
      // Matchs, séries, « DRIX cette semaine », palmarès vivant : seulement la saison
      // en cours. Sans ça, le lendemain de la clôture, on affichait 127 matchs et une
      // série de 5 victoires à un joueur qui repartait de 1000.
      setClassement(c || []);
      setMouvements((mvts || []).filter(mv => !debut || (mv.date || 0) >= debut));
      setHallOfFame(hof || []);
      setLoading(false);
    }).catch(() => setLoading(false));
    if (joueur?.id) {
      sbJ(`amis?or=(joueur_id.eq.${joueur.id},ami_id.eq.${joueur.id})&statut=eq.accepte&select=joueur_id,ami_id`).catch(() => []).then(a => setAmis(a || []));
      dbDrix.getHistorique(joueur.id).then(h => setMonHistorique(h || [])).catch(() => {});
    }
  }, [joueur?.id]);

  // ── Stats par joueur depuis l'historique complet (mouvements triés date desc) ──
  // "DRIX cette semaine" = tous les mouvements (duels + chrono + entraînement + admin).
  // "matchs" & "séries" = uniquement les vrais duels (duel_id non nul) — les manches
  // ne créent jamais de ligne, et chrono/entraînement/admin n'ont pas de duel_id.
  // Duels annulés (contestation joueur ou rollback admin). Ils disparaissent
  // COMPLÈTEMENT des statistiques : on écarte à la fois leur ligne victoire/défaite
  // et leur ligne d'annulation. Se contenter de les additionner donnerait bien 0 sur
  // les DRIX, mais le match resterait compté dans « matchs » et casserait la série.
  // ⚠️ Partagé avec le palmarès (liveHof) : sans ça, « Plus gros gain » couronnait le
  // REMBOURSEMENT du perdant d'un match qui n'existe plus.
  const duelsAnnules = useMemo(() => new Set(
    mouvements.filter(mv => mv.resultat === "annule" && mv.duel_id != null).map(mv => mv.duel_id)
  ), [mouvements]);

  const statsMap = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const m = {};
    for (const mv of mouvements) {
      if (mv.duel_id != null && duelsAnnules.has(mv.duel_id)) continue;
      const id = mv.joueur_id;
      if (!m[id]) m[id] = { matches:0, wins:0, losses:0, streak:0, streakType:null, weeklyVar:0, lastDate:0, _done:false };
      const s = m[id];
      if (mv.date > weekAgo) s.weeklyVar += (mv.variation || 0);
      if (mv.date > s.lastDate) s.lastDate = mv.date;
      if (mv.duel_id == null) continue;                 // ⬅️ on ignore tout ce qui n'est pas un duel
      s.matches++;
      if (mv.resultat === "victoire") s.wins++; else if (mv.resultat === "defaite") s.losses++;
      if (!s._done) {                                   // streak = série de duels en cours (depuis le + récent)
        if (s.streakType === null) { s.streakType = mv.resultat; s.streak = 1; }
        else if (mv.resultat === s.streakType) { s.streak++; }
        else { s._done = true; }
      }
    }
    return m;
  }, [mouvements, duelsAnnules]);

  const variationMap = useMemo(() => {
    const m = {};
    Object.entries(statsMap).forEach(([id, s]) => { m[id] = s.weeklyVar; });
    return m;
  }, [statsMap]);

  const joueursClassesIds = useMemo(() => new Set(Object.keys(statsMap)), [statsMap]);

  // Rang de la semaine dernière (drix - variation hebdo) → flèches de mouvement
  const { prevRankMap, rankDeltaMap } = useMemo(() => {
    const prev = classement.map(j => ({ id:j.id, d:(j.drix||1000) - (variationMap[j.id]||0) }));
    prev.sort((a,b) => b.d - a.d);
    const pr = {}; prev.forEach((p,i) => { pr[p.id] = i+1; });
    const delta = {};
    classement.forEach((j,i) => { delta[j.id] = (pr[j.id]||(i+1)) - (i+1); }); // >0 = a grimpé
    return { prevRankMap:pr, rankDeltaMap:delta };
  }, [classement, variationMap]);

  const amisIds = useMemo(() => {
    if (!joueur) return new Set();
    return new Set((amis || []).map(a => a.joueur_id === joueur.id ? a.ami_id : a.joueur_id));
  }, [amis, joueur]);

  const monRangGlobal = useMemo(() => {
    if (!joueur) return null;
    const idx = classement.findIndex(j => j.id === joueur.id);
    return idx >= 0 ? idx + 1 : null;
  }, [classement, joueur]);

  const classementFiltre = useMemo(() => {
    if (filtre === "amis") {
      const ids = new Set([joueur?.id, ...amisIds].filter(Boolean));
      return classement.filter(j => ids.has(j.id));
    }
    if (filtre === "bar"  && joueur?.bar_slug)  return classement.filter(j => j.bar_slug  === joueur.bar_slug);
    if (filtre === "asso" && joueur?.asso_slug) return classement.filter(j => j.asso_slug === joueur.asso_slug);
    if (filtre === "feu") {                              // 🔥 momentum : meilleure progression hebdo
      return [...classement].filter(j => (variationMap[j.id]||0) > 0)
        .sort((a,b) => (variationMap[b.id]||0) - (variationMap[a.id]||0));
    }
    if (filtre === "chasseurs") {                        // ⚔ joueurs derrière moi qui montent
      if (!monRangGlobal) return [];
      return classement.slice(monRangGlobal).filter(j => {
        const s = statsMap[j.id];
        return (variationMap[j.id]||0) > 0 || (s && s.streakType === "victoire" && s.streak >= 2);
      }).slice(0, 12);
    }
    return classement;
  }, [classement, filtre, joueur, amisIds, variationMap, statsMap, monRangGlobal]);

  const moi        = joueur ? classement.find(j => j.id === joueur.id) : null;
  const monDrix    = moi?.drix || joueur?.drix || 1000;
  const monRangInfo = getDrixTitreLocal(monDrix);
  const progression = getProgression(monDrix);
  const monStats   = (joueur && statsMap[joueur.id]) || { matches:0, wins:0, losses:0, streak:0, streakType:null, weeklyVar:0 };
  const monDelta   = joueur ? (rankDeltaMap[joueur.id] || 0) : 0;

  const joueurAvant = monRangGlobal && monRangGlobal > 1 ? classement[monRangGlobal - 2] : null;
  const joueurApres = monRangGlobal ? classement[monRangGlobal] : null;

  const voisinage = useMemo(() => {
    if (!monRangGlobal) return [];
    const start = Math.max(0, monRangGlobal - 4);
    const end   = Math.min(classement.length, monRangGlobal + 3);
    return classement.slice(start, end);
  }, [classement, monRangGlobal]);

  // Projection fin de semaine : rang si chacun garde son rythme hebdo actuel
  const monRangProjete = useMemo(() => {
    if (!joueur) return null;
    const proj = classement.map(j => ({ id:j.id, d:(j.drix||1000) + (variationMap[j.id]||0) }));
    proj.sort((a,b) => b.d - a.d);
    const idx = proj.findIndex(p => p.id === joueur.id);
    return idx >= 0 ? idx + 1 : null;
  }, [classement, joueur, variationMap]);

  // Podium top 3 (classement national)
  // Les 3 premiers parmi ceux qui ont joué cette saison : en début de saison,
  // trois joueurs à 1000 DRIX ne font pas un podium.
  const podium = useMemo(() => classement.filter(j => joueursClassesIds.has(j.id)).slice(0, 3), [classement, joueursClassesIds]);

  // Palmarès vivant — saison en cours (leader / progression / série / gain / activité)
  const liveHof = useMemo(() => {
    if (classement.length === 0) return null;
    const byId = Object.fromEntries(classement.map(j => [j.id, j]));
    const leader = classement[0];
    let bestProg = null, bestStreak = null, bestGain = null, mostActive = null;
    Object.entries(variationMap).forEach(([id, v]) => {
      if (v > 0 && byId[id] && (!bestProg || v > bestProg.v)) bestProg = { j:byId[id], v };
    });
    Object.entries(statsMap).forEach(([id, s]) => {
      if (s.streakType === "victoire" && s.streak >= 2 && byId[id] && (!bestStreak || s.streak > bestStreak.v)) bestStreak = { j:byId[id], v:s.streak };
      if (byId[id] && (!mostActive || s.matches > mostActive.v)) mostActive = { j:byId[id], v:s.matches };
    });
    for (const mv of mouvements) {
      if (mv.duel_id == null) continue;               // "sur un match" → duels uniquement
      if (duelsAnnules.has(mv.duel_id)) continue;      // match annulé → ni le gain, ni son remboursement
      if ((mv.variation||0) > 0 && (!bestGain || mv.variation > bestGain.v)) bestGain = { j:byId[mv.joueur_id], pseudo:mv.joueur_pseudo, v:mv.variation };
    }
    return { leader, bestProg, bestStreak, bestGain, mostActive };
  }, [classement, variationMap, statsMap, mouvements, duelsAnnules]);

  // ── Sous-composants ladder ──────────────────────────────────────────────────
  // Identité de ligue forte (icône + nom coloré du rang)
  const LeagueBadge = ({ drix, compact=false }) => {
    const r = getDrixTitreLocal(drix || 1000);
    const RI = r.icon;
    return (
      <span style={{ display:"inline-flex", alignItems:"center", gap:5, background:`${r.color}1c`, border:`1px solid ${r.color}55`, borderRadius:20, padding:compact?"2px 8px":"4px 11px", whiteSpace:"nowrap" }}>
        <RI size={compact?11:13} color={r.color} strokeWidth={2.4}/>
        <span style={{ fontWeight:800, fontSize:compact?9:11, color:r.color, letterSpacing:.5, textTransform:"uppercase" }}>{r.titre}</span>
      </span>
    );
  };

  // Série en cours : 🔥 victoires (orange) / ❄ défaites (bleu)
  const StreakBadge = ({ stats, compact=false }) => {
    if (!stats || !stats.streak || stats.streak < 2 || !stats.streakType) return null;
    const win = stats.streakType === "victoire";
    const color = win ? "#f97316" : "#38bdf8";
    const Ic = win ? Flame : Snowflake;
    return (
      <span style={{ display:"inline-flex", alignItems:"center", gap:3, background:`${color}1f`, border:`1px solid ${color}55`, borderRadius:20, padding:compact?"1px 7px":"2px 9px", whiteSpace:"nowrap" }}>
        <Ic size={compact?11:13} color={color} strokeWidth={2.4} style={win?{ animation:"dxFlame 1.4s ease-in-out infinite" }:undefined}/>
        <span style={{ fontWeight:900, fontSize:compact?10:12, color }}>{stats.streak}</span>
      </span>
    );
  };

  // Mouvement de rang depuis la semaine dernière : ⬆+3 / ⬇-2 / ➡0
  const MovementArrow = ({ delta, compact=false }) => {
    if (delta > 0) return <span style={{ display:"inline-flex", alignItems:"center", gap:1, color:CJ.green, fontWeight:800, fontSize:compact?10:11 }}><ArrowUp size={compact?11:12} strokeWidth={3}/>{delta}</span>;
    if (delta < 0) return <span style={{ display:"inline-flex", alignItems:"center", gap:1, color:CJ.red,   fontWeight:800, fontSize:compact?10:11 }}><ArrowDown size={compact?11:12} strokeWidth={3}/>{Math.abs(delta)}</span>;
    return <span style={{ display:"inline-flex", alignItems:"center", color:CJ.muted, fontWeight:800, fontSize:compact?10:11 }}><Minus size={compact?11:12} strokeWidth={3}/></span>;
  };

  // Badge de performance à côté du pseudo (1 max, priorité décroissante)
  const PerfBadge = ({ j, rang }) => {
    const s  = statsMap[j.id];
    const wk = variationMap[j.id] || 0;
    let label = null, color = CJ.muted, Ic = null;
    if (rang === 1)                                          { label="LEADER";     color="#fbbf24"; Ic=Crown; }
    else if (s && s.streakType==="victoire" && s.streak>=3)  { label="EN SÉRIE";   color="#f97316"; Ic=Flame; }
    else if (wk >= 30)                                       { label="EN FEU";     color="#f97316"; Ic=TrendingUp; }
    else if (s && s.matches>=10 && s.wins/s.matches>=0.6)    { label="REDOUTABLE"; color="#a78bfa"; Ic=Swords; }
    if (!label) return null;
    return (
      <span style={{ display:"inline-flex", alignItems:"center", gap:3, background:`${color}1f`, border:`1px solid ${color}55`, borderRadius:6, padding:"1px 6px", whiteSpace:"nowrap", flexShrink:0 }}>
        {Ic && <Ic size={9} color={color} strokeWidth={2.6}/>}
        <span style={{ fontWeight:900, fontSize:8.5, color, letterSpacing:.4 }}>{label}</span>
      </span>
    );
  };

  // Mini progress bar inside player card
  const MiniBar = ({ drix, color }) => {
    const { pct } = getProgression(drix || 1000);
    return (
      <div style={{ height:3, background:"#2a2a2a", borderRadius:2, marginTop:5, overflow:"hidden" }}>
        <div style={{ height:"100%", width:`${pct}%`, background:color, borderRadius:2 }}/>
      </div>
    );
  };

  // Small neighbor card
  const NeighborCard = ({ j, label, rangOffset, ecartPositif }) => {
    if (!j) return <div style={{ flex:1 }}/>;
    const { color } = getDrixTitreLocal(j.drix || 1000);
    const ecart = Math.abs((j.drix || 1000) - monDrix);
    return (
      <div style={{ flex:1, background:"#0f0f0f", border:`1px solid ${CJ.border}`, borderRadius:10, padding:"10px 10px" }}>
        <div style={{ fontSize:10, color:CJ.muted, fontWeight:800, marginBottom:6, letterSpacing:1 }}>{label}</div>
        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
          <div style={{ width:30, height:30, borderRadius:"50%", background:`${color}22`, border:`1.5px solid ${color}44`, display:"flex", alignItems:"center", justifyContent:"center", overflow:"hidden", flexShrink:0 }}>
            {j.photo ? <img src={j.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <RankIcon drix={j.drix||1000} size={14}/>}
          </div>
          <div style={{ minWidth:0 }}>
            <div style={{ fontWeight:700, fontSize:12, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{j.pseudo}</div>
            <div style={{ fontSize:11, color:CJ.muted }}>#{(monRangGlobal||0)+rangOffset} · {j.drix||1000} DRIX</div>
            <div style={{ fontSize:11, fontWeight:700, color: ecartPositif ? CJ.red : CJ.green }}>Écart : {ecart} DRIX</div>
          </div>
        </div>
      </div>
    );
  };

  // Evolution chart (SVG line chart)
  const EvolutionChart = () => {
    if (monHistorique.length === 0) return <p style={{ color:CJ.muted, fontSize:13, textAlign:"center", padding:30 }}>Aucun historique disponible.</p>;
    const pts = [...monHistorique].reverse();
    const vals = pts.map(p => p.drix_apres || 1000);
    const minV = Math.min(...vals) - 30;
    const maxV = Math.max(...vals) + 30;
    const W = 320, H = 100;
    const x = (i) => (i / (pts.length - 1 || 1)) * W;
    const y = (v) => H - ((v - minV) / (maxV - minV || 1)) * H;
    const polyline = pts.map((p, i) => `${x(i)},${y(vals[i])}`).join(" ");
    const area = `M${x(0)},${H} ` + pts.map((p, i) => `L${x(i)},${y(vals[i])}`).join(" ") + ` L${x(pts.length-1)},${H} Z`;
    return (
      <div>
        <div style={{ fontSize:13, fontWeight:700, color:CJ.text, marginBottom:10, display:"flex", alignItems:"center", gap:6 }}><TrendingUp size={15} color={CJ.green}/> Évolution de mes DRIX</div>
        <div style={{ background:"#0f0f0f", border:`1px solid ${CJ.border}`, borderRadius:12, padding:14, marginBottom:14, overflowX:"auto" }}>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width:"100%", height:H }} preserveAspectRatio="none">
            <defs>
              <linearGradient id="drix-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22c55e" stopOpacity="0.4"/>
                <stop offset="100%" stopColor="#22c55e" stopOpacity="0"/>
              </linearGradient>
            </defs>
            <path d={area} fill="url(#drix-grad)"/>
            <polyline points={polyline} fill="none" stroke="#22c55e" strokeWidth="2.5"/>
            {pts.map((p, i) => (
              <circle key={i} cx={x(i)} cy={y(vals[i])} r="4" fill={p.resultat === "saison" ? "#94a3b8" : p.variation > 0 ? "#22c55e" : "#ef4444"} stroke="#0f0f0f" strokeWidth="1.5"/>
            ))}
          </svg>
        </div>
        <div style={{ fontSize:12, fontWeight:700, color:CJ.muted, marginBottom:8 }}>Derniers mouvements</div>
        {monHistorique.slice(0, 8).map((m, i) => {
          const isVictoire = m.resultat === "victoire" || (!m.resultat && m.variation > 0);
          const isDefaite  = m.resultat === "defaite"  || (!m.resultat && m.variation < 0);
          const gainDrix   = m.variation > 0;
          return (
            <div key={i} style={{ display:"flex", alignItems:"center", gap:10, padding:"9px 0", borderBottom:`1px solid ${CJ.border}` }}>
              <div style={{ width:28, height:28, borderRadius:"50%", background:isVictoire ? "#16a34a22" : isDefaite ? "#7f1d1d22" : "#1e293b22", border:`1.5px solid ${isVictoire ? "#22c55e44" : isDefaite ? "#ef444444" : "#33415544"}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:12, flexShrink:0 }}>{isVictoire ? "V" : isDefaite ? "D" : "·"}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:600, fontSize:13 }}>{m.resultat === "saison" ? `${m.adversaire_pseudo} · remise à 1000` : `vs ${m.adversaire_pseudo}`}</div>
                <div style={{ fontSize:11, color:CJ.muted }}>{m.drix_avant} → {m.drix_apres} DRIX</div>
              </div>
              <div>
                <div style={{ fontWeight:800, fontSize:15, color:m.resultat === "saison" ? CJ.muted : gainDrix ? CJ.green : CJ.red, textAlign:"right" }}>{gainDrix ? "+" : ""}{m.variation}</div>
                <div style={{ fontSize:10, color:CJ.muted }}>{new Date(m.date).toLocaleDateString("fr-FR")}</div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div style={{ maxWidth:520, margin:"0 auto", padding:"0 0 100px", background:CJ.bg, minHeight:"100vh" }}>
      <style>{LADDER_CSS}</style>

      {/* ── HEADER ── */}
      <div style={{ background:"linear-gradient(160deg,#0f0f0f 0%,#1a1000 60%,#0f0f0f 100%)", padding:"20px 16px 16px", borderBottom:`1px solid #2a2a2a22` }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:14 }}>
          <Gem size={28} color="#a78bfa"/>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontWeight:900, fontSize:20, color:CJ.text }}>Classement <span style={{ color:"#a78bfa" }}>DRIX</span></div>
            <div style={{ color:CJ.muted, fontSize:12 }}>Saison {saisonActuelle} · Système ELO · Nouvelle saison chaque début septembre</div>
          </div>
          {classement.length > 0 && (
            <div style={{ textAlign:"center", flexShrink:0 }}>
              <div style={{ fontWeight:900, fontSize:18, color:"#a78bfa", lineHeight:1 }}>{joueursClassesIds.size || classement.length}</div>
              <div style={{ fontSize:8, color:CJ.muted, fontWeight:700, letterSpacing:.5 }}>JOUEURS</div>
            </div>
          )}
        </div>
        {/* View toggle */}
        <div style={{ display:"flex", gap:8 }}>
          <button onClick={() => setView("classement")} style={{ flex:1, padding:"10px 2px", borderRadius:10, border:`2px solid ${view==="classement"?CJ.yellow:CJ.border}`, background:view==="classement"?`${CJ.yellow}18`:"transparent", color:view==="classement"?CJ.yellow:CJ.muted, fontWeight:700, fontSize:11.5, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:4, minWidth:0 }}>
            <Trophy size={13}/> HALL OF FAME
          </button>
          <button onClick={() => setView("evolution")} style={{ flex:1, padding:"10px 2px", borderRadius:10, border:`2px solid ${view==="evolution"?CJ.blue:CJ.border}`, background:view==="evolution"?`${CJ.blue}18`:"transparent", color:view==="evolution"?CJ.blue:CJ.muted, fontWeight:700, fontSize:11.5, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:4, minWidth:0 }}>
            <TrendingUp size={13}/> ÉVOLUTION
          </button>
          <button onClick={() => setView("historique")} style={{ flex:1, padding:"10px 2px", borderRadius:10, border:`2px solid ${view==="historique"?"#a78bfa":CJ.border}`, background:view==="historique"?`${"#a78bfa"}18`:"transparent", color:view==="historique"?"#a78bfa":CJ.muted, fontWeight:700, fontSize:11.5, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:4, minWidth:0 }}>
            <History size={13}/> HISTORIQUE
          </button>
        </div>
      </div>

      <div style={{ padding:"14px 12px" }}>

        {/* ── PODIUM TOP 3 ── */}
        {view === "classement" && podium.length >= 3 && (
          <div style={{ background:"linear-gradient(180deg,#1a1407 0%,#141414 100%)", border:`1px solid ${CJ.yellow}33`, borderRadius:18, padding:"18px 12px 16px", marginBottom:12, position:"relative", overflow:"hidden", animation:"dxRise .5s ease both" }}>
            <div style={{ position:"absolute", inset:0, background:"radial-gradient(120% 80% at 50% -20%, #fbbf2418, transparent 60%)", pointerEvents:"none" }}/>
            <div style={{ position:"relative", textAlign:"center", fontSize:10, fontWeight:900, color:CJ.yellow, letterSpacing:2, marginBottom:14, display:"flex", alignItems:"center", justifyContent:"center", gap:6 }}>
              <Crown size={14} color={CJ.yellow}/> TOP 3 NATIONAL
            </div>
            <div style={{ position:"relative", display:"flex", alignItems:"flex-end", justifyContent:"center", gap:8 }}>
              {[podium[1], podium[0], podium[2]].map((j) => {
                const rang  = j === podium[0] ? 1 : j === podium[1] ? 2 : 3;
                const r     = getDrixTitreLocal(j.drix || 1000);
                const wk    = variationMap[j.id] || 0;
                const medal = rang===1?"#fbbf24":rang===2?"#cbd5e1":"#d97706";
                const size  = rang===1?78:60;
                const isMe  = joueur && j.id === joueur.id;
                return (
                  <div key={j.id} onClick={()=>setPage("profil-joueur-"+j.id)} style={{ flex:1, maxWidth:120, textAlign:"center", cursor:"pointer" }}>
                    <div style={{ fontSize:rang===1?22:18, marginBottom:4 }}>{rang===1?"🥇":rang===2?"🥈":"🥉"}</div>
                    <div style={{ position:"relative", width:size, height:size, margin:"0 auto" }}>
                      <div style={{ width:size, height:size, borderRadius:"50%", border:`3px solid ${medal}`, overflow:"hidden", display:"flex", alignItems:"center", justifyContent:"center", background:`${r.color}22`, boxShadow:rang===1?`0 0 22px ${medal}77`:`0 0 12px ${medal}44`, animation:rang===1?"dxGlow 2.4s ease-in-out infinite":undefined }}>
                        {j.photo ? <img src={j.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <RankIcon drix={j.drix||1000} size={rang===1?34:26}/>}
                      </div>
                      <div style={{ position:"absolute", top:-4, right:-4, width:22, height:22, borderRadius:"50%", background:medal, color:"#1a1a1a", fontWeight:900, fontSize:12, display:"flex", alignItems:"center", justifyContent:"center", border:"2px solid #141414" }}>{rang}</div>
                    </div>
                    <div style={{ fontWeight:800, fontSize:rang===1?14:12.5, color:isMe?CJ.yellow:CJ.text, marginTop:7, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{j.pseudo}{isMe?" (moi)":""}</div>
                    <div style={{ fontWeight:900, fontSize:rang===1?20:17, color:r.color, lineHeight:1.1 }}>{j.drix||1000}</div>
                    <div style={{ fontSize:8.5, color:CJ.muted, fontWeight:700, letterSpacing:.5, marginBottom:4 }}>DRIX</div>
                    {wk!==0 && <div style={{ display:"inline-flex", alignItems:"center", gap:2, fontSize:10, fontWeight:800, color:wk>0?CJ.green:CJ.red }}>{wk>0?<TrendingUp size={10}/>:<TrendingDown size={10}/>}{wk>0?"+":""}{wk}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── MON CLASSEMENT ── */}
        {joueur && view !== "historique" && (
          <div style={{ background:CJ.card, border:`1.5px solid ${CJ.yellow}55`, borderRadius:16, padding:16, marginBottom:12, position:"relative", overflow:"hidden", boxShadow:`0 0 24px ${CJ.yellow}18` }}>
            <div style={{ position:"absolute", top:0, left:0, right:0, height:3, background:`linear-gradient(90deg,${CJ.yellow},${CJ.accent},${CJ.yellow})` }}/>
            <div onClick={() => toggleCard("mon")} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom: cardsOpen.mon?14:0, cursor:"pointer" }}>
              <span style={{ display:"inline-flex", alignItems:"center", gap:6, fontSize:10, fontWeight:900, color:CJ.yellow, letterSpacing:2 }}>
                <ChevronDown size={14} style={{ transition:"transform .2s", transform: cardsOpen.mon?"none":"rotate(-90deg)" }}/>
                MON CLASSEMENT
              </span>
              {monRangGlobal && (
                <span style={{ display:"inline-flex", alignItems:"center", gap:5, background:"#0f0f0f", border:`1px solid ${CJ.border}`, borderRadius:20, padding:"3px 9px" }}>
                  <span style={{ fontSize:9, color:CJ.muted, fontWeight:700 }}>vs semaine&nbsp;-1</span>
                  <MovementArrow delta={monDelta}/>
                </span>
              )}
            </div>
            {cardsOpen.mon && (<>

            {/* Rang + Photo + DRIX */}
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <div style={{ textAlign:"center", minWidth:48 }}>
                <div style={{ fontSize:9, color:CJ.muted, fontWeight:700, letterSpacing:1 }}>MON RANG</div>
                <div style={{ fontWeight:900, fontSize:28, color:CJ.text, lineHeight:1.1, marginTop:2 }}>#{monRangGlobal || "—"}</div>
                {monStats.matches === 0 && <div style={{ fontSize:11, fontWeight:700, marginTop:2 }}>provisoire</div>}
              </div>
              <div style={{ flex:1, display:"flex", justifyContent:"center" }}>
                <div style={{ position:"relative" }}>
                  <div style={{ width:72, height:72, borderRadius:"50%", border:`3px solid ${monRangInfo.color}`, overflow:"hidden", display:"flex", alignItems:"center", justifyContent:"center", background:`${monRangInfo.color}22`, fontSize:30, boxShadow:`0 0 18px ${monRangInfo.color}44` }}>
                    {joueur.photo ? <img src={joueur.photo} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/> : <RankIcon drix={monDrix} size={30}/>}
                  </div>
                  <div style={{ position:"absolute", bottom:-7, left:"50%", transform:"translateX(-50%)" }}><LeagueBadge drix={monDrix} compact/></div>
                </div>
              </div>
              <div style={{ textAlign:"center", minWidth:60 }}>
                <div style={{ fontSize:9, color:CJ.muted, fontWeight:700, letterSpacing:1 }}>MES DRIX</div>
                <div style={{ fontWeight:900, fontSize:28, color:CJ.yellow, lineHeight:1.1, marginTop:2 }}>{monDrix}</div>
                <div style={{ fontSize:9, color:monRangInfo.color, fontWeight:700, marginTop:2 }}>{monRangInfo.titre.toUpperCase()}</div>
              </div>
            </div>

            {monStats.matches === 0 && (
              <p style={{ fontSize:13, lineHeight:1.5, textAlign:"center", margin:"18px 0 0" }}>Classement provisoire : joue ton premier match DRIX de la saison pour obtenir ton vrai rang.</p>
            )}

            {/* Stat row : semaine / série / matchs */}
            <div style={{ display:"flex", gap:7, marginTop:16 }}>
              <div style={{ flex:1, background:"#0f0f0f", border:`1px solid ${CJ.border}`, borderRadius:10, padding:"9px 4px", textAlign:"center" }}>
                <div style={{ fontSize:9, color:CJ.muted, fontWeight:700, letterSpacing:.5, marginBottom:3 }}>CETTE SEMAINE</div>
                <div style={{ fontWeight:900, fontSize:16, color: monStats.weeklyVar>0?CJ.green : monStats.weeklyVar<0?CJ.red : CJ.text, display:"flex", alignItems:"center", justifyContent:"center", gap:2 }}>
                  {monStats.weeklyVar>0 && <TrendingUp size={13}/>}{monStats.weeklyVar<0 && <TrendingDown size={13}/>}
                  {monStats.weeklyVar>0?"+":""}{monStats.weeklyVar}
                </div>
              </div>
              <div style={{ flex:1, background:"#0f0f0f", border:`1px solid ${CJ.border}`, borderRadius:10, padding:"9px 4px", textAlign:"center" }}>
                <div style={{ fontSize:9, color:CJ.muted, fontWeight:700, letterSpacing:.5, marginBottom:3 }}>SÉRIE</div>
                {monStats.streak>=2 && monStats.streakType
                  ? <div style={{ fontWeight:900, fontSize:16, color:monStats.streakType==="victoire"?"#f97316":"#38bdf8", display:"flex", alignItems:"center", justifyContent:"center", gap:3 }}>
                      {monStats.streakType==="victoire"?<Flame size={14}/>:<Snowflake size={14}/>}{monStats.streak}
                    </div>
                  : <div style={{ fontWeight:900, fontSize:16, color:CJ.muted }}>—</div>}
              </div>
              <div style={{ flex:1, background:"#0f0f0f", border:`1px solid ${CJ.border}`, borderRadius:10, padding:"9px 4px", textAlign:"center" }}>
                <div style={{ fontSize:9, color:CJ.muted, fontWeight:700, letterSpacing:.5, marginBottom:3 }}>MATCHS</div>
                <div style={{ fontWeight:900, fontSize:16, color:CJ.text }}>{monStats.matches}</div>
              </div>
            </div>

            {/* Objectif immédiat : dépasser le joueur juste devant */}
            {joueurAvant && (() => {
              const ecart = Math.max(0, (joueurAvant.drix||1000) - monDrix);
              const pct   = Math.max(6, Math.min(100, Math.round((monDrix / (joueurAvant.drix||1)) * 100)));
              const vics  = Math.max(1, Math.ceil(ecart / 20));
              return (
                <div style={{ marginTop:14, background:`linear-gradient(135deg,${CJ.accent}14,#0f0f0f)`, border:`1px solid ${CJ.accent}44`, borderRadius:12, padding:"12px 13px" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:6, marginBottom:8 }}>
                    <Target size={14} color={CJ.accent}/>
                    <span style={{ fontSize:10, fontWeight:900, color:CJ.accent, letterSpacing:1 }}>OBJECTIF IMMÉDIAT</span>
                  </div>
                  <div style={{ fontSize:13, color:CJ.text, fontWeight:600, marginBottom:9, lineHeight:1.35 }}>
                    Plus que <span style={{ color:CJ.accent, fontWeight:900 }}>{ecart} DRIX</span> pour dépasser <span style={{ fontWeight:800 }}>{joueurAvant.pseudo}</span> <span style={{ color:CJ.muted, fontWeight:700 }}>(#{monRangGlobal-1})</span>
                  </div>
                  <div style={{ height:8, background:"#2a2a2a", borderRadius:5, overflow:"hidden" }}>
                    <div style={{ height:"100%", width:`${pct}%`, background:`linear-gradient(90deg,${CJ.accent},${CJ.yellow})`, borderRadius:5, animation:"dxBar 1s ease both" }}/>
                  </div>
                  <div style={{ fontSize:10, color:CJ.muted, fontWeight:700, marginTop:6, textAlign:"right" }}>≈ {vics} victoire{vics>1?"s":""} pour le doubler</div>
                </div>
              );
            })()}

            {/* Projection fin de semaine */}
            {monRangProjete && monRangGlobal && (
              <div style={{ marginTop:10, display:"flex", alignItems:"center", gap:8, background:"#0f0f0f", border:`1px solid ${CJ.border}`, borderRadius:10, padding:"9px 12px" }}>
                <TrendingUp size={15} color={monRangProjete < monRangGlobal ? CJ.green : monRangProjete > monRangGlobal ? CJ.red : CJ.muted}/>
                <span style={{ fontSize:12, color:CJ.muted, fontWeight:600 }}>Projection :</span>
                <span style={{ fontSize:13, fontWeight:900, color:monRangProjete < monRangGlobal ? CJ.green : CJ.text }}>#{monRangProjete} estimé</span>
                <span style={{ fontSize:11, color:CJ.muted, marginLeft:"auto" }}>si tu gardes ce rythme</span>
              </div>
            )}

            {/* Progression de rang (jauge animée) */}
            <div style={{ marginTop:14 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:5 }}>
                <span style={{ fontSize:9, fontWeight:800, color:CJ.text, letterSpacing:1 }}>PROGRESSION DE RANG</span>
                {progression.prochain && <span style={{ fontSize:9, color:CJ.yellow, fontWeight:700 }}>{progression.restant} DRIX avant {progression.prochain.titre.toUpperCase()}</span>}
              </div>
              <div style={{ height:10, background:"#2a2a2a", borderRadius:5, overflow:"hidden" }}>
                <div style={{ height:"100%", width:`${progression.pct}%`, background:`linear-gradient(90deg,${monRangInfo.color},${CJ.yellow})`, borderRadius:5, transition:"width .6s", animation:"dxBar 1.1s ease both" }}/>
              </div>
              <div style={{ display:"flex", justifyContent:"space-between", marginTop:4 }}>
                <span style={{ fontSize:10, color:CJ.muted }}>{monDrix} / {progression.prochain ? monRangInfo.max : "MAX"} DRIX</span>
                <span style={{ fontSize:10, fontWeight:800, color:CJ.yellow }}>{progression.pct}%</span>
              </div>
            </div>

            {/* Neighbors */}
            {(joueurAvant || joueurApres) && (
              <div style={{ display:"flex", gap:8, marginTop:14 }}>
                <NeighborCard j={joueurAvant} label="JUSTE DEVANT MOI"  rangOffset={-1} ecartPositif={true}/>
                <NeighborCard j={joueurApres} label="JUSTE DERRIÈRE MOI" rangOffset={1} ecartPositif={false}/>
              </div>
            )}

            {/* Voir voisinage */}
            <button onClick={() => setShowVoisinage(v => !v)} style={{ width:"100%", marginTop:12, padding:"10px 0", background:"transparent", border:`1px solid ${CJ.yellow}44`, borderRadius:10, color:CJ.yellow, fontWeight:700, fontSize:12, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}>
              <Users size={14}/> VOIR MON VOISINAGE <ChevronRight size={14} style={{ transition:"transform .2s", transform:showVoisinage?"rotate(90deg)":"none" }}/>
            </button>

            {showVoisinage && (
              <div style={{ marginTop:12, borderTop:`1px solid ${CJ.border}`, paddingTop:12 }}>
                {voisinage.map(j => {
                  const rang = classement.findIndex(x => x.id === j.id) + 1;
                  const isMe = joueur && j.id === joueur.id;
                  const { emoji, color } = getDrixTitreLocal(j.drix || 1000);
                  return (
                    <div key={j.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 10px", borderRadius:8, marginBottom:4, background:isMe?`${CJ.yellow}15`:"transparent", border:`1px solid ${isMe?CJ.yellow+"44":"transparent"}` }}>
                      <span style={{ width:28, textAlign:"center", fontWeight:800, fontSize:13, color:isMe?CJ.yellow:CJ.muted }}>#{rang}</span>
                      <div style={{ width:32, height:32, borderRadius:"50%", background:`${color}22`, border:`2px solid ${isMe?CJ.yellow:color+"44"}`, display:"flex", alignItems:"center", justifyContent:"center", overflow:"hidden" }}>
                        {j.photo ? <img src={j.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <RankIcon drix={j.drix||1000} size={14}/>}
                      </div>
                      <div style={{ flex:1 }}>
                        <span style={{ fontWeight:700, fontSize:13, color:isMe?CJ.yellow:CJ.text }}>{j.pseudo}{isMe?" (moi)":""}</span>
                      </div>
                      <span style={{ fontWeight:800, fontSize:15, color }}>{j.drix || 1000}</span>
                    </div>
                  );
                })}
              </div>
            )}
            </>)}
          </div>
        )}


        {/* ── FILTRES ── (les filtres du classement vivant : rien à filtrer dans l'historique) */}
        {view !== "historique" && (
        <div style={{ background:CJ.card, border:`1px solid ${CJ.border}`, borderRadius:14, padding:14, marginBottom:14 }}>
          <div onClick={() => toggleCard("filtres")} style={{ display:"flex", alignItems:"center", gap:7, marginBottom: cardsOpen.filtres?10:0, cursor:"pointer" }}>
            <Settings size={15} color={CJ.text}/>
            <span style={{ fontWeight:800, fontSize:13, color:CJ.text, letterSpacing:1 }}>FILTRES</span>
            {!cardsOpen.filtres && (
              <span style={{ marginLeft:8, fontSize:10, fontWeight:800, color:CJ.accent, background:`${CJ.accent}1f`, border:`1px solid ${CJ.accent}55`, borderRadius:20, padding:"2px 8px", letterSpacing:.5 }}>
                {({ national:"National", amis:"Mes amis", bar:"Mon bar", asso:"Mon asso", feu:"En feu", chasseurs:"Chasseurs" })[filtre]}
              </span>
            )}
            <ChevronDown size={15} color={CJ.muted} style={{ marginLeft:"auto", transition:"transform .2s", transform: cardsOpen.filtres?"none":"rotate(-90deg)" }}/>
          </div>
          {cardsOpen.filtres && (<>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:7 }}>
            {[
              { key:"national",  Icon:Globe,     label:"NATIONAL",  color:CJ.yellow },
              { key:"amis",      Icon:Users,     label:"MES AMIS",  color:CJ.blue },
              { key:"bar",       Icon:MapPin,    label:"MON BAR",   color:CJ.accent },
              { key:"asso",      Icon:Building2, label:"MON ASSO",  color:"#a78bfa" },
              { key:"feu",       Icon:Flame,     label:"EN FEU",    color:"#f97316" },
              { key:"chasseurs", Icon:Swords,    label:"CHASSEURS", color:CJ.red },
            ].map(({ key, Icon:FIcon, label, color }) => (
              <button key={key} onClick={() => setFiltre(key)} style={{ background:filtre===key?`${color}22`:"transparent", border:`1.5px solid ${filtre===key?color:CJ.border}`, borderRadius:10, padding:"9px 6px", color:filtre===key?color:CJ.muted, fontWeight:700, fontSize:11, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:5 }}>
                <FIcon size={14} color={filtre===key?color:CJ.muted}/>{label}
              </button>
            ))}
          </div>
          {filtre === "feu"       && <p style={{ color:CJ.muted, fontSize:12, marginTop:8, textAlign:"center", display:"flex", alignItems:"center", justifyContent:"center", gap:5 }}><Flame size={12} color="#f97316"/> Les joueurs avec la meilleure progression cette semaine</p>}
          {filtre === "chasseurs" && <p style={{ color:CJ.muted, fontSize:12, marginTop:8, textAlign:"center", display:"flex", alignItems:"center", justifyContent:"center", gap:5 }}><Swords size={12} color={CJ.red}/> Les joueurs derrière toi qui montent — surveille-les</p>}
          {filtre === "chasseurs" && !monRangGlobal && <p style={{ color:CJ.red, fontSize:12, marginTop:6, textAlign:"center" }}>Joue un match classé pour apparaître au classement.</p>}
          {filtre === "bar"  && !joueur?.bar_slug  && <p style={{ color:CJ.red, fontSize:12, marginTop:8, textAlign:"center" }}>Associe-toi à un bar depuis ton profil.</p>}
          {filtre === "asso" && !joueur?.asso_slug && <p style={{ color:CJ.red, fontSize:12, marginTop:8, textAlign:"center" }}>Rejoins une association depuis ton profil.</p>}
          </>)}
        </div>
        )}

        {/* ── CONTENU PRINCIPAL ── */}
        {view === "historique" ? (
          <HistoriqueSaison archives={hallOfFame} classement={classement} joueur={joueur} associations={associations} setPage={setPage} loading={loading}/>
        ) : view === "evolution" ? (
          <div style={{ background:CJ.card, border:`1px solid ${CJ.border}`, borderRadius:14, padding:16, marginBottom:12 }}>
            {joueur ? <EvolutionChart/> : <p style={{ color:CJ.muted, textAlign:"center", padding:20, fontSize:13 }}>Connecte-toi pour voir ton évolution.</p>}
          </div>
        ) : (
          <div>
            {/* List header */}
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:10, padding:"0 2px" }}>
              <div style={{ fontWeight:800, fontSize:14, color:CJ.text, display:"flex", alignItems:"center", gap:6 }}>
                {filtre==="national" ? <><Globe size={14} color={CJ.yellow}/> Classement National</>
                 : filtre==="amis"  ? <><Users size={14} color={CJ.blue}/> Mes Amis</>
                 : filtre==="bar"   ? <><MapPin size={14} color={CJ.accent}/> Mon Bar</>
                 : filtre==="asso"  ? <><Building2 size={14} color="#a78bfa"/> Mon Association</>
                 : filtre==="feu"   ? <><Flame size={14} color="#f97316"/> En feu cette semaine</>
                 :                    <><Swords size={14} color={CJ.red}/> Chasseurs</>}
              </div>
              <div style={{ fontSize:10, color:CJ.muted }}>{classementFiltre.filter(j=>joueursClassesIds.size===0||joueursClassesIds.has(j.id)).length} classés</div>
            </div>

            {loading ? <SpinnerJ/> : (() => {
              const classes    = classementFiltre.filter(j => joueursClassesIds.size === 0 || joueursClassesIds.has(j.id));
              const nonClasses = classementFiltre.filter(j => joueursClassesIds.size > 0 && !joueursClassesIds.has(j.id));

              const renderJoueur = (j, rang, isMe) => {
                const { titre, color } = getDrixTitreLocal(j.drix || 1000);
                const variation = variationMap[j.id] || 0;
                const delta     = rankDeltaMap[j.id] || 0;
                const prevRang  = prevRankMap[j.id] || rang;
                const s         = statsMap[j.id];
                const medalColors = ["#fbbf24","#c0c0c0","#cd7f32"];
                return (
                  <div key={j.id} onClick={() => setPage("profil-joueur-"+j.id)}
                    style={{ background:isMe?`linear-gradient(135deg,${CJ.yellow}15,${CJ.card})`:(rang<=3?`${color}0a`:CJ.card), border:`1.5px solid ${isMe?CJ.yellow+"77":rang===1?color:rang<=3?color+"44":CJ.border}`, borderRadius:14, padding:"12px 14px", marginBottom:8, cursor:"pointer", boxShadow:isMe?`0 0 22px ${CJ.yellow}22`:rang===1?`0 0 14px ${color}22`:"none" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:11 }}>
                      {/* Rank + mouvement vs semaine -1 */}
                      <div style={{ minWidth:32, textAlign:"center", display:"flex", flexDirection:"column", alignItems:"center", gap:3 }}>
                        {rang <= 3 ? (
                          <div style={{ width:30, height:30, borderRadius:"50%", background:medalColors[rang-1], display:"flex", alignItems:"center", justifyContent:"center", fontSize:16, boxShadow:`0 2px 8px ${medalColors[rang-1]}66` }}>
                            {rang===1?"🥇":rang===2?"🥈":"🥉"}
                          </div>
                        ) : (
                          <span style={{ fontWeight:900, fontSize:14, color:isMe?CJ.yellow:CJ.muted }}>#{rang}</span>
                        )}
                        <span title={`Semaine -1 : #${prevRang}`}><MovementArrow delta={delta} compact/></span>
                      </div>
                      {/* Avatar + rank badge */}
                      <div style={{ position:"relative", flexShrink:0 }}>
                        <div style={{ width:46, height:46, borderRadius:"50%", background:`${color}22`, border:`2px solid ${isMe?CJ.yellow:color+"55"}`, display:"flex", alignItems:"center", justifyContent:"center", overflow:"hidden" }}>
                          {j.photo ? <img src={j.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <RankIcon drix={j.drix||1000} size={20}/>}
                        </div>
                        <NiveauBulle xp={j.xp || 0} size={18} corner="top-right"/>
                        <div style={{ position:"absolute", bottom:-3, right:-4, background:color, borderRadius:"50%", width:17, height:17, display:"flex", alignItems:"center", justifyContent:"center", border:"2px solid #1a1a1a" }}><RankIcon drix={j.drix||1000} size={10} color="#fff"/></div>
                      </div>
                      {/* Name + badges + ligue + progress */}
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ display:"flex", alignItems:"center", gap:5 }}>
                          <span style={{ fontWeight:700, fontSize:14, color:isMe?CJ.yellow:CJ.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                            {j.pseudo}{isMe?" (moi)":""}
                          </span>
                          <PerfBadge j={j} rang={rang}/>
                        </div>
                        <div style={{ display:"flex", alignItems:"center", gap:6, marginTop:2 }}>
                          <span style={{ fontSize:12, color, fontWeight:600, display:"flex", alignItems:"center", gap:4 }}><RankIcon drix={j.drix||1000} size={11}/> {titre}</span>
                          <StreakBadge stats={s} compact/>
                        </div>
                        <MiniBar drix={j.drix||1000} color={color}/>
                      </div>
                      {/* DRIX + variation */}
                      <div style={{ textAlign:"right", flexShrink:0 }}>
                        <div style={{ fontWeight:900, fontSize:20, color, lineHeight:1 }}>{j.drix||1000}</div>
                        <div style={{ fontSize:10, color:CJ.muted, marginBottom:2 }}>DRIX</div>
                        {variation !== 0
                          ? <div style={{ fontSize:11, fontWeight:700, color:variation>0?CJ.green:CJ.red, display:"flex", flexDirection:"column", alignItems:"flex-end" }}>
                              <span style={{ display:"flex", alignItems:"center", gap:2 }}>
                                {variation>0 ? <TrendingUp size={11}/> : <TrendingDown size={11}/>}
                                {variation>0?"+":""}{variation}
                              </span>
                              <span style={{ fontSize:10, color:CJ.muted, fontWeight:400 }}>cette semaine</span>
                            </div>
                          : <div style={{ fontSize:10, color:CJ.muted }}>stable</div>
                        }
                      </div>
                    </div>
                  </div>
                );
              };

              if (classes.length === 0 && nonClasses.length === 0) {
                return (
                  <div style={{ textAlign:"center", padding:"40px 20px", color:CJ.muted, fontSize:13 }}>
                    {filtre === "amis"      ? "Aucun ami dans le classement."
                     : filtre === "feu"      ? "Personne n'est en feu cette semaine — à toi de jouer !"
                     : filtre === "chasseurs"? "Personne ne te talonne. Belle avance ! 🛡"
                     :                         "Aucun joueur trouvé."}
                  </div>
                );
              }

              return (
                <>
                  {classes.map((j, i) => renderJoueur(j, i + 1, joueur && j.id === joueur.id))}

                  {nonClasses.length > 0 && (
                    <div style={{ marginTop:16 }}>
                      <button onClick={() => setShowNonClasses(v => !v)}
                        style={{ width:"100%", background:"#ffffff08", border:`1px solid ${CJ.border}`, borderRadius:12, padding:"12px 16px", color:CJ.muted, fontSize:13, fontWeight:700, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:showNonClasses?8:0, touchAction:"manipulation" }}>
                        <span style={{ display:"flex", alignItems:"center", gap:7 }}>
                          <Users size={14} color={CJ.muted}/>
                          Joueurs non classés
                          <span style={{ background:"#ffffff14", borderRadius:20, padding:"2px 8px", fontSize:11, fontWeight:600 }}>{nonClasses.length}</span>
                        </span>
                        <ChevronDown size={15} style={{ transform: showNonClasses?"rotate(180deg)":"none", transition:"transform 0.2s" }}/>
                      </button>
                      {showNonClasses && nonClasses.map((j) => {
                        const { color } = getDrixTitreLocal(j.drix || 1000);
                        const isMe = joueur && j.id === joueur.id;
                        return (
                          <div key={j.id} onClick={() => setPage("profil-joueur-"+j.id)}
                            style={{ background:CJ.card, border:`1px solid ${CJ.border}`, borderRadius:12, padding:"10px 14px", marginBottom:6, cursor:"pointer", opacity:0.7 }}>
                            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                              <div style={{ width:36, height:36, borderRadius:"50%", background:`${color}22`, border:`1.5px solid ${color}33`, display:"flex", alignItems:"center", justifyContent:"center", overflow:"hidden", flexShrink:0 }}>
                                {j.photo ? <img src={j.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <RankIcon drix={j.drix||1000} size={16}/>}
                              </div>
                              <div style={{ flex:1, minWidth:0 }}>
                                <div style={{ fontWeight:600, fontSize:13, color:isMe?CJ.yellow:CJ.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                                  {j.pseudo}{isMe?" (moi)":""}
                                </div>
                                <div style={{ fontSize:11, color:CJ.muted }}>Aucun match joué</div>
                              </div>
                              <div style={{ textAlign:"right", flexShrink:0 }}>
                                <div style={{ fontWeight:700, fontSize:15, color:CJ.muted }}>{j.drix||1000}</div>
                                <div style={{ fontSize:10, color:CJ.muted }}>DRIX</div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}

            {/* ── PALMARÈS VIVANT (saison en cours) ── */}
            {liveHof && filtre === "national" && (
              <div style={{ background:CJ.card, border:`1px solid ${CJ.yellow}44`, borderRadius:16, padding:16, marginTop:16, position:"relative", overflow:"hidden" }}>
                <div style={{ position:"absolute", top:0, left:0, right:0, height:3, background:`linear-gradient(90deg,${CJ.yellow},${CJ.accent},#a78bfa)` }}/>
                <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:13 }}>
                  <Sparkles size={16} color={CJ.yellow}/>
                  <span style={{ fontWeight:900, fontSize:14, color:CJ.yellow, letterSpacing:.5 }}>PALMARÈS VIVANT</span>
                  <span style={{ fontSize:10, color:CJ.muted, marginLeft:"auto", fontWeight:700 }}>SAISON {saisonActuelle}</span>
                </div>
                {[
                  { Icon:Crown,      color:"#fbbf24", label:"Leader actuel",         pseudo:liveHof.leader?.pseudo,        j:liveHof.leader,        val:`${liveHof.leader?.drix||0} DRIX` },
                  { Icon:TrendingUp, color:CJ.green,  label:"Meilleure progression", pseudo:liveHof.bestProg?.j?.pseudo,   j:liveHof.bestProg?.j,   val:`+${liveHof.bestProg?.v} cette semaine` },
                  { Icon:Flame,      color:"#f97316", label:"Plus longue série",     pseudo:liveHof.bestStreak?.j?.pseudo, j:liveHof.bestStreak?.j, val:`${liveHof.bestStreak?.v} victoires` },
                  { Icon:Zap,        color:"#a78bfa", label:"Plus gros gain",        pseudo:liveHof.bestGain?.pseudo,      j:liveHof.bestGain?.j,   val:`+${liveHof.bestGain?.v} sur un match` },
                  { Icon:Swords,     color:CJ.blue,   label:"Le plus actif",         pseudo:liveHof.mostActive?.j?.pseudo, j:liveHof.mostActive?.j, val:`${liveHof.mostActive?.v} matchs` },
                ].filter(x => x.pseudo).map((x, i, arr) => (
                  <div key={x.label} onClick={() => x.j && setPage("profil-joueur-"+x.j.id)}
                    style={{ display:"flex", alignItems:"center", gap:11, padding:"10px 0", borderBottom:i<arr.length-1?`1px solid ${CJ.border}`:"none", cursor:x.j?"pointer":"default" }}>
                    <div style={{ width:34, height:34, borderRadius:10, background:`${x.color}1f`, border:`1px solid ${x.color}55`, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                      <x.Icon size={16} color={x.color}/>
                    </div>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:10, color:CJ.muted, fontWeight:700, letterSpacing:.4, textTransform:"uppercase" }}>{x.label}</div>
                      <div style={{ fontWeight:800, fontSize:14, color:CJ.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{x.pseudo}</div>
                    </div>
                    <div style={{ fontSize:12, fontWeight:800, color:x.color, flexShrink:0, textAlign:"right" }}>{x.val}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Hall of Fame section (bottom of classement) */}
            {hallOfFame.length > 0 && filtre === "national" && (
              <div style={{ background:CJ.card, border:`1px solid ${CJ.yellow}33`, borderRadius:14, padding:16, marginTop:16 }}>
                <div style={{ fontWeight:800, fontSize:14, color:CJ.yellow, marginBottom:14, display:"flex", alignItems:"center", gap:7 }}><Trophy size={15} color={CJ.yellow}/> Hall of Fame — Saisons passées</div>
                {(() => {
                  const saisons = [...new Set(hallOfFame.map(h=>h.saison))].sort((a,b)=>b-a);
                  return saisons.map(s => (
                    <div key={s} style={{ marginBottom:16 }}>
                      <div style={{ fontWeight:700, fontSize:13, color:CJ.yellow, marginBottom:8 }}>Saison {libelleSaison(s)}</div>
                      {hallOfFame.filter(h=>h.saison===s).slice(0,3).map((h,i)=>(
                        <div key={h.id} style={{ background:"#0f0f0f", border:`1px solid ${i===0?CJ.yellow+"55":CJ.border}`, borderRadius:10, padding:"10px 14px", marginBottom:6, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                            <span style={{ fontSize:18 }}>{i===0?"🥇":i===1?"🥈":"🥉"}</span>
                            <span style={{ fontWeight:700, fontSize:14 }}>{h.joueur_pseudo}</span>
                          </div>
                          <BadgeJ color={CJ.yellow}>{h.score_final} DRIX</BadgeJ>
                        </div>
                      ))}
                    </div>
                  ));
                })()}
              </div>
            )}
          </div>
        )}

        {/* ── SYSTÈME DE RANGS ── */}
        <div style={{ background:CJ.card, border:`1px solid ${CJ.border}`, borderRadius:16, padding:16, marginTop:8 }}>
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:14 }}>
            <Shield size={16} color={CJ.text}/>
            <span style={{ fontWeight:800, fontSize:13, color:CJ.text, letterSpacing:1 }}>SYSTÈME DE RANGS</span>
          </div>
          <div style={{ display:"flex", gap:6, overflowX:"auto", paddingBottom:6 }}>
            {RANGS.map((r) => {
              const isCurrent = joueur && monRangInfo.titre === r.titre;
              const isNext    = joueur && progression.prochain?.titre === r.titre;
              const RIcon     = r.icon;
              const iconColor = isCurrent ? r.color : isNext ? r.color+"dd" : r.color+"66";
              return (
                <div key={r.titre} style={{ textAlign:"center", flexShrink:0, minWidth:76, padding:"12px 6px 10px", borderRadius:12, border:`2px solid ${isCurrent?r.color:isNext?r.color+"55":CJ.border}`, background:isCurrent?`${r.color}20`:isNext?`${r.color}09`:"transparent", transition:"all .2s" }}>
                  <div style={{ display:"flex", justifyContent:"center", marginBottom:7, filter:isCurrent?`drop-shadow(0 0 7px ${r.color}99)`:"none" }}>
                    <RIcon size={26} color={iconColor} strokeWidth={isCurrent?2.5:1.8}/>
                  </div>
                  <div style={{ fontSize:10, fontWeight:900, color:isCurrent?r.color:CJ.muted, textTransform:"uppercase", letterSpacing:0.4 }}>{r.titre}</div>
                  <div style={{ fontSize:10, color:CJ.muted, marginTop:3 }}>{r.max === Infinity ? `${r.min}+` : `${r.min}–${r.max}`}</div>
                  {isCurrent && <div style={{ fontSize:10, marginTop:6, color:r.color, background:`${r.color}22`, borderRadius:5, padding:"2px 5px", fontWeight:800 }}>● MOI</div>}
                  {isNext && !isCurrent && <div style={{ fontSize:10, marginTop:6, color:r.color+"99", borderRadius:5, padding:"2px 5px", fontWeight:700 }}>suivant</div>}
                </div>
              );
            })}
          </div>
          <div style={{ textAlign:"center", marginTop:12, fontSize:12, color:CJ.muted }}>Classement en temps réel · basé sur tes matchs classés</div>
        </div>

      </div>
    </div>
  );
};

export { dbJ as dbJoueurs };
export { dbDrix as dbDrixPublic };
// FIN AppJoueurs.jsx