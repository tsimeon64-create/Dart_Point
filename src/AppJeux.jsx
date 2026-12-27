import { useState, useEffect, useRef } from "react";
import { SCORER } from "./theme";
import { Beer, Swords, X } from "lucide-react";
import { EmoIcon, EmoText } from "./icons";
import { calculerProfilBot, genererScoreBot, BOT_LUCKY_LITTLER } from "./botFleche";
import { useRaccourcis } from "./raccourcisScores";
import { calculerStatsMatch, statsParManche } from "./statsMatch";
import { texteDernieresManches } from "./moyenneRecente";
import { verserBonusBulleFinDeMatch, bonusDejaVerseCeJour, debutDuJour, nouvelEtatBulle, XP_BULLE } from "./bulleXp";
import { BoutonPartagerComptoir } from "./partageComptoir";
import { ordrePlaces, vraiDuel } from "./duel/places";
import { flechettesPossibles, previsionReste, routeEcrite } from "./duel/regles";
import { derniereDite, entreDeuxManches, favorisDe, passagesDe, rienJoue } from "./duel/scoreur/etat";
import { Depart, OrdreDePassage } from "./duel/scoreur/Depart";
import { Jeu } from "./duel/scoreur/Jeu";
import { SaisieFlechettes, SaisieTotal } from "./duel/scoreur/Saisie";
import { Sortie, VoleeNulle } from "./duel/scoreur/Sortie";
import { AnnonceBot, ChangerSaisie, Enjeux, Quitter, Volees, XpDirect } from "./duel/scoreur/Fenetres";
import { EcranFin } from "./duel/EcranFin";
import { BilanBadges } from "./badges/Gagnes";
import { cartePartie } from "./duel/bilan.js";
import { demarrerFin, enregistrerFin, suivreFin } from "./duel/finDuel.js";
import { lireSorties } from "./profil/donnees.js";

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
  verdictApresFlechette, doubleDuFinish, combinaisonAutorisee,
} from "./voleeFlechettes";
import { FriendNameInput } from "./FriendPicker";
import { retenirX01 } from "./refonte/dernierePartie";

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

import { dbJ, analyserJoueur, analyseDepuisVue, chancesContre, CircleGauge, STYLE_JAUGE, depuisReset } from "./AppJoueurs";

// ── AppJeux.jsx ───────────────────────────────────────────────────────────────
// Scores depuis lesquels un checkout (finish) est possible : tous les scores de 2 à
// 170, SAUF les « bogey numbers » 159, 162, 163, 165, 166, 168, 169.
const BOGEY_FINISH = new Set([159, 162, 163, 165, 166, 168, 169]);
const isFinishable = (s) => s >= 2 && s <= 170 && !BOGEY_FINISH.has(s);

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

export const Scoreur = ({ duel = null, drixData = null, onDuelTermine = null, setPage = null, onResultat = null, onRejouer = null, joueur = null, setJoueur = null, botStart = false, initBotAmiId = null, onQuitter = null, modeInitial = null, configInitiale = null, onReglages = null, onAnnulerDuel = null, suivi = null, badges = null }) => {
  // Partie libre seulement : `modeInitial` (« 501 » / « 301 ») préréglé par les cartes de jeu,
  // `configInitiale` = réglages de la dernière partie (« Rejouer ») → on ouvre directement la bulle.
  // `suivi` : quand c'est `onResultat` qui enregistre (doublette), où il en est, pour l'écran de fin.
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
  const [showConfirmQuitter, setShowConfirmQuitter] = useState(false);
  const [showHistorique, setShowHistorique] = useState(false);
  const [historique, setHistorique] = useState(resume?.historique || []);
  const [manchesHistory, setManchesHistory] = useState(resume?.manchesHistory || []);
  // Valeurs cumulatives au début de la manche courante (tours/flechettes/points sont cumulatifs)
  const [mancheStart, setMancheStart] = useState(resume?.mancheStart || { vol:[0,0], pts:[0,0], nbtours:[0,0], flechettes:[0,0], busts:[0,0] }); // redimensionné au démarrage
  // Volée qui attend sa confirmation : { val, type:"finish"|"zero" }, et { nb, dbl } déjà connus en saisie
  // fléchette par fléchette. Gardée dans le brouillon : un rechargement retrouve le panneau ouvert.
  const [pendingVolee, setPendingVolee] = useState(resume?.pendingVolee || null);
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
  const [confirmBascule, setConfirmBascule] = useState(false); // volée en cours → confirmer le changement de pavé
  const [showEnjeux, setShowEnjeux] = useState(false); // ce que chacun peut gagner ou perdre
  // Aide « change de saisie » : montrée au premier tour, jusqu'à ce qu'on la ferme une fois.
  const [aidePave, setAidePave] = useState(() => {
    try { return localStorage.getItem("dp_aide_pave") !== "1"; } catch { return false; }
  });
  const fermerAidePave = () => {
    setAidePave(false);
    try { localStorage.setItem("dp_aide_pave", "1"); } catch { /* stockage indispo */ }
  };
  // Sécurité : une volée en cours appartient au joueur qui l'a commencée — elle ne
  // doit jamais « suivre » le joueur suivant (qui peut d'ailleurs utiliser l'autre pavé).
  // La main vient de passer : un doigt qui a appuyé deux fois ne doit rien marquer à l'adversaire. Les
  // saisies HUMAINES attendent un tiers de seconde ; le bot, lui, appelle envoyer() sans passer par là.
  // Après « OK », le second coup retombe sur « OK », lui aussi refusé : un chiffre y est voulu, il n'attend que
  // 150 ms (sinon « 60 OK 45 » tapé vite enregistrait 5). `numPartie` : au départ, rejouer le même joueur compte aussi.
  const reposRef = useRef({ saisie: 0, chiffre: 0, annuler: 0, parOk: false });
  useEffect(() => {
    const r = reposRef.current, ici = performance.now();
    setVolee([]); setMult(1); r.saisie = ici + 350; r.chiffre = ici + (r.parOk ? 150 : 350); r.parOk = false;
  }, [actifIdx, mancheEnCours, numPartie]);
  const [resultat, setResultat] = useState(null); // fin d'un duel : ce qui est VRAIMENT écrit en base (duel/finDuel.js)
  const finEnvoyee = useRef(false);               // un résultat ne part qu'une fois par partie, même sur un double appui
  const annonce = useRef(false);   // badges et message de la bulle : une seule fois par match, voir finDeDuel
  useEffect(() => (etape === "fin" && duel?.id && !onResultat ? suivreFin(duel.id, (r) => { setResultat(r); finDeDuel(r); }) : undefined), [etape, duel?.id, !onResultat]); // eslint-disable-line react-hooks/exhaustive-deps
  const [liveXpNotif, setLiveXpNotif] = useState(null); // célébration XP live { nom, label, xp } : la main est déjà passée, il faut dire à qui vont les points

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
        localStorage.setItem(resumeKey, JSON.stringify({ v: 1, ts: Date.now(), etape: "jeu", joueurs, actifIdx, bulleStartIdx, mancheEnCours, historique, manchesHistory, mancheStart, config, pendingVolee, liveId: liveIdRef.current }));
      } else {
        localStorage.removeItem(resumeKey); // partie finie / quittée → on efface le brouillon de reprise
      }
    } catch (e) {}
  }, [resumeKey, etape, joueurs, actifIdx, bulleStartIdx, mancheEnCours, historique, manchesHistory, mancheStart, config, pendingVolee]);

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
  const doubleOut = config.doubleOut !== false;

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
    if (res === "paye") window.dpToast?.(`+${XP_BULLE} XP pour ${nomQuiCommence} — gagnant de la bulle`, "success");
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
    finEnvoyee.current = false;
    setHistorique([]);
    setManchesHistory([]);
    setMancheStart({ vol:Array(n).fill(0), pts:Array(n).fill(0), nbtours:Array(n).fill(0), flechettes:Array(n).fill(0), busts:Array(n).fill(0) });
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
  const buildMancheDetail = (updated, winnerIdx, start, startScore = 501, numManche = 0, dbl = null) => {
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
      winner_passages: passagesDe(w, winnerIdx, start, numManche), loser_passages: passagesDe(l, 1-winnerIdx, start, numManche), // vrai nombre de volées, busts compris (voleesPour)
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
      winner_dbl:     dbl,   // « 1 »…« 20 », « B », ou null = double inconnu (jamais déduit). Clé absente = ancien match.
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
    // quand même. Sinon « Terminer » menait à un « Mode libre » qui rejouait la doublette pour de vrai.
    if (modeDuel && setPage) {
      // ⚠ Écran de fin : « Terminer » n'écrit RIEN. Le match est clos, et marquer « abandonne » ici
      // effaçait son statut « termine » (des duels avec un gagnant ET abandonnés, en base).
      if (etape !== "fin") {
        await closeLiveSession();
        if (duel.id && !onResultat) {
          try {
            // Seulement s'il est encore ouvert : un autre téléphone a pu le terminer pendant ce temps.
            await fetch(`${SB_URL}/rest/v1/duels?id=eq.${duel.id}&statut=not.in.(termine,conteste,annule_admin)`, {
              method: "PATCH",
              headers: { "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}`, "Content-Type": "application/json", "Prefer": "return=minimal" },
              body: JSON.stringify({ statut: "abandonne" }),
            });
          } catch {}
        }
      }
      if (onQuitter) onQuitter(); else setPage("mon-profil");
      return;
    }
    setJoueurs(null); setGagnant(null); setInput("");
    finEnvoyee.current = false; setHistorique([]);
    setEtape("config");
  };

  // Une saisie humaine est-elle permise ? Pas pendant le tour du bot, ni juste après un changement de joueur.
  const saisieLibre = () => !estTourBot() && !pendingVolee && !gagnant && performance.now() >= reposRef.current.saisie;
  // Un nombre impossible reste écrit et s'explique (previsionReste) : il n'est plus avalé en silence.
  // `auClavier` : une touche d'ordinateur ne se frappe pas deux fois sans le vouloir, elle n'attend rien.
  const appuyer = (val, auClavier = false) => {
    if (estTourBot() || pendingVolee || gagnant || (!auClavier && performance.now() < reposRef.current.chiffre)) return;
    if (val === "del") { setInput((p) => p.slice(0, -1)); return; }
    setInput((p) => (p === "0" ? val : p.length >= 3 ? p : p + val));
  };
  const valider = () => {
    if (!saisieLibre()) return;
    const p = previsionReste(joueurs[actifIdx].score, input, doubleOut);
    if (!p || p.etat === "refus") return;
    reposRef.current.parOk = p.val > 0 && p.etat !== "sortie";   // sinon un panneau s'ouvre, et c'est lui qui passe la main
    envoyer(p.val);
  };
  // Raccourci : la volée part tout de suite, sauf si elle est impossible ici. Elle s'écrit alors avec sa raison.
  // `bulle` : la bulle des favoris se referme sous le doigt, un second coup tomberait sur un chiffre. Ailleurs, il
  // retombe sur un raccourci, déjà refusé : un chiffre tapé vite est voulu.
  const direct = (val, bulle = false) => {
    if (!saisieLibre()) return;
    const { etat } = previsionReste(joueurs[actifIdx].score, val, doubleOut);
    if (etat === "refus") { setInput(String(val)); return; }
    reposRef.current.parOk = !bulle && val > 0 && etat !== "sortie";
    envoyer(val);
  };

  const [annulMsg, setAnnulMsg] = useState(null);
  const direAnnulation = (texte) => { setAnnulMsg(texte); setTimeout(() => setAnnulMsg(null), 2500); };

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
      // Jusqu'à NOTRE dernière volée : après une manche gagnée, le bot ouvre la suivante et joue deux fois de suite.
      let k = historique.length - 1;
      while (k >= 0 && historique[k].actifIdx === botIdx) k--;
      if (k >= 0) { nbPop = historique.length - k; annuleNotreVolee = true; }
    }

    const prev = historique[historique.length - nbPop];
    effacerVoleesLiveApres(prev);   // la volée annulée disparaît aussi de la base
    if (prev.liveMax) liveMaxFinishRef.current = [...prev.liveMax];
    // Une manche gagnée puis annulée avait noté son double sur le profil : il est retiré aussi.
    // (`prev.dbl` ; dans un brouillon plus ancien, le double n'est que dans le détail de la manche.)
    const annulee = prev.manchesHistory && manchesHistory.length > prev.manchesHistory.length ? manchesHistory[manchesHistory.length - 1] : null;
    const dbl = prev.dbl ?? annulee?.winner_dbl;
    if (dbl) enregistrerFinishDouble(dbl, prev.actifIdx, -1);
    // Rollback TOTAL : scores + joueur actif + manche + starter + historique manches
    setJoueurs(prev.joueurs.map(j => ({ ...j, tours: [...j.tours] })));
    setActifIdx(prev.actifIdx);
    if (prev.mancheEnCours !== undefined) setMancheEnCours(prev.mancheEnCours);
    if (prev.mancheStart  !== undefined) setMancheStart(prev.mancheStart);
    if (prev.manchesHistory !== undefined) setManchesHistory(prev.manchesHistory);
    setHistorique(h => h.slice(0, -nbPop));
    setInput(""); setVolee([]); setMult(1);   // contre le bot, la main ne change pas : une fléchette déjà posée resterait

    direAnnulation(wasFinishPopup ? "La volée n'est pas comptée. Corrige-la."
      : annuleNotreVolee ? "Ta volée et celle du bot sont annulées." : "Volée annulée.");
  };
  // Le bouton « Annuler » : deux appuis collés n'annulent qu'une volée.
  const annuler = () => {
    if (estTourBot() || performance.now() < reposRef.current.annuler) return;
    reposRef.current.annuler = performance.now() + 350;
    reposRef.current.parOk = true;   // le bon score se retape aussitôt
    annulerDernierCoup();
  };

  // gagnantIdx : 0 = challenger, 1 = défié. Jamais le nom : deux joueurs peuvent porter le même.
  const enregistrerResultatDuel = async (gagnantNom, scoreC, scoreD, moyC, moyD, manchesDetail=[], joueursData=[], gagnantIdx=(scoreC > scoreD ? 0 : 1)) => {
    if (finEnvoyee.current) return;
    finEnvoyee.current = true;
    const effacerBrouillon = () => { try { if (resumeKey) localStorage.removeItem(resumeKey); } catch { /* stockage indisponible */ } };   // sinon « partie fantôme » en rouvrant le match
    if (onResultat) {
      effacerBrouillon();
      // sessionId = la partie live de ce match : c'est le SEUL lien fiable entre un match de
      // tournoi et ses stats fines (avant, on devait deviner par les noms et l'heure).
      onResultat({ gagnantNom, scoreC, scoreD, moyC, moyD, joueurs: joueursData, manchesDetail, sessionId: liveIdRef.current || null });
      crediterBulleXp(bulleStartIdx);   // match de tournoi TERMINÉ : bonus du gagnant de la bulle
      if (onDuelTermine) onDuelTermine();
      return;
    }
    if (!duel) return;
    // Le résultat est rangé sur le téléphone tout de suite, AVANT que le brouillon disparaisse : fermer
    // l'appli maintenant ne perd plus le match. DRIX, stats, XP, bulle, Comptoir : src/duel/finDuel.js.
    const envoi = demarrerFin({ duel, gagnantIdx, scores: [scoreC, scoreD], moyennes: [moyC, moyD], manches: manchesDetail, joueurs: joueursData, premierALaBulle: bulleStartIdx });
    effacerBrouillon();
    finDeDuel(await envoi);
  };
  // Les badges et le message de la bulle : une fois, quand le résultat est vraiment enregistré. Appelé par l'envoi lui-même
  // (l'écran a pu être quitté) ET par l'abonnement ci-dessus (le retour du réseau a pu tout envoyer sans nous).
  const finDeDuel = (r) => {
    if (annonce.current || !["ok", "deja"].includes(r?.etat)) return;
    annonce.current = true;
    if (r.bulle?.etat === "paye") window.dpToast?.(`+${XP_BULLE} XP pour ${[duel.challenger_pseudo, duel.defie_pseudo][r.bulle.idx]} — gagnant de la bulle`, "success");
    onDuelTermine?.({ gagnantId: [duel.challenger_id, duel.defie_id][r.gagnantIdx] });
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
    liveSess: liveIdRef.current, liveNums: [...liveVoleeNumRef.current], liveMax: [...liveMaxFinishRef.current],
    mancheEnCours,
    mancheStart: { ...mancheStart },   // jamais modifié sur place : la copie garde toutes ses listes, busts compris
    manchesHistory: [...manchesHistory],
  });

  // ⚠️ La photo est prise TOUT DE SUITE, pas dans la fonction passée à setHistorique : React
  // l'exécute plus tard, APRÈS l'envoi de la volée, et elle lisait alors le n° de volée suivant
  // (« Retour » effaçait à partir du mauvais n° et laissait la volée annulée en base).
  const pushHistorique = () => { const snap = snapshot(); setHistorique(h => [...h.slice(-14), snap]); };

  // opts (mode « fléchette par fléchette » uniquement) : { darts, dbl, bust }
  //   darts = nombre RÉEL de fléchettes lancées (1..3) au lieu des 3 assumées
  //   dbl   = double du finish déjà connu ("1".."20" | "B" | null)
  // La saisie humaine arrive par valider() et direct() ; le bot appelle envoyer() lui-même.
  const envoyer = (val, opts) => {
    if (!joueurs || lockRef.current.envoi || !(val >= 0 && val <= 180)) return;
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
      setVolee([]); setMult(1);
      if (nbReel && nouveau > 0) {   // trois fléchettes ratées : on sait déjà tout, rien à demander
        const updatedZ = joueurs.map((j, i) => i === actifIdx
          ? { ...j, tours: [...j.tours, 0], flechettes: j.flechettes + nbReel, scorePrecedent: 0 } : j);
        setJoueurs(updatedZ); setActifIdx((actifIdx + 1) % joueurs.length);
        pushLiveVolee(actifIdx, 0, false, false, updatedZ);
        return;
      }
      // Une sortie se confirme toujours, même quand le nombre et le double sont connus : la manche est en jeu.
      setPendingVolee({ val, type: nouveau === 0 ? "finish" : "zero", ...(nbReel ? { nb: nbReel, dbl: opts.dbl ?? null } : {}) });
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
      setLiveXpNotif({ nom: joueur.nom, label:`volée de ${val}`, xp });
      setTimeout(() => setLiveXpNotif(null), 2500);
    }
  };

  // Finalise réellement un FINISH, une fois la sortie confirmée. `dbl` : le double touché, null = inconnu.
  const finaliserFinish = (val, nbFlechettes, dbl = null) => {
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
    const mancheDetail = (modeDuel || botPseudo || updated.length === 2) ? buildMancheDetail(updated, actifIdx, mancheStart, startScore, mancheEnCours, dbl) : null;
    if (newManches >= manchesTotal) {
      const allManches = mancheDetail ? [...manchesHistory, mancheDetail] : manchesHistory;
      setJoueurs(updated);
      setManchesHistory(allManches);
      const scoreC = actifIdx === 0 ? newManches : updated[0].manchesGagnees;
      const scoreD = actifIdx === 1 ? newManches : updated[1].manchesGagnees;
      const moyC = parseFloat(moyenneCalc(updated[0]));
      const moyD = parseFloat(moyenneCalc(updated[1]));
      setGagnant({ ...joueur, idx:actifIdx, manchesGagnees:newManches, tours:[...joueur.tours,val], totalPoints:joueur.totalPoints+val, flechettes:joueur.flechettes+nbFlechettes });
      pushLiveVolee(actifIdx, val, false, true, updated);
      setEtape("fin");
      if (modeDuel || onResultat) enregistrerResultatDuel(joueur.nom, scoreC, scoreD, moyC, moyD, allManches, updated, actifIdx);
      return;
    }
    // Pour « Annuler » : à trois joueurs ou plus, aucun détail de manche ne garde ce double.
    setHistorique((h) => (h.length ? [...h.slice(0, -1), { ...h.at(-1), dbl }] : h));
    if (mancheDetail) setManchesHistory(h => [...h, mancheDetail]);
    setMancheStart({
      vol:      updated.map(j => Math.round(j.flechettes / 3)),
      pts:      updated.map(j => j.totalPoints),
      nbtours:  updated.map(j => j.tours.length),
      flechettes: updated.map(j => j.flechettes),
      busts:    updated.map(j => j.busts || 0),
    });
    const nextManche = mancheEnCours + 1;
    const nextStart = (bulleStartIdx + nextManche) % updated.length;
    setMancheEnCours(nextManche);
    setJoueurs(updated.map(j => ({ ...j, score: modeDuel ? parseInt(duel?.mode||"501") : startVal, scorePrecedent: null })));
    pushLiveVolee(actifIdx, val, false, true, updated);
    // ⭐ Célébration XP live — gros finish ≥ 120 (XP de la volée + 30 du finish)
    if (val >= 120 && modeDuel) {
      const volXp = val >= 180 ? 180 : val >= 140 ? 20 : 10;
      setLiveXpNotif({ nom: joueur.nom, label:`sortie à ${val}`, xp: volXp + 30 });
      setTimeout(() => setLiveXpNotif(null), 2800);
    }
    setActifIdx(nextStart);
  };

  // La volée en attente est confirmée : sortie (nombre de fléchettes et double) ou volée nulle (nombre seul).
  const confirmerVolee = (nbFlechettes, dbl = null) => {
    if (lockRef.current.confirm || !pendingVolee || !joueurs) return;
    if (nbFlechettes < 1 || nbFlechettes > 3) return;
    lockRef.current.confirm = true; // verrou anti double-tap : relâché par l'effet quand pendingVolee repasse à null
    const { val, type } = pendingVolee;
    setPendingVolee(null);
    if (type === "finish") {
      finaliserFinish(val, nbFlechettes, dbl);
      enregistrerFinishDouble(dbl, actifIdx);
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

  // La stat « finish favori » du profil. Best-effort : n'impacte JAMAIS la partie. Écrite à la suite, jamais
  // en parallèle : on lit le compteur avant de l'écrire. `pas` = -1 quand la manche est annulée.
  const finishsRef = useRef(Promise.resolve());
  const enregistrerFinishDouble = (dbl, idx, pas = 1) => {
    const siege = joueurs?.[idx] && siegeDe(joueurs[idx], idx);
    if (dbl == null || !siege) return;              // double inconnu : rien à noter
    finishsRef.current = finishsRef.current.then(async () => {
      try {
        const id = siege.id || (siege.pseudo ? (await dbJ.getJoueurByPseudo(siege.pseudo))?.id : null);
        if (!id) return;                            // bot, équipe ou joueur sans compte
        // Une lecture en panne LÈVE une erreur, et rien n'est écrit : prise pour un compteur vide, elle effaçait tous ses doubles.
        const m = { ...(await lireSorties(id)) };
        m[dbl] = Math.max(0, (m[dbl] || 0) + pas);
        await dbJ.updateJoueur(id, { finishs_doubles: m });
      } catch { /* stat best-effort */ }
    });
  };

  // ── Mode bot : quand c'est au tour du bot, il joue tout seul (petit délai « suspense ») ──
  useEffect(() => {
    if (!botPseudo || etape !== "jeu" || gagnant || !joueurs || botAnnonce) return; // pause pendant l'annonce
    const botIdx = joueurs.findIndex((j) => j.nom === botPseudo);
    if (botIdx < 0 || actifIdx !== botIdx) return;
    const t = setTimeout(() => {
      if (pendingVolee) {
        // Le bot confirme sa volée tout seul : 2 ou 3 fléchettes, mais jamais un nombre impossible (121 = trois).
        const permis = pendingVolee.type === "finish" ? flechettesPossibles(pendingVolee.val, doubleOut).filter((n) => n > 1) : [3];
        confirmerVolee(permis[Math.floor(Math.random() * permis.length)] ?? 3);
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
  const siegeDe = (j, i) => {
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
  };
  const raccourcis = useRaccourcis((joueurs || []).map(siegeDe), lireSb, numPartie);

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
    if (flech === 0) return "–";
    return ((pts / flech) * 3).toFixed(1).replace(".", ",");
  };

  // Ce que les écrans du scoreur (src/duel/scoreur) montrent : tout vient d'ici, ils ne calculent pas la partie.
  const format = { mode: modeDuel ? duel?.mode || "501" : config.mode, manches: modeDuel ? duel?.manches || 1 : config.manches, doubleOut };
  const photoDe = (nom, i) => (modeDuel ? (i === 0 ? duel?.challenger_photo : duel?.defie_photo)
    : botPseudo && nom === botPseudo ? botAmi?.photo : nom === joueur?.pseudo ? joueur?.photo : null) || null;

  // ── QUI COMMENCE ? ─────────────────────────────────────────────────────────
  if (etape === "bulle") {
    const noms = modeDuel ? [duel?.challenger_pseudo || "Joueur 1", duel?.defie_pseudo || "Joueur 2"] : config.noms.map((nom, i) => nom || `Joueur ${i + 1}`);
    // Trois joueurs et plus : l'ordre choisi devient l'ordre de passage, le premier commence.
    if (noms.length > 2) return (
      <OrdreDePassage noms={noms} choisis={ordreBulle} format={format} onChoisir={clicBulleJoueur} onRecommencer={() => setOrdreBulle([])}
        onLancer={() => demarrerAvecBulle(0, ordreBulle.map((i) => noms[i]))} onRetour={() => setEtape("config")}/>
    );
    // À deux : l'indice du moteur (0 = challenger, ou premier nom des réglages), quelle que soit la place à l'écran.
    return (
      <Depart joueurs={noms.map((pseudo, i) => ({ pseudo, photo: photoDe(pseudo, i) }))} ordre={ordrePlaces(duel)} format={format}
        onChoisir={(i) => demarrerAvecBulle(i)} onReglages={onReglages} onAnnulerDuel={onAnnulerDuel}
        retour={modeDuel ? "Annuler" : "Retour aux réglages"}
        onRetour={onAnnulerDuel ? null : !modeDuel ? () => setEtape("config") : onQuitter || (() => setPage?.("defi"))}/>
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
                  // ⚠️ L'ordre de la liste reste [moi, le bot], même quand le bot commence : la session live
                  // le retient, et « Changer qui commence » écrivait sinon mes volées au nom de l'ami.
                  setPofOuvert(false);
                  demarrerAvecBulle(g);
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
  if (etape === "fin") {
    const aGagner = modeDuel ? (duel?.manches || 1) : config.manches;
    const noms = joueurs.map((j) => j.nom), scores = joueurs.map((j) => j.manchesGagnees || 0);
    const partie = {
      noms, scores, joueurs, manches: manchesHistory, premierALaBulle: bulleStartIdx,
      gagnantIdx: gagnant?.idx ?? Math.max(0, scores.findIndex((n) => n >= aGagner)),
      photos: modeDuel ? [duel.challenger_photo, duel.defie_photo] : noms.map((n) => (botPseudo && n === botPseudo ? botAmi?.photo : n === joueur?.pseudo ? joueur.photo : null)),
    };
    const nature = botPseudo ? "bot" : !modeDuel ? "libre" : duel.challenger_compte_id !== undefined ? "tournoi" : suivi ? "doublette" : null;
    const rejouer = botPseudo ? rejouerBot : onRejouer || (modeDuel ? null : demarrer);
    return (
      <EcranFin partie={partie} duel={duel} nature={nature} mode={modeDuel ? duel.mode || "501" : config.mode} aGagner={aGagner}
        resultat={onResultat ? suivi : duel ? resultat || { etat: "envoi" } : null} equipes={suivi?.equipes} onReessayer={onResultat ? suivi?.onReessayer : async () => finDeDuel(await enregistrerFin(duel.id))}
        onRejouer={rejouer} libelleRejouer={modeDuel ? "Revanche" : "Rejouer"} onTerminer={quitterPartie}>
        <BilanBadges badges={badges}/>
        {/* Contre un bot, rien n'est enregistré ailleurs : la publication est la SEULE trace du match. On peut
            donc encore publier ici, après avoir raté la question de fin de partie ou répondu « Non ». */}
        {postBot && (
          <button type="button" className="du-contour" disabled={etatPostBot !== "attente"} onClick={() => publierPostBot()}>
            <Beer size={20} aria-hidden="true"/>{etatPostBot === "publie" ? "Publié au Comptoir" : etatPostBot === "envoi" ? "Publication…" : "Publier au Comptoir"}
          </button>
        )}
        {/* Partie libre : à partager soi-même (un duel publie sa carte tout seul). */}
        {nature === "libre" && !onResultat && (
          <BoutonPartagerComptoir joueur={joueur} style={{ minHeight: 52, borderRadius: 14, fontSize: 16 }} construire={() => cartePartie({ ...partie, mode: config.mode, aGagner, doubleOut: config.doubleOut !== false })}/>
        )}
      </EcranFin>
    );
  }

  // ── ÉCRAN JEU — position fixed, plein écran, zero scroll ─────────────────
  if (!joueurs) return null;
  const actif = joueurs[actifIdx];
  const botJoue = estTourBot();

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
  const saisieFigee = botJoue || !!pendingVolee || !!gagnant;
  // Volée close (bust/finish/3 fléchettes) → on n'accepte plus de fléchette parasite.
  const voleeFermee = volee.length > 0 && verdictApresFlechette(actif.score, volee, doubleOut) !== "continue";

  // Pose une fléchette. Ferme et envoie la volée dès que la règle l'impose.
  const poserFlechette = (secteur) => {
    if (!saisieLibre() || voleeFermee || volee.length >= 3) return;
    if (!combinaisonAutorisee(secteur, mult)) return;   // T25 interdit
    const suite = [...volee, mkFlechette(secteur, mult)];
    setMult(1);                                          // retour auto au SIMPLE
    const total = sommeVolee(suite);
    const v = verdictApresFlechette(actif.score, suite, doubleOut);
    if (v === "continue") { setVolee(suite); return; }
    setVolee(suite);
    // Double Out : tomber pile à 0 sans double final = BUST → on prévient clairement,
    // et on envoie 0 point (le score du début de volée est conservé par envoyer()). La raison
    // s'écrit à côté de « Annuler » (derniereDite).
    if (v === "bust" && doubleOut && actif.score - total === 0) {
      envoyer(total, { darts: suite.length, bust: true }); // vrai total, mais bust
      return;
    }
    // bust / finish / 3e fléchette → on envoie avec le nb RÉEL de fléchettes
    envoyer(total, { darts: suite.length, dbl: v === "finish" ? doubleDuFinish(suite) : null });
  };

  // Pas de bouton « valider » : la volée part TOUTE SEULE à la 3e fléchette,
  // et plus tôt encore si c'est un finish ou un bust.

  // Effacer n'enlève qu'une fléchette de la volée en cours ; « Annuler » reprend la volée précédente.
  const retourFlechette = () => { if (saisieLibre() && volee.length) { setVolee(volee.slice(0, -1)); setMult(1); } };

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

  const joues = pendingVolee ? historique.slice(0, -1) : historique;   // la volée en attente n'est pas encore jouée
  const depart = rienJoue({ joueurs, mancheEnCours, historique });
  const ordre = ordrePlaces(duel, joueurs.length), place = ordre.indexOf(actifIdx);
  const surEcran = joueurs.map((j, i) => ({ ...j, photo: photoDe(j.nom, i) }));
  const texteQuitter = !duel?.id ? "La partie en cours sera perdue."
    : vraiDuel(duel) ? `Le duel sera annulé${drixData ? " et les DRIX ne bougeront pas" : ""}.`
    : "Le match ne sera pas enregistré. Tu pourras le reprendre sur ce téléphone pendant 6 heures.";
  return (<>
    <Jeu format={format} joueurs={surEcran} ordre={ordre} actifIdx={actifIdx} botJoue={botJoue} moyennes={joueurs.map(moyenneManche)}
      flechettesManche={actif.flechettes - (mancheStart.flechettes?.[actifIdx] ?? 0)}
      route={modeFlech && volee.length ? routeEcrite(resteVirtuel, 3 - volee.length, doubleOut) : routeEcrite(actif.score, 3, doubleOut)}
      entre={entreDeuxManches({ joueurs, mancheStart, mancheEnCours, historique: joues, actifIdx })} message={annulMsg} derniere={derniereDite(joues, joueurs)}
      changerDepart={depart ? () => setEtape("bulle") : null} annuler={joues.length && !botJoue ? annuler : null}
      enjeux={drixData ? () => setShowEnjeux(true) : null} volees={() => setShowHistorique(true)} quitter={() => setShowConfirmQuitter(true)}
      mode={{ nom: modeFlech ? "Par fléchette" : "Total", changer: basculerPave }} aide={aidePave && depart} fermerAide={fermerAidePave}
      clavier={modeFlech ? { effacer: retourFlechette } : { chiffre: (c) => appuyer(c, true), effacer: () => appuyer("del", true), valider }}>
      {modeFlech
        ? <SaisieFlechettes nom={actif.nom} volee={volee} total={cumulVolee} reste={resteVirtuel} mult={mult} fige={saisieFigee} onSecteur={poserFlechette} onMult={(m) => { if (saisieLibre()) setMult(m); }} onEffacer={retourFlechette}/>
        : <SaisieTotal nom={actif.nom} reste={actif.score} doubleOut={doubleOut} saisie={input} favoris={favorisDe(raccourcis[actifIdx])} fige={saisieFigee}
            onChiffre={appuyer} onEffacer={() => appuyer("del")} onValider={valider} onDirect={direct} onNulle={() => direct(0)}/>}
    </Jeu>
    {liveXpNotif && <XpDirect nom={liveXpNotif.nom} texte={liveXpNotif.label} xp={liveXpNotif.xp}/>}
    {botAnnonce && <AnnonceBot annonce={botAnnonce} photo={botAmi?.photo} place={ordre.indexOf(joueurs.findIndex((j) => j.nom === botPseudo))}/>}
    {pendingVolee && !botJoue && (pendingVolee.type === "finish"
      ? <Sortie joueur={surEcran[actifIdx]} place={place} val={pendingVolee.val} doubleOut={doubleOut} connu={pendingVolee.nb ? pendingVolee : null}
          victoire={actif.manchesGagnees + 1 >= format.manches} onValider={confirmerVolee} onCorriger={annulerDernierCoup}/>
      : <VoleeNulle nom={actif.nom} onChoisir={confirmerVolee} onCorriger={annulerDernierCoup}/>)}
    {confirmBascule && <ChangerSaisie volee={volee.map((f) => (f.secteur ? f.label : "raté")).join(" · ")} onGarder={() => setConfirmBascule(false)} onChanger={appliquerBascule}/>}
    {showEnjeux && drixData && <Enjeux joueurs={joueurs} ordre={ordre} drixData={drixData} onFermer={() => setShowEnjeux(false)}/>}
    {showHistorique && <Volees joueurs={joueurs} ordre={ordre} moyenne={(j) => (j.flechettes ? moyenneCalc(j).replace(".", ",") : "–")} onFermer={() => setShowHistorique(false)}/>}
    {showConfirmQuitter && <Quitter texte={texteQuitter} onRester={() => setShowConfirmQuitter(false)} onQuitter={quitterPartie}/>}
  </>);
};