import { useState, useMemo, useEffect, useRef, useCallback, Component } from "react";
import { createPortal } from "react-dom";
import { C, Z } from "./theme";
import { Megaphone, Trash2, X, User, Mail, Search, Trophy, ArrowLeft, Bell, Users, RefreshCw, Swords, TrendingUp, TrendingDown, Medal, Check, AlertCircle, ThumbsUp, MessageCircle, MapPin, Flame, Zap, Target, Clock, ChevronRight, ChevronDown, Map, List, Phone, Share2, Eye, Info, Calendar, Home as HomeIcon, Lock, ExternalLink, Crown, Gem, Pencil, Navigation, Camera, Link2, Building2, Skull, HelpCircle, Bot } from "lucide-react";
import { EmoIcon, EmoText } from "./icons";
import { ConfirmHost, confirmer, alerter } from "./uiConfirm.jsx";
import {
  Connexion, PageJoueurs, RankIcon, BadgeVisual,
  PresenceSection, MembresBarSection,
  PageDrix,
  appliquerDrixDuel, getDrixTitre, calculerDrix, finaliserDuel,
  dbJoueurs, todayStr, hashPwd, callAuth,
  ALL_BADGES, computeBadgeValues, getBadgesStored, storeBadgesSet,
  tournoisGagnes, numeroSaison, extremesDrix,
} from "./AppJoueurs";
import { Scoreur } from "./AppJeux";
import { useRaccourcis } from "./raccourcisScores";
import { texteContoure, epaisseurContour, FOND_CARTE_JAUNE, KEYFRAMES_CARTE_JAUNE } from "./contourTexte";
import { reduceGameOnline, buildFinalizationData, mergeVolleys } from "./onlineGame";
import { PanneauStatsMatch } from "./StatsMatchPanel";
import { dateJourDepuisLabel, fmtTempsSpeedrun, trierClassement } from "./classementSpeedrun";
import { PREFIXE_PARTIE, lirePartie } from "./partageComptoir";
import { ConfigCricket } from "./AppCricket";
import { JeuCapital } from "./AppJeuDecalePoint";
import { ToucheCoule } from "./AppToucheCoule";
import { DoubleDown } from "./AppDoubleDown";
import { Arcade } from "./AppArcade";
import { ConfettiBurst } from "./DPLottie";
import confettiData from "./lottie/confetti.json";
import { TournoiPotesPage, TournoiPotesDetail, ScoreurPotesWrapper, TournoiRevoir } from "./AppTournoiPotes";
import { EntrainementFinish } from "./AppEntrainementFinish";
import { ChronoFinish, checkYesterdayReward } from "./AppChronoFinish";
import { ChronoScoreur, checkYesterdayScoreurReward } from "./AppChronoScoreur";
import { RushMode } from "./AppRushMode";
import { HorlogeDouble } from "./AppHorlogeDouble";
import { MessagesPage, dbM, BoutonMessage } from "./AppMessages";
import { Accueil } from "./refonte/Accueil";
import { AutresJeux, ChoisirJeu, DefisDuJour, ONGLETS_JEUX } from "./refonte/ChoisirJeu";
import { BarreBas, EnTete, useZoneSure } from "./refonte/Navigation";
import { PorteConnexion } from "./refonte/PorteConnexion";
import { demanderConnexion, lireDestination, oublierDestination, pageConnexion, pageReservee, retenirDestination } from "./refonte/destination";
import { empiler, reculer, remplacer } from "./refonte/historique";
import { lireDernierePartie } from "./refonte/dernierePartie";
import "./refonte/refonte.css";
import { MonProfil, PageAmis, PageBadges, PageHistorique } from "./profil/MonProfil";
import { FicheJoueur } from "./profil/FicheJoueur";
import { PageStats } from "./profil/Stats";
import { Reglages } from "./profil/Reglages";
import { ModifierProfil } from "./profil/ModifierProfil";
import { estPageProfil, idDePage, pageDeLien, pageJoueur, versMoi } from "./profil/liens";
import { oublierProfils } from "./profil/donnees";
import { fermerFenetre, oublierDefiCricket, ouvrirEcran, positionDe, quitterEcran, remettrePosition } from "./profil/memoire";
import "./profil/profil.css";
// Checkout possible (finish) : tous les scores de 2 à 170 SAUF les « bogey numbers »
// 159, 162, 163, 165, 166, 168, 169 → le score restant s'affiche alors en rouge.
const isFinishableScore = (s) => s >= 2 && s <= 170 && ![159, 162, 163, 165, 166, 168, 169].includes(s);
// Moyenne (pts/volée) affichée AU CENTIÈME (2 décimales, virgule FR). "—" si absente.
const fmtMoy = (m) => (m == null || m === "" ? "—" : Number(m).toFixed(2).replace(".", ","));
// ── SUPABASE ──────────────────────────────────────────────────────────────────
const SB_URL = "https://secuyejzngzhnnuweuwm.supabase.co";
const SB_KEY = "sb_publishable_kx6R8ywhyheCFwYMlYwSdA_L9MfqWyC";
const sb = async (path, opts = {}) => {
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
    headers: { "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}`, "Content-Type": "application/json", "Prefer": opts.prefer || "return=representation", ...opts.headers },
    ...opts,
  });
  if (!res.ok) { const e = await res.text(); throw new Error(e); }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
};
// ⚠️ Le serveur renvoie AU PLUS 1000 lignes par demande, sans prévenir (même avec
// limit=3000). Pour une liste qui peut dépasser 1000 : la lire page par page.
// `chemin` DOIT contenir un `order=` stable (ex. date.desc,id.desc), et ni limit ni offset.
const sbToutes = async (chemin, { max = 20000 } = {}) => {
  const PAGE = 1000;
  const toutes = [];
  for (let offset = 0; offset < max; offset += PAGE) {
    const page = await sb(`${chemin}&limit=${PAGE}&offset=${offset}`);
    if (!Array.isArray(page)) break;
    toutes.push(...page);
    if (page.length < PAGE) break;
  }
  // Une ligne ajoutée entre deux pages décale tout d'un cran : la dernière ligne d'une page
  // revient en tête de la suivante. On retire ces doublons (d'où `id` dans les select).
  const vus = new Set();
  return toutes.filter((l) => { if (l?.id == null) return true; if (vus.has(l.id)) return false; vus.add(l.id); return true; });
};
// Opérations admin sensibles (DELETE/UPDATE) → Edge Function admin-ops (service key côté
// serveur). Le mot de passe admin, stocké en session à la connexion, est revérifié serveur.
// Une session permet d'ECRIRE (commenter, aimer, envoyer un message) uniquement si
// elle porte un jeton VALIDE. Le jeton est efface au demarrage s'il est refuse par le
// serveur (voir le boot), donc sa simple presence suffit ensuite.
// ⚠️ Verifier seulement que le jeton EXISTE ne suffisait pas : un jeton perime passait
// le test puis echouait au moment d'ecrire. C'est ce qui a bloque les joueurs le
// 21/08/2026, quand l'ecriture directe a ete fermee.
const sessionPeutEcrire = () => {
  try { return !!localStorage.getItem("dp_token"); } catch { return false; }
};

// Deconnexion volontaire pour repartir sur une session propre.
const refaireSaSession = () => {
  try {
    localStorage.removeItem("dp_joueur");
    localStorage.removeItem("dp_token");
  } catch { /* stockage indisponible */ }
  window.location.reload();
};

// ── COMPTOIR SÉCURISÉ ─────────────────────────────────────────────────────────
// Commentaires et j'aime passent par la fonction Edge `wall`, qui déduit l'auteur du
// JETON DE SESSION. Avant, le navigateur annonçait lui-même « je suis le joueur X » :
// n'importe qui pouvait donc commenter sous le pseudo d'un autre, ou modifier le
// commentaire de quelqu'un d'autre.
//
// `secours` est le chemin d'AVANT, gardé uniquement pour la fenêtre de transition :
// une fonction Edge se déploie à la main (git push ne le fait pas), donc l'appli peut
// être en ligne avant elle. Tant que la fonction répond 404, on écrit à l'ancienne.
// Dès que le SQL de verrouillage sera lancé, ce repli échouera de lui-même.
const callWall = async (action, payload = {}, secours = null) => {
  const token = (typeof localStorage !== "undefined" && localStorage.getItem("dp_token")) || "";
  try {
    const res = await fetch(`${SB_URL}/functions/v1/wall`, {
      method: "POST",
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action, token, ...payload }),
    });
    // 404 = fonction pas encore déployée.
    // 401/403 = jeton absent ou périmé. ⚠️ CAS FRÉQUENT : le jeton dure 30 jours et
    // rien ne le renouvelait ; un joueur installé en PWA reste connecté indéfiniment
    // avec un jeton mort. Sans ce repli, son commentaire partait dans le vide sans
    // le moindre message à l'écran.
    if ((res.status === 404 || res.status === 401 || res.status === 403) && secours) return await secours();
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.error) throw new Error(data?.error || `wall ${res.status}`);
    return data;
  } catch (e) {
    // Panne réseau : on tente l'ancien chemin plutôt que de perdre le commentaire.
    if (secours && /Failed to fetch|NetworkError|Load failed/i.test(String(e?.message))) return await secours();
    throw e;
  }
};

const sbAdmin = async (op, table, match, body) => {
  const pw = (typeof sessionStorage !== "undefined" && sessionStorage.getItem("dp_admin_pw")) || "";
  const res = await fetch(`${SB_URL}/functions/v1/admin-ops`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
    body: JSON.stringify({ pw, op, table, match, body }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.error) throw new Error(j.error || `admin-ops ${res.status}`);
  return j.data;
};

// ── Filet de sécurité : capture les erreurs de rendu pour éviter l'ÉCRAN NOIR. ──
// Au lieu de planter toute l'appli sans message, on affiche l'erreur + un bouton de
// récupération. La clé `key={page}` remonte le boundary à chaque changement de page.
class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null, sending: false, sent: false }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { try { console.error("ErrorBoundary:", error, info?.componentStack); } catch(e){ /* ignore */ } }
  envoyerAdmin = async () => {
    if (this.state.sending || this.state.sent) return;
    this.setState({ sending: true });
    let pseudo = "?";
    try { pseudo = JSON.parse(localStorage.getItem("dp_joueur") || "{}").pseudo || "?"; } catch(e){ /* ignore */ }
    const message =
      "🐛 BUG signalé par " + pseudo + "\n" +
      "Erreur : " + String(this.state.error?.message || this.state.error || "inconnue") + "\n" +
      "Page : " + (this.props.page || "?") + "\n" +
      "Appareil : " + String(navigator.userAgent || "?").slice(0, 200);
    try {
      await fetch(`${SB_URL}/rest/v1/signalements`, {
        method: "POST",
        headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ type: "bug", message: message.slice(0, 1000), date: Date.now() }),
      });
    } catch(e){ /* envoi best-effort */ }
    this.setState({ sending: false, sent: true });
  };
  render() {
    if (this.state.error) {
      return (
        <div style={{ maxWidth:480, margin:"60px auto", padding:24, textAlign:"center", color:"#e2e8f0" }}>
          <div style={{ fontSize:46, marginBottom:12 }}>😵</div>
          <div style={{ fontWeight:900, fontSize:20, marginBottom:8 }}>Oups, un souci est survenu</div>
          <div style={{ color:"#94a3b8", fontSize:14, lineHeight:1.6, marginBottom:16 }}>
            Cette page a planté, mais <b>ton compte et tes données sont intacts</b>. Recharge l'appli pour continuer.
          </div>
          <div style={{ background:"#1a0a0a", border:"1px solid #7f1d1d", borderRadius:10, padding:"10px 12px", fontSize:11, color:"#fca5a5", textAlign:"left", wordBreak:"break-word", marginBottom:16, fontFamily:"monospace" }}>
            {String(this.state.error?.message || this.state.error || "Erreur inconnue")}
          </div>
          <button onClick={()=>{ try { window.location.href = "/"; } catch(e){ window.location.reload(); } }}
            style={{ background:"#f97316", color:"#fff", border:"none", borderRadius:10, padding:"12px 26px", fontWeight:800, fontSize:15, cursor:"pointer", touchAction:"manipulation" }}>
            🔄 Recharger l'appli
          </button>
          <div style={{ marginTop:14 }}>
            {this.state.sent ? (
              <div style={{ color:"#86efac", fontSize:14, fontWeight:700 }}>✅ Bug envoyé à l'admin, merci !</div>
            ) : (
              <button onClick={this.envoyerAdmin} disabled={this.state.sending}
                style={{ background:"transparent", border:"1px solid #475569", color:"#cbd5e1", borderRadius:10, padding:"10px 22px", fontWeight:700, fontSize:14, cursor:"pointer", touchAction:"manipulation", opacity:this.state.sending?0.6:1 }}>
                {this.state.sending ? "Envoi…" : "📨 Envoyer le bug à l'admin"}
              </button>
            )}
          </div>
          <div style={{ marginTop:12, fontSize:11, color:"#64748b" }}>
            Ça transmet l'erreur à l'admin (visible dans Signalements) pour qu'on la corrige 🙏
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const db = {
  getBars: () => sb("bars?order=nom.asc&select=*"),
  getBar: (slug) => sb(`bars?slug=eq.${encodeURIComponent(slug)}&select=*`).then(r => r?.[0]),
  addBar: (d) => sb("bars", { method:"POST", body:JSON.stringify(d) }),
  updateBar: (slug, d) => sb(`bars?slug=eq.${encodeURIComponent(slug)}`, { method:"PATCH", body:JSON.stringify(d), prefer:"return=minimal" }),
  deleteBar: (slug) => sbAdmin("delete", "bars", { slug }),
  updateBarVues: (slug, v) => sb(`bars?slug=eq.${encodeURIComponent(slug)}`, { method:"PATCH", body:JSON.stringify({ vues:v+1 }), prefer:"return=minimal" }).catch(()=>{}),
  toggleVerifie: (slug, v) => sb(`bars?slug=eq.${encodeURIComponent(slug)}`, { method:"PATCH", body:JSON.stringify({ verifie:v }), prefer:"return=minimal" }),
  getAssociations: () => sb("associations?order=nom.asc&select=*"),
  addAssociation: (d) => sb("associations", { method:"POST", body:JSON.stringify(d) }),
  updateAssociation: (slug, d) => sb(`associations?slug=eq.${encodeURIComponent(slug)}`, { method:"PATCH", body:JSON.stringify(d), prefer:"return=minimal" }),
  deleteAssociation: (slug) => sbAdmin("delete", "associations", { slug }),
  getTournois: () => sb("tournois?order=date.asc&select=*"),
  addTournoi: (d) => sb("tournois", { method:"POST", body:JSON.stringify(d) }),
  updateTournoi: (slug, d) => sb(`tournois?slug=eq.${encodeURIComponent(slug)}`, { method:"PATCH", body:JSON.stringify(d), prefer:"return=minimal" }),
  deleteTournoi: (slug) => sbAdmin("delete", "tournois", { slug }),
  getInscrits: (slug) => sb(`tournoi_inscriptions?tournoi_slug=eq.${encodeURIComponent(slug)}&order=date.asc&select=*`),
  addInscription: (d) => sb("tournoi_inscriptions", { method:"POST", body:JSON.stringify(d) }),
  deleteInscription: (tournoi_slug, joueur_id) => sb(`tournoi_inscriptions?tournoi_slug=eq.${encodeURIComponent(tournoi_slug)}&joueur_id=eq.${joueur_id}`, { method:"DELETE", prefer:"return=minimal" }),
  getPropositions: () => sb("propositions?order=date.desc&select=*"),
  addProposition: (d) => sb("propositions", { method:"POST", body:JSON.stringify(d) }),
  updateProposition: (id, d) => sbAdmin("update", "propositions", { id }, d),
  getAvis: (slug) => sb(`avis?bar_slug=eq.${encodeURIComponent(slug)}&order=date.desc&select=*`),
  addAvis: (d) => sb("avis", { method:"POST", body:JSON.stringify(d) }),
  updateAvis: (id, d) => sb(`avis?id=eq.${id}`, { method:"PATCH", body:JSON.stringify(d), prefer:"return=minimal" }),
  deleteAvis: (id) => sbAdmin("delete", "avis", { id }),
  getReactions: (slug) => sb(`reactions?bar_slug=eq.${encodeURIComponent(slug)}&select=*`).then(r => r?.[0]),
  getCibleReports: (slug) => sb(`bar_cible_reports?bar_slug=eq.${encodeURIComponent(slug)}&select=joueur_id`),
  addCibleReport: (d) => sb("bar_cible_reports", { method:"POST", body:JSON.stringify(d), prefer:"return=minimal" }),
  // Recommandations « Je recommande ce bar » — 1 par (bar, joueur), réversible (cf. bar_recommandations).
  getRecommandations: (slug) => sb(`bar_recommandations?bar_slug=eq.${encodeURIComponent(slug)}&select=joueur_id`).catch(()=>[]),
  addRecommandation: (d) => sb("bar_recommandations", { method:"POST", body:JSON.stringify(d), prefer:"return=minimal" }),
  removeRecommandation: (slug, jid) => sb(`bar_recommandations?bar_slug=eq.${encodeURIComponent(slug)}&joueur_id=eq.${jid}`, { method:"DELETE", prefer:"return=minimal" }),
  getSignalements: () => sb("signalements?order=date.desc&select=*"),
  addSignalement: (d) => sb("signalements", { method:"POST", body:JSON.stringify(d) }),
  updateSignalement: (id, d) => sbAdmin("update", "signalements", { id }, d),
  getPhotos: (slug) => sb(`photos?bar_slug=eq.${encodeURIComponent(slug)}&valide=eq.true&order=date.desc&select=*`),
  addPhoto: (d) => sb("photos", { method:"POST", body:JSON.stringify({ ...d, valide:false }) }),   // en attente de modération
  deletePhoto: (id) => sbAdmin("delete", "photos", { id }),
  getPhotosAsso: (slug) => sb(`photos_associations?asso_slug=eq.${encodeURIComponent(slug)}&valide=eq.true&order=date.desc&select=*`),
  addPhotoAsso: (d) => sb("photos_associations", { method:"POST", body:JSON.stringify({ ...d, valide:false }) }),
  deletePhotoAsso: (id) => sbAdmin("delete", "photos_associations", { id }),
  // Modération photos (admin)
  getPendingPhotos: () => sb(`photos?valide=eq.false&order=date.desc&select=*`),
  getPendingPhotosAsso: () => sb(`photos_associations?valide=eq.false&order=date.desc&select=*`),
  validatePhoto: (id) => sbAdmin("update", "photos", { id }, { valide:true }),
  validatePhotoAsso: (id) => sbAdmin("update", "photos_associations", { id }, { valide:true }),
};

// ── CONSTANTES ────────────────────────────────────────────────────────────────
// Vérification admin via RPC Supabase — le mot de passe n'est plus en clair
// dans le code. Le hash bcrypt est stocké côté serveur dans admin_credentials
// (RLS verrouillée, accessible uniquement via la fonction verify_admin_password)
const verifyAdminPassword = async (pw) => {
  try {
    const r = await sb("rpc/verify_admin_password", { method:"POST", body:JSON.stringify({ pw }) });
    return r === true;
  } catch { return false; }
};
const slugify = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"");
// \u00c9chappe le HTML \u2014 pour tout contenu utilisateur inject\u00e9 en innerHTML (popups Leaflet)
const escHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

// Comptes de test à exclure du « Joueur de la semaine » (et réutilisable ailleurs). Par pseudo.
const COMPTES_TEST = new Set(["Thomas", "Toto"]);

// Marqueurs Leaflet : icônes Lucide rendues en SVG inline (chaîne HTML, hors React).
const LM_PATHS = {
  beer: '<path d="M17 11h1a3 3 0 0 1 0 6h-1"/><path d="M9 12v6"/><path d="M13 12v6"/><path d="M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5Z"/><path d="M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  circle: '<circle cx="12" cy="12" r="10"/>',
};
const lmSvg = (name, { size = 18, color = "#fff", fill = "none", sw = 2.4, va } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${va != null ? ` style="vertical-align:${va}px"` : ""}>${LM_PATHS[name]}</svg>`;
// Parse un nombre fini ou null (n'\u00e9crase PAS une coordonn\u00e9e l\u00e9gitime de 0 comme `||null`)
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

const TYPES = [
  { v:"electronique", l:"⚡ Électronique", color:"#f97316" },
  { v:"traditionnel", l:"🎯 Traditionnel", color:"#60a5fa" },
  { v:"trad-auto", l:"🎯📊 Trad. auto-scoring", color:"#34d399" },
  { v:"les deux", l:"🎯⚡ Plusieurs types", color:"#a78bfa" },
];
const typeInfo = (v) => TYPES.find(t=>t.v===v) || TYPES[0];

const REACTIONS_LIST = [
  { id:"ambiance", emoji:"🎉", label:"Bonne ambiance" },
  { id:"equipement", emoji:"🎯", label:"Bon équipement" },
  { id:"accueil", emoji:"😊", label:"Accueil sympa" },
  { id:"accessibilite", emoji:"📍", label:"Facile d'accès" },
  { id:"soirees", emoji:"🏆", label:"Soirées régulières" },
  { id:"debutants", emoji:"🌱", label:"Idéal débutants" },
];

const VILLES_FR = {
  "paris":[48.8566,2.3522],"lyon":[45.7640,4.8357],"marseille":[43.2965,5.3698],"toulouse":[43.6047,1.4442],"nice":[43.7102,7.2620],"nantes":[47.2184,-1.5536],"bordeaux":[44.8378,-0.5792],"lille":[50.6292,3.0573],"strasbourg":[48.5734,7.7521],"rennes":[48.1173,-1.6778],"grenoble":[45.1885,5.7245],"montpellier":[43.6108,3.8767],"dijon":[47.3220,5.0415],"pau":[43.2951,-0.3708],"bayonne":[43.4929,-1.4748],"biarritz":[43.4832,-1.5586],"anglet":[43.4938,-1.5339],"hendaye":[43.3694,-1.7800],"saint-jean-de-luz":[43.3877,-1.6614],"cambo-les-bains":[43.3567,-1.3978],"nevers":[46.9897,3.1572],"mont-de-marsan":[43.8897,-0.5025],"dax":[43.7099,-1.0520],"reims":[49.2583,4.0317],"rouen":[49.4432,1.0993],"caen":[49.1829,-0.3707],"metz":[49.1193,6.1757],"nancy":[48.6921,6.1844],"perpignan":[42.6987,2.8956],"angers":[47.4784,-0.5632],"brest":[48.3904,-4.8861],"toulon":[43.1242,5.9280],"aix-en-provence":[43.5297,5.4474],"avignon":[43.9493,4.8055],"poitiers":[46.5802,0.3404],"la rochelle":[46.1591,-1.1520],"annecy":[45.8992,6.1294],"valence":[44.9334,4.8924],
};

// C importé depuis src/theme.js

// ── LEAFLET ───────────────────────────────────────────────────────────────────
// Coordonnées d'une commune française qu'on ne connaît pas d'avance.
// VILLES_FR ne contient que 38 grandes villes ; la France en compte ~35 000. Sans ça, taper
// « Larressore » ou « Magny-Cours » ne faisait RIEN sur la carte, sans le moindre message.
// On interroge l'annuaire officiel (api-adresse.data.gouv.fr) : gratuit, sans clé, communes FR.
// ⚠️ Cache en OBJET SIMPLE et pas en `new Map()` : l'icône `Map` de lucide-react est importée dans
// ce fichier et masque le Map natif (« Map is not a constructor » → page blanche).
const _geoVilles = {};
async function geocoderCommune(q, signal) {
  const cle = q.trim().toLowerCase();
  if (!cle || cle.length < 2) return null;
  if (Object.prototype.hasOwnProperty.call(_geoVilles, cle)) return _geoVilles[cle];
  try {
    const r = await fetch(
      `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(cle)}&type=municipality&limit=1`,
      { signal }
    );
    if (!r.ok) return null;
    const j = await r.json();
    const c = j?.features?.[0]?.geometry?.coordinates;           // [lng, lat] en GeoJSON
    const pos = Array.isArray(c) && c.length === 2 ? [c[1], c[0]] : null;
    _geoVilles[cle] = pos;                                        // on retient aussi les échecs (null)
    return pos;
  } catch { return null; }                                        // hors ligne / requête annulée
}

// Recherche d'ADRESSE (et pas seulement de commune) pour le formulaire « Proposer un bar ».
// Même annuaire officiel, gratuit et sans clé. On renvoie de quoi remplir le formulaire d'un
// coup : libellé, rue, code postal, ville et coordonnées.
async function chercherAdresse(q, signal) {
  const texte = (q || "").trim();
  if (texte.length < 3) return [];
  try {
    const r = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(texte)}&limit=5`, { signal });
    if (!r.ok) return [];
    const j = await r.json();
    return (j?.features || []).map((f) => {
      const p = f.properties || {}, c = f.geometry?.coordinates || [];
      // ⚠️ `name` vaut le nom de la RUE pour une adresse, mais le nom de la COMMUNE pour un
      // résultat de type « municipality ». Le recopier tel quel enregistrait des bars dont
      // l'adresse était « Bayonne · 64100 Bayonne », et posait le pin au centre du village.
      // On ne garde donc `rue` que pour une vraie adresse.
      const estAdresse = p.type === "housenumber" || p.type === "street";
      return {
        label: p.label || "", rue: estAdresse ? (p.name || "") : "",
        cp: p.postcode || "", ville: p.city || "",
        approx: !estAdresse,                       // commune/lieu-dit : position au centre
        lat: c[1] ?? null, lng: c[0] ?? null,
      };
    }).filter((a) => a.lat != null);
  } catch { return []; }
}

// Adresse correspondant à une position GPS (bouton « Je suis dans le bar »).
async function adresseDepuisPosition(lat, lng) {
  try {
    const r = await fetch(`https://api-adresse.data.gouv.fr/reverse/?lon=${lng}&lat=${lat}`);
    if (!r.ok) return null;
    const p = (await r.json())?.features?.[0]?.properties;
    return p ? { label:p.label || "", rue:p.name || "", cp:p.postcode || "", ville:p.city || "" } : null;
  } catch { return null; }
}

// Distance approximative entre deux points, en mètres (formule de Haversine).
// Sert à repérer les bars déjà enregistrés juste à côté de la position choisie.
function distanceM(aLat, aLng, bLat, bLng) {
  const R = 6371000, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat), dLng = rad(bLng - aLng);
  const x = Math.sin(dLat/2)**2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng/2)**2;
  return Math.round(2 * R * Math.asin(Math.sqrt(x)));
}

// Nom « nu » d'un bar, pour comparer sans se faire piéger : « Le Central », « Bar le Central »
// et « le central » doivent être reconnus comme le MÊME établissement. On enlève les accents,
// la ponctuation et les mots vides du début.
function nomNu(v) {
  return (v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(bar|pub|cafe|brasserie|le|la|les|l|du|de|des|chez|au|aux)\b/g, " ")
    .replace(/\s+/g, " ").trim();
}

// Deux noms designent-ils le meme etablissement ? On compare la version « nue », puis la meme
// sans aucune espace : sinon « A.C.D.C. » (qui devient « a c d c ») ne reconnaissait pas « ACDC ».
function memeNom(a, b) {
  const x = nomNu(a), y = nomNu(b);
  if (!x || !y) return false;
  return x === y || x.replace(/\s/g, "") === y.replace(/\s/g, "");
}

function LeafletMap({ bars=[], associations=[], tournois=[], onBarClick, onAssoClick, onTournoiClick, centerSlug=null, centerVille=null, height=400, barsActifs=[], userPos=null, recosParBar={} }) {
  const divRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const userMarkerRef = useRef(null);
  const [ready, setReady] = useState(!!window.L);

  useEffect(() => {
    if (window.L) { setReady(true); return; }
    if (!document.querySelector('script[src*="leaflet.min.js"]')) {  // évite la double-injection
      const css = document.createElement("link"); css.rel="stylesheet"; css.href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"; document.head.appendChild(css);
      const js = document.createElement("script"); js.src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"; document.head.appendChild(js);
    }
    const iv = setInterval(() => { if (window.L) { clearInterval(iv); setReady(true); } }, 120);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    if (!ready || !divRef.current || mapRef.current) return;
    // Nettoie une ancienne instance Leaflet sur le même div (évite les marqueurs fantômes)
    if (divRef.current._leaflet_id) {
      try { window.L.map(divRef.current).remove(); } catch(e) {}
      divRef.current._leaflet_id = undefined;
    }
    const map = window.L.map(divRef.current, { scrollWheelZoom:false }).setView([43.47,-1.52], 9);
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution:"© OpenStreetMap", maxZoom:19 }).addTo(map);
    mapRef.current = map;
    return () => { try { map.remove(); } catch(e) {} mapRef.current = null; };
  }, [ready]);

  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const L = window.L; const map = mapRef.current;
    markersRef.current.forEach(m => m.remove()); markersRef.current = [];
    const mkIcon = (iconHtml, bg, size=30, badge=false, recoCount=0) => {
      const activeDot = badge ? `<span style="position:absolute;top:-3px;left:-3px;background:#22c55e;border-radius:50%;width:12px;height:12px;border:2px solid #0f0f0f"></span>` : "";
      const recoBadge = recoCount > 0 ? `<span style="position:absolute;top:-7px;right:-7px;min-width:18px;height:18px;padding:0 4px;box-sizing:border-box;background:#f97316;color:#fff;border:2px solid #fff;border-radius:9px;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;line-height:1;box-shadow:0 1px 5px rgba(0,0,0,0.55)">${recoCount}</span>` : "";
      return L.divIcon({ className:"", html:`<div style="width:${size}px;height:${size}px;background:${bg};border:3px solid rgba(255,255,255,0.4);border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.5);cursor:pointer;position:relative">${iconHtml}${activeDot}${recoBadge}</div>`, iconSize:[size,size], iconAnchor:[size/2,size/2] });
    };
    // ── Marqueurs en IMAGE (une goutte dessinée, plus un rond) : bars et associations ──
    // Ce ne sont plus des ronds, et ça change trois choses :
    //  1. l'ancre descend au BAS de l'image — c'est la POINTE qui désigne l'endroit, alors
    //     qu'un rond, lui, se centre dessus ;
    //  2. le popup doit s'ouvrir au-dessus de la tête, sinon il sort de la pointe et recouvre
    //     le pin (`popupAnchor` se compte à partir de l'ancre, donc -h) ;
    //  3. les pastilles se posent sur la TÊTE et pas au coin de l'image : en haut à gauche
    //     d'une goutte il n'y a que du vide, la pastille flotterait toute seule.
    // La tête est un disque de diamètre = la largeur ; `tete` dit à quelle fraction de la
    // hauteur se trouve son centre (mesuré sur chaque image), et les pastilles se posent
    // dessus à 45°. Une image mise en avant ne peut pas s'inverser en blanc comme un rond :
    // elle grossit et reçoit un halo de sa propre couleur.
    const PIN_BAR  = { src:"/carte/pin-bar.webp",         ratio:219/132, tete:0.301, halo:"#f97316" };
    const PIN_ASSO = { src:"/carte/pin-association.webp", ratio:222/132, tete:0.292, halo:"#3b82f6" };
    const mkPin = (pin, w, { actif = false, reco = 0, phare = false } = {}) => {
      const h = Math.round(w * pin.ratio);
      const cx = w / 2, cy = pin.tete * h, d = 0.354 * w;
      const pastilleVerte = actif
        ? `<span style="position:absolute;left:${(cx-d-6).toFixed(1)}px;top:${(cy-d-6).toFixed(1)}px;width:12px;height:12px;box-sizing:border-box;background:#22c55e;border:2px solid #0f0f0f;border-radius:50%"></span>` : "";
      const pastilleReco = reco > 0
        ? `<span style="position:absolute;left:${(cx+d-9).toFixed(1)}px;top:${(cy-d-9).toFixed(1)}px;min-width:18px;height:18px;padding:0 4px;box-sizing:border-box;background:#f97316;color:#fff;border:2px solid #fff;border-radius:9px;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;line-height:1;box-shadow:0 1px 5px rgba(0,0,0,0.55)">${reco}</span>` : "";
      return L.divIcon({
        className:"", iconSize:[w,h], iconAnchor:[cx,h], popupAnchor:[0,-h+6],
        html:`<div style="width:${w}px;height:${h}px;position:relative;cursor:pointer"><img src="${pin.src}" width="${w}" height="${h}" alt="" style="display:block;width:100%;height:100%${phare?`;filter:drop-shadow(0 0 7px ${pin.halo})`:""}">${pastilleVerte}${pastilleReco}</div>`,
      });
    };
    const popup = (html) => `<div style="font-family:Inter,sans-serif;min-width:160px;color:#111111;background:#ffffff">${html}</div>`;
    // Boutons de popup liés via popupopen (plus d'onclick inline ni de global window.__dp*)
    const mkBtn = (color) => `<button data-dpgo="1" style="margin-top:8px;background:${color};color:#fff;border:none;border-radius:6px;padding:9px 14px;cursor:pointer;font-size:12px;font-weight:600">Voir →</button>`;
    const bindGo = (m, cb, slug) => { if (!cb) return; m.on("popupopen", e => { const b = e.popup.getElement()?.querySelector("[data-dpgo]"); if (b) b.onclick = () => cb(slug); }); };
    bars.forEach(bar => {
      if (bar.lat == null || bar.lng == null) return;
      const isHL = bar.slug===centerSlug; const isActif = barsActifs.includes(bar.slug);
      const m = L.marker([bar.lat,bar.lng], { icon:mkPin(PIN_BAR, isHL?38:30, { actif:isActif, reco:recosParBar[bar.slug]||0, phare:isHL }) }).addTo(map);
      m.bindPopup(popup(`<strong>${escHtml(bar.nom)}</strong><br><span style="color:#555;font-size:12px">${lmSvg("pin",{size:11,color:"#555",va:-2})} ${escHtml(bar.ville)}</span>${isActif?`<br><span style="color:#16a34a;font-size:11px">${lmSvg("circle",{size:9,color:"#16a34a",fill:"#16a34a",va:-1})} Joueurs ce soir</span>`:""}<br>${mkBtn("#f97316")}`));
      bindGo(m, onBarClick, bar.slug);
      markersRef.current.push(m);
    });
    associations.forEach(asso => {
      if (asso.lat == null || asso.lng == null) return;
      const estHL = asso.slug===centerSlug;
      const m = L.marker([asso.lat,asso.lng], { icon:mkPin(PIN_ASSO, estHL?36:28, { phare:estHL }) }).addTo(map);
      m.bindPopup(popup(`<strong>${escHtml(asso.nom)}</strong><br><span style="color:#555;font-size:12px">${lmSvg("pin",{size:11,color:"#555",va:-2})} ${escHtml(asso.ville)}</span>${onAssoClick?"<br>"+mkBtn("#7c3aed"):""}`));
      bindGo(m, onAssoClick, asso.slug);
      markersRef.current.push(m);
    });
    tournois.forEach(t => {
      if (t.lat == null || t.lng == null) return;
      const m = L.marker([t.lat,t.lng], { icon:mkIcon(lmSvg("trophy",{size:15,color:"#3b1f00"}),C.yellow,30) }).addTo(map);
      m.bindPopup(popup(`<strong>${escHtml(t.nom)}</strong><br><span style="color:#555;font-size:12px">${lmSvg("pin",{size:11,color:"#555",va:-2})} ${escHtml(t.ville)}</span>${onTournoiClick?"<br>"+mkBtn("#f59e0b"):""}`));
      bindGo(m, onTournoiClick, t.slug);
      markersRef.current.push(m);
    });
    if (centerSlug) { const all=[...bars,...associations,...tournois].find(x=>x.slug===centerSlug); if(all?.lat) map.flyTo([all.lat,all.lng],15,{duration:0.8}); }
  }, [ready, bars, associations, tournois, centerSlug, barsActifs, recosParBar]);

  useEffect(() => {
    if (!ready || !mapRef.current || !centerVille || centerVille.trim().length < 2) return;
    const L = window.L; const map = mapRef.current;
    const ctrl = new AbortController(); // annule la recherche de commune si on retape entre-temps
    const timer = setTimeout(() => {
      map.invalidateSize();
      const q = centerVille.toLowerCase().trim();
      const all = [...bars,...associations,...tournois].filter(x=>x.lat&&x.lng&&x.ville?.toLowerCase().includes(q));
      if (all.length===1) { map.flyTo([all[0].lat,all[0].lng],14,{duration:0.8}); return; }
      if (all.length>1) { map.flyToBounds(window.L.latLngBounds(all.map(x=>[x.lat,x.lng])),{padding:[60,60],duration:0.8,maxZoom:14}); return; }
      const found = Object.entries(VILLES_FR).find(([k])=>k.includes(q)||q.includes(k));
      if (found) { map.flyTo(found[1],13,{duration:0.8}); return; }
      // Village inconnu de la liste : on demande ses coordonnées à l'annuaire officiel des communes.
      geocoderCommune(q, ctrl.signal).then(pos => {
        if (pos && mapRef.current && !ctrl.signal.aborted) mapRef.current.flyTo(pos, 13, { duration: 0.8 });
      });
    }, 400);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [ready, centerVille, bars, associations, tournois]);

  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const L = window.L; const map = mapRef.current;
    if (userMarkerRef.current) { userMarkerRef.current.remove(); userMarkerRef.current=null; }
    if (!userPos) return;
    const icon = L.divIcon({ className:"", html:`<div style="width:22px;height:22px;background:#60a5fa;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.5);position:relative"><div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:8px;height:8px;background:#fff;border-radius:50%"></div></div>`, iconSize:[22,22], iconAnchor:[11,11] });
    const m = L.marker([userPos.lat,userPos.lng],{icon,zIndexOffset:1000}).addTo(map);
    m.bindPopup(`<div style="font-family:Inter,sans-serif;color:#111;font-size:12px;font-weight:600">${lmSvg("pin",{size:11,color:"#111",va:-2})} Vous êtes ici</div>`);
    userMarkerRef.current = m;
    map.flyTo([userPos.lat,userPos.lng],13,{duration:0.8});
  }, [ready, userPos]);

  useEffect(() => { const t = setTimeout(()=>mapRef.current?.invalidateSize(),100); return () => clearTimeout(t); }, [ready]);   // page quittée avant : rien à faire

  return (
    <div style={{ position:"relative", height, borderRadius:12, overflow:"hidden", border:`1px solid ${C.border}` }}>
      {!ready && <div style={{ position:"absolute",inset:0,background:"#1a1f2e",display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",gap:10,zIndex:10 }}><EmoIcon e="🗺️" size={36} color={C.muted}/><span style={{ color:C.muted,fontSize:14 }}>Chargement de la carte…</span></div>}
      <div ref={divRef} style={{ width:"100%", height:"100%", isolation:"isolate" }} />
    </div>
  );
}

// ── UI DE BASE ────────────────────────────────────────────────────────────────
const Badge = ({ children, color=C.accent }) => <span style={{ background:color+"22",color,border:`1px solid ${color}44`,borderRadius:20,padding:"2px 10px",fontSize:11,fontWeight:600,whiteSpace:"nowrap" }}>{children}</span>;

const Btn = ({ children, onClick, variant="primary", style={}, disabled=false }) => {
  const variants = {
    primary:{ background:C.accent, color:"#0B0B0F", WebkitTextFillColor:"#0B0B0F", border:"none" },
    ghost:{ background:"transparent", color:C.accent, border:`1px solid ${C.accent}` },
    dark:{ background:C.card, color:C.text, border:`1px solid ${C.border}` },
    danger:{ background:"#7f1d1d", color:C.red, border:`1px solid ${C.red}44` },
    success:{ background:"#14532d", color:C.green, border:`1px solid ${C.green}44` },
    yellow:{ background:"#78350f", color:C.yellow, border:`1px solid ${C.yellow}44` },
  };
  const variantStyle = variants[variant];
  const disabledStyle = disabled ? { background:"#2a2a33", color:"#B9B6B1", WebkitTextFillColor:"#B9B6B1", border:"1px solid #3d3d48" } : {};
  return <button onClick={disabled?undefined:onClick} style={{ cursor:disabled?"not-allowed":"pointer",borderRadius:8,fontWeight:600,fontSize:14,padding:"10px 20px",transition:"all .15s",touchAction:"manipulation",minHeight:40,display:"inline-flex",alignItems:"center",justifyContent:"center",gap:7,...variantStyle,...disabledStyle,...style,...(style.color&&!disabled?{WebkitTextFillColor:style.color}:{}) }}>{typeof children==="string"?<EmoText s={children}/>:children}</button>;
};

// ⚠️ `width:100%` + `boxSizing:border-box` OBLIGATOIRES, et `minWidth:0` sur l'enveloppe.
// Sans eux, un <input> garde sa largeur naturelle (~20 caractères + les marges = 221 px) : dans
// une grille « 1fr 1fr » sur un écran de 375 px, deux champs côte à côte réclamaient 455 px et
// la page se décalait de gauche à droite. Mesuré sur « Proposer un bar » : page à 491 px.
// `erreur` : bordure rouge quand le champ manque, pour qu'on voie LEQUEL sans chercher.
const Field = ({ label, value, onChange, placeholder, type="text", as="input", options, erreur=false }) => {
  const base = {
    width:"100%", boxSizing:"border-box",
    background:C.card, border:`1px solid ${erreur ? C.red : C.border}`, borderRadius:8,
    padding:"10px 14px", color:C.text, fontSize:14,
    ...(erreur ? { boxShadow:`0 0 0 2px ${C.red}22` } : null),
  };
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:6, minWidth:0 }}>
      {label && <label style={{ fontSize:13, fontWeight:500, color: erreur ? C.red : C.muted }}>{label}</label>}
      {as==="select"
        ? <select value={value} onChange={e=>onChange(e.target.value)} style={base}>{options.map(o=><option key={o.v} value={o.v}>{o.l}</option>)}</select>
        : as==="textarea"
        ? <textarea value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} rows={4} style={{ ...base, resize:"vertical" }}/>
        : <input type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} style={base}/>}
    </div>
  );
};

const Spinner = () => <div style={{ display:"flex",alignItems:"center",justifyContent:"center",padding:40 }}><div style={{ width:32,height:32,border:`3px solid ${C.border}`,borderTop:`3px solid ${C.accent}`,borderRadius:"50%",animation:"spin 0.8s linear infinite" }}/></div>;

// ── HAVERSINE ─────────────────────────────────────────────────────────────────
const haversine = (lat1,lon1,lat2,lon2) => {
  const R=6371, dLat=(lat2-lat1)*Math.PI/180, dLon=(lon2-lon1)*Math.PI/180;
  const a=Math.sin(dLat/2)**2+Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
};

// ── BAR CARD ──────────────────────────────────────────────────────────────────
const BarCard = ({ bar, onClick, barsActifs=[], dist }) => {
  const ti = typeInfo(bar.type); const isActif = barsActifs.includes(bar.slug);
  return (
    <div onClick={onClick}
      style={{ background:C.card, border:`1px solid ${isActif?C.green:C.border}`, borderRadius:14, padding:"13px 16px", cursor:"pointer", display:"flex", alignItems:"center", gap:14, transition:"all .15s" }}
      onMouseEnter={e=>{ e.currentTarget.style.borderColor=C.accent; e.currentTarget.style.background="#1f1f1f"; }}
      onMouseLeave={e=>{ e.currentTarget.style.borderColor=isActif?C.green:C.border; e.currentTarget.style.background=C.card; }}>
      {/* Icône type */}
      <div style={{ width:46,height:46,borderRadius:12,background:ti.color+"18",border:`1px solid ${ti.color}33`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,flexShrink:0 }}><EmoIcon e="🍺" size={22} color={ti.color}/></div>
      {/* Infos */}
      <div style={{ flex:1,minWidth:0 }}>
        <div style={{ display:"flex",alignItems:"center",gap:7,flexWrap:"wrap",marginBottom:3 }}>
          <span style={{ fontWeight:700,fontSize:15,color:C.text }}>{bar.nom}</span>
          {bar.verifie&&<EmoIcon e="✅" size={12} color={C.green}/>}
          {isActif&&<span style={{ background:C.green+"22",color:C.green,fontSize:10,padding:"1px 8px",borderRadius:20,fontWeight:700 }}><EmoText s="🟢 Ce soir" size={9} gap={4}/></span>}
        </div>
        <div style={{ color:C.muted,fontSize:12,marginBottom:6 }}>
          {bar.ville}{bar.adresse?` · ${bar.adresse}`:""}
        </div>
        <div style={{ display:"flex",gap:5,flexWrap:"wrap" }}>
          {bar.cibles != null && <span style={{ background:"#a78bfa18",color:"#a78bfa",border:"1px solid #a78bfa33",fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:600,display:"inline-flex",alignItems:"center",gap:3 }}><EmoIcon e="🎯" size={10}/>{bar.cibles} cible{bar.cibles>1?"s":""}</span>}
          {bar.tournois&&<span style={{ background:C.green+"18",color:C.green,border:`1px solid ${C.green}33`,fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:600 }}><EmoText s="🏆 Tournois" size={9} gap={4}/></span>}
          {bar.association&&<span style={{ background:"#7c3aed18",color:"#a78bfa",border:"1px solid #7c3aed33",fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:600 }}><EmoText s="👥 Asso" size={9} gap={4}/></span>}
          <span style={{ background:ti.color+"18",color:ti.color,border:`1px solid ${ti.color}33`,fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:600 }}>{ti.l}</span>
        </div>
      </div>
      {/* Distance + CTA */}
      <div style={{ display:"flex",flexDirection:"column",alignItems:"flex-end",gap:7,flexShrink:0 }}>
        {dist!=null&&<span style={{ color:"#60a5fa",fontWeight:700,fontSize:14,lineHeight:1 }}>{dist<1?(dist*1000).toFixed(0)+" m":dist.toFixed(1)+" km"}</span>}
        <span style={{ background:C.accent,color:"#fff",padding:"6px 13px",borderRadius:8,fontSize:12,fontWeight:700,letterSpacing:.3 }}>Voir →</span>
      </div>
    </div>
  );
};

// ── GALERIE ───────────────────────────────────────────────────────────────────
const GalerieSection = ({ slug, type="bar", isAdmin }) => {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lightbox, setLightbox] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [pseudo, setPseudo] = useState("");
  const fileRef = useRef(null);
  const getPhotos = type==="bar" ? ()=>db.getPhotos(slug) : ()=>db.getPhotosAsso(slug);
  const addPhoto = type==="bar" ? d=>db.addPhoto({...d,bar_slug:slug}) : d=>db.addPhotoAsso({...d,asso_slug:slug});
  const deletePhoto = type==="bar" ? db.deletePhoto : db.deletePhotoAsso;
  const MAX_PHOTOS = 6;
  useEffect(()=>{ getPhotos().then(p=>{setPhotos(p||[]);setLoading(false);}).catch(()=>setLoading(false)); },[slug]);
  const handleFile = async (e) => {
    const files = Array.from(e.target.files); if (!files.length) return;
    const remaining = MAX_PHOTOS - photos.length; if (remaining<=0) return;
    setUploading(true);
    for (const file of files.slice(0,remaining)) {
      await new Promise(res=>{
        const reader = new FileReader();
        reader.onload = async ev => {
          const img = new Image();
          img.onload = async () => {
            const MAX=900; let w=img.width,h=img.height; if(w>MAX){h=Math.round(h*MAX/w);w=MAX;}
            const canvas=document.createElement("canvas"); canvas.width=w; canvas.height=h; canvas.getContext("2d").drawImage(img,0,0,w,h);
            try { const r=await addPhoto({pseudo:pseudo.trim()||"Anonyme",data:canvas.toDataURL("image/jpeg",0.7),date:Date.now()}); if(r?.[0]) setPhotos(p=>[r[0],...p]); } catch{}
            res();
          }; img.src=ev.target.result;
        }; reader.readAsDataURL(file);
      });
    }
    setUploading(false); e.target.value="";
  };
  return (
    <div style={{ marginBottom:24 }}>
      <h3 style={{ fontWeight:700,fontSize:16,marginBottom:14,color:C.accent }}><EmoText s="📸 Photos de la communauté" size={15}/></h3>
      {lightbox!==null&&(
        <div onClick={()=>setLightbox(null)} style={{ position:"fixed",inset:0,background:"#000d",zIndex:1000,display:"flex",alignItems:"center",justifyContent:"center",cursor:"zoom-out" }}>
          <div style={{ position:"relative",maxWidth:"90vw" }}>
            <img src={photos[lightbox]?.data} alt="" style={{ maxWidth:"90vw",maxHeight:"85vh",borderRadius:10,objectFit:"contain" }}/>
            <div style={{ textAlign:"center",color:"#aaa",fontSize:12,marginTop:8,display:"flex",alignItems:"center",justifyContent:"center",gap:4 }}><EmoIcon e="📷" size={11}/>{photos[lightbox]?.pseudo}</div>
            {photos.length>1&&<>
              <button onClick={e=>{e.stopPropagation();setLightbox((lightbox-1+photos.length)%photos.length);}} style={{ position:"absolute",left:-44,top:"50%",transform:"translateY(-50%)",background:"#fff2",border:"none",color:"#fff",fontSize:24,cursor:"pointer",borderRadius:6,padding:"4px 10px" }}>‹</button>
              <button onClick={e=>{e.stopPropagation();setLightbox((lightbox+1)%photos.length);}} style={{ position:"absolute",right:-44,top:"50%",transform:"translateY(-50%)",background:"#fff2",border:"none",color:"#fff",fontSize:24,cursor:"pointer",borderRadius:6,padding:"4px 10px" }}>›</button>
            </>}
          </div>
        </div>
      )}
      <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:18,marginBottom:14 }}>
        <p style={{ fontSize:13,color:C.muted,marginBottom:10 }}>Partagez vos photos ({photos.length}/{MAX_PHOTOS})</p>
        <div style={{ display:"flex",gap:10,flexWrap:"wrap",alignItems:"center" }}>
          <input value={pseudo} onChange={e=>setPseudo(e.target.value)} placeholder="Votre pseudo" style={{ flex:1,minWidth:130,background:"#111",border:`1px solid ${C.border}`,borderRadius:8,padding:"8px 12px",color:C.text,fontSize:13 }}/>
          <input ref={fileRef} type="file" accept="image/*" multiple style={{ display:"none" }} onChange={handleFile}/>
          <Btn onClick={()=>fileRef.current?.click()} variant="ghost" style={{ fontSize:13,padding:"8px 16px" }} disabled={uploading||photos.length>=MAX_PHOTOS}><EmoText s={photos.length>=MAX_PHOTOS?"🚫 Maximum":uploading?"⏳ Envoi…":"📷 Ajouter"}/></Btn>
        </div>
      </div>
      {loading?<Spinner/>:photos.length===0
        ?<div style={{ textAlign:"center",padding:"28px",background:C.card,border:`1px dashed ${C.border}`,borderRadius:12 }}><div style={{ marginBottom:8,display:"flex",justifyContent:"center" }}><EmoIcon e="📷" size={32} color={C.muted}/></div><p style={{ color:C.muted,fontSize:13 }}>Aucune photo pour l'instant.</p></div>
        :<div style={{ columns:"repeat(auto-fill, minmax(140px, 1fr))",gap:10 }}>
          {photos.map((p,i)=>(
            <div key={p.id} style={{ breakInside:"avoid",marginBottom:10,position:"relative",borderRadius:10,overflow:"hidden",cursor:"zoom-in",border:`1px solid ${C.border}` }} onClick={()=>setLightbox(i)}>
              <img src={p.data} alt="" style={{ width:"100%",display:"block" }}/>
              <div style={{ position:"absolute",bottom:0,left:0,right:0,background:"linear-gradient(transparent,#000a)",padding:"14px 8px 5px",fontSize:11,color:"#ccc",display:"flex",alignItems:"center",gap:4 }}><EmoIcon e="📷" size={11}/>{p.pseudo}</div>
              {isAdmin&&<button onClick={e=>{e.stopPropagation();deletePhoto(p.id);setPhotos(x=>x.filter(y=>y.id!==p.id));}} style={{ position:"absolute",top:5,right:5,background:"#000a",border:"none",color:C.red,cursor:"pointer",borderRadius:5,padding:"2px 6px",fontSize:11 }}><EmoIcon e="🗑" size={12}/></button>}
            </div>
          ))}
        </div>}
    </div>
  );
};

// ── AVIS ──────────────────────────────────────────────────────────────────────
const AvisSection = ({ barSlug, isAdmin }) => {
  const [avis, setAvis] = useState([]);
  const [reactions, setReactions] = useState({});
  const [form, setForm] = useState({ pseudo:"", texte:"", reactions:[] });
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(()=>{
    Promise.all([db.getAvis(barSlug).then(a=>(a||[]).filter(x=>x.valide===true)),db.getReactions(barSlug)])
      .then(([a,r])=>{ setAvis(a); setReactions(r?.counts||{}); setLoading(false); }).catch(()=>setLoading(false));
  },[barSlug]);
  const toggleR = id => setForm(f=>({...f,reactions:f.reactions.includes(id)?f.reactions.filter(r=>r!==id):[...f.reactions,id]}));
  const submit = async () => {
    if (!form.texte.trim() && form.reactions.length===0) return;
    // 🔒 Validation longueur
    if (form.texte.length > 1000) {
      window.dpToast?.("Avis trop long (max 1000 caractères)", "warning");
      return;
    }
    if (form.pseudo.length > 50) {
      window.dpToast?.("Pseudo trop long (max 50 caractères)", "warning");
      return;
    }
    try {
      await db.addAvis({ bar_slug:barSlug,pseudo:form.pseudo.trim()||"Anonyme",texte:form.texte.trim(),reactions:form.reactions,date:Date.now(),signale:false,valide:false });
      setForm({pseudo:"",texte:"",reactions:[]}); setSent(true); setTimeout(()=>setSent(false),3000);
      window.dpToast?.("Avis envoyé, en attente de modération", "success");
    } catch {
      window.dpToast?.("Erreur lors de l'envoi de l'avis", "error");
    }
  };
  return (
    <div style={{ marginBottom:20 }}>
      <h3 style={{ fontWeight:700,fontSize:16,marginBottom:14,color:C.accent }}><EmoText s="💬 Avis de la communauté" size={15}/></h3>
      {Object.values(reactions).some(v=>v>0)&&(
        <div style={{ display:"flex",gap:8,flexWrap:"wrap",marginBottom:14 }}>
          {REACTIONS_LIST.filter(r=>reactions[r.id]>0).map(r=>(
            <div key={r.id} style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:20,padding:"5px 12px",display:"flex",alignItems:"center",gap:6,fontSize:13 }}>
              <EmoIcon e={r.emoji} size={13} color={C.accent} style={{verticalAlign:"-2px"}}/><span style={{ color:C.muted }}>{r.label}</span>
              <span style={{ background:C.accent+"33",color:C.accent,borderRadius:10,padding:"1px 7px",fontSize:11,fontWeight:700 }}>{reactions[r.id]}</span>
            </div>
          ))}
        </div>
      )}
      <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:18,marginBottom:14 }}>
        <div style={{ display:"flex",gap:8,flexWrap:"wrap",marginBottom:10 }}>
          {REACTIONS_LIST.map(r=><button key={r.id} onClick={()=>toggleR(r.id)} style={{ background:form.reactions.includes(r.id)?C.accent+"33":"#111",border:`1px solid ${form.reactions.includes(r.id)?C.accent:C.border}`,borderRadius:20,padding:"5px 11px",cursor:"pointer",fontSize:12,color:form.reactions.includes(r.id)?C.accent:C.muted,display:"flex",alignItems:"center",gap:5 }}><EmoIcon e={r.emoji} size={12} style={{verticalAlign:"-2px",marginRight:4}}/>{r.label}</button>)}
        </div>
        <textarea value={form.texte} onChange={e=>setForm(f=>({...f,texte:e.target.value.slice(0,1000)}))} placeholder="Votre commentaire (max 1000 caractères)…" rows={3} maxLength={1000} style={{ width:"100%",background:"#111",border:`1px solid ${C.border}`,borderRadius:8,padding:"9px 12px",color:C.text,fontSize:13,resize:"vertical",marginBottom:4 }}/>
        <div style={{ fontSize:10, color: form.texte.length > 900 ? C.red : C.muted, textAlign:"right", marginBottom:10 }}>{form.texte.length}/1000</div>
        <div style={{ display:"flex",gap:10,alignItems:"center",flexWrap:"wrap" }}>
          <input value={form.pseudo} onChange={e=>setForm(f=>({...f,pseudo:e.target.value}))} placeholder="Pseudo (optionnel)" style={{ flex:1,minWidth:130,background:"#111",border:`1px solid ${C.border}`,borderRadius:8,padding:"8px 12px",color:C.text,fontSize:13 }}/>
          <Btn onClick={submit} style={{ fontSize:13,padding:"8px 18px" }} disabled={!form.texte.trim()&&form.reactions.length===0}><EmoText s={sent?"✅ Envoyé !":"Publier →"}/></Btn>
        </div>
        {sent&&<p style={{ color:C.muted,fontSize:12,marginTop:8 }}>Avis en attente de modération.</p>}
      </div>
      {loading?<Spinner/>:avis.length===0?<p style={{ color:C.muted,fontSize:13 }}>Aucun avis pour l'instant.</p>
      :avis.map(a=>(
        <div key={a.id} style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:10,padding:14,marginBottom:10 }}>
          <div style={{ display:"flex",justifyContent:"space-between",marginBottom:6,flexWrap:"wrap",gap:6 }}>
            <span style={{ fontWeight:600,fontSize:13,display:"inline-flex",alignItems:"center",gap:4 }}><EmoIcon e="👤" size={12}/>{a.pseudo}</span>
            <span style={{ color:C.muted,fontSize:11 }}>{new Date(a.date).toLocaleDateString("fr-FR",{day:"2-digit",month:"short",year:"numeric"})}</span>
          </div>
          {a.reactions?.length>0&&<div style={{ display:"flex",gap:6,flexWrap:"wrap",marginBottom:6 }}>{a.reactions.map(rid=>{const r=REACTIONS_LIST.find(x=>x.id===rid);return r?<span key={rid} style={{ background:C.accent+"22",color:C.accent,borderRadius:20,padding:"2px 9px",fontSize:11 }}><EmoIcon e={r.emoji} size={12} style={{verticalAlign:"-2px",marginRight:4}}/>{r.label}</span>:null;})}</div>}
          {a.texte&&<p style={{ color:"#cbd5e1",fontSize:13,lineHeight:1.6,marginBottom:6 }}>{a.texte}</p>}
          <div style={{ display:"flex",gap:8 }}>
            {!isAdmin&&<button onClick={()=>{db.updateAvis(a.id,{signale:true});}} style={{ background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:11,padding:0 }}><EmoIcon e="⚠️" size={11} style={{verticalAlign:"-2px",marginRight:3}}/>Signaler</button>}
            {isAdmin&&<button onClick={()=>{db.deleteAvis(a.id);setAvis(x=>x.filter(y=>y.id!==a.id));}} style={{ background:"none",border:`1px solid ${C.red}44`,borderRadius:6,color:C.red,cursor:"pointer",fontSize:11,padding:"2px 8px" }}><EmoIcon e="🗑" size={12}/></button>}
          </div>
        </div>
      ))}
    </div>
  );
};

// ── AVIS ADMIN ────────────────────────────────────────────────────────────────
const AvisAdminSection = () => {
  const [avis, setAvis] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(()=>{
    fetch(`${SB_URL}/rest/v1/avis?valide=eq.false&order=date.desc&select=*`,{ headers:{ "apikey":SB_KEY,"Authorization":`Bearer ${SB_KEY}` } })
      .then(r=>r.json()).then(a=>{ setAvis(a||[]); setLoading(false); }).catch(()=>setLoading(false));
  },[]);
  const valider = async (id) => {
    await fetch(`${SB_URL}/rest/v1/avis?id=eq.${id}`,{ method:"PATCH",headers:{ "apikey":SB_KEY,"Authorization":`Bearer ${SB_KEY}`,"Content-Type":"application/json","Prefer":"return=minimal" },body:JSON.stringify({valide:true}) });
    setAvis(x=>x.filter(y=>y.id!==id));
  };
  return (
    <div>
      <h3 style={{ fontWeight:700,fontSize:16,marginBottom:14,color:C.yellow }}><EmoText s="💬 Avis en attente" size={15}/> ({avis.length})</h3>
      {loading?<Spinner/>:avis.length===0?<p style={{ color:C.muted,textAlign:"center",padding:30 }}><EmoText s="✅ Aucun avis en attente."/></p>
      :avis.map(a=>(
        <div key={a.id} style={{ background:C.card,border:`1px solid ${C.yellow}33`,borderRadius:10,padding:14,marginBottom:10 }}>
          <div style={{ display:"flex",justifyContent:"space-between",marginBottom:6,flexWrap:"wrap" }}>
            <span style={{ fontWeight:600,fontSize:13,display:"inline-flex",alignItems:"center",gap:4 }}><EmoIcon e="👤" size={12}/>{a.pseudo} — <span style={{ color:C.muted,fontSize:11 }}>{a.bar_slug}</span></span>
            <span style={{ color:C.muted,fontSize:11 }}>{new Date(a.date).toLocaleDateString("fr-FR")}</span>
          </div>
          {a.texte&&<p style={{ color:"#cbd5e1",fontSize:13,background:"#111",padding:"8px 12px",borderRadius:8,marginBottom:8 }}>{a.texte}</p>}
          <div style={{ display:"flex",gap:8 }}>
            <Btn variant="success" onClick={()=>valider(a.id)} style={{ fontSize:12,padding:"6px 14px" }}><EmoText s="✅ Valider"/></Btn>
            <Btn variant="danger" onClick={()=>{db.deleteAvis(a.id);setAvis(x=>x.filter(y=>y.id!==a.id));}} style={{ fontSize:12,padding:"6px 14px" }}><EmoText s="🗑 Supprimer"/></Btn>
          </div>
        </div>
      ))}
    </div>
  );
};

// ── MODÉRATION PHOTOS (admin) ─────────────────────────────────────────────────
const AdminPhotos = () => {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.all([ db.getPendingPhotos().catch(()=>[]), db.getPendingPhotosAsso().catch(()=>[]) ])
      .then(([p, pa]) => {
        const all = [ ...(p||[]).map(x=>({...x,_kind:"bar"})), ...(pa||[]).map(x=>({...x,_kind:"asso"})) ]
          .sort((a,b)=>(b.date||0)-(a.date||0));
        setPhotos(all); setLoading(false);
      }).catch(()=>setLoading(false));
  }, []);
  const drop = (ph) => setPhotos(x => x.filter(y => !(y.id===ph.id && y._kind===ph._kind)));
  const valider = async (ph) => { try { await (ph._kind==="asso"?db.validatePhotoAsso(ph.id):db.validatePhoto(ph.id)); drop(ph); } catch(e){ await alerter("Erreur : "+e.message); } };
  const rejeter = async (ph) => { if(!(await confirmer("Rejeter (supprimer) cette photo ?")))return; try { await (ph._kind==="asso"?db.deletePhotoAsso(ph.id):db.deletePhoto(ph.id)); drop(ph); } catch(e){ await alerter("Erreur : "+e.message); } };
  return (
    <div>
      <h3 style={{ fontWeight:700,fontSize:16,marginBottom:14,color:C.yellow }}><EmoText s="📸 Photos en attente" size={15}/> ({photos.length})</h3>
      {loading ? <Spinner/> : photos.length===0 ? <p style={{ color:C.muted,textAlign:"center",padding:30 }}><EmoText s="✅ Aucune photo en attente."/></p>
      : <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(150px,1fr))", gap:12 }}>
          {photos.map(ph=>(
            <div key={ph._kind+ph.id} style={{ background:C.card,border:`1px solid ${C.yellow}33`,borderRadius:10,overflow:"hidden" }}>
              <img src={ph.data} alt={`Photo soumise — ${ph._kind==="asso"?ph.asso_slug:ph.bar_slug}`} style={{ width:"100%",height:120,objectFit:"cover",display:"block" }}/>
              <div style={{ padding:8 }}>
                <div style={{ fontSize:10,color:C.muted,marginBottom:6,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>{ph._kind==="asso"?"🫂 ":"🍺 "}{ph._kind==="asso"?ph.asso_slug:ph.bar_slug} · {ph.pseudo||"?"}</div>
                <div style={{ display:"flex",gap:6 }}>
                  <Btn variant="success" onClick={()=>valider(ph)} style={{ fontSize:12,padding:"5px 0",flex:1 }}><EmoIcon e="✅" size={14}/></Btn>
                  <Btn variant="danger" onClick={()=>rejeter(ph)} style={{ fontSize:12,padding:"5px 0",flex:1 }}><EmoIcon e="🗑" size={14}/></Btn>
                </div>
              </div>
            </div>
          ))}
        </div>}
    </div>
  );
};

// ── SIGNALEMENT ───────────────────────────────────────────────────────────────
const SignalForm = ({ barSlug, barNom, onClose }) => {
  const [type,setType]=useState("horaires"); const [msg,setMsg]=useState(""); const [sent,setSent]=useState(false);
  const types=[["horaires","⏰ Horaires"],["ferme","🚫 Bar fermé"],["adresse","📍 Adresse"],["cibles","🎯 Fléchettes"],["autre","💬 Autre"]];
  if (sent) return (
    <div onClick={onClose} style={{ position:"fixed",inset:0,background:"#000a",zIndex:500,display:"flex",alignItems:"center",justifyContent:"center" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:14,padding:32,maxWidth:420,width:"90%",textAlign:"center" }}>
        <div style={{ marginBottom:10,display:"flex",justifyContent:"center" }}><EmoIcon e="✅" size={44} color={C.accent}/></div><h3 style={{ fontWeight:700,marginBottom:8 }}>Signalement envoyé !</h3>
        <Btn onClick={onClose}>Fermer</Btn>
      </div>
    </div>
  );
  return (
    <div onClick={onClose} style={{ position:"fixed",inset:0,background:"#000a",zIndex:500,display:"flex",alignItems:"center",justifyContent:"center" }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:14,padding:28,maxWidth:440,width:"90%",position:"relative" }}>
        <button onClick={onClose} aria-label="Fermer" style={{ position:"absolute",top:10,right:10,background:"none",border:"none",color:C.muted,fontSize:20,cursor:"pointer",lineHeight:1,padding:"4px 8px" }}><X size={18}/></button>
        <h3 style={{ fontWeight:700,marginBottom:4,display:"flex",alignItems:"center",gap:6 }}><EmoIcon e="⚠️" size={16} color={C.yellow}/>Signaler une erreur — {barNom}</h3>
        <div style={{ display:"flex",flexDirection:"column",gap:12,marginTop:14 }}>
          <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>{types.map(([v,l])=><button key={v} onClick={()=>setType(v)} style={{ background:type===v?C.accent+"33":"#111",border:`1px solid ${type===v?C.accent:C.border}`,borderRadius:20,padding:"5px 12px",cursor:"pointer",fontSize:12,color:type===v?C.accent:C.muted }}><EmoText s={l}/></button>)}</div>
          <textarea value={msg} onChange={e=>setMsg(e.target.value)} placeholder="Décrivez l'erreur…" rows={4} style={{ background:"#111",border:`1px solid ${C.border}`,borderRadius:8,padding:"10px 12px",color:C.text,fontSize:13,resize:"vertical" }}/>
          <div style={{ display:"flex",gap:10 }}>
            <Btn onClick={async()=>{if(!msg.trim())return;await db.addSignalement({bar_slug:barSlug,bar_nom:barNom,type,message:msg,date:Date.now()});setSent(true);}} disabled={!msg.trim()} style={{ flex:1 }}>Envoyer</Btn>
            <Btn onClick={onClose} variant="dark" style={{ flex:1 }}>Annuler</Btn>
          </div>
        </div>
      </div>
    </div>
  );
};

// ── SHARE ─────────────────────────────────────────────────────────────────────
const ShareBar = ({ bar }) => {
  const [copied,setCopied]=useState(false);
  const url=`${window.location.origin}/bars/${bar.slug}`;
  return (
    <div style={{ display:"flex",gap:8,flexWrap:"wrap",marginBottom:20 }}>
      <a href={`https://wa.me/?text=${encodeURIComponent("🎯 "+bar.nom+" — "+bar.ville+" sur DartPoint "+url)}`} target="_blank" rel="noreferrer"><Btn variant="dark" style={{ fontSize:12,padding:"7px 14px" }}><EmoText s="📱 WhatsApp"/></Btn></a>
      <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer"><Btn variant="dark" style={{ fontSize:12,padding:"7px 14px" }}><EmoText s="📘 Facebook"/></Btn></a>
      <Btn onClick={()=>{try{navigator.clipboard.writeText(url);}catch{}setCopied(true);setTimeout(()=>setCopied(false),2000);}} variant="dark" style={{ fontSize:12,padding:"7px 14px" }}><EmoText s={copied?"✅ Copié !":"🔗 Lien"}/></Btn>
    </div>
  );
};

// ── MODALS ÉDITION ────────────────────────────────────────────────────────────
// Trace d'une modification, avec les ANCIENNES valeurs des champs touchés.
// Sans elle, une fiche écrasée était perdue pour de bon : le journal ne gardait que le NOM des
// champs modifiés. C'est arrivé au « Club de Fléchettes de Tarnos », réécrit en « Cristal Darts »
// le 21/08/2026 — impossible à restaurer. On écrit donc l'avant en clair, lisible dans l'admin
// et suffisant pour remettre la fiche à la main.
const traceModif = (avant, apres, qui, quiId) => {
  const changes = Object.keys(apres).filter((k) => String(avant?.[k] ?? "") !== String(apres[k] ?? ""));
  const ligne = `Modifié par ${qui || "?"} (ID:${quiId || "?"}) — Champs: ${changes.join(", ") || "(aucun changement détecté)"}`;
  if (!changes.length) return ligne;
  const vieux = {};
  changes.forEach((k) => { vieux[k] = avant?.[k] ?? ""; });
  // Tronqué : `commentaire` sert aussi à l'affichage de la liste d'admin.
  return `${ligne}
AVANT : ${JSON.stringify(vieux).slice(0, 1500)}`;
};

const EditBarModal = ({ bar, onSave, onClose, joueur=null }) => {
  const [f,setF]=useState({ nom:bar.nom||"",ville:bar.ville||"",cp:bar.cp||"",adresse:bar.adresse||"",tel:bar.tel||"",type:bar.type||"electronique",cibles:String(bar.cibles||1),horaires:bar.horaires||"",description:bar.description||"",tournois:bar.tournois?"oui":"non",lat:String(bar.lat||""),lng:String(bar.lng||"") });
  const [saving,setSaving]=useState(false);
  const set=k=>v=>setF(p=>({...p,[k]:v}));
  const save=async()=>{
    setSaving(true);
    await db.updateBar(bar.slug,{nom:f.nom,ville:f.ville,cp:f.cp,adresse:f.adresse,tel:f.tel,type:f.type,cibles:parseInt(f.cibles)||1,horaires:f.horaires,description:f.description,tournois:f.tournois==="oui",lat:num(f.lat),lng:num(f.lng)});
    // Log de modification
    db.addProposition({ nom:bar.nom, ville:bar.ville, slug:bar.slug, statut:"info", date:Date.now(), type_prop:"modif_bar",
      commentaire: traceModif(
        { ...bar, cibles:String(bar.cibles||1), tournois: bar.tournois?"oui":"non", lat:String(bar.lat||""), lng:String(bar.lng||"") },
        f, joueur?.pseudo||"admin", joueur?.id||"admin") }).catch(()=>{});
    onSave({...bar,...f,cibles:parseInt(f.cibles)||1,tournois:f.tournois==="oui",lat:num(f.lat),lng:num(f.lng)});
    setSaving(false);
    onClose();
  };
  return (
    <div style={{ position:"fixed",inset:0,background:"#000c",zIndex:600,display:"flex",alignItems:"center",justifyContent:"center",padding:16 }}>
      <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:14,padding:24,maxWidth:600,width:"100%",maxHeight:"90vh",overflowY:"auto" }}>
        <h3 style={{ fontWeight:700,fontSize:18,marginBottom:20 }}><EmoIcon e="✏️" size={16} style={{verticalAlign:"-2px",marginRight:5}}/>Modifier — {bar.nom}</h3>
        <div style={{ display:"flex",flexDirection:"column",gap:12 }}>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}><Field label="Nom *" value={f.nom} onChange={set("nom")} placeholder="Ex : Le Central"/><Field label="Ville *" value={f.ville} onChange={set("ville")} placeholder="Ex : Bayonne"/></div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}><Field label="Code postal" value={f.cp} onChange={set("cp")} placeholder="64100"/><Field label="Adresse" value={f.adresse} onChange={set("adresse")} placeholder="12 rue..."/></div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}><Field label="Téléphone" value={f.tel} onChange={set("tel")} placeholder="05 59..."/><Field label="Horaires" value={f.horaires} onChange={set("horaires")} placeholder="Lun–Sam 10h–2h"/></div>
          <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12 }}>
            <Field label="Type" as="select" value={f.type} onChange={set("type")} options={TYPES}/>
            <Field label="Cibles" value={f.cibles} onChange={set("cibles")} placeholder="2" type="number"/>
            <Field label="Tournois" as="select" value={f.tournois} onChange={set("tournois")} options={[{v:"non",l:"Non"},{v:"oui",l:"Oui"}]}/>
          </div>
          <Field label="Description" value={f.description} onChange={set("description")} placeholder="Description…" as="textarea"/>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}><Field label="Latitude" value={f.lat} onChange={set("lat")} placeholder="43.49" type="number"/><Field label="Longitude" value={f.lng} onChange={set("lng")} placeholder="-1.47" type="number"/></div>
          <MapPicker
            value={(f.lat && f.lng && !isNaN(parseFloat(f.lat)) && !isNaN(parseFloat(f.lng))) ? { lat:parseFloat(f.lat), lng:parseFloat(f.lng) } : null}
            onChange={c => setF(p => ({ ...p, lat: c ? String(c.lat) : "", lng: c ? String(c.lng) : "" }))}
            address={f.adresse} ville={f.ville} cp={f.cp}
          />
          <div style={{ display:"flex",gap:10 }}><Btn onClick={save} disabled={saving||!f.nom||!f.ville} style={{ flex:1 }}><EmoText s={saving?"…":"💾 Sauvegarder"}/></Btn><Btn onClick={onClose} variant="dark" style={{ flex:1 }}>Annuler</Btn></div>
        </div>
      </div>
    </div>
  );
};

const EditAssoModal = ({ asso, allBars=[], onSave, onClose, joueur=null }) => {
  const [f,setF]=useState({ nom:asso.nom||"",ville:asso.ville||"",zone:asso.zone||"",type:asso.type||"electronique",president:asso.president||"",president_id:asso.president_id||"",president_pseudo:asso.president_pseudo||"",president_photo:asso.president_photo||"",contact_nom:asso.contact_nom||"",jours:asso.jours||"",lieu:asso.lieu||"",tel:asso.tel||"",contact:asso.contact||"",description:asso.description||"",lat:String(asso.lat||""),lng:String(asso.lng||"") });
  const [selectedBars, setSelectedBars] = useState(Array.isArray(asso.bars) ? asso.bars : []);
  const [barSearch, setBarSearch] = useState("");
  const [saving,setSaving]=useState(false);
  const [errMsg, setErrMsg]=useState("");
  const set=k=>v=>setF(p=>({...p,[k]:v}));
  // ── Recherche de joueur pour relier le président à un profil Dart Point ──
  const [presiSearch, setPresiSearch] = useState("");
  const [presiResults, setPresiResults] = useState([]);
  const [presiLoading, setPresiLoading] = useState(false);
  useEffect(() => {
    const q = presiSearch.trim();
    if (q.length < 2) { setPresiResults([]); setPresiLoading(false); return; }
    setPresiLoading(true);
    const t = setTimeout(async () => {
      try { const r = await sb(`joueurs?pseudo=ilike.*${encodeURIComponent(q)}*&select=id,pseudo,drix,photo&limit=8`); setPresiResults(Array.isArray(r) ? r : []); }
      catch { setPresiResults([]); }
      setPresiLoading(false);
    }, 350);
    return () => clearTimeout(t);
  }, [presiSearch]);
  const linkPresident = (p) => { setF(prev => ({ ...prev, president_id:p.id, president_pseudo:p.pseudo, president_photo:p.photo||"", president: prev.president?.trim() ? prev.president : p.pseudo })); setPresiSearch(""); setPresiResults([]); };
  const unlinkPresident = () => setF(prev => ({ ...prev, president_id:"", president_pseudo:"", president_photo:"" }));
  // Stocke le slug (stable) ; rétro-compatible avec l'ancien stockage par nom
  const toggleBar = (b) => { const slug = typeof b==="string"?b:b.slug, nom = typeof b==="string"?b:b.nom; setSelectedBars(prev => (prev.includes(slug)||prev.includes(nom)) ? prev.filter(x=>x!==slug&&x!==nom) : [...prev, slug]); };
  const filteredBars = allBars.filter(b => b.nom.toLowerCase().includes(barSearch.toLowerCase()) || b.ville.toLowerCase().includes(barSearch.toLowerCase()));
  const save=async()=>{
    setSaving(true);
    setErrMsg("");
    try {
      const base = { nom:f.nom, ville:f.ville, zone:f.zone, type:f.type, president:f.president, contact_nom:f.contact_nom, jours:f.jours, lieu:f.lieu, tel:f.tel, contact:f.contact, description:f.description, bars:selectedBars, lat:num(f.lat), lng:num(f.lng) };
      const payload = { ...base, president_id:f.president_id||null, president_pseudo:f.president_pseudo||null, president_photo:f.president_photo||null };
      let saved = payload;
      // Repli : si les colonnes president_id/pseudo/photo n'existent pas encore en base,
      // on réenregistre sans elles (le reste est sauvegardé quand même).
      try { await db.updateAssociation(asso.slug, payload); }
      catch { await db.updateAssociation(asso.slug, base); saved = base; }
      // Log de modification
      db.addProposition({ nom:asso.nom, ville:asso.ville, slug:asso.slug, statut:"info", date:Date.now(), type_prop:"modif_asso",
        commentaire: traceModif(
          { ...asso, lat:String(asso.lat||""), lng:String(asso.lng||"") },
          f, joueur?.pseudo, joueur?.id) }).catch(()=>{});
      onSave({...asso,...saved});
      onClose();
    } catch(e) {
      setErrMsg("❌ Erreur : " + (e?.message || "impossible de sauvegarder"));
    } finally {
      setSaving(false);
    }
  };

  const inp = { width:"100%", background:"#111", border:`1px solid ${C.border}`, borderRadius:10, padding:"12px 14px", color:C.text, fontSize:15, boxSizing:"border-box" };
  const lbl = { fontSize:12, color:C.muted, fontWeight:600, display:"block", marginBottom:6, letterSpacing:.4 };
  const sec = { background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:"16px 14px", display:"flex", flexDirection:"column", gap:14 };

  return (
    <div style={{ position:"fixed", inset:0, background:C.bg, zIndex:600, overflowY:"auto", overflowX:"hidden" }}>
      {/* Header fixe */}
      <div style={{ position:"sticky", top:0, zIndex:10, background:C.bg, borderBottom:`1px solid ${C.border}`, padding:"14px 16px", display:"flex", alignItems:"center", gap:12 }}>
        <button onClick={onClose} style={{ background:"none", border:"none", color:C.muted, fontSize:22, cursor:"pointer", lineHeight:1, padding:"0 4px" }}>‹</button>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontWeight:800, fontSize:16, color:C.text, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}><EmoIcon e="✏️" size={14} style={{verticalAlign:"-2px",marginRight:4}}/>{asso.nom}</div>
        </div>
        <button onClick={save} disabled={saving||!f.nom||!f.ville}
          style={{ background:saving||!f.nom||!f.ville?C.border:`linear-gradient(135deg,${C.accent},#ea580c)`, color:"#fff", border:"none", borderRadius:10, padding:"9px 18px", fontWeight:700, fontSize:14, cursor:"pointer", flexShrink:0, touchAction:"manipulation" }}>
          <EmoText s={saving?"⏳…":"💾 Sauvegarder"}/>
        </button>
      </div>

      <div style={{ padding:"16px 16px 100px", display:"flex", flexDirection:"column", gap:14, maxWidth:600, margin:"0 auto" }}>

        {/* Identification */}
        <div style={sec}>
          <div style={{ fontWeight:700, fontSize:12, color:C.accent, letterSpacing:.8 }}><EmoText s="📋 IDENTIFICATION" size={12}/></div>
          <div><label style={lbl}>Nom du club *</label><input value={f.nom} onChange={e=>set("nom")(e.target.value)} placeholder="Ex : Euskal Dardoa" style={inp}/></div>
          <div><label style={lbl}>Ville *</label><input value={f.ville} onChange={e=>set("ville")(e.target.value)} placeholder="Ex : Bayonne" style={inp}/></div>
          <div><label style={lbl}>Zone / Région</label><input value={f.zone} onChange={e=>set("zone")(e.target.value)} placeholder="Ex : Pays Basque" style={inp}/></div>
          <div>
            <label style={lbl}>Type de jeu</label>
            <select value={f.type} onChange={e=>set("type")(e.target.value)} style={{...inp}}>
              {TYPES.slice(0,3).map(t=><option key={t.v} value={t.v}>{t.l}</option>)}
            </select>
          </div>
        </div>

        {/* Contact */}
        <div style={sec}>
          <div style={{ fontWeight:700, fontSize:12, color:C.accent, letterSpacing:.8 }}><EmoText s="👑 CONTACT" size={12}/></div>
          <div><label style={lbl}>Président</label><input value={f.president} onChange={e=>set("president")(e.target.value)} placeholder="Ex : Jean Dupont" style={inp}/></div>
          {/* Relier le président à un vrai profil Dart Point (optionnel) → voir profil + message */}
          <div>
            <label style={lbl}>Profil Dart Point du président (optionnel)</label>
            {f.president_id ? (
              <div style={{ display:"flex", alignItems:"center", gap:10, background:"#111", border:`1px solid ${C.accent}55`, borderRadius:10, padding:"8px 12px" }}>
                <div style={{ width:34, height:34, borderRadius:"50%", overflow:"hidden", flexShrink:0, background:`linear-gradient(135deg,${C.accent}44,#7c3aed44)`, border:`2px solid ${C.accent}`, display:"flex", alignItems:"center", justifyContent:"center" }}>
                  {f.president_photo ? <img src={f.president_photo} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/> : <EmoIcon e="🎯" size={16} color={C.accent}/>}
                </div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontWeight:700, fontSize:14, color:C.text, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{f.president_pseudo}</div>
                  <div style={{ fontSize:11, color:"#4ade80" }}>✓ Profil relié</div>
                </div>
                <button type="button" onClick={unlinkPresident} style={{ background:"none", border:"none", color:"#f87171", fontSize:13, fontWeight:700, cursor:"pointer", padding:"6px 8px", flexShrink:0 }}>Retirer</button>
              </div>
            ) : (
              <>
                <input value={presiSearch} onChange={e=>setPresiSearch(e.target.value)} placeholder="🔍 Chercher un joueur par pseudo…" style={inp}/>
                {presiSearch.trim().length >= 2 && (
                  <div style={{ marginTop:6, background:"#111", border:`1px solid ${C.border}`, borderRadius:10, overflow:"hidden", maxHeight:240, overflowY:"auto" }}>
                    {presiLoading ? (
                      <div style={{ padding:12, color:C.muted, fontSize:13 }}>Recherche…</div>
                    ) : presiResults.length === 0 ? (
                      <div style={{ padding:12, color:C.muted, fontSize:13 }}>Aucun joueur trouvé.</div>
                    ) : presiResults.map(p => (
                      <div key={p.id} onClick={()=>linkPresident(p)} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 12px", cursor:"pointer", borderBottom:`1px solid ${C.border}` }}>
                        <div style={{ width:32, height:32, borderRadius:"50%", overflow:"hidden", flexShrink:0, background:`linear-gradient(135deg,${C.accent}44,#7c3aed44)`, display:"flex", alignItems:"center", justifyContent:"center" }}>
                          {p.photo ? <img src={p.photo} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/> : <EmoIcon e="🎯" size={15} color={C.accent}/>}
                        </div>
                        <div style={{ flex:1, minWidth:0, fontWeight:700, fontSize:14, color:C.text, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{p.pseudo}</div>
                        <div style={{ fontSize:12, fontWeight:800, color:C.accent, flexShrink:0 }}>{p.drix ?? 1000}<span style={{ fontSize:9, color:C.muted, marginLeft:3 }}>DRIX</span></div>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ fontSize:11, color:C.muted, marginTop:5 }}>Relier un profil permet de voir sa fiche et de lui envoyer un message depuis la page du club.</div>
              </>
            )}
          </div>
          <div><label style={lbl}>Personne à contacter</label><input value={f.contact_nom} onChange={e=>set("contact_nom")(e.target.value)} placeholder="Ex : Marie Martin" style={inp}/></div>
          <div><label style={lbl}>Téléphone</label><input value={f.tel} onChange={e=>set("tel")(e.target.value)} placeholder="06 XX XX XX XX" style={inp} type="tel"/></div>
          <div><label style={lbl}>Contact / Réseaux sociaux</label><input value={f.contact} onChange={e=>set("contact")(e.target.value)} placeholder="email, Facebook, Instagram…" style={inp}/></div>
        </div>

        {/* Entraînements */}
        <div style={sec}>
          <div style={{ fontWeight:700, fontSize:12, color:C.accent, letterSpacing:.8 }}><EmoText s="🎯 ENTRAÎNEMENTS" size={12}/></div>
          <div><label style={lbl}>Jour et heure d'entraînement</label><input value={f.jours} onChange={e=>set("jours")(e.target.value)} placeholder="Ex : Vendredi 20h00" style={inp}/></div>
          <div><label style={lbl}>Lieu d'entraînement</label><input value={f.lieu} onChange={e=>set("lieu")(e.target.value)} placeholder="Ex : Salle des sports, Bar du Centre…" style={inp}/></div>
        </div>

        {/* Description */}
        <div style={sec}>
          <div style={{ fontWeight:700, fontSize:12, color:C.accent, letterSpacing:.8 }}>ℹ️ DESCRIPTION</div>
          <div>
            <textarea value={f.description} onChange={e=>set("description")(e.target.value)} rows={4} placeholder="Présentez votre association…"
              style={{...inp, resize:"vertical"}}/>
          </div>
        </div>

        {/* Bars affiliés */}
        <div style={sec}>
          <div style={{ fontWeight:700, fontSize:12, color:C.accent, letterSpacing:.8 }}>
            <EmoIcon e="🍺" size={12} color={C.accent} style={{verticalAlign:"-2px",marginRight:5}}/>BARS AFFILIÉS {selectedBars.length>0&&<span style={{ color:C.text }}>({selectedBars.length})</span>}
          </div>
          <input value={barSearch} onChange={e=>setBarSearch(e.target.value)} placeholder="Rechercher un bar…"
            style={{...inp}}/>
          <div style={{ display:"flex", flexDirection:"column", gap:6, maxHeight:240, overflowY:"auto" }}>
            {filteredBars.length===0 && <span style={{ color:C.muted, fontSize:13 }}>Aucun bar trouvé</span>}
            {filteredBars.map(b => {
              const checked = selectedBars.includes(b.slug) || selectedBars.includes(b.nom);
              return (
                <label key={b.slug} style={{ display:"flex", alignItems:"center", gap:12, padding:"11px 12px", borderRadius:10, cursor:"pointer", background:checked?`${C.accent}14`:"#ffffff06", border:`1px solid ${checked?C.accent+"55":C.border}`, transition:"all .15s" }}>
                  <input type="checkbox" checked={checked} onChange={()=>toggleBar(b)} style={{ accentColor:C.accent, width:18, height:18, flexShrink:0 }}/>
                  <span style={{ fontWeight:checked?700:400, fontSize:14, flex:1 }}>{b.nom}</span>
                  <span style={{ fontSize:12, color:C.muted,display:"inline-flex",alignItems:"center",gap:3 }}><EmoIcon e="📍" size={11}/>{b.ville}</span>
                </label>
              );
            })}
          </div>
          {selectedBars.length>0 && (
            <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
              {selectedBars.map(ref=>{ const label=allBars.find(x=>x.slug===ref||x.nom===ref)?.nom||ref; return (
                <span key={ref} style={{ background:`${C.accent}22`, border:`1px solid ${C.accent}44`, borderRadius:20, padding:"4px 12px", fontSize:12, fontWeight:600, color:C.accent, display:"flex", alignItems:"center", gap:6 }}>
                  {label}
                  <span onClick={()=>toggleBar(ref)} style={{ cursor:"pointer", opacity:.7, display:"inline-flex" }}><X size={14}/></span>
                </span>
              );})}
            </div>
          )}
        </div>

        {/* Localisation */}
        <div style={sec}>
          <div style={{ fontWeight:700, fontSize:12, color:C.accent, letterSpacing:.8 }}><EmoText s="📍 LOCALISATION" size={12}/></div>
          <div><label style={lbl}>Latitude</label><input value={f.lat} onChange={e=>set("lat")(e.target.value)} placeholder="43.49" style={inp} type="number" inputMode="decimal"/></div>
          <div><label style={lbl}>Longitude</label><input value={f.lng} onChange={e=>set("lng")(e.target.value)} placeholder="-1.47" style={inp} type="number" inputMode="decimal"/></div>
        </div>

        {errMsg && <div style={{ fontSize:13, padding:"12px 16px", borderRadius:12, background:"#ef444418", border:"1px solid #ef444444", color:C.red, lineHeight:1.6 }}>{errMsg}</div>}

        {/* Boutons bas de page */}
        <div style={{ display:"flex", gap:10 }}>
          <button onClick={onClose} style={{ flex:1, background:C.card, color:C.muted, border:`1px solid ${C.border}`, borderRadius:12, padding:"14px 0", fontWeight:600, fontSize:15, cursor:"pointer", touchAction:"manipulation" }}>Annuler</button>
          <button onClick={save} disabled={saving||!f.nom||!f.ville}
            style={{ flex:2, background:saving||!f.nom||!f.ville?C.border:`linear-gradient(135deg,${C.accent},#ea580c)`, color:"#fff", border:"none", borderRadius:12, padding:"14px 0", fontWeight:700, fontSize:15, cursor:"pointer", touchAction:"manipulation" }}>
            <EmoText s={saving?"⏳ Sauvegarde…":"💾 Sauvegarder"}/>
          </button>
        </div>

      </div>
    </div>
  );
};

const EditTournoiModal = ({ tournoi, onSave, onClose }) => {
  const [f,setF]=useState({ nom:tournoi.nom||"",ville:tournoi.ville||"",date:tournoi.date||"",bar:tournoi.bar||"",association:tournoi.association||"",type:tournoi.type||"electronique",format:tournoi.format||"individuel",niveau:tournoi.niveau||"tous",prix:tournoi.prix||"",dotations:tournoi.dotations||"",places:tournoi.places||"",description:tournoi.description||"",contact:tournoi.contact||"",lien:tournoi.lien||"",lat:String(tournoi.lat||""),lng:String(tournoi.lng||"") });
  const [saving,setSaving]=useState(false);
  const set=k=>v=>setF(p=>({...p,[k]:v}));
  const save=async()=>{ setSaving(true); await db.updateTournoi(tournoi.slug,{...f,lat:num(f.lat),lng:num(f.lng)}); onSave({...tournoi,...f}); setSaving(false); onClose(); };
  return (
    <div style={{ position:"fixed",inset:0,background:"#000c",zIndex:600,display:"flex",alignItems:"center",justifyContent:"center",padding:16 }}>
      <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:14,padding:24,maxWidth:620,width:"100%",maxHeight:"90vh",overflowY:"auto" }}>
        <h3 style={{ fontWeight:700,fontSize:18,marginBottom:20 }}><EmoIcon e="✏️" size={16} style={{verticalAlign:"-2px",marginRight:5}}/>Modifier — {tournoi.nom}</h3>
        <div style={{ display:"flex",flexDirection:"column",gap:12 }}>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}><Field label="Nom *" value={f.nom} onChange={set("nom")} placeholder="Open"/><Field label="Ville *" value={f.ville} onChange={set("ville")} placeholder="Ex : Bayonne"/></div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}><Field label="Date" value={f.date} onChange={set("date")} type="date" placeholder=""/><Field label="Bar" value={f.bar} onChange={set("bar")} placeholder="Ex : Le Central"/></div>
          <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12 }}>
            <Field label="Type" as="select" value={f.type} onChange={set("type")} options={TYPES.slice(0,3)}/>
            <Field label="Format" as="select" value={f.format} onChange={set("format")} options={[{v:"individuel",l:"Individuel"},{v:"equipes",l:"Équipes"},{v:"mixte",l:"Mixte"}]}/>
            <Field label="Niveau" as="select" value={f.niveau} onChange={set("niveau")} options={[{v:"tous",l:"Tous niveaux"},{v:"intermediaire",l:"Intermédiaire"},{v:"competiteur",l:"Compétiteur"}]}/>
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}><Field label="Prix" value={f.prix} onChange={set("prix")} placeholder="5€"/><Field label="Places" value={f.places} onChange={set("places")} placeholder="32"/></div>
          <Field label="Description" value={f.description} onChange={set("description")} placeholder="Description…" as="textarea"/>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}><Field label="Contact" value={f.contact} onChange={set("contact")} placeholder="email ou tél"/><Field label="Lien" value={f.lien} onChange={set("lien")} placeholder="https://..."/></div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}><Field label="Latitude" value={f.lat} onChange={set("lat")} placeholder="43.49" type="number"/><Field label="Longitude" value={f.lng} onChange={set("lng")} placeholder="-1.47" type="number"/></div>
          <div style={{ display:"flex",gap:10 }}><Btn onClick={save} disabled={saving||!f.nom||!f.ville} style={{ flex:1 }}><EmoText s={saving?"…":"💾 Sauvegarder"}/></Btn><Btn onClick={onClose} variant="dark" style={{ flex:1 }}>Annuler</Btn></div>
        </div>
      </div>
    </div>
  );
};

// ── HELP MODAL (bottom-sheet, déclenché depuis App globalement) ───────────────
const HelpModal = ({ emoji="📖", title, items=[], visual=null, onClose }) => (
  <div onClick={onClose} style={{ position:"fixed", inset:0, background:"#000000cc", zIndex:2000, display:"flex", alignItems:"flex-end" }}>
    <div onClick={e=>e.stopPropagation()} style={{
      width:"100%", background:"#0b0b16",
      border:"1px solid #1e1e30", borderRadius:"22px 22px 0 0",
      padding:"0 0 32px", maxHeight:"82vh", overflowY:"auto",
      boxShadow:"0 -8px 48px #000000bb",
    }}>
      <div style={{ display:"flex", justifyContent:"center", padding:"14px 0 4px" }}>
        <div style={{ width:40, height:4, borderRadius:2, background:"#2a2a3a" }}/>
      </div>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"10px 20px 16px" }}>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          <EmoIcon e={emoji} size={22} color="#f97316"/>
          <h2 style={{ fontWeight:900, fontSize:18, color:"#f1f5f9", margin:0 }}>{title}</h2>
        </div>
        <button onClick={onClose} style={{ background:"none", border:"none", color:"#4b5563", fontSize:22, cursor:"pointer", lineHeight:1 }}><X size={18}/></button>
      </div>
      {visual && <div style={{ padding:"0 16px 14px" }}>{visual}</div>}
      <div style={{ padding:"0 16px" }}>
        {items.map((it,i)=>(
          <div key={i} style={{ marginBottom:10, borderRadius:14, background:"linear-gradient(135deg,#111120,#0c0c18)", border:"1px solid #1e1e2e", padding:"14px 16px" }}>
            <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
              <span style={{ display:"flex" }}><EmoIcon e={it.icon} size={18}/></span>
              <span style={{ fontWeight:800, fontSize:14, color:"#f97316" }}>{it.label}</span>
            </div>
            <p style={{ color:"#94a3b8", fontSize:13, lineHeight:1.75, margin:0 }}>{it.text}</p>
          </div>
        ))}
      </div>
      <div style={{ padding:"12px 16px 0" }}>
        <button onClick={onClose} style={{
          width:"100%", padding:"15px", borderRadius:14,
          background:"linear-gradient(135deg,#f97316,#ea580c)",
          border:"none", color:"#fff", fontSize:15, fontWeight:800,
          cursor:"pointer", boxShadow:"0 4px 20px #f9731440", touchAction:"manipulation",
        }}>J'ai compris ✓</button>
      </div>
    </div>
  </div>
);

const MatchActifCard = ({ d, joueur, setPage, onAbandon }) => {
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const adversaire = d.challenger_id===joueur.id ? d.defie_pseudo : d.challenger_pseudo;

  // Poll toutes les 15s — si l'adversaire a abandonné depuis le Scoreur, le match disparaît automatiquement
  useEffect(() => {
    const poll = setInterval(async () => {
      try {
        const res = await sb(`duels?id=eq.${d.id}&select=statut`);
        if (res?.[0]?.statut === "abandonne") onAbandon();
      } catch {}
    }, 15000);
    return () => clearInterval(poll);
  }, [d.id]); // eslint-disable-line

  const abandonner = async () => {
    // Sécurité : vérifie que le duel n'est pas déjà terminé avant d'écraser le statut
    // (évite de marquer abandonne un duel déjà gagné)
    try {
      const check = await sb(`duels?id=eq.${d.id}&select=statut,gagnant_id`);
      if (check?.[0]?.statut === "termine" || check?.[0]?.gagnant_id) {
        onAbandon();
        return;
      }
    } catch {}
    await sb(`duels?id=eq.${d.id}`, { method:"PATCH", body:JSON.stringify({ statut:"abandonne" }), prefer:"return=minimal" });
    oublierDefiCricket(d.id);
    onAbandon();
  };
  // Un défi CRICKET se reprend dans le scoreur Cricket : le scoreur 501 plantait dessus
  // (parseInt("Cricket") = NaN). On remémorise le défi comme à sa création, DRIX du moment.
  const reprendre = async () => {
    if (d.mode !== "Cricket") { setPage("scoreur-duel-" + d.id); return; }
    const drix = {};
    try {
      const rows = await sb(`joueurs?id=in.(${d.challenger_id},${d.defie_id})&select=id,drix`);
      for (const r of Array.isArray(rows) ? rows : []) drix[r.id] = r.drix;
    } catch { /* hors ligne : 1000 par défaut, comme à la création */ }
    try {
      localStorage.setItem("dp_cricket_duel", JSON.stringify({
        duelId: d.id,
        challengerId: d.challenger_id, challengerPseudo: d.challenger_pseudo, challengerDrix: drix[d.challenger_id] || 1000,
        defiId: d.defie_id, defiPseudo: d.defie_pseudo, defiDrix: drix[d.defie_id] || 1000,
        type: d.type || "drix",
      }));
    } catch { /* stockage indisponible */ }
    setPage("cricket-config");
  };
  return (
    <div style={{ background:C.card,border:`2px solid ${confirmAbandon?C.red:C.green}`,borderRadius:12,padding:16,marginBottom:10,transition:"border-color .2s" }}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:10,marginBottom:confirmAbandon?12:0 }}>
        <div>
          <div style={{ fontWeight:700,fontSize:15 }}><EmoIcon e="⚔️" size={14} style={{verticalAlign:"-2px",marginRight:5}}/>vs {adversaire}</div>
          <div style={{ color:C.muted,fontSize:12,display:"flex",gap:8,alignItems:"center",flexWrap:"wrap" }}>
            <span>{d.mode} · {(d.manches||1)>1 ? `Premier à ${d.manches} manches` : "1 manche"}</span>
            <span style={{ background:"#1a0030",color:"#a78bfa",borderRadius:20,padding:"1px 8px",fontSize:11,fontWeight:700,border:"1px solid #a78bfa33" }}><EmoText s="💎 DRIX" size={10} gap={3}/></span>
          </div>
        </div>
        <div style={{ display:"flex",gap:8 }}>
          <Btn onClick={reprendre} style={{ fontSize:13 }}><EmoText s="🎯 Reprendre"/></Btn>
          {!confirmAbandon && <Btn onClick={()=>setConfirmAbandon(true)} variant="danger" style={{ fontSize:13 }}><EmoText s="🏳 Abandonner"/></Btn>}
        </div>
      </div>
      {confirmAbandon && (
        <div style={{ background:"#1a0000",border:"1px solid #ef444444",borderRadius:10,padding:"12px 14px" }}>
          <p style={{ color:"#f1f5f9",fontSize:13,marginBottom:10,fontWeight:600 }}>
            Confirmer l'abandon ? Le match sera annulé sans attribution de DRIX.
          </p>
          <div style={{ display:"flex",gap:8 }}>
            <Btn onClick={abandonner} variant="danger" style={{ flex:1,fontSize:13 }}><EmoText s="✅ Confirmer"/></Btn>
            <Btn onClick={()=>setConfirmAbandon(false)} variant="dark" style={{ fontSize:13 }}>← Annuler</Btn>
          </div>
        </div>
      )}
    </div>
  );
};

// ── DOUBLETTE ──────────────────────────────────────────────────────────────────
const couleurPseudo = (pseudo) => {
  const cols=["#f97316","#60a5fa","#22c55e","#a78bfa","#f59e0b","#ec4899"];
  let h=0; for(const c of pseudo||"") h=(h*31+c.charCodeAt(0))%cols.length; return cols[h];
};

const JoueurSelectCard = ({ j, selected, onSelect, disabled }) => {
  const col=couleurPseudo(j.pseudo); const {emoji,color}=getDrixTitre(j.drix||1000);
  return (
    <div onClick={disabled?undefined:onSelect}
      style={{ background:selected?C.accent+"22":C.card,border:`2px solid ${selected?C.accent:C.border}`,borderRadius:12,padding:"11px 14px",cursor:disabled?"not-allowed":"pointer",display:"flex",alignItems:"center",gap:12,opacity:disabled&&!selected?.35:1,transition:"all .12s" }}>
      <div style={{ width:42,height:42,borderRadius:"50%",background:col+"22",border:`2px solid ${col}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:15,flexShrink:0,overflow:"hidden" }}>
        {j.photo?<img src={j.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/>:<RankIcon drix={j.drix||1000} size={24}/>}
      </div>
      <div style={{ flex:1 }}>
        <div style={{ fontWeight:700,fontSize:14 }}>{j.pseudo}</div>
        <div style={{ fontSize:11,color,marginTop:1,display:"flex",alignItems:"center",gap:4 }}><RankIcon drix={j.drix||1000} size={11}/>{j.drix||1000} DRIX</div>
      </div>
      {selected&&<Check size={18} color={C.accent}/>}
    </div>
  );
};

const DoubletteFlow = ({ joueur, amis, amisData, setPage }) => {
  const [step,setStep]=useState(1);
  const [partner,setPartner]=useState(null);
  const [adv1,setAdv1]=useState(null);
  const [adv2,setAdv2]=useState(null);
  const [form,setForm]=useState({ mode:"501",manches:1 });
  const [launching,setLaunching]=useState(false);

  const friendsList=useMemo(()=>amis.map(a=>{
    const id=a.joueur_id===joueur.id?a.ami_id:a.joueur_id;
    const pseudo=a.joueur_id===joueur.id?a.ami_pseudo:a.joueur_pseudo;
    const profil=amisData[id]||{};
    return {id,pseudo,drix:profil.drix||1000,photo:profil.photo||null};
  }),[amis,amisData,joueur.id]);

  const me={id:joueur.id,pseudo:joueur.pseudo,drix:joueur.drix||1000,photo:joueur.photo||null};

  const launch=()=>{
    if(!partner||!adv1||!adv2||launching) return;
    setLaunching(true);
    const config={teamA:[me,partner],teamB:[adv1,adv2],mode:form.mode,manches:form.manches};
    window.__dpDoublette=config;
    try{localStorage.setItem("dp_doublette",JSON.stringify(config));}catch{}
    setPage("scoreur-doublette");
  };

  const noFriends=<div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:24,textAlign:"center" }}><p style={{ color:C.muted,marginBottom:12 }}>Tu n'as pas encore d'amis sur DartPoint.</p><Btn onClick={()=>setPage("joueurs")} style={{ fontSize:13 }}><EmoText s="👥 Trouver des joueurs"/></Btn></div>;

  // ── Étape 1 : choix équipier ──
  if(step===1) return (
    <div>
      <h2 style={{ fontWeight:700,fontSize:16,marginBottom:4 }}><EmoText s="👥 Choisis ton équipier" size={16}/></h2>
      <p style={{ color:C.muted,fontSize:13,marginBottom:14 }}>Équipe A : toi + 1 équipier</p>
      {friendsList.length===0?noFriends:(
        <div style={{ display:"flex",flexDirection:"column",gap:8,marginBottom:16 }}>
          {friendsList.map(f=><JoueurSelectCard key={f.id} j={f} selected={partner?.id===f.id} onSelect={()=>setPartner(partner?.id===f.id?null:f)}/>)}
        </div>
      )}
      <Btn onClick={()=>setStep(2)} disabled={!partner} style={{ width:"100%" }}>Choisir les adversaires →</Btn>
    </div>
  );

  // ── Étape 2 : choix adversaires ──
  if(step===2) {
    const available=friendsList.filter(f=>f.id!==partner?.id);
    const isAdv=(id)=>adv1?.id===id||adv2?.id===id;
    const toggleAdv=(f)=>{
      if(adv1?.id===f.id){setAdv1(null);return;}
      if(adv2?.id===f.id){setAdv2(null);return;}
      if(!adv1){setAdv1(f);return;}
      if(!adv2){setAdv2(f);return;}
    };
    return (
      <div>
        <button onClick={()=>setStep(1)} style={{ background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:13,marginBottom:12 }}>← Retour</button>
        <h2 style={{ fontWeight:700,fontSize:16,marginBottom:4 }}><EmoIcon e="⚔️" size={15} style={{verticalAlign:"-2px",marginRight:5}}/>Choisis vos adversaires</h2>
        <p style={{ color:C.muted,fontSize:13,marginBottom:14 }}>Équipe B : 2 joueurs ({(adv1?1:0)+(adv2?1:0)}/2 sélectionnés)</p>
        {available.length<2?<p style={{ color:C.muted,fontSize:13 }}>Il te faut au moins 3 amis pour jouer en doublette.</p>:(
          <div style={{ display:"flex",flexDirection:"column",gap:8,marginBottom:16 }}>
            {available.map(f=><JoueurSelectCard key={f.id} j={f} selected={isAdv(f.id)} onSelect={()=>toggleAdv(f)} disabled={!isAdv(f.id)&&!!adv1&&!!adv2}/>)}
          </div>
        )}
        <Btn onClick={()=>setStep(3)} disabled={!adv1||!adv2} style={{ width:"100%" }}>Configurer la partie →</Btn>
      </div>
    );
  }

  // ── Étape 3 : aperçu + config ──
  const teamADrix=Math.round(((me.drix||1000)+(partner?.drix||1000))/2);
  const teamBDrix=Math.round(((adv1?.drix||1000)+(adv2?.drix||1000))/2);
  const K=32*Math.max(1,form.manches);
  const EA=1/(1+Math.pow(10,(teamBDrix-teamADrix)/400));
  const gainV=Math.round(K*(1-EA)); const perteD=Math.round(K*EA);

  const TeamPreview=({label,players,drix,col})=>(
    <div style={{ textAlign:"center",flex:1 }}>
      <div style={{ fontSize:10,color:C.muted,fontWeight:700,marginBottom:8,letterSpacing:.5 }}>{label}</div>
      <div style={{ display:"flex",gap:6,justifyContent:"center",marginBottom:8 }}>
        {players.filter(Boolean).map(p=>(
          <div key={p.id} style={{ width:38,height:38,borderRadius:"50%",background:couleurPseudo(p.pseudo)+"33",border:`2px solid ${couleurPseudo(p.pseudo)}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:14,overflow:"hidden" }}>
            {p.photo?<img src={p.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/>:<span>{p.pseudo[0]?.toUpperCase()}</span>}
          </div>
        ))}
      </div>
      <div style={{ fontWeight:700,fontSize:13,marginBottom:4 }}>{players.filter(Boolean).map(p=>p.pseudo).join(" & ")}</div>
      <div style={{ fontWeight:800,fontSize:18,color:col }}>{drix} <span style={{ fontSize:11,fontWeight:600,color:C.muted }}>DRIX</span></div>
    </div>
  );

  return (
    <div>
      <button onClick={()=>setStep(2)} style={{ background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:13,marginBottom:12 }}>← Retour</button>

      {/* Aperçu équipes */}
      <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:14,padding:18,marginBottom:14 }}>
        <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:16 }}>
          <TeamPreview label="ÉQUIPE A" players={[me,partner]} drix={teamADrix} col="#60a5fa"/>
          <div style={{ textAlign:"center",flexShrink:0 }}>
            <div style={{ color:C.muted,display:"flex" }}><EmoIcon e="⚔️" size={20}/></div>
            <div style={{ fontSize:10,color:C.muted }}>VS</div>
          </div>
          <TeamPreview label="ÉQUIPE B" players={[adv1,adv2]} drix={teamBDrix} col="#f87171"/>
        </div>
        <div style={{ display:"flex",gap:8,justifyContent:"center" }}>
          <span style={{ background:"#14532d",color:"#22c55e",borderRadius:20,padding:"3px 11px",fontSize:12,fontWeight:700 }}>+{gainV} si victoire</span>
          <span style={{ background:"#7f1d1d",color:"#ef4444",borderRadius:20,padding:"3px 11px",fontSize:12,fontWeight:700 }}>−{perteD} si défaite</span>
        </div>
        <p style={{ textAlign:"center",color:C.muted,fontSize:11,marginTop:8 }}>Chaque joueur reçoit le même montant</p>
      </div>

      {/* Format */}
      <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:14,marginBottom:16 }}>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}>
          <div>
            <div style={{ fontSize:11,color:C.muted,marginBottom:6 }}>Mode</div>
            <div style={{ display:"flex",gap:6 }}>
              {["501","301"].map(m=><button key={m} onClick={()=>setForm(f=>({...f,mode:m}))} style={{ flex:1,padding:"9px 0",borderRadius:8,border:"none",fontWeight:700,cursor:"pointer",background:form.mode===m?C.accent:"#222",color:form.mode===m?"#fff":C.muted }}>{m}</button>)}
            </div>
          </div>
          <div>
            <div style={{ fontSize:11,color:C.muted,marginBottom:6 }}>Manches</div>
            <div style={{ display:"flex",gap:4 }}>
              {[1,2,3,5].map(n=><button key={n} onClick={()=>setForm(f=>({...f,manches:n}))} style={{ flex:1,padding:"9px 0",borderRadius:8,border:"none",fontWeight:700,cursor:"pointer",background:form.manches===n?C.accent:"#222",color:form.manches===n?"#fff":C.muted }}>{n}</button>)}
            </div>
          </div>
        </div>
      </div>

      <Btn onClick={launch} disabled={launching} style={{ width:"100%",fontSize:15,padding:"14px 0" }}>
        <EmoText s={launching?"Lancement…":"🎯 Lancer la Doublette !"}/>
      </Btn>
    </div>
  );
};

// ── PAGE DÉFI ─────────────────────────────────────────────────────────────────
// ── Clé ISO semaine (lundi = début) ──────────────────────────────────────────
const getISOWeekKey = () => {
  const now = new Date();
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const y = d.getUTCFullYear();
  const w = Math.ceil((((d - Date.UTC(y,0,1)) / 86400000) + 1) / 7);
  return `${y}-W${String(w).padStart(2,"0")}`;
};

// ── Shuffle déterministe (même seed = même résultat sur tous les appareils) ──
const seededShuffle = (arr, seed) => {
  const a = [...arr];
  let s = (seed >>> 0) || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = Math.imul(s ^ (s >>> 15), s | 1) >>> 0;
    s = (s ^ (s + Math.imul(s ^ (s >>> 7), s | 61))) >>> 0;
    s = (s ^ (s >>> 14)) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// ── FACE À FACE CARD avec animation shake + compteur DRIX ─────────────────────
const FaceAFaceCard = ({ joueur, rival, myColor, rColor, myEmoji, rEmoji, myTitre, rTitre, myDrix, rvDrix, probMoi, probRival, analyse }) => {
  const [animMy, setAnimMy] = useState(0);
  const [animRv, setAnimRv] = useState(0);
  const [shaking, setShaking] = useState(true);

  useEffect(() => {
    const duration = 3000;
    const start = performance.now();
    let frameId;
    const tick = (now) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      // easeOutCubic — démarre vite, ralentit à la fin (effet dramatique)
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimMy(Math.round(myDrix * eased));
      setAnimRv(Math.round(rvDrix * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setShaking(false);
      }
    };
    frameId = requestAnimationFrame(tick);
    const t = setTimeout(()=>setShaking(false), 3000);
    return () => { cancelAnimationFrame(frameId); clearTimeout(t); };
  }, [myDrix, rvDrix]);

  return (
    <div style={{
      background:"linear-gradient(135deg,#0d0010,#0a0018,#100010)",
      border:"1px solid rgba(168,85,247,0.18)",
      borderRadius:22, padding:"20px 16px", marginBottom:12,
      position:"relative", overflow:"hidden",
      animation: shaking ? "faceShake 0.45s cubic-bezier(.36,.07,.19,.97) 0s 6.5" : "none",
      transformOrigin:"center center",
    }}>
      <style>{`
        @keyframes faceShake {
          0%,100% { transform: translate(0,0) rotate(0deg); }
          10% { transform: translate(-3px,-2px) rotate(-0.4deg); }
          20% { transform: translate(3px,2px) rotate(0.4deg); }
          30% { transform: translate(-3px,2px) rotate(-0.3deg); }
          40% { transform: translate(3px,-2px) rotate(0.3deg); }
          50% { transform: translate(-2px,3px) rotate(-0.4deg); }
          60% { transform: translate(2px,-3px) rotate(0.4deg); }
          70% { transform: translate(-3px,-1px) rotate(-0.3deg); }
          80% { transform: translate(3px,1px) rotate(0.3deg); }
          90% { transform: translate(-1px,-1px) rotate(0deg); }
        }
        @keyframes drixCountPulse {
          0%,100% { text-shadow: 0 0 8px #f9731644; transform: scale(1); }
          50%     { text-shadow: 0 0 18px #f97316cc, 0 0 32px #f9731666; transform: scale(1.06); }
        }
      `}</style>
      {/* Orbes fond */}
      <div style={{ position:"absolute",top:-50,left:-20,width:160,height:160,borderRadius:"50%",background:`radial-gradient(circle,${myColor}18 0%,transparent 70%)`,pointerEvents:"none" }}/>
      <div style={{ position:"absolute",top:-50,right:-20,width:160,height:160,borderRadius:"50%",background:`radial-gradient(circle,${rColor}18 0%,transparent 70%)`,pointerEvents:"none" }}/>

      <div style={{ fontSize:9,color:"#475569",fontWeight:700,letterSpacing:2,textAlign:"center",marginBottom:16 }}>FACE À FACE</div>

      <div style={{ display:"flex",alignItems:"center" }}>
        {/* MOI */}
        <div style={{ flex:1,textAlign:"center" }}>
          <div style={{ position:"relative",display:"inline-block",marginBottom:10 }}>
            <div style={{ width:74,height:74,borderRadius:"50%",background:`${myColor}20`,border:`3px solid ${myColor}`,display:"flex",alignItems:"center",justifyContent:"center",overflow:"hidden",boxShadow:`0 0 28px ${myColor}44`,margin:"0 auto" }}>
              {joueur.photo ? <img src={joueur.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <RankIcon drix={joueur.drix||1000} size={30}/>}
            </div>
            <div style={{ position:"absolute",bottom:-5,left:"50%",transform:"translateX(-50%)",background:myColor,borderRadius:8,padding:"2px 7px",fontSize:8,fontWeight:900,color:"#000",whiteSpace:"nowrap",letterSpacing:.5 }}>MOI</div>
          </div>
          <div style={{ fontWeight:900,fontSize:14,marginBottom:3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",maxWidth:90,margin:"0 auto 3px" }}>{joueur.pseudo}</div>
          <div style={{ color:myColor,fontSize:10,fontWeight:700,marginBottom:4,display:"flex",alignItems:"center",justifyContent:"center",gap:4 }}><RankIcon drix={joueur.drix||1000} size={11}/>{myTitre}</div>
          <div style={{ fontSize:20,fontWeight:900,color:"#f97316",lineHeight:1, animation: shaking ? "drixCountPulse 0.4s ease-in-out infinite" : "none", display:"inline-block" }}>{animMy}</div>
          <div style={{ fontSize:9,color:"#475569" }}>DRIX</div>
        </div>

        {/* VS */}
        <div style={{ textAlign:"center",padding:"0 6px",flexShrink:0 }}>
          <div style={{ width:46,height:46,borderRadius:"50%",background:"linear-gradient(135deg,#a78bfa,#f97316)",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:"0 0 24px rgba(168,85,247,0.45)",margin:"0 auto 8px",animation:"rivalPulse 2.5s ease infinite" }}>
            <Swords size={18} color="#fff"/>
          </div>
          <div style={{ fontSize:10,fontWeight:900,color:"#a78bfa",letterSpacing:3 }}>VS</div>
        </div>

        {/* RIVAL */}
        <div style={{ flex:1,textAlign:"center" }}>
          <div style={{ position:"relative",display:"inline-block",marginBottom:10 }}>
            <div style={{ width:74,height:74,borderRadius:"50%",background:`${rColor}20`,border:`3px solid ${rColor}`,display:"flex",alignItems:"center",justifyContent:"center",overflow:"hidden",boxShadow:`0 0 28px ${rColor}44`,margin:"0 auto" }}>
              {rival.photo ? <img src={rival.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <RankIcon drix={rival.drix||1000} size={30}/>}
            </div>
            <div style={{ position:"absolute",bottom:-5,left:"50%",transform:"translateX(-50%)",background:rColor,borderRadius:8,padding:"2px 7px",fontSize:8,fontWeight:900,color:"#000",whiteSpace:"nowrap",letterSpacing:.5 }}>RIVAL</div>
          </div>
          <div style={{ fontWeight:900,fontSize:14,marginBottom:3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",maxWidth:90,margin:"0 auto 3px" }}>{rival.pseudo}</div>
          <div style={{ color:rColor,fontSize:10,fontWeight:700,marginBottom:4,display:"flex",alignItems:"center",justifyContent:"center",gap:4 }}><RankIcon drix={rival.drix||1000} size={11}/>{rTitre}</div>
          <div style={{ fontSize:20,fontWeight:900,color:"#f97316",lineHeight:1, animation: shaking ? "drixCountPulse 0.4s ease-in-out infinite" : "none", display:"inline-block" }}>{animRv}</div>
          <div style={{ fontSize:9,color:"#475569" }}>DRIX</div>
        </div>
      </div>

      {/* Barre de probabilités */}
      <div style={{ marginTop:20 }}>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8 }}>
          <span style={{ fontSize:12,fontWeight:800,color:myColor }}>{probMoi}%</span>
          <div style={{ textAlign:"center" }}>
            <span style={{ fontSize:9,color:analyse.color,fontWeight:700,background:`${analyse.color}18`,padding:"3px 8px",borderRadius:20,border:`1px solid ${analyse.color}44` }}>
              <EmoIcon e={analyse.emoji} size={14} style={{verticalAlign:"-2px",marginRight:4}}/>{analyse.label}
            </span>
          </div>
          <span style={{ fontSize:12,fontWeight:800,color:rColor }}>{probRival}%</span>
        </div>
        <div style={{ height:7,background:"#ffffff0d",borderRadius:99,overflow:"hidden",position:"relative" }}>
          <div style={{ position:"absolute",left:0,top:0,height:"100%",width:`${probMoi}%`,background:`linear-gradient(90deg,${myColor},${myColor}bb)`,borderRadius:99 }}/>
        </div>
        <div style={{ textAlign:"center",marginTop:7,fontSize:10,color:"#64748b" }}>{analyse.sub}</div>
      </div>
    </div>
  );
};

// ── RENDRE LES DRIX D'UN DUEL ─────────────────────────────────────────────────
// Partie « argent » de l'annulation, isolée pour que le retrait de la victoire
// dans les statistiques puisse avoir lieu même quand il n'y a aucun DRIX à rendre
// (cas d'une partie amicale).
//
// ⚠️ IDEMPOTENTE PAR CONSTRUCTION. On ne « rejoue pas les mouvements à l'envers » :
// on calcule, pour chaque joueur, le SOLDE de DRIX que ce duel lui a laissé (somme
// de tous ses mouvements portant ce duel_id, annulations comprises) et on retire
// exactement ce solde. Après un premier passage le solde vaut 0, donc un deuxième
// passage ne retire plus rien. C'est ce qui protège du double comptage quand une
// contestation ET une annulation admin tombent sur le même duel.
//
// ⚠️ replierSurLeTemps est RÉSERVÉ À L'ADMIN. Les tout premiers duels de l'appli
// n'ont pas de duel_id sur leurs mouvements ; le seul moyen de les retrouver est une
// fenêtre de temps, qui ramasse aussi les DRIX gagnés AILLEURS (comptage de finish,
// chrono, bonus admin). Côté joueur c'est inutile — on ne conteste que dans les 24 h,
// donc uniquement des duels récents, qui ont tous un duel_id — et ce serait dangereux :
// le joueur perdrait des DRIX gagnés à l'entraînement.
const rendreLesDrixDuDuel = async (d, ids, parQui, replierSurLeTemps) => {
  // ⚠️ Une lecture qui ÉCHOUE ne doit pas être confondue avec « rien à rendre » :
  // sans ça, une coupure réseau annoncerait au joueur qu'il n'y avait aucun DRIX en
  // jeu alors que ses points sont toujours partis.
  let echecLecture = false;
  let mvts = await sb(`drix_mouvements?duel_id=eq.${d.id}&select=*`)
    .catch(() => { echecLecture = true; return []; });
  if (echecLecture) return { ok:false, raison:"les DRIX de ce match n'ont pas pu être lus" };

  let orphelins = false;
  if ((mvts || []).length === 0 && replierSurLeTemps) {
    const t = new Date(d.date).getTime();
    if (!Number.isFinite(t)) return { ok:false, raison:"date du duel illisible" };
    const bruts = await sb(`drix_mouvements?joueur_id=in.(${ids.join(",")})&duel_id=is.null&date=gte.${t-60*1000}&date=lte.${t+30*60*1000}&select=*`).catch(()=>[]);
    // Filtre décisif : on ne garde que les mouvements dont l'adversaire est bien l'un
    // des deux joueurs du duel. Ceux du comptage de finish, du chrono ou d'un
    // ajustement admin portent un autre libellé et sont donc écartés.
    // startsWith et pas égalité stricte : un duel de rivalité hebdo écrit
    // « Beub ⚔️ Rivalité Hebdo » dans adversaire_pseudo (AppJoueurs.jsx:5541).
    const noms = [d.challenger_pseudo, d.defie_pseudo].filter(Boolean);
    mvts = (bruts || []).filter(m => noms.some(n => String(m.adversaire_pseudo || "").startsWith(n)));
    orphelins = mvts.length > 0;
  }
  // aucunMouvement distingue « la base ne contient rien pour ce match » de « on a
  // trouvé les mouvements mais le remboursement a échoué » : les deux donnent une
  // liste `rendus` vide, mais ce n'est pas du tout la même chose à annoncer.
  if ((mvts || []).length === 0) return { ok:true, rendus:[], echecs:[], aucunMouvement:true, raison:"aucun mouvement DRIX trouvé pour ce match" };

  // Les mouvements trouvés par le repli n'ont pas de duel_id. On les rattache AVANT
  // d'écrire la trace : sinon, au passage suivant, la requête principale ne verrait
  // que la trace (−X) et le solde repartirait à l'envers — l'annulation rendrait le
  // duel une deuxième fois.
  // ⚠️ UN SEUL PATCH, pas une boucle : un rattachement à moitié fait laisserait des
  // mouvements orphelins que plus rien ne pourrait retrouver (la requête principale
  // ne renverrait plus 0 ligne, donc le repli ne se déclencherait plus jamais).
  if (orphelins) {
    let echecRattache = false;
    await sb(`drix_mouvements?id=in.(${mvts.map(m=>m.id).join(",")})&duel_id=is.null`, {
      method:"PATCH", prefer:"return=minimal", body:JSON.stringify({ duel_id: d.id }),
    }).catch(() => { echecRattache = true; });
    if (echecRattache) return { ok:false, raison:"les anciens mouvements n'ont pas pu être rattachés au match" };
  }

  // Solde restant par joueur
  const solde = {}, pseudos = {};
  mvts.forEach(m => {
    solde[m.joueur_id] = (solde[m.joueur_id] || 0) + Number(m.variation || 0);
    if (m.joueur_pseudo) pseudos[m.joueur_id] = m.joueur_pseudo;
  });

  const rendus = [], echecs = [];
  for (const [pid, delta] of Object.entries(solde)) {
    if (!delta) continue;                       // déjà rendu pour ce joueur
    const j = await sb(`joueurs?id=eq.${pid}&select=drix,pseudo,anonymise`).catch(()=>[]).then(r=>r?.[0]);
    if (!j || j.anonymise) continue;
    const nom = j.pseudo || pseudos[pid] || "?";
    const avant = j.drix ?? 1000;
    const apres = Math.max(0, avant - delta);
    // Chaque joueur est traité à part : une panne sur l'un ne doit pas priver l'autre
    // de son remboursement, ni faire exploser toute la fonction.
    try {
      await sb(`joueurs?id=eq.${pid}`, { method:"PATCH", prefer:"return=minimal",
        body:JSON.stringify({ drix:apres }) });
    } catch { echecs.push(`${nom} : DRIX non rendus`); continue; }
    // La trace porte le duel_id : c'est elle qui ramène le solde à 0 et rend
    // l'opération rejouable sans danger. Si elle manque, le duel pourrait être
    // remboursé une deuxième fois — d'où le signalement.
    try {
      await sb("drix_mouvements", { method:"POST", prefer:"return=minimal", body:JSON.stringify({
        joueur_id: pid, joueur_pseudo: nom,
        adversaire_pseudo: `${parQui} (annulation)`,
        variation: -delta, drix_avant: avant, drix_apres: apres,
        resultat: "annule", duel_id: d.id, date: Date.now(),
      })});
    } catch { echecs.push(`${nom} : trace non enregistrée`); }
    rendus.push({ pseudo: nom, delta, avant, apres });
  }

  return { ok:true, rendus, echecs, orphelins };
};

// ── ANNULER UN DUEL ───────────────────────────────────────────────────────────
// Rend les DRIX aux deux joueurs ET retire la victoire des statistiques.
// Appelée à DEUX endroits : quand un joueur conteste un résultat (automatique,
// décision de Thomas du 21/08/2026) et quand l'admin annule un duel à la main.
const annulerDrixDuDuel = async (d, { parQui = "Admin", replierSurLeTemps = false } = {}) => {
  const ids = [d?.challenger_id, d?.defie_id].filter(Boolean);
  if (!d?.id || ids.length === 0) return { ok:false, raison:"duel incomplet" };

  // Une partie amicale (invitation amicale ET mode « Jouer en ligne ») ne met AUCUN
  // DRIX en jeu : appliquerDrixDuel sort avant d'écrire quoi que ce soit. Il n'y a
  // donc rien à rendre — et surtout il ne faut pas aller chercher plus loin, sinon on
  // pioche dans les DRIX gagnés ailleurs.
  // ⚠️ On ne QUITTE PAS la fonction pour autant : une amicale compte bien dans les
  // statistiques (finaliserDuel appelle upsertStatsRow sans regarder le type), donc
  // sa victoire doit être retirée comme celle des autres.
  const sansEnjeu = d.type === "amical";
  const drix = sansEnjeu
    ? { ok:true, rendus:[], echecs:[] }
    : await rendreLesDrixDuDuel(d, ids, parQui, replierSurLeTemps);
  // Si les DRIX n'ont pas pu être traités, on ne touche pas non plus aux stats :
  // mieux vaut un duel intact qu'un duel à moitié annulé.
  if (!drix.ok) return drix;

  // Stats : la garde est le STATUT du duel, pas le nombre de remboursements. Le duel
  // ne passe qu'une seule fois de "termine" à "conteste"/"annule_admin", donc la
  // victoire n'est retirée qu'une fois.
  let statsFaites = false;
  if (d.statut === "termine" && d.gagnant_id) {
    const perdant_id = d.gagnant_id === d.challenger_id ? d.defie_id : d.challenger_id;
    for (const [pid, champ] of [[d.gagnant_id,"victoires"],[perdant_id,"defaites"]]) {
      if (!pid) continue;
      const s = await sb(`stats_joueurs?joueur_id=eq.${pid}&select=*`).catch(()=>[]).then(r=>r?.[0]);
      if (!s) continue;
      // Si le joueur a remis ses stats à zéro APRÈS ce match, la victoire/défaite à
      // retirer est dans les compteurs d'avant (…_avant_reset), pas dans les courants.
      const reset = await sb(`joueurs?id=eq.${pid}&select=stats_reset_at`).then(r => Number(r?.[0]?.stats_reset_at) || 0).catch(() => 0);
      const dateDuel = typeof d.date === "number" ? d.date : new Date(d.date).getTime();
      const avantReset = reset > 0 && Number.isFinite(dateDuel) && dateDuel < reset;
      const cChamp = avantReset ? `${champ}_avant_reset` : champ;
      const cParties = avantReset ? "parties_avant_reset" : "parties";
      await sb(`stats_joueurs?joueur_id=eq.${pid}`, { method:"PATCH", prefer:"return=minimal", body:JSON.stringify({
        [cChamp]: Math.max(0,(s[cChamp]||0)-1), [cParties]: Math.max(0,(s[cParties]||0)-1),
      })}).catch(()=>{});
      statsFaites = true;
    }
  }

  return { ok:true, rendus:drix.rendus, echecs:drix.echecs, orphelins:drix.orphelins,
           aucunMouvement:drix.aucunMouvement, sansEnjeu, statsFaites };
};

// `choisirAmi` : ouverte par « Défier un ami » → on arrive sur la liste des amis, sans la fenêtre de rivalité.
const PageDefi = ({ joueur, setPage, choisirAmi = false }) => {
  const [amis, setAmis] = useState([]);
  const [amisData, setAmisData] = useState({});
  const [matchsActifs, setMatchsActifs] = useState([]);
  const [resultsAContester, setResultsAContester] = useState([]);
  // Contestations déjà parties (une par duel) : sans ça, deux appuis rapides sur
  // le bouton lanceraient deux annulations en parallèle.
  const contestEnVol = useRef({});

  // Contester un résultat → les DRIX du match sont rendus TOUT DE SUITE aux deux
  // joueurs, et c'est définitif (choix de Thomas, 21/08/2026). Le duel passe en
  // « contesté » : il sort du classement et apparaît dans l'admin.
  const contesterResultat = async (d) => {
    if (!d?.id || contestEnVol.current[d.id]) return;
    const ok = await confirmer(
      `⚠️ Contester ce résultat ?\n\n${d.challenger_pseudo} vs ${d.defie_pseudo}\n\n` +
      `Les DRIX de ce match seront rendus immédiatement aux deux joueurs, et le match ne comptera plus.\n\n` +
      `C'est définitif : il ne pourra pas être remis.`,
      { danger:true, ok:"Contester" }
    );
    if (!ok) return;
    contestEnVol.current[d.id] = true;
    try {
      // Le duel change d'état AVANT le remboursement : s'il repassait par la
      // liste entre-temps, il ne serait plus proposé à la contestation.
      await sb(`duels?id=eq.${d.id}`, { method:"PATCH", prefer:"return=minimal",
        body:JSON.stringify({ statut:"conteste" }) });
      setResultsAContester(x => x.filter(r => r.id !== d.id));

      // Pas de repli par fenêtre de temps ici : on ne conteste que dans les 24 h,
      // donc uniquement des duels récents, qui portent tous un duel_id.
      const r = await annulerDrixDuDuel(d, { parQui: joueur?.pseudo || "Contestation", replierSurLeTemps:false });
      const souci = (r.echecs && r.echecs.length)
        ? `\n\n⚠️ Un souci est survenu :\n${r.echecs.map(e => "• " + e).join("\n")}\nPréviens Thomas avec une capture de ce message.`
        : "";
      if (!r.ok) {
        await alerter(`Le match est bien contesté, mais les DRIX n'ont pas pu être rendus.\n\nRaison : ${r.raison}\n\nPréviens Thomas, il peut le faire depuis l'admin.`);
      } else if (r.sansEnjeu) {
        await alerter(`Match contesté ✅\n\nC'était une partie amicale : aucun DRIX n'était en jeu, il n'y avait donc rien à rendre.` +
          (r.statsFaites ? `\n\nLe match a été retiré de vos statistiques.` : ""));
      } else if (r.aucunMouvement) {
        await alerter(`Match contesté ✅\n\nAucun mouvement de DRIX n'a été retrouvé pour ce match. Si tu penses que des points sont en jeu, préviens Thomas.`);
      } else if (!r.rendus || r.rendus.length === 0) {
        // Les mouvements existaient, mais AUCUN n'a pu être rendu. Ne surtout pas
        // afficher « rien à rendre » : le joueur croirait que tout va bien.
        await alerter(`Match contesté ✅\n\nMais aucun DRIX n'a pu être rendu.${souci || "\n\nPréviens Thomas."}`);
      } else {
        const detail = r.rendus.map(x => `• ${x.pseudo} : ${x.delta > 0 ? "−" : "+"}${Math.abs(x.delta)} → ${x.apres} DRIX`).join("\n");
        await alerter(`Match contesté ✅\n\nLes DRIX ont été rendus :\n${detail}\n\nCe match ne compte plus au classement.${souci}`);
      }
    } catch (e) {
      await alerter("La contestation a échoué : " + (e?.message || "erreur inconnue"));
    } finally {
      delete contestEnVol.current[d.id];
    }
  };
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState(false);
  const listeAmisRef = useRef(null);
  useEffect(() => { if (choisirAmi && !loading && !erreur) listeAmisRef.current?.scrollIntoView({ block:"start" }); }, [choisirAmi, loading, erreur]);
  const [tab, setTab] = useState("1v1");
  const [searchDefi, setSearchDefi] = useState("");
  const [searchGlobal, setSearchGlobal] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  // ── liste amis premium (même config que la page "Mes amis") ──
  const [duelsTermines, setDuelsTermines] = useState([]);
  const [favoris, setFavoris] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem(`dp_favamis_${joueur?.id}`)||"[]")); } catch { return new Set(); } });
  const [tri, setTri] = useState("drix");      // nom|drix|ligue|matchs|victoires|defaites
  const [triOpen, setTriOpen] = useState(false);
  // ── modal défi premium ──
  const [modalAmi, setModalAmi] = useState(null); // { amiId, amiPseudo, profil }
  const [modalFromRivalite, setModalFromRivalite] = useState(false); // ouvre via rivalité hebdo ?
  const [modalData, setModalData] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [defiForm, setDefiForm] = useState({ mode:"501", manches:1, type:"classe" });
  const [sending, setSending] = useState(false);
  // ── rivalité hebdo ──
  const [rivaliteHebdo, setRivaliteHebdo] = useState(null);
  const [showRivaliteHebdo, setShowRivaliteHebdo] = useState(false);
  const [rivaliteHistory, setRivaliteHistory] = useState(null);   // duels entre moi et le rival
  const [rivaliteTimerStr, setRivaliteTimerStr] = useState("");   // countdown dynamique
  const [hideAssoLock, setHideAssoLock] = useState(() => localStorage.getItem("dp_defi_hebdo_asso_skip") === "1");
  const [rivaliteResults, setRivaliteResults] = useState({});     // {rivalId: 'won' | 'lost'}

  const charger = () => {
    if (!joueur) { setLoading(false); return; }
    const now = Date.now();
    const h24 = 86400000;
    Promise.all([
      sb(`amis?or=(joueur_id.eq.${joueur.id},ami_id.eq.${joueur.id})&statut=eq.accepte&select=*`),
      sb(`duels?or=(challenger_id.eq.${joueur.id},defie_id.eq.${joueur.id})&statut=eq.accepte&select=*`),
      sb(`duels?defie_id=eq.${joueur.id}&statut=eq.termine&valide_defie=eq.false&select=*`),
      sb(`duels?or=(challenger_id.eq.${joueur.id},defie_id.eq.${joueur.id})&statut=eq.termine&select=challenger_id,defie_id,gagnant_id`).catch(()=>[]),
    ]).then(async ([a, ma, rc, dt]) => {
      setAmis(a||[]);
      setMatchsActifs(ma||[]);
      setResultsAContester((rc||[]).filter(d => now - (d.date||0) < h24));
      setDuelsTermines(dt||[]);
      // Charger photos + DRIX des amis
      const ids = (a||[]).map(x => x.joueur_id===joueur.id ? x.ami_id : x.joueur_id);
      if (ids.length > 0) {
        const profils = await sb(`joueurs?id=in.(${ids.join(",")})&select=id,pseudo,photo,drix`).catch(()=>[]);
        const map = {};
        (profils||[]).forEach(p => { map[p.id] = p; });
        setAmisData(map);
      }
      setErreur(false); setLoading(false);
    }).catch(() => { setErreur(true); setLoading(false); });
  };
  useEffect(charger, [joueur?.id]);

  const toggleFav = (id, e) => { e?.stopPropagation?.(); setFavoris(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); try { localStorage.setItem(`dp_favamis_${joueur.id}`, JSON.stringify([...n])); } catch {} return n; }); };

  // ── Rivalité hebdo — paires aléatoires déterministes au sein de l'asso ──────
  useEffect(() => {
    if (!joueur?.id || !joueur.asso_slug) return;

    const weekKey  = `dp_rivalite_${getISOWeekKey()}`;
    const shownKey = weekKey + "_shown";
    const alreadyShown = localStorage.getItem(shownKey) === "1";

    // Si déjà calculé cette semaine → on charge depuis le cache
    const stored = localStorage.getItem(weekKey);
    if (stored) {
      try {
        const data = JSON.parse(stored);
        setRivaliteHebdo(data);
        if (!alreadyShown && !choisirAmi) setShowRivaliteHebdo(true);
      } catch {}
      return;
    }

    // Charger tous les membres de l'asso
    sb(`joueurs?asso_slug=eq.${encodeURIComponent(joueur.asso_slug)}&select=id,pseudo,drix,photo&limit=200`)
      .then(membres => {
        if (!Array.isArray(membres) || membres.length < 2) return;

        // Tri déterministe par ID avant le shuffle (garantit même ordre sur tous les appareils)
        const sorted   = [...membres].sort((a, b) => a.id.localeCompare(b.id));
        const weekNum  = parseInt(getISOWeekKey().replace(/\D/g,""), 10) || 1;
        const shuffled = seededShuffle(sorted, weekNum);

        const n     = shuffled.length;
        const myIdx = shuffled.findIndex(j => j.id === joueur.id);
        if (myIdx === -1) return;

        // Calcul de l'index rival
        let rivalIdx;
        if (n % 2 === 1 && myIdx === n - 1) {
          // Impair : dernier joueur → se bat contre le 1er
          rivalIdx = 0;
        } else if (myIdx % 2 === 0) {
          rivalIdx = myIdx + 1;
        } else {
          rivalIdx = myIdx - 1;
        }
        const rival = shuffled[rivalIdx];

        // Si impair ET ce joueur est le 1er → il joue aussi contre le dernier
        const rival2 = (n % 2 === 1 && myIdx === 0) ? shuffled[n - 1] : null;

        const data = { rival, rival2, weekKey };
        localStorage.setItem(weekKey, JSON.stringify(data));
        setRivaliteHebdo(data);
        if (!alreadyShown) {
          if (!choisirAmi) setShowRivaliteHebdo(true);
          // Notification push au premier chargement de la semaine
          const notifKey = weekKey + "_notif";
          if (!localStorage.getItem(notifKey)) {
            localStorage.setItem(notifKey, "1");
            if ("Notification" in window) {
              const sendNotif = () => new Notification("⚔️ DartPoint — Rivalité hebdo", {
                body: `Ta rivalité cette semaine : affronte ${rival.pseudo} !`,
                icon: "/icon-192.png",
              });
              if (Notification.permission === "granted") sendNotif();
              else if (Notification.permission !== "denied")
                Notification.requestPermission().then(p => { if (p === "granted") sendNotif(); });
            }
          }
        }
      })
      .catch(() => {});
  }, [joueur?.id, joueur?.asso_slug]); // eslint-disable-line

  const fermerRivaliteHebdo = () => {
    setShowRivaliteHebdo(false);
    if (rivaliteHebdo?.weekKey) localStorage.setItem(rivaliteHebdo.weekKey + "_shown", "1");
  };

  // ── Détection : la rivalité hebdo a-t-elle été jouée cette semaine ? ──────
  // On fetch tous nos duels terminés de la semaine, puis on filtre côté client.
  useEffect(() => {
    if (!joueur?.id || !rivaliteHebdo?.rival?.id) return;
    const rivalIds = [rivaliteHebdo.rival?.id, rivaliteHebdo.rival2?.id].filter(Boolean);
    if (rivalIds.length === 0) return;
    // Début de la semaine (lundi 00:00 locale)
    const now = new Date();
    const dayOfWeek = now.getDay() || 7;
    const monday = new Date(now);
    monday.setDate(now.getDate() - dayOfWeek + 1);
    monday.setHours(0, 0, 0, 0);
    const weekStart = monday.getTime();

    // Query : mes duels de type 'rivalite' finis depuis lundi.
    // Un duel normal (type=drix) contre le rival ne compte PAS comme rivalité accomplie.
    sb(`duels?or=(challenger_id.eq.${joueur.id},defie_id.eq.${joueur.id})&type=eq.rivalite&statut=in.(termine,abandonne)&date=gte.${weekStart}&order=date.desc&select=challenger_id,defie_id,gagnant_id,statut,date`)
      .then(rows => {
        const results = {};
        for (const d of (rows||[])) {
          const opponentId = d.challenger_id === joueur.id ? d.defie_id : d.challenger_id;
          if (!rivalIds.includes(opponentId)) continue;
          if (!d.gagnant_id) continue;
          if (results[opponentId]) continue;
          results[opponentId] = d.gagnant_id === joueur.id ? "won" : "lost";
        }
        setRivaliteResults(results);
      })
      .catch(()=>{});
  }, [joueur?.id, rivaliteHebdo?.rival?.id, rivaliteHebdo?.rival2?.id]);

  // ── Timer countdown jusqu'à dimanche minuit (tourne dès que rivaliteHebdo est chargé) ──
  useEffect(() => {
    if (!rivaliteHebdo) return;
    const calcTimer = () => {
      const now = new Date();
      const dim = new Date(now);
      const daysUntilSun = (7 - now.getDay()) % 7 || 7;
      dim.setDate(now.getDate() + daysUntilSun);
      dim.setHours(23, 59, 59, 0);
      const diff = dim - now;
      if (diff <= 0) { setRivaliteTimerStr("Terminé"); return; }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      if (d > 0) setRivaliteTimerStr(`${d}j ${h}h`);
      else if (h > 0) setRivaliteTimerStr(`${h}h ${m}min`);
      else setRivaliteTimerStr(`${m}min`);
    };
    calcTimer();
    const t = setInterval(calcTimer, 60000);
    return () => clearInterval(t);
  }, [rivaliteHebdo]);

  // ── Historique des duels entre moi et mon rival ────────────────────────────
  useEffect(() => {
    if (!showRivaliteHebdo || !rivaliteHebdo?.rival?.id || !joueur?.id) return;
    const rid = rivaliteHebdo.rival.id;
    setRivaliteHistory(null);
    sb(`duels?or=(and(challenger_id.eq.${joueur.id},defie_id.eq.${rid}),and(challenger_id.eq.${rid},defie_id.eq.${joueur.id}))&statut=eq.termine&order=date.desc&select=*&limit=20`)
      .then(data => setRivaliteHistory(data || []))
      .catch(() => setRivaliteHistory([]));
  }, [showRivaliteHebdo, rivaliteHebdo?.rival?.id, joueur?.id]); // eslint-disable-line

  // ── Recherche globale debounced ──
  useEffect(() => {
    const q = searchDefi.trim();
    if (q.length < 2) { setSearchGlobal([]); setSearchLoading(false); return; }
    setSearchLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await sb(`joueurs?pseudo=ilike.*${encodeURIComponent(q)}*&select=id,pseudo,drix,photo&limit=10`);
        setSearchGlobal(Array.isArray(res) ? res : []);
      } catch { setSearchGlobal([]); }
      setSearchLoading(false);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchDefi]);

  const ouvrirModal = async (a) => {
    const amiId = a.joueur_id===joueur.id ? a.ami_id : a.joueur_id;
    const amiPseudo = a.joueur_id===joueur.id ? a.ami_pseudo : a.joueur_pseudo;
    const profil = amisData[amiId] || {};
    setModalFromRivalite(false); // chemin normal = duel ELO classique
    setModalAmi({ amiId, amiPseudo, profil });
    setModalData(null);
    setModalLoading(true);
    setDefiForm({ mode:"501", manches:1, type:"classe" });
    try {
      const [duelsAdv, allJ] = await Promise.all([
        sb(`duels?or=(challenger_id.eq.${amiId},defie_id.eq.${amiId})&order=date.desc&select=*`).catch(()=>[]),
        sb(`joueurs?order=drix.desc&select=id,drix`).catch(()=>[]),
      ]);
      setModalData({ duelsAdv: duelsAdv||[], allJoueurs: allJ||[] });
    } catch {}
    setModalLoading(false);
  };

  const envoyerDefi = async () => {
    if (!modalAmi || sending) return;
    setSending(true);
    try {
      // Détermination du type de duel :
      // - 'rivalite' si ouvert depuis le bouton 'Défier mon rival' du bloc Rivalité Hebdo
      // - 'amical' si l'utilisateur a choisi 'amical' dans la modal
      // - 'drix' sinon (duel classé ELO standard)
      const duelType = modalFromRivalite
        ? "rivalite"
        : (defiForm.type === "classe" ? "drix" : "amical");
      const res = await sb("duels", { method:"POST", body:JSON.stringify({
        challenger_id: joueur.id, challenger_pseudo: joueur.pseudo,
        defie_id: modalAmi.amiId, defie_pseudo: modalAmi.amiPseudo,
        statut:"accepte", type: duelType,
        mode: defiForm.mode === "Cricket" ? "Cricket" : defiForm.mode,
        manches: defiForm.mode === "Cricket" ? 1 : defiForm.manches,
        date: Date.now(), valide_challenger:false, valide_defie:false,
        score_manches_challenger:0, score_manches_defie:0,
      })});
      const newDuel = Array.isArray(res) ? res[0] : res;
      if (newDuel?.id) {
        setModalAmi(null);
        setModalFromRivalite(false);
        if (defiForm.mode === "Cricket") {
          localStorage.setItem("dp_cricket_duel", JSON.stringify({
            duelId: newDuel.id,
            challengerId: joueur.id, challengerPseudo: joueur.pseudo, challengerDrix: joueur.drix||1000,
            defiId: modalAmi.amiId, defiPseudo: modalAmi.amiPseudo, defiDrix: modalAmi.profil?.drix||1000,
            type: duelType,
          }));
          setPage("cricket-config");
        } else {
          setPage("scoreur-duel-" + newDuel.id);
        }
      }
    } catch(e) { console.error("Erreur défi:", e); }
    setSending(false);
  };

  if (!joueur) return <div style={{ textAlign:"center",padding:60 }}><p style={{ color:C.muted }}>Connecte-toi pour accéder aux défis.</p><Btn onClick={()=>setPage("connexion")}>Se connecter</Btn></div>;
  if (loading) return <Spinner/>;
  if (erreur) return (
    <div style={{ maxWidth:460, margin:"0 auto", padding:"40px 20px", textAlign:"center" }}>
      <p style={{ fontSize:16, marginBottom:18 }}>Impossible de charger tes amis et tes matchs.</p>
      <div style={{ display:"flex", gap:10, justifyContent:"center" }}>
        <Btn onClick={()=>{ setLoading(true); charger(); }} style={{ minHeight:44 }}>Réessayer</Btn>
        <Btn variant="dark" onClick={()=>setPage("home")} style={{ minHeight:44 }}>Accueil</Btn>
      </div>
    </div>
  );

  // ── stats calculées pour la modal ──
  const buildModalStats = () => {
    if (!modalData || !modalAmi) return {};
    const { duelsAdv, allJoueurs } = modalData;
    const amiId = modalAmi.amiId;
    const hisDrix = modalAmi.profil?.drix || 1000;
    const myDrix = joueur.drix || 1000;
    const termines = duelsAdv.filter(d => d.statut==="termine");
    const wins = termines.filter(d => d.gagnant_id===amiId).length;
    const winRate = termines.length ? Math.round(wins/termines.length*100) : 50;
    const derniers10 = termines.slice(0,10);
    const wins10 = derniers10.filter(d => d.gagnant_id===amiId).length;
    const formePct = derniers10.length ? wins10/derniers10.length : 0.5;
    const resultats5 = termines.slice(0,5).map(d => d.gagnant_id===amiId ? "V" : "D");
    const wins5 = resultats5.filter(r=>r==="V").length;
    const formeLabel = wins5>=4?"Très en forme":wins5>=3?"En forme":wins5>=2?"Stable":"En difficulté";
    const formeColor = wins5>=4?"#22c55e":wins5>=3?"#60a5fa":wins5>=2?"#f59e0b":"#ef4444";
    const faceAFace = termines.filter(d => (d.challenger_id===amiId&&d.defie_id===joueur.id)||(d.defie_id===amiId&&d.challenger_id===joueur.id));
    const fafWins = faceAFace.filter(d => d.gagnant_id===amiId).length;
    const fafLoses = faceAFace.length - fafWins;
    const avgFinish = termines.length ? Math.round(termines.reduce((s,d)=>s+(d.finish||0),0)/termines.length) : 0;
    const bigFinishes = termines.filter(d => (d.finish||0)>100).length;
    const styleObj = (() => {
      if (winRate>=65&&formePct>=0.6) return {emoji:"🏆",label:"Dominateur",desc:"Écrase ses adversaires"};
      if (avgFinish>=80||bigFinishes>=3) return {emoji:"💥",label:"Finisseur",desc:"Conclut avec de grands finishes"};
      if (formePct>=0.7) return {emoji:"🔥",label:"En feu",desc:"Série impressionnante en cours"};
      if (winRate>=50) return {emoji:"⚔️",label:"Régulier",desc:"Performant sur la durée"};
      return {emoji:"🎯",label:"Imprévisible",desc:"Résultats difficiles à prévoir"};
    })();
    const dangerositeScore = Math.min(100, Math.round((winRate*0.5) + ((hisDrix/2000)*30) + (formePct*20)));
    const dangerColor = dangerositeScore>=80?"#ef4444":dangerositeScore>=60?"#f97316":dangerositeScore>=40?"#f59e0b":"#22c55e";
    const EA = 1/(1+Math.pow(10,(hisDrix-myDrix)/400));
    const probaVictoire = Math.round(EA*100);
    const nbManches = Math.max(1, defiForm.manches);
    const K = 32 * nbManches;
    const gainElo = Math.max(7 * nbManches, Math.round(K*(1-EA)));   // plancher 7/manche
    const perteElo = Math.max(7 * nbManches, Math.round(K*EA));      // plancher 7/manche
    const posAdv = allJoueurs.findIndex(x=>x.id===amiId);
    const classAdv = posAdv>=0 ? posAdv+1 : null;
    const pointFaibleObj = (() => {
      if (formePct<0.4&&derniers10.length>=5) return {emoji:"😰",label:"Pression",desc:"Perd sous la pression"};
      if (avgFinish<60&&termines.length>=5) return {emoji:"🛡️",label:"Finishes",desc:"Peut rater ses finishes"};
      if (winRate<40) return {emoji:"📉",label:"Régularité",desc:"Résultats irréguliers"};
      return {emoji:"🎯",label:"Grands finishes",desc:"Peut rater les grands finishes"};
    })();
    return { winRate, formePct, resultats5, formeLabel, formeColor, faceAFace, fafWins, fafLoses, styleObj, dangerositeScore, dangerColor, probaVictoire, gainElo, perteElo, classAdv, pointFaibleObj, hisDrix, myDrix };
  };
  const ms = modalAmi ? buildModalStats() : {};

  return (
    <div style={{ maxWidth:700,margin:"0 auto",padding:"20px 16px" }}>

      <style>{`
        @keyframes defisGlow { 0%,100%{background-position:0% 50%} 50%{background-position:100% 50%} }
        @keyframes defisIn { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes defisShine { 0%{transform:translateX(-120%) skewX(-12deg)} 100%{transform:translateX(320%) skewX(-12deg)} }
        @keyframes defisPulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.85;transform:scale(1.01)} }
        @keyframes defisTimerBlink { 0%,100%{opacity:1} 50%{opacity:.45} }
        /* Halo lumineux qui respire autour du VS */
        @keyframes defisVsHalo { 0%,100%{transform:scale(1);opacity:.5} 50%{transform:scale(1.22);opacity:.12} }
        /* Micro-appui premium (transform uniquement → aucun coût de rendu).
           !important obligatoire : certains boutons portent une animation (defisPulse)
           qui piloterait sinon le transform et neutraliserait l'appui. */
        .defi-press { transition: transform .14s cubic-bezier(.22,.61,.36,1), box-shadow .18s ease; }
        .defi-press:active { transform: scale(.972) !important; }
        @media (prefers-reduced-motion: reduce){
          .defi-press { transition:none; }
          .defi-vs-halo { animation:none !important; }
        }
      `}</style>

      <button onClick={()=>setPage("home")} style={{ background:"none",border:"none",color:C.muted,cursor:"pointer",marginBottom:8,fontSize:13,display:"flex",alignItems:"center",gap:6,padding:"10px 6px",minHeight:44,touchAction:"manipulation" }}><ArrowLeft size={16}/> Accueil</button>

      {/* ── Défi hebdo verrouillé ── */}
      {(amis.length < 10 || !joueur.asso_slug) && !hideAssoLock && (
        <div style={{ background:"#f9731608",border:"1px solid #f9731633",borderRadius:14,padding:"14px 16px",marginBottom:16 }}>
          <div style={{ display:"flex",alignItems:"flex-start",gap:12,marginBottom:!joueur.asso_slug?14:0 }}>
            <Trophy size={18} color="#f97316" style={{ flexShrink:0,marginTop:2 }}/>
            <div style={{ flex:1 }}>
              <div style={{ fontWeight:700,fontSize:13,color:"#fed7aa" }}>Rivalité de la Semaine — verrouillée</div>
              <div style={{ fontSize:12,color:C.muted,marginTop:2 }}>
                {!joueur.asso_slug
                  ? <>Choisis une <strong style={{ color:"#f97316" }}>association</strong> pour débloquer la rivalité hebdomadaire et ses récompenses DRIX.</>
                  : <>Ajoute <strong style={{ color:"#f97316" }}>{10 - amis.length} ami{10 - amis.length > 1 ? "s" : ""}</strong> supplémentaire{10 - amis.length > 1 ? "s" : ""} pour débloquer la rivalité hebdomadaire.</>
                }
              </div>
            </div>
          </div>
          {!joueur.asso_slug && (
            <div style={{ display:"flex",gap:8,marginLeft:30 }}>
              <button onClick={()=>setPage("reglages")}
                style={{ flex:2,background:"linear-gradient(135deg,#f97316,#ea580c)",border:"none",color:"#fff",borderRadius:10,padding:"9px 0",fontSize:12,fontWeight:800,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:6,touchAction:"manipulation" }}>
                <Users size={13}/> Choisir une association
              </button>
              <button onClick={()=>{ localStorage.setItem("dp_defi_hebdo_asso_skip","1"); setHideAssoLock(true); }}
                style={{ flex:1,background:"#1a1a1a",border:`1px solid ${C.border}`,color:C.muted,borderRadius:10,padding:"9px 0",fontSize:11,fontWeight:600,cursor:"pointer",touchAction:"manipulation" }}>
                Ne plus demander
              </button>
            </div>
          )}
        </div>
      )}

      {/* Onglets « Défier un ami » / « Doublette 2v2 » — images fournies par Thomas, taillées
          EXACTEMENT au format du bouton (1666x428 pour 166,6x42,8 réels, soit 10x).
          Le texte est DANS l'image : `aria-label` porte ce qu'il faut lire à voix haute, et
          l'onglet actif se signale par un halo orange, pas par une couleur de fond. */}
      <div style={{ display:"flex",gap:10,marginBottom:10 }}>
        {[
          { cle:"1v1", img:"/defi/defier-un-ami.webp", label:"Défier un ami" },
          { cle:"doublette", img:"/defi/doublette.webp", label:"Doublette 2v2" },
        ].map((o) => {
          const actif = tab === o.cle;
          return (
            <button key={o.cle} onClick={()=>setTab(o.cle)} aria-label={o.label} aria-pressed={actif}
              style={{ flex:1, padding:0, border:"none", background:"none", cursor:"pointer",
                borderRadius:12, overflow:"hidden", lineHeight:0, touchAction:"manipulation",
                transition:"all .15s", opacity: actif ? 1 : .62,
                transform: actif ? "translateY(0)" : "translateY(-2px)",
                boxShadow: actif ? "0 0 0 2px #f97316, 0 10px 22px -12px rgba(249,115,22,.8)" : "none" }}>
              <img src={o.img} alt="" width={1666} height={428}
                style={{ width:"100%",height:"auto",display:"block",borderRadius:12 }}/>
            </button>
          );
        })}
      </div>

      {/* Raccourci vers le Classement DRIX — image pleine largeur (3432x424 pour 343,2x42,4 réels).
          Ce n'est PAS un onglet : il quitte la page, d'où l'absence d'état actif. */}
      <button onClick={()=>setPage("drix")} aria-label="Classement DRIX"
        style={{ width:"100%", padding:0, border:"none", background:"none", cursor:"pointer",
          borderRadius:12, overflow:"hidden", lineHeight:0, marginBottom:20,
          touchAction:"manipulation", transition:"all .15s" }}>
        <img src="/defi/classement-drix.webp" alt="" width={3432} height={424}
          style={{ width:"100%",height:"auto",display:"block",borderRadius:12 }}/>
      </button>

      {/* « Affronter un bot » a été retiré d'ici : le mode reste accessible depuis
          la Salle de jeux (carte « Affronte un bot » → page scoreur-bot). */}

      {tab==="doublette" && <DoubletteFlow joueur={joueur} amis={amis} amisData={amisData} setPage={setPage}/>}

      {tab==="1v1" && <>
      {resultsAContester.length > 0 && (
        <div style={{ marginBottom:24 }}>
          <h2 style={{ fontWeight:700,fontSize:16,marginBottom:12,color:C.red,display:"flex",alignItems:"center",gap:6 }}><AlertCircle size={16} color={C.red}/>Résultats à contester ({resultsAContester.length})</h2>
          <p style={{ color:C.muted,fontSize:12,marginBottom:12 }}>Tu n'étais peut-être pas présent — tu peux contester dans les 24h.</p>
          {resultsAContester.map(d => {
            const heuresRestantes = Math.max(0, Math.floor((86400000 - (Date.now() - (d.date||0))) / 3600000));
            const { sc, sd } = (() => {
              let sc = d.score_manches_challenger ?? 0, sd = d.score_manches_defie ?? 0;
              if (sc === sd && sc > 0 && d.gagnant_id) { if (d.gagnant_id === d.challenger_id) sd = 0; else sc = 0; }
              return { sc, sd };
            })();
            return (
              <div key={d.id} style={{ background:C.card,border:`2px solid ${C.red}44`,borderRadius:12,padding:16,marginBottom:10 }}>
                <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8 }}>
                  <div>
                    <div style={{ fontWeight:700,fontSize:15,display:"flex",alignItems:"center",gap:5 }}><Swords size={13} color={C.red}/>vs {d.challenger_pseudo}</div>
                    <div style={{ color:C.muted,fontSize:12 }}>{d.mode} · Résultat : {sc}-{sd} pour {d.gagnant_pseudo}</div>
                  </div>
                  <span style={{ background:C.red+"22",color:C.red,borderRadius:20,padding:"3px 10px",fontSize:12,fontWeight:700,display:"inline-flex",alignItems:"center",gap:4 }}><Clock size={11}/>{heuresRestantes}h</span>
                </div>
                <div style={{ display:"flex",gap:8 }}>
                  <Btn onClick={async ()=>{ await sb(`duels?id=eq.${d.id}`,{method:"PATCH",body:JSON.stringify({valide_defie:true}),prefer:"return=minimal"}); setResultsAContester(x=>x.filter(r=>r.id!==d.id)); }} style={{ flex:1,fontSize:13,background:C.green,display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}><Check size={13}/>J'accepte le résultat</Btn>
                  <Btn onClick={()=>contesterResultat(d)} style={{ fontSize:13,background:"#2a2a2a",color:C.red,display:"flex",alignItems:"center",gap:6 }}><Zap size={13}/>Contester</Btn>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {matchsActifs.length > 0 && (
        <div style={{ marginBottom:24 }}>
          <h2 style={{ fontWeight:700,fontSize:16,marginBottom:12,color:C.green,display:"flex",alignItems:"center",gap:6 }}><Target size={16} color={C.green}/>Match en cours — Lance le scoreur !</h2>
          {matchsActifs.map(d => (
            <MatchActifCard key={d.id} d={d} joueur={joueur} setPage={setPage} onAbandon={()=>setMatchsActifs(x=>x.filter(m=>m.id!==d.id))}/>
          ))}
        </div>
      )}

      {/* ── Rivalité hebdo — grande carte immersive ── */}
      {rivaliteHebdo && (() => {
        // Carte "Défi accompli" affichée quand la rivalité a déjà été jouée cette semaine
        const renderDefiAccompli = (rival, result, isSecond = false) => {
          const won = result === "won";
          const mainColor = won ? "#22c55e" : "#a78bfa"; // vert si gagné, violet doux sinon
          const mainColor2 = won ? "#16a34a" : "#7c3aed";
          const bgGradient = won
            ? "linear-gradient(135deg,#0a1f0d 0%,#051a08 50%,#0f2415 100%)"
            : "linear-gradient(135deg,#0d0010 0%,#0a0018 50%,#100010 100%)";
          return (
            <div key={`done-${rival.id}`} style={{
              position:"relative", overflow:"hidden",
              background: bgGradient,
              border:`2px solid ${mainColor}55`,
              borderRadius:22, padding:"22px 18px", marginBottom:12,
              boxShadow:`0 8px 40px ${mainColor}1a`,
              animation:"defisIn .35s ease both",
            }}>
              {/* Halos lumineux */}
              <div style={{ position:"absolute",top:-50,left:-30,width:180,height:180,borderRadius:"50%",background:`radial-gradient(circle,${mainColor}15 0%,transparent 70%)`,pointerEvents:"none" }}/>
              <div style={{ position:"absolute",bottom:-50,right:-30,width:180,height:180,borderRadius:"50%",background:`radial-gradient(circle,${mainColor2}12 0%,transparent 70%)`,pointerEvents:"none" }}/>
              {/* Stripe haute animée */}
              <div style={{ position:"absolute",top:0,left:0,right:0,height:3,background:`linear-gradient(90deg,${mainColor2},${mainColor},${mainColor2})`,backgroundSize:"200% 100%",animation:"defisGlow 3s ease infinite" }}/>
              <div style={{ position:"absolute",inset:0,background:"linear-gradient(105deg,transparent 38%,rgba(255,255,255,0.04) 50%,transparent 62%)",animation:"defisShine 7s ease infinite 1.5s",pointerEvents:"none" }}/>

              {/* Badge + label DÉFI ACCOMPLI */}
              <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:18,flexWrap:"wrap" }}>
                <div style={{ background:`linear-gradient(135deg,${mainColor},${mainColor2})`,borderRadius:8,padding:"4px 12px",display:"flex",alignItems:"center",gap:6,boxShadow:`0 0 18px ${mainColor}55`,flexShrink:0 }}>
                  {won ? <Trophy size={11} color="#fff"/> : <Check size={11} color="#fff"/>}
                  <span style={{ fontWeight:900,fontSize:11,color:"#fff",letterSpacing:.8 }}>DÉFI ACCOMPLI</span>
                </div>
                <span style={{ fontSize:11, color: won?"#86efac":"#94a3b8", fontWeight:700 }}>
                  {isSecond ? "Rivalité ×2" : "Rivalité hebdo"}
                </span>
              </div>

              {/* Icône hero */}
              <div style={{ textAlign:"center", marginBottom:14 }}>
                <div style={{ display:"inline-flex", width:84, height:84, borderRadius:"50%", background:`radial-gradient(circle,${mainColor}33,${mainColor}11)`, border:`3px solid ${mainColor}`, alignItems:"center", justifyContent:"center", boxShadow:`0 0 30px ${mainColor}66, inset 0 0 20px ${mainColor}33`, marginBottom:10 }}>
                  <span style={{ filter:`drop-shadow(0 0 8px ${mainColor})`,display:"flex" }}><EmoIcon e={won ? "🏆" : "🤝"} size={42} color={mainColor}/></span>
                </div>
                <div style={{ fontSize:22, fontWeight:900,
                  background:`linear-gradient(135deg,${mainColor},${mainColor2})`,
                  WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent",
                  textShadow:`0 0 20px ${mainColor}44`,
                  letterSpacing:.5,
                }}>
                  {won ? "VICTOIRE !" : "DÉFI JOUÉ"}
                </div>
                <div style={{ fontSize:13, color:"#cbd5e1", marginTop:4 }}>
                  {won ? `Tu as battu ${rival.pseudo}` : `Match joué contre ${rival.pseudo}`}
                </div>
              </div>

              {/* Récompense ou consolation */}
              {won && (
                <div style={{ background:`linear-gradient(135deg,${mainColor}22,${mainColor}08)`, border:`1px solid ${mainColor}55`, borderRadius:14, padding:"12px 16px", marginBottom:12, textAlign:"center", boxShadow:`0 0 16px ${mainColor}22` }}>
                  <div style={{ fontSize:10, fontWeight:800, color:"#86efac", letterSpacing:1.5, marginBottom:3 }}>RÉCOMPENSE</div>
                  <div style={{ fontSize:24, fontWeight:900, color:mainColor, lineHeight:1, textShadow:`0 0 14px ${mainColor}66` }}>+50 DRIX</div>
                  <div style={{ fontSize:11, color:"#86efac", marginTop:3 }}>Crédités sur ton compte 💎</div>
                </div>
              )}

              {/* Message vivement la semaine prochaine */}
              <div style={{ background:"linear-gradient(135deg,#0a0a14,#050510)", border:"1px solid #ffffff14", borderRadius:12, padding:"12px 14px", display:"flex", alignItems:"center", gap:10 }}>
                <span style={{ fontSize:22, filter:"drop-shadow(0 0 6px #a78bfa66)" }}>⏳</span>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontSize:11, fontWeight:800, color:"#a78bfa", letterSpacing:1.2, marginBottom:2 }}>PROCHAINE RIVALITÉ</div>
                  <div style={{ fontSize:13, color:"#cbd5e1", lineHeight:1.4 }}>
                    Vivement la semaine prochaine ! 🔥
                  </div>
                  {rivaliteTimerStr && (
                    <div style={{ fontSize:11, color:"#64748b", marginTop:3 }}>Nouvelle rivalité dans {rivaliteTimerStr}</div>
                  )}
                </div>
              </div>
            </div>
          );
        };

        const renderBigRivalCard = (rival, isSecond = false) => {
          // Si déjà joué cette semaine → on affiche la carte 'défi accompli'
          const result = rivaliteResults[rival.id];
          if (result) {
            return renderDefiAccompli(rival, result, isSecond);
          }

          const { emoji:rEmoji, color:rColor } = getDrixTitre(rival.drix || 1000);
          const { emoji:myEmoji, color:myColor } = getDrixTitre(joueur.drix || 1000);
          const probMoi = Math.round(100 / (1 + Math.pow(10, ((rival.drix||1000) - (joueur.drix||1000)) / 400)));
          const timerIsUrgent = rivaliteTimerStr.includes("min") && !rivaliteTimerStr.includes("h");
          const timerIsSoon   = rivaliteTimerStr.includes("h")   && !rivaliteTimerStr.includes("j");
          const timerColor    = timerIsUrgent ? "#ef4444" : timerIsSoon ? "#f97316" : "#64748b";
          return (
            <div key={rival.id}
              onClick={()=>setShowRivaliteHebdo(true)}
              style={{
                position:"relative",overflow:"hidden",cursor:"pointer",
                // Dégradé plus profond + liseré de lumière en haut
                background:"linear-gradient(160deg,#120220 0%,#0b0018 46%,#0d0014 100%)",
                border:"1.5px solid rgba(168,85,247,0.42)",
                borderRadius:24,padding:"24px 18px",marginBottom:14,
                // Ombre réaliste à 2 couches + halo violet diffus
                boxShadow:"0 18px 44px -22px #000000f2, 0 4px 12px -6px #00000099, 0 0 34px rgba(168,85,247,0.14), inset 0 1px 0 #ffffff1f",
                transition:"border-color .18s ease, box-shadow .18s ease",
                animation:"defisIn .35s ease both",
              }}
              onMouseEnter={e=>{ e.currentTarget.style.borderColor="rgba(168,85,247,0.72)"; e.currentTarget.style.boxShadow="0 22px 52px -22px #000000f2, 0 4px 12px -6px #00000099, 0 0 48px rgba(168,85,247,0.26), inset 0 1px 0 #ffffff2b"; }}
              onMouseLeave={e=>{ e.currentTarget.style.borderColor="rgba(168,85,247,0.42)"; e.currentTarget.style.boxShadow="0 18px 44px -22px #000000f2, 0 4px 12px -6px #00000099, 0 0 34px rgba(168,85,247,0.14), inset 0 1px 0 #ffffff1f"; }}
            >
              <div style={{ position:"absolute",top:-50,left:-30,width:180,height:180,borderRadius:"50%",background:`radial-gradient(circle,${myColor}12 0%,transparent 70%)`,pointerEvents:"none" }}/>
              <div style={{ position:"absolute",top:-50,right:-30,width:180,height:180,borderRadius:"50%",background:`radial-gradient(circle,${rColor}12 0%,transparent 70%)`,pointerEvents:"none" }}/>
              <div style={{ position:"absolute",top:0,left:0,right:0,height:3,background:"linear-gradient(90deg,#7c3aed,#a78bfa,#f97316,#a78bfa,#7c3aed)",backgroundSize:"300% 100%",animation:"defisGlow 3s ease infinite" }}/>
              <div style={{ position:"absolute",inset:0,background:"linear-gradient(105deg,transparent 38%,rgba(255,255,255,0.04) 50%,transparent 62%)",animation:"defisShine 7s ease infinite 1.5s",pointerEvents:"none" }}/>

              {/* Badge + Timer */}
              <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:18,flexWrap:"wrap" }}>
                <div style={{ background:"linear-gradient(135deg,#a78bfa,#7c3aed)",borderRadius:8,padding:"4px 12px",display:"flex",alignItems:"center",gap:6,boxShadow:"0 0 18px rgba(168,85,247,0.4)",flexShrink:0 }}>
                  <Swords size={11} color="#fff"/>
                  <span style={{ fontWeight:900,fontSize:11,color:"#fff",letterSpacing:.8 }}>{isSecond ? "RIVALITÉ ×2" : "RIVALITÉ HEBDO"}</span>
                </div>
                {rivaliteTimerStr && (
                  <div style={{
                    display:"flex",alignItems:"center",gap:5,
                    background: timerIsUrgent?"#ef444414": timerIsSoon?"#f9731614":"#ffffff0a",
                    border:`1px solid ${timerIsUrgent?"#ef444440":timerIsSoon?"#f9731640":"#ffffff14"}`,
                    borderRadius:20,padding:"3px 10px",
                    animation: timerIsUrgent ? "defisTimerBlink 2s ease infinite" : "none",
                  }}>
                    <span style={{ fontSize:11 }}>⏳</span>
                    <span style={{ fontSize:11,fontWeight:700,color:timerColor }}>{rivaliteTimerStr} restants</span>
                  </div>
                )}
              </div>

              {/* Face à face */}
              <div style={{ display:"flex",alignItems:"center",marginBottom:20 }}>
                <div style={{ flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:8 }}>
                  <div style={{ position:"relative" }}>
                    <div style={{ width:60,height:60,borderRadius:"50%",background:`${myColor}20`,border:`3px solid ${myColor}`,display:"flex",alignItems:"center",justifyContent:"center",overflow:"hidden",boxShadow:`0 0 22px ${myColor}40` }}>
                      {joueur.photo ? <img src={joueur.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <RankIcon drix={joueur.drix||1000} size={24}/>}
                    </div>
                    <div style={{ position:"absolute",bottom:-6,left:"50%",transform:"translateX(-50%)",background:`linear-gradient(160deg,${myColor},${myColor}cc)`,borderRadius:999,padding:"2px 8px",fontSize:8,fontWeight:900,color:"#000",whiteSpace:"nowrap",boxShadow:`0 2px 8px -3px #000000cc, 0 0 10px ${myColor}59, inset 0 1px 0 #ffffff6b` }}>MOI</div>
                  </div>
                  <div style={{ textAlign:"center" }}>
                    <div style={{ fontWeight:800,fontSize:13,color:"#e8edf5",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",maxWidth:82 }}>{joueur.pseudo}</div>
                    <div style={{ fontSize:20,fontWeight:900,color:"#fb923c",lineHeight:1.1,textShadow:"0 0 14px #f9731666" }}>{joueur.drix||1000}</div>
                    <div style={{ fontSize:9,color:"#94a3b8",fontWeight:700,letterSpacing:.6 }}>DRIX</div>
                  </div>
                </div>
                <div style={{ textAlign:"center",padding:"0 12px",flexShrink:0 }}>
                  <div style={{ position:"relative",width:52,height:52,margin:"0 auto 8px" }}>
                    {/* Halo qui respire autour du VS */}
                    <div aria-hidden className="defi-vs-halo" style={{ position:"absolute",inset:-9,borderRadius:"50%",background:"radial-gradient(circle,rgba(168,85,247,0.55) 0%,rgba(168,85,247,0) 70%)",animation:"defisVsHalo 2.8s ease-in-out infinite",pointerEvents:"none" }}/>
                    <div style={{ position:"relative",width:52,height:52,borderRadius:"50%",background:"linear-gradient(140deg,#a78bfa 0%,#8b5cf6 45%,#f97316 100%)",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:"0 8px 20px -8px #000000d9, 0 0 26px rgba(168,85,247,0.5), inset 0 1px 0 #ffffff6b",animation:"defisPulse 2.5s ease infinite" }}>
                      <Swords size={20} color="#fff" style={{ filter:"drop-shadow(0 1px 2px #00000080)" }}/>
                    </div>
                  </div>
                  {/* textIndent compense l'espace que letterSpacing ajoute après le "S" → VS vraiment centré */}
                  <div style={{ fontSize:12,fontWeight:900,color:"#c4b5fd",letterSpacing:3.5,textIndent:"3.5px",textShadow:"0 0 12px rgba(168,85,247,0.75)" }}>VS</div>
                </div>
                <div style={{ flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:8 }}>
                  <div style={{ position:"relative" }}>
                    <div style={{ width:60,height:60,borderRadius:"50%",background:`${rColor}20`,border:`3px solid ${rColor}`,display:"flex",alignItems:"center",justifyContent:"center",overflow:"hidden",boxShadow:`0 0 22px ${rColor}40` }}>
                      {rival.photo ? <img src={rival.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <RankIcon drix={rival.drix||1000} size={24}/>}
                    </div>
                    <div style={{ position:"absolute",bottom:-6,left:"50%",transform:"translateX(-50%)",background:`linear-gradient(160deg,${rColor},${rColor}cc)`,borderRadius:999,padding:"2px 8px",fontSize:8,fontWeight:900,color:"#000",whiteSpace:"nowrap",boxShadow:`0 2px 8px -3px #000000cc, 0 0 10px ${rColor}59, inset 0 1px 0 #ffffff6b` }}>RIVAL</div>
                  </div>
                  <div style={{ textAlign:"center" }}>
                    <div style={{ fontWeight:800,fontSize:13,color:"#e8edf5",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",maxWidth:82 }}>{rival.pseudo}</div>
                    <div style={{ fontSize:20,fontWeight:900,color:rColor,lineHeight:1.1,textShadow:`0 0 14px ${rColor}66` }}>{rival.drix||1000}</div>
                    <div style={{ fontSize:9,color:"#94a3b8",fontWeight:700,letterSpacing:.6 }}>DRIX</div>
                  </div>
                </div>
              </div>

              {/* Récompenses */}
              <div style={{ display:"flex",gap:10,marginBottom:18 }}>
                <div style={{ flex:1,background:"linear-gradient(160deg,#22c55e1f,#22c55e0a)",border:"1px solid #22c55e3d",borderRadius:14,padding:"12px 8px",textAlign:"center",boxShadow:"0 6px 16px -10px #000000cc, inset 0 1px 0 #ffffff17" }}>
                  <div style={{ fontSize:10,color:"#6ee7a0",fontWeight:700,marginBottom:4 }}><EmoText s="🏆 VICTOIRE" size={10} gap={4}/></div>
                  <div style={{ fontSize:27,fontWeight:900,color:"#34d399",lineHeight:1,textShadow:"0 0 14px #22c55e59" }}>+50</div>
                  <div style={{ fontSize:9,color:"#6ee7a0",marginTop:2 }}>DRIX</div>
                </div>
                <div style={{ flex:1,background:"linear-gradient(160deg,#ffffff0d,#ffffff05)",border:"1px solid #ffffff1a",borderRadius:14,padding:"12px 8px",textAlign:"center",boxShadow:"0 6px 16px -10px #000000cc, inset 0 1px 0 #ffffff12" }}>
                  <div style={{ fontSize:10,color:"#64748b",fontWeight:700,marginBottom:4 }}><EmoText s="❌ DÉFAITE" size={10} gap={4}/></div>
                  <div style={{ fontSize:27,fontWeight:900,color:"#475569",lineHeight:1 }}>0</div>
                  <div style={{ fontSize:9,color:"#64748b",marginTop:2 }}>perte</div>
                </div>
                <div style={{ flex:1.4,background:"linear-gradient(160deg,rgba(168,85,247,0.16),rgba(168,85,247,0.05))",border:"1px solid rgba(168,85,247,0.3)",borderRadius:14,padding:"12px 8px",textAlign:"center",boxShadow:"0 6px 16px -10px #000000cc, 0 0 18px rgba(168,85,247,0.12), inset 0 1px 0 #ffffff1a" }}>
                  <div style={{ fontSize:10,color:"#e9d5ff",fontWeight:700,marginBottom:4 }}><EmoText s="⚡ CHANCES" size={10} gap={4}/></div>
                  <div style={{ fontSize:27,fontWeight:900,color:"#c4b5fd",lineHeight:1,textShadow:"0 0 14px rgba(168,85,247,0.55)" }}>{probMoi}%</div>
                  <div style={{ fontSize:9,color:"#e9d5ff",marginTop:2 }}>victoire</div>
                </div>
              </div>

              {/* CTA */}
              <button
                className="defi-press"
                onClick={e=>{ e.stopPropagation(); setShowRivaliteHebdo(true); }}
                style={{
                  width:"100%",padding:"15px 0",border:"none",borderRadius:15,
                  background:"linear-gradient(150deg,#c4b5fd 0%,#a78bfa 42%,#7c3aed 100%)",
                  color:"#fff",fontWeight:900,fontSize:15,cursor:"pointer",
                  boxShadow:"0 12px 28px -12px rgba(124,58,237,0.85), 0 0 22px rgba(168,85,247,0.3), inset 0 1px 0 #ffffff5e, inset 0 -2px 7px -2px #00000073",
                  display:"flex",alignItems:"center",justifyContent:"center",gap:8,
                  letterSpacing:.3,position:"relative",overflow:"hidden",
                  textShadow:"0 1px 2px #00000073",
                  animation:"defisPulse 3s ease infinite",
                }}>
                <div style={{ position:"absolute",inset:0,background:"linear-gradient(105deg,transparent 40%,rgba(255,255,255,0.1) 50%,transparent 60%)",animation:"defisShine 5s ease infinite 2s",pointerEvents:"none" }}/>
                <Swords size={15}/> Voir la rivalité
              </button>
            </div>
          );
        };
        return (
          <div style={{ marginBottom:28 }}>
            <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:14 }}>
              <div style={{ flex:1,height:1,background:"linear-gradient(90deg,transparent,rgba(168,85,247,0.25))" }}/>
              <div style={{ display:"flex",alignItems:"center",gap:7,padding:"4px 13px",background:"rgba(168,85,247,0.08)",border:"1px solid rgba(168,85,247,0.2)",borderRadius:20 }}>
                <Swords size={11} color="#a78bfa"/>
                <span style={{ fontSize:11,fontWeight:800,color:"#a78bfa",letterSpacing:.8 }}>RIVALITÉ HEBDO</span>
              </div>
              <div style={{ flex:1,height:1,background:"linear-gradient(90deg,rgba(168,85,247,0.25),transparent)" }}/>
            </div>
            {renderBigRivalCard(rivaliteHebdo.rival)}
            {rivaliteHebdo.rival2 && renderBigRivalCard(rivaliteHebdo.rival2, true)}
          </div>
        );
      })()}

      {/* ── Section divider Défier un ami ── */}
      <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:14 }}>
        <div style={{ flex:1,height:1,background:`linear-gradient(90deg,transparent,${C.border})` }}/>
        <div style={{ display:"flex",alignItems:"center",gap:7,padding:"4px 13px",background:C.card,border:`1px solid ${C.border}`,borderRadius:20 }}>
          <Users size={11} color={C.accent}/>
          <span style={{ fontSize:11,fontWeight:800,color:C.accent,letterSpacing:.8 }}>DÉFIER UN AMI</span>
        </div>
        <div style={{ flex:1,height:1,background:`linear-gradient(90deg,${C.border},transparent)` }}/>
      </div>

      {(() => {
        const monDrix = joueur.drix || 1000;
        const amisIds = new Set(amis.map(a => a.joueur_id===joueur.id ? a.ami_id : a.joueur_id));
        // Confrontations (matchs / victoires / défaites) contre chaque adversaire
        const matchups = {};
        (duelsTermines||[]).forEach(d => {
          const oppId = d.challenger_id===joueur.id ? d.defie_id : d.challenger_id;
          if (!matchups[oppId]) matchups[oppId] = { m:0, w:0, l:0 };
          matchups[oppId].m++;
          if (d.gagnant_id===joueur.id) matchups[oppId].w++; else matchups[oppId].l++;
        });
        // Amis enrichis (drix, ligue, confrontations, favori, écart)
        const amisEnrichis = amis.map(a => {
          const id = a.joueur_id===joueur.id ? a.ami_id : a.joueur_id;
          const pseudo = a.joueur_id===joueur.id ? a.ami_pseudo : a.joueur_pseudo;
          const profil = amisData[id] || {};
          const drix = profil.drix || 1000;
          const mu = matchups[id] || { m:0, w:0, l:0 };
          const { titre, color } = getDrixTitre(drix);
          return { key:a.id, raw:a, id, pseudo:pseudo||"Joueur", photo:profil.photo||null, drix, mu, fav:favoris.has(id), rang:{ titre, color }, diff:drix-monDrix };
        });
        // Rival principal = ami le plus affronté (au moins 3 matchs)
        const topRival = amisEnrichis.reduce((r,x)=> x.mu.m>(r?.mu.m||0) ? x : r, null);
        const rivalKey = (topRival && topRival.mu.m>=3) ? topRival.id : null;
        const TRI_LABELS = { nom:"Nom", drix:"DRIX", ligue:"Ligue", matchs:"Matchs", victoires:"Victoires", defaites:"Défaites" };
        const cmp = ({
          nom:       (a,b)=> a.pseudo.localeCompare(b.pseudo,"fr",{sensitivity:"base"}),
          drix:      (a,b)=> b.drix-a.drix,
          ligue:     (a,b)=> b.drix-a.drix,
          matchs:    (a,b)=> b.mu.m-a.mu.m || b.drix-a.drix,
          victoires: (a,b)=> b.mu.w-a.mu.w || b.drix-a.drix,
          defaites:  (a,b)=> b.mu.l-a.mu.l || b.drix-a.drix,
        })[tri] || ((a,b)=>b.drix-a.drix);
        const q = searchDefi.trim().toLowerCase();
        // Les rivaux restent dans la liste : tu peux toujours faire un duel "ami"
        // contre eux même si la rivalité hebdo est en cours. Favoris toujours en premier.
        const amisFiltres = (q ? amisEnrichis.filter(a=>a.pseudo.toLowerCase().includes(q)) : amisEnrichis)
          .slice().sort((a,b) => (b.fav?1:0)-(a.fav?1:0) || cmp(a,b));

        return (
          <>
            <style>{`
              @keyframes dpFadeUp { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:translateY(0)} }
              .defi-ami-card { transition: transform .15s ease, box-shadow .2s ease, border-color .2s ease; }
              .defi-ami-card:hover { transform: translateY(-2px); }
              .defi-ami-card:active { transform: scale(.985); }
            `}</style>

            {/* ── Recherche + Tri ── */}
            <div ref={listeAmisRef} style={{ display:"flex", gap:10, marginBottom:16, scrollMarginTop:76 }}>
              <div style={{ flex:1, display:"flex", alignItems:"center", gap:11, background:"linear-gradient(160deg,#16161f,#101018)", border:"1px solid #2a2a38", borderRadius:16, padding:"13px 16px", minWidth:0, boxShadow:"0 10px 24px -16px #000000f2, 0 2px 6px -3px #00000080, inset 0 1px 0 #ffffff14" }}>
                <Search size={17} color={C.accent} style={{ flexShrink:0, filter:`drop-shadow(0 0 6px ${C.accent}66)` }}/>
                <input
                  value={searchDefi}
                  onChange={e=>{ setSearchDefi(e.target.value); setSearchGlobal([]); setSearchLoading(false); }}
                  placeholder="Rechercher un joueur…"
                  style={{ flex:1,background:"transparent",border:"none",color:C.text,fontSize:16,outline:"none",minWidth:0 }}
                />
                {searchDefi && (
                  <button onClick={()=>{ setSearchDefi(""); setSearchGlobal([]); }} style={{ background:"none",border:"none",color:C.muted,cursor:"pointer",padding:0,display:"flex" }}><X size={14}/></button>
                )}
              </div>
              <div style={{ position:"relative", flexShrink:0 }}>
                <button className="defi-press" onClick={()=>setTriOpen(o=>!o)} style={{ height:"100%", display:"flex", alignItems:"center", gap:5, background:"linear-gradient(160deg,#16161f,#101018)", border:`1px solid ${triOpen?C.accent:"#2a2a38"}`, borderRadius:16, padding:"0 13px", color:C.text, fontWeight:800, fontSize:12.5, cursor:"pointer", whiteSpace:"nowrap", touchAction:"manipulation", boxShadow:triOpen?`0 0 18px ${C.accent}3d, inset 0 1px 0 #ffffff14`:"0 10px 24px -16px #000000f2, inset 0 1px 0 #ffffff14" }}>
                  <span style={{ color:C.accent, fontSize:14 }}>⇅</span>{TRI_LABELS[tri]}
                </button>
                {triOpen && (
                  <div style={{ position:"absolute", top:"calc(100% + 6px)", right:0, zIndex:30, background:"#16161c", border:`1px solid ${C.border}`, borderRadius:12, padding:6, minWidth:160, boxShadow:"0 10px 28px #000b" }}>
                    {Object.entries(TRI_LABELS).map(([k,l])=>(
                      <button key={k} onClick={()=>{ setTri(k); setTriOpen(false); }} style={{ display:"block", width:"100%", textAlign:"left", background:tri===k?`${C.accent}1e`:"none", border:"none", color:tri===k?C.accent:C.text, borderRadius:8, padding:"9px 11px", fontSize:13, fontWeight:tri===k?800:600, cursor:"pointer", touchAction:"manipulation" }}>{l}</button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* ── Résultats amis ── */}
            {(amis.length === 0 && !q) ? (
              <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:"32px 24px",textAlign:"center",marginBottom:16 }}>
                <div style={{ marginBottom:10,display:"flex",justifyContent:"center" }}><EmoIcon e="🎯" size={32} color={C.accent}/></div>
                <p style={{ color:C.muted,fontSize:14,marginBottom:8,fontWeight:600 }}>Aucun ami sur DartPoint</p>
                <p style={{ color:C.muted,fontSize:12 }}>Recherche un joueur ci-dessus pour l'ajouter !</p>
              </div>
            ) : amisFiltres.length > 0 ? (
              <div style={{ marginBottom:16 }}>
                {q && <div style={{ fontSize:11,color:C.muted,fontWeight:700,letterSpacing:.6,marginBottom:6 }}>AMIS CORRESPONDANTS</div>}
                {amisFiltres.map((a, idx) => {
                  const rang = a.rang;
                  const isRival = a.id === rivalKey;
                  const isClose = Math.abs(a.diff) <= 100 && a.diff !== 0;
                  const bCol = a.fav ? C.yellow : isRival ? C.red : isClose ? C.blue : C.border;
                  const glow = a.fav ? `0 0 16px ${C.yellow}26` : isRival ? `0 0 14px ${C.red}22` : isClose ? `0 0 12px ${C.blue}1c` : "none";
                  return (
                    <div key={a.key} className="defi-ami-card" onClick={()=>ouvrirModal(a.raw)}
                      style={{ position:"relative", overflow:"hidden", background:"linear-gradient(160deg,#1a1a24,#141419)", border:`1.5px solid ${bCol}`, borderRadius:18, padding:"14px 15px", marginBottom:11, cursor:"pointer", boxShadow:`0 12px 26px -18px #000000f2, 0 2px 6px -3px #00000080, inset 0 1px 0 #ffffff14${glow!=="none"?", "+glow:""}`, animation:"dpFadeUp .4s ease both", animationDelay:`${Math.min(idx*0.03,0.3).toFixed(2)}s` }}>
                      <div aria-hidden style={{ position:"absolute", top:-30, right:-25, width:120, height:120, borderRadius:"50%", background:`radial-gradient(circle, ${rang.color}22 0%, transparent 65%)`, pointerEvents:"none" }}/>
                      <div style={{ display:"flex", alignItems:"center", gap:14, position:"relative" }}>
                        {/* Avatar */}
                        <div style={{ width:58, height:58, borderRadius:"50%", overflow:"hidden", flexShrink:0, border:`2.5px solid ${rang.color}`, background:`${rang.color}22`, display:"flex", alignItems:"center", justifyContent:"center", boxShadow:`0 6px 16px -8px #000000e6, 0 0 16px ${rang.color}4d, inset 0 1px 0 #ffffff1f` }}>
                          {a.photo ? <img src={a.photo} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/> : <RankIcon drix={a.drix} size={26}/>}
                        </div>
                        {/* Infos */}
                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                            <span style={{ fontWeight:800, fontSize:16, color:"#f1f5f9", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis", textShadow:"0 1px 2px #00000073" }}>{a.pseudo}</span>
                            {isRival && <span style={{ flexShrink:0, fontSize:8.5, fontWeight:900, color:"#fca5a5", background:`linear-gradient(160deg,${C.red}33,${C.red}12)`, border:`1px solid ${C.red}70`, borderRadius:999, padding:"2px 7px", letterSpacing:.5, boxShadow:`inset 0 1px 0 #ffffff26, 0 1px 5px -2px ${C.red}80` }}>RIVAL</span>}
                          </div>
                          <div style={{ display:"inline-flex", alignItems:"center", gap:5, marginTop:5, background:`linear-gradient(160deg,${rang.color}2b,${rang.color}0f)`, border:`1px solid ${rang.color}59`, borderRadius:999, padding:"3px 9px", boxShadow:`inset 0 1px 0 #ffffff26, 0 1px 6px -3px ${rang.color}99` }}>
                            <RankIcon drix={a.drix} size={11}/>
                            <span style={{ fontSize:10.5, fontWeight:800, color:rang.color, textShadow:`0 0 8px ${rang.color}66` }}>{rang.titre}</span>
                          </div>
                          {a.mu.m>0 && (
                            <div style={{ fontSize:11, color:C.muted, marginTop:5, display:"flex", alignItems:"center", gap:7 }}>
                              <span style={{ fontWeight:700, color:C.text }}>{a.mu.m} match{a.mu.m>1?"s":""}</span>
                              <span style={{ color:C.green, fontWeight:800 }}>{a.mu.w} V</span>
                              <span style={{ color:"#475569" }}>•</span>
                              <span style={{ color:C.red, fontWeight:800 }}>{a.mu.l} D</span>
                            </div>
                          )}
                        </div>
                        {/* DRIX + écart + favori */}
                        <div style={{ flexShrink:0, display:"flex", flexDirection:"column", alignItems:"flex-end", gap:1 }}>
                          <button onClick={(e)=>toggleFav(a.id, e)} title={a.fav?"Retirer des favoris":"Ajouter aux favoris"}
                            style={{ background:"none", border:"none", cursor:"pointer", fontSize:17, padding:"0 0 2px", lineHeight:1, opacity:a.fav?1:.3, touchAction:"manipulation" }}>⭐</button>
                          <div style={{ fontSize:26, fontWeight:900, color:rang.color, lineHeight:1, textShadow:`0 0 16px ${rang.color}59, 0 1px 2px #00000080` }}>{a.drix}</div>
                          <div style={{ fontSize:9, color:"#94a3b8", fontWeight:700, letterSpacing:.7, marginTop:1 }}>DRIX</div>
                          {a.diff!==0 && <div style={{ fontSize:11.5, fontWeight:900, color:a.diff>0?C.accent:C.green, marginTop:2 }}>{a.diff>0?`▲ +${a.diff}`:`▼ ${a.diff}`}</div>}
                        </div>
                      </div>
                      {/* Bandeau Défier */}
                      <div className="defi-press" style={{ marginTop:13, display:"flex", alignItems:"center", justifyContent:"center", gap:7, background:`linear-gradient(160deg,${C.accent}2b,${C.accent}10)`, border:`1px solid ${C.accent}4d`, borderRadius:12, padding:"9px 0", color:C.accent, fontWeight:800, fontSize:12.5, letterSpacing:.4, boxShadow:`0 6px 16px -10px ${C.accent}b3, 0 0 14px ${C.accent}1f, inset 0 1px 0 #ffffff21`, textShadow:`0 0 10px ${C.accent}66` }}>
                        <Swords size={14} color={C.accent}/> Défier
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : q ? (
              <div style={{ fontSize:12,color:C.muted,textAlign:"center",padding:"8px 0 4px",marginBottom:8 }}>Aucun ami pour « {searchDefi} »</div>
            ) : null}

            {/* ── Résultats globaux (non-amis) ── */}
            {searchGlobal.length > 0 && (() => {
              const nonAmis = searchGlobal.filter(p => p.id !== joueur.id && !amisIds.has(p.id));
              if (nonAmis.length === 0) return null;
              return (
                <div style={{ display:"flex",flexDirection:"column",gap:10,marginBottom:16 }}>
                  <div style={{ fontSize:11,color:C.muted,fontWeight:700,letterSpacing:.6,marginBottom:2 }}>AUTRES JOUEURS</div>
                  {nonAmis.map(p => {
                    const { emoji:pEmoji, color:pColor } = getDrixTitre(p.drix||1000);
                    return (
                      <div key={p.id} onClick={()=>setPage("profil-joueur-"+p.id)}
                        style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:"14px 16px",cursor:"pointer",display:"flex",alignItems:"center",gap:14,transition:"all .12s" }}
                        onMouseEnter={e=>e.currentTarget.style.borderColor=C.blue} onMouseLeave={e=>e.currentTarget.style.borderColor=C.border}>
                        <div style={{ width:52,height:52,borderRadius:"50%",background:`${pColor}22`,border:`2px solid ${pColor}44`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20,flexShrink:0,overflow:"hidden" }}>
                          {p.photo ? <img src={p.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <RankIcon drix={p.drix||1000} size={22}/>}
                        </div>
                        <div style={{ flex:1 }}>
                          <div style={{ fontWeight:800,fontSize:15,marginBottom:3 }}>{p.pseudo}</div>
                          <div style={{ fontSize:11,color:pColor,fontWeight:700,display:"flex",alignItems:"center",gap:4 }}><RankIcon drix={p.drix||1000} size={11}/>{p.drix||1000} DRIX</div>
                        </div>
                        <div style={{ textAlign:"right",flexShrink:0,display:"flex",flexDirection:"column",alignItems:"flex-end",gap:2 }}>
                          <ChevronRight size={16} color={C.blue}/>
                          <div style={{ fontSize:11,color:C.muted }}>+ demande d'ami</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
            {searchLoading && <div style={{ textAlign:"center",color:C.muted,fontSize:13,padding:"8px 0" }}>Recherche…</div>}
          </>
        );
      })()}
      </>}

      {/* ── POP-UP RIVALITÉ HEBDO PREMIUM ── */}
      {showRivaliteHebdo && rivaliteHebdo && (() => {
        const rival = rivaliteHebdo.rival;
        const { color:rColor, emoji:rEmoji, titre:rTitre } = getDrixTitre(rival.drix || 1000);
        const { color:myColor, emoji:myEmoji, titre:myTitre } = getDrixTitre(joueur.drix || 1000);
        const myDrix = joueur.drix || 1000;
        const rvDrix = rival.drix || 1000;

        // Probabilité de victoire (ELO)
        const probMoi   = Math.round(100 / (1 + Math.pow(10, (rvDrix - myDrix) / 400)));
        const probRival = 100 - probMoi;

        // Analyse du duel
        const getAnalyse = () => {
          if (probMoi >= 70) return { label:"Tu es favori", emoji:"🔥", color:"#22c55e", sub:"Confirme ta domination" };
          if (probMoi >= 55) return { label:"Légèrement favori", emoji:"💪", color:"#86efac", sub:"Reste concentré" };
          if (probMoi >= 45) return { label:"Duel équilibré", emoji:"⚖️", color:"#f59e0b", sub:"Tout peut arriver" };
          if (probMoi >= 30) return { label:"Adversaire favori", emoji:"⚠️", color:"#f97316", sub:"Crée la surprise" };
          return { label:"Rival dangereux", emoji:"💀", color:"#ef4444", sub:"Montre ce que tu vaux" };
        };
        const analyse = getAnalyse();

        // Semaine label
        const weekLabel = (() => {
          const now = new Date();
          const lundi = new Date(now);
          lundi.setDate(now.getDate() - ((now.getDay() + 6) % 7));
          const dim = new Date(lundi); dim.setDate(lundi.getDate() + 6);
          return `${lundi.getDate()}/${lundi.getMonth()+1} → ${dim.getDate()}/${dim.getMonth()+1}`;
        })();

        // Historique
        const hist   = rivaliteHistory || [];
        const myWins = hist.filter(d => d.gagnant_id === joueur.id).length;
        const rvWins = hist.filter(d => d.gagnant_id === rival.id).length;
        const lastMatch = hist[0];

        // Ouvrir modal défi en mode RIVALITÉ HEBDO (+50/0 DRIX)
        const ouvrirRivalPopup = () => {
          fermerRivaliteHebdo();
          if (!amisData[rival.id]) setAmisData(prev => ({ ...prev, [rival.id]: rival }));
          setModalFromRivalite(true); // ⚔ flag : duel sera de type 'rivalite'
          const amiRecord = amis.find(a =>
            (a.joueur_id === joueur.id && a.ami_id    === rival.id) ||
            (a.ami_id    === joueur.id && a.joueur_id === rival.id)
          );
          if (amiRecord) {
            // Ouvre la modal SANS reset du flag (sinon ouvrirModal le remet à false)
            const amiId = amiRecord.joueur_id===joueur.id ? amiRecord.ami_id : amiRecord.joueur_id;
            const amiPseudo = amiRecord.joueur_id===joueur.id ? amiRecord.ami_pseudo : amiRecord.joueur_pseudo;
            const profil = amisData[amiId] || rival;
            setModalAmi({ amiId, amiPseudo, profil });
            setModalData(null); setModalLoading(true);
            setDefiForm({ mode:"501", manches:1, type:"classe" });
            Promise.all([
              sb(`duels?or=(challenger_id.eq.${amiId},defie_id.eq.${amiId})&order=date.desc&select=*`).catch(()=>[]),
              sb(`joueurs?order=drix.desc&select=id,drix`).catch(()=>[]),
            ]).then(([duelsAdv, allJ]) => {
              setModalData({ duelsAdv: duelsAdv||[], allJoueurs: allJ||[] });
              setModalLoading(false);
            }).catch(() => setModalLoading(false));
            return;
          }
          setModalAmi({ amiId: rival.id, amiPseudo: rival.pseudo, profil: { ...rival } });
          setModalData(null); setModalLoading(true);
          setDefiForm({ mode:"501", manches:1, type:"classe" });
          Promise.all([
            sb(`duels?or=(challenger_id.eq.${rival.id},defie_id.eq.${rival.id})&order=date.desc&select=*`).catch(()=>[]),
            sb(`joueurs?order=drix.desc&select=id,drix`).catch(()=>[]),
          ]).then(([duelsAdv, allJ]) => {
            setModalData({ duelsAdv: duelsAdv||[], allJoueurs: allJ||[] });
            setModalLoading(false);
          }).catch(() => setModalLoading(false));
        };

        // Couleur timer selon urgence
        const timerIsUrgent = rivaliteTimerStr.includes("min") && !rivaliteTimerStr.includes("h");
        const timerIsSoon   = rivaliteTimerStr.includes("h") && !rivaliteTimerStr.includes("j");
        const timerColor = timerIsUrgent ? "#ef4444" : timerIsSoon ? "#f97316" : "#94a3b8";
        const timerLabel = rivaliteTimerStr ? `${rivaliteTimerStr} restants` : "Calcul…";

        return (
          <div onClick={e=>{ if(e.target===e.currentTarget) fermerRivaliteHebdo(); }}
            style={{ position:"fixed",inset:0,zIndex:1900,background:"rgba(0,0,0,0.95)",backdropFilter:"blur(16px)",display:"flex",alignItems:"flex-end",justifyContent:"center" }}>

            <style>{`
              @keyframes rivalGlow { 0%,100%{background-position:0% 50%} 50%{background-position:100% 50%} }
              @keyframes rivalPulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.88;transform:scale(1.015)} }
              @keyframes rivalShine { 0%{transform:translateX(-120%) skewX(-12deg)} 100%{transform:translateX(320%) skewX(-12deg)} }
              @keyframes rivalIn { from{transform:translateY(48px);opacity:0} to{transform:translateY(0);opacity:1} }
              @keyframes rivalTimerBlink { 0%,100%{opacity:1} 50%{opacity:.55} }
            `}</style>

            {/* Sheet */}
            <div style={{
              width:"100%",maxWidth:520,
              background:"linear-gradient(180deg,#0d0010 0%,#080008 100%)",
              borderRadius:"28px 28px 0 0",
              overflow:"hidden",
              boxShadow:"0 -12px 100px rgba(168,85,247,0.35),0 -4px 40px rgba(249,115,22,0.12)",
              border:"1px solid rgba(168,85,247,0.22)",
              borderBottom:"none",
              animation:"rivalIn .4s cubic-bezier(.34,1.56,.64,1)"
            }}>

              {/* Barre top animée */}
              <div style={{ height:3,background:"linear-gradient(90deg,#7c3aed,#a78bfa,#f97316,#a78bfa,#7c3aed)",backgroundSize:"300% 100%",animation:"rivalGlow 3s ease infinite" }}/>

              {/* Corps scrollable */}
              <div style={{ overflowY:"auto",maxHeight:"88vh",padding:"22px 20px 40px" }}>

                {/* ── 1. HEADER ── */}
                <div style={{ display:"flex",alignItems:"flex-start",justifyContent:"space-between",marginBottom:20 }}>
                  <div>
                    <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:7 }}>
                      <div style={{
                        background:"linear-gradient(135deg,#a78bfa,#7c3aed)",
                        borderRadius:10,padding:"7px 14px",
                        display:"flex",alignItems:"center",gap:7,
                        boxShadow:"0 0 24px rgba(168,85,247,0.5)",
                        animation:"rivalPulse 3s ease infinite"
                      }}>
                        <Swords size={14} color="#fff"/>
                        <span style={{ fontWeight:900,fontSize:13,color:"#fff",letterSpacing:.8 }}>RIVALITÉ HEBDO</span>
                      </div>
                      <span style={{ fontSize:11,color:"#64748b",background:"#ffffff0d",padding:"3px 8px",borderRadius:6 }}>{weekLabel}</span>
                    </div>
                    <div style={{ display:"flex",alignItems:"center",gap:6,animation: (timerIsUrgent||timerIsSoon) ? "rivalTimerBlink 2.5s ease infinite":"none" }}>
                      <span style={{ fontSize:12 }}>⏳</span>
                      <span style={{ fontSize:12,fontWeight:700,color:timerColor }}>{timerLabel}</span>
                    </div>
                  </div>
                  <button onClick={fermerRivaliteHebdo} style={{ background:"#ffffff0d",border:"none",borderRadius:10,width:36,height:36,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",color:"#94a3b8",flexShrink:0,marginTop:2 }}>
                    <X size={16}/>
                  </button>
                </div>

                {/* ── 2. FACE À FACE — composant animé (shake + count-up DRIX) ── */}
                <FaceAFaceCard
                  joueur={joueur}
                  rival={rival}
                  myColor={myColor} rColor={rColor}
                  myEmoji={myEmoji} rEmoji={rEmoji}
                  myTitre={myTitre} rTitre={rTitre}
                  myDrix={myDrix} rvDrix={rvDrix}
                  probMoi={probMoi} probRival={probRival}
                  analyse={analyse}
                />

                {/* ── 3. RÉCOMPENSE PREMIUM ── */}
                <div style={{ position:"relative",overflow:"hidden",background:"linear-gradient(135deg,#0a0010,#120a00)",border:"1px solid rgba(168,85,247,0.25)",borderRadius:22,padding:"20px 16px",marginBottom:12,boxShadow:"0 0 50px rgba(168,85,247,0.08) inset" }}>
                  <div style={{ position:"absolute",inset:0,background:"linear-gradient(105deg,transparent 40%,rgba(255,255,255,0.04) 50%,transparent 60%)",animation:"rivalShine 5s ease infinite",pointerEvents:"none" }}/>
                  <div style={{ fontSize:9,color:"#64748b",fontWeight:700,letterSpacing:2,textAlign:"center",marginBottom:14 }}>ENJEUX DU MATCH</div>
                  <div style={{ display:"flex",gap:0,alignItems:"stretch" }}>
                    {/* Victoire */}
                    <div style={{ flex:1,textAlign:"center",padding:"4px 8px" }}>
                      <div style={{ fontSize:11,color:"#4ade80",fontWeight:700,marginBottom:10 }}><EmoText s="🏆 SI VICTOIRE" size={11} gap={4}/></div>
                      <div style={{ fontSize:38,fontWeight:900,background:"linear-gradient(135deg,#22c55e,#86efac)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",lineHeight:1,marginBottom:4 }}>+50</div>
                      <div style={{ fontSize:13,fontWeight:800,color:"#22c55e",marginBottom:6 }}>DRIX GARANTI</div>
                      <div style={{ fontSize:9,color:"#4ade80",background:"#22c55e14",padding:"4px 8px",borderRadius:8,border:"1px solid #22c55e22" }}>+ bonus performance</div>
                    </div>
                    {/* Séparateur */}
                    <div style={{ width:1,background:"linear-gradient(180deg,transparent,rgba(255,255,255,0.08),transparent)",flexShrink:0,margin:"0 4px" }}/>
                    {/* Défaite */}
                    <div style={{ flex:1,textAlign:"center",padding:"4px 8px" }}>
                      <div style={{ fontSize:11,color:"#475569",fontWeight:700,marginBottom:10 }}><EmoText s="❌ SI DÉFAITE" size={11} gap={4}/></div>
                      <div style={{ fontSize:38,fontWeight:900,color:"#334155",lineHeight:1,marginBottom:4 }}>0</div>
                      <div style={{ fontSize:13,fontWeight:800,color:"#475569",marginBottom:6 }}>AUCUNE PERTE</div>
                      <div style={{ fontSize:9,color:"#64748b",background:"#ffffff06",padding:"4px 8px",borderRadius:8,border:"1px solid #ffffff10" }}>aucune pénalité</div>
                    </div>
                  </div>
                  <div style={{ marginTop:14,textAlign:"center",padding:"8px 12px",background:"rgba(168,85,247,0.08)",borderRadius:12,border:"1px solid rgba(168,85,247,0.18)" }}>
                    <span style={{ fontSize:11,color:"#d8b4fe",fontWeight:600 }}><EmoText s="⚡ Aucun risque — tente ta chance !" size={11}/></span>
                  </div>
                </div>

                {/* ── 4. HISTORIQUE ── */}
                {rivaliteHistory !== null && (
                  <div style={{ background:"#ffffff04",border:"1px solid #ffffff0f",borderRadius:18,padding:"14px 16px",marginBottom:12 }}>
                    <div style={{ fontSize:9,color:"#475569",fontWeight:700,letterSpacing:2,marginBottom:12 }}><EmoText s="📜 HISTORIQUE DES AFFRONTEMENTS" size={10} gap={4}/></div>
                    {hist.length > 0 ? (<>
                      <div style={{ display:"flex",alignItems:"center",marginBottom:12 }}>
                        <div style={{ flex:1,textAlign:"center" }}>
                          <div style={{ fontSize:26,fontWeight:900,color:"#22c55e",lineHeight:1 }}>{myWins}</div>
                          <div style={{ fontSize:9,color:"#64748b",marginTop:4,fontWeight:600 }}>{joueur.pseudo.slice(0,10).toUpperCase()}</div>
                        </div>
                        <div style={{ padding:"0 12px" }}>
                          <div style={{ fontSize:16,color:"#334155",fontWeight:900 }}>—</div>
                        </div>
                        <div style={{ flex:1,textAlign:"center" }}>
                          <div style={{ fontSize:26,fontWeight:900,color:rColor,lineHeight:1 }}>{rvWins}</div>
                          <div style={{ fontSize:9,color:"#64748b",marginTop:4,fontWeight:600 }}>{rival.pseudo.slice(0,10).toUpperCase()}</div>
                        </div>
                      </div>
                      {lastMatch && (
                        <div style={{ textAlign:"center",fontSize:11,color:"#94a3b8",background:"#ffffff07",borderRadius:8,padding:"6px 12px",border:"1px solid #ffffff0a" }}>
                          Dernier match : <strong style={{ color: lastMatch.gagnant_id === joueur.id ? "#22c55e" : rColor }}>
                            {lastMatch.gagnant_id === joueur.id ? joueur.pseudo : rival.pseudo} gagne
                          </strong>
                        </div>
                      )}
                    </>) : (
                      <div style={{ textAlign:"center",padding:"10px 0" }}>
                        <div style={{ marginBottom:6,display:"flex",justifyContent:"center" }}><EmoIcon e="🎯" size={22} color="#64748b"/></div>
                        <div style={{ fontSize:12,color:"#64748b",fontWeight:600 }}>Premier affrontement</div>
                        <div style={{ fontSize:11,color:"#334155",marginTop:2 }}>Écris l'histoire !</div>
                      </div>
                    )}
                  </div>
                )}

                {/* ── 5. RÈGLES ── */}
                <div style={{ background:"rgba(168,85,247,0.05)",border:"1px solid rgba(168,85,247,0.14)",borderRadius:18,padding:"14px 16px",marginBottom:20 }}>
                  <div style={{ fontSize:9,color:"#64748b",fontWeight:700,letterSpacing:2,marginBottom:10 }}><EmoText s="📋 RÈGLES HEBDO" size={10} gap={4}/></div>
                  {[
                    { icon:"⚔️", text:"Les rivalités sont générées chaque lundi parmi les membres de ton association." },
                    { icon:"🏆", text:"Remporte le duel avant dimanche minuit pour gagner tes +50 DRIX." },
                    { icon:"❌", text:"Aucune perte de DRIX en cas de défaite — tente ta chance !" },
                  ].map((r,i) => (
                    <div key={i} style={{ display:"flex",gap:10,alignItems:"flex-start",marginBottom:i<2?8:0 }}>
                      <span style={{ flexShrink:0,marginTop:1,display:"flex" }}><EmoIcon e={r.icon} size={13}/></span>
                      <span style={{ fontSize:12,color:"#cbd5e1",lineHeight:1.55 }}>{r.text}</span>
                    </div>
                  ))}
                </div>

                {/* ── 6. BOUTONS ── */}
                <div style={{ display:"flex",gap:10 }}>
                  <button onClick={()=>{ fermerRivaliteHebdo(); setPage("profil-joueur-"+rival.id); }}
                    style={{ flex:1,background:"#ffffff0a",border:"1px solid #ffffff12",color:"#e2e8f0",borderRadius:14,padding:"14px 0",fontSize:13,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:7,minHeight:52 }}>
                    <Eye size={14}/> Voir profil
                  </button>
                  <button onClick={ouvrirRivalPopup}
                    style={{ flex:2,position:"relative",overflow:"hidden",background:"linear-gradient(135deg,#a78bfa,#7c3aed)",border:"1px solid rgba(168,85,247,0.45)",color:"#fff",borderRadius:14,padding:"14px 0",fontSize:14,fontWeight:900,cursor:"pointer",boxShadow:"0 6px 32px rgba(168,85,247,0.45)",display:"flex",alignItems:"center",justifyContent:"center",gap:8,minHeight:52,letterSpacing:.4,animation:"rivalPulse 3s ease infinite" }}>
                    <div style={{ position:"absolute",inset:0,background:"linear-gradient(105deg,transparent 40%,rgba(255,255,255,0.14) 50%,transparent 60%)",animation:"rivalShine 4s ease infinite",pointerEvents:"none" }}/>
                    <Swords size={16}/> Défier mon rival
                  </button>
                </div>

                <p style={{ textAlign:"center",color:"#334155",fontSize:11,marginTop:14,lineHeight:1.5 }}>
                  Paires tirées au sort le lundi · Se réinitialise chaque semaine
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── MODAL DÉFI PREMIUM ── */}
      {modalAmi && (
        <div onClick={e=>{if(e.target===e.currentTarget)setModalAmi(null)}} style={{ position:"fixed",inset:0,zIndex:2000,background:"rgba(0,0,0,0.88)",backdropFilter:"blur(6px)",overflowY:"auto" }}>
          <div style={{ maxWidth:480,margin:"0 auto",paddingBottom:40 }}>
            {/* EN-TÊTE */}
            <div style={{ position:"sticky",top:0,zIndex:10,background:"#0a0a0a",padding:"16px 20px",borderBottom:`1px solid #222`,display:"flex",alignItems:"center",justifyContent:"space-between" }}>
              <div>
                <div style={{ fontWeight:900,fontSize:18,background:"linear-gradient(90deg,#f97316,#a78bfa)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",display:"flex",alignItems:"center",gap:7 }}><Swords size={17} color="#f97316"/>Préparer le défi</div>
                <div style={{ color:C.muted,fontSize:12,marginTop:2 }}>Analyse complète avant de défier</div>
              </div>
              <button onClick={()=>setModalAmi(null)} style={{ background:"#222",border:"none",color:"#fff",borderRadius:8,width:36,height:36,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center" }}><X size={16}/></button>
            </div>

            {modalLoading ? (
              <div style={{ textAlign:"center",padding:60,color:C.muted }}>Chargement de l'analyse…</div>
            ) : (<>

            {/* BLOC IDENTITÉ */}
            {(() => {
              const { emoji:advEmoji, color:advColor, titre:advTitre } = getDrixTitre(modalAmi.profil?.drix||1000);
              return (
                <div style={{ margin:"16px 16px 0",background:"linear-gradient(135deg,#111 0%,#1a1a2e 100%)",border:`1px solid ${advColor}44`,borderRadius:16,padding:20 }}>
                  <div style={{ display:"flex",alignItems:"center",gap:16 }}>
                    <div onClick={()=>{ setModalAmi(null); setPage("profil-joueur-"+modalAmi.amiId); }} style={{ width:64,height:64,borderRadius:"50%",background:advColor+"33",border:`3px solid ${advColor}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:28,flexShrink:0,overflow:"hidden",cursor:"pointer" }}>
                      {modalAmi.profil?.photo ? <img src={modalAmi.profil.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <RankIcon drix={modalAmi.profil?.drix||1000} size={28}/>}
                    </div>
                    <div style={{ flex:1 }}>
                      <div onClick={()=>{ setModalAmi(null); setPage("profil-joueur-"+modalAmi.amiId); }} style={{ fontWeight:900,fontSize:20,cursor:"pointer" }}>{modalAmi.amiPseudo}</div>
                      <div style={{ color:advColor,fontWeight:700,fontSize:13,marginTop:2 }}>{advEmoji} {advTitre} · {modalAmi.profil?.drix||1000} DRIX</div>
                      {ms.classAdv && <div style={{ color:C.muted,fontSize:12,marginTop:2 }}>#{ms.classAdv} mondial</div>}
                    </div>
                    {/* Cercle dangerosité */}
                    <div style={{ textAlign:"center",flexShrink:0 }}>
                      <svg width="60" height="60" viewBox="0 0 60 60">
                        <circle cx="30" cy="30" r="24" fill="none" stroke="#222" strokeWidth="5"/>
                        <circle cx="30" cy="30" r="24" fill="none" stroke={ms.dangerColor||"#f97316"} strokeWidth="5"
                          strokeDasharray={`${(ms.dangerositeScore||0)*1.508} 150.8`}
                          strokeLinecap="round" transform="rotate(-90 30 30)"/>
                        <text x="30" y="35" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="900">{ms.dangerositeScore||0}</text>
                      </svg>
                      <div style={{ fontSize:9,color:C.muted,marginTop:2 }}>DANGER</div>
                    </div>
                  </div>
                  {/* Forme */}
                  <div style={{ marginTop:14 }}>
                    <div style={{ fontSize:11,color:C.muted,marginBottom:6 }}>FORME ACTUELLE</div>
                    <div style={{ display:"flex",gap:6,alignItems:"center" }}>
                      {(ms.resultats5||[]).map((r,i) => (
                        <div key={i} style={{ width:32,height:32,borderRadius:8,background:r==="V"?"#14532d":"#7f1d1d",border:`2px solid ${r==="V"?"#22c55e":"#ef4444"}`,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:900,fontSize:13,color:r==="V"?"#22c55e":"#ef4444" }}>{r}</div>
                      ))}
                      {!(ms.resultats5||[]).length && <span style={{ color:C.muted,fontSize:12 }}>Pas de données</span>}
                      {(ms.resultats5||[]).length>0 && <span style={{ marginLeft:4,fontSize:12,color:ms.formeColor,fontWeight:700 }}>{ms.formeLabel}</span>}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* BLOC ANALYSE */}
            <div style={{ margin:"12px 16px 0",background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:16 }}>
              <div style={{ fontSize:11,color:C.muted,marginBottom:12,fontWeight:700,letterSpacing:1 }}>ANALYSE</div>
              <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8 }}>
                <div style={{ background:"#111",borderRadius:12,padding:"12px 10px" }}>
                  <div style={{ fontSize:10,color:C.muted,marginBottom:6 }}>FACE À FACE</div>
                  <div style={{ fontWeight:900,fontSize:18 }}><span style={{ color:"#22c55e" }}>{ms.fafLoses||0}V</span> – <span style={{ color:"#ef4444" }}>{ms.fafWins||0}D</span></div>
                  <div style={{ fontSize:10,color:C.muted,marginTop:2 }}>{(ms.faceAFace||[]).length} matchs</div>
                </div>
                <div style={{ background:"#111",borderRadius:12,padding:"12px 10px" }}>
                  <div style={{ fontSize:10,color:C.muted,marginBottom:6 }}>STYLE</div>
                  <div style={{ display:"flex" }}><EmoIcon e={ms.styleObj?.emoji} size={16} color={C.accent}/></div>
                  <div style={{ fontWeight:700,fontSize:12,marginTop:2 }}>{ms.styleObj?.label}</div>
                  <div style={{ fontSize:10,color:C.muted }}>{ms.styleObj?.desc}</div>
                </div>
                <div style={{ background:"#111",borderRadius:12,padding:"12px 10px" }}>
                  <div style={{ fontSize:10,color:C.muted,marginBottom:6 }}>POINT FAIBLE</div>
                  <div style={{ display:"flex" }}><EmoIcon e={ms.pointFaibleObj?.emoji} size={16} color={C.red}/></div>
                  <div style={{ fontWeight:700,fontSize:12,marginTop:2 }}>{ms.pointFaibleObj?.label}</div>
                  <div style={{ fontSize:10,color:C.muted }}>{ms.pointFaibleObj?.desc}</div>
                </div>
                <div style={{ background:"#111",borderRadius:12,padding:"12px 10px",textAlign:"center" }}>
                  <div style={{ fontSize:10,color:C.muted,marginBottom:6 }}>PROB. VICTOIRE</div>
                  <div style={{ fontWeight:900,fontSize:28,color:ms.probaVictoire>=60?"#22c55e":ms.probaVictoire>=40?"#f59e0b":"#ef4444" }}>{ms.probaVictoire||"?"}%</div>
                  <div style={{ fontSize:10,color:C.muted }}>pour toi</div>
                </div>
              </div>
            </div>

            {/* BLOC COMPARAISON DRIX */}
            {(() => {
              // Le mode 'rivalité' (+50/0) ne s'active QUE si on a ouvert la modal via
              // le bouton 'Défier mon rival'. Sinon (chemin classique 'Défier un ami'),
              // c'est de l'ELO standard, même si l'adversaire est notre rival du moment.
              const isRival = modalFromRivalite;
              const gainAffiche  = isRival ? 50          : (ms.gainElo ?? "?");
              const perteAffiche = isRival ? 0           : (ms.perteElo ?? "?");
              return (
                <div style={{ margin:"12px 16px 0",background:C.card,border:`1px solid ${isRival?"#a78bfa":C.border}`,borderRadius:16,padding:16 }}>
                  {isRival && (
                    <div style={{ display:"flex",alignItems:"center",gap:6,background:"#a78bfa18",border:"1px solid #a78bfa44",borderRadius:8,padding:"6px 10px",marginBottom:10 }}>
                      <Swords size={12} color="#a78bfa"/>
                      <span style={{ fontSize:11,fontWeight:700,color:"#a78bfa" }}>RIVALITÉ HEBDO — +50 DRIX si victoire, 0 si défaite</span>
                    </div>
                  )}
                  <div style={{ fontSize:11,color:C.muted,marginBottom:12,fontWeight:700,letterSpacing:1 }}>COMPARAISON DRIX</div>
                  <div style={{ display:"flex",alignItems:"center",gap:8 }}>
                    <div style={{ flex:1,textAlign:"center",background:"#111",borderRadius:12,padding:"12px 8px" }}>
                      <div style={{ fontSize:10,color:C.muted,marginBottom:4 }}>TOI</div>
                      <div style={{ fontWeight:900,fontSize:24,color:"#f97316" }}>{ms.myDrix}</div>
                      <div style={{ fontSize:10,color:C.muted }}>DRIX</div>
                    </div>
                    <div style={{ textAlign:"center",padding:"0 4px" }}>
                      <Swords size={20} color={isRival?"#a78bfa":C.accent}/>
                      <div style={{ fontSize:10,color:C.muted }}>VS</div>
                    </div>
                    <div style={{ flex:1,textAlign:"center",background:"#111",borderRadius:12,padding:"12px 8px" }}>
                      <div style={{ fontSize:10,color:C.muted,marginBottom:4 }}>{modalAmi.amiPseudo.toUpperCase().slice(0,10)}</div>
                      <div style={{ fontWeight:900,fontSize:24,color:getDrixTitre(ms.hisDrix||1000).color }}>{ms.hisDrix}</div>
                      <div style={{ fontSize:10,color:C.muted }}>DRIX</div>
                    </div>
                  </div>
                  {/* Projection pour les DEUX joueurs (ELO : ce que l'un gagne, l'autre le perd) */}
                  {(() => {
                    const advVic = isRival ? 50 : (ms.perteElo ?? "?");
                    const advDef = isRival ? 0  : (ms.gainElo ?? "?");
                    const lignes = [
                      { pseudo: joueur.pseudo || "Toi", vic: gainAffiche, def: perteAffiche },
                      { pseudo: modalAmi.amiPseudo,     vic: advVic,      def: advDef },
                    ];
                    return (
                      <div style={{ marginTop:10 }}>
                        {lignes.map((p, i) => (
                          <div key={i} style={{ display:"flex",alignItems:"center",gap:8,background:"#111",borderRadius:10,padding:"9px 10px",marginTop:i===0?0:8 }}>
                            <div style={{ flex:1,minWidth:0,fontWeight:800,fontSize:13,color:C.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{p.pseudo}</div>
                            <div style={{ background:"#14532d",borderRadius:8,padding:"5px 9px",textAlign:"center",minWidth:56 }}>
                              <div style={{ fontSize:8,color:"#4ade80",letterSpacing:.3 }}>SI VICTOIRE</div>
                              <div style={{ fontWeight:900,fontSize:15,color:"#22c55e" }}>{p.vic === "?" ? "…" : p.vic === 0 ? "0" : `+${p.vic}`}</div>
                            </div>
                            <div style={{ background:"#1e1e2e",borderRadius:8,padding:"5px 9px",textAlign:"center",minWidth:56,border:isRival?"1px solid #a78bfa44":"none" }}>
                              <div style={{ fontSize:8,color:isRival?"#d8b4fe":"#fca5a5",letterSpacing:.3 }}>SI DÉFAITE</div>
                              <div style={{ fontWeight:900,fontSize:15,color:isRival?"#a78bfa":"#ef4444" }}>{p.def === "?" ? "…" : p.def === 0 ? "0" : `-${p.def}`}</div>
                            </div>
                          </div>
                        ))}
                        {isRival && (
                          <div style={{ marginTop:8,textAlign:"center",fontSize:10,color:"#a78bfa" }}>
                            Bonus performance conservés des deux côtés
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            })()}

            {/* BLOC CONFIGURATION */}
            <div style={{ margin:"12px 16px 0",background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:16 }}>
              <div style={{ fontSize:11,color:C.muted,marginBottom:12,fontWeight:700,letterSpacing:1 }}>CONFIGURATION</div>
              <div style={{ marginBottom:12 }}>
                <div style={{ fontSize:11,color:C.muted,marginBottom:6 }}>Mode</div>
                <div style={{ display:"flex",gap:6 }}>
                  {["501","301","Cricket"].map(m=>(
                    <button key={m} onClick={()=>setDefiForm(f=>({...f,mode:m}))} style={{ flex:1,padding:"10px 0",borderRadius:8,border:"none",fontWeight:700,cursor:"pointer",background:defiForm.mode===m?"#7c3aed":"#222",color:defiForm.mode===m?"#fff":C.muted,fontSize:14,transition:"all .12s" }}>{m}</button>
                  ))}
                </div>
              </div>
              {defiForm.mode !== "Cricket" && <div style={{ marginBottom:12 }}>
                <div style={{ fontSize:11,color:C.muted,marginBottom:6 }}>Manches</div>
                <div style={{ display:"flex",gap:4 }}>
                  {[1,2,3,4,5].map(n=>(
                    <button key={n} onClick={()=>setDefiForm(f=>({...f,manches:n}))} style={{ flex:1,padding:"10px 0",borderRadius:8,border:"none",fontWeight:700,cursor:"pointer",background:defiForm.manches===n?"#7c3aed":"#222",color:defiForm.manches===n?"#fff":C.muted,fontSize:14,transition:"all .12s" }}>{n}</button>
                  ))}
                </div>
              </div>}
              <div>
                <div style={{ fontSize:11,color:C.muted,marginBottom:6 }}>Type</div>
                <div style={{ display:"flex",gap:6 }}>
                  {[{v:"classe",l:"🏆 Classé"},{v:"amical",l:"🤝 Amical"}].map(t=>(
                    <button key={t.v} onClick={()=>setDefiForm(f=>({...f,type:t.v}))} style={{ flex:1,padding:"10px 0",borderRadius:8,border:"none",fontWeight:700,cursor:"pointer",background:defiForm.type===t.v?"#7c3aed":"#222",color:defiForm.type===t.v?"#fff":C.muted,fontSize:13,transition:"all .12s" }}>{t.l}</button>
                  ))}
                </div>
              </div>
            </div>

            {/* BLOC VALIDATION */}
            <div style={{ margin:"12px 16px 0",background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:16 }}>
              <button onClick={envoyerDefi} disabled={sending}
                style={{ width:"100%",padding:"14px 0",borderRadius:12,border:"none",fontWeight:900,fontSize:16,cursor:sending?"not-allowed":"pointer",background:"linear-gradient(135deg,#f97316,#7c3aed)",color:"#fff",opacity:sending?0.6:1,transition:"all .15s",letterSpacing:0.5 }}>
                <EmoText s={sending?"Lancement du match…":`⚔️ DÉFIER ${modalAmi.amiPseudo.toUpperCase()}`}/>
              </button>
            </div>

            </>)}
          </div>
        </div>
      )}
    </div>
  );
};

// ── REPLAY CONFIG MODAL ───────────────────────────────────────────────────────
// Modal partagée pour reconfigurer une partie avant de la rejouer
const ReplayConfigModal = ({ title, players, form, setForm, onLancer, onClose, loading=false, showType=true }) => {
  const CX = { bg:"#0a0a0f", card:"#13131f", border:"#1e1e2e", text:"#e2e8f0", muted:"#64748b", accent:"#f97316" };
  const Pill = ({ options, value, onChange, colorActive="#f97316" }) => (
    <div style={{ display:"flex", gap:8 }}>
      {options.map(o => (
        <div key={o.v} onClick={() => onChange(o.v)} style={{
          flex:1, padding:"10px 0", textAlign:"center", borderRadius:10, cursor:"pointer",
          fontWeight:800, fontSize:14,
          background: value===o.v ? colorActive : "#0a0a14",
          color: value===o.v ? "#fff" : CX.muted,
          border:`2px solid ${value===o.v ? colorActive : CX.border}`,
          transition:"all .15s",
        }}>{o.l}</div>
      ))}
    </div>
  );
  return (
    <div style={{ position:"fixed",inset:0,zIndex:3000,background:"#000000dd",display:"flex",alignItems:"flex-end",justifyContent:"center" }}
      onClick={e=>{ if(e.target===e.currentTarget) onClose(); }}>
      <style>{`@keyframes slideUpReplay{from{opacity:0;transform:translateY(30px)}to{opacity:1;transform:translateY(0)}}`}</style>
      <div style={{ width:"100%",maxWidth:520,background:CX.bg,borderRadius:"20px 20px 0 0",padding:"0 0 32px",boxShadow:"0 -8px 40px #000a",animation:"slideUpReplay .22s ease" }}>
        {/* Handle */}
        <div style={{ padding:"14px 20px 0" }}>
          <div style={{ width:40,height:4,borderRadius:2,background:"#2a2a3e",margin:"0 auto 16px" }}/>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16 }}>
            <div style={{ fontWeight:900,fontSize:18,color:CX.text }}><EmoIcon e="🔁" size={16} style={{verticalAlign:"-2px",marginRight:5}}/>{title}</div>
            <button onClick={onClose} style={{ background:"#2a2a2a",border:"none",color:CX.text,borderRadius:"50%",width:30,height:30,cursor:"pointer",fontSize:15 }}><X size={18}/></button>
          </div>
        </div>
        <div style={{ padding:"0 20px" }}>
          {/* Joueurs (non modifiables) */}
          <div style={{ background:CX.card,borderRadius:12,padding:"12px 16px",marginBottom:16,border:`1px solid ${CX.border}` }}>
            <div style={{ fontSize:11,fontWeight:700,color:CX.muted,textTransform:"uppercase",letterSpacing:1,marginBottom:8 }}>Joueurs</div>
            <div style={{ display:"flex",alignItems:"center",justifyContent:"center",gap:12,flexWrap:"wrap" }}>
              {players.map((p,i) => (
                <span key={i} style={{ fontWeight:800,fontSize:14,color:CX.text }}>{i===0?"":<span style={{color:CX.muted,margin:"0 4px"}}>vs</span>}{p}</span>
              ))}
            </div>
          </div>
          {/* Mode */}
          <div style={{ marginBottom:14 }}>
            <div style={{ fontSize:12,fontWeight:700,color:CX.muted,marginBottom:8 }}>MODE DE JEU</div>
            <Pill options={[{v:"501",l:"501"},{v:"301",l:"301"},{v:"701",l:"701"}]} value={form.mode} onChange={v=>setForm(f=>({...f,mode:v}))}/>
          </div>
          {/* Manches */}
          <div style={{ marginBottom:14 }}>
            <div style={{ fontSize:12,fontWeight:700,color:CX.muted,marginBottom:8 }}>MANCHES</div>
            <Pill options={[{v:1,l:"1"},{v:3,l:"3"},{v:5,l:"5"},{v:7,l:"7"}]} value={form.manches} onChange={v=>setForm(f=>({...f,manches:v}))}/>
          </div>
          {/* Type classé/amical */}
          {showType && (
            <div style={{ marginBottom:20 }}>
              <div style={{ fontSize:12,fontWeight:700,color:CX.muted,marginBottom:8 }}>FORMAT</div>
              <Pill
                options={[{v:"drix",l:"⚔️ Classé"},{v:"amical",l:"🤝 Amical"}]}
                value={form.type}
                onChange={v=>setForm(f=>({...f,type:v}))}
                colorActive={form.type==="drix"?"#22c55e":"#7c3aed"}
              />
            </div>
          )}
          {/* Bouton lancer */}
          <button onClick={onLancer} disabled={loading} style={{
            width:"100%",padding:"16px",borderRadius:14,border:"none",
            background:loading?"#2a2a2a":"linear-gradient(135deg,#f97316,#ea580c)",
            color:loading?"#64748b":"#fff",fontWeight:900,fontSize:17,
            cursor:loading?"not-allowed":"pointer",
            boxShadow:loading?"none":"0 6px 24px #f9731644",
            transition:"all .2s",
          }}>
            <EmoText s={loading ? "⏳ Création..." : "🎯 Lancer la partie"}/>
          </button>
        </div>
      </div>
    </div>
  );
};

// ── SCOREUR DOUBLETTE ──────────────────────────────────────────────────────────
// Thin wrapper: reuses the existing <Scoreur> component entirely.
// Team names displayed as first 3 letters uppercase: "THO / HER" vs "TOT / CYR"
// DRIX applied to all 4 players via onResultat intercept.
const ScoreurDoublette = ({ joueur, setPage }) => {
  const [gameKey, setGameKey] = useState(0);
  const [replayOpen, setReplayOpen] = useState(false);
  const [replayForm, setReplayForm] = useState({ mode:"501", manches:1 });

  const config = (() => {
    try { return JSON.parse(localStorage.getItem("dp_doublette")||"null"); }
    catch { return window.__dpDoublette||null; }
  })();

  if (!config) return <div style={{ textAlign:"center",padding:60,color:C.muted }}>Configuration introuvable.</div>;

  const abbr = (pseudo) => (pseudo||"?").slice(0,3).toUpperCase();
  const teamAName = `${abbr(config.teamA[0]?.pseudo)} / ${abbr(config.teamA[1]?.pseudo)}`;
  const teamBName = `${abbr(config.teamB[0]?.pseudo)} / ${abbr(config.teamB[1]?.pseudo)}`;

  const fakeDuel = {
    challenger_pseudo: teamAName,
    defie_pseudo:      teamBName,
    mode:              config.mode   || "501",
    manches:           config.manches || 1,
  };

  // Pre-compute drixData so Scoreur can show gain/loss on the final screen
  const teamADrix = Math.round(((config.teamA[0]?.drix||1000) + (config.teamA[1]?.drix||1000)) / 2);
  const teamBDrix = Math.round(((config.teamB[0]?.drix||1000) + (config.teamB[1]?.drix||1000)) / 2);
  const K  = 32 * Math.max(1, config.manches || 1);
  const EA = 1 / (1 + Math.pow(10, (teamBDrix - teamADrix) / 400));
  const gainA = Math.round(K * (1 - EA));
  const perteA = Math.round(K * EA);
  const drixData = {
    challenger: { gain: gainA, perte: perteA },
    defie:      { gain: perteA, perte: gainA },
  };

  // Called by Scoreur when the match is over (onResultat bypasses Supabase write)
  const handleResultat = async ({ gagnantNom }) => {
    const teamAWon = gagnantNom === teamAName;
    const winTeam  = teamAWon ? config.teamA : config.teamB;
    const loseTeam = teamAWon ? config.teamB : config.teamA;
    try {
      const ids = [...config.teamA, ...config.teamB].map(p => p?.id).filter(Boolean);
      const players = await sb(`joueurs?id=in.(${ids.join(",")})&select=id,drix`).catch(() => []);
      const getDrix = (id) => players?.find(p => p.id === id)?.drix || 1000;
      const dA1 = getDrix(config.teamA[0]?.id), dA2 = getDrix(config.teamA[1]?.id);
      const dB1 = getDrix(config.teamB[0]?.id), dB2 = getDrix(config.teamB[1]?.id);
      const tAD = Math.round((dA1 + dA2) / 2), tBD = Math.round((dB1 + dB2) / 2);
      const Kf  = 32 * Math.max(1, config.manches || 1);
      const EAf = 1 / (1 + Math.pow(10, (tBD - tAD) / 400));
      const varA = teamAWon ?  Math.round(Kf * (1 - EAf)) : -Math.round(Kf * EAf);
      const varB = teamAWon ? -Math.round(Kf * (1 - EAf)) :  Math.round(Kf * EAf);
      const winVar  = teamAWon ? varA : varB;
      const loseVar = teamAWon ? varB : varA;
      await Promise.all([
        sb(`joueurs?id=eq.${config.teamA[0]?.id}`, { method:"PATCH", body:JSON.stringify({ drix: Math.max(100, dA1 + varA) }), prefer:"return=minimal" }),
        sb(`joueurs?id=eq.${config.teamA[1]?.id}`, { method:"PATCH", body:JSON.stringify({ drix: Math.max(100, dA2 + varA) }), prefer:"return=minimal" }),
        sb(`joueurs?id=eq.${config.teamB[0]?.id}`, { method:"PATCH", body:JSON.stringify({ drix: Math.max(100, dB1 + varB) }), prefer:"return=minimal" }),
        sb(`joueurs?id=eq.${config.teamB[1]?.id}`, { method:"PATCH", body:JSON.stringify({ drix: Math.max(100, dB2 + varB) }), prefer:"return=minimal" }),
      ]);
      // Publier sur le Comptoir
      const contenu =
        `👥 Doublette 2v2 — ${config.mode} · ${config.manches} manche${config.manches > 1 ? "s" : ""}\n` +
        `🏆 ${winTeam.map(p => p.pseudo).join(" & ")} remportent la partie !\n` +
        `💀 ${loseTeam.map(p => p.pseudo).join(" & ")} s'inclinent\n` +
        `📈 +${winVar} DRIX / ${loseVar} DRIX`;
      await sb("wall_posts", {
        method: "POST",
        body: JSON.stringify({
          joueur_id:    joueur.id,
          joueur_pseudo: joueur.pseudo,
          joueur_photo:  joueur.photo || null,
          contenu,
          date: Date.now(),
        }),
      }).catch(e => console.error("Comptoir doublette:", e));
    } catch(e) { console.error("DRIX doublette:", e); }
    try { localStorage.removeItem("dp_doublette"); } catch {}
  };

  const handleRejouer = () => {
    setGameKey(k => k + 1);
  };

  const teamPlayersDisplay = [
    `${config.teamA[0]?.pseudo||"?"} & ${config.teamA[1]?.pseudo||"?"}`,
    `${config.teamB[0]?.pseudo||"?"} & ${config.teamB[1]?.pseudo||"?"}`,
  ];

  return (
    <Scoreur
      key={gameKey}
      duel={fakeDuel}
      drixData={drixData}
      onResultat={handleResultat}
      onRejouer={handleRejouer}
      onDuelTermine={() => { try { localStorage.removeItem("dp_doublette"); } catch {} }}
      setPage={setPage}
    />
  );
};

// ── COMPOSANTS COMMUNAUTÉ ─────────────────────────────────────────────────────
const tempsDepuis = (ts) => {
  const diff = Date.now() - ts;
  const min = Math.floor(diff / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `il y a ${d}j`;
  return new Date(ts).toLocaleDateString("fr-FR", { day:"numeric", month:"short" });
};

// Même chose en TRÈS court, pour se glisser juste après un pseudo : « 5 min », « 16 h »,
// puis en jours passé 24 h, puis la date au bout d'une semaine. C'est la convention des
// fils de commentaires (Instagram, Facebook) : à côté d'un pseudo, personne ne lit « 16 h »
// comme une heure de la journée.
const tempsCourt = (ts) => {
  if (!ts) return "";
  const min = Math.floor((Date.now() - ts) / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} j`;
  return new Date(ts).toLocaleDateString("fr-FR", { day:"numeric", month:"short" });
};

// ⚠️ Les cartes du fil portent une animation d'entrée (`feedIn`), donc un `transform`. Un
// `transform` sur un ancêtre fait de lui le repère des enfants en `position:fixed` : une fenêtre
// posée dans une carte se calait sur la CARTE et non sur l'écran — mesuré à 413 px au-dessus du
// haut de l'écran, donc à moitié invisible. On la sort donc du fil, directement dans <body>.
const SurEcran = ({ children }) => (typeof document === "undefined" ? children : createPortal(children, document.body));

const FeedAvatar = ({ photo, pseudo, size=40, onClick, status }) => {
  const cols = ["#f97316","#3b82f6","#10b981","#a78bfa","#ec4899","#eab308"];
  const col = cols[pseudo ? pseudo.charCodeAt(0) % cols.length : 0];
  const statusRing = { live:"#ef4444", hot:"#f97316", up:"#22c55e", online:"#3b82f6" };
  const ringColor = status ? statusRing[status] : null;
  return (
    <div style={{ position:"relative", width:size, height:size, flexShrink:0 }}>
      {ringColor && (
        <div style={{ position:"absolute", inset:-2, borderRadius:"50%", border:`2px solid ${ringColor}`, boxShadow:`0 0 8px ${ringColor}88`, animation:status==="live"?"livePulse 1.4s infinite":undefined, zIndex:0, pointerEvents:"none" }}/>
      )}
      <div onClick={onClick} style={{ width:size,height:size,borderRadius:"50%",background:col,overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"center",fontWeight:700,fontSize:Math.round(size*0.4),color:"#fff",position:"relative",cursor:onClick?"pointer":"default",zIndex:1 }}>
        {photo && <img src={photo} alt="" style={{ position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover" }} onError={e=>{e.currentTarget.style.display="none";}}/>}
        {!photo && <span style={{ position:"relative",zIndex:1 }}>{(pseudo?.[0]||"?").toUpperCase()}</span>}
      </div>
      {ringColor && (
        <div style={{ position:"absolute", bottom:-1, right:-1, width:Math.max(8,size*0.22), height:Math.max(8,size*0.22), borderRadius:"50%", background:ringColor, border:`2px solid #0a0a0f`, zIndex:2 }}/>
      )}
    </div>
  );
};

// Bouton like
const LikeButton = ({ refId, joueur, initialCount=0, initialMyLike=false }) => {
  const synth = String(refId||"").startsWith("__syn"); // carte d'annonce synthétisée (pas de vrai post)
  const [count, setCount] = useState(initialCount);
  const [liked, setLiked] = useState(initialMyLike);
  const [busy, setBusy] = useState(false);
  const [likers, setLikers] = useState([]);       // [{joueur_id, joueur_pseudo, joueur_photo}]
  const [loaded, setLoaded] = useState(false);
  const [showList, setShowList] = useState(false);

  // Charge la liste (avec photos) des joueurs qui ont aimé — seulement s'il y a des likes.
  // wall_likes n'a pas de colonne photo → on récupère les photos via la table joueurs.
  useEffect(() => {
    if (synth || initialCount <= 0) { setLoaded(true); return; }
    let alive = true;
    (async () => {
      try {
        const rows = await sb(`wall_likes?ref_id=eq.${refId}&select=joueur_id,joueur_pseudo,date&order=date.asc`);
        const ids = [...new Set((rows||[]).map(l=>l.joueur_id).filter(Boolean))];
        const photoMap = {};
        if (ids.length) {
          const ph = await sb(`joueurs?id=in.(${ids.join(",")})&select=id,photo`).catch(()=>[]);
          (ph||[]).forEach(p => { photoMap[p.id] = p.photo; });
        }
        if (alive) {
          setLikers((rows||[]).map(l => ({ joueur_id:l.joueur_id, joueur_pseudo:l.joueur_pseudo, photo: photoMap[l.joueur_id]||null })));
          setLoaded(true);
        }
      } catch { if (alive) setLoaded(true); }
    })();
    return () => { alive = false; };
  }, [refId]); // eslint-disable-line

  const toggle = async () => {
    if (!joueur || busy || synth) return;
    // On teste la session AVANT d'essayer : sinon l'echec revenait sous la forme
    // « permission denied for table wall_likes », que le joueur ne peut pas comprendre
    // et qui ne l'oriente vers rien.
    if (!sessionPeutEcrire()) { window.dpToast?.("Reconnecte-toi pour aimer", "error", 3500); return; }
    setBusy(true);
    try {
      if (liked) {
        await callWall("unlike", { refId }, () => sb(`wall_likes?ref_id=eq.${refId}&joueur_id=eq.${joueur.id}`, { method:"DELETE", prefer:"return=minimal" }));
        setCount(c=>Math.max(0,c-1)); setLiked(false);
        setLikers(ls => ls.filter(l => l.joueur_id !== joueur.id));
      } else {
        await callWall("like", { refId }, () => sb("wall_likes", { method:"POST", body:JSON.stringify({ ref_id:refId, joueur_id:joueur.id, joueur_pseudo:joueur.pseudo, date:Date.now() }) }));
        setCount(c=>c+1); setLiked(true);
        setLikers(ls => [...ls.filter(l=>l.joueur_id!==joueur.id), { joueur_id:joueur.id, joueur_pseudo:joueur.pseudo, photo: joueur.photo||null }]);
      }
    } catch {
      window.dpToast?.("Action non enregistrée, réessaie", "error", 3000);
    }
    setBusy(false);
  };
  if (synth) return null; // annonce synthétisée → pas d'interaction (id non réel)
  const apercu = likers.slice(0, 3);
  return (
    <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
      <button onClick={toggle} style={{ background:"none", border:`1px solid ${liked?"#f97316":"#2a2a2a"}`, borderRadius:20, padding:"4px 14px", color:liked?"#f97316":"#94a3b8", fontSize:12, fontWeight:600, cursor:joueur?"pointer":"default", display:"flex", alignItems:"center", gap:5, touchAction:"manipulation", transition:"all .15s" }}>
        <ThumbsUp size={13}/> J'aime
      </button>
      {count > 0 && (
        <div onClick={()=>setShowList(true)} style={{ display:"flex", alignItems:"center", gap:6, cursor:"pointer", padding:"2px 4px" }} title="Voir qui a aimé">
          <div style={{ display:"flex", alignItems:"center" }}>
            {apercu.map((l,i)=>(
              <div key={l.joueur_id||i} style={{ marginLeft:i?-9:0, borderRadius:"50%", border:"2px solid #0a0a0a", display:"flex", zIndex:apercu.length-i }}>
                <FeedAvatar photo={l.photo} pseudo={l.joueur_pseudo} size={22}/>
              </div>
            ))}
          </div>
          <span style={{ fontSize:12, color:"#94a3b8", fontWeight:700 }}>{count}</span>
        </div>
      )}
      {showList && (
        <SurEcran>
        <div onClick={()=>setShowList(false)} style={{ position:"fixed", inset:0, background:"#000000d8", zIndex:99999, display:"flex", alignItems:"center", justifyContent:"center", padding:16 }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:"#15151c", border:"1px solid #2a2a2a", borderRadius:16, padding:18, maxWidth:360, width:"100%", maxHeight:"72vh", overflowY:"auto" }}>
            <div style={{ fontWeight:800, fontSize:15, color:"#f1f5f9", marginBottom:12, display:"flex", alignItems:"center", gap:7 }}><ThumbsUp size={16} color="#f97316"/> {count} j'aime</div>
            {likers.length > 0 ? likers.slice().reverse().map((l,i)=>(
              <div key={l.joueur_id||i} onClick={()=>{ if(l.joueur_id){ setShowList(false); window.setPageGlobal && window.setPageGlobal("profil-joueur-"+l.joueur_id); } }} style={{ display:"flex", alignItems:"center", gap:10, padding:"9px 0", borderBottom:"1px solid #2a2a2a", cursor:l.joueur_id?"pointer":"default" }}>
                <FeedAvatar photo={l.photo} pseudo={l.joueur_pseudo} size={34}/>
                <span style={{ fontWeight:700, fontSize:14, color:"#f1f5f9" }}>{l.joueur_pseudo}</span>
              </div>
            )) : <div style={{ color:"#94a3b8", fontSize:13, padding:"8px 0" }}>{loaded?"Personne pour l'instant.":"Chargement…"}</div>}
            <button onClick={()=>setShowList(false)} style={{ width:"100%", marginTop:14, background:"none", border:"none", color:"#94a3b8", fontSize:13, cursor:"pointer", padding:8, touchAction:"manipulation" }}>Fermer</button>
          </div>
        </div>
        </SurEcran>
      )}
    </div>
  );
};

// Section commentaires
const CommentSection = ({ refId, joueur, initialComments=[] }) => {
  const synth = String(refId||"").startsWith("__syn"); // carte d'annonce synthétisée (pas de vrai post)
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState(initialComments);
  const [texte, setTexte] = useState("");
  const [busy, setBusy] = useState(false);
  const [likes, setLikes] = useState({});      // id du commentaire → { n, moi, gens:[…] }
  const [listeLikes, setListeLikes] = useState(null); // id du commentaire dont on montre la liste

  // Les j'aime des commentaires vivent dans la MÊME table `wall_likes` que ceux des cartes :
  // `ref_id` porte alors l'id du commentaire. Rien à créer en base, et DEUX appels pour toute la
  // carte, quel que soit le nombre de commentaires : les j'aime, puis les photos de ceux qui ont
  // aimé (wall_likes ne stocke pas les photos, comme pour les cartes).
  useEffect(() => {
    const ids = (initialComments || []).map(c => c.id).filter(Boolean);
    if (synth || !ids.length) return;
    let alive = true;
    (async () => {
      try {
        const rows = await sb(`wall_likes?ref_id=in.(${ids.join(",")})&select=ref_id,joueur_id,joueur_pseudo&order=date.asc`);
        const idsJ = [...new Set((rows || []).map(l => l.joueur_id).filter(Boolean))];
        const photos = {};
        if (idsJ.length) {
          const ph = await sb(`joueurs?id=in.(${idsJ.join(",")})&select=id,photo`).catch(() => []);
          (ph || []).forEach(p => { photos[p.id] = p.photo; });
        }
        if (!alive) return;
        const m = {};
        (rows || []).forEach(l => {
          const e = m[l.ref_id] || (m[l.ref_id] = { n:0, moi:false, gens:[] });
          e.n++;
          e.gens.push({ joueur_id:l.joueur_id, joueur_pseudo:l.joueur_pseudo, photo: photos[l.joueur_id] || null });
          if (l.joueur_id === joueur?.id) e.moi = true;
        });
        // `...prev` EN DERNIER : si le joueur a eu le temps de toucher « J'aime » pendant que
        // la requête voyageait, c'est SON geste qui gagne, pas la photo d'avant qui revient.
        setLikes(prev => ({ ...m, ...prev }));
      } catch { /* le compteur reste à 0, le bouton marche quand même */ }
    })();
    return () => { alive = false; };
  }, [refId, joueur?.id]); // eslint-disable-line

  const enVol = useRef({});   // id du commentaire → une requête est déjà partie

  // On bascule l'affichage TOUT DE SUITE et on remet comme avant si la base refuse :
  // attendre le serveur pour colorer un pouce donne l'impression que le bouton est mort.
  // On ignore le 2e appui tant que le 1er n'a pas répondu : sur un téléphone, un double-tap
  // enverrait sinon l'ajout et le retrait en même temps, et c'est le serveur qui déciderait
  // lequel arrive en dernier — l'écran et la base pourraient finir en désaccord.
  const aimerCommentaire = async (c) => {
    if (!joueur || !c?.id || enVol.current[c.id]) return;
    if (!sessionPeutEcrire()) { window.dpToast?.("Reconnecte-toi pour aimer", "error", 3500); return; }
    enVol.current[c.id] = true;
    const avant = likes[c.id] || { n:0, moi:false, gens:[] };
    // La bulle de photo doit apparaître/disparaître avec le pouce, sinon on aime et on ne se
    // voit pas dans la liste tant que la page n'a pas été rechargée.
    const sansMoi = (avant.gens || []).filter(g => g.joueur_id !== joueur.id);
    const gens = avant.moi ? sansMoi : [...sansMoi, { joueur_id:joueur.id, joueur_pseudo:joueur.pseudo, photo: joueur.photo || null }];
    setLikes(m => ({ ...m, [c.id]: { n: Math.max(0, avant.n + (avant.moi ? -1 : 1)), moi: !avant.moi, gens } }));
    try {
      if (avant.moi) await callWall("unlike", { refId:c.id }, () => sb(`wall_likes?ref_id=eq.${c.id}&joueur_id=eq.${joueur.id}`, { method:"DELETE", prefer:"return=minimal" }));
      else await callWall("like", { refId:c.id }, () => sb("wall_likes", { method:"POST", body:JSON.stringify({ ref_id:c.id, joueur_id:joueur.id, joueur_pseudo:joueur.pseudo, date:Date.now() }) }));
    } catch {
      setLikes(m => ({ ...m, [c.id]: avant }));
      window.dpToast?.("Action non enregistrée, réessaie", "error", 3000);
    }
    finally { delete enVol.current[c.id]; }
  };

  const publier = async () => {
    if (!texte.trim() || !joueur || busy) return;
    setBusy(true);
    try {
      // L'auteur n'est PLUS annonce par le telephone : la fonction `wall` le deduit
      // du jeton de session. Le repli garde l'ancien chemin tant qu'elle n'est pas
      // deployee (voir callWall).
      const rep = await callWall("addComment", { refId, contenu: texte.trim() },
        () => sb("wall_comments", { method:"POST", body:JSON.stringify({ ref_id:refId, joueur_id:joueur.id, joueur_pseudo:joueur.pseudo, joueur_photo:joueur.photo||null, contenu:texte.trim(), date:Date.now() }) }).then(r => ({ comment: r?.[0] })));
      const nouveau = rep?.comment || (Array.isArray(rep) ? rep[0] : null);
      // Sans ligne renvoyee, on n'affiche RIEN plutot qu'une bulle vide, et on garde
      // le texte dans la case pour que le joueur puisse reessayer.
      if (!nouveau?.id) throw new Error("commentaire non enregistre");
      setComments(c=>[...c, nouveau]);
      setTexte("");
    } catch(e) {
      const m = String(e?.message || "");
      window.dpToast?.(/Session expir|401|403/i.test(m)
        ? "Reconnecte-toi pour commenter"
        : "Commentaire non envoye, reessaie", "error", 4000);
    }
    setBusy(false);
  };

  const totalComments = comments.length;
  const hasComments = totalComments > 0;
  if (synth) return null; // annonce synthétisée → pas de commentaires (id non réel)
  return (
    <div style={{ marginTop:10, borderTop:`1px solid ${C.border}`, paddingTop:8 }}>
      {/* Commentaires affichés directement si présents */}
      {hasComments && (
        <div style={{ marginBottom:8 }}>
          {comments.map((c,i) => {
            const l = likes[c.id] || { n:0, moi:false };
            return (
              <div key={c.id||i} style={{ display:"flex", gap:9, marginBottom:10, alignItems:"flex-start" }}>
                <FeedAvatar photo={c.joueur_photo} pseudo={c.joueur_pseudo} size={32}
                  onClick={c.joueur_id ? ()=>window.setPageGlobal?.("profil-joueur-"+c.joueur_id) : undefined}/>
                <div style={{ flex:1, minWidth:0 }}>
                  {/* Pseudo et âge du message sur la MÊME ligne, le commentaire en dessous. */}
                  <div style={{ background:"#0f0f0f", borderRadius:12, padding:"7px 11px" }}>
                    <div style={{ display:"flex", alignItems:"baseline", gap:6, marginBottom:2 }}>
                      <span style={{ fontWeight:700, fontSize:12.5, color:C.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{c.joueur_pseudo}</span>
                      <span style={{ fontSize:11, color:C.muted, flexShrink:0 }}>{tempsCourt(c.date)}</span>
                    </div>
                    {/* `wordBreak` : un pseudo ou un lien collé sans espace élargissait la carte
                        et faisait défiler toute la page vers la droite sur téléphone. */}
                    <div style={{ fontSize:13.5, color:C.text, lineHeight:1.45, whiteSpace:"pre-wrap", wordBreak:"break-word" }}>{c.contenu}</div>
                  </div>
                  {c.id && (
                    <div style={{ display:"flex", alignItems:"center", gap:4, flexWrap:"wrap" }}>
                      <button onClick={()=>aimerCommentaire(c)} aria-pressed={l.moi}
                        aria-label={l.moi ? "Je n'aime plus ce commentaire" : "J'aime ce commentaire"}
                        style={{ marginTop:1, marginLeft:2, background:"none", border:"none", padding:"8px 6px",
                          color:l.moi?C.accent:C.muted, fontSize:11.5, fontWeight:700, cursor:joueur?"pointer":"default",
                          display:"flex", alignItems:"center", gap:5, touchAction:"manipulation", transition:"color .15s" }}>
                        <ThumbsUp size={12} fill={l.moi?C.accent:"none"}/> J'aime
                      </button>
                      {/* Les bulles de ceux qui ont aimé, comme sur une publication — en plus petit
                          (18 px contre 22), le commentaire étant déjà en retrait sous l'avatar. */}
                      {l.n > 0 && (
                        <div onClick={()=>setListeLikes(c.id)} title="Voir qui a aimé"
                          style={{ display:"flex", alignItems:"center", gap:5, cursor:"pointer", padding:"2px 4px" }}>
                          <div style={{ display:"flex", alignItems:"center" }}>
                            {(l.gens || []).slice(-3).map((g,k)=>(
                              <div key={g.joueur_id||k} style={{ marginLeft:k?-7:0, borderRadius:"50%", border:"2px solid #0a0a0a", display:"flex", zIndex:3-k }}>
                                <FeedAvatar photo={g.photo} pseudo={g.joueur_pseudo} size={18}/>
                              </div>
                            ))}
                          </div>
                          <span style={{ fontSize:11.5, color:C.accent, fontWeight:800 }}>{l.n}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Qui a aimé CE commentaire — même fenêtre que celle des publications. La liste vient de
          l'état déjà chargé : toucher une bulle n'appelle donc pas la base. */}
      {listeLikes && (
        <SurEcran>
        <div onClick={()=>setListeLikes(null)} style={{ position:"fixed", inset:0, background:"#000000d8", zIndex:99999, display:"flex", alignItems:"center", justifyContent:"center", padding:16 }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:"#15151c", border:"1px solid #2a2a2a", borderRadius:16, padding:18, maxWidth:360, width:"100%", maxHeight:"72vh", overflowY:"auto" }}>
            <div style={{ fontWeight:800, fontSize:15, color:C.text, marginBottom:12, display:"flex", alignItems:"center", gap:7 }}>
              <ThumbsUp size={16} color={C.accent}/> {(likes[listeLikes]?.n) || 0} j'aime
            </div>
            {(likes[listeLikes]?.gens || []).slice().reverse().map((g,i)=>(
              <div key={g.joueur_id||i} onClick={()=>{ if(g.joueur_id){ setListeLikes(null); window.setPageGlobal?.("profil-joueur-"+g.joueur_id); } }}
                style={{ display:"flex", alignItems:"center", gap:10, padding:"9px 0", borderBottom:"1px solid #2a2a2a", cursor:g.joueur_id?"pointer":"default" }}>
                <FeedAvatar photo={g.photo} pseudo={g.joueur_pseudo} size={34}/>
                <span style={{ fontWeight:700, fontSize:14, color:C.text }}>{g.joueur_pseudo}</span>
              </div>
            ))}
            <button onClick={()=>setListeLikes(null)} style={{ width:"100%", marginTop:14, background:"none", border:"none", color:C.muted, fontSize:13, cursor:"pointer", padding:8, touchAction:"manipulation" }}>Fermer</button>
          </div>
        </div>
        </SurEcran>
      )}

      {/* Bouton commenter — toggle zone d'écriture (ou affichage si pas encore de commentaires) */}
      <div style={{ display:"flex", gap:8, alignItems:"center" }}>
        <button onClick={()=>setOpen(o=>!o)} style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:20, padding:"4px 14px", color:C.muted, fontSize:12, fontWeight:600, cursor:"pointer", touchAction:"manipulation" }}>
          <MessageCircle size={13}/> {hasComments ? "Répondre" : "Commenter"}
        </button>
      </div>

      {/* Session sans jeton valide : on le dit AVANT que le joueur tape son texte,
          au lieu de le laisser écrire puis échouer. « Réessaie » ne servait à rien —
          ça n'aurait jamais marché sans reconnexion. */}
      {open && joueur && !sessionPeutEcrire() && (
        <div style={{ marginTop:10, background:"#1a1206", border:`1px solid ${C.accent}55`, borderRadius:12, padding:"12px 14px" }}>
          <div style={{ color:C.text, fontSize:13, fontWeight:700, marginBottom:4 }}>Reconnecte-toi pour commenter</div>
          {/* ⚠️ Texte volontairement neutre. Ne PAS expliquer la faille au joueur : lui dire
              que n'importe qui pouvait commenter à sa place l'inquiéterait pour un problème
              qu'on est justement en train de fermer. */}
          <div style={{ color:C.muted, fontSize:12, lineHeight:1.5, marginBottom:10 }}>
            On renforce la sécurité de l'appli. Retape ton mot de passe une fois, et c'est reparti.
          </div>
          <button onClick={refaireSaSession} style={{ background:C.accent, color:"#fff", border:"none", borderRadius:20, padding:"8px 18px", fontSize:13, fontWeight:700, cursor:"pointer", minHeight:38 }}>
            Se reconnecter
          </button>
        </div>
      )}

      {/* Zone de saisie */}
      {open && joueur && sessionPeutEcrire() && (
        <div style={{ marginTop:10 }}>
          <div style={{ display:"flex", gap:8, alignItems:"center" }}>
            <FeedAvatar photo={joueur.photo} pseudo={joueur.pseudo} size={28}/>
            <input value={texte} onChange={e=>setTexte(e.target.value)} onKeyDown={e=>e.key==="Enter"&&publier()}
              placeholder="Écrire un commentaire…" maxLength={300} autoFocus
              style={{ flex:1, background:"#0f0f0f", border:`1px solid ${C.border}`, borderRadius:20, padding:"7px 14px", color:C.text, fontSize:13, outline:"none", fontFamily:"inherit" }}/>
            <button onClick={publier} disabled={!texte.trim()||busy} style={{ background:texte.trim()?C.accent:"#2a2a2a", color:texte.trim()?"#fff":C.muted, border:"none", borderRadius:20, padding:"7px 14px", fontWeight:700, fontSize:12, cursor:texte.trim()?"pointer":"default", touchAction:"manipulation" }}>
              {busy?"…":"Envoyer"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// Détail des manches — accordéon classique (utilisé hors DuelPost)
const MancheDetail = ({ manches, joueur0, joueur1 }) => {
  const [open, setOpen] = useState(false);
  if (!manches || manches.length === 0) return null;
  return (
    <div style={{ marginTop:10, borderTop:`1px solid ${C.border}`, paddingTop:8 }}>
      <button onClick={()=>setOpen(o=>!o)} style={{ background:"none", border:"none", color:C.muted, fontSize:12, fontWeight:600, cursor:"pointer", padding:0, touchAction:"manipulation" }}>
        {open?"▾":"▸"} Détail manche par manche ({manches.length})
      </button>
      {open && <MancheDetailList manches={manches}/>}
    </div>
  );
};

// Liste des manches sans accordéon — affichée directement quand on l'inclut
const MancheDetailList = ({ manches }) => (
  <div style={{ marginTop:8, display:"flex", flexDirection:"column", gap:6 }}>
    {manches.map((m, i) => (
      <div key={i} style={{ background:"#0f0f0f", borderRadius:10, padding:"10px 12px" }}>
        <div style={{ fontWeight:700, fontSize:12, color:C.accent, marginBottom:6, display:"flex", alignItems:"center", gap:4 }}>Manche {i+1} — {m.winner} <Trophy size={11} color={C.accent}/></div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, fontSize:12 }}>
          <div>
            <div style={{ fontWeight:700, color:"#10b981", marginBottom:2 }}>{m.winner}</div>
            <div style={{ color:C.muted }}>{(m.winner_flech ?? (m.winner_volees!=null ? m.winner_volees*3 : null)) ?? "—"} fléchettes <span style={{ color:"#64748b" }}>({m.winner_volees ?? "—"} volée{(m.winner_volees ?? 0)>1?"s":""})</span></div>
            <div style={{ color:C.muted }}>moy. {fmtMoy(m.winner_moy)} pts/volée</div>
          </div>
          <div>
            <div style={{ fontWeight:700, color:"#ef4444", marginBottom:2 }}>{m.loser}</div>
            <div style={{ color:C.muted }}>{(m.loser_flech ?? (m.loser_volees!=null ? m.loser_volees*3 : null)) ?? "—"} fléchettes <span style={{ color:"#64748b" }}>({m.loser_volees ?? "—"} volée{(m.loser_volees ?? 0)>1?"s":""})</span></div>
            <div style={{ color:C.muted }}>moy. {fmtMoy(m.loser_moy)} pts/volée</div>
            <div style={{ color:"#f59e0b", fontWeight:600 }}>reste : {m.reste_loser ?? "—"} pts</div>
          </div>
        </div>
      </div>
    ))}
  </div>
);

// ── Duel post avec breakdown DRIX replié ──────────────────────────────────────
// ── Helper : parse le contenu d'un wall_post Chrono Finish ────────────────────
// Détecte le format JSON moderne (__CHRONO__|{...}) ou le format texte legacy.
// Retourne null si ce n'est pas un post Chrono Finish.
const parseChronoFinishContent = (contenu) => {
  if (!contenu) return null;
  // Format JSON moderne
  if (contenu.startsWith("__CHRONO__|")) {
    try { return JSON.parse(contenu.slice(11)); } catch { return null; }
  }
  // Une partie partagée peut contenir ces mots (nom de joueur) : ce n'est pas un speedrun.
  if (contenu.startsWith(PREFIXE_PARTIE)) return null;
  // Format texte legacy : "⏱ Chrono Finish — ..." ou "🏆 Finish Speedrun — ..."
  if (contenu.includes("Chrono Finish") || contenu.includes("Finish Speedrun")) {
    const isVainqueur = contenu.includes("Vainqueur") || contenu.includes("remporte le défi");
    // Extraction du temps "X.Xs" ou "Xm XX.Xs"
    const tempsMatch = contenu.match(/en\s+([\d:hms.\s]+)\s*!/);
    const tempsStr = tempsMatch ? tempsMatch[1].trim() : null;
    // Extraction erreurs
    let erreurs = 0;
    const errMatch = contenu.match(/(\d+)\s+erreur/);
    if (errMatch) erreurs = parseInt(errMatch[1]);
    if (contenu.includes("Zéro erreur")) erreurs = 0;
    // Extraction DRIX
    const drixMatch = contenu.match(/\+(\d+)\s+DRIX/);
    const drix = drixMatch ? parseInt(drixMatch[1]) : 5;
    // Extraction date
    const dateMatch = contenu.match(/du\s+(\d{2}\/\d{2}\/\d{4})/);
    const dateLabel = dateMatch ? dateMatch[1] : null;
    return {
      type: isVainqueur ? "vainqueur" : "finish",
      temps_label: tempsStr,
      erreurs,
      drix,
      date_label: dateLabel,
    };
  }
  return null;
};

// ── Helper : parse le contenu d'un wall_post Chrono Scoreur (vainqueur du jour)
// Format : __CHRONO_SCOREUR__|{"type":"chrono_scoreur_vainqueur","temps_ms":...,"drix":20,"date_jour":"YYYY-MM-DD"}
const parseChronoScoreurContent = (contenu) => {
  if (!contenu) return null;
  if (!contenu.startsWith("__CHRONO_SCOREUR__|")) return null;
  try {
    const sep = contenu.indexOf("\n");
    const jsonStr = sep > 0 ? contenu.slice(19, sep) : contenu.slice(19);
    const data = JSON.parse(jsonStr);
    if (data.type !== "chrono_scoreur_vainqueur") return null;
    // Formatage du temps en mm:ss ou s.ss
    const ms = data.temps_ms || 0;
    const totalSec = ms / 1000;
    let temps_label;
    if (totalSec >= 60) {
      const m = Math.floor(totalSec / 60);
      const s = (totalSec - m * 60).toFixed(1);
      temps_label = `${m}m ${s}s`;
    } else {
      temps_label = `${totalSec.toFixed(1)}s`;
    }
    const date_label = data.date_jour ? data.date_jour.split("-").reverse().join("/") : null;
    return {
      type: "vainqueur",
      kind: "scoreur",
      temps_label,
      erreurs: 0,
      drix: data.drix || 5,
      date_label,
    };
  } catch { return null; }
};

// ── ChronoFinishPost — Carte SPEEDRUN bleu/violet (chrono classique) ──────────
const ChronoFinishPost = ({ p, info, C, cardBase, joueur, likesMap, commentsMap, tempsDepuis, setPage, FeedAvatar, LikeButton, CommentSection }) => {
  const isVainqueur = info.type === "vainqueur";
  if (isVainqueur) {
    return <ChronoVainqueurPost {...{p, info, C, cardBase, joueur, likesMap, commentsMap, tempsDepuis, setPage, FeedAvatar, LikeButton, CommentSection}}/>;
  }

  const errCol = info.erreurs === 0 ? "#22c55e" : info.erreurs <= 2 ? "#f59e0b" : "#ef4444";
  const errEmoji = info.erreurs === 0 ? "✅" : info.erreurs <= 2 ? "⚠️" : "❌";

  return (
    <div key={`post-${p.id}`} style={{
      position:"relative", overflow:"hidden",
      border: "1px solid #60a5fa44",
      background: "linear-gradient(160deg,#020a1a 0%,#0a0518 50%,#080012 100%)",
      borderRadius:18, marginBottom:12,
      boxShadow: "0 4px 28px rgba(96,165,250,0.18), 0 0 18px rgba(167,139,250,0.10)",
      animation:"feedIn .3s ease-out both",
    }}>
      <style>{`
        @keyframes chronoLines { 0%{transform:translateX(-100%)} 100%{transform:translateX(100%)} }
        @keyframes chronoPulse { 0%,100%{text-shadow:0 0 28px #60a5fa88, 0 0 56px #a78bfa44} 50%{text-shadow:0 0 38px #60a5facc, 0 0 80px #a78bfa66} }
        @keyframes chronoScan  { 0%{transform:translateY(-100%)} 100%{transform:translateY(100%)} }
      `}</style>

      {/* HEADER BANDE PLEINE LARGEUR — Speedrun */}
      <div style={{
        position:"relative", overflow:"hidden",
        background:"linear-gradient(90deg,#0c1230 0%,#1e3a8a 50%,#0c1230 100%)",
        borderBottom:"1px solid #60a5fa55",
        padding:"6px 16px",
        display:"flex", alignItems:"center", justifyContent:"space-between",
      }}>
        {/* Effet scan vertical pour ambiance HUD speedrun */}
        <div style={{ position:"absolute",inset:0, background:"repeating-linear-gradient(180deg,transparent 0,transparent 3px,#60a5fa08 3px,#60a5fa08 4px)", pointerEvents:"none" }}/>
        {/* Ligne shine horizontale */}
        <div style={{ position:"absolute",top:0,left:0,right:0,height:1, background:"linear-gradient(90deg,transparent,#a78bfacc,#60a5fa,#a78bfacc,transparent)", animation:"chronoLines 3.5s linear infinite" }}/>
        <span style={{ position:"relative", fontSize:11, fontWeight:900, color:"#a78bfa", letterSpacing:3, textShadow:"0 0 8px #a78bfa88" }}>
          ⏱ FINISH SPEEDRUN
        </span>
        {info.date_label && (
          <span style={{ position:"relative", fontSize:10, color:"#60a5fa", fontVariantNumeric:"tabular-nums", fontWeight:700 }}>{info.date_label}</span>
        )}
      </div>

      {/* Lignes vitesse décoratives */}
      <div style={{ position:"absolute", top:60, right:-30, width:160, height:160, borderRadius:"50%", background:"radial-gradient(circle,#60a5fa1a 0%,transparent 70%)", pointerEvents:"none" }}/>
      <div style={{ position:"absolute", bottom:-30, left:-30, width:140, height:140, borderRadius:"50%", background:"radial-gradient(circle,#a78bfa15 0%,transparent 70%)", pointerEvents:"none" }}/>

      <div style={{ position:"relative", padding:"14px 16px 12px" }}>
        {/* Avatar + pseudo */}
        <div style={{ display:"flex", gap:10, alignItems:"center", marginBottom:14 }}>
          <FeedAvatar photo={p.joueur_photo} pseudo={p.joueur_pseudo} size={42} onClick={()=>setPage("profil-joueur-"+p.joueur_id)}/>
          <div style={{ flex:1, minWidth:0 }}>
            <div onClick={()=>setPage("profil-joueur-"+p.joueur_id)} style={{ fontWeight:800, fontSize:14, color:"#fff", cursor:"pointer", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
              {p.joueur_pseudo}
            </div>
            <div style={{ fontSize:11, color:"#475569" }}>{tempsDepuis(p.date)}</div>
          </div>
        </div>

        {/* TEMPS MASSIF avec ambiance HUD digital */}
        <div style={{
          position:"relative", overflow:"hidden",
          background:"radial-gradient(ellipse at center, #0a1a3a 0%, #050818 70%, #000308 100%)",
          border:"1px solid #60a5fa66",
          borderRadius:14, padding:"22px 16px",
          marginBottom:12, textAlign:"center",
          boxShadow:"inset 0 0 40px rgba(96,165,250,0.18), 0 0 20px rgba(96,165,250,0.20)",
        }}>
          {/* Scan vertical animé */}
          <div style={{ position:"absolute", left:0, right:0, height:30, background:"linear-gradient(180deg,transparent,#60a5fa22,transparent)", animation:"chronoScan 4s linear infinite", pointerEvents:"none" }}/>
          <div style={{ fontSize:9, fontWeight:800, color:"#60a5faaa", letterSpacing:4, marginBottom:6, textTransform:"uppercase" }}>Temps réalisé</div>
          <div style={{
            fontSize:46, fontWeight:900, lineHeight:1,
            background:"linear-gradient(135deg,#60a5fa,#a78bfa,#60a5fa)",
            WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent",
            fontVariantNumeric:"tabular-nums", letterSpacing:2,
            animation:"chronoPulse 2.4s ease-in-out infinite",
            fontFamily:"Inter, system-ui, sans-serif",
          }}>
            ⏱ {info.temps_label || "—"}
          </div>
        </div>

        {/* Stats compactes — chips horizontales fines */}
        <div style={{ display:"flex", gap:6, marginBottom:8 }}>
          <div style={{ flex:1, background:"#001a14", border:"1px solid #22c55e33", borderRadius:8, padding:"5px 8px", display:"flex", alignItems:"center", gap:5 }}>
            <EmoIcon e="🎯" size={11} color="#22c55e"/>
            <span style={{ fontSize:10, fontWeight:900, color:"#22c55e" }}>5/5</span>
            <span style={{ fontSize:9, color:"#16a34a", marginLeft:"auto", opacity:.7 }}>finishes</span>
          </div>
          <div style={{ flex:1, background: info.erreurs===0?"#001a14":info.erreurs<=2?"#1a1200":"#1a0a0a", border:`1px solid ${errCol}33`, borderRadius:8, padding:"5px 8px", display:"flex", alignItems:"center", gap:5 }}>
            <EmoIcon e={errEmoji} size={11} color={errCol}/>
            <span style={{ fontSize:10, fontWeight:900, color:errCol }}>{info.erreurs}</span>
            <span style={{ fontSize:9, color:errCol, marginLeft:"auto", opacity:.7 }}>err.</span>
          </div>
          <div style={{ flex:1, background:"#0a0814", border:"1px solid #60a5fa44", borderRadius:8, padding:"5px 8px", display:"flex", alignItems:"center", gap:5, boxShadow:"0 0 6px rgba(96,165,250,0.15)" }}>
            <EmoIcon e="💎" size={11} color="#60a5fa"/>
            <span style={{ fontSize:10, fontWeight:900, color:"#60a5fa" }}>+{info.drix}</span>
            <span style={{ fontSize:9, color:"#60a5fa", marginLeft:"auto", opacity:.7 }}>DRIX</span>
          </div>
        </div>

        <LikeButton refId={p.id} joueur={joueur} initialCount={likesMap[p.id]?.count||0} initialMyLike={likesMap[p.id]?.myLike||false}/>
        <CommentSection refId={p.id} joueur={joueur} initialComments={commentsMap[p.id]||[]}/>
      </div>
    </div>
  );
};

// ── Classement complet du jour, sous une carte « Vainqueur du jour » ──────────
// Demande de Thomas (nov. 2026) : voir TOUS ceux qui ont joué ce speedrun ce jour-là, pas
// seulement le vainqueur. Tri et formats : src/classementSpeedrun.js (testé à part).
// ⚠️ Le body impose -webkit-text-fill-color : une couleur ne s'affiche qu'avec WebkitTextFillColor.
const enCouleur = (c) => ({ color: c, WebkitTextFillColor: c });
const ClassementSpeedrunJour = ({ kind, dateLabel, joueur, setPage }) => {
  const [ouvert, setOuvert] = useState(false);
  const [etat, setEtat] = useState("idle");   // idle | charge | ok | erreur
  const [lignes, setLignes] = useState([]);
  const dateJour = dateJourDepuisLabel(dateLabel);
  if (!dateJour) return null;   // vieille carte sans date lisible : pas de classement possible
  const table = kind === "scoreur" ? "chrono_scoreur_scores" : "chrono_finish_scores";
  const charger = async () => {
    setEtat("charge");
    try {
      const rows = await sb(`${table}?date_jour=eq.${dateJour}&select=joueur_id,joueur_pseudo,temps_ms,erreurs,statut&order=temps_ms.asc&limit=500`);
      setLignes(trierClassement(rows));
      setEtat("ok");
    } catch { setEtat("erreur"); }
  };
  const basculer = () => {
    const o = !ouvert;
    setOuvert(o);
    if (o && etat !== "ok" && etat !== "charge") charger();
  };
  const medaille = { 1: "🥇", 2: "🥈", 3: "🥉" };
  const nbTermines = lignes.filter((l) => l.termine).length;
  return (
    <div style={{ marginBottom:10 }}>
      <button onClick={basculer} aria-expanded={ouvert}
        style={{ width:"100%", display:"flex", alignItems:"center", justifyContent:"center", gap:8, padding:"10px 12px", borderRadius:12, cursor:"pointer", touchAction:"manipulation",
          background: ouvert ? "#fbbf241f" : "#1a1200", border:`1px solid ${ouvert ? "#fbbf24aa" : "#fbbf2455"}`, fontWeight:800, fontSize:13, ...enCouleur("#fbbf24") }}>
        <EmoIcon e="🏆" size={14} color="#fbbf24"/>
        {ouvert ? "Masquer le classement" : "Classement complet du jour"}
        <span style={{ display:"inline-block", transition:"transform .2s", transform: ouvert ? "rotate(180deg)" : "none" }}>▾</span>
      </button>
      {ouvert && (
        <div style={{ marginTop:8, background:"#0f0800", border:"1px solid #fbbf2433", borderRadius:12, padding:"8px 10px" }}>
          {etat === "charge" && <div style={{ textAlign:"center", padding:"12px 0", fontSize:12, ...enCouleur("#a16207") }}>Chargement du classement…</div>}
          {etat === "erreur" && (
            <div style={{ textAlign:"center", padding:"12px 0", fontSize:12, ...enCouleur("#f87171") }}>
              Classement indisponible pour l'instant.{" "}
              <button onClick={charger} style={{ background:"none", border:"none", textDecoration:"underline", cursor:"pointer", fontSize:12, ...enCouleur("#fbbf24") }}>Réessayer</button>
            </div>
          )}
          {etat === "ok" && lignes.length === 0 && <div style={{ textAlign:"center", padding:"12px 0", fontSize:12, ...enCouleur("#a16207") }}>Aucun résultat trouvé pour ce jour.</div>}
          {etat === "ok" && lignes.map((l, i) => {
            const moi = joueur?.id && l.joueur_id === joueur.id;
            return (
              <div key={`${l.joueur_id || l.joueur_pseudo}-${i}`} style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 6px", borderRadius:8,
                  borderBottom: i < lignes.length - 1 ? "1px solid #fbbf2414" : "none",
                  background: moi ? "#fbbf2418" : "transparent", opacity: l.termine ? 1 : 0.55 }}>
                <div style={{ width:28, textAlign:"center", flexShrink:0, fontWeight:900, fontSize: l.rang && l.rang <= 3 ? 17 : 13,
                    ...enCouleur(l.rang === 1 ? "#fbbf24" : l.rang ? "#e2e8f0" : "#64748b") }}>
                  {l.rang ? (medaille[l.rang] || `${l.rang}.`) : "—"}
                </div>
                <div onClick={() => l.joueur_id && setPage("profil-joueur-" + l.joueur_id)}
                  style={{ flex:1, minWidth:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", cursor: l.joueur_id ? "pointer" : "default",
                    fontWeight: l.rang === 1 || moi ? 900 : 700, fontSize:13.5, ...enCouleur(l.rang === 1 ? "#fde047" : "#f1f5f9") }}>
                  {l.joueur_pseudo || "Joueur"}{moi && <span style={{ fontSize:10.5, fontWeight:800, marginLeft:6, ...enCouleur("#fbbf24") }}>toi</span>}
                </div>
                {l.termine ? (
                  <>
                    <span style={{ fontSize:10.5, fontWeight:700, flexShrink:0, ...enCouleur((l.erreurs || 0) === 0 ? "#22c55e" : (l.erreurs || 0) <= 2 ? "#f59e0b" : "#ef4444") }}>
                      {l.erreurs || 0} err.
                    </span>
                    <span style={{ fontSize:14, fontWeight:900, fontVariantNumeric:"tabular-nums", minWidth:62, textAlign:"right", flexShrink:0, ...enCouleur(l.rang === 1 ? "#fbbf24" : "#f1f5f9") }}>
                      {fmtTempsSpeedrun(l.temps_ms)}
                    </span>
                  </>
                ) : (
                  <span style={{ fontSize:11, fontWeight:700, fontStyle:"italic", flexShrink:0, ...enCouleur("#64748b") }}>abandon</span>
                )}
              </div>
            );
          })}
          {etat === "ok" && lignes.length > 0 && (
            <div style={{ textAlign:"center", fontSize:10.5, marginTop:6, ...enCouleur("#a16207") }}>
              {lignes.length} joueur{lignes.length > 1 ? "s" : ""} {lignes.length > 1 ? "ont" : "a"} participé
              {nbTermines < lignes.length ? ` · ${nbTermines} à l'arrivée` : ""}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ── ChronoVainqueurPost — Carte CHAMPION or/gold (vainqueur du jour) ──────────
const ChronoVainqueurPost = ({ p, info, joueur, likesMap, commentsMap, tempsDepuis, setPage, FeedAvatar, LikeButton, CommentSection }) => {
  const jeu = info?.kind === "scoreur" ? "Scoreur Speedrun" : "Finish Speedrun";
  const jeuEmoji = info?.kind === "scoreur" ? "🔢" : "⏱";
  return (
    <div key={`post-${p.id}`} style={{
      position:"relative", overflow:"hidden",
      border: "2px solid #fbbf2466",
      background: "linear-gradient(165deg,#1a0f00 0%,#0f0500 40%,#1a0e00 80%,#0a0500 100%)",
      borderRadius:20, marginBottom:14,
      boxShadow: "0 4px 32px rgba(251,191,36,0.30), 0 0 60px rgba(245,158,11,0.12), inset 0 1px 0 rgba(251,191,36,0.18)",
      animation:"finHeroIn .7s cubic-bezier(.34,1.56,.64,1) both",
    }}>
      <style>{`
        @keyframes vainqGlow   { 0%,100%{box-shadow:inset 0 0 60px rgba(251,191,36,0.15), 0 0 30px rgba(251,191,36,0.25)} 50%{box-shadow:inset 0 0 80px rgba(251,191,36,0.28), 0 0 50px rgba(251,191,36,0.45)} }
        @keyframes vainqPulse  { 0%,100%{text-shadow:0 0 30px #fbbf24cc,0 0 60px #f9731699} 50%{text-shadow:0 0 50px #fbbf24,0 0 90px #f97316cc} }
        @keyframes vainqShine  { 0%{transform:translateX(-120%) skewX(-22deg)} 60%,100%{transform:translateX(320%) skewX(-22deg)} }
        @keyframes vainqCrown  { 0%,100%{transform:translateY(0) rotate(-3deg)} 50%{transform:translateY(-2px) rotate(3deg)} }
      `}</style>

      {/* HEADER BANNIÈRE MASSIVE */}
      <div style={{
        position:"relative", overflow:"hidden",
        background:"linear-gradient(90deg,#78350f 0%,#a16207 25%,#fbbf24 50%,#a16207 75%,#78350f 100%)",
        backgroundSize:"200% 100%",
        animation:"feedGlow 4s ease infinite",
        padding:"10px 16px",
        textAlign:"center",
        borderBottom:"2px solid #fbbf2477",
        boxShadow:"0 4px 16px rgba(251,191,36,0.35)",
      }}>
        {/* Effet shine */}
        <div style={{ position:"absolute",top:0,left:0,bottom:0,width:120, background:"linear-gradient(90deg,transparent,#fffacc99,transparent)", animation:"vainqShine 4s ease-in-out infinite", pointerEvents:"none" }}/>
        <div style={{ position:"relative", fontSize:13, fontWeight:900, color:"#3b1f00", letterSpacing:4, textShadow:"0 1px 2px rgba(255,255,255,0.35), 0 -1px 1px rgba(0,0,0,0.5)" }}>
          <EmoIcon e="👑" size={12} color="#3b1f00" fill="#3b1f00" style={{verticalAlign:"-1px",marginRight:6}}/>VAINQUEUR DU JOUR <EmoIcon e="👑" size={12} color="#3b1f00" fill="#3b1f00" style={{verticalAlign:"-1px",marginLeft:6}}/>
        </div>
        <div style={{ position:"relative", fontSize:10, fontWeight:800, color:"#3b1f00cc", letterSpacing:2, marginTop:1 }}>
          <EmoIcon e={jeuEmoji} size={10} style={{verticalAlign:"-1px",marginRight:4}}/>{jeu.toUpperCase()}
        </div>
      </div>

      {/* #1 GÉANT SEMI-TRANSPARENT EN ARRIÈRE-PLAN */}
      <div aria-hidden style={{
        position:"absolute", top:50, right:-20,
        fontSize:200, fontWeight:900, color:"#fbbf24",
        opacity:.06, lineHeight:1, fontFamily:"Inter, system-ui",
        pointerEvents:"none", userSelect:"none",
        textShadow:"0 0 40px #fbbf24",
      }}>
        #1
      </div>

      {/* Halo lumineux et particules */}
      <div style={{ position:"absolute", top:30, left:"50%", transform:"translateX(-50%)", width:280, height:280, borderRadius:"50%", background:"radial-gradient(circle,#fbbf2425 0%,#f9731611 40%,transparent 70%)", pointerEvents:"none", animation:"vainqGlow 3s ease-in-out infinite" }}/>

      <div style={{ position:"relative", padding:"18px 16px 14px" }}>
        {/* Avatar + pseudo couronné */}
        <div style={{ display:"flex", gap:10, alignItems:"center", marginBottom:14 }}>
          <div style={{ position:"relative", flexShrink:0 }}>
            <FeedAvatar photo={p.joueur_photo} pseudo={p.joueur_pseudo} size={50} onClick={()=>setPage("profil-joueur-"+p.joueur_id)}/>
            {/* Couronne flottante */}
            <div style={{ position:"absolute", top:-14, left:"50%", transform:"translateX(-50%)", fontSize:22, animation:"vainqCrown 2s ease-in-out infinite", filter:"drop-shadow(0 0 8px #fbbf24cc)", pointerEvents:"none",display:"flex",justifyContent:"center" }}><EmoIcon e="👑" size={22} color="#fbbf24" fill="#fbbf24"/></div>
          </div>
          <div style={{ flex:1, minWidth:0 }}>
            <div onClick={()=>setPage("profil-joueur-"+p.joueur_id)} style={{ fontWeight:900, fontSize:16, cursor:"pointer", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
              background:"linear-gradient(135deg,#fde047,#fbbf24,#f97316)", WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent",
              textShadow:"0 0 20px rgba(251,191,36,0.4)",
            }}>
              {p.joueur_pseudo}
            </div>
            <div style={{ fontSize:11, color:"#fbbf24aa", display:"flex", alignItems:"center", gap:6 }}>
              {tempsDepuis(p.date)}
              {info.date_label && <span style={{ color:"#a16207" }}>· {info.date_label}</span>}
            </div>
          </div>
        </div>

        {/* CHRONO SPECTACULAIRE */}
        <div style={{
          position:"relative", overflow:"hidden",
          background:"radial-gradient(ellipse at center,#3b1f00 0%,#1a0e00 60%,#0a0500 100%)",
          border:"2px solid #fbbf24aa",
          borderRadius:16, padding:"24px 16px",
          marginBottom:10, textAlign:"center",
          boxShadow:"inset 0 0 60px rgba(251,191,36,0.20), 0 0 30px rgba(251,191,36,0.35)",
        }}>
          {/* Shine balayage */}
          <div style={{ position:"absolute", top:0, left:0, bottom:0, width:100, background:"linear-gradient(90deg,transparent,#fffacc44,transparent)", animation:"vainqShine 3.5s ease-in-out infinite", pointerEvents:"none" }}/>
          <div style={{ fontSize:10, fontWeight:900, color:"#fbbf24", letterSpacing:5, marginBottom:8, textTransform:"uppercase" }}><EmoText s="🏆 Temps Champion" size={11} gap={4}/></div>
          <div style={{
            fontSize:54, fontWeight:900, lineHeight:1,
            background:"linear-gradient(135deg,#fde047 0%,#fbbf24 40%,#f97316 100%)",
            WebkitBackgroundClip:"text", WebkitTextFillColor:"transparent",
            fontVariantNumeric:"tabular-nums", letterSpacing:2,
            animation:"vainqPulse 2.4s ease-in-out infinite",
          }}>
            ⏱ {info.temps_label || "—"}
          </div>
        </div>

        {/* Message de domination */}
        <div style={{ background:"linear-gradient(135deg,#1a1200,#0a0500)", border:"1px solid #fbbf2466", borderRadius:12, padding:"10px 14px", marginBottom:10, display:"flex", alignItems:"center", gap:10 }}>
          <EmoIcon e="🔥" size={22} color="#fbbf24"/>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:13, fontWeight:900, color:"#fbbf24" }}>Meilleur temps du jour</div>
            <div style={{ fontSize:11, color:"#a16207",display:"flex",alignItems:"center",gap:4 }}>Personne n'a fait mieux !<EmoIcon e="🏆" size={11}/></div>
          </div>
          <div style={{ background:"linear-gradient(135deg,#fbbf24,#f97316)", color:"#3b1f00", padding:"4px 10px", borderRadius:8, fontSize:11, fontWeight:900, letterSpacing:.5, boxShadow:"0 2px 8px rgba(251,191,36,0.4)", whiteSpace:"nowrap" }}>
            +{info.drix} DRIX
          </div>
        </div>

        {/* Tous ceux qui ont joué ce speedrun ce jour-là */}
        <ClassementSpeedrunJour kind={info?.kind === "scoreur" ? "scoreur" : "finish"} dateLabel={info.date_label} joueur={joueur} setPage={setPage}/>

        <LikeButton refId={p.id} joueur={joueur} initialCount={likesMap[p.id]?.count||0} initialMyLike={likesMap[p.id]?.myLike||false}/>
        <CommentSection refId={p.id} joueur={joueur} initialComments={commentsMap[p.id]||[]}/>
      </div>
    </div>
  );
};

// ── PartiePost — une partie partagée depuis l'écran de fin (partie libre, Cricket libre,
// Capital, Double Down, Touché-Coulé, Horloge Double). Format : src/partageComptoir.jsx.
// Les noms viennent de ce qu'on a tapé dans le jeu (invités compris) : aucun n'est cliquable,
// seul l'auteur de la carte l'est.
const THEMES_PARTIE = {
  "x01":            { emoji:"🎯", titre:"Partie libre", c:"#f97316", c2:"#ea580c", fond:"#1a0d00" },
  "cricket":        { emoji:"🎯", titre:"Cricket",      c:"#22c55e", c2:"#15803d", fond:"#03140a" },
  "capital":        { emoji:"💰", titre:"Le Capital",   c:"#fbbf24", c2:"#b45309", fond:"#1a1200" },
  "double-down":    { emoji:"🎲", titre:"Double Down",  c:"#a78bfa", c2:"#7c3aed", fond:"#0f0a1f" },
  "touche-coule":   { emoji:"🚢", titre:"Touché-Coulé", c:"#60a5fa", c2:"#1d4ed8", fond:"#030c1f" },
  "horloge-double": { emoji:"⏰", titre:"Horloge Double", c:"#2dd4bf", c2:"#0f766e", fond:"#021614" },
};
const coupe = (v, n) => String(v ?? "").slice(0, n);
const PartiePost = ({ p, d, joueur, likesMap, commentsMap, tempsDepuis, setPage }) => {
  const [openStats, setOpenStats] = useState(false);
  const th = THEMES_PARTIE[d.jeu] || THEMES_PARTIE["x01"];
  const classement = (Array.isArray(d.classement) ? d.classement : []).slice(0, 8)
    .map((c) => ({ nom: coupe(c?.nom, 40) || "Joueur", score: coupe(c?.score, 14), unite: coupe(c?.unite, 14), detail: coupe(c?.detail, 50), gagnant: !!c?.gagnant }));
  const faits = (Array.isArray(d.faits) ? d.faits : []).slice(0, 4).map((f) => ({ label: coupe(f?.label, 24), valeur: coupe(f?.valeur, 32) }));
  const solo = classement.length === 1;
  const nbGagnants = classement.filter((c) => c.gagnant).length;
  const tete = classement[0];
  const autres = classement.slice(1);
  const titreBande = d.jeu === "x01" ? `${th.titre} · ${coupe(d.titre, 12) || "501"}` : (coupe(d.titre, 24) || th.titre);
  // Manches propres + noms complets (non coupés) pour que « Manche par manche » retrouve les joueurs.
  const manchesOk = Array.isArray(d.manches) ? d.manches.filter((m) => m && typeof m === "object") : [];
  const nomComplet = (i) => String(d.classement?.[i]?.nom ?? "") || "Joueur";
  const avecStats = d.jeu === "x01" && classement.length === 2 && manchesOk.length > 0;
  const enC = (c) => ({ color: c, WebkitTextFillColor: c });   // le body impose -webkit-text-fill-color
  return (
    <div style={{ position:"relative", overflow:"hidden", borderRadius:18, marginBottom:12, border:`1px solid ${th.c}55`,
        background:`linear-gradient(160deg, ${th.fond} 0%, #0b0b10 60%)`, boxShadow:`0 4px 24px ${th.c}22`, animation:"feedIn .3s ease-out both" }}>
      {/* Bande du jeu */}
      <div style={{ background:`linear-gradient(90deg, ${th.c2}, ${th.c})`, padding:"7px 14px", display:"flex", alignItems:"center", justifyContent:"space-between", gap:8 }}>
        <span style={{ fontSize:11.5, fontWeight:900, letterSpacing:2, textTransform:"uppercase", display:"inline-flex", alignItems:"center", gap:6, ...enC("#0b0b10") }}>
          <EmoIcon e={th.emoji} size={13} color="#0b0b10"/>{titreBande}
        </span>
        {d.details && <span style={{ fontSize:10.5, fontWeight:700, textAlign:"right", ...enC("#0b0b10cc") }}>{coupe(d.details, 60)}</span>}
      </div>

      <div style={{ padding:"12px 14px 12px" }}>
        {/* Qui a partagé */}
        <div style={{ display:"flex", gap:10, alignItems:"center", marginBottom:12 }}>
          <FeedAvatar photo={p.joueur_photo} pseudo={p.joueur_pseudo} size={38} onClick={()=>setPage("profil-joueur-"+p.joueur_id)}/>
          <div style={{ flex:1, minWidth:0 }}>
            <div onClick={()=>setPage("profil-joueur-"+p.joueur_id)} style={{ fontWeight:800, fontSize:14, cursor:"pointer", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", ...enC("#f1f5f9") }}>{p.joueur_pseudo}</div>
            <div style={{ fontSize:11, ...enC("#64748b") }}>a partagé sa partie · {tempsDepuis(p.date)}</div>
          </div>
        </div>

        {/* Le gagnant (ou le score en solo) */}
        {tete && (
          <div style={{ borderRadius:14, padding:"14px 14px", marginBottom: autres.length ? 8 : 10, textAlign:"center",
              background:`radial-gradient(ellipse at center, ${th.c}26 0%, #0b0b10 75%)`, border:`1px solid ${th.c}66` }}>
            <div style={{ fontSize:10, fontWeight:900, letterSpacing:3, textTransform:"uppercase", marginBottom:4, display:"inline-flex", alignItems:"center", gap:5, ...enC(th.c) }}>
              {!solo && nbGagnants === 1 && <EmoIcon e="👑" size={12} color={th.c} fill={th.c}/>}
              {solo ? "Score" : nbGagnants > 1 ? "Égalité" : "Vainqueur"}
            </div>
            <div style={{ fontSize:20, fontWeight:900, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", ...enC("#f1f5f9") }}>{tete.nom}</div>
            {tete.score !== "" && (
              <div style={{ marginTop:2, fontVariantNumeric:"tabular-nums" }}>
                <span style={{ fontSize:34, fontWeight:900, lineHeight:1.1, ...enC(th.c) }}>{tete.score}</span>
                {tete.unite && <span style={{ fontSize:13, fontWeight:800, marginLeft:5, ...enC(th.c) }}>{tete.unite}</span>}
              </div>
            )}
            {tete.detail && <div style={{ fontSize:11.5, marginTop:3, ...enC("#94a3b8") }}>{tete.detail}</div>}
          </div>
        )}

        {/* Les autres joueurs */}
        {autres.length > 0 && (
          <div style={{ background:"#0f0f17", border:"1px solid #ffffff10", borderRadius:12, padding:"4px 10px", marginBottom:10 }}>
            {autres.map((c, i) => (
              <div key={i} style={{ display:"flex", alignItems:"center", gap:10, padding:"7px 0", borderBottom: i < autres.length - 1 ? "1px solid #ffffff0d" : "none" }}>
                <div style={{ width:22, textAlign:"center", fontWeight:900, fontSize:12.5, flexShrink:0, ...enC(c.gagnant ? th.c : "#64748b") }}>{c.gagnant ? "=" : `${i + 2}.`}</div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontWeight:700, fontSize:13.5, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", ...enC("#e2e8f0") }}>{c.nom}</div>
                  {c.detail && <div style={{ fontSize:10.5, ...enC("#64748b") }}>{c.detail}</div>}
                </div>
                {c.score !== "" && (
                  <div style={{ fontSize:15, fontWeight:900, fontVariantNumeric:"tabular-nums", flexShrink:0, ...enC("#f1f5f9") }}>
                    {c.score}{c.unite && <span style={{ fontSize:10.5, fontWeight:700, marginLeft:3, ...enC("#94a3b8") }}>{c.unite}</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Chiffres marquants */}
        {faits.length > 0 && (
          <div style={{ display:"grid", gridTemplateColumns:`repeat(${Math.min(faits.length, 2)}, 1fr)`, gap:6, marginBottom:10 }}>
            {faits.map((f, i) => (
              <div key={i} style={{ background:"#0f0f17", border:`1px solid ${th.c}33`, borderRadius:10, padding:"7px 10px" }}>
                <div style={{ fontSize:9.5, fontWeight:800, letterSpacing:1, textTransform:"uppercase", ...enC("#64748b") }}>{f.label}</div>
                <div style={{ fontSize:15, fontWeight:900, fontVariantNumeric:"tabular-nums", ...enC("#f1f5f9") }}>{f.valeur}</div>
              </div>
            ))}
          </div>
        )}

        {/* 501 à deux : la même fiche « Plus de stats » que les cartes de match */}
        {avecStats && (
          <>
            <button onClick={()=>setOpenStats(o => !o)}
              style={{ width:"100%", display:"flex", alignItems:"center", justifyContent:"center", gap:6, padding:"9px", borderRadius:10, cursor:"pointer", touchAction:"manipulation",
                fontWeight:800, fontSize:12.5, background: openStats ? `${th.c}1c` : "#ffffff08", border:`1px solid ${openStats ? th.c + "88" : "#ffffff14"}`, ...enC(openStats ? th.c : "#94a3b8") }}>
              <EmoIcon e="📊" size={13}/>{openStats ? "Masquer les stats" : "Plus de stats"}
            </button>
            {openStats && <PanneauStatsMatch manches={manchesOk} stats={Array.isArray(d.stats) ? d.stats : null} nomA={nomComplet(0)} nomB={nomComplet(1)}/>}
            <div style={{ height:10 }}/>
          </>
        )}

        <LikeButton refId={p.id} joueur={joueur} initialCount={likesMap[p.id]?.count||0} initialMyLike={likesMap[p.id]?.myLike||false}/>
        <CommentSection refId={p.id} joueur={joueur} initialComments={commentsMap[p.id]||[]}/>
      </div>
    </div>
  );
};

const DuelPost =({ p, d, C, cardBase, joueur, likesMap, commentsMap, tempsDepuis, setPage }) => {
  const [openManches, setOpenManches] = useState(false);
  const [openDrix, setOpenDrix]       = useState(false);
  const [openStats, setOpenStats]     = useState(false);
  // Pour un duel bot, l'auteur du post (humain) n'est pas forcément le gagnant : on prend les
  // photos stockées dans le post (celle du bot peut être null → avatar par défaut), pas celle de l'auteur.
  const [winnerPhoto, setWinnerPhoto] = useState(d.bot ? (d.winner?.photo || null) : (p.joueur_photo || null));
  const [loserPhoto, setLoserPhoto]   = useState(d.bot ? (d.loser?.photo || null) : null);
  const w = d.winner; const l = d.loser;
  const isRivalite = !!d.isRivalite;
  const isAmical   = !!d.isAmical;
  const isEnLigne  = !!d.isEnLigne; // partie amicale jouée À DISTANCE (2 téléphones)
  const isBot      = !!d.bot; // match contre un bot (le « fantôme » d'un ami) — pas de DRIX

  // Fetch photos ET ids des 2 joueurs (gagnant + perdant) en une seule requête.
  // L'id du perdant n'est pas stocké dans le post (`d.loser` ne porte que le nom) : on le résout ici
  // par pseudo, ce qui marche aussi pour les cartes déjà publiées. Sans lui, seul le vainqueur était
  // cliquable et on ne pouvait pas ouvrir le profil de son adversaire depuis le Comptoir.
  const [loserId, setLoserId] = useState(null);
  const [winnerId, setWinnerId] = useState(null);
  useEffect(() => {
    if (!w?.nom || !l?.nom) return;
    sb(`joueurs?pseudo=in.("${encodeURIComponent(w.nom)}","${encodeURIComponent(l.nom)}")&select=id,pseudo,photo`)
      .then(r => {
        const arr = r || [];
        const wj = arr.find(x => x.pseudo === w.nom);
        const lj = arr.find(x => x.pseudo === l.nom);
        if (wj?.photo) setWinnerPhoto(wj.photo);
        if (lj?.photo) setLoserPhoto(lj.photo);
        if (wj?.id) setWinnerId(wj.id);
        if (lj?.id) setLoserId(lj.id);
      })
      .catch(()=>{});
  }, [w?.nom, l?.nom]);
  // Un bot n'a pas de profil : on ne rend cliquable que les vrais joueurs retrouvés en base.
  const ouvrirProfil = (id) => { if (id) setPage("profil-joueur-" + id); };
  const idGagnant = isBot && d.botNom === w?.nom ? null : (winnerId || p.joueur_id || null);
  const idPerdant = isBot && d.botNom === l?.nom ? null : loserId;
  const scoreW = w?.nbManches ?? (() => { const m = d.headline?.match(/(\d+)-(\d+)/); return m ? parseInt(m[1]) : null; })();
  const scoreL = l?.nbManches ?? (() => { const m = d.headline?.match(/(\d+)-(\d+)/); return m ? parseInt(m[2]) : null; })();
  const totalManches = (scoreW||0) + (scoreL||0);

  // Détecte le mode : champ explicite si présent, sinon regex sur headline
  const isCricket = (d.mode && /cricket/i.test(d.mode)) || /cricket/i.test(d.headline||"");
  const modeMatch = d.headline?.match(/(\d{3})/);
  const modeLabel = d.mode || (modeMatch ? modeMatch[1] : null);
  const boLabel = !isCricket && scoreW != null ? `BO${(scoreW * 2) - 1}` : null;

  // Highlights auto à partir des manches
  const manches = d.manches || [];
  const bestFinish = manches.reduce((m, x) => Math.max(m, parseInt(x.winner_finish) || 0), 0);
  const bestVolee = manches.reduce((m, x) => Math.max(m, (parseInt(x.winner_180) || parseInt(x.loser_180)) ? 180 : 0, x.winner_volee || 0), 0);
  // TOUS les 180 du match : ceux du gagnant de chaque manche ET ceux du perdant, plusieurs
  // dans une même manche comptant chacun. (Avant : le nombre de manches où le GAGNANT avait
  // fait au moins un 180 → « 1×180 » pour un bot qui en avait fait 2, dont un en perdant.)
  const all180 = manches.reduce((s, m) => s + (parseInt(m.winner_180) || 0) + (parseInt(m.loser_180) || 0), 0);

  // Phrase IA dynamique
  const analyseIA = (() => {
    const ecart = (scoreW || 0) - (scoreL || 0);
    const winNom = w.nom;
    const loseNom = l.nom;
    if (ecart >= 3 && bestFinish >= 100) return { emoji:"🔥", text:`${winNom} a dominé avec un finish de classe à ${bestFinish}.` };
    if (ecart >= 3) return { emoji:"⚡", text:`${winNom} n'a laissé aucune chance à ${loseNom}.` };
    if (ecart === 1 && (scoreW || 0) >= 3) return { emoji:"⚔️", text:`Match serré, tout s'est joué dans la dernière manche.` };
    if (bestFinish >= 100) return { emoji:"🎯", text:`Finish à ${bestFinish} — du grand art.` };
    if (all180 > 0) return { emoji:"💥", text:`${all180}×180 dans ce match — explosif.` };
    if (ecart === 0 && (scoreW || 0) > 0) return { emoji:"⚖️", text:`Duel équilibré du début à la fin.` };
    return { emoji:"🏆", text:`Belle victoire de ${winNom}. La revanche attend.` };
  })();

  // Thème : violet pour rivalité, bleu pour amical, orange pour ranked
  const themeMain   = isRivalite ? "#a78bfa" : isAmical ? "#60a5fa" : "#f97316";
  const themeSecond = isRivalite ? "#7c3aed" : isAmical ? "#3b82f6" : "#ea580c";
  const winColor    = "#22c55e";
  const loseColor   = "#ef4444";
  const headerLabel = isBot ? "🤖 DUEL BOT" : isEnLigne ? "🌐 PARTIE EN LIGNE" : isRivalite ? "⚔ RIVALITÉ HEBDO" : isAmical ? "🤝 PARTIE AMICALE" : "⚔ DUEL";

  return (
    <div key={`post-${p.id}`} style={{
      position:"relative", overflow:"hidden",
      border: `1px solid ${isRivalite ? "#a78bfa88" : isAmical ? "#60a5fa66" : "#f9731677"}`,
      background: isRivalite
        ? "linear-gradient(165deg,#15001f 0%,#0a0014 50%,#10051a 100%)"
        : isAmical
        ? "linear-gradient(165deg,#0a1428 0%,#050b1a 50%,#080d18 100%)"
        : "linear-gradient(165deg,#1f1100 0%,#100600 50%,#0d0700 100%)",
      borderRadius:20, marginBottom:16,
      boxShadow: isRivalite
        ? "0 8px 40px rgba(168,85,247,0.28), 0 0 60px rgba(168,85,247,0.10), inset 0 1px 0 rgba(168,85,247,0.18)"
        : isAmical
        ? "0 8px 32px rgba(96,165,250,0.20), 0 0 50px rgba(96,165,250,0.08), inset 0 1px 0 rgba(96,165,250,0.15)"
        : "0 8px 40px rgba(249,115,22,0.25), 0 0 60px rgba(249,115,22,0.10), inset 0 1px 0 rgba(249,115,22,0.18)",
      animation:"feedIn .3s ease-out both",
    }}>
      <style>{`
        @keyframes duelScoreReveal { 0%{transform:scale(.4);opacity:0} 60%{transform:scale(1.15)} 100%{transform:scale(1);opacity:1} }
        @keyframes duelSwordPulse  { 0%,100%{transform:rotate(-6deg) scale(1)} 50%{transform:rotate(6deg) scale(1.12)} }
        @keyframes duelWinGlow     { 0%,100%{text-shadow:0 0 24px #22c55e88, 0 0 48px #22c55e44} 50%{text-shadow:0 0 36px #22c55ecc, 0 0 80px #22c55e77} }
        @keyframes duelShine       { 0%{transform:translateX(-120%) skewX(-20deg)} 60%,100%{transform:translateX(320%) skewX(-20deg)} }
      `}</style>

      {/* HEADER BANDE compacte avec type de match */}
      <div style={{
        position:"relative", overflow:"hidden",
        background: isRivalite
          ? "linear-gradient(90deg,#1a0030,#3b0764,#1a0030)"
          : isAmical
          ? "linear-gradient(90deg,#0a1428,#1e3a8a,#0a1428)"
          : "linear-gradient(90deg,#1a0a00,#451a03,#1a0a00)",
        borderBottom: `1px solid ${themeMain}55`,
        padding:"6px 14px",
        display:"flex", alignItems:"center", justifyContent:"space-between", gap:8,
      }}>
        <div style={{ position:"absolute",top:0,left:0,right:0,height:1, background:`linear-gradient(90deg,transparent,${themeMain}cc,transparent)`, animation:"feedShine 4s linear infinite" }}/>
        <div style={{ position:"relative", display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
          <span style={{ fontSize:11, fontWeight:900, color:themeMain, letterSpacing:2, textShadow:`0 0 8px ${themeMain}88` }}>
            <EmoText s={headerLabel} size={11} gap={4}/>
          </span>
          {modeLabel && (
            <span style={{
              fontSize:10, fontWeight:800,
              color: isCricket ? "#22c55e" : "#fbbf24",
              background: isCricket ? "#14532d33" : "#fbbf2418",
              border: `1px solid ${isCricket ? "#22c55e66" : "#fbbf2444"}`,
              borderRadius:6, padding:"2px 7px", letterSpacing:.5,
              boxShadow: isCricket ? "0 0 8px #22c55e33" : "none",
            }}>
              {isCricket ? <EmoText s="🏏 CRICKET" size={10} gap={3}/> : <EmoText s={`🎯 ${modeLabel}`} size={10} gap={3}/>}
            </span>
          )}
          {boLabel && (
            <span style={{ fontSize:10, fontWeight:800, color:"#94a3b8", background:"#ffffff08", border:"1px solid #ffffff15", borderRadius:6, padding:"2px 7px" }}>
              {boLabel}
            </span>
          )}
        </div>
        <span style={{ position:"relative", fontSize:10, color:"#64748b", fontWeight:700, whiteSpace:"nowrap" }}>
          {tempsDepuis(p.date)}
        </span>
      </div>

      {/* Halos lumineux décoratifs */}
      <div style={{ position:"absolute", top:50, left:-30, width:140, height:140, borderRadius:"50%", background:`radial-gradient(circle,${winColor}18 0%,transparent 70%)`, pointerEvents:"none" }}/>
      <div style={{ position:"absolute", top:50, right:-30, width:140, height:140, borderRadius:"50%", background:`radial-gradient(circle,${loseColor}18 0%,transparent 70%)`, pointerEvents:"none" }}/>

      <div style={{ position:"relative", padding:"16px 14px 12px" }}>
        {/* SCORE MASSIF — élément central */}
        <div style={{
          position:"relative", overflow:"hidden",
          background:`radial-gradient(ellipse at center, ${themeMain}10 0%, #0a0500 50%, #000 100%)`,
          border:`1px solid ${themeMain}66`,
          borderRadius:18, padding:"24px 12px 22px",
          marginBottom:14,
          boxShadow:`inset 0 0 50px ${themeMain}20, 0 4px 18px ${themeMain}15`,
        }}>
          {/* Halo VERT à gauche (côté gagnant) */}
          <div style={{ position:"absolute", top:"50%", left:-60, transform:"translateY(-50%)", width:180, height:180, borderRadius:"50%", background:`radial-gradient(circle, ${winColor}28 0%, ${winColor}10 30%, transparent 70%)`, pointerEvents:"none" }}/>
          {/* Halo ROUGE à droite (côté perdant) */}
          <div style={{ position:"absolute", top:"50%", right:-60, transform:"translateY(-50%)", width:180, height:180, borderRadius:"50%", background:`radial-gradient(circle, ${loseColor}22 0%, ${loseColor}0a 30%, transparent 70%)`, pointerEvents:"none" }}/>

          {/* Shine balayage */}
          <div style={{ position:"absolute", top:0, left:0, bottom:0, width:100, background:"linear-gradient(90deg,transparent,#ffffff14,transparent)", animation:"duelShine 5s ease-in-out infinite", pointerEvents:"none" }}/>

          <div style={{ position:"relative", display:"flex", alignItems:"center", gap:8 }}>
            {/* WINNER */}
            <div style={{ flex:1, textAlign:"center", minWidth:0, animation:"duelScoreReveal .6s cubic-bezier(.34,1.56,.64,1) both" }}>
              {/* Avatar */}
              <div style={{ display:"flex", justifyContent:"center", marginBottom:8 }}>
                <FeedAvatar photo={winnerPhoto} pseudo={w.nom} size={42} onClick={idGagnant?()=>ouvrirProfil(idGagnant):undefined}/>
              </div>
              <div title={w.nom} onClick={idGagnant?()=>ouvrirProfil(idGagnant):undefined} style={{ fontWeight:900, fontSize:12, color:winColor, marginBottom:2, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", textShadow:`0 0 10px ${winColor}66`, cursor:idGagnant?"pointer":"default" }}>
                {w.nom}
              </div>
              {isBot && d.botNom===w.nom && <div style={{ display:"inline-block", fontSize:8.5, fontWeight:800, color:"#c4b5fd", background:"#a78bfa1f", border:"1px solid #a78bfa44", borderRadius:5, padding:"0 5px", letterSpacing:.5, marginBottom:2 }}>🤖 BOT</div>}
              <div style={{
                fontSize:72, fontWeight:900, lineHeight:.9, color:winColor,
                fontVariantNumeric:"tabular-nums",
                animation:"duelWinGlow 2.4s ease-in-out infinite",
              }}>
                {scoreW ?? "?"}
              </div>
              <div style={{ display:"inline-flex", alignItems:"center", gap:5, background:`linear-gradient(135deg,${winColor}33,${winColor}15)`, border:`1px solid ${winColor}aa`, borderRadius:20, padding:"4px 12px", fontSize:10, fontWeight:900, color:winColor, marginTop:8, letterSpacing:1, boxShadow:`0 0 16px ${winColor}55, inset 0 1px 0 ${winColor}44` }}>
                <Trophy size={11} color={winColor}/> VICTOIRE
              </div>
            </div>

            {/* ⚔ central — anneau orange glow comme inspiration */}
            <div style={{ flexShrink:0, textAlign:"center", padding:"0 4px", animation:"duelScoreReveal .6s .15s cubic-bezier(.34,1.56,.64,1) both" }}>
              <div style={{ position:"relative", width:46, height:46, margin:"0 auto 5px" }}>
                {/* Anneau extérieur lumineux */}
                <div style={{ position:"absolute", inset:-3, borderRadius:"50%", border:`2px solid ${themeMain}`, boxShadow:`0 0 18px ${themeMain}, 0 0 32px ${themeMain}66, inset 0 0 12px ${themeMain}55`, animation:"duelSwordPulse 1.6s ease-in-out infinite" }}/>
                {/* Centre avec épées */}
                <div style={{
                  position:"absolute", inset:0, borderRadius:"50%",
                  background:`radial-gradient(circle,${themeMain} 0%,${themeSecond} 100%)`,
                  display:"flex", alignItems:"center", justifyContent:"center",
                  boxShadow:"inset 0 2px 4px rgba(255,255,255,0.30), inset 0 -2px 4px rgba(0,0,0,0.40)",
                }}>
                  <Swords size={20} color="#fff"/>
                </div>
              </div>
              <div style={{ fontSize:10, fontWeight:900, color:themeMain, letterSpacing:3, textShadow:`0 0 6px ${themeMain}` }}>vs</div>
            </div>

            {/* LOSER */}
            <div style={{ flex:1, textAlign:"center", minWidth:0, animation:"duelScoreReveal .6s .1s cubic-bezier(.34,1.56,.64,1) both" }}>
              <div style={{ display:"flex", justifyContent:"center", marginBottom:8 }}>
                <FeedAvatar photo={loserPhoto} pseudo={l.nom} size={42} onClick={idPerdant?()=>ouvrirProfil(idPerdant):undefined}/>
              </div>
              <div title={l.nom} onClick={idPerdant?()=>ouvrirProfil(idPerdant):undefined} style={{ fontWeight:900, fontSize:12, color:"#94a3b8", marginBottom:2, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", cursor:idPerdant?"pointer":"default" }}>
                {l.nom}
              </div>
              {isBot && d.botNom===l.nom && <div style={{ display:"inline-block", fontSize:8.5, fontWeight:800, color:"#c4b5fd", background:"#a78bfa1f", border:"1px solid #a78bfa44", borderRadius:5, padding:"0 5px", letterSpacing:.5, marginBottom:2 }}>🤖 BOT</div>}
              <div style={{
                fontSize:72, fontWeight:900, lineHeight:.9, color:loseColor,
                fontVariantNumeric:"tabular-nums", opacity:.65, filter:"grayscale(.2)",
              }}>
                {scoreL ?? "?"}
              </div>
              <div style={{ display:"inline-flex", alignItems:"center", gap:5, background:`linear-gradient(135deg,${loseColor}22,${loseColor}0d)`, border:`1px solid ${loseColor}77`, borderRadius:20, padding:"4px 12px", fontSize:10, fontWeight:900, color:loseColor, marginTop:8, letterSpacing:1, opacity:.85, boxShadow:`0 0 10px ${loseColor}33` }}>
                <X size={11} color={loseColor}/> DÉFAITE
              </div>
            </div>
          </div>

          {/* Timeline manches — intégrée avec label */}
          {totalManches > 0 && manches.length > 0 && (
            <div style={{ marginTop:14, paddingTop:14, borderTop:`1px solid ${themeMain}33` }}>
              <div style={{ fontSize:9, fontWeight:800, color:"#64748b", letterSpacing:2, marginBottom:8, textAlign:"center", textTransform:"uppercase", display:"flex", alignItems:"center", justifyContent:"center" }}><EmoText s="🎯 Déroulé du match" size={10} gap={4}/></div>
              <div style={{ display:"flex", justifyContent:"center", gap:6 }}>
                {manches.map((m, i) => {
                  const won = m.winner === w.nom;
                  return (
                    <div key={i} title={`Manche ${i+1} — ${m.winner||""}${m.winner_finish?` · finish ${m.winner_finish}`:""}`} style={{
                      minWidth:38, padding:"5px 8px", borderRadius:10,
                      background: won
                        ? `linear-gradient(135deg,${winColor}33,${winColor}10)`
                        : `linear-gradient(135deg,${loseColor}22,${loseColor}08)`,
                      border: `1px solid ${won ? winColor+"88" : loseColor+"55"}`,
                      display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center",
                      boxShadow: won ? `0 0 12px ${winColor}33` : "none",
                    }}>
                      <div style={{ fontSize:8, fontWeight:700, color: won ? "#86efac" : "#fca5a5", letterSpacing:.5, opacity:.8 }}>M{i+1}</div>
                      <div style={{ fontSize:14, fontWeight:900, color: won ? winColor : loseColor, lineHeight:1 }}>
                        {won ? "✓" : "✗"}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* DRIX vivants — masqués pour les amicales et les duels bot (pas de DRIX en jeu) */}
        {!isAmical && !isBot && (
          <div style={{ display:"flex", gap:10, marginBottom:14 }}>
            <div style={{ flex:1, position:"relative", overflow:"hidden", background:`linear-gradient(135deg,${winColor}22 0%,${winColor}0a 50%,#000 100%)`, border:`1px solid ${winColor}77`, borderRadius:14, padding:"12px 12px", boxShadow:`0 0 24px ${winColor}28, inset 0 1px 0 ${winColor}33`, textAlign:"center" }}>
              <div style={{ fontSize:9, fontWeight:800, color:"#86efac", letterSpacing:1, marginBottom:3,display:"flex",alignItems:"center",gap:4 }}><EmoIcon e="🔥" size={10}/>{w.nom.split(" ")[0].slice(0,12)}</div>
              <div style={{ fontSize:30, fontWeight:900, color:winColor, lineHeight:1, fontVariantNumeric:"tabular-nums", textShadow:`0 0 18px ${winColor}99, 0 0 30px ${winColor}55` }}>
                {w.total>=0?"+":""}{w.total}
              </div>
              <div style={{ fontSize:9, color:"#86efac", marginTop:3, letterSpacing:.5 }}>DRIX gagnés</div>
            </div>
            <div style={{ flex:1, position:"relative", overflow:"hidden", background: isRivalite ? "linear-gradient(135deg,#ffffff08,#000)" : `linear-gradient(135deg,${loseColor}18 0%,${loseColor}05 50%,#000 100%)`, border: `1px solid ${isRivalite?"#ffffff20":loseColor+"66"}`, borderRadius:14, padding:"12px 12px", boxShadow: isRivalite ? "none" : `0 0 18px ${loseColor}22, inset 0 1px 0 ${loseColor}22`, textAlign:"center" }}>
              <div style={{ fontSize:9, fontWeight:800, color: isRivalite?"#64748b":"#fca5a5", letterSpacing:1, marginBottom:3 }}><EmoIcon e={isRivalite?"🛡":"💀"} size={9} style={{verticalAlign:"-1px",marginRight:3}}/>{l.nom.split(" ")[0].slice(0,12)}</div>
              <div style={{ fontSize:30, fontWeight:900, color: isRivalite?"#334155":loseColor, lineHeight:1, fontVariantNumeric:"tabular-nums", textShadow: isRivalite ? "none" : `0 0 12px ${loseColor}66` }}>
                {isRivalite?"0":`${l.total>=0?"+":""}${l.total}`}
              </div>
              <div style={{ fontSize:9, color: isRivalite?"#475569":"#fca5a5", marginTop:3, letterSpacing:.5 }}>{isRivalite?"protégé":"DRIX perdus"}</div>
            </div>
          </div>
        )}

        {/* Indicateur AMICAL — remplace les DRIX */}
        {isAmical && (
          <div style={{ display:"flex", alignItems:"center", gap:12, background:"linear-gradient(135deg,#0a1428,#050b1a)", border:"1px solid #60a5fa44", borderRadius:14, padding:"12px 14px", marginBottom:14 }}>
            <EmoIcon e="🤝" size={22} color="#60a5fa"/>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontSize:11, fontWeight:900, color:"#60a5fa", letterSpacing:1.5, marginBottom:2 }}>PARTIE AMICALE</div>
              <div style={{ fontSize:12, color:"#94a3b8" }}>Aucun DRIX en jeu · Match comptabilisé dans les stats</div>
            </div>
          </div>
        )}

        {/* DUEL BOT — pas de DRIX (entraînement) */}
        {isBot && (
          <div style={{ display:"flex", alignItems:"center", gap:12, background:"linear-gradient(135deg,#15001f,#0a0014)", border:"1px solid #a78bfa44", borderRadius:14, padding:"12px 14px", marginBottom:14 }}>
            <span style={{ fontSize:22 }}>🤖</span>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontSize:11, fontWeight:900, color:"#c4b5fd", letterSpacing:1.5, marginBottom:2 }}>DUEL CONTRE UN BOT</div>
              <div style={{ fontSize:12, color:"#94a3b8" }}>{d.botNom} est simulé d'après son vrai niveau · aucun DRIX en jeu</div>
            </div>
          </div>
        )}

        {/* GAINS D'XP — pour les parties SANS DRIX (amicale / en ligne / bot). Pour les
            duels classés, l'XP est déjà dans le détail DRIX dépliable. */}
        {(isAmical || isBot) && ((w.xp||0) > 0 || (l.xp||0) > 0) && (
          <div style={{ display:"flex", gap:8, marginBottom:14 }}>
            {(w.xp||0) > 0 && (
              <div style={{ flex:1, background:"#12100a", border:"1px solid #fbbf2433", borderRadius:12, padding:"10px 12px" }}>
                <div style={{ fontSize:11, fontWeight:800, color:"#fbbf24", marginBottom:2, display:"flex", alignItems:"center", gap:4 }}><Trophy size={11} color="#fbbf24"/>{w.nom.split(" ")[0].slice(0,12)}</div>
                <XpGains data={w}/>
              </div>
            )}
            {(l.xp||0) > 0 && (
              <div style={{ flex:1, background:"#100c0a", border:"1px solid #fbbf2422", borderRadius:12, padding:"10px 12px" }}>
                <div style={{ fontSize:11, fontWeight:800, color:"#94a3b8", marginBottom:2 }}>{l.nom.split(" ")[0].slice(0,12)}</div>
                <XpGains data={l}/>
              </div>
            )}
          </div>
        )}

        {/* HIGHLIGHTS du match — bloc violet néon spectaculaire */}
        {(bestFinish > 0 || bestVolee >= 100 || all180 > 0) && (
          <div style={{
            position:"relative", overflow:"hidden",
            background:"linear-gradient(135deg,#1a0a2e 0%,#0a0014 50%,#0a0a14 100%)",
            border:"1px solid #a78bfa66",
            borderRadius:14, padding:"12px 14px", marginBottom:14,
            boxShadow:"0 0 24px rgba(168,85,247,0.18), inset 0 1px 0 rgba(168,85,247,0.20)",
          }}>
            {/* Shine balayage discret */}
            <div style={{ position:"absolute", top:0, left:0, bottom:0, width:80, background:"linear-gradient(90deg,transparent,#a78bfa22,transparent)", animation:"duelShine 5s ease-in-out infinite 1s", pointerEvents:"none" }}/>
            <div style={{ position:"relative", fontSize:10, fontWeight:900, color:"#c4b5fd", letterSpacing:2.5, marginBottom:8, textTransform:"uppercase", display:"flex", alignItems:"center", gap:6 }}>
              <EmoIcon e="📌" size={11} color="#c4b5fd"/>Highlights du match
            </div>
            <div style={{ position:"relative", display:"flex", gap:8, flexWrap:"wrap" }}>
              {bestFinish > 0 && (
                <div style={{ display:"flex", alignItems:"center", gap:7, background:"linear-gradient(135deg,#2a0d4a,#1a0030)", border:"1px solid #a78bfa88", borderRadius:10, padding:"6px 11px", fontSize:12, boxShadow:"0 0 14px rgba(168,85,247,0.30), inset 0 1px 0 rgba(168,85,247,0.30)" }}>
                  <EmoIcon e="🎯" size={14} color="#c4b5fd"/>
                  <span style={{ color:"#c4b5fd", fontWeight:900, textShadow:"0 0 6px #a78bfa" }}>Finish {bestFinish}</span>
                </div>
              )}
              {all180 > 0 && (
                <div style={{ display:"flex", alignItems:"center", gap:7, background:"linear-gradient(135deg,#451a03,#1a0a00)", border:"1px solid #f9731688", borderRadius:10, padding:"6px 11px", fontSize:12, boxShadow:"0 0 14px rgba(249,115,22,0.28), inset 0 1px 0 rgba(249,115,22,0.30)" }}>
                  <EmoIcon e="💥" size={14} color="#fdba74"/>
                  <span style={{ color:"#fdba74", fontWeight:900, textShadow:"0 0 6px #f97316" }}>{all180}×180</span>
                </div>
              )}
              {bestVolee >= 100 && bestVolee < 180 && (
                <div style={{ display:"flex", alignItems:"center", gap:7, background:"linear-gradient(135deg,#451a03,#1a1200)", border:"1px solid #fbbf2488", borderRadius:10, padding:"6px 11px", fontSize:12, boxShadow:"0 0 14px rgba(251,191,36,0.28), inset 0 1px 0 rgba(251,191,36,0.30)" }}>
                  <EmoIcon e="🔥" size={14} color="#fde68a"/>
                  <span style={{ color:"#fde68a", fontWeight:900, textShadow:"0 0 6px #fbbf24" }}>Volée {bestVolee}</span>
                </div>
              )}
              {d.highlights && (
                <div style={{ flex:1, fontSize:11, color:"#94a3b8", alignSelf:"center", minWidth:120 }}>{d.highlights}</div>
              )}
            </div>
          </div>
        )}

        {/* PHRASE IA — citation esport premium avec glow bleu */}
        <div style={{
          position:"relative", overflow:"hidden",
          background:"linear-gradient(135deg,#0a1428 0%,#050518 50%,#0a0a18 100%)",
          border:"1px solid #60a5fa66",
          borderRadius:14, padding:"12px 14px 12px 16px", marginBottom:14,
          boxShadow:"0 0 20px rgba(96,165,250,0.15), inset 0 1px 0 rgba(96,165,250,0.18)",
          display:"flex", alignItems:"flex-start", gap:12,
        }}>
          {/* Guillemet décoratif */}
          <div aria-hidden style={{ position:"absolute", top:-4, left:8, fontSize:36, color:"#60a5fa", opacity:.15, fontWeight:900, lineHeight:1, pointerEvents:"none", userSelect:"none" }}>"</div>
          {/* Glow latéral */}
          <div style={{ position:"absolute", left:0, top:0, bottom:0, width:3, background:"linear-gradient(180deg,#60a5fa,#a78bfa)", boxShadow:"0 0 12px #60a5fa88" }}/>

          <span style={{ position:"relative", lineHeight:1, filter:"drop-shadow(0 0 10px #60a5faaa)",display:"inline-flex" }}><EmoIcon e={analyseIA.emoji} size={24} color="#60a5fa"/></span>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:9, fontWeight:900, color:"#60a5fa", letterSpacing:2, textTransform:"uppercase", marginBottom:3, opacity:.8 }}>Analyse du match</div>
            <div style={{ fontSize:13, color:"#cbd5e1", lineHeight:1.5, fontStyle:"italic", fontWeight:500 }}>
              {analyseIA.text}
            </div>
          </div>
        </div>

        {/* DÉTAILS MODERNES (accordéons) — boutons premium glow */}
        <div style={{ display:"flex", gap:10 }}>
          {manches.length > 0 && (
            <button onClick={()=>setOpenManches(o=>!o)} style={{
              flex:1,
              background: openManches
                ? `linear-gradient(135deg,${themeMain}22,${themeMain}08)`
                : "linear-gradient(135deg,#15151c,#0a0a10)",
              border:`1px solid ${openManches ? themeMain+"88" : "#ffffff15"}`,
              borderRadius:12, padding:"10px",
              color: openManches ? themeMain : "#cbd5e1",
              fontWeight:800, fontSize:12, cursor:"pointer",
              touchAction:"manipulation",
              display:"flex", alignItems:"center", justifyContent:"center", gap:6,
              boxShadow: openManches ? `0 0 14px ${themeMain}33, inset 0 1px 0 ${themeMain}33` : "inset 0 1px 0 #ffffff08",
              transition:"all .15s",
            }}>
              <EmoIcon e="📊" size={13}/>{openManches?"Masquer":"Voir"} les manches
            </button>
          )}
          {!isAmical && !isBot && (
            <button onClick={()=>setOpenDrix(o=>!o)} style={{
              flex:1,
              background: openDrix
                ? `linear-gradient(135deg,${winColor}22,${winColor}08)`
                : "linear-gradient(135deg,#15151c,#0a0a10)",
              border:`1px solid ${openDrix ? winColor+"88" : "#ffffff15"}`,
              borderRadius:12, padding:"10px",
              color: openDrix ? winColor : "#cbd5e1",
              fontWeight:800, fontSize:12, cursor:"pointer",
              touchAction:"manipulation",
              display:"flex", alignItems:"center", justifyContent:"center", gap:6,
              boxShadow: openDrix ? `0 0 14px ${winColor}33, inset 0 1px 0 ${winColor}33` : "inset 0 1px 0 #ffffff08",
              transition:"all .15s",
            }}>
              <EmoIcon e="💎" size={13}/>{openDrix?"Masquer":"Voir"} les gains
            </button>
          )}
        </div>


        {/* « Plus de stats » — la même fiche qu'à la fin d'un match, partagée avec l'historique
            du profil (StatsMatchPanel.jsx). Les cartes récentes embarquent les stats calculées
            pendant la partie ; les anciennes sont recalculées depuis le détail des manches. */}
        {manches.length > 0 && (<>
          <button onClick={()=>setOpenStats(o=>!o)} style={{
            width:"100%", marginTop:10,
            background: openStats ? "linear-gradient(135deg,#fbbf2422,#fbbf2408)" : "linear-gradient(135deg,#15151c,#0a0a10)",
            border:`1px solid ${openStats ? "#fbbf2488" : "#ffffff15"}`,
            borderRadius:12, padding:"10px", color: openStats ? "#fbbf24" : "#cbd5e1",
            fontWeight:800, fontSize:12, cursor:"pointer", touchAction:"manipulation",
            display:"flex", alignItems:"center", justifyContent:"center", gap:6,
            boxShadow: openStats ? "0 0 14px #fbbf2433, inset 0 1px 0 #fbbf2433" : "inset 0 1px 0 #ffffff08",
            transition:"all .15s" }}>
            <EmoIcon e="📊" size={13}/>{openStats ? "Masquer les stats" : "Plus de stats"}
          </button>
          {openStats && (
            <PanneauStatsMatch manches={manches} stats={d.stats} nomA={w.nom} nomB={l.nom}/>
          )}
        </>)}

        {openManches && (
          <div style={{ marginTop:10 }}>
            <MancheDetailList manches={manches} />
          </div>
        )}

        {openDrix && (
          <div style={{ marginTop:10, display:"flex", gap:8 }}>
            <div style={{ flex:1, background:"#0a1a0a", border:`1px solid ${winColor}33`, borderRadius:10, padding:"9px 11px" }}>
              <div style={{ fontSize:11, color:"#86efac", fontWeight:800, marginBottom:6, display:"flex", alignItems:"center", gap:4 }}>
                <Trophy size={10} color="#86efac"/>{w.nom}
              </div>
              <DrixLine icon="📈" label="ELO" val={w.elo} color={w.elo>=0?winColor:loseColor}/>
              {w.bonusManches>0 && <DrixLine icon="💎" label={`${w.nbManches} manche(s)`} val={w.bonusManches} color="#f59e0b"/>}
              {w.bonusVolees>0 && <DrixLine icon="🔥" label={`${w.nbVolees} grosse(s) volée(s)`} val={w.bonusVolees} color="#f97316"/>}
              {w.bonusFinish>0 && <DrixLine icon="🏆" label={`${w.nbFinish} gros finish`} val={w.bonusFinish} color="#a78bfa"/>}
              <XpGains data={w}/>
            </div>
            <div style={{ flex:1, background:"#1a0a0a", border:`1px solid ${loseColor}33`, borderRadius:10, padding:"9px 11px" }}>
              <div style={{ fontSize:11, color:"#fca5a5", fontWeight:800, marginBottom:6, display:"flex", alignItems:"center", gap:4 }}>
                <X size={10} color="#fca5a5"/>{l.nom}
              </div>
              <DrixLine icon="📈" label="ELO" val={l.elo} color={l.elo>=0?winColor:loseColor}/>
              {l.bonusManches>0 && <DrixLine icon="💎" label={`${l.nbManches} manche(s)`} val={l.bonusManches} color="#f59e0b"/>}
              {l.bonusVolees>0 && <DrixLine icon="🔥" label={`${l.nbVolees} grosse(s) volée(s)`} val={l.bonusVolees} color="#f97316"/>}
              {l.bonusFinish>0 && <DrixLine icon="🏆" label={`${l.nbFinish} gros finish`} val={l.bonusFinish} color="#a78bfa"/>}
              <XpGains data={l}/>
            </div>
          </div>
        )}

        {/* Actions */}
        <div style={{ display:"flex", gap:8, marginTop:10, paddingTop:10, borderTop:"1px solid #ffffff08" }}>
          <LikeButton refId={p.id} joueur={joueur} initialCount={likesMap[p.id]?.count||0} initialMyLike={likesMap[p.id]?.myLike||false}/>
        </div>
        <CommentSection refId={p.id} joueur={joueur} initialComments={commentsMap[p.id]||[]}/>
      </div>
    </div>
  );
};

// Petit helper réutilisable pour les lignes de breakdown DRIX
const DrixLine = ({ icon, label, val, color }) => (
  <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, padding:"3px 0", borderBottom:"1px solid #ffffff06" }}>
    <span style={{ color:"#64748b" }}><EmoIcon e={icon} size={12} style={{verticalAlign:"-2px",marginRight:4}}/>{label}</span>
    <span style={{ fontWeight:800, color, fontVariantNumeric:"tabular-nums" }}>{val > 0 ? "+" : ""}{val} DRIX</span>
  </div>
);

// Gains d'XP du match (total + détail des performances : 180, finishes, moyenne…)
const XpGains = ({ data }) => {
  if (!(data?.xp > 0)) return null;
  return (
    <div style={{ marginTop:6, paddingTop:6, borderTop:"1px solid #ffffff12" }}>
      <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, fontWeight:900, color:"#fbbf24", marginBottom:3 }}>
        <span style={{ display:"inline-flex", alignItems:"center", gap:4 }}><EmoIcon e="⭐" size={11}/>XP gagné</span>
        <span style={{ fontVariantNumeric:"tabular-nums" }}>+{data.xp} XP</span>
      </div>
      {(data.xpLines||[]).map((ln,i)=>(
        <div key={i} style={{ display:"flex", justifyContent:"space-between", fontSize:10, padding:"1.5px 0", color:"#94a3b8", gap:6 }}>
          <span style={{ overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{ln.label}</span>
          <span style={{ fontWeight:700, color:"#fbbf24", fontVariantNumeric:"tabular-nums", flexShrink:0 }}>+{ln.xp}</span>
        </div>
      ))}
    </div>
  );
};

// ── LIVE ──────────────────────────────────────────────────────────────────────

// Tronque un pseudo intelligemment
const TruncPseudo = ({ pseudo="", max=11, style={}, onClick }) => {
  const [showFull, setShowFull] = useState(false);
  const truncated = pseudo.length > max ? pseudo.slice(0, max) + "…" : pseudo;
  return (
    <span
      onClick={e=>{ if(pseudo.length>max){ e.stopPropagation(); setShowFull(v=>!v); } if(onClick) onClick(e); }}
      title={pseudo}
      style={{ cursor: pseudo.length > max ? "pointer" : "default", ...style }}>
      {showFull ? pseudo : truncated}
    </span>
  );
};

// Heatmap des 5 dernières volées
const HeatmapStrip = ({ volees=[] }) => {
  const last5 = [...volees].slice(-5);
  const getColor = (v) => {
    if (v.score === -1) return ["#7f1d1d","💥"];
    if (v.score === 180) return ["#4c1d95","💜"];
    if (v.score >= 140) return ["#1e3a5f","💎"];
    if (v.score >= 100) return ["#1c3a1c","🟢"];
    if (v.score >= 60)  return ["#2d2a1c","🟡"];
    return ["#1a1a1a","⚪"];
  };
  if (!last5.length) return null;
  return (
    <div style={{ display:"flex", gap:4, alignItems:"center" }}>
      {Array.from({length:5}).map((_,i) => {
        const v = last5[i];
        if (!v) return <div key={i} style={{ width:28,height:28,borderRadius:6,background:"#111",border:"1px solid #2a2a2a" }}/>;
        const [bg, em] = getColor(v);
        return (
          <div key={i} title={v.score===-1?"Bust":String(v.score)} style={{ width:28,height:28,borderRadius:6,background:bg,border:`1px solid ${bg}88`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12 }}>
            {em}
          </div>
        );
      })}
    </div>
  );
};

// Groupe les volées en manches en détectant reste=0
const groupVoleesByManche = (allVolees, id1, id2) => {
  const sorted = [...allVolees].sort((a,b)=>(a.date||0)-(b.date||0));
  const manches = [];
  let cur = { id:1, volees:[], winner:null };
  for (const v of sorted) {
    cur.volees.push(v);
    if (v.reste === 0 || v.reste === "0") {
      cur.winner = v.joueur_id === id1 ? 1 : 2;
      manches.push({...cur, volees:[...cur.volees]});
      cur = { id: manches.length+1, volees:[], winner:null };
    }
  }
  if (cur.volees.length) manches.push(cur);
  return manches;
};

// Dernier événement notable
const getLastEvent = (volees, pseudo1, pseudo2, id1) => {
  const last = [...volees].sort((a,b)=>(b.date||0)-(a.date||0))[0];
  if (!last) return null;
  const who = last.joueur_id === id1 ? pseudo1 : pseudo2;
  if (last.score === 180) return { emoji:"💥", text:`180 par ${who} !`, color:"#a78bfa" };
  if (last.score === -1)  return { emoji:"💀", text:`Bust de ${who}`, color:"#ef4444" };
  if (last.reste === 0)   return { emoji:"🏆", text:`${who} remporte la manche !`, color:"#f59e0b" };
  if (last.score >= 140)  return { emoji:"🔥", text:`${last.score} par ${who} !`, color:"#f97316" };
  if (last.score >= 100)  return { emoji:"🎯", text:`${last.score} par ${who}`, color:"#22c55e" };
  return null;
};

const generateLiveAI = (s) => {
  const s1 = s.stats_j1||{}, s2 = s.stats_j2||{};
  const lines = [];
  const ea = 1/(1+Math.pow(10, ((s.joueur2_drix||1000)-(s.joueur1_drix||1000))/400));
  const moy1 = s1.moy||0, moy2 = s2.moy||0;
  if (moy1 > 0 && moy2 > 0) {
    const [better, bMoy] = moy1>=moy2 ? [s.joueur1_pseudo, moy1] : [s.joueur2_pseudo, moy2];
    lines.push(`🔥 ${better} domine avec une moyenne de ${typeof bMoy==="number"?bMoy.toFixed(1):bMoy}`);
  } else if (moy1 > 0) { lines.push(`🎯 ${s.joueur1_pseudo} est en jeu — moy. ${moy1}`); }
  else if (moy2 > 0) { lines.push(`🎯 ${s.joueur2_pseudo} est en jeu — moy. ${moy2}`); }
  if ((s1.reste||999) < 120) lines.push(`🎯 ${s.joueur1_pseudo} peut finir — ${s1.reste} restants`);
  if ((s2.reste||999) < 120) lines.push(`🎯 ${s.joueur2_pseudo} peut finir — ${s2.reste} restants`);
  if ((s1.nb180||0) > 0) lines.push(`💥 ${s.joueur1_pseudo} a planté ${s1.nb180}× 180 !`);
  if ((s2.nb180||0) > 0) lines.push(`💥 ${s.joueur2_pseudo} a planté ${s2.nb180}× 180 !`);
  if ((s1.busts||0) > 1) lines.push(`⚠️ ${s.joueur1_pseudo} galère sur les doubles — ${s1.busts} busts`);
  if ((s2.busts||0) > 1) lines.push(`⚠️ ${s.joueur2_pseudo} galère sur les doubles — ${s2.busts} busts`);
  if ((s1.max_finish||0) > 0) lines.push(`✅ Meilleur finish de ${s.joueur1_pseudo} : ${s1.max_finish}`);
  if ((s2.max_finish||0) > 0) lines.push(`✅ Meilleur finish de ${s.joueur2_pseudo} : ${s2.max_finish}`);
  const adjP1 = moy1 > moy2 ? Math.min(Math.round(ea*100)+10, 92) : moy1 < moy2 ? Math.max(Math.round(ea*100)-10, 8) : Math.round(ea*100);
  lines.push(`📊 Probabilité de victoire → ${s.joueur1_pseudo} ${adjP1}% · ${s.joueur2_pseudo} ${100-adjP1}%`);
  return lines;
};

// Génère un commentaire texte pour une volée individuelle (3 fléchettes)
const commentVolee = (v, pseudo, moyGlobal=0) => {
  if (v.score === -1) return { emoji:"💀", text:`Bust ! ${pseudo} dépasse le reste — retour à ${v.reste}`, color:"#ef4444" };
  if (v.reste === 0 || v.reste === "0") return { emoji:"🏆", text:`${pseudo} GAGNE LA MANCHE ! Finish ${v.score}`, color:"#f59e0b" };
  if (v.score === 180) return { emoji:"💥", text:`180 parfait par ${pseudo} ! Score maximal sur 3 fléchettes`, color:"#a78bfa" };
  if (v.score >= 140) return { emoji:"🔥", text:`Excellente volée de ${pseudo} : ${v.score} pts — reste ${v.reste}`, color:"#f97316" };
  if (v.score >= 100) return { emoji:"🎯", text:`Bonne volée de ${pseudo} : ${v.score} pts — reste ${v.reste}`, color:"#22c55e" };
  if (v.score >= 60)  return { emoji:"✅", text:`${pseudo} marque ${v.score} — reste ${v.reste}`, color:"#6b7280" };
  if (v.score < 40 && moyGlobal > 60) return { emoji:"😬", text:`${pseudo} en dessous de sa moyenne : ${v.score} seulement — reste ${v.reste}`, color:"#ef444488" };
  return { emoji:"⚪", text:`${pseudo} : ${v.score} pts — reste ${v.reste}`, color:"#4b5563" };
};

const LiveMatchCard = ({ session:s, onClick, setPage }) => {
  const elapsed = Math.floor((Date.now()-(s.debut||Date.now()))/60000);
  const elStr = elapsed < 60 ? `${elapsed} min` : `${Math.floor(elapsed/60)}h${elapsed%60}`;
  const { emoji:e1, color:c1 } = getDrixTitre(s.joueur1_drix||1000);
  const { emoji:e2, color:c2 } = getDrixTitre(s.joueur2_drix||1000);
  const st1 = s.stats_j1||{}, st2 = s.stats_j2||{};
  const sc1 = s.score1||0, sc2 = s.score2||0;
  const leader = sc1>sc2?1:sc2>sc1?2:0;
  return (
    <div onClick={onClick} style={{ background:"linear-gradient(145deg,#12121e,#0d0d18)", border:"1px solid #ef444428", borderRadius:18, padding:"14px 16px", marginBottom:12, cursor:"pointer", position:"relative", overflow:"hidden", boxShadow:"0 4px 24px #00000066" }}>
      <style>{`@keyframes livePulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.3;transform:scale(1.5)}}`}</style>
      {/* Glow accent bar top */}
      <div style={{ position:"absolute",top:0,left:0,right:0,height:2,background:"linear-gradient(90deg,transparent,#ef444488,transparent)" }}/>

      {/* Header row */}
      <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:12 }}>
        <div style={{ display:"flex",alignItems:"center",gap:5,background:"#ef444418",border:"1px solid #ef444444",borderRadius:20,padding:"3px 9px" }}>
          <div style={{ width:6,height:6,borderRadius:"50%",background:"#ef4444",animation:"livePulse 1.4s infinite" }}/>
          <span style={{ fontSize:10,fontWeight:800,color:"#ef4444",letterSpacing:1 }}>LIVE</span>
        </div>
        <span style={{ fontSize:10,color:C.muted }}>⏱ {elStr}</span>
        <span style={{ background:"#f9731618",color:"#f97316",border:"1px solid #f9731630",borderRadius:6,padding:"2px 8px",fontSize:10,fontWeight:700 }}>{s.mode}</span>
        {s.format && <span style={{ background:"#ffffff0a",color:C.muted,borderRadius:6,padding:"2px 8px",fontSize:10 }}>{s.format}</span>}
        {s.en_ligne && <span style={{ display:"inline-flex",alignItems:"center",gap:3,background:"#3b82f61a",color:"#60a5fa",border:"1px solid #3b82f644",borderRadius:6,padding:"2px 8px",fontSize:10,fontWeight:800 }}>🌐 EN LIGNE</span>}
      </div>

      {/* Scoreboard */}
      <div style={{ display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:10,alignItems:"center",marginBottom:10 }}>
        {/* J1 */}
        <div style={{ display:"flex",alignItems:"center",gap:8 }}>
          <div style={{ position:"relative",flexShrink:0 }}>
            <FeedAvatar pseudo={s.joueur1_pseudo} size={38} onClick={e=>{e.stopPropagation();if(s.joueur1_id&&setPage)setPage("profil-joueur-"+s.joueur1_id);}}/>
            {leader===1 && <div style={{ position:"absolute",top:-3,right:-3,width:10,height:10,borderRadius:"50%",background:"#f59e0b",boxShadow:"0 0 8px #f59e0b" }}/>}
          </div>
          <div style={{ minWidth:0 }}>
            <TruncPseudo pseudo={s.joueur1_pseudo} max={10} style={{ fontWeight:800,fontSize:13,color:leader===1?"#fff":C.muted,display:"block" }}/>
            {s.bot_side===1 && <span style={{ display:"inline-block",marginTop:1,fontSize:8.5,fontWeight:800,color:"#c4b5fd",background:"#a78bfa1f",border:"1px solid #a78bfa44",borderRadius:5,padding:"0 5px",letterSpacing:.5 }}>🤖 BOT</span>}
            <div style={{ fontSize:10,color:c1,marginTop:1 }}>{e1} {s.joueur1_drix}</div>
            <div style={{ fontSize:10,color:C.muted,marginTop:2 }}>Reste <b style={{ color:leader===1?C.accent:C.muted }}>{st1.reste!=null?st1.reste:"—"}</b></div>
          </div>
        </div>

        {/* Score central */}
        <div style={{ textAlign:"center",padding:"0 6px" }}>
          <div style={{ display:"flex",alignItems:"center",gap:6 }}>
            <span style={{ fontWeight:900,fontSize:28,color:leader===1?"#f59e0b":C.text,textShadow:leader===1?"0 0 14px #f59e0b66":"none",lineHeight:1 }}>{sc1}</span>
            <EmoIcon e="⚔" size={14} color="#ef4444"/>
            <span style={{ fontWeight:900,fontSize:28,color:leader===2?"#f59e0b":C.text,textShadow:leader===2?"0 0 14px #f59e0b66":"none",lineHeight:1 }}>{sc2}</span>
          </div>
          <div style={{ fontSize:9,color:"#ef444466",fontWeight:700,letterSpacing:1,marginTop:2 }}>MANCHES</div>
        </div>

        {/* J2 */}
        <div style={{ display:"flex",alignItems:"center",gap:8,justifyContent:"flex-end" }}>
          <div style={{ minWidth:0,textAlign:"right" }}>
            <TruncPseudo pseudo={s.joueur2_pseudo} max={10} style={{ fontWeight:800,fontSize:13,color:leader===2?"#fff":C.muted,display:"block" }}/>
            {s.bot_side===2 && <span style={{ display:"inline-block",marginTop:1,fontSize:8.5,fontWeight:800,color:"#c4b5fd",background:"#a78bfa1f",border:"1px solid #a78bfa44",borderRadius:5,padding:"0 5px",letterSpacing:.5 }}>🤖 BOT</span>}
            <div style={{ fontSize:10,color:c2,marginTop:1 }}>{e2} {s.joueur2_drix}</div>
            <div style={{ fontSize:10,color:C.muted,marginTop:2 }}>Reste <b style={{ color:leader===2?C.accent:C.muted }}>{st2.reste!=null?st2.reste:"—"}</b></div>
          </div>
          <div style={{ position:"relative",flexShrink:0 }}>
            <FeedAvatar pseudo={s.joueur2_pseudo} size={38} onClick={e=>{e.stopPropagation();if(s.joueur2_id&&setPage)setPage("profil-joueur-"+s.joueur2_id);}}/>
            {leader===2 && <div style={{ position:"absolute",top:-3,right:-3,width:10,height:10,borderRadius:"50%",background:"#f59e0b",boxShadow:"0 0 8px #f59e0b" }}/>}
          </div>
        </div>
      </div>

      {/* Mini stats row */}
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",paddingTop:8,borderTop:"1px solid #1e1e2e" }}>
        <div style={{ display:"flex",gap:10,fontSize:10,color:C.muted }}>
          <span>Moy <b style={{ color:"#f97316" }}>{st1.moy||0}</b></span>
          <span>180s <b style={{ color:"#a78bfa" }}>{st1.nb180||0}</b></span>
        </div>
        <div style={{ fontSize:11,color:"#ef444488",fontWeight:700,letterSpacing:.5,display:"flex",alignItems:"center",gap:4 }}><EmoIcon e="👁" size={11}/>Regarder →</div>
        <div style={{ display:"flex",gap:10,fontSize:10,color:C.muted }}>
          <span>180s <b style={{ color:"#a78bfa" }}>{st2.nb180||0}</b></span>
          <span>Moy <b style={{ color:"#f97316" }}>{st2.moy||0}</b></span>
        </div>
      </div>
    </div>
  );
};

const LiveMatchView = ({ session:initSession, joueur, setPage, onBack }) => {
  const [session, setSession] = useState(initSession);
  const [volees, setVolees] = useState([]);
  const [aiLines, setAiLines] = useState([]);
  const [aiTick, setAiTick] = useState(0);
  const [comment, setComment] = useState("");
  const [comments, setComments] = useState([]);
  const [reactions, setReactions] = useState({});
  const [activeTab, setActiveTab] = useState("volees");
  const commentsEndRef = useRef(null);

  const REACTIONS = [
    { type:"feu",    emoji:"🔥", label:"Chaud" },
    { type:"finish", emoji:"🎯", label:"Finish" },
    { type:"180",    emoji:"💥", label:"180" },
    { type:"bust",   emoji:"😱", label:"Bust" },
    { type:"bravo",  emoji:"👏", label:"Bravo" },
  ];

  const loadData = useCallback(async () => {
    if (!initSession?.id) return;
    try {
      const [sess, vs, coms, reacs] = await Promise.all([
        sb(`live_sessions?id=eq.${initSession.id}&select=*`).then(d=>d?.[0]||session).catch(()=>session),
        sb(`live_volees?session_id=eq.${initSession.id}&order=date.asc&select=*`).catch(()=>[]),
        sb(`live_comments?session_id=eq.${initSession.id}&order=date.asc&select=*`).catch(()=>[]),
        sb(`live_reactions?session_id=eq.${initSession.id}&select=*`).catch(()=>[]),
      ]);
      setSession(sess);
      setVolees(vs||[]);
      setComments(coms||[]);
      const rMap = {};
      (reacs||[]).forEach(r => { rMap[r.type] = (rMap[r.type]||0)+1; });
      setReactions(rMap);
      const newTick = Math.floor((vs||[]).length/2);
      if (newTick !== aiTick) { setAiLines(generateLiveAI(sess)); setAiTick(newTick); }
    } catch(e) {}
  }, [initSession?.id, aiTick]);

  useEffect(() => { loadData(); const iv = setInterval(loadData, 8000); return () => clearInterval(iv); }, [loadData]);
  useEffect(() => { commentsEndRef.current?.scrollIntoView({ behavior:"smooth" }); }, [comments.length]);

  const sendComment = async () => {
    if (!comment.trim() || !joueur) return;
    try {
      await sb("live_comments", { method:"POST", body:JSON.stringify({ session_id:initSession.id, joueur_id:joueur.id, joueur_pseudo:joueur.pseudo, joueur_photo:joueur.photo||null, contenu:comment.trim(), date:Date.now() }) });
      setComment(""); loadData();
    } catch(e) {}
  };

  const sendReaction = async (type) => {
    if (!joueur) return;
    try {
      await sb("live_reactions", { method:"POST", body:JSON.stringify({ session_id:initSession.id, joueur_id:joueur.id, type }) });
      setReactions(r => ({ ...r, [type]:(r[type]||0)+1 }));
    } catch(e) {}
  };

  const s1 = session.stats_j1||{}, s2 = session.stats_j2||{};
  const { emoji:e1, color:c1 } = getDrixTitre(session.joueur1_drix||1000);
  const { emoji:e2, color:c2 } = getDrixTitre(session.joueur2_drix||1000);
  const elapsed = Math.floor((Date.now()-(session.debut||Date.now()))/60000);
  const elStr = elapsed < 60 ? `${elapsed}min` : `${Math.floor(elapsed/60)}h${elapsed%60}`;
  const vJ1 = volees.filter(v=>v.joueur_id===session.joueur1_id);
  const vJ2 = volees.filter(v=>v.joueur_id===session.joueur2_id);
  const sc1 = session.score1||0, sc2 = session.score2||0;
  const leader = sc1 > sc2 ? 1 : sc2 > sc1 ? 2 : 0;
  const totalReacs = Object.values(reactions).reduce((a,b)=>a+b,0);
  const isFinished = session.statut === "termine";
  const lastEvent = getLastEvent(volees, session.joueur1_pseudo, session.joueur2_pseudo, session.joueur1_id);
  const manches = groupVoleesByManche(volees, session.joueur1_id, session.joueur2_id);

  // Manches state : ouvert / fermé (par défaut seulement la manche en cours ouverte).
  // ⚠️ Doit rester AVANT le return conditionnel plus bas, sinon le nombre de hooks
  // varie d'un rendu à l'autre → crash React « rendered fewer hooks than expected ».
  const [openManches, setOpenManches] = useState(new Set([manches.length - 1]));
  useEffect(() => { setOpenManches(new Set([manches.length - 1])); }, [manches.length]);

  /* ── helpers ── */
  const volee_color = (v) => {
    if (v.score === -1) return "#ef4444";
    if (v.score === 180) return "#a78bfa";
    if (v.score >= 140) return "#60a5fa";
    if (v.score >= 100) return "#f97316";
    if (v.score >= 60)  return "#22c55e";
    return C.muted;
  };

  /* ── Tab bar ── */
  const tabBtn = (key, label, badge=0) => (
    <button key={key} onClick={()=>setActiveTab(key)} style={{ flex:1,padding:"9px 4px",border:"none",borderRadius:9,fontWeight:700,fontSize:11,cursor:"pointer",transition:"all .15s",background:activeTab===key?"#f97316":"transparent",color:activeTab===key?"#fff":C.muted,position:"relative",display:"flex",alignItems:"center",justifyContent:"center",gap:4 }}>
      {label}
      {badge>0&&<span style={{ background:"#ef4444",color:"#fff",borderRadius:"50%",minWidth:14,height:14,display:"inline-flex",alignItems:"center",justifyContent:"center",fontSize:9,fontWeight:800 }}>{badge}</span>}
    </button>
  );

  /* ── stat comparison row ── */
  const StatCompare = ({ label, v1, v2, higherBetter=true, format=x=>x }) => {
    const n1 = parseFloat(v1)||0, n2 = parseFloat(v2)||0;
    const max = Math.max(n1,n2,1);
    const win1 = higherBetter ? n1>=n2 : n1<=n2;
    const win2 = higherBetter ? n2>=n1 : n2<=n1;
    return (
      <div style={{ marginBottom:10 }}>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4 }}>
          <span style={{ fontWeight:700,fontSize:13,color:win1&&n1>0?"#fff":C.muted }}>{format(v1)||"—"}</span>
          <span style={{ fontSize:10,color:C.muted,textAlign:"center",flex:1 }}>{label}</span>
          <span style={{ fontWeight:700,fontSize:13,color:win2&&n2>0?"#fff":C.muted,textAlign:"right" }}>{format(v2)||"—"}</span>
        </div>
        <div style={{ display:"flex",gap:2,height:4,borderRadius:4,overflow:"hidden" }}>
          <div style={{ flex:n1/max||0,background:win1&&n1>0?c1:"#2a2a2a",borderRadius:4,transition:"flex .4s" }}/>
          <div style={{ flex:n2/max||0,background:win2&&n2>0?c2:"#2a2a2a",borderRadius:4,transition:"flex .4s" }}/>
        </div>
      </div>
    );
  };

  /* ── End-of-match recap ── */
  if (isFinished) {
    const winnerPseudo = sc1>sc2?session.joueur1_pseudo:sc2>sc1?session.joueur2_pseudo:null;
    const winnerColor = sc1>sc2?c1:c2;
    return (
      <div style={{ maxWidth:700,margin:"0 auto",padding:"16px" }}>
        <style>{`@keyframes livePulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.4;transform:scale(1.35)}} @keyframes liveGoldShine{0%,100%{box-shadow:0 0 24px #f59e0b44}50%{box-shadow:0 0 48px #f59e0baa}}`}</style>
        <button onClick={onBack} style={{ background:"none",border:"none",color:C.muted,cursor:"pointer",marginBottom:12,fontSize:13 }}>← Retour aux matchs</button>
        <div style={{ background:"linear-gradient(145deg,#12121e,#0d0d18)",border:"1px solid #f59e0b66",borderRadius:20,padding:24,textAlign:"center",animation:"liveGoldShine 2s infinite" }}>
          <div style={{ marginBottom:8,display:"flex",justifyContent:"center" }}><EmoIcon e="🏆" size={48} color={C.yellow}/></div>
          <div style={{ fontSize:13,color:"#f59e0b",fontWeight:700,letterSpacing:2,marginBottom:4 }}>MATCH TERMINÉ</div>
          {winnerPseudo && <div style={{ fontSize:22,fontWeight:900,color:winnerColor,marginBottom:16 }}>{winnerPseudo} remporte la partie !</div>}
          <div style={{ display:"flex",justifyContent:"center",gap:24,marginBottom:20 }}>
            <div>
              <div style={{ fontSize:11,color:C.muted,marginBottom:2 }}>{session.joueur1_pseudo}</div>
              <div style={{ fontSize:48,fontWeight:900,color:sc1>sc2?"#f59e0b":C.muted,lineHeight:1 }}>{sc1}</div>
            </div>
            <div style={{ fontSize:20,color:C.muted,alignSelf:"center" }}>—</div>
            <div>
              <div style={{ fontSize:11,color:C.muted,marginBottom:2 }}>{session.joueur2_pseudo}</div>
              <div style={{ fontSize:48,fontWeight:900,color:sc2>sc1?"#f59e0b":C.muted,lineHeight:1 }}>{sc2}</div>
            </div>
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,maxWidth:320,margin:"0 auto" }}>
            {[["Moy.", s1.moy?.toFixed?.(1)||"—", s2.moy?.toFixed?.(1)||"—"],["180s", s1.nb180||0, s2.nb180||0],["Meilleur finish", s1.max_finish||"—", s2.max_finish||"—"],["Busts", s1.busts||0, s2.busts||0]].map(([lbl,v1,v2])=>(
              <div key={lbl} style={{ background:"#ffffff08",borderRadius:10,padding:"8px 10px" }}>
                <div style={{ fontSize:10,color:C.muted,marginBottom:4 }}>{lbl}</div>
                <div style={{ display:"flex",justifyContent:"space-between" }}>
                  <span style={{ fontWeight:700,fontSize:13,color:c1 }}>{v1}</span>
                  <span style={{ fontWeight:700,fontSize:13,color:c2 }}>{v2}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── Helpers spectateur ──────────────────────────────────────────────────
  // Détermine qui joue maintenant (à partir de la dernière volée)
  const lastVolee = volees.length > 0 ? volees[volees.length - 1] : null;
  // Le joueur actif = celui qui n'a pas joué en dernier (ou j1 si pas de volée encore)
  const activeJoueurId = !lastVolee ? session.joueur1_id
    : lastVolee.joueur_id === session.joueur1_id ? session.joueur2_id : session.joueur1_id;
  const activePseudo = activeJoueurId === session.joueur1_id ? session.joueur1_pseudo : session.joueur2_pseudo;
  const activeColor  = activeJoueurId === session.joueur1_id ? c1 : c2;

  // Dernière volée par joueur
  const lastV1 = [...vJ1].pop() || null;
  const lastV2 = [...vJ2].pop() || null;
  const lastBothVolees = [lastV1, lastV2].filter(Boolean).sort((a,b)=>(b.date||0)-(a.date||0));

  // Momentum : sur les 4 dernières volées non-bust, qui a marqué le plus
  const recentVolees = volees.slice(-6).filter(v => v.score !== -1);
  let mom1 = 0, mom2 = 0;
  recentVolees.forEach(v => {
    if (v.joueur_id === session.joueur1_id) mom1 += v.score;
    else mom2 += v.score;
  });
  const momentumDiff = Math.abs(mom1 - mom2);
  const momentum = momentumDiff < 30 ? { label:"Match équilibré", emoji:"⚖", color:C.muted }
    : mom1 > mom2 ? { label:`Momentum : ${session.joueur1_pseudo}`, emoji:"🔥", color:c1 }
    : { label:`Momentum : ${session.joueur2_pseudo}`, emoji:"🔥", color:c2 };

  // Volée colorée pour les highlights
  const voleeBadge = (v) => {
    if (v.score === -1) return { emoji:"❌", label:"Bust", color:"#ef4444" };
    if (v.score === 180) return { emoji:"💥", label:"180 !", color:"#a78bfa" };
    if (v.reste === 0) return { emoji:"🏆", label:`Finish ${v.score}`, color:"#fbbf24" };
    if (v.score >= 140) return { emoji:"🔥", label:`Gros score`, color:"#60a5fa" };
    if (v.score >= 100) return { emoji:"⚡", label:`Beau score`, color:"#f97316" };
    return null;
  };

  // Highlights live : événements marquants depuis le début
  const highlights = volees
    .map(v => {
      const badge = voleeBadge(v);
      if (!badge) return null;
      const pseudo = v.joueur_id === session.joueur1_id ? session.joueur1_pseudo : session.joueur2_pseudo;
      return { ...badge, pseudo, date: v.date, score: v.score };
    })
    .filter(Boolean)
    .reverse();

  return (
    <div style={{ maxWidth:700,margin:"0 auto",padding:"10px 14px 24px" }}>
      <style>{`
        @keyframes livePulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.4;transform:scale(1.35)}}
        @keyframes liveEventSlide{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}}
        @keyframes voleeFlash{0%{background:#f9731644}100%{background:transparent}}
        @keyframes mancheBadgePulse{0%,100%{box-shadow:0 0 10px #f9731644}50%{box-shadow:0 0 22px #f97316aa}}
      `}</style>

      {/* ── Back + LIVE compact ── */}
      <div style={{ display:"flex",alignItems:"center",gap:8,marginBottom:10 }}>
        <button onClick={onBack} style={{ background:"#1a1a2a",border:"1px solid #2a2a3a",color:C.muted,cursor:"pointer",borderRadius:10,padding:"6px 12px",fontSize:12,fontWeight:600,minHeight:34 }}>← Retour</button>
        <span style={{ background:"#1a1a2a",color:C.muted,borderRadius:6,padding:"3px 8px",fontSize:10,fontWeight:700 }}>{session.mode}</span>
        {session.format&&<span style={{ background:"#1a1a2a",color:C.muted,borderRadius:6,padding:"3px 8px",fontSize:10 }}>{session.format}</span>}
        <div style={{ marginLeft:"auto", display:"flex",alignItems:"center",gap:5,background:"#1a0808",border:"1px solid #ef444444",borderRadius:10,padding:"4px 9px" }}>
          <div style={{ width:7,height:7,borderRadius:"50%",background:"#ef4444",animation:"livePulse 1.2s infinite" }}/>
          <span style={{ fontSize:11,fontWeight:900,color:"#ef4444",letterSpacing:1 }}>LIVE</span>
          <span style={{ fontSize:9,color:C.muted }}>· {elStr}</span>
        </div>
      </div>

      {/* ═══ HERO MATCH — SCORE GÉANT ═══ */}
      <div style={{ background:"linear-gradient(160deg,#0a0a18 0%,#100a20 50%,#0a0a18 100%)",border:"1.5px solid #1e1e3a",borderRadius:20,padding:"16px 12px 12px",marginBottom:10,position:"relative",overflow:"hidden" }}>
        {/* Glow bar top */}
        <div style={{ position:"absolute",top:0,left:0,right:0,height:3,background:`linear-gradient(90deg,${c1},#f97316,${c2})` }}/>

        {/* Noms + sets centrés */}
        <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:10 }}>
          {/* J1 */}
          <div style={{ display:"flex",alignItems:"center",gap:8,minWidth:0,flex:1 }}>
            <FeedAvatar pseudo={session.joueur1_pseudo} size={36} onClick={()=>session.joueur1_id&&setPage("profil-joueur-"+session.joueur1_id)}/>
            <div style={{ minWidth:0 }}>
              <TruncPseudo pseudo={session.joueur1_pseudo} max={12} style={{ fontWeight:900,fontSize:13,color:leader===1?"#fff":C.text,display:"block" }}/>
              {session.bot_side===1 && <span style={{ display:"inline-block",fontSize:8.5,fontWeight:800,color:"#c4b5fd",background:"#a78bfa1f",border:"1px solid #a78bfa44",borderRadius:5,padding:"0 5px",letterSpacing:.5 }}>🤖 BOT</span>}
              <div style={{ fontSize:9,color:c1,fontWeight:700,display:"flex",alignItems:"center",gap:2 }}><EmoIcon e={e1} size={9}/>{session.joueur1_drix}</div>
            </div>
          </div>

          {/* Sets central énorme */}
          <div style={{ textAlign:"center", flexShrink:0, padding:"0 6px" }}>
            <div style={{ display:"flex",alignItems:"baseline",gap:6 }}>
              <span style={{ fontWeight:900,fontSize:42,color:leader===1?"#f59e0b":C.text,textShadow:leader===1?"0 0 16px #f59e0baa":"none",lineHeight:1,fontVariantNumeric:"tabular-nums" }}>{sc1}</span>
              <EmoIcon e="⚔" size={18} color="#ef4444"/>
              <span style={{ fontWeight:900,fontSize:42,color:leader===2?"#f59e0b":C.text,textShadow:leader===2?"0 0 16px #f59e0baa":"none",lineHeight:1,fontVariantNumeric:"tabular-nums" }}>{sc2}</span>
            </div>
            <div style={{ fontSize:8,color:"#475569",fontWeight:700,letterSpacing:2,marginTop:2 }}>MANCHES</div>
          </div>

          {/* J2 */}
          <div style={{ display:"flex",alignItems:"center",gap:8,minWidth:0,flex:1,justifyContent:"flex-end" }}>
            <div style={{ minWidth:0,textAlign:"right" }}>
              <TruncPseudo pseudo={session.joueur2_pseudo} max={12} style={{ fontWeight:900,fontSize:13,color:leader===2?"#fff":C.text,display:"block" }}/>
              {session.bot_side===2 && <span style={{ display:"inline-block",fontSize:8.5,fontWeight:800,color:"#c4b5fd",background:"#a78bfa1f",border:"1px solid #a78bfa44",borderRadius:5,padding:"0 5px",letterSpacing:.5 }}>🤖 BOT</span>}
              <div style={{ fontSize:9,color:c2,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"flex-end",gap:2 }}><EmoIcon e={e2} size={9}/>{session.joueur2_drix}</div>
            </div>
            <FeedAvatar pseudo={session.joueur2_pseudo} size={36} onClick={()=>session.joueur2_id&&setPage("profil-joueur-"+session.joueur2_id)}/>
          </div>
        </div>

        {/* SCORE RESTANT GÉANT */}
        <div style={{ display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:6,alignItems:"center",padding:"10px 0",borderTop:"1px solid #1e1e3a",borderBottom:"1px solid #1e1e3a",margin:"4px 0 8px" }}>
          <div style={{ textAlign:"center" }}>
            <div style={{ fontSize:"clamp(48px,14vw,68px)",fontWeight:900,color:activeJoueurId===session.joueur1_id?"#fff":c1,fontVariantNumeric:"tabular-nums",lineHeight:1,textShadow:`0 0 20px ${activeJoueurId===session.joueur1_id?"#ffffff44":c1+"44"}` }}>
              {s1.reste != null ? s1.reste : "—"}
            </div>
            <div style={{ fontSize:9,color:C.muted,letterSpacing:1.5,marginTop:2,display:"flex",alignItems:"center",justifyContent:"center",gap:3 }}><EmoIcon e="📊" size={9}/>MOY {typeof s1.moy==="number"?s1.moy.toFixed(1):s1.moy||"—"}</div>
          </div>
          <div style={{ fontSize:14,color:"#334155",fontWeight:900 }}>—</div>
          <div style={{ textAlign:"center" }}>
            <div style={{ fontSize:"clamp(48px,14vw,68px)",fontWeight:900,color:activeJoueurId===session.joueur2_id?"#fff":c2,fontVariantNumeric:"tabular-nums",lineHeight:1,textShadow:`0 0 20px ${activeJoueurId===session.joueur2_id?"#ffffff44":c2+"44"}` }}>
              {s2.reste != null ? s2.reste : "—"}
            </div>
            <div style={{ fontSize:9,color:C.muted,letterSpacing:1.5,marginTop:2,display:"flex",alignItems:"center",justifyContent:"center",gap:3 }}><EmoIcon e="📊" size={9}/>MOY {typeof s2.moy==="number"?s2.moy.toFixed(1):s2.moy||"—"}</div>
          </div>
        </div>

        {/* AU TOUR DE X */}
        <div style={{ display:"flex",justifyContent:"center" }}>
          <div style={{
            display:"inline-flex",alignItems:"center",gap:6,
            background:`${activeColor}18`,border:`1px solid ${activeColor}66`,
            borderRadius:20,padding:"5px 14px",
            animation:"mancheBadgePulse 2s infinite",
          }}>
            <span style={{ width:8,height:8,borderRadius:"50%",background:"#22c55e",animation:"livePulse 1.2s infinite" }}/>
            <span style={{ fontSize:11,fontWeight:900,color:activeColor,letterSpacing:1.5 }}>
              AU TOUR DE <TruncPseudo pseudo={activePseudo} max={14} as="span"/>
            </span>
          </div>
        </div>
      </div>

      {/* ═══ DERNIÈRE VOLÉE prominente ═══ */}
      {lastBothVolees.length > 0 && (
        <div key={`last-${lastVolee?.id}`} style={{
          background:"linear-gradient(135deg,#1a0f00,#0a0500)",
          border:"1.5px solid #f97316",
          borderRadius:14,padding:"10px 12px",marginBottom:10,
          boxShadow:"0 0 16px #f9731633",
          animation:"liveEventSlide .35s ease",
        }}>
          <div style={{ fontSize:9,fontWeight:900,color:"#f97316",letterSpacing:2,marginBottom:6,display:"flex",alignItems:"center",gap:4 }}><EmoIcon e="🎯" size={10}/>DERNIÈRE VOLÉE</div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
            {lastV1 && (
              <div style={{ background:"#000000aa",borderRadius:10,padding:"8px 10px",borderLeft:`3px solid ${c1}` }}>
                <div style={{ fontSize:10,color:c1,fontWeight:700,marginBottom:2 }}><TruncPseudo pseudo={session.joueur1_pseudo} max={10} as="span"/></div>
                <div style={{ fontSize:24,fontWeight:900,color:lastV1.score === -1 ? "#ef4444" : "#fff",fontVariantNumeric:"tabular-nums" }}>
                  {lastV1.score === -1 ? <EmoText s="❌ Bust" size={20}/> : lastV1.score}
                </div>
              </div>
            )}
            {lastV2 && (
              <div style={{ background:"#000000aa",borderRadius:10,padding:"8px 10px",borderLeft:`3px solid ${c2}` }}>
                <div style={{ fontSize:10,color:c2,fontWeight:700,marginBottom:2 }}><TruncPseudo pseudo={session.joueur2_pseudo} max={10} as="span"/></div>
                <div style={{ fontSize:24,fontWeight:900,color:lastV2.score === -1 ? "#ef4444" : "#fff",fontVariantNumeric:"tabular-nums" }}>
                  {lastV2.score === -1 ? <EmoText s="❌ Bust" size={20}/> : lastV2.score}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══ MOMENTUM ═══ */}
      <div style={{
        background:`linear-gradient(135deg,${momentum.color}11,#0a0a14)`,
        border:`1px solid ${momentum.color}44`,
        borderRadius:10,padding:"7px 12px",marginBottom:10,
        display:"flex",alignItems:"center",justifyContent:"center",gap:6,
        fontSize:11,fontWeight:800,color:momentum.color,letterSpacing:.5,
      }}>
        <EmoIcon e={momentum.emoji} size={14} color={momentum.color}/>
        {momentum.label}
      </div>

      {/* ═══ MOMENTS CLÉS (highlights) ═══ */}
      {highlights.length > 0 && (
        <div style={{ marginBottom:10 }}>
          <div style={{ fontSize:9,fontWeight:900,color:"#94a3b8",letterSpacing:2,marginBottom:6,display:"flex",alignItems:"center",gap:4 }}><EmoIcon e="🏆" size={10}/>MOMENTS CLÉS</div>
          <div style={{ display:"flex",gap:6,overflowX:"auto",paddingBottom:4 }}>
            {highlights.slice(0,8).map((h,i) => (
              <div key={i} style={{
                flexShrink:0,
                background:`${h.color}15`,border:`1px solid ${h.color}55`,
                borderRadius:10,padding:"6px 10px",
                display:"flex",alignItems:"center",gap:5,
                whiteSpace:"nowrap",
              }}>
                <EmoIcon e={h.emoji} size={14} color={h.color}/>
                <span style={{ fontSize:10,fontWeight:700,color:h.color }}>{h.label}</span>
                <span style={{ fontSize:9,color:C.muted }}>· {h.pseudo}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ═══ RÉACTIONS compactes (compteurs) ═══ */}
      <div style={{ display:"flex",gap:5,marginBottom:12,flexWrap:"wrap" }}>
        {REACTIONS.map(r => {
          const count = reactions[r.type] || 0;
          return (
            <button key={r.type} onClick={()=>sendReaction(r.type)} style={{
              display:"flex",alignItems:"center",gap:4,
              background:count>0?"#1e1e30":"#0f0f18",
              border:`1px solid ${count>0?"#f9731644":"#1e1e30"}`,
              borderRadius:14,padding:"4px 10px",
              cursor:"pointer",transition:"all .15s",
              minHeight:30,touchAction:"manipulation",
            }}>
              <EmoIcon e={r.emoji} size={13} color={count>0?"#f97316":C.muted}/>
              <span style={{ fontSize:10,fontWeight:800,color:count>0?"#f97316":C.muted,fontVariantNumeric:"tabular-nums" }}>{count}</span>
            </button>
          );
        })}
      </div>

      {/* ═══ TABS ═══ */}
      <div style={{ display:"flex",background:"#0b0b16",border:"1px solid #1e1e30",borderRadius:12,padding:4,gap:2,marginBottom:14 }}>
        {tabBtn("volees","🎯 Manches")}
        {tabBtn("stats","📊 Stats")}
        {tabBtn("ai","📋 Résumé")}
        {tabBtn("comments","💬 Live",comments.length)}
      </div>

      {/* ══ MANCHES tab — repliable ══ */}
      {activeTab==="volees" && (
        <div>
          {manches.length===0 ? (
            <div style={{ textAlign:"center",padding:"32px 0",color:C.muted,fontSize:14 }}>
              <div style={{ fontSize:32,marginBottom:8 }}>⏳</div>
              En attente des premières volées…
            </div>
          ) : [...manches].map((manche, mi) => {
            const mancheNum = mi + 1;
            const isOpen = openManches.has(mi);
            const isCurrentManche = mi === manches.length - 1 && !manche.winner;
            const vM1 = manche.volees.filter(v=>v.joueur_id===session.joueur1_id);
            const vM2 = manche.volees.filter(v=>v.joueur_id===session.joueur2_id);
            const maxRows = Math.max(vM1.length, vM2.length);
            const toggle = () => setOpenManches(prev => {
              const next = new Set(prev);
              if (next.has(mi)) next.delete(mi); else next.add(mi);
              return next;
            });
            return (
              <div key={manche.id} style={{ marginBottom:10,border:`1px solid ${isCurrentManche?"#f9731644":"#1e1e30"}`,borderRadius:12,overflow:"hidden" }}>
                {/* Manche header cliquable */}
                <div onClick={toggle} style={{ background:isCurrentManche?"#1a0e00":"#0f0f1a",padding:"9px 14px",display:"flex",alignItems:"center",justifyContent:"space-between",cursor:"pointer",userSelect:"none",touchAction:"manipulation" }}>
                  <span style={{ fontSize:12,fontWeight:800,color:isCurrentManche?"#f97316":C.text,display:"flex",alignItems:"center",gap:6 }}>
                    <span style={{ fontSize:10,color:C.muted }}>{isOpen ? "▼" : "▶"}</span>
                    {isCurrentManche&&<span style={{ display:"inline-block",width:6,height:6,borderRadius:"50%",background:"#ef4444",animation:"livePulse 1.2s infinite" }}/>}
                    Manche {mancheNum}
                    {!manche.winner && !isCurrentManche && <span style={{ fontSize:10,color:C.muted,fontWeight:400 }}>· {vM1.length + vM2.length} volées</span>}
                    {isCurrentManche && <span style={{ fontSize:10,color:"#f97316",fontWeight:700,letterSpacing:1 }}>EN COURS</span>}
                  </span>
                  {manche.winner && (
                    <span style={{ fontSize:11,fontWeight:800,color:"#fbbf24",display:"flex",alignItems:"center",gap:4 }}>
                      <EmoIcon e="🏆" size={11} color="#fbbf24"/><TruncPseudo pseudo={manche.winner===1?session.joueur1_pseudo:session.joueur2_pseudo} max={11} as="span"/>
                    </span>
                  )}
                </div>
                {/* Contenu repliable */}
                {isOpen && (
                  <>
                    <div style={{ display:"grid",gridTemplateColumns:"1fr 40px 40px 1fr",gap:0,background:"#0b0b14",padding:"5px 14px",borderTop:"1px solid #1e1e30",borderBottom:"1px solid #1e1e30" }}>
                      <span style={{ fontSize:10,fontWeight:700,color:c1 }}>{session.joueur1_pseudo.slice(0,9)}</span>
                      <span style={{ fontSize:9,color:C.muted,textAlign:"center" }}>Score</span>
                      <span style={{ fontSize:9,color:C.muted,textAlign:"center" }}>Score</span>
                      <span style={{ fontSize:10,fontWeight:700,color:c2,textAlign:"right" }}>{session.joueur2_pseudo.slice(0,9)}</span>
                    </div>
                    {Array.from({length:maxRows}).map((_,ri)=>{
                      const v1 = vM1[ri], v2 = vM2[ri];
                      return (
                        <div key={ri} style={{ display:"grid",gridTemplateColumns:"1fr 40px 40px 1fr",gap:0,padding:"5px 14px",borderBottom:ri<maxRows-1?"1px solid #1a1a28":"none",background:ri%2===0?"transparent":"#ffffff03" }}>
                          <span style={{ fontSize:11,color:C.muted }}>{v1?v1.reste:""}</span>
                          <span style={{ fontSize:12,fontWeight:700,color:v1?volee_color(v1):"transparent",textAlign:"center" }}>{v1?(v1.score===-1?"💥":v1.score):""}</span>
                          <span style={{ fontSize:12,fontWeight:700,color:v2?volee_color(v2):"transparent",textAlign:"center" }}>{v2?(v2.score===-1?"💥":v2.score):""}</span>
                          <span style={{ fontSize:11,color:C.muted,textAlign:"right" }}>{v2?v2.reste:""}</span>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ══ STATS tab ══ */}
      {activeTab==="stats" && (
        <div style={{ background:"#0b0b16",border:"1px solid #1e1e30",borderRadius:16,padding:16 }}>
          {/* player name headers */}
          <div style={{ display:"flex",justifyContent:"space-between",marginBottom:16 }}>
            <div style={{ display:"flex",alignItems:"center",gap:6 }}>
              <FeedAvatar pseudo={session.joueur1_pseudo} size={28}/>
              <span style={{ fontSize:12,fontWeight:700,color:c1 }}>{session.joueur1_pseudo}</span>
            </div>
            <div style={{ display:"flex",alignItems:"center",gap:6,flexDirection:"row-reverse" }}>
              <FeedAvatar pseudo={session.joueur2_pseudo} size={28}/>
              <span style={{ fontSize:12,fontWeight:700,color:c2 }}>{session.joueur2_pseudo}</span>
            </div>
          </div>
          <StatCompare label="Moyenne" v1={typeof s1.moy==="number"?s1.moy.toFixed(1):s1.moy||0} v2={typeof s2.moy==="number"?s2.moy.toFixed(1):s2.moy||0} higherBetter={true} format={x=>x}/>
          <StatCompare label="Volées jouées" v1={s1.volees||vJ1.length} v2={s2.volees||vJ2.length} higherBetter={false}/>
          <StatCompare label="180s" v1={s1.nb180||0} v2={s2.nb180||0} higherBetter={true}/>
          <StatCompare label="Meilleur finish" v1={s1.max_finish||0} v2={s2.max_finish||0} higherBetter={true}/>
          <StatCompare label="Busts" v1={s1.busts||0} v2={s2.busts||0} higherBetter={false}/>
          <div style={{ marginTop:14,padding:"10px 12px",background:"#ffffff05",borderRadius:10 }}>
            <div style={{ fontSize:10,color:C.muted,marginBottom:6 }}>RESTE ACTUEL</div>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"baseline" }}>
              <span style={{ fontSize:28,fontWeight:900,color:c1 }}>{s1.reste!=null?s1.reste:"—"}</span>
              <span style={{ fontSize:11,color:C.muted }}>restant</span>
              <span style={{ fontSize:28,fontWeight:900,color:c2 }}>{s2.reste!=null?s2.reste:"—"}</span>
            </div>
          </div>
          {/* Heatmaps */}
          <div style={{ marginTop:14 }}>
            <div style={{ fontSize:10,color:C.muted,marginBottom:8 }}>5 DERNIÈRES VOLÉES</div>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
              <HeatmapStrip volees={vJ1}/>
              <HeatmapStrip volees={vJ2}/>
            </div>
          </div>
        </div>
      )}

      {/* ══ RÉSUMÉ tab ══ */}
      {activeTab==="ai" && (
        <div>
          {/* Synthèse globale */}
          {aiLines.length > 0 && (
            <div style={{ background:"linear-gradient(145deg,#0d0f1a,#14102a)",border:"1px solid #a78bfa33",borderRadius:14,padding:14,marginBottom:12 }}>
              <div style={{ display:"flex",alignItems:"center",gap:6,marginBottom:10 }}>
                <EmoIcon e="🤖" size={16} color="#a78bfa"/>
                <span style={{ fontWeight:800,fontSize:13,color:"#a78bfa" }}>Synthèse</span>
              </div>
              {aiLines.map((line,i)=>(
                <div key={i} style={{ padding:"7px 10px",marginBottom:5,background:"#ffffff08",borderRadius:8,fontSize:12,lineHeight:1.5,color:C.text }}>{line}</div>
              ))}
            </div>
          )}

          {/* Analyse volée par volée */}
          <div style={{ background:"#0b0b16",border:"1px solid #1e1e30",borderRadius:14,padding:14 }}>
            <div style={{ fontWeight:800,fontSize:13,color:C.text,marginBottom:12,display:"flex",alignItems:"center",gap:6 }}>
              <EmoIcon e="🎯" size={14}/><span>Analyse des 3 fléchettes</span>
              <span style={{ fontSize:10,color:C.muted,fontWeight:400,marginLeft:2 }}>— volée par volée</span>
            </div>
            {volees.length === 0 ? (
              <div style={{ color:C.muted,fontSize:13,textAlign:"center",padding:"20px 0" }}>
                <div style={{ marginBottom:6,display:"flex",justifyContent:"center" }}><EmoIcon e="📡" size={26} color={C.muted}/></div>
                En attente des premières volées…
              </div>
            ) : (
              <div style={{ display:"flex",flexDirection:"column",gap:6 }}>
                {[...volees].sort((a,b)=>(b.date||0)-(a.date||0)).map((v,i) => {
                  const pseudo = v.joueur_id === session.joueur1_id ? session.joueur1_pseudo : session.joueur2_pseudo;
                  const moy = v.joueur_id === session.joueur1_id ? (s1.moy||0) : (s2.moy||0);
                  const { emoji, text, color } = commentVolee(v, pseudo, moy);
                  return (
                    <div key={v.id||i} style={{ display:"flex",gap:8,alignItems:"flex-start",padding:"8px 10px",background:"#ffffff05",border:`1px solid ${color}28`,borderRadius:10 }}>
                      <span style={{ flexShrink:0,display:"inline-flex" }}><EmoIcon e={emoji} size={16} color={color}/></span>
                      <div style={{ flex:1,minWidth:0 }}>
                        <span style={{ fontSize:12,color,lineHeight:1.5 }}>{text}</span>
                        <div style={{ fontSize:9,color:C.muted,marginTop:2 }}>{tempsDepuis(v.date)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══ COMMENTS tab ══ */}
      {activeTab==="comments" && (
        <div style={{ display:"flex",flexDirection:"column",gap:10 }}>
          <div style={{ maxHeight:340,overflowY:"auto",display:"flex",flexDirection:"column",gap:8,paddingRight:4 }}>
            {comments.length===0 ? (
              <div style={{ color:C.muted,fontSize:13,textAlign:"center",padding:"32px 0" }}>
                <div style={{ marginBottom:8,display:"flex",justifyContent:"center" }}><EmoIcon e="💬" size={28} color={C.muted}/></div>
                Sois le premier à commenter !
              </div>
            ) : comments.map((c,i)=>(
              <div key={c.id||i} style={{ display:"flex",gap:8,alignItems:"flex-start" }}>
                <FeedAvatar photo={c.joueur_photo} pseudo={c.joueur_pseudo} size={30} onClick={()=>c.joueur_id&&setPage("profil-joueur-"+c.joueur_id)}/>
                <div style={{ background:"#12121e",border:"1px solid #1e1e30",borderRadius:12,padding:"7px 12px",flex:1,maxWidth:"100%" }}>
                  <span style={{ fontWeight:700,fontSize:11,color:"#f97316" }}>{c.joueur_pseudo} </span>
                  <span style={{ fontSize:13,color:C.text,wordBreak:"break-word" }}>{c.contenu}</span>
                  <div style={{ fontSize:9,color:C.muted,marginTop:4 }}>{tempsDepuis(c.date)}</div>
                </div>
              </div>
            ))}
            <div ref={commentsEndRef}/>
          </div>
          {joueur ? (
            <div style={{ display:"flex",gap:8,alignItems:"center",background:"#0b0b16",border:"1px solid #1e1e30",borderRadius:14,padding:"8px 10px" }}>
              <FeedAvatar photo={joueur.photo} pseudo={joueur.pseudo} size={28}/>
              <input value={comment} onChange={e=>setComment(e.target.value)} onKeyDown={e=>e.key==="Enter"&&sendComment()} placeholder="Commenter le match…" maxLength={200}
                style={{ flex:1,background:"transparent",border:"none",color:C.text,fontSize:13,outline:"none",fontFamily:"inherit" }}/>
              <button onClick={sendComment} disabled={!comment.trim()} style={{ background:comment.trim()?"#f97316":"#1e1e30",border:"none",borderRadius:10,padding:"7px 14px",color:comment.trim()?"#fff":C.muted,cursor:comment.trim()?"pointer":"default",fontWeight:700,fontSize:12,transition:"all .15s",flexShrink:0 }}>
                Envoyer
              </button>
            </div>
          ) : (
            <div style={{ color:C.muted,fontSize:12,textAlign:"center",padding:"8px 0" }}>
              <span style={{ color:"#f97316",cursor:"pointer",fontWeight:700 }} onClick={()=>setPage("connexion")}>Connecte-toi</span> pour commenter
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Vue LIVE d'un TOURNOI : les matchs du tournoi en cours (réutilise le live du comptoir)
const TournoiLiveView = ({ tournoiId, joueur, setPage }) => {
  const [rowIds, setRowIds] = useState([]);
  const [tournoiNom, setTournoiNom] = useState("");
  const [sessions, setSessions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    sb(`tournois_potes_joueurs?tournoi_id=eq.${tournoiId}&select=id`).then(r => setRowIds((r||[]).map(x=>String(x.id)))).catch(()=>{});
    sb(`tournois_potes?id=eq.${tournoiId}&select=nom`).then(r => setTournoiNom(r?.[0]?.nom||"")).catch(()=>{});
  }, [tournoiId]);

  useEffect(() => {
    if (!rowIds.length) { setLoading(false); return; }
    let cancelled = false;
    const load = async () => {
      try {
        const inList = rowIds.join(",");
        const data = await sb(`live_sessions?statut=eq.en_cours&or=(joueur1_id.in.(${inList}),joueur2_id.in.(${inList}))&order=debut.desc`).catch(()=>[]);
        const now = Date.now();
        const fresh = (data||[]).filter(s => (now-(s.debut||now)) < 2*60*60*1000);
        if (!cancelled) { setSessions(fresh); setLoading(false); }
      } catch(e) { if (!cancelled) setLoading(false); }
    };
    load();
    const iv = setInterval(load, 8000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [rowIds]);

  if (selected) return <LiveMatchView session={selected} joueur={joueur} setPage={setPage} onBack={()=>setSelected(null)}/>;

  return (
    <div style={{ maxWidth:700, margin:"0 auto", padding:"24px 16px" }}>
      <style>{`@keyframes livePulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.3;transform:scale(1.5)}}`}</style>
      <button onClick={()=>setPage("tournoi-potes-"+tournoiId)} style={{ background:"none", border:"none", color:"#94a3b8", cursor:"pointer", fontSize:14, padding:0, marginBottom:14 }}>← Retour au tournoi</button>
      <h1 style={{ fontWeight:800, fontSize:22, marginBottom:4, display:"flex", alignItems:"center", gap:9 }}>
        <span style={{ width:10,height:10,borderRadius:"50%",background:"#ef4444",boxShadow:"0 0 10px #ef4444",animation:"livePulse 1.4s infinite",display:"inline-block",flexShrink:0 }}/>
        Live {tournoiNom?`— ${tournoiNom}`:""}
      </h1>
      <p style={{ color:"#94a3b8", fontSize:13, marginBottom:20 }}>Suis les matchs du tournoi en direct 🎯</p>
      {loading ? <p style={{ color:"#64748b", textAlign:"center", padding:30 }}>Chargement…</p>
        : sessions.length === 0
          ? <div style={{ textAlign:"center", padding:"48px 16px", color:"#64748b" }}>
              <div style={{ fontSize:44, marginBottom:12 }}>📺</div>
              <div style={{ fontWeight:700, fontSize:15, color:"#94a3b8" }}>Aucun match en direct pour l'instant</div>
              <div style={{ fontSize:13, marginTop:6, lineHeight:1.5 }}>Les matchs apparaîtront ici<br/>dès que les joueurs les lanceront.</div>
            </div>
          : <>
              <div style={{ fontSize:12, color:"#ef4444", fontWeight:700, marginBottom:12 }}>🔴 {sessions.length} match{sessions.length>1?"s":""} en direct</div>
              {sessions.map(s => <LiveMatchCard key={s.id} session={s} onClick={()=>setSelected(s)} setPage={setPage}/>)}
            </>}
    </div>
  );
};

const PageLive = ({ joueur, setPage }) => {
  const [sessions, setSessions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [amiIds, setAmiIds] = useState([]);
  const [filter, setFilter] = useState("tous");
  const [sort, setSort] = useState("recent");

  useEffect(() => {
    if (!joueur?.id) { setLoading(false); return; }
    Promise.all([
      sb(`amis?joueur_id=eq.${joueur.id}&statut=eq.accepte&select=ami_id`).catch(()=>[]),
      sb(`amis?ami_id=eq.${joueur.id}&statut=eq.accepte&select=joueur_id`).catch(()=>[]),
    ]).then(([a,b]) => {
      const ids = [joueur.id,...(a||[]).map(x=>x.ami_id),...(b||[]).map(x=>x.joueur_id)].filter((v,i,arr)=>arr.indexOf(v)===i);
      setAmiIds(ids);
    });
  }, [joueur?.id]);

  useEffect(() => {
    if (!amiIds.length) return;
    let cancelled = false;
    const STALE_MS = 2 * 60 * 60 * 1000; // 2 heures sans activité → session zombie
    const load = async () => {
      try {
        const inList = amiIds.join(",");
        const data = await sb(`live_sessions?statut=eq.en_cours&or=(joueur1_id.in.(${inList}),joueur2_id.in.(${inList}))&order=debut.desc`).catch(()=>[]);
        const now = Date.now();
        const fresh = (data||[])
          .filter(s => (now - (s.debut||now)) < STALE_MS)
          // Un match contre un BOT ne doit s'afficher en live QUE pour le vrai joueur humain
          // (sinon l'ami simulé — et tout son réseau — verrait un faux "live" à son nom).
          .filter(s => {
            if (!s.bot_side) return true;
            const humainId = String(s.bot_side === 1 ? s.joueur2_id : s.joueur1_id);
            return humainId === String(joueur?.id);
          });
        const stale = (data||[]).filter(s => (now - (s.debut||now)) >= STALE_MS);

        // Auto-cleanup : toute session en_cours depuis +2h est une zombie → on la passe en "abandonne".
        // N'importe quel client qui la voit la nettoie (plus seulement son propriétaire), pour purger la base.
        for (const z of stale) {
          sb(`live_sessions?id=eq.${z.id}`, { method:"PATCH", body:JSON.stringify({ statut:"abandonne" }), prefer:"return=minimal" }).catch(()=>{});
        }

        if (!cancelled) { setSessions(fresh); setLoading(false); }
      } catch(e) { if (!cancelled) setLoading(false); }
    };
    load();
    const iv = setInterval(load, 10000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [amiIds, joueur?.id]);

  if (selected) return <LiveMatchView session={selected} joueur={joueur} setPage={setPage} onBack={()=>setSelected(null)}/>;

  const filtered = sessions
    .filter(s => filter==="tous" || s.mode===filter)
    .sort((a,b) => {
      if (sort==="serre") return Math.abs((a.score1||0)-(a.score2||0)) - Math.abs((b.score1||0)-(b.score2||0));
      if (sort==="drix") return ((b.joueur1_drix||1000)+(b.joueur2_drix||1000))-((a.joueur1_drix||1000)+(a.joueur2_drix||1000));
      return (b.debut||0)-(a.debut||0);
    });

  return (
    <div>
      <div style={{ display:"flex",gap:6,marginBottom:14,flexWrap:"wrap",alignItems:"center" }}>
        {["tous","501","301","Cricket"].map(f=>(
          <button key={f} onClick={()=>setFilter(f)} style={{ background:filter===f?"#ef444422":"#1a1a1a",border:`1px solid ${filter===f?"#ef4444":"#2a2a2a"}`,color:filter===f?"#ef4444":C.muted,borderRadius:8,padding:"5px 12px",fontSize:12,fontWeight:700,cursor:"pointer" }}>
            {f==="tous"?"Tous":f}
          </button>
        ))}
        <select value={sort} onChange={e=>setSort(e.target.value)} style={{ marginLeft:"auto",background:"#1a1a1a",border:`1px solid #2a2a2a`,color:C.text,borderRadius:8,padding:"5px 10px",fontSize:12 }}>
          <option value="recent">Plus récent</option>
          <option value="serre">Plus serré</option>
          <option value="drix">Plus haut niveau</option>
        </select>
      </div>
      {loading ? (
        <div style={{ textAlign:"center",color:C.muted,padding:48,display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}><EmoIcon e="⏳" size={14}/>Chargement…</div>
      ) : filtered.length===0 ? (
        <div style={{ textAlign:"center",padding:"48px 16px" }}>
          <div style={{ marginBottom:12,display:"flex",justifyContent:"center" }}><EmoIcon e="🎯" size={48} color={C.accent}/></div>
          <div style={{ fontWeight:700,fontSize:18,marginBottom:8 }}>Aucun match en cours</div>
          <div style={{ fontSize:13,color:C.muted,lineHeight:1.6 }}>Les parties de tes amis apparaissent ici en temps réel dès qu'ils lancent le scoreur.</div>
        </div>
      ) : filtered.map(s=>(
        <LiveMatchCard key={s.id} session={s} onClick={()=>setSelected(s)} setPage={setPage}/>
      ))}
    </div>
  );
};

// ── PAGE COMMUNAUTÉ ────────────────────────────────────────────────────────────
// ── ACTUALITÉ : j'aime + commentaires REÇUS sur MES cartes du Comptoir ───────
// Rien n'est stocké : on relit wall_likes / wall_comments et, pour chaque carte
// touchée, on regarde si elle me concerne. Conséquence heureuse : aimer, retirer
// son j'aime puis re-aimer ne fabrique JAMAIS 3 notifications — il n'y a qu'une
// ligne en base, donc qu'une notification.
//
// ⚠️ `ref_id` désigne une carte du fil, mais il peut venir de 4 TABLES différentes
// et AUCUNE colonne ne dit laquelle. On sonde donc dans l'ordre, et on ne redemande
// que ce qui n'a pas encore été résolu (le sondage tourne toutes les 45 s).
// ⚠️ PIÈGE : ne PAS écrire `new Map()` dans ce fichier. L'icône `Map` de lucide-react est
// importée en haut (ligne 3) et masque le Map natif → « Map is not a constructor », page
// blanche au chargement, que ni le build ni le lint ne voient. On utilise donc des objets.
const _cacheCartes = {};   // "joueurId|refId" → { kind, label } ou null (= pas à moi)

// Le vrai type d'une publication est caché dans le préfixe de `contenu`.
const kindDuContenu = (contenu) => {
  const c = contenu || "";
  if (c.startsWith("__CHRONO_SCOREUR__|") || c.startsWith("__CHRONO__|")) return "speedrun";
  if (c.startsWith("__BADGE__|")) return "badge";
  if (c.startsWith(PREFIXE_PARTIE)) return "partie";
  return "post";
};

const resoudreCartes = async (refIds, joueurId) => {
  const cle = (id) => joueurId + "|" + id;
  const inconnus = [...new Set(refIds)].filter(id => !(cle(id) in _cacheCartes));
  if (inconnus.length) {
    const reste = new Set(inconnus);
    // ⚠️ Une sonde qui ÉCHOUE (réseau coupé, 503…) ne veut pas dire « pas à moi ». Mettre
    // null en cache ferait passer ma propre carte pour celle d'un autre jusqu'au
    // rechargement (et fabriquerait une fausse « réponse »). On note l'échec, et ce qui
    // n'a pas été reconnu n'est PAS mis en cache : on réessaiera au passage suivant.
    let echec = false;
    const sonde = (p) => p.catch(() => { echec = true; return []; });
    // Les ids par paquets de 60 : avec des centaines de j'aime, un seul `id=in.(…)` ferait une
    // adresse de plusieurs dizaines de Ko, refusée par le serveur.
    const parPaquets = async (ids, url) => {
      const pq = [];
      for (let i = 0; i < ids.length; i += 60) pq.push(ids.slice(i, i + 60));
      return (await Promise.all(pq.map(p => sonde(sb(url(p.join(","))))))).flat();
    };
    const poseMatch = (id, d) => _cacheCartes[cle(id)] = (
      (d.challenger_id === joueurId || d.defie_id === joueurId)
        ? { kind:"match", label: d.challenger_id === joueurId ? d.defie_pseudo : d.challenger_pseudo }
        : null);

    // a) carte de match reconstruite directement depuis la table duels
    if (reste.size) {
      const duels = await parPaquets([...reste], (ids) => `duels?id=in.(${ids})&select=id,challenger_id,challenger_pseudo,defie_id,defie_pseudo`);
      (duels||[]).forEach(d => { reste.delete(d.id); poseMatch(d.id, d); });
    }

    // b) publication du mur. Les cartes « __DUEL__ » sont mises de côté : le post
    //    appartient au VAINQUEUR, mais le perdant est concerné par le match lui aussi.
    const postsDuel = [];
    if (reste.size) {
      // surtout PAS select=* : la colonne image_url contient des photos en base64.
      const posts = await parPaquets([...reste], (ids) => `wall_posts?id=in.(${ids})&select=id,joueur_id,contenu`);
      (posts||[]).forEach(p => {
        reste.delete(p.id);
        if ((p.contenu||"").startsWith("__DUEL__|")) postsDuel.push(p);
        else _cacheCartes[cle(p.id)] = (p.joueur_id === joueurId ? { kind:kindDuContenu(p.contenu), label:"" } : null);
      });
    }

    // c) les deux joueurs d'un match. On passe par le duel_id du JSON, JAMAIS par les
    //    pseudos : un joueur qui se renomme casserait la reconnaissance.
    if (postsDuel.length) {
      const parDuel = {};
      postsDuel.forEach(p => {
        try {
          const d = JSON.parse(p.contenu.slice(9));
          // un match contre un bot n'a pas de duel_id : seul l'auteur est concerné
          if (d && d.duel_id) parDuel[d.duel_id] = p.id;
          else _cacheCartes[cle(p.id)] = (p.joueur_id === joueurId ? { kind:"match", label:(d && d.botNom) || "" } : null);
        } catch(e) { _cacheCartes[cle(p.id)] = (p.joueur_id === joueurId ? { kind:"match", label:"" } : null); }
      });
      if (Object.keys(parDuel).length) {
        const ds = await parPaquets(Object.keys(parDuel), (ids) => `duels?id=in.(${ids})&select=id,challenger_id,challenger_pseudo,defie_id,defie_pseudo`);
        const vus = new Set();
        (ds||[]).forEach(d => { vus.add(d.id); poseMatch(parDuel[d.id], d); });
        if (!echec) Object.entries(parDuel).forEach(([duelId, postId]) => { if (!vus.has(duelId)) _cacheCartes[cle(postId)] = null; });
      }
    }

    // d) palier DRIX / entraînement, puis présence au bar
    if (reste.size) {
      const mv = await parPaquets([...reste], (ids) => `drix_mouvements?id=in.(${ids})&joueur_id=eq.${joueurId}&select=id,adversaire_pseudo`);
      (mv||[]).forEach(m => { reste.delete(m.id); _cacheCartes[cle(m.id)] = ({ kind: m.adversaire_pseudo === "Comptage de finish" ? "training" : "drix", label:"" }); });
    }
    if (reste.size) {
      const pr = await parPaquets([...reste], (ids) => `presences?id=in.(${ids})&joueur_id=eq.${joueurId}&select=id`);
      (pr||[]).forEach(p => { reste.delete(p.id); _cacheCartes[cle(p.id)] = ({ kind:"presence", label:"" }); });
    }

    // e) j'aime posé sur un COMMENTAIRE (`ref_id` = l'id du commentaire). Ce n'est pas une carte
    //    du fil : on note la carte PARENTE dans `cible`, sinon toucher la notification chercherait
    //    une carte qui n'existe pas. Sondé en dernier pour ne rien changer aux cas d'avant.
    if (reste.size) {
      const coms = await parPaquets([...reste], (ids) => `wall_comments?id=in.(${ids})&select=id,ref_id,joueur_id`);
      (coms||[]).forEach(c => {
        reste.delete(c.id);
        _cacheCartes[cle(c.id)] = (c.joueur_id === joueurId ? { kind:"commentaire", label:"", cible:c.ref_id } : null);
      });
    }

    // Tout ce qui reste ne me concerne pas (ou la carte a été supprimée) : on le
    // mémorise aussi, sinon on la redemanderait à chaque sondage.
    if (!echec) reste.forEach(id => _cacheCartes[cle(id)] = (null));
  }
  // null = « on SAIT que ce n'est pas à moi » ; undefined = « pas encore su » (sonde ratée).
  // Les j'aime et commentaires testent `if (c)` : pour eux les deux reviennent au même.
  const out = {};
  [...new Set(refIds)].forEach(id => { out[id] = (cle(id) in _cacheCartes) ? (_cacheCartes[cle(id)] || null) : undefined; });
  return out;
};

// ── De quelle carte parle une réponse ? (« la publication de Tribs », « le match A vs B ») ──
// Seulement pour les cartes des AUTRES où j'ai commenté : les miennes sont déjà décrites
// par resoudreCartes. Même sondage en cascade (5 tables possibles, aucune colonne ne dit
// laquelle), avec un cache : la page ne redemande jamais deux fois la même carte.
// Chaque joueur d'une carte : { id, pseudo, bot? }. Un bot n'est JAMAIS reconnu par son
// pseudo : « Affronte son bot » lui donne le vrai pseudo d'un ami.
const _cacheDescr = {};   // refId → { genre:"match"|"pub"|"asso", joueurs:[…], asso_slug? } ou null
const decrireCartes = async (refIds) => {
  const inconnus = [...new Set(refIds)].filter(id => !(id in _cacheDescr));
  if (inconnus.length) {
    let echec = false;   // même règle que resoudreCartes : une sonde ratée ne fige rien en cache
    const sonde = (p) => p.catch(() => { echec = true; return []; });
    const reste = new Set(inconnus);
    const parPaquets = async (ids, url) => {
      const pq = [];
      for (let k = 0; k < ids.length; k += 60) pq.push(ids.slice(k, k + 60));
      return (await Promise.all(pq.map(p => sonde(sb(url(p.join(","))))))).flat();
    };
    const lesDeux = (d) => [{ id:d.challenger_id, pseudo:d.challenger_pseudo }, { id:d.defie_id, pseudo:d.defie_pseudo }];
    if (reste.size) {
      const ds = await parPaquets([...reste], (ids) => `duels?id=in.(${ids})&select=id,challenger_id,challenger_pseudo,defie_id,defie_pseudo`);
      (ds||[]).forEach(d => { reste.delete(d.id); _cacheDescr[d.id] = { genre:"match", joueurs:lesDeux(d) }; });
    }
    if (reste.size) {
      // surtout PAS select=* : image_url contient des photos en base64.
      const ps = await parPaquets([...reste], (ids) => `wall_posts?id=in.(${ids})&select=id,joueur_id,joueur_pseudo,contenu`);
      const parDuel = {};   // duel_id → { post, repli } : les deux joueurs viennent de la table duels
      (ps||[]).forEach(p => {
        reste.delete(p.id);
        if (!(p.contenu||"").startsWith("__DUEL__|")) { _cacheDescr[p.id] = { genre:"pub", joueurs:[{ id:p.joueur_id, pseudo:p.joueur_pseudo }] }; return; }
        let d = null; try { d = JSON.parse(p.contenu.slice(9)); } catch { /* carte illisible : noms de repli */ }
        if (d?.bot || d?.botNom) {
          // Match contre un bot : publié par l'HUMAIN, qu'il ait gagné OU perdu.
          _cacheDescr[p.id] = { genre:"match", joueurs:[{ id:p.joueur_id, pseudo:p.joueur_pseudo }, { id:null, pseudo:d?.botNom || "le bot", bot:true }] };
          return;
        }
        // Match entre deux joueurs : publié par le vainqueur ; le perdant n'a que son nom dans le JSON.
        const repli = [{ id:p.joueur_id, pseudo:d?.winner?.nom || p.joueur_pseudo }, { id:null, pseudo:d?.loser?.nom || "" }].filter(j => j.pseudo);
        if (d?.duel_id) parDuel[d.duel_id] = { post:p.id, repli };
        else _cacheDescr[p.id] = { genre:"match", joueurs:repli };
      });
      const idsDuels = Object.keys(parDuel);
      if (idsDuels.length) {
        const ds = await parPaquets(idsDuels, (ids) => `duels?id=in.(${ids})&select=id,challenger_id,challenger_pseudo,defie_id,defie_pseudo`);
        const vus = new Set();
        (ds||[]).forEach(d => { vus.add(d.id); _cacheDescr[parDuel[d.id].post] = { genre:"match", joueurs:lesDeux(d) }; });
        // Duel effacé : on garde les noms écrits dans la carte.
        if (!echec) idsDuels.forEach(id => { if (!vus.has(id)) _cacheDescr[parDuel[id].post] = { genre:"match", joueurs:parDuel[id].repli }; });
      }
    }
    if (reste.size) {
      // Les annonces de club ont leurs commentaires dans la MÊME table que le Comptoir.
      const an = await parPaquets([...reste], (ids) => `asso_posts?id=in.(${ids})&select=id,asso_slug,joueur_id,joueur_pseudo`);
      (an||[]).forEach(a => { reste.delete(a.id); _cacheDescr[a.id] = { genre:"asso", asso_slug:a.asso_slug, joueurs:[{ id:a.joueur_id, pseudo:a.joueur_pseudo }] }; });
    }
    if (reste.size) {
      const mv = await parPaquets([...reste], (ids) => `drix_mouvements?id=in.(${ids})&select=id,joueur_id,joueur_pseudo`);
      (mv||[]).forEach(m => { reste.delete(m.id); _cacheDescr[m.id] = { genre:"pub", joueurs:[{ id:m.joueur_id, pseudo:m.joueur_pseudo }] }; });
    }
    if (reste.size) {
      const pr = await parPaquets([...reste], (ids) => `presences?id=in.(${ids})&select=id,joueur_id,joueur_pseudo`);
      (pr||[]).forEach(p => { reste.delete(p.id); _cacheDescr[p.id] = { genre:"pub", joueurs:[{ id:p.joueur_id, pseudo:p.joueur_pseudo }] }; });
    }
    if (!echec) reste.forEach(id => { _cacheDescr[id] = null; });   // introuvable : « une publication que tu as commentée »
  }
  const out = {};
  [...new Set(refIds)].forEach(id => { out[id] = _cacheDescr[id] || null; });
  return out;
};

// « sur la publication de Tribs, que tu as commentée » ; « sur sa publication » quand c'est
// l'auteur qui répond ; « sur son match contre Beub » pour un joueur du match ; « ta / ton »
// si la carte est à moi (cas rare : elle n'avait pas encore été reconnue comme mienne).
const surQuoi = (n, moiId) => {
  const d = n.cible;
  if (!d || !d.joueurs?.length) return <>sur une publication que tu as commentée</>;
  const estLui = (j) => (j.id ? j.id === n.from_id : (!j.bot && j.pseudo === n.from_pseudo));
  const moi = d.joueurs.find(j => j.id && moiId && j.id === moiId);
  const lui = d.joueurs.find(estLui);
  if (d.genre === "asso") {
    if (moi) return <>sur ton annonce, que tu as commentée</>;
    if (lui) return <>sur son annonce du club, que tu as commentée</>;
    return <>sur l'annonce de <b>{d.joueurs[0].pseudo}</b>, que tu as commentée</>;
  }
  if (d.genre === "match") {
    const contre = (x) => d.joueurs.find(j => j !== x)?.pseudo;
    if (moi) { const a = contre(moi); return <>sur ton match{a ? <> contre <b>{a}</b></> : null}, que tu as commenté</>; }
    if (lui) { const a = contre(lui); return <>sur son match{a ? <> contre <b>{a}</b></> : null}, que tu as commenté</>; }
    return <>sur le match <b>{d.joueurs.map(j => j.pseudo).join(" vs ")}</b>, que tu as commenté</>;
  }
  if (moi) return <>sur ta publication, que tu as commentée</>;
  if (lui) return <>sur sa publication, que tu as commentée</>;
  return <>sur la publication de <b>{d.joueurs[0].pseudo}</b>, que tu as commentée</>;
};

// `leger` : le sondage de fond ne compte que des dates, il n'a pas besoin des photos
// des commentateurs (du base64 entier à chaque fois).
const fetchActuNotifs = async (joueurId, { leger = false, assoSlug = null } = {}) => {
  if (!joueurId) return [];
  const depuis = Date.now() - 30*24*3600*1000;   // au-delà de 30 jours ce n'est plus une « actualité »
  // Sans la photo (≈ 40 Ko de base64 chacune) : la page charge ensuite les photos des seuls
  // auteurs affichés (PageActualite), par paquets.
  const champsCom = `id,ref_id,joueur_id,joueur_pseudo,contenu,date`;
  // Les annonces du club ne se « résolvent » pas comme les autres : il n'y a rien à sonder,
  // on est concerné si on est membre du club, point. D'où la requête à part, faite seulement
  // si le joueur appartient à un club. `catch` silencieux : tant que la table `asso_posts`
  // n'existe pas, la cloche doit continuer à afficher le reste.
  // La page lit TOUS les j'aime / commentaires des 30 jours (page par page : le serveur coupe à
  // 1000) ; avant, 200 seulement → les j'aime de plus de ~25 jours manquaient. Le sondage de fond
  // de la cloche (`leger`) garde les 200 plus récents : il ne compte que ce qui est nouveau.
  const lire = (chemin) => leger ? sb(`${chemin}&limit=200`) : sbToutes(chemin);
  const [likes, comments, annonces] = await Promise.all([
    lire(`wall_likes?date=gt.${depuis}&order=date.desc,id.desc&select=id,ref_id,joueur_id,joueur_pseudo,date`).catch(()=>[]),
    lire(`wall_comments?date=gt.${depuis}&order=date.desc,id.desc&select=${champsCom}`).catch(()=>[]),
    assoSlug
      ? sb(`asso_posts?asso_slug=eq.${encodeURIComponent(assoSlug)}&date=gt.${depuis}&order=date.desc&limit=50&select=id,asso_slug,joueur_id,joueur_pseudo,contenu,date${leger ? "" : ",joueur_photo"}`).catch(()=>[])
      : Promise.resolve([]),
  ]);
  const notifsAsso = (annonces || [])
    .filter(a => a && a.joueur_id && a.joueur_id !== joueurId)   // on ne se notifie pas soi-même
    .map(a => ({ id:"a_"+a.id, type:"asso", from_id:a.joueur_id, from_pseudo:a.joueur_pseudo,
      from_photo:a.joueur_photo, contenu:a.contenu, date:a.date, asso_slug:a.asso_slug }));
  // On écarte d'emblée ses propres actions (on ne se notifie pas soi-même) et les
  // cartes synthétiques « __syn… », qui ne sont ni aimables ni retrouvables.
  const garde = (x) => x && x.joueur_id && x.joueur_id !== joueurId && x.ref_id && !String(x.ref_id).startsWith("__syn");
  const ls = (likes||[]).filter(garde), cs = (comments||[]).filter(garde);
  if (!ls.length && !cs.length) return notifsAsso.sort((a,b) => (b.date||0) - (a.date||0));
  const cartes = await resoudreCartes([...ls, ...cs].map(x => x.ref_id), joueurId);
  const notifs = [...notifsAsso];
  // `c.cible` : pour un j'aime sur un commentaire, la carte à ouvrir est la carte parente.
  ls.forEach(l => { const c = cartes[l.ref_id]; if (c) notifs.push({ id:"l_"+l.ref_id+"_"+l.joueur_id, type:"like", from_id:l.joueur_id, from_pseudo:l.joueur_pseudo, date:l.date, ref_id:c.cible||l.ref_id, kind:c.kind, label:c.label }); });
  cs.forEach(c0 => { const c = cartes[c0.ref_id]; if (c) notifs.push({ id:"c_"+(c0.id||c0.ref_id+"_"+c0.joueur_id+"_"+c0.date), type:"comment", from_id:c0.joueur_id, from_pseudo:c0.joueur_pseudo, from_photo:c0.joueur_photo, contenu:c0.contenu, date:c0.date, ref_id:c0.ref_id, kind:c.kind, label:c.label }); });

  // ── RÉPONSES dans une conversation où j'ai commenté ──
  // Un commentaire d'un autre, sur une carte dont on SAIT qu'elle n'est pas à moi (null ;
  // undefined = pas encore reconnue, on attend le passage suivant). Si elle est à moi, c'est
  // déjà « a commenté ta publication » juste au-dessus : jamais deux lignes pour un même
  // commentaire. Et seulement s'il est posté APRÈS mon premier commentaire sur cette carte :
  // ce qui était déjà là quand j'ai commenté, je l'ai lu.
  const autres = cs.filter(c0 => cartes[c0.ref_id] === null);
  if (autres.length) {
    // Mes commentaires, mais seulement sur CES cartes : le résultat est exact (le vrai premier
    // commentaire, même très ancien) et petit. Par paquets de 60 : l'URL reste courte.
    const ids = [...new Set(autres.map(c0 => c0.ref_id))];
    const paquets = [];
    for (let i = 0; i < ids.length; i += 60) paquets.push(ids.slice(i, i + 60));
    const mesComs = (await Promise.all(paquets.map(pq =>
      sb(`wall_comments?joueur_id=eq.${joueurId}&ref_id=in.(${pq.join(",")})&select=ref_id,date`).catch(()=>[])))).flat();
    const monPremier = {};   // ref_id → date de mon premier commentaire sur la carte
    mesComs.forEach(m => { if (m?.ref_id && (!(m.ref_id in monPremier) || (m.date||0) < monPremier[m.ref_id])) monPremier[m.ref_id] = m.date || 0; });
    const reponses = autres.filter(c0 => (c0.ref_id in monPremier) && (c0.date||0) > monPremier[c0.ref_id]);
    // Le nom de la carte (« la publication de Tribs ») : seulement pour la page, pas pour le
    // sondage de fond qui ne compte que des dates.
    const descr = (!leger && reponses.length) ? await decrireCartes(reponses.map(c0 => c0.ref_id)) : {};
    reponses.forEach(c0 => notifs.push({ id:"r_"+(c0.id||c0.ref_id+"_"+c0.joueur_id+"_"+c0.date), type:"reply",
      from_id:c0.joueur_id, from_pseudo:c0.joueur_pseudo, from_photo:c0.joueur_photo, contenu:c0.contenu,
      date:c0.date, ref_id:c0.ref_id, cible: descr[c0.ref_id] || null }));
  }

  notifs.sort((a,b) => (b.date||0) - (a.date||0));
  return notifs;
};

// Ce qu'on lit dans « X a aimé … ». `label` n'est utilisé que pour un match.
const NOM_CARTE = { match:"ton match", speedrun:"ton speed run", badge:"ton badge", partie:"ta partie", post:"ta publication", drix:"ton palier DRIX", training:"ton entraînement", presence:"ta présence au bar", commentaire:"ton commentaire" };

const PageActualite = ({ joueur, setPage, onOuvrirAsso }) => {
  const [notifs, setNotifs] = useState([]);
  const [photos, setPhotos] = useState({});
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!joueur?.id) { setLoading(false); return; }
    let alive = true;
    (async () => {
      const ns = await fetchActuNotifs(joueur.id, { assoSlug: joueur.asso_slug || null });
      if (!alive) return;
      setNotifs(ns);
      // Photos des auteurs (j'aime, commentaires, réponses), par paquets de 60 ids
      const auteurs = [...new Set(ns.filter(n => !n.from_photo).map(n => n.from_id).filter(Boolean))];
      if (auteurs.length) {
        const paquets = [];
        for (let i = 0; i < auteurs.length; i += 60) paquets.push(auteurs.slice(i, i + 60));
        const ph = (await Promise.all(paquets.map(pq => sb(`joueurs?id=in.(${pq.join(",")})&select=id,photo`).catch(()=>[])))).flat();
        const pm = {}; (ph||[]).forEach(p=>{ pm[p.id]=p.photo; }); if (alive) setPhotos(pm);
      }
      if (alive) setLoading(false);
      try { localStorage.setItem("dp_actu_lastseen", String(Date.now())); } catch(e){ /* ignore */ }
      if (window.dpActuSeen) window.dpActuSeen();
    })();
    return () => { alive = false; };
  }, [joueur?.id, joueur?.asso_slug]);

  if (!joueur) return <div style={{ textAlign:"center", padding:60 }}><p style={{ color:C.muted, marginBottom:14 }}>Connecte-toi pour voir ton actualité.</p><Btn onClick={()=>setPage("connexion")}>Se connecter</Btn></div>;

  return (
    <div style={{ maxWidth:640, margin:"0 auto", padding:"16px 16px 40px" }}>
      <h1 style={{ fontWeight:900, fontSize:22, marginBottom:4, display:"flex", alignItems:"center", gap:8 }}><Bell size={20} color={C.accent}/> Actualité</h1>
      <p style={{ color:C.muted, fontSize:13, marginBottom:20 }}>Les j'aime et commentaires reçus sur tes cartes du Comptoir, les réponses dans les conversations où tu as commenté, et les annonces de ton club. Touche une ligne pour aller voir.</p>
      {loading ? <div style={{ textAlign:"center", padding:40, color:C.muted, fontSize:13 }}>Chargement…</div>
       : notifs.length === 0 ? <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:24, textAlign:"center", color:C.muted, fontSize:14, lineHeight:1.6 }}>Rien pour l'instant.<br/>Joue des matchs : ils apparaissent dans le Comptoir et tes amis pourront les aimer et les commenter. 🎯</div>
       : (
        <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
          {notifs.map(n => (
            <div key={n.id} onClick={()=>{
                // Une annonce de club n'est pas une carte du Comptoir : elle s'ouvre sur la
                // fiche du club, qui a besoin du slug ET du changement de page.
                if (n.type === "asso") { if (n.asso_slug && onOuvrirAsso) onOuvrirAsso(n.asso_slug); return; }
                // Une réponse sous une annonce de club : même chemin, la fiche du club.
                if (n.type === "reply" && n.cible?.genre === "asso") { if (n.cible.asso_slug && onOuvrirAsso) onOuvrirAsso(n.cible.asso_slug); return; }
                if (n.ref_id) setPage("communaute-"+n.ref_id); else if (n.from_id) setPage("profil-joueur-"+n.from_id);
              }} style={{ display:"flex", gap:12, alignItems:"flex-start", background:C.card, border:`1px solid ${C.border}`, borderRadius:12, padding:"12px 14px", cursor:(n.ref_id||n.from_id||n.asso_slug)?"pointer":"default" }}>
              <div style={{ position:"relative", flexShrink:0 }}>
                <FeedAvatar photo={n.from_photo || photos[n.from_id]} pseudo={n.from_pseudo} size={40}/>
                <div style={{ position:"absolute", bottom:-3, right:-3, width:20, height:20, borderRadius:"50%", background:n.type==="like"?"#f97316":n.type==="asso"?"#f59e0b":n.type==="reply"?"#3b82f6":"#7c3aed", display:"flex", alignItems:"center", justifyContent:"center", border:`2px solid ${C.card}` }}>
                  {n.type==="like" ? <ThumbsUp size={11} color="#fff"/> : n.type==="asso" ? <Megaphone size={11} color="#fff"/> : <MessageCircle size={11} color="#fff"/>}
                </div>
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13.5, color:C.text, lineHeight:1.4 }}>
                  {n.type === "asso" ? (
                    <><b>{n.from_pseudo}</b> a publié une annonce dans <b>ton club</b></>
                  ) : n.type === "reply" ? (
                    <><b>{n.from_pseudo}</b> a répondu {surQuoi(n, joueur.id)}</>
                  ) : (
                    <><b>{n.from_pseudo}</b> {n.type==="like" ? "a aimé" : "a commenté"} {NOM_CARTE[n.kind] || "ta publication"}
                      {n.kind === "match" && n.label ? <> <b>vs {n.label}</b></> : null}</>
                  )}
                </div>
                {(n.type==="comment" || n.type==="reply" || n.type==="asso") && n.contenu && <div style={{ fontSize:12.5, color:C.muted, marginTop:3, fontStyle:"italic" }}>« {n.contenu.length > 120 ? n.contenu.slice(0,120)+"…" : n.contenu} »</div>}
                <div style={{ fontSize:11, color:C.muted, marginTop:3 }}>{tempsDepuis(n.date)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ── PHOTO D'UNE PUBLICATION ───────────────────────────────────────────────────
// Redimensionne et compresse avant l'envoi : une photo de téléphone fait 3 à 8 Mo,
// ce qui rendrait le fil illisible pour tout le monde et ferait exploser la base.
// ── BOUTON EN RELIEF ──────────────────────────────────────────────────────────
// Style commun aux trois boutons du Comptoir. Le relief tient a trois choses :
// un degrade clair en haut vers sombre en bas (la lumiere vient d'en haut), un
// liseré blanc sur l'arete superieure, et une ombre portee qui fait office de pied.
// L'enfoncement au toucher est dans index.css (.dp-btn3d:active) : une pseudo-classe
// ne peut pas s'ecrire en style en ligne.
//
// `teinte` sert a l'etat actif : le bouton s'allume dans sa couleur (violet pour la
// Communaute, rouge pour le Live, orange pour la Tournee generale). ⚠️ La couleur
// n'est PAS le seul indicateur : l'actif est aussi plus clair, borde et il brille.
const boutonRelief = (actif, teinte) => ({
  display:"flex", alignItems:"center", justifyContent:"center", gap:7,
  border:`1px solid ${actif ? teinte + "88" : "#ffffff14"}`,
  borderRadius:12, padding:"11px 12px", minHeight:46,
  fontWeight:800, fontSize:14, cursor:"pointer",
  color: actif ? "#fff" : C.muted,
  background: actif
    ? `linear-gradient(180deg, ${teinte}38, ${teinte}14)`
    : "linear-gradient(180deg, #1d1d28, #131320)",
  boxShadow: actif
    ? `0 3px 0 ${teinte}33, 0 6px 16px ${teinte}30, inset 0 1px 0 rgba(255,255,255,.14)`
    : "0 3px 0 rgba(0,0,0,.55), 0 6px 14px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.06)",
});

// ── ANNONCE D'OUVERTURE — UNE SEULE FOIS PAR JOUEUR ───────────────────────────
// Présente la Tournée générale au démarrage. La clé porte un numéro : pour une
// future annonce, il suffira de changer ANNONCE_CLE (dp_annonce_2, etc.) et le
// contenu — pas la mécanique.
//
// ⚠️ Ne s'affiche PAS pendant l'accueil des nouveaux (Onboarding) : deux fenêtres
// l'une sur l'autre au tout premier lancement, c'est le meilleur moyen de faire
// fermer les deux sans rien lire.
const ANNONCE_CLE = "dp_annonce_tournee_1";

const AnnonceTournee = ({ onFermer, onAller }) => (
  <SurEcran>
    <div style={{ position:"fixed", inset:0, zIndex:10000, background:"rgba(0,0,0,0.92)", backdropFilter:"blur(10px)",
      display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
      <div style={{ background:"linear-gradient(160deg,#161018,#0d0a10)", border:`1px solid ${C.accentBorder}`,
        borderRadius:24, padding:"26px 22px", maxWidth:420, width:"100%", boxShadow:"0 20px 60px rgba(0,0,0,.7)" }}>

        <div style={{ textAlign:"center", fontSize:46, marginBottom:10 }}>🍻</div>
        <div style={{ textAlign:"center", fontWeight:900, fontSize:21, color:C.text, marginBottom:6, lineHeight:1.25 }}>
          Le Comptoir Tournée générale
        </div>
        <div style={{ textAlign:"center", color:C.accent, fontWeight:700, fontSize:13, marginBottom:16 }}>
          Nouveau · ouvert à tous les joueurs
        </div>

        <div style={{ color:C.muted, fontSize:14, lineHeight:1.6, marginBottom:18 }}>
          Jusqu'ici, ce que tu publiais au Comptoir n'était vu que par tes amis.
          <br/><br/>
          La <b style={{ color:C.text }}>Tournée générale</b>, c'est le mur de toute la communauté :
          tes photos et tes messages y sont vus par <b style={{ color:C.text }}>tous les joueurs</b>,
          amis ou pas. Et tout le monde peut te répondre.
        </div>

        <div style={{ background:"#0a0a10", border:`1px solid ${C.border}`, borderRadius:14, padding:"12px 14px", marginBottom:18 }}>
          <div style={{ color:C.text, fontSize:13, lineHeight:1.7 }}>
            📸 Une photo de ta cible, de ta soirée<br/>
            💬 Un message à toute la communauté<br/>
            👍 Des j'aime et des commentaires, comme avant
          </div>
        </div>

        <div style={{ color:C.textLabel, fontSize:12, textAlign:"center", marginBottom:16 }}>
          Tu le trouveras dans le Comptoir, juste sous les onglets.
        </div>

        <button onClick={onAller} style={{ width:"100%", background:C.accent, color:"#fff", border:"none",
          borderRadius:14, padding:"14px", fontWeight:800, fontSize:15, cursor:"pointer", minHeight:48, marginBottom:8 }}>
          Aller voir
        </button>
        <button onClick={onFermer} style={{ width:"100%", background:"transparent", border:`1px solid ${C.border}`,
          color:C.muted, borderRadius:14, padding:"12px", fontWeight:600, fontSize:14, cursor:"pointer", minHeight:44 }}>
          Plus tard
        </button>
      </div>
    </div>
  </SurEcran>
);

const lirePhotoCompressee = (file) => new Promise((resolve, reject) => {
  if (!file) return reject(new Error("aucun fichier"));
  if (!file.type?.startsWith("image/")) return reject(new Error("Choisis une image."));
  const reader = new FileReader();
  reader.onerror = () => reject(new Error("Lecture impossible"));
  reader.onload = (ev) => {
    const img = new Image();
    img.onerror = () => reject(new Error("Image illisible"));
    img.onload = () => {
      const MAX = 1000;
      let w = img.width, h = img.height;
      if (w > MAX || h > MAX) {
        if (w > h) { h = Math.round(h * MAX / w); w = MAX; }
        else { w = Math.round(w * MAX / h); h = MAX; }
      }
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      const data = canvas.toDataURL("image/jpeg", 0.82);
      if (data.length > 2_500_000) return reject(new Error("Photo trop lourde, réessaie avec une autre"));
      resolve(data);
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
});

// ── COMPTOIR TOURNÉE GÉNÉRALE ─────────────────────────────────────────────────
// Mur PUBLIC : tout le monde voit tout le monde, contrairement au Comptoir qui
// reste réservé aux amis. On n'y trouve QUE ce que les joueurs écrivent eux-mêmes
// — aucun résultat de match, aucun exploit automatique.
//
// Stocké dans la même table `wall_posts` avec type="public" : les j'aime et les
// commentaires fonctionnent alors sans rien changer, puisqu'ils pointent une
// publication par son id. Le fil des amis exclut ce type, et réciproquement.
//
// ⚠️ La publication passe par la fonction Edge `wall` : l'auteur est déduit du
// jeton de session. Sans ça, n'importe qui pourrait publier sous le nom d'un autre
// sur un mur vu de TOUS — plus visible encore que le Comptoir.
const TourneeGenerale = ({ joueur, setPage, focusRefId = null }) => {
  const [posts, setPosts] = useState([]);
  const [likesMap, setLikesMap] = useState({});
  const [commentsMap, setCommentsMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [texte, setTexte] = useState("");
  const [photoData, setPhotoData] = useState(null);
  const [posting, setPosting] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [tick, setTick] = useState(0);
  const photoRef = useRef(null);

  const charger = useCallback(async () => {
    setLoading(true);
    try {
      const p = await sb("wall_posts?type=eq.public&order=date.desc&limit=50&select=*").catch(() => []);
      let liste = p || [];
      // Arrivee depuis la cloche : la publication visee peut etre plus ancienne que les
      // 50 dernieres. On va la chercher et on l'epingle, sinon le joueur atterrit sur un
      // mur ou sa propre publication est introuvable.
      if (focusRefId && !liste.some((x) => x.id === focusRefId)) {
        const [pf] = await sb(`wall_posts?id=eq.${focusRefId}&type=eq.public&select=*`).catch(() => []) || [];
        if (pf) liste = [pf, ...liste];
      }
      setPosts(liste);
      // J'aime et commentaires en DEUX requêtes groupées, pas une par publication :
      // à 50 cartes, une requête par carte rendrait le fil interminable à charger.
      const ids = liste.map((x) => x.id).filter(Boolean);
      if (ids.length) {
        const inList = ids.join(",");
        const [lk, cm] = await Promise.all([
          sb(`wall_likes?ref_id=in.(${inList})&select=ref_id,joueur_id`).catch(() => []),
          sb(`wall_comments?ref_id=in.(${inList})&order=date.asc&select=*`).catch(() => []),
        ]);
        const L = {}, K = {};
        (lk || []).forEach((x) => {
          if (!L[x.ref_id]) L[x.ref_id] = { n: 0, moi: false };
          L[x.ref_id].n++;
          if (x.joueur_id === joueur?.id) L[x.ref_id].moi = true;
        });
        (cm || []).forEach((x) => { (K[x.ref_id] = K[x.ref_id] || []).push(x); });
        setLikesMap(L); setCommentsMap(K);
      } else { setLikesMap({}); setCommentsMap({}); }
    } catch { /* le fil reste vide, le message d'accueil s'affiche */ }
    setLoading(false);
  }, [joueur?.id, focusRefId]);

  useEffect(() => { charger(); }, [charger, tick]);

  const choisirPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";                      // permet de rechoisir la même photo
    if (!file) return;
    try { setPhotoData(await lirePhotoCompressee(file)); setErreur(null); }
    catch (err) { setErreur(err?.message || "Photo impossible à charger"); }
  };

  const publier = async () => {
    if ((!texte.trim() && !photoData) || posting) return;
    if (!sessionPeutEcrire()) { setErreur("Reconnecte-toi pour publier."); return; }
    setPosting(true); setErreur(null);
    try {
      const r = await callWall("addPost", { contenu: texte.trim(), imageUrl: photoData });
      if (!r?.post?.id) throw new Error("publication non enregistrée");
      setPosts((l) => [r.post, ...l]);
      setTexte(""); setPhotoData(null);
    } catch (e) {
      const m = String(e?.message || "");
      setErreur(/Session expir|401|403/i.test(m)
        ? "Reconnecte-toi pour publier."
        : "Publication non envoyée, réessaie.");
    }
    setPosting(false);
  };

  const supprimer = async (p) => {
    if (!(await confirmer("Supprimer ta publication ?\n\nLes j'aime et les commentaires partiront avec elle.", { danger: true, ok: "Supprimer" }))) return;
    try {
      await callWall("deletePost", { postId: p.id });
      setPosts((l) => l.filter((x) => x.id !== p.id));
    } catch { await alerter("La suppression a échoué, réessaie."); }
  };

  const carte = { background: C.card, border: `1px solid ${C.border}`, borderRadius: 16, padding: 14, marginBottom: 12 };

  return (
    <div>
      {/* Session sans jeton valide : on le dit AVANT que le joueur ecrive et compresse
          sa photo, avec un bouton pour agir. Meme bloc que pour les commentaires — le
          message « Reconnecte-toi » sans porte de sortie est un cul-de-sac. */}
      {joueur && !sessionPeutEcrire() && (
        <div style={{ background:"#1a1206", border:`1px solid ${C.accent}55`, borderRadius:12, padding:"12px 14px", marginBottom:18 }}>
          <div style={{ color:C.text, fontSize:13, fontWeight:700, marginBottom:4 }}>Reconnecte-toi pour publier</div>
          <div style={{ color:C.muted, fontSize:12, lineHeight:1.5, marginBottom:10 }}>
            On renforce la sécurité de l'appli. Retape ton mot de passe une fois, et c'est reparti.
          </div>
          <button onClick={refaireSaSession} style={{ background:C.accent, color:"#fff", border:"none", borderRadius:20, padding:"8px 18px", fontSize:13, fontWeight:700, cursor:"pointer", minHeight:38 }}>
            Se reconnecter
          </button>
        </div>
      )}

      {/* ── Écrire ── */}
      {joueur && sessionPeutEcrire() && (
        <div style={{ background: "linear-gradient(160deg,#141018,#0e0b12)", border: "1px solid #f9731622", borderRadius: 16, padding: 14, marginBottom: 18 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 10 }}>
            <FeedAvatar photo={joueur.photo} pseudo={joueur.pseudo} size={40} />
            <textarea
              value={texte} onChange={(e) => setTexte(e.target.value)}
              placeholder="Dis quelque chose à toute la communauté…"
              maxLength={500} rows={2}
              style={{ flex: 1, background: "#0a0a10", border: `1px solid ${texte.trim() || photoData ? C.accentBorder : "#ffffff12"}`, borderRadius: 12, padding: "10px 12px", color: C.text, fontSize: 14, outline: "none", resize: "vertical", fontFamily: "inherit", minWidth: 0 }}
            />
          </div>
          {photoData && (
            <div style={{ position: "relative", marginLeft: 50, marginBottom: 10, borderRadius: 12, overflow: "hidden", border: `1px solid ${C.accentBorder}` }}>
              <img src={photoData} alt="" style={{ width: "100%", maxHeight: 220, objectFit: "cover", display: "block" }} />
              <button onClick={() => setPhotoData(null)} aria-label="Retirer la photo"
                style={{ position: "absolute", top: 6, right: 6, background: "#000000bb", border: "none", color: "#fff", borderRadius: "50%", width: 30, height: 30, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <X size={15} />
              </button>
            </div>
          )}
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input ref={photoRef} type="file" accept="image/*" style={{ display: "none" }} onChange={choisirPhoto} />
            <button onClick={() => photoRef.current?.click()}
              style={{ display: "flex", alignItems: "center", gap: 5, background: photoData ? C.accentTint : "transparent", border: `1px solid ${photoData ? C.accentBorder : "#ffffff14"}`, borderRadius: 20, padding: "7px 13px", color: photoData ? C.accent : C.muted, fontSize: 12, cursor: "pointer", minHeight: 36 }}>
              <Camera size={13} /> {photoData ? "Photo prête" : "Photo"}
            </button>
            <div style={{ flex: 1 }} />
            <span style={{ fontSize: 11, color: C.textLabel }}>{texte.length}/500</span>
            <button onClick={publier} disabled={(!texte.trim() && !photoData) || posting}
              style={{ background: (texte.trim() || photoData) ? C.accent : "#1e1e1e", color: (texte.trim() || photoData) ? "#fff" : C.muted, border: "none", borderRadius: 20, padding: "8px 18px", fontWeight: 800, fontSize: 13, cursor: (texte.trim() || photoData) ? "pointer" : "default", minHeight: 36 }}>
              {posting ? "…" : "Publier"}
            </button>
          </div>
        </div>
      )}

      {erreur && (
        <div style={{ background: "#ef444418", border: "1px solid #ef444440", borderRadius: 12, padding: "10px 14px", color: "#ef4444", fontSize: 13, marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
          <AlertCircle size={14} /> {erreur}
        </div>
      )}

      {/* ── Le fil ── */}
      {loading ? (
        <div style={{ textAlign: "center", padding: 40, color: C.muted, fontSize: 13 }}>Chargement…</div>
      ) : posts.length === 0 ? (
        <div style={{ ...carte, textAlign: "center", padding: 30 }}>
          <div style={{ fontSize: 40, marginBottom: 10 }}>🍻</div>
          <div style={{ fontWeight: 800, color: C.text, marginBottom: 6 }}>La tournée générale est encore vide</div>
          <div style={{ color: C.muted, fontSize: 13, lineHeight: 1.5 }}>
            Ici, tout le monde te lit — pas seulement tes amis.<br />Lance la première tournée !
          </div>
        </div>
      ) : posts.map((p) => (
        <div key={p.id} style={carte}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 10 }}>
            <FeedAvatar photo={p.joueur_photo} pseudo={p.joueur_pseudo} size={40}
              onClick={() => p.joueur_id && setPage?.("profil-joueur-" + p.joueur_id)} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 14, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.joueur_pseudo}</div>
              <div style={{ fontSize: 11, color: C.muted }}>{tempsCourt(p.date)}</div>
            </div>
            {joueur?.id && p.joueur_id === joueur.id && (
              <button onClick={() => supprimer(p)} aria-label="Supprimer ma publication"
                style={{ background: "none", border: "none", color: C.muted, cursor: "pointer", padding: 6, minHeight: 36, minWidth: 36 }}>
                <Trash2 size={15} />
              </button>
            )}
          </div>
          {p.contenu && p.contenu !== "📷" && (
            <div style={{ color: C.text, fontSize: 14, lineHeight: 1.55, whiteSpace: "pre-wrap", wordBreak: "break-word", marginBottom: p.image_url ? 10 : 8 }}>{p.contenu}</div>
          )}
          {p.image_url && (
            <img src={p.image_url} alt="" loading="lazy"
              style={{ width: "100%", borderRadius: 12, display: "block", marginBottom: 8, maxHeight: 420, objectFit: "cover" }} />
          )}
          <LikeButton refId={p.id} joueur={joueur}
            initialCount={likesMap[p.id]?.n || 0} initialMyLike={!!likesMap[p.id]?.moi} />
          <CommentSection refId={p.id} joueur={joueur} initialComments={commentsMap[p.id] || []} />
        </div>
      ))}

      {!loading && posts.length > 0 && (
        <button onClick={() => setTick((t) => t + 1)}
          style={{ width: "100%", background: "transparent", border: `1px solid ${C.border}`, borderRadius: 12, padding: "10px", color: C.muted, fontSize: 13, cursor: "pointer", minHeight: 40 }}>
          Actualiser
        </button>
      )}
    </div>
  );
};

const PageCommunaute = ({ joueur, setPage, bars, focusRefId = null, ongletInitial = "feed" }) => {
  const [mainTab, setMainTab] = useState(ongletInitial);
  const [feed, setFeed] = useState([]);
  const [photosMap, setPhotosMap] = useState({});
  const [likesMap, setLikesMap] = useState({});
  const [commentsMap, setCommentsMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [texte, setTexte] = useState("");
  const [posting, setPosting] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [photoData, setPhotoData] = useState(null); // base64 image attachée au post
  const photoInputRef = useRef(null);
  // Arrivée depuis l'Actualité : carte à mettre en évidence, et le cas où elle a disparu.
  const [surligne, setSurligne] = useState(null);
  const [focusIntrouvable, setFocusIntrouvable] = useState(false);

  // Compresse et stocke l'image sélectionnée
  const handlePhotoPick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) { alerter("Choisis une image."); return; }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const MAX = 1000;
        let w = img.width, h = img.height;
        if (w > MAX || h > MAX) {
          if (w > h) { h = Math.round(h * MAX / w); w = MAX; }
          else { w = Math.round(w * MAX / h); h = MAX; }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        const data = canvas.toDataURL("image/jpeg", 0.82);
        // ~2MB max après compression (sinon refuse)
        if (data.length > 2 * 1024 * 1024 * 1.4) { alerter("Image trop lourde, choisis une plus petite."); return; }
        setPhotoData(data);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };
  const [liveCount, setLiveCount] = useState(0);
  // Pastille rouge sur la Tournee generale : nombre de publications parues DEPUIS
  // la derniere visite du joueur. La date de derniere visite vit dans le
  // navigateur (une par joueur) : c'est une commodite d'affichage, pas une donnee
  // a stocker en base.
  const CLE_VU = `dp_tournee_vu_${joueur?.id || "invite"}`;
  const [nouveauxPublics, setNouveauxPublics] = useState(0);

  const marquerTourneeVue = useCallback(() => {
    try { localStorage.setItem(CLE_VU, String(Date.now())); } catch { /* ignore */ }
    setNouveauxPublics(0);
  }, [CLE_VU]);

  useEffect(() => {
    if (!joueur?.id) return;
    let vivant = true;
    // Premiere visite : on ne montre pas « 47 nouveautes » a quelqu'un qui decouvre
    // le mur. On part de maintenant, il verra les suivantes.
    let depuis;
    try { depuis = localStorage.getItem(CLE_VU); } catch { depuis = null; }
    if (!depuis) { try { localStorage.setItem(CLE_VU, String(Date.now())); } catch { /* ignore */ } return; }
    // On exclut ses propres publications : personne n'a besoin d'etre prevenu
    // qu'il vient lui-meme de publier.
    sb(`wall_posts?type=eq.public&date=gt.${Number(depuis)}&joueur_id=neq.${joueur.id}&select=id`)
      .then(r => { if (vivant) setNouveauxPublics(Array.isArray(r) ? r.length : 0); })
      .catch(() => { /* pastille absente plutot qu'un chiffre faux */ });
    return () => { vivant = false; };
  }, [joueur?.id, CLE_VU, refreshTick]);

  // Ouvrir le mur remet le compteur a zero.
  useEffect(() => { if (mainTab === "tournee") marquerTourneeVue(); }, [mainTab, marquerTourneeVue]);

  // ── Joueur de la semaine de l'asso affiliée (moyenne + ratio V/D) ───────────
  // Fenêtre 7 jours, 3 matchs minimum ; repli sur la saison en cours (depuis le
  // 1er septembre) si personne n'a assez joué cette semaine.
  // On ne demande QUE la période utile, triée du plus récent, et la saison page par
  // page : le serveur coupe à 1000 lignes. Avant, on lisait tous les duels du club sans
  // tri → les 1000 plus anciens → depuis le 20/10/2026 (1361 duels) plus aucun match de
  // la semaine n'était vu, et la carte affichait « joueur de la saison » à tort.
  const [assoMvp, setAssoMvp] = useState(null);
  useEffect(() => {
    const slug = joueur?.asso_slug;
    if (!slug) { setAssoMvp(null); return; }
    let alive = true;
    (async () => {
      const [membres, assoRows] = await Promise.all([
        sb(`joueurs?asso_slug=eq.${encodeURIComponent(slug)}&select=id,pseudo,drix,photo`).catch(() => []),
        sb(`associations?slug=eq.${encodeURIComponent(slug)}&select=nom`).catch(() => []),
      ]);
      if (!alive || !membres?.length) return;
      // Comptes de test exclus du « Joueur de la semaine »
      const membresOk = membres.filter((m) => !COMPTES_TEST.has((m.pseudo || "").trim()));
      if (!membresOk.length) { setAssoMvp(null); return; }
      const ids = membresOk.map((m) => m.id);
      const filtreClub = `or=(challenger_id.in.(${ids.join(",")}),defie_id.in.(${ids.join(",")}))&statut=eq.termine&select=id,challenger_id,defie_id,gagnant_id,score_challenger,score_defie,date`;
      // null = lecture ratée : on n'affiche rien plutôt qu'un faux « joueur de la saison »
      const lireDuels = (depuis) => sbToutes(`duels?${filtreClub}&date=gte.${depuis}&order=date.desc,id.desc`).catch(() => null);
      // score_challenger / score_defie = moyenne du joueur dans ce duel
      const calc = (list, id) => {
        let wins = 0, losses = 0, sumMoy = 0, nMoy = 0;
        for (const d of list) {
          if (d.gagnant_id === id) wins++; else losses++;
          const sc = parseFloat(d.challenger_id === id ? d.score_challenger : d.score_defie);
          if (!isNaN(sc) && sc > 0) { sumMoy += sc; nMoy++; }
        }
        const games = wins + losses;
        return { games, wins, losses, moyenne: nMoy ? sumMoy / nMoy : 0, winRate: games ? wins / games : 0 };
      };
      // Les membres qui ont joué au moins `minimum` matchs dans la liste, avec leurs chiffres
      const classer = (duels, minimum) => membresOk
        .map((m) => ({ m, st: calc((duels || []).filter((d) => d.challenger_id === m.id || d.defie_id === m.id), m.id) }))
        .filter((p) => p.st.games >= minimum);
      let periode = "semaine";
      const semaine = await lireDuels(Date.now() - 7 * 86400000);
      if (!alive || semaine === null) return;
      let pool = classer(semaine, 3);
      if (!pool.length) {
        periode = "saison";
        // Début de saison = la dernière remise à 1000 (ligne « saison »), sinon le 1er septembre
        const deb = await sb("drix_mouvements?resultat=eq.saison&order=date.desc&limit=1&select=date").catch(() => null);
        const debutSaison = Number(deb?.[0]?.date) || new Date(numeroSaison() - 1, 8, 1).getTime();
        const saison = await lireDuels(debutSaison);
        if (!alive || saison === null) return;
        pool = classer(saison, 3);
      }
      if (!pool.length) { setAssoMvp(null); return; }
      const score = (st) => st.moyenne + st.winRate * 40; // moyenne dominante + bonus ratio
      const best = [...pool].sort((a, b) => score(b.st) - score(a.st))[0];
      setAssoMvp({ ...best.m, ...best.st, periode, assoNom: assoRows?.[0]?.nom || null });
    })();
    return () => { alive = false; };
  }, [joueur?.asso_slug, joueur?.id, refreshTick]);

  const chargerFeed = useCallback(async () => {
    if (!joueur?.id) { setLoading(false); return; }   // visiteur : sinon le chargement ne finissait jamais
    setErreur(null);
    try {
      // 1. Récupérer les IDs amis
      const [amisA, amisB] = await Promise.all([
        sb(`amis?joueur_id=eq.${joueur.id}&statut=eq.accepte&select=ami_id`).catch(()=>[]),
        sb(`amis?ami_id=eq.${joueur.id}&statut=eq.accepte&select=joueur_id`).catch(()=>[]),
      ]);
      const amiIds = [
        joueur.id,
        ...(amisA||[]).map(a=>a.ami_id),
        ...(amisB||[]).map(a=>a.joueur_id),
      ].filter((v,i,arr)=>arr.indexOf(v)===i);

      const inList = amiIds.join(",");

      // 2. Charger posts, duels, presences, photos en parallèle
      const [posts, duels, presences, joueursData] = await Promise.all([
        // ⚠️ or=(type.is.null,type.neq.public) et PAS type=neq.public : dans Postgres,
        // NULL != 'public' ne vaut pas vrai, donc `neq` ecarterait silencieusement les
        // 1609 publications historiques qui n'ont pas de type. Mesure : 3 lignes au lieu
        // de 1612. Le fil des amis exclut ainsi la Tournee generale, qui est publique.
        sb(`wall_posts?joueur_id=in.(${inList})&or=(type.is.null,type.neq.public)&order=date.desc&limit=30&select=*`).catch(()=>[]),
        sb(`duels?or=(challenger_id.in.(${inList}),defie_id.in.(${inList}))&statut=eq.termine&order=date.desc&limit=40&select=*`).catch(()=>[]),
        sb(`presences?joueur_id=in.(${inList})&order=heure.desc&limit=20&select=*`).catch(()=>[]),
        sb(`joueurs?id=in.(${inList})&select=id,photo`).catch(()=>[]),
      ]);

      // 3. Charger drix_mouvements : paliers amis + tous participants duels + entraînements amis
      const duelIds = (duels||[]).filter(d=>d?.id).map(d=>d.id);
      const [friendDrixMvts, duelDrixMvts, trainingDrixMvts] = await Promise.all([
        sb(`drix_mouvements?joueur_id=in.(${inList})&order=date.desc&limit=100&select=*&or=(resultat.is.null,resultat.neq.saison)`).catch(()=>[]),
        duelIds.length > 0
          ? sb(`drix_mouvements?duel_id=in.(${duelIds.join(",")})&select=*`).catch(()=>[])
          : Promise.resolve([]),
        sb(`drix_mouvements?duel_id=is.null&joueur_id=in.(${inList})&order=date.desc&limit=40&select=*&or=(resultat.is.null,resultat.neq.saison)`).catch(()=>[]),
      ]);
      // Fusionner et dédoublonner par id
      const seenMvt = new Set();
      const drixMvts = [...(friendDrixMvts||[]), ...(duelDrixMvts||[]), ...(trainingDrixMvts||[])].filter(m => {
        const key = m?.id ?? (m?.joueur_id + "_" + m?.duel_id + "_" + m?.date);
        if (!m || seenMvt.has(key)) return false;
        seenMvt.add(key);
        return true;
      });

      // Construire la map id → photo
      const pMap = {};
      (joueursData||[]).forEach(j => { if (j.photo) pMap[j.id] = j.photo; });
      setPhotosMap(pMap);

      // ── Vainqueurs du jour (Finish + Scoreur) : ce sont des annonces COMMUNAUTAIRES,
      // à afficher pour tout le monde. Deux causes les rendaient invisibles : (1) le fil
      // ne charge que les posts des amis, (2) le post « vainqueur » n'était parfois PAS créé
      // (le générateur réclame la récompense puis crée le post dans un .catch() qui avale
      // les échecs → post perdu, jamais recréé car les scores sont déjà rewarded).
      // Fix robuste : on calcule le vainqueur d'HIER depuis les tables de scores (source sûre)
      // et on SYNTHÉTISE la carte si elle manque au fil (id « __syn… » → carte en lecture seule).
      let postsAll = posts || [];
      try {
        const fmtChrono = (ms) => { const t=Math.floor(ms/100), d=t%10, s=Math.floor(t/10)%60, mn=Math.floor(t/600); return mn>0?`${mn}:${String(s).padStart(2,"0")}.${d}`:`${s}.${d}s`; };
        const yj = new Date(Date.now()-86400000).toISOString().split("T")[0];
        const td = new Date().toISOString().split("T")[0];
        const [yy,mo,da] = yj.split("-");
        const yLabel = `${da}/${mo}/${yy}`;
        const stamp = new Date(td+"T00:01:00").getTime();
        const [finW, scoW] = await Promise.all([
          sb(`chrono_finish_scores?date_jour=eq.${yj}&statut=eq.termine&temps_ms=gt.0&order=temps_ms.asc&limit=1&select=joueur_id,joueur_pseudo,temps_ms`).catch(()=>[]),
          sb(`chrono_scoreur_scores?date_jour=eq.${yj}&statut=eq.termine&temps_ms=gt.0&order=temps_ms.asc&limit=1&select=joueur_id,joueur_pseudo,temps_ms`).catch(()=>[]),
        ]);
        const winIds = [...new Set([finW?.[0]?.joueur_id, scoW?.[0]?.joueur_id].filter(Boolean))];
        const photoWin = {};
        if (winIds.length) {
          const jw = await sb(`joueurs?id=in.(${winIds.join(",")})&select=id,photo`).catch(()=>[]);
          (jw||[]).forEach(j => { if (j.photo) photoWin[j.id] = j.photo; });
        }
        // La carte existe-t-elle déjà dans le fil (post réel d'un ami) ? → ne pas dupliquer.
        const dejaFinish  = postsAll.some(p => { const ci=parseChronoFinishContent(p.contenu); return ci && ci.type==="vainqueur" && ci.date_label===yLabel; });
        const dejaScoreur = postsAll.some(p => { const ci=parseChronoScoreurContent(p.contenu); return ci && ci.date_label===yLabel; });
        // Pas dans le fil ? La VRAIE carte existe presque toujours en base : le fil ne charge
        // que les 30 dernières publications des amis (on est souvent ami avec presque tout le
        // monde, et les temps individuels des speedruns, masqués, en mangent une partie), et le
        // vainqueur n'est pas toujours un ami. On la va chercher parmi SES publications depuis
        // hier : une carte fabriquée (« __syn… ») n'accepte ni j'aime ni commentaire.
        const debutHier = Date.parse(`${yj}T00:00:00Z`);
        const vraieCarte = async (w, estLaBonne) => {
          if (!w?.joueur_id) return null;
          const rows = await sb(`wall_posts?joueur_id=eq.${w.joueur_id}&date=gte.${debutHier}&or=(type.is.null,type.neq.public)&order=date.asc,id.asc&limit=50&select=id,joueur_id,joueur_pseudo,contenu,date,type,image_url`).catch(()=>null);
          const p = Array.isArray(rows) ? rows.find(r => estLaBonne(r.contenu)) : null;
          return p ? { ...p, joueur_photo: photoWin[w.joueur_id] || null } : null;
        };
        const [vraieFin, vraieSco] = await Promise.all([
          dejaFinish ? null : vraieCarte(finW?.[0], c => { const ci=parseChronoFinishContent(c); return ci && ci.type==="vainqueur" && ci.date_label===yLabel; }),
          dejaScoreur ? null : vraieCarte(scoW?.[0], c => { const ci=parseChronoScoreurContent(c); return ci && ci.date_label===yLabel; }),
        ]);
        if (vraieFin) postsAll = [...postsAll, vraieFin];
        if (vraieSco) postsAll = [...postsAll, vraieSco];
        // Carte fabriquée seulement si la vraie n'existe VRAIMENT pas (envoi raté du générateur).
        if (finW?.[0] && !dejaFinish && !vraieFin) {
          const w = finW[0];
          postsAll = [...postsAll, { id:`__syn_fin_${yj}`, joueur_id:w.joueur_id, joueur_pseudo:w.joueur_pseudo, joueur_photo:photoWin[w.joueur_id]||null,
            contenu:`🏆 Finish Speedrun — Vainqueur du ${yLabel}\n👑 ${w.joueur_pseudo} remporte le défi du jour en ${fmtChrono(w.temps_ms)} !\n🥇 +5 DRIX`, date:stamp }];
        }
        if (scoW?.[0] && !dejaScoreur && !vraieSco) {
          const w = scoW[0];
          postsAll = [...postsAll, { id:`__syn_sco_${yj}`, joueur_id:w.joueur_id, joueur_pseudo:w.joueur_pseudo, joueur_photo:photoWin[w.joueur_id]||null,
            contenu:`__CHRONO_SCOREUR__|${JSON.stringify({type:"chrono_scoreur_vainqueur",temps_ms:w.temps_ms,drix:5,date_jour:yj})}`, date:stamp }];
        }
      } catch {}

      const items = [];

      // Posts texte — seuls les « vainqueurs du jour » de speedrun restent (les temps
      // individuels sont masqués). postsAll inclut les vainqueurs synthétisés au besoin.
      postsAll.forEach(p => {
        if (!p?.date) return;
        const ci = parseChronoFinishContent(p.contenu);
        if (ci && ci.type !== "vainqueur") return;   // temps individuel Finish Speedrun → masqué
        if (p.contenu?.startsWith("__CHRONO_SCOREUR__|") && !parseChronoScoreurContent(p.contenu)) return;
        items.push({ type:"post", date:p.date, data:p });
      });

      // Map duel_id → { joueur_id: variation } pour afficher DRIX dans les matchs
      const mvtMap = {};
      (drixMvts||[]).forEach(m => {
        if (!m?.duel_id) return;
        if (!mvtMap[m.duel_id]) mvtMap[m.duel_id] = {};
        mvtMap[m.duel_id][m.joueur_id] = m.variation;
      });

      // Signatures des DuelPosts déjà dans le feed (fenêtre 10 min + duel_id si dispo)
      const duelPostSignatures = new Set();
      (posts||[]).forEach(p => {
        if (!p.contenu?.startsWith("__DUEL__|")) return;
        try {
          const parsed = JSON.parse(p.contenu.slice(9));
          if (parsed?.duel_id) duelPostSignatures.add(`id_${parsed.duel_id}`);
        } catch {}
        const w = Math.floor(p.date / 600000);
        duelPostSignatures.add(`t_${p.joueur_id}_${w}`);
      });

      // Matchs terminés — on saute ceux couverts par un DuelPost
      const seenDuels = new Set();
      (duels||[]).forEach(d => {
        if (!d?.id || seenDuels.has(d.id)) return;
        seenDuels.add(d.id);
        const ts = typeof d.date === "number" ? d.date : new Date(d.date).getTime();
        const w = Math.floor(ts / 600000);
        if (
          duelPostSignatures.has(`id_${d.id}`) ||
          duelPostSignatures.has(`t_${d.challenger_id}_${w}`) ||
          duelPostSignatures.has(`t_${d.defie_id}_${w}`)
        ) return; // doublon → DuelPost s'en charge
        items.push({ type:"match", date:ts, data:d, drixMvts: mvtMap[d.id] || {} });
      });

      // Mouvements DRIX — seulement les passages de palier
      const PALIERS = [800,900,1000,1100,1200,1300,1500,1800,2000,2500,3000];
      (drixMvts||[]).forEach(m => {
        if (!m?.date) return;
        // Une annulation de match (contestation ou rollback admin) n'est PAS une
        // progression : elle remet juste les DRIX là où ils étaient. Sans ce filtre,
        // le remboursement fabriquait une fausse carte « Nouveau palier débloqué ! »
        // dans le fil de tous les amis, pour un match qui venait d'être effacé.
        if (m.resultat === "annule") return;
        // La remise à 1000 de début de saison n'est pas une chute non plus :
        // sans ce filtre, tous les amis recevaient une carte « palier perdu ».
        if (m.resultat === "saison") return;
        // Mouvements d'entraînement (Comptage de finish)
        if (m.adversaire_pseudo === "Comptage de finish" && !m.duel_id) {
          const ts = typeof m.date === "number" ? m.date : new Date(m.date).getTime();
          items.push({ type:"training_drix", date:ts, data:m });
          return;
        }
        const avant = m.drix_avant || 1000;
        const apres = m.drix_apres || 1000;
        const franchisUp = PALIERS.filter(t => t > avant && t <= apres);
        const franchisDown = PALIERS.filter(t => t < avant && t >= apres);
        if (franchisUp.length > 0 || franchisDown.length > 0) {
          const ts = typeof m.date === "number" ? m.date : new Date(m.date).getTime();
          const direction = franchisUp.length > 0 ? "up" : "down";
          const palier = direction === "up" ? franchisUp[franchisUp.length-1] : franchisDown[0];
          items.push({ type:"drix_milestone", date:ts, data:{ ...m, direction, palier } });
        }
      });

      // Présences bar
      (presences||[]).forEach(p => {
        if (!p) return;
        const ts = typeof p.heure === "number" ? p.heure
          : p.heure ? new Date(`${p.date_jour}T${p.heure}`).getTime()
          : new Date(p.date_jour).getTime();
        items.push({ type:"presence", date:ts, data:p });
      });

      // Tri par date décroissante
      items.sort((a,b) => b.date - a.date);
      const sliced = items.slice(0, 60);

      // On arrive depuis l'Actualité sur une carte précise ? Le fil ne garde que les
      // 60 éléments les plus récents (et seulement soi + ses amis) : la carte visée peut
      // donc être tombée en dehors. On va alors la chercher et on l'épingle en tête.
      // ⚠️ IMPÉRATIF : avant le calcul de `allIds` ci-dessous, sinon la carte épinglée
      // s'afficherait sans ses j'aime ni ses commentaires (ils sont figés au montage).
      if (focusRefId && !sliced.some(it => it.data?.id === focusRefId)) {
        try {
          const [pf] = await sb(`wall_posts?id=eq.${focusRefId}&select=*`).catch(()=>[]) || [];
          // Une publication de la Tournee generale n'a rien a faire dans le fil des
          // amis : on bascule sur SON mur au lieu de l'epingler ici. Sans ca, arriver
          // depuis la cloche melangeait les deux murs qu'on vient justement de separer.
          if (pf?.type === "public") setMainTab("tournee");
          else if (pf) sliced.unshift({ type:"post", date:pf.date, data:pf });
          else {
            const [df] = await sb(`duels?id=eq.${focusRefId}&select=*`).catch(()=>[]) || [];
            if (df) sliced.unshift({ type:"match", date: typeof df.date === "number" ? df.date : new Date(df.date).getTime(), data:df, drixMvts:{} });
            else {
              // Palier DRIX, entraînement ou présence au bar sortis du fil (il ne garde que les 60
              // derniers éléments et 20 présences) : on reconstruit la carte EXACTEMENT comme la
              // boucle du dessus, au lieu d'annoncer à tort « cette publication n'existe plus ».
              let epingle = null;
              const [mf] = await sb(`drix_mouvements?id=eq.${focusRefId}&select=*`).catch(()=>[]) || [];
              if (mf) {
                const ts = typeof mf.date === "number" ? mf.date : new Date(mf.date).getTime();
                if (mf.adversaire_pseudo === "Comptage de finish" && !mf.duel_id) epingle = { type:"training_drix", date:ts, data:mf };
                else {
                  const avant = mf.drix_avant || 1000, apres = mf.drix_apres || 1000;
                  const up = PALIERS.filter(t => t > avant && t <= apres), down = PALIERS.filter(t => t < avant && t >= apres);
                  if (up.length || down.length) epingle = { type:"drix_milestone", date:ts, data:{ ...mf, direction: up.length ? "up" : "down", palier: up.length ? up[up.length-1] : down[0] } };
                }
              } else {
                const [prf] = await sb(`presences?id=eq.${focusRefId}&select=*`).catch(()=>[]) || [];
                if (prf) {
                  const ts = typeof prf.heure === "number" ? prf.heure
                    : prf.heure ? new Date(`${prf.date_jour}T${prf.heure}`).getTime()
                    : new Date(prf.date_jour).getTime();
                  epingle = { type:"presence", date:ts, data:prf };
                }
              }
              if (epingle) sliced.unshift(epingle); else setFocusIntrouvable(true);
            }
          }
        } catch(e) { setFocusIntrouvable(true); }
      }
      setFeed(sliced);

      // 3. Charger les likes et commentaires pour tous les items du fil
      const allIds = sliced.map(item => item.data?.id).filter(Boolean);
      if (allIds.length > 0) {
        const idList = allIds.join(",");
        const [likesData, commentsData] = await Promise.all([
          sb(`wall_likes?ref_id=in.(${idList})&select=*`).catch(()=>[]),
          sb(`wall_comments?ref_id=in.(${idList})&order=date.asc&select=*`).catch(()=>[]),
        ]);
        // Construire likesMap: ref_id → { count, myLike }
        const lMap = {};
        (likesData||[]).forEach(l => {
          if (!lMap[l.ref_id]) lMap[l.ref_id] = { count:0, myLike:false };
          lMap[l.ref_id].count++;
          if (l.joueur_id === joueur?.id) lMap[l.ref_id].myLike = true;
        });
        setLikesMap(lMap);
        // Construire commentsMap: ref_id → comments[]
        const cMap = {};
        (commentsData||[]).forEach(c => {
          if (!cMap[c.ref_id]) cMap[c.ref_id] = [];
          cMap[c.ref_id].push(c);
        });
        setCommentsMap(cMap);
      }
    } catch(e) {
      console.error("Feed error", e);
      setErreur("Impossible de charger le fil d'actualité.");
    } finally {
      setLoading(false);
    }
  }, [joueur?.id, refreshTick, focusRefId]);

  useEffect(() => { chargerFeed(); }, [chargerFeed]);

  // Arrivée depuis l'Actualité : amener la carte visée sous les yeux et l'entourer.
  // ⚠️ On s'y reprend à PLUSIEURS fois, et ce n'est pas de la superstition : la navigation
  // fait un scrollTo(0,0), et surtout les photos des publications n'ont pas de dimensions
  // déclarées — elles s'affichent après coup et repoussent la carte plus bas. Une seule
  // tentative laisse la carte hors de l'écran (mesuré : 753 px pour un écran de 694 px).
  // On vise donc jusqu'à ce que la carte soit réellement visible.
  useEffect(() => {
    if (loading || !focusRefId || !feed.length) return undefined;
    setSurligne(focusRefId);
    const minuteries = [];
    // On vise le HAUT de la carte, pas son centre : une carte de match fait ~700 px,
    // plus que l'écran, et « centrer » afficherait son milieu. On la pose à 90 px du
    // haut, juste sous l'en-tête fixe. Le calcul est idempotent : si la carte est déjà
    // au bon endroit on ne bouge pas, sinon on rattrape le décalage.
    const viser = () => {
      const el = document.getElementById("carte-"+focusRefId);
      if (!el) return;
      const haut = el.getBoundingClientRect().top;
      if (haut < 60 || haut > 200) window.scrollBy({ top: haut - 90, behavior:"auto" });
    };
    viser();
    [250, 600, 1100, 1800, 2800].forEach(d => minuteries.push(setTimeout(viser, d)));
    minuteries.push(setTimeout(() => setSurligne(null), 5000));
    return () => minuteries.forEach(clearTimeout);
  }, [loading, focusRefId, feed.length]);

  // Live match count badge (refreshes every 30s)
  // Exclut les sessions zombies (>2h sans clôture) — même seuil que la liste Live.
  useEffect(() => {
    if (!joueur?.id) return;
    const STALE_MS = 2 * 60 * 60 * 1000;
    const fetchLive = () =>
      sb(`live_sessions?statut=eq.en_cours&debut=gt.${Date.now() - STALE_MS}&select=id`).catch(()=>[])
        .then(r => setLiveCount((r||[]).length));
    fetchLive();
    const iv = setInterval(fetchLive, 30000);
    return () => clearInterval(iv);
  }, [joueur?.id]);

  const publier = async () => {
    if ((!texte.trim() && !photoData) || posting) return;
    setPosting(true);
    setErreur(null);
    try {
      await sb("wall_posts", {
        method:"POST",
        body:JSON.stringify({
          joueur_id: joueur.id,
          joueur_pseudo: joueur.pseudo,
          joueur_photo: joueur.photo || null,
          contenu: texte.trim() || (photoData ? "📷" : ""),
          image_url: photoData || null,
          date: Date.now(),
        }),
      });
      setTexte("");
      setPhotoData(null);
      setRefreshTick(t => t+1);
      window.dpToast?.("Publication envoyée", "success");
    } catch(e) {
      setErreur("Erreur lors de la publication. Vérifie la table wall_posts dans Supabase.");
      window.dpToast?.("Erreur lors de la publication", "error");
    } finally {
      setPosting(false);
    }
  };

  // ── Ménage des vieilles photos : plus fait ici ──────────────────────────────
  // Avant, l'appli tentait d'effacer depuis le téléphone les photos de plus de 14 jours. Depuis
  // le verrouillage du Comptoir (août 2026) la base refuse cette écriture : la requête partait à
  // CHAQUE ouverture du fil pour finir en 401 silencieux. Le ménage se fait maintenant en SQL
  // (comptoir_4_menage_photos.sql), lancé depuis le tableau de bord Supabase.

  // ─── Renderers ────────────────────────────────────────────────────────────
  const cardBase = {
    position:"relative", overflow:"hidden",
    background:"linear-gradient(160deg,#0e0e14,#0b0b10)",
    border:`1px solid #ffffff0e`,
    borderRadius:16, padding:"14px 16px", marginBottom:12,
    boxShadow:"0 2px 16px rgba(0,0,0,0.35)",
    animation:"feedIn .3s ease-out both",
  };

  const renderPost = (item) => {
    const p = item.data;

    // ── Duel post (breakdown DRIX) ───────────────────────────────────────────
    if (p.contenu?.startsWith("__DUEL__|")) {
      let d = null;
      try { d = JSON.parse(p.contenu.slice(9)); } catch {}
      if (d) return (
        <DuelPost key={`post-${p.id}`} p={p} d={d} C={C} cardBase={cardBase}
          joueur={joueur} likesMap={likesMap} commentsMap={commentsMap}
          tempsDepuis={tempsDepuis} setPage={setPage}/>
      );
    }

    // ── Partie partagée depuis l'écran de fin d'un jeu ──────────────────────
    if (p.contenu?.startsWith(PREFIXE_PARTIE)) {
      const d = lirePartie(p.contenu);
      if (d) return (
        <PartiePost key={`post-${p.id}`} p={p} d={d}
          joueur={joueur} likesMap={likesMap} commentsMap={commentsMap}
          tempsDepuis={tempsDepuis} setPage={setPage}/>
      );
      return null;   // carte illisible : rien plutôt qu'un pavé de JSON
    }

    // ── Badge post ──────────────────────────────────────────────────────────
    if (p.contenu?.startsWith("__BADGE__|")) {
      let badge = null;
      try { badge = JSON.parse(p.contenu.slice(10)); } catch {}
      if (badge) {
        // Rarity system
        const rarete = badge.rarete || "commun";
        const rareteConfig = {
          legendaire: { label:"LÉGENDAIRE", color:"#f59e0b", bg:"#451a03", border:"#f59e0b66", glow:"rgba(245,158,11,0.35)", shimmer:true },
          epique:     { label:"ÉPIQUE",     color:"#a78bfa", bg:"#2e1065", border:"#a78bfa66", glow:"rgba(168,85,247,0.3)", shimmer:true },
          rare:       { label:"RARE",       color:"#3b82f6", bg:"#1e3a5f", border:"#3b82f655", glow:"rgba(59,130,246,0.2)", shimmer:false },
          commun:     { label:"COMMUN",     color:"#64748b", bg:"#1e293b", border:"#64748b44", glow:"rgba(100,116,139,0.1)", shimmer:false },
        };
        const rc = rareteConfig[rarete] || rareteConfig.commun;
        const isEpicPlus = rarete === "epique" || rarete === "legendaire";
        return (
          <div key={`post-${p.id}`} style={{
            ...cardBase,
            background:`linear-gradient(160deg,${rc.bg},#0b0b10)`,
            border:`1px solid ${rc.border}`,
            boxShadow:`0 0 30px ${rc.glow}, 0 2px 16px rgba(0,0,0,0.4)`,
          }}>
            {/* Animated top stripe */}
            <div style={{ position:"absolute",top:0,left:0,right:0,height:2,background:`linear-gradient(90deg,${badge.couleur||rc.color},${rc.color},${badge.couleur||rc.color})`,backgroundSize:"300% 100%",animation:"feedGlow 3s ease infinite" }}/>
            <div style={{ padding:"2px 0 0" }}>
              {/* Rarity banner */}
              <div style={{ display:"flex",alignItems:"center",gap:6,marginBottom:10 }}>
                {rarete==="legendaire" && <Crown size={12} color="#f59e0b"/>}
                {rarete==="epique" && <Gem size={12} color="#a78bfa"/>}
                {rarete==="rare" && <Medal size={12} color="#3b82f6"/>}
                <span style={{ fontSize:10,fontWeight:900,color:rc.color,letterSpacing:1.5 }}>{rc.label}</span>
              </div>
              {/* Author header */}
              <div style={{ display:"flex",gap:10,alignItems:"center",marginBottom:14 }}>
                <FeedAvatar photo={photosMap[p.joueur_id] || p.joueur_photo} pseudo={p.joueur_pseudo} size={40} onClick={()=>setPage("profil-joueur-"+p.joueur_id)}/>
                <div style={{ flex:1 }}>
                  <div style={{ fontWeight:700,fontSize:14 }}>
                    <span onClick={()=>setPage("profil-joueur-"+p.joueur_id)} style={{ color:C.text,cursor:"pointer" }}>{p.joueur_pseudo}</span>
                    <span style={{ color:C.muted,fontWeight:400 }}> a débloqué un badge !</span>
                  </div>
                  <div style={{ fontSize:12,color:C.muted }}>{tempsDepuis(p.date)}</div>
                </div>
              </div>
              {/* Badge showcase */}
              <div style={{ position:"relative",overflow:"hidden",background:badge.couleur ? `${badge.couleur}18` : `${rc.color}12`,border:`1px solid ${rc.border}`,borderRadius:14,padding:isEpicPlus?"20px 16px":"14px 16px",marginBottom:10,textAlign:isEpicPlus?"center":"left" }}>
                {isEpicPlus && (
                  <div style={{ position:"absolute",inset:0,background:"linear-gradient(105deg,transparent 35%,rgba(255,255,255,0.05) 50%,transparent 65%)",animation:"feedShine 4s ease infinite",pointerEvents:"none" }}/>
                )}
                {isEpicPlus ? (
                  <>
                    <div style={{ filter:`drop-shadow(0 0 16px ${badge.couleur||rc.color})`,marginBottom:10,animation:"drixPop .5s ease-out both",display:"flex",justifyContent:"center" }}><BadgeVisual b={badge} size={56}/></div>
                    <div style={{ fontWeight:900,fontSize:18,color:badge.couleur||rc.color,marginBottom:4 }}>{badge.nom}</div>
                    <div style={{ fontSize:12,color:C.muted,lineHeight:1.5 }}>{badge.desc}</div>
                  </>
                ) : (
                  <div style={{ display:"flex",alignItems:"center",gap:14 }}>
                    <span style={{ filter:`drop-shadow(0 0 8px ${badge.couleur||rc.color})`,display:"inline-flex" }}><BadgeVisual b={badge} size={40}/></span>
                    <div>
                      <div style={{ fontWeight:800,fontSize:16,color:badge.couleur||rc.color }}>{badge.nom}</div>
                      <div style={{ fontSize:12,color:C.muted,marginTop:2 }}>{badge.desc}</div>
                    </div>
                    <div style={{ marginLeft:"auto" }}><Check size={18} color="#22c55e" strokeWidth={3}/></div>
                  </div>
                )}
              </div>
              <LikeButton refId={p.id} joueur={joueur} initialCount={likesMap[p.id]?.count||0} initialMyLike={likesMap[p.id]?.myLike||false}/>
              <CommentSection refId={p.id} joueur={joueur} initialComments={commentsMap[p.id]||[]}/>
            </div>
          </div>
        );
      }
    }

    // ── Post Chrono Scoreur (vainqueur du jour) — Carte dorée ───────────────
    const scoreurInfo = parseChronoScoreurContent(p.contenu);
    if (scoreurInfo) {
      return (
        <ChronoVainqueurPost key={`post-${p.id}`} p={p} info={scoreurInfo}
          joueur={joueur} likesMap={likesMap} commentsMap={commentsMap}
          tempsDepuis={tempsDepuis} setPage={setPage}
          FeedAvatar={FeedAvatar} LikeButton={LikeButton} CommentSection={CommentSection}/>
      );
    }

    // ── Post Chrono Finish (texte legacy ou format JSON) ────────────────────
    const chronoInfo = parseChronoFinishContent(p.contenu);
    if (chronoInfo) {
      return (
        <ChronoFinishPost key={`post-${p.id}`} p={p} info={chronoInfo} C={C} cardBase={cardBase}
          joueur={joueur} likesMap={likesMap} commentsMap={commentsMap}
          tempsDepuis={tempsDepuis} setPage={setPage}
          FeedAvatar={FeedAvatar} LikeButton={LikeButton} CommentSection={CommentSection}/>
      );
    }

    // ── Post texte normal ────────────────────────────────────────────────────
    return (
      <div key={`post-${p.id}`} style={cardBase}>
        <div style={{ display:"flex",gap:10,alignItems:"flex-start",marginBottom:10 }}>
          <FeedAvatar photo={photosMap[p.joueur_id] || p.joueur_photo} pseudo={p.joueur_pseudo} size={44} onClick={()=>setPage("profil-joueur-"+p.joueur_id)}/>
          <div style={{ flex:1 }}>
            <div onClick={()=>setPage("profil-joueur-"+p.joueur_id)} style={{ fontWeight:700,fontSize:14,color:C.text,cursor:"pointer" }}>{p.joueur_pseudo}</div>
            <div style={{ fontSize:12,color:C.muted }}>{tempsDepuis(p.date)}</div>
          </div>
        </div>
        {p.contenu && p.contenu !== "📷" && (
          <div style={{ fontSize:14,lineHeight:1.7,color:"#e2e8f0",whiteSpace:"pre-wrap",paddingLeft:54,marginBottom:10 }}>{p.contenu}</div>
        )}
        {p.image_url && (
          <div style={{ paddingLeft:54, marginBottom:10 }}>
            <img src={p.image_url} alt="" style={{ width:"100%", maxHeight:380, objectFit:"cover", borderRadius:12, border:"1px solid #ffffff10", display:"block" }}/>
          </div>
        )}
        <div style={{ paddingLeft:54 }}>
          <LikeButton refId={p.id} joueur={joueur} initialCount={likesMap[p.id]?.count||0} initialMyLike={likesMap[p.id]?.myLike||false}/>
        </div>
        <CommentSection refId={p.id} joueur={joueur} initialComments={commentsMap[p.id]||[]}/>
      </div>
    );
  };

  // Duel terminé SANS post « __DUEL__ » disponible dans le fil. Ça arrive quand le VAINQUEUR n'est pas
  // dans mes amis : le post est publié par le gagnant (joueur_id = gagnantId), or le fil ne charge que
  // les posts de mes amis, alors qu'il charge les duels dès qu'UN SEUL des deux joueurs est mon ami.
  // Résultat : quand mon ami gagnait j'avais la belle carte, quand il perdait j'avais une carte pauvre.
  // On reconstruit donc EXACTEMENT le même objet que le post à partir de la ligne de duel (qui contient
  // déjà tout : scores, moyennes, détail des manches) et on réutilise le composant DuelPost. Un seul
  // rendu pour un duel, quel qu'en soit le vainqueur.
  const renderMatch = (item) => {
    const d = item.data;
    const drixMap = item.drixMvts || {};
    const gagnantEstChallenger = d.gagnant_id ? d.gagnant_id === d.challenger_id
      : (d.score_manches_challenger ?? 0) >= (d.score_manches_defie ?? 0);
    const wId = gagnantEstChallenger ? d.challenger_id : d.defie_id;
    const lId = gagnantEstChallenger ? d.defie_id : d.challenger_id;
    const wNom = (gagnantEstChallenger ? d.challenger_pseudo : d.defie_pseudo) || "?";
    const lNom = (gagnantEstChallenger ? d.defie_pseudo : d.challenger_pseudo) || "?";
    const wM = (gagnantEstChallenger ? d.score_manches_challenger : d.score_manches_defie) ?? 0;
    const lM = (gagnantEstChallenger ? d.score_manches_defie : d.score_manches_challenger) ?? 0;
    const moy = (v) => (v ? Math.round(v * 100) / 100 : 0);
    const wMoy = moy(gagnantEstChallenger ? d.score_challenger : d.score_defie);
    const lMoy = moy(gagnantEstChallenger ? d.score_defie : d.score_challenger);
    const manches = Array.isArray(d.manches_detail) ? d.manches_detail : [];
    // Highlights : mêmes règles que le post publié par le scoreur.
    const all180 = manches.reduce((s, m) => s + (m.winner_180 || 0) + (m.loser_180 || 0), 0);
    const bestFinish = Math.max(0, ...manches.map(m => m.winner_finish || 0));
    const highlights = [
      all180 > 0 ? `💥 ${all180}×180` : "",
      bestFinish >= 100 ? `🎯 Finish ${bestFinish}` : "",
    ].filter(Boolean).join("  ") || null;
    // DRIX : le mouvement réel de chaque joueur (le bonus de performance est désactivé → ELO pur).
    const wTot = drixMap[wId] ?? 0, lTot = drixMap[lId] ?? 0;
    const cote = (nom, nbManches, m, total) => ({
      nom, nbManches, moy: m, elo: total, total,
      bonusManches: 0, bonusVolees: 0, nbVolees: 0, bonusFinish: 0, nbFinish: 0,
      xp: 0, xpLines: [],
    });
    const post = {
      duel_id: d.id,
      isAmical: d.type === "amical",
      isRivalite: d.type === "rivalite",
      isEnLigne: false,
      mode: d.mode || "501",
      headline: `🏆 ${wNom} bat ${lNom} ${wM}-${lM}`,
      highlights,
      winner: cote(wNom, wM, wMoy, wTot),
      loser: cote(lNom, lM, lMoy, lTot),
      manches,
    };
    // Pseudo-post : l'id reste celui du DUEL → les j'aime et commentaires déjà posés sont conservés.
    const pseudoPost = {
      id: d.id, joueur_id: wId, joueur_pseudo: wNom,
      joueur_photo: photosMap[wId] || null, date: item.date,
    };
    return (
      <DuelPost key={`match-${d.id}`} p={pseudoPost} d={post} C={C} cardBase={cardBase}
        joueur={joueur} likesMap={likesMap} commentsMap={commentsMap}
        tempsDepuis={tempsDepuis} setPage={setPage}/>
    );
  };

  const renderMilestone = (item) => {
    const m = item.data;
    const up = m.direction === "up";
    const { emoji, titre } = getDrixTitre(m.drix_apres || 1000);
    return (
      <div key={`drix-${m.id||item.date}`} style={{
        ...cardBase,
        background: up ? "linear-gradient(160deg,#052010,#0a0a0f)" : "linear-gradient(160deg,#120406,#0a0a0f)",
        border:`1px solid ${up?"#22c55e33":"#ef444433"}`,
        boxShadow:`0 4px 20px ${up?"rgba(34,197,94,0.08)":"rgba(239,68,68,0.08)"}`,
      }}>
        <div style={{ position:"absolute",top:0,left:0,right:0,height:2,background:up?"linear-gradient(90deg,#16a34a,#22c55e,#4ade80,#22c55e,#16a34a)":"linear-gradient(90deg,#dc2626,#ef4444,#f87171,#ef4444,#dc2626)",backgroundSize:"300% 100%",animation:"feedGlow 4s ease infinite" }}/>
        <div style={{ display:"flex",gap:14,alignItems:"center",padding:"4px 0 0" }}>
          <FeedAvatar photo={photosMap[m.joueur_id]||null} pseudo={m.joueur_pseudo} size={44} onClick={()=>setPage("profil-joueur-"+m.joueur_id)} status={up?"up":undefined}/>
          <div style={{ flex:1,minWidth:0 }}>
            <div onClick={()=>setPage("profil-joueur-"+m.joueur_id)} style={{ fontWeight:700,fontSize:14,color:C.text,cursor:"pointer" }}>{m.joueur_pseudo}</div>
            <div style={{ fontSize:13,color: up?"#22c55e":"#ef4444",fontWeight:700,marginTop:3,display:"flex",alignItems:"center",gap:5 }}>
              {up ? <TrendingUp size={13} color="#22c55e"/> : <TrendingDown size={13} color="#ef4444"/>}
              {up ? "Nouveau palier débloqué !" : "Palier perdu"}
            </div>
            <div style={{ fontSize:11,color:C.muted,marginTop:2 }}>{tempsDepuis(item.date)}</div>
          </div>
          {/* Rank badge on right */}
          <div style={{ textAlign:"center",flexShrink:0 }}>
            <div style={{ lineHeight:1,animation:"drixPop .5s ease-out both",display:"flex",justifyContent:"center" }}><EmoIcon e={emoji} size={36}/></div>
            <div style={{ fontSize:9,fontWeight:800,color:up?"#22c55e":"#ef4444",marginTop:2 }}>{m.drix_apres} DRIX</div>
          </div>
        </div>
        {/* Rank name pill */}
        <div style={{ margin:"10px 0 8px",display:"flex",alignItems:"center",gap:8 }}>
          <div style={{ display:"inline-flex",alignItems:"center",gap:6,background:up?"#22c55e18":"#ef444418",border:`1px solid ${up?"#22c55e44":"#ef444444"}`,borderRadius:20,padding:"4px 12px" }}>
            <span style={{ fontSize:12,fontWeight:800,color:up?"#4ade80":"#fca5a5" }}>{titre}</span>
            <span style={{ fontSize:11,color:C.muted }}>— {m.drix_avant||"?"} → {m.drix_apres} DRIX</span>
          </div>
        </div>
        <LikeButton refId={m.id} joueur={joueur} initialCount={likesMap[m.id]?.count||0} initialMyLike={likesMap[m.id]?.myLike||false}/>
        <CommentSection refId={m.id} joueur={joueur} initialComments={commentsMap[m.id]||[]}/>
      </div>
    );
  };

  const renderTrainingDrix = (item) => {
    const m = item.data;
    const gain = m.variation > 0;
    return (
      <div key={`tdrix-${m.id||item.date}`} style={{
        ...cardBase,
        background: gain ? "linear-gradient(160deg,#0d0500,#0a0a0f)" : "linear-gradient(160deg,#0d0101,#0a0a0f)",
        border:`1px solid ${gain?"#f9731630":"#ef444428"}`,
      }}>
        <div style={{ position:"absolute",top:0,left:0,right:0,height:2,background:gain?"linear-gradient(90deg,#c2410c,#f97316,#fb923c,#f97316,#c2410c)":"linear-gradient(90deg,#dc2626,#ef4444,#f87171,#ef4444,#dc2626)",backgroundSize:"300% 100%",animation:"feedGlow 4s ease infinite" }}/>
        <div style={{ display:"flex",gap:12,alignItems:"center",padding:"4px 0 0" }}>
          <FeedAvatar photo={photosMap[m.joueur_id]||null} pseudo={m.joueur_pseudo} size={44} onClick={()=>setPage("profil-joueur-"+m.joueur_id)} status={gain?"hot":undefined}/>
          <div style={{ flex:1,minWidth:0 }}>
            <div onClick={()=>setPage("profil-joueur-"+m.joueur_id)} style={{ fontWeight:700,fontSize:14,color:C.text,cursor:"pointer" }}>{m.joueur_pseudo}</div>
            <div style={{ fontSize:13,color: gain?"#f97316":"#ef4444",fontWeight:700,marginTop:3,display:"flex",alignItems:"center",gap:5 }}>
              <Target size={13} color={gain?"#f97316":"#ef4444"}/>
              Comptage de finish
            </div>
            <div style={{ fontSize:11,color:C.muted,marginTop:2 }}>{tempsDepuis(item.date)} · {m.drix_apres} DRIX au total</div>
          </div>
          {/* DRIX badge prominent */}
          <div style={{ flexShrink:0,textAlign:"center",background:gain?"#f9731618":"#ef444418",border:`1px solid ${gain?"#f9731640":"#ef444440"}`,borderRadius:12,padding:"8px 12px",animation:"drixPop .4s ease-out both" }}>
            <div style={{ fontSize:10,color:gain?"#fb923c":"#fca5a5",fontWeight:700,marginBottom:2 }}>DRIX</div>
            <div style={{ fontSize:24,fontWeight:900,color:gain?"#f97316":"#ef4444",lineHeight:1 }}>{gain?"+":""}{m.variation}</div>
          </div>
        </div>
        <div style={{ marginTop:10 }}>
          <LikeButton refId={m.id} joueur={joueur} initialCount={likesMap[m.id]?.count||0} initialMyLike={likesMap[m.id]?.myLike||false}/>
        </div>
        <CommentSection refId={m.id} joueur={joueur} initialComments={commentsMap[m.id]||[]}/>
      </div>
    );
  };

  const renderPresence = (item) => {
    const p = item.data;
    const bar = bars?.find(b=>b.slug===p.bar_slug);
    return (
      <div key={`pres-${p.id||item.date}`} style={{
        ...cardBase,
        background:"linear-gradient(160deg,#030d1a,#0a0a0f)",
        border:"1px solid #3b82f628",
        boxShadow:"0 4px 20px rgba(59,130,246,0.07)",
      }}>
        <div style={{ position:"absolute",top:0,left:0,right:0,height:2,background:"linear-gradient(90deg,#1d4ed8,#3b82f6,#60a5fa,#3b82f6,#1d4ed8)",backgroundSize:"300% 100%",animation:"feedGlow 4s ease infinite" }}/>
        <div style={{ display:"flex",gap:12,alignItems:"center",padding:"4px 0 0" }}>
          <FeedAvatar photo={photosMap[p.joueur_id]||null} pseudo={p.joueur_pseudo} size={44} onClick={()=>setPage("profil-joueur-"+p.joueur_id)} status="online"/>
          <div style={{ flex:1,minWidth:0 }}>
            <div onClick={()=>setPage("profil-joueur-"+p.joueur_id)} style={{ fontWeight:700,fontSize:14,color:C.text,cursor:"pointer" }}>{p.joueur_pseudo}</div>
            <div style={{ fontSize:13,color:"#60a5fa",fontWeight:700,marginTop:3,display:"flex",alignItems:"center",gap:5 }}>
              <MapPin size={13} color="#60a5fa"/>
              {bar ? bar.nom : p.bar_slug || "Bar de fléchettes"}
            </div>
            <div style={{ fontSize:11,color:C.muted,marginTop:2 }}>{tempsDepuis(item.date)}</div>
          </div>
          {/* Live pill */}
          <div style={{ display:"flex",alignItems:"center",gap:5,background:"#3b82f618",border:"1px solid #3b82f640",borderRadius:20,padding:"4px 10px",flexShrink:0 }}>
            <span style={{ width:6,height:6,borderRadius:"50%",background:"#60a5fa",display:"inline-block",animation:"livePulse 1.4s infinite" }}/>
            <span style={{ fontSize:11,fontWeight:800,color:"#60a5fa" }}>PRÉSENT</span>
          </div>
        </div>
        <div style={{ marginTop:10 }}>
          <LikeButton refId={p.id} joueur={joueur} initialCount={likesMap[p.id]?.count||0} initialMyLike={likesMap[p.id]?.myLike||false}/>
        </div>
        <CommentSection refId={p.id} joueur={joueur} initialComments={commentsMap[p.id]||[]}/>
      </div>
    );
  };

  const renderItem = (item, idx) => {
    if (item.type==="post") return renderPost(item);
    if (item.type==="match") return renderMatch(item);
    if (item.type==="drix_milestone") return renderMilestone(item);
    if (item.type==="training_drix") return renderTrainingDrix(item);
    if (item.type==="presence") return renderPresence(item);
    return null;
  };

  // ── Date separator ────────────────────────────────────────────────────────
  const DateSeparator = ({ label, icon: Icon, color="#334155" }) => (
    <div style={{ display:"flex",alignItems:"center",gap:10,margin:"8px 0 14px" }}>
      <div style={{ flex:1,height:1,background:"linear-gradient(90deg,transparent,#ffffff14,transparent)" }}/>
      <div style={{ display:"flex",alignItems:"center",gap:5 }}>
        {Icon && <Icon size={11} color={color}/>}
        <span style={{ fontSize:10,fontWeight:900,color,letterSpacing:1.8 }}>{label}</span>
      </div>
      <div style={{ flex:1,height:1,background:"linear-gradient(90deg,transparent,#ffffff14,transparent)" }}/>
    </div>
  );

  // ── Joueur de la semaine de l'asso — carte esport "platine" ────────────────
  const renderAssoMvp = () => {
    if (!assoMvp) return null;
    const { pseudo, photo, drix, moyenne, wins, losses, winRate, periode, assoNom, id } = assoMvp;
    const PLAT = "#cbd5e1";
    const assoLabel = ((assoNom || "").split(/\s[–—-]\s/)[0] || "").trim(); // retire le suffixe " – Fléchettes"
    const MvpStat = ({ label, value, color }) => (
      <div style={{ flex:"1 1 0", minWidth:64, background:"#ffffff0a", border:"1px solid #ffffff14", borderRadius:10, padding:"7px 8px", textAlign:"center" }}>
        <div style={{ fontSize:8.5, fontWeight:900, color:"#94a3b8", letterSpacing:1.2, marginBottom:3 }}>{label}</div>
        <div style={{ fontSize:16, fontWeight:900, color, lineHeight:1, fontVariantNumeric:"tabular-nums" }}>{value}</div>
      </div>
    );
    return (
      <div style={{ marginBottom:20 }}>
        <style>{`
          @keyframes mvpShine { 0%{transform:translateX(-130%) skewX(-18deg)} 60%,100%{transform:translateX(360%) skewX(-18deg)} }
          @keyframes mvpRing  { to { transform:rotate(360deg) } }
        `}</style>
        <div style={{ textAlign:"center", marginBottom:10, lineHeight:1.45 }}>
          <Crown size={13} color={PLAT} style={{ verticalAlign:"-2px", marginRight:6 }}/>
          <span style={{ fontSize:11, fontWeight:900, color:PLAT, letterSpacing:1.5 }}>
            JOUEUR DE {periode === "semaine" ? "LA SEMAINE" : "LA SAISON"}{assoLabel ? ` · ${assoLabel.toUpperCase()}` : ""}
          </span>
        </div>
        <div onClick={() => id && setPage("profil-joueur-" + id)}
          style={{ position:"relative", overflow:"hidden", borderRadius:18, padding:"16px",
            background:"linear-gradient(135deg,#1b2230 0%,#0d1017 55%,#10141c 100%)",
            border:"1.5px solid #b9c4d6aa", cursor:"pointer",
            boxShadow:"0 0 30px #cbd5e122, 0 4px 18px #00000066, inset 0 1px 0 #ffffff22" }}>
          {/* halo platine + balayage */}
          <div aria-hidden style={{ position:"absolute", top:-40, right:-30, width:160, height:160, borderRadius:"50%", background:"radial-gradient(circle,#cbd5e122 0%,transparent 70%)", pointerEvents:"none" }}/>
          <div aria-hidden style={{ position:"absolute", top:0, left:0, bottom:0, width:80, background:"linear-gradient(90deg,transparent,#ffffff26,transparent)", animation:"mvpShine 3.6s ease-in-out infinite", pointerEvents:"none" }}/>
          <div style={{ position:"relative", display:"flex", alignItems:"center", gap:14 }}>
            {/* Photo + anneau platine animé */}
            <div style={{ position:"relative", flexShrink:0, width:76, height:76 }}>
              <div style={{ position:"absolute", inset:-3, borderRadius:"50%", background:"conic-gradient(#f8fafc,#94a3b8,#e5e7eb,#64748b,#f8fafc)", animation:"mvpRing 6s linear infinite", filter:"drop-shadow(0 0 6px #cbd5e166)" }}/>
              <div style={{ position:"absolute", inset:0, borderRadius:"50%", overflow:"hidden", border:"2px solid #0d1017", background:"#0d1017", display:"flex", alignItems:"center", justifyContent:"center" }}>
                {photo
                  ? <img src={photo} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/>
                  : <span style={{ fontWeight:900, fontSize:28, color:PLAT }}>{(pseudo || "?")[0].toUpperCase()}</span>}
              </div>
            </div>
            {/* Infos + stats */}
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontWeight:900, fontSize:19, color:"#f1f5f9", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", textShadow:"0 0 14px #cbd5e144" }}>{pseudo}</div>
              <div style={{ fontSize:11, fontWeight:700, color:"#94a3b8", marginTop:1, marginBottom:8, display:"flex", alignItems:"center", gap:4 }}>
                <Gem size={11} color={PLAT}/> {drix ?? 1000} DRIX
              </div>
              <div style={{ display:"flex", gap:6 }}>
                <MvpStat label="MOYENNE" value={moyenne ? moyenne.toFixed(1) : "—"} color="#e5e7eb"/>
                <MvpStat label="V / D" value={`${wins}-${losses}`} color="#22c55e"/>
                <MvpStat label="WIN" value={`${Math.round(winRate * 100)}%`} color="#60a5fa"/>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ── Feed with date separators ──────────────────────────────────────────────
  const renderFeedWithSeparators = () => {
    if (!feed.length) return null;
    const now = Date.now();
    const todayStart = new Date(); todayStart.setHours(0,0,0,0);
    const yesterdayStart = new Date(todayStart); yesterdayStart.setDate(yesterdayStart.getDate()-1);
    const weekStart = new Date(todayStart); weekStart.setDate(weekStart.getDate()-7);
    const todayTs = todayStart.getTime();
    const yestTs = yesterdayStart.getTime();
    const weekTs = weekStart.getTime();

    const getLabel = (ts) => {
      if (ts >= todayTs) return "AUJOURD'HUI";
      if (ts >= yestTs) return "HIER";
      if (ts >= weekTs) return "CETTE SEMAINE";
      return "PLUS TÔT";
    };
    const labelIcon = { "AUJOURD'HUI":Flame, "HIER":Clock, "CETTE SEMAINE":Clock, "PLUS TÔT":Clock };
    const labelColor = { "AUJOURD'HUI":"#f97316", "HIER":"#64748b", "CETTE SEMAINE":"#475569", "PLUS TÔT":"#334155" };

    let lastLabel = null;
    const result = [];
    feed.forEach((item, idx) => {
      const label = getLabel(item.date);
      if (label !== lastLabel) {
        lastLabel = label;
        result.push(
          <DateSeparator key={`sep-${label}-${idx}`} label={label} icon={labelIcon[label]} color={labelColor[label]}/>
        );
      }
      const el = renderItem(item, idx);
      // Aucune carte n'avait d'ancre dans la page (juste une `key` React, invisible du DOM).
      // On enveloppe ici, en UN seul endroit, plutôt que dans les 9 composants de carte.
      if (el) {
        const idCarte = item.data?.id;
        const vise = idCarte && idCarte === surligne;
        result.push(
          <div key={`anc-${idCarte || idx}`} id={idCarte ? "carte-"+idCarte : undefined}
            style={vise ? { outline:`2px solid ${C.accent}`, outlineOffset:3, borderRadius:20, transition:"outline-color .4s" } : undefined}>
            {el}
          </div>
        );
      }
    });
    return result;
  };

  return (
    <div style={{ maxWidth:700,margin:"0 auto",padding:"20px 16px" }}>
      <style>{`
        @keyframes feedGlow { 0%,100%{background-position:0% 50%} 50%{background-position:100% 50%} }
        @keyframes feedIn { from{opacity:0;transform:translateY(12px)} to{opacity:1;transform:translateY(0)} }
        @keyframes feedShine { 0%{transform:translateX(-120%) skewX(-12deg)} 100%{transform:translateX(320%) skewX(-12deg)} }
        @keyframes drixPop { 0%{transform:scale(.7);opacity:0} 60%{transform:scale(1.12)} 100%{transform:scale(1);opacity:1} }
        @keyframes livePulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.4;transform:scale(1.35)} }
      `}</style>

      {/* Ligne du haut : retour à gauche, rafraîchir à droite (il était dans le bandeau,
          qui est maintenant une image et ne peut donc plus rien contenir de cliquable). */}
      <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10,gap:8 }}>
        <button onClick={()=>setPage("home")} style={{ background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:13,display:"flex",alignItems:"center",gap:6,padding:"10px 6px",minHeight:44,touchAction:"manipulation" }}><ArrowLeft size={16}/> Accueil</button>
        <button onClick={()=>{ setLoading(true); setRefreshTick(t=>t+1); }} title="Rafraîchir" aria-label="Rafraîchir le fil"
          style={{ background:"rgba(255,255,255,0.05)",border:"1px solid rgba(255,255,255,0.08)",color:C.muted,cursor:"pointer",borderRadius:10,minWidth:44,minHeight:44,display:"flex",alignItems:"center",justifyContent:"center",touchAction:"manipulation",transition:"all .15s",flexShrink:0 }}>
          <RefreshCw size={16}/>
        </button>
      </div>

      {/* ── Bandeau (image fournie : titre et sous-titre sont dessinés dedans) ── */}
      <img src="/comptoir/bandeau.webp" alt="Le Comptoir — l'actualité de tes amis"
        width={1600} height={420} decoding="async"
        style={{ display:"block",width:"100%",height:"auto",borderRadius:20,marginBottom:20 }}/>

      {/* ── Onglets ── */}
      <div style={{ display:"flex", gap:10, marginBottom:12 }}>
        <button className="dp-btn3d" onClick={()=>setMainTab("feed")} style={{ flex:1, ...boutonRelief(mainTab==="feed","#a78bfa") }}>
          <Users size={15} color={mainTab==="feed"?"#c4b5fd":C.muted}/>Comptoir des amis
        </button>
        <button className="dp-btn3d" onClick={()=>setMainTab("live")} style={{ flex:1, ...boutonRelief(mainTab==="live","#ef4444") }}>
          <span style={{ display:"inline-block",width:8,height:8,borderRadius:"50%",background:"#ef4444",flexShrink:0,animation:"livePulse 1.2s infinite" }}/>
          Live
          {liveCount > 0 && (
            <span style={{ background:"#ef4444",color:"#fff",borderRadius:20,fontSize:10,fontWeight:900,padding:"1px 7px",marginLeft:2,lineHeight:1.6 }}>{liveCount}</span>
          )}
        </button>
      </div>

      {/* ── TOURNÉE GÉNÉRALE — bouton à part, SOUS la barre d'onglets ──
          Ce n'est pas un 3e onglet : à 375 px de large, trois onglets écrasent les
          libellés. Même choix que pour « Actualité du club ». */}
      <button className="dp-btn3d" onClick={()=>setMainTab(mainTab==="tournee"?"feed":"tournee")}
        style={{ width:"100%", marginBottom:20, ...boutonRelief(mainTab==="tournee", C.accent),
          color: mainTab==="tournee" ? "#fff" : C.text }}>
        <EmoText s="🍻 Comptoir Tournée générale"/>
        {nouveauxPublics > 0 && mainTab !== "tournee" && (
          <span style={{ background:"#ef4444", color:"#fff", borderRadius:20, fontSize:10, fontWeight:900,
            padding:"1px 7px", lineHeight:1.6, boxShadow:"0 0 8px #ef444488" }}>
            {nouveauxPublics > 99 ? "99+" : nouveauxPublics}
          </span>
        )}
        {mainTab!=="tournee" && nouveauxPublics === 0 && <span style={{ fontSize:11, fontWeight:600, color:C.muted }}>· tout le monde</span>}
      </button>

      {mainTab==="tournee" ? (
        <TourneeGenerale joueur={joueur} setPage={setPage} focusRefId={focusRefId}/>
      ) : mainTab==="live" ? (
        <PageLive joueur={joueur} setPage={setPage}/>
      ) : (<>

      {/* ── Compositeur de post ── */}
      {joueur && (
        <div style={{ background:"linear-gradient(160deg,#0e0e14,#0b0b10)",border:"1px solid #ffffff0e",borderRadius:16,padding:16,marginBottom:20,boxShadow:"0 2px 16px rgba(0,0,0,0.3)" }}>
          <div style={{ display:"flex",gap:10,alignItems:"flex-start",marginBottom:12 }}>
            <FeedAvatar photo={joueur.photo} pseudo={joueur.pseudo} size={44}/>
            <textarea
              value={texte}
              onChange={e=>setTexte(e.target.value)}
              onKeyDown={e=>{ if(e.key==="Enter"&&e.ctrlKey) publier(); }}
              placeholder="Quoi de neuf au comptoir ? (Ctrl+Entrée pour publier)"
              style={{ flex:1,background:"#070710",border:`1px solid ${texte.trim()||photoData?"#a78bfa55":"#ffffff10"}`,borderRadius:12,padding:"10px 12px",color:"#e2e8f0",fontSize:14,resize:"none",height:70,fontFamily:"inherit",outline:"none",boxSizing:"border-box",transition:"border-color .15s" }}
              maxLength={500}
            />
          </div>

          {/* Aperçu de la photo attachée */}
          {photoData && (
            <div style={{ position:"relative", marginLeft:54, marginBottom:10, borderRadius:12, overflow:"hidden", border:"1px solid #a78bfa55", maxHeight:220 }}>
              <img src={photoData} alt="" style={{ width:"100%", maxHeight:220, objectFit:"cover", display:"block" }}/>
              <button onClick={()=>setPhotoData(null)}
                style={{ position:"absolute", top:6, right:6, background:"#000000bb", border:"none", color:"#fff", borderRadius:"50%", width:26, height:26, cursor:"pointer", fontSize:14, lineHeight:1, fontWeight:900, touchAction:"manipulation" }}>
                <X size={14}/>
              </button>
            </div>
          )}

          {/* Quick actions */}
          <div style={{ display:"flex",gap:8,alignItems:"center" }}>
            <input ref={photoInputRef} type="file" accept="image/*" style={{display:"none"}} onChange={handlePhotoPick}/>
            <button onClick={()=>photoInputRef.current?.click()}
              style={{ display:"flex",alignItems:"center",gap:5,background:photoData?"#a78bfa22":"transparent",border:`1px solid ${photoData?"#a78bfa77":"#ffffff0a"}`,borderRadius:8,padding:"5px 10px",fontSize:12,color:photoData?"#a78bfa":C.muted,cursor:"pointer",touchAction:"manipulation" }} title="Photo">
              <Camera size={13} color={photoData?"#a78bfa":"#64748b"}/> {photoData ? "Photo prête" : "Photo"}
            </button>
            <div style={{ flex:1 }}/>
            <span style={{ fontSize:11,color:"#334155" }}>{texte.length}/500</span>
            <button onClick={publier} disabled={(!texte.trim()&&!photoData)||posting}
              style={{ background:(texte.trim()||photoData)?"linear-gradient(135deg,#7c3aed,#a78bfa)":"#1e1e1e",color:(texte.trim()||photoData)?"#fff":C.muted,border:"none",borderRadius:10,padding:"8px 18px",fontWeight:700,fontSize:14,cursor:(texte.trim()||photoData)&&!posting?"pointer":"default",transition:"all .15s",opacity:posting?.6:1 }}>
              {posting ? "…" : "Publier"}
            </button>
          </div>
        </div>
      )}

      {erreur && (
        <div style={{ background:"#ef444418",border:"1px solid #ef444440",borderRadius:12,padding:"10px 14px",color:"#ef4444",fontSize:13,marginBottom:16,display:"flex",alignItems:"center",gap:8 }}>
          <AlertCircle size={14}/> {erreur}
        </div>
      )}

      {/* ── Feed ── */}
      {/* On vient de l'Actualité mais la carte n'existe plus : le dire, plutôt que de
          laisser l'utilisateur devant un fil ordinaire en se demandant où est sa carte. */}
      {focusIntrouvable && !loading && (
        <div style={{ background:"#1a1408", border:"1px solid #f59e0b55", borderRadius:12, padding:"12px 14px", marginBottom:14, fontSize:13, color:"#fcd34d", lineHeight:1.5 }}>
          ⚠️ Cette publication n'existe plus — elle a dû être supprimée.
        </div>
      )}

      {loading ? (
        /* Skeleton loading */
        <div>
          {[1,2,3].map(i=>(
            <div key={i} style={{ background:"#0e0e14",border:"1px solid #ffffff08",borderRadius:16,padding:16,marginBottom:12 }}>
              <div style={{ display:"flex",gap:10,alignItems:"center",marginBottom:12 }}>
                <div style={{ width:44,height:44,borderRadius:"50%",background:"#1a1a24" }}/>
                <div style={{ flex:1 }}>
                  <div style={{ width:"40%",height:12,background:"#1a1a24",borderRadius:6,marginBottom:6 }}/>
                  <div style={{ width:"25%",height:10,background:"#14141e",borderRadius:6 }}/>
                </div>
              </div>
              <div style={{ height:80,background:"#0d0d18",borderRadius:12,marginBottom:10 }}/>
              <div style={{ display:"flex",gap:6 }}>
                <div style={{ width:60,height:28,background:"#14141e",borderRadius:8 }}/>
                <div style={{ width:60,height:28,background:"#14141e",borderRadius:8 }}/>
              </div>
            </div>
          ))}
        </div>
      ) : !joueur ? (
        <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:"32px 20px",textAlign:"center" }}>
          <h2 style={{ fontWeight:800,fontSize:18,marginBottom:8 }}>Le Comptoir de tes amis</h2>
          <p style={{ fontSize:14,lineHeight:1.65,maxWidth:300,margin:"0 auto 18px" }}>Connecte-toi pour voir les matchs et les messages de tes amis.</p>
          <Btn onClick={()=>demanderConnexion("communaute")} style={{ minHeight:44 }}>Se connecter</Btn>
        </div>
      ) : feed.length === 0 ? (
        <div style={{ background:"linear-gradient(160deg,#0e0e14,#0b0b10)",border:"1px solid #ffffff08",borderRadius:16,padding:48,textAlign:"center" }}>
          <div style={{ marginBottom:14,display:"flex",justifyContent:"center" }}><EmoIcon e="🎯" size={56} color={C.accent}/></div>
          <h2 style={{ fontWeight:800,fontSize:18,marginBottom:8,color:"#e2e8f0" }}>Le comptoir est calme…</h2>
          <p style={{ color:C.muted,fontSize:14,lineHeight:1.65,maxWidth:280,margin:"0 auto" }}>
            Ajoute des amis et lancez des duels pour faire vibrer le fil d'actu !
          </p>
        </div>
      ) : (
        <div>
          {renderAssoMvp()}
          {renderFeedWithSeparators()}
        </div>
      )}
      </>)}
    </div>
  );
};

// ── PAGE MODE JEU ─────────────────────────────────────────────────────────────
// ── PAGE BARS — REWORK COMPLET ────────────────────────────────────────────────
const Bars = ({ bars, associations=[], setPage, setBarSlug, setAssoSlug=()=>{}, villeFilter, setVilleFilter, barsActifs }) => {
  const [search, setSearch]       = useState("");
  const [view, setView]           = useState("carte");
  const [typeVue, setTypeVue]     = useState("bars");
  const [userPos, setUserPos]     = useState(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoErr, setGeoErr]       = useState("");
  const [chipFilter, setChipFilter] = useState("tous");
  const [joueursPresentAujourd, setJoueursPresentAujourd] = useState(0);
  const [presencesParBar, setPresencesParBar] = useState({}); // {bar_slug: count}
  const [recosParBar, setRecosParBar] = useState({}); // {bar_slug: nb de recommandations}
  const [liveActivity, setLiveActivity] = useState([]); // récent : presences + duels

  useEffect(() => { if (villeFilter) { setSearch(villeFilter); setVilleFilter(null); } }, [villeFilter]);

  // Nombre de recommandations par bar (table optionnelle → dégrade en {} si absente)
  useEffect(() => {
    sb(`bar_recommandations?select=bar_slug`).then(rows => {
      const counts = {};
      for (const r of (rows||[])) if (r.bar_slug) counts[r.bar_slug] = (counts[r.bar_slug]||0) + 1;
      setRecosParBar(counts);
    }).catch(() => setRecosParBar({}));
  }, []);

  // Stats live : nb joueurs actifs aujourd'hui + breakdown par bar + activité récente
  useEffect(() => {
    const today = new Date().toISOString().slice(0,10);
    const todayStart = new Date(); todayStart.setHours(0,0,0,0);
    Promise.all([
      sb(`presences?date_jour=eq.${today}&select=joueur_id,bar_slug,joueur_pseudo,heure&order=heure.desc&limit=100`),
      // Cassé de mai à sept. 2026 : duels.date est en MILLISECONDES (on envoyait une date ISO) et
      // la table duels n'a PAS de colonne bar_slug → erreur 400, et le Promise.all entier tombait :
      // ni présences, ni activité récente. Le .catch garde les présences si les duels échouent.
      sb(`duels?statut=eq.termine&date=gte.${todayStart.getTime()}&order=date.desc&limit=10&select=gagnant_pseudo,challenger_pseudo,defie_pseudo,date`).catch(() => []),
    ]).then(([pres, duels]) => {
      const presArr = pres || [];
      setJoueursPresentAujourd(new Set(presArr.map(p => p.joueur_id)).size);
      // Compte par bar
      const counts = {};
      for (const p of presArr) {
        if (p.bar_slug) counts[p.bar_slug] = (counts[p.bar_slug] || 0) + 1;
      }
      setPresencesParBar(counts);
      // Activité récente : duels gagnés + arrivées (5 dernières)
      const events = [];
      (duels || []).forEach(d => {
        const adv = d.gagnant_pseudo === d.challenger_pseudo ? d.defie_pseudo : d.challenger_pseudo;
        events.push({ type:"duel", date: d.date, label:`🏆 ${d.gagnant_pseudo} a battu ${adv}` });   // un duel n'a pas de bar
      });
      // Présences récentes (uniquement les arrivées les + récentes)
      const seenJoueurs = new Set();
      presArr.slice(0, 20).forEach(p => {
        if (seenJoueurs.has(p.joueur_id)) return;
        seenJoueurs.add(p.joueur_id);
        const ts = p.heure ? new Date(p.heure).getTime() : Date.now();
        if (events.length < 8) events.push({ type:"presence", date: ts, label:`📍 ${p.joueur_pseudo} est arrivé`, bar:p.bar_slug });
      });
      events.sort((a,b) => (b.date||0) - (a.date||0));
      setLiveActivity(events.slice(0, 6));
    }).catch(() => {});
  }, []);

  // Helper temps relatif court
  const tempsDepuisShort = (ts) => {
    if (!ts) return "";
    const diff = Date.now() - ts;
    const m = Math.floor(diff / 60000);
    if (m < 1) return "à l'instant";
    if (m < 60) return `${m}min`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h`;
    return `${Math.floor(h/24)}j`;
  };

  // Top bars du moment (par nombre de présences aujourd'hui)
  const spotsDuMoment = useMemo(() => {
    return bars
      .map(b => ({ ...b, _present: presencesParBar[b.slug] || 0, _actif: barsActifs.includes(b.slug) }))
      .filter(b => b._present > 0 || b._actif)
      .sort((a,b) => b._present - a._present)
      .slice(0, 6);
  }, [bars, presencesParBar, barsActifs]);

  // Compteurs pour chips
  const chipCounts = useMemo(() => ({
    tous: bars.length,
    actifs: barsActifs.length,
    traditionnel: bars.filter(b => ["traditionnel","trad-auto","les deux"].includes(b.type)).length,
    electronique: bars.filter(b => ["electronique","les deux"].includes(b.type)).length,
    tournois: bars.filter(b => b.tournois).length,
    maintenant: bars.filter(b => barsActifs.includes(b.slug) || (presencesParBar[b.slug] || 0) > 0).length,
  }), [bars, barsActifs, presencesParBar]);

  const geolocate = () => {
    if (!navigator.geolocation) { setGeoErr("Géolocalisation non supportée"); return; }
    if (userPos) { setUserPos(null); setGeoErr(""); return; }
    setGeoLoading(true); setGeoErr("");
    navigator.geolocation.getCurrentPosition(
      pos => { setUserPos({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setGeoLoading(false); setSearch(""); },
      err => { setGeoErr(err.code===1 ? "Permission refusée — autorise la localisation" : err.code===3 ? "Délai dépassé — réessaie" : "Position indisponible"); setGeoLoading(false); },
      { timeout: 10000, maximumAge: 60000 }
    );
  };

  const filteredBars = useMemo(() => {
    const q = search.toLowerCase();
    let list = bars.filter(b => {
      if (q && !b.ville?.toLowerCase().includes(q) && !b.nom?.toLowerCase().includes(q)) return false;
      if (chipFilter === "maintenant"    && !barsActifs.includes(b.slug) && !(presencesParBar[b.slug] > 0)) return false;
      if (chipFilter === "actifs"        && !barsActifs.includes(b.slug)) return false;
      if (chipFilter === "traditionnel"  && !["traditionnel","trad-auto","les deux"].includes(b.type)) return false;
      if (chipFilter === "electronique"  && !["electronique","les deux"].includes(b.type))             return false;
      if (chipFilter === "tournois"      && !b.tournois)                  return false;
      if (typeVue === "tournois"         && !b.tournois)                  return false;
      return true;
    });
    if (userPos) {
      list = list.map(b => { const la=num(b.lat), lo=num(b.lng); return { ...b, _dist: la!=null&&lo!=null ? haversine(userPos.lat,userPos.lng,la,lo) : Infinity }; })
                 .sort((a,b) => a._dist - b._dist);
    }
    return list;
  }, [bars, search, chipFilter, typeVue, barsActifs, userPos]);

  const filteredAssos = useMemo(() => {
    const q = search.toLowerCase();
    return associations.filter(a => {
      if (q && !a.ville?.toLowerCase().includes(q) && !a.nom?.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [associations, search]);

  // ── Thèmes par onglet ────────────────────────────────────────────────────────
  const THEMES = {
    bars:    { accent:"#f97316", glow:"#f9731644", bg:"linear-gradient(160deg,#0f0f0f 0%,#1a0800 60%,#0f0f0f 100%)", chip:"#f97316" },
    assos:   { accent:"#7c3aed", glow:"#7c3aed44", bg:"linear-gradient(160deg,#0a0a14 0%,#0d0722 60%,#0a0a14 100%)", chip:"#a78bfa" },
    tournois:{ accent:"#dc2626", glow:"#dc262644", bg:"linear-gradient(160deg,#0f0a0a 0%,#1a0a0a 60%,#0a0a0f 100%)", chip:"#fbbf24" },
  };
  const T = THEMES[typeVue];

  // ── Styles partagés ──────────────────────────────────────────────────────────
  const tabBtn = (active, col) => ({
    flex:1, padding:"13px 6px", borderRadius:14,
    border: `2px solid ${active ? col : "#2a2a2a"}`,
    background: active ? col+"22" : "transparent",
    color: active ? col : "#64748b",
    fontWeight: active ? 800 : 500, fontSize:13,
    cursor:"pointer", transition:"all .2s",
    display:"flex", alignItems:"center", justifyContent:"center", gap:6,
  });

  return (
    <div style={{ minHeight:"100vh", background:T.bg, fontFamily:"Inter,sans-serif" }}>
      <style>{`
        @keyframes pulse-dot { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.6;transform:scale(1.4)} }
        @keyframes glow-bar { 0%,100%{box-shadow:0 0 20px ${T.glow}} 50%{box-shadow:0 0 40px ${T.glow},0 0 80px ${T.glow}55} }
        .chip-scroll::-webkit-scrollbar{display:none}
      `}</style>

      <div style={{ maxWidth:980, margin:"0 auto", padding:"20px 16px 100px" }}>

        {/* ── ONGLETS PRINCIPAUX ─────────────────────────────────────────────── */}
        <div style={{ display:"flex", gap:8, marginBottom:20 }}>
          <button onClick={()=>{ setTypeVue("bars"); setChipFilter("tous"); }} style={tabBtn(typeVue==="bars","#f97316")}>
            <Building2 size={20}/>
            <span>Bars</span>
            <span style={{
              background: typeVue==="bars" ? "#f9731633" : "#2a2a2a",
              color: typeVue==="bars" ? "#f97316" : "#64748b",
              fontSize:11, fontWeight:800, padding:"2px 7px", borderRadius:10,
              minWidth:24, textAlign:"center",
            }}>{bars.length}</span>
          </button>
          <button onClick={()=>{ setTypeVue("assos"); setChipFilter("tous"); }} style={tabBtn(typeVue==="assos","#7c3aed")}>
            <Users size={20}/>
            <span>Associations</span>
            <span style={{
              background: typeVue==="assos" ? "#7c3aed33" : "#2a2a2a",
              color: typeVue==="assos" ? "#a78bfa" : "#64748b",
              fontSize:11, fontWeight:800, padding:"2px 7px", borderRadius:10,
              minWidth:24, textAlign:"center",
            }}>{associations.length}</span>
          </button>
        </div>

        {/* ══════════════════════════════════════════════════════════════════════ */}
        {/* ── VUE BARS ──────────────────────────────────────────────────────── */}
        {/* ══════════════════════════════════════════════════════════════════════ */}
        {typeVue === "bars" && (<>

          {/* ── Bandeau (image fournie : le titre et le cadre sont dessinés dedans) ──
              Le titre étant DANS l'image, `alt` porte ce qu'il faut lire à voix haute — sans
              lui, un lecteur d'écran n'annoncerait plus du tout le nom de la page. */}
          <img src="/bars/bandeau.webp" alt="Bars à fléchettes"
            width={1600} height={360} decoding="async"
            style={{ display:"block", width:"100%", height:"auto", borderRadius:20, marginBottom:14 }}/>

          {/* Les capsules VIVANTES (elles changent d'un soir à l'autre) passent SOUS le bandeau :
              elles ne peuvent plus tenir dedans, tout y est dessiné. Les deux compteurs figés
              — « X référencés » et « X tournois » — ont été retirés : le nombre de bars est déjà
              sur l'onglet au-dessus et les tournois ont leur propre filtre juste en dessous. */}
          {(barsActifs.length > 0 || joueursPresentAujourd > 0) && (
            <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:14 }}>
              {barsActifs.length > 0 && (
                <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"4px 10px", borderRadius:14, background:"linear-gradient(135deg,#22c55e22,#22c55e08)", border:"1px solid #22c55e77", fontSize:10, fontWeight:800, color:"#22c55e" }}>
                  <span style={{ width:6,height:6,borderRadius:"50%",background:"#22c55e",animation:"pulse-dot 2s infinite" }}/>
                  {barsActifs.length} actifs ce soir
                </span>
              )}
              {joueursPresentAujourd > 0 && (
                <span style={{ display:"inline-flex", alignItems:"center", gap:5, padding:"4px 10px", borderRadius:14, background:"linear-gradient(135deg,#60a5fa22,#60a5fa08)", border:"1px solid #60a5fa77", fontSize:10, fontWeight:800, color:"#60a5fa" }}>
                  <EmoIcon e="👥" size={10}/>{joueursPresentAujourd} joueur{joueursPresentAujourd > 1 ? "s" : ""} aujourd'hui
                </span>
              )}
            </div>
          )}

          {/* ── SPOTS DU MOMENT (carrousel horizontal) ── */}
          {spotsDuMoment.length > 0 && (
            <div style={{ marginBottom:14 }}>
              <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:8 }}>
                <span style={{ fontSize:11, fontWeight:900, color:"#f97316", letterSpacing:1.5, display:"inline-flex", alignItems:"center", gap:5 }}>
                  <EmoIcon e="🔥" size={11} color="#f97316"/>SPOTS DU MOMENT
                </span>
                <span style={{ fontSize:10, color:"#64748b" }}>swipe →</span>
              </div>
              <div className="chip-scroll" style={{ display:"flex", gap:10, overflowX:"auto", paddingBottom:6 }}>
                {spotsDuMoment.map(b => (
                  <div key={b.slug} onClick={()=>{ setBarSlug(b.slug); setPage("bar"); }}
                    style={{
                      flexShrink:0, width:200,
                      background: b._actif ? "linear-gradient(135deg,#052e1633,#0a0a14)" : "linear-gradient(135deg,#1a0f00,#0a0500)",
                      border:`1px solid ${b._actif ? "#22c55e88" : "#f9731644"}`,
                      borderRadius:14, padding:"10px 12px",
                      cursor:"pointer", position:"relative", overflow:"hidden",
                      boxShadow: b._actif ? "0 0 16px #22c55e22" : "none",
                    }}>
                    {b._actif && (
                      <div style={{ position:"absolute", top:0, left:0, right:0, height:2, background:"linear-gradient(90deg,#22c55e,transparent)" }}/>
                    )}
                    <div style={{ display:"flex", alignItems:"center", gap:7, marginBottom:6 }}>
                      <span style={{ fontSize:18 }}>{b._actif ? "🟢" : "🍺"}</span>
                      <span style={{ fontWeight:900, fontSize:13, color:"#f1f5f9", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", flex:1 }}>{b.nom}</span>
                    </div>
                    <div style={{ fontSize:10, color:"#94a3b8", marginBottom:6, display:"flex", alignItems:"center", gap:4 }}>
                      <MapPin size={9}/> {b.ville}
                    </div>
                    <div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
                      {b._present > 0 && (
                        <span style={{ fontSize:9, fontWeight:800, color:"#60a5fa", background:"#60a5fa18", padding:"2px 6px", borderRadius:8,display:"inline-flex",alignItems:"center",gap:3 }}><EmoIcon e="👥" size={9}/>{b._present} joueur{b._present>1?"s":""}</span>
                      )}
                      {b._actif && (
                        <span style={{ fontSize:9, fontWeight:800, color:"#22c55e", background:"#22c55e18", padding:"2px 6px", borderRadius:8 }}><EmoText s="⚡ Live" size={9}/></span>
                      )}
                      {b.tournois && (
                        <span style={{ fontSize:9, fontWeight:800, color:"#fbbf24", background:"#fbbf2418", padding:"2px 6px", borderRadius:8,display:"inline-flex",alignItems:"center" }}><EmoIcon e="🏆" size={11} color="#fbbf24"/></span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── ACTIVITÉ LIVE ── */}
          {liveActivity.length > 0 && (
            <div style={{ marginBottom:14, background:"linear-gradient(135deg,#0a0a14,#06060c)", border:"1px solid #2a2a3a", borderRadius:14, padding:"10px 12px" }}>
              <div style={{ display:"flex", alignItems:"center", gap:5, marginBottom:8 }}>
                <span style={{ width:7,height:7,borderRadius:"50%",background:"#ef4444",animation:"pulse-dot 1.4s infinite" }}/>
                <span style={{ fontSize:10, fontWeight:900, color:"#ef4444", letterSpacing:1.5 }}>ACTIVITÉ EN DIRECT</span>
              </div>
              <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                {liveActivity.map((evt, i) => {
                  const bar = bars.find(b => b.slug === evt.bar);
                  return (
                    <div key={`${evt.bar||""}-${evt.label||""}-${evt.date||i}`} onClick={()=>{ if (bar) { setBarSlug(bar.slug); setPage("bar"); } }}
                      style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"5px 0", borderBottom: i<liveActivity.length-1?"1px solid #1a1a2a":"none", cursor: bar?"pointer":"default", gap:8 }}>
                      <span style={{ fontSize:11, color:"#cbd5e1", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                        {evt.label}{bar ? <span style={{ color:"#64748b" }}> · {bar.nom}</span> : null}
                      </span>
                      <span style={{ fontSize:9, color:"#475569", flexShrink:0 }}>{tempsDepuisShort(evt.date)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Chips filtres horizontaux scrollables avec compteurs */}
          <div className="chip-scroll" style={{ display:"flex", gap:8, overflowX:"auto", marginBottom:14, paddingBottom:4 }}>
            {[
              { v:"tous", Icon:Building2, l:"Tous", count: chipCounts.tous },
              { v:"maintenant", Icon:null, dot:"#ef4444", l:"Jouer maintenant", count: chipCounts.maintenant },
              { v:"actifs", Icon:null, dot:"#22c55e", l:"Actifs ce soir", count: chipCounts.actifs },
              { v:"tournois", Icon:Trophy, l:"Tournois", count: chipCounts.tournois },
              { v:"traditionnel", Icon:Target, l:"Traditionnel", count: chipCounts.traditionnel },
              { v:"electronique", Icon:Zap, l:"Électronique", count: chipCounts.electronique },
            ].map(({ v, Icon:FIcon, dot, l, count }) => (
              <button key={v} onClick={()=>setChipFilter(v)} style={{
                whiteSpace:"nowrap", flexShrink:0,
                padding:"8px 12px", borderRadius:20,
                border:`1.5px solid ${chipFilter===v?"#f97316":"#2a2a2a"}`,
                background: chipFilter===v?"linear-gradient(135deg,#f97316,#ea580c)":"#1a1a1a",
                color: chipFilter===v?"#fff":"#94a3b8",
                fontWeight: chipFilter===v?700:400, fontSize:12,
                cursor:"pointer", transition:"all .15s",
                display:"flex", alignItems:"center", gap:5,
              }}>
                {dot
                  ? <span style={{ width:7,height:7,borderRadius:"50%",background:chipFilter===v?"#fff":dot,animation:"pulse-dot 1.6s infinite",flexShrink:0 }}/>
                  : FIcon && <FIcon size={13} color={chipFilter===v?"#fff":"#94a3b8"}/>
                }
                <span>{l}</span>
                {count != null && (
                  <span style={{
                    background: chipFilter===v ? "#ffffff33" : "#2a2a2a",
                    color: chipFilter===v ? "#fff" : "#64748b",
                    borderRadius:10, padding:"0 5px", fontSize:10, fontWeight:800, marginLeft:1,
                  }}>{count}</span>
                )}
              </button>
            ))}
          </div>

          {/* Search + Geo */}
          <div style={{ display:"flex", gap:8, marginBottom:12 }}>
            <div style={{ position:"relative", flex:1 }}>
              <Search size={15} style={{ position:"absolute",left:13,top:"50%",transform:"translateY(-50%)",pointerEvents:"none" }} color="#64748b"/>
              <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher un bar ou une ville…"
                style={{ width:"100%",background:"#1a1a1a",border:`1px solid ${search?"#f97316":"#2a2a2a"}`,borderRadius:10,padding:"10px 36px 10px 36px",color:"#f1f5f9",fontSize:16,boxSizing:"border-box",outline:"none" }}/>
              {search&&<button onClick={()=>setSearch("")} aria-label="Effacer la recherche" style={{ position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",color:"#64748b",cursor:"pointer",display:"flex",alignItems:"center" }}><X size={15}/></button>}
            </div>
            <button onClick={geolocate} disabled={geoLoading}
              style={{ background:userPos?"#22c55e22":"#1a1a1a",color:userPos?"#22c55e":"#94a3b8",border:`1px solid ${userPos?"#22c55e":"#2a2a2a"}`,borderRadius:10,padding:"0 14px",cursor:"pointer",fontSize:12,fontWeight:600,whiteSpace:"nowrap",display:"flex",alignItems:"center",gap:5,flexShrink:0 }}>
              {geoLoading ? <RefreshCw size={14} style={{ animation:"spin 1s linear infinite" }}/> : <Navigation size={14}/>}
              <span>{geoLoading?"…":userPos?"Désactiver":"Autour de moi"}</span>
            </button>
          </div>
          {geoErr&&<p style={{ color:"#f87171",fontSize:12,marginBottom:10,display:"flex",alignItems:"center",gap:5 }}><AlertCircle size={13}/> {geoErr}</p>}

          {/* Carte/Liste */}
          <div style={{ display:"flex",background:"#1a1a1a",border:"1px solid #2a2a2a",borderRadius:10,overflow:"hidden",marginBottom:14 }}>
            {[
              { v:"carte", Icon:Map, l:"Carte" },
              { v:"liste", Icon:List, l:"Liste" },
            ].map(({ v, Icon:FIcon, l })=>(
              <button key={v} onClick={()=>setView(v)} style={{ flex:1,padding:"9px 0",background:view===v?"#f97316":"transparent",color:view===v?"#fff":"#94a3b8",border:"none",cursor:"pointer",fontWeight:view===v?700:400,fontSize:13,transition:"all .15s",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
                <FIcon size={14}/> {l}
              </button>
            ))}
          </div>

          {/* Carte */}
          {view==="carte"&&(
            <div style={{ marginBottom:16 }}>
              <div style={{ borderRadius:16,overflow:"hidden",border:"1px solid #f9731620",boxShadow:"0 0 30px #f9731620" }}>
                <LeafletMap bars={filteredBars} associations={[]} onBarClick={s=>{setBarSlug(s);setPage("bar");}} centerVille={search||null} height="48vh" barsActifs={barsActifs} userPos={userPos} recosParBar={recosParBar}/>
              </div>
              {(() => { const sans = filteredBars.filter(b => num(b.lat)==null || num(b.lng)==null).length; return sans>0 ? <div style={{ fontSize:12, color:"#94a3b8", marginTop:8, textAlign:"center" }}><EmoIcon e="📍" size={12} style={{verticalAlign:"-2px",marginRight:4}}/>{sans} spot{sans>1?"s":""} sans position — passe en vue Liste pour {sans>1?"les":"le"} voir</div> : null; })()}
            </div>
          )}

          {/* Liste */}
          {(view==="liste")&&(
            filteredBars.length===0
              ? <div style={{ textAlign:"center",padding:"40px 20px",color:"#64748b" }}><div style={{ marginBottom:10,display:"flex",justifyContent:"center" }}><Search size={44} color="#64748b"/></div><p>Aucun bar trouvé.</p></div>
              : <div style={{ display:"flex",flexDirection:"column",gap:8 }}>
                  {filteredBars.map(b=>(
                    <div key={b.id} onClick={()=>{setBarSlug(b.slug);setPage("bar");}}
                      style={{ background:"#1a1a1a",border:`1px solid ${barsActifs.includes(b.slug)?"#22c55e44":"#2a2a2a"}`,borderRadius:14,padding:"14px 16px",cursor:"pointer",transition:"all .15s",position:"relative",overflow:"hidden" }}
                      onMouseEnter={e=>{e.currentTarget.style.borderColor="#f97316";e.currentTarget.style.boxShadow="0 0 20px #f9731620";}}
                      onMouseLeave={e=>{e.currentTarget.style.borderColor=barsActifs.includes(b.slug)?"#22c55e44":"#2a2a2a";e.currentTarget.style.boxShadow="none";}}>
                      {barsActifs.includes(b.slug)&&<div style={{ position:"absolute",top:0,left:0,right:0,height:2,background:"linear-gradient(90deg,#22c55e,transparent)" }}/>}
                      <div style={{ display:"flex",alignItems:"center",gap:14 }}>
                        <div style={{ width:46,height:46,borderRadius:12,background:"#f9731620",border:"1px solid #f9731640",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                          {b.type==="traditionnel" ? <Target size={22} color="#f97316"/> : b.type==="electronique" ? <Zap size={22} color="#f97316"/> : <Building2 size={22} color="#f97316"/>}
                        </div>
                        <div style={{ flex:1,minWidth:0 }}>
                          <div style={{ display:"flex",alignItems:"center",gap:7,marginBottom:3,flexWrap:"wrap" }}>
                            <span style={{ fontWeight:700,fontSize:15,color:"#f1f5f9" }}>{b.nom}</span>
                            {barsActifs.includes(b.slug)&&<span style={{ background:"#22c55e20",color:"#22c55e",fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:700,display:"inline-flex",alignItems:"center",gap:3 }}><div style={{ width:6,height:6,borderRadius:"50%",background:"#22c55e",animation:"pulse-dot 2s infinite" }}/> Ce soir</span>}
                            {b.tournois&&<span style={{ background:"#fbbf2420",color:"#fbbf24",fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:700,display:"inline-flex",alignItems:"center",gap:3 }}><Trophy size={10}/> Tournois</span>}
                          </div>
                          <div style={{ color:"#64748b",fontSize:12,marginBottom:5,display:"flex",alignItems:"center",gap:4 }}><MapPin size={11}/> {b.ville}{b.adresse?` · ${b.adresse}`:""}</div>
                          <div style={{ display:"flex",gap:5,flexWrap:"wrap" }}>
                            <span style={{ background:"#a78bfa18",color:"#a78bfa",fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:600,display:"inline-flex",alignItems:"center",gap:3 }}><Target size={10}/> {b.cibles} cible{b.cibles>1?"s":""}</span>
                            <span style={{ background:"#f9731618",color:"#f97316",fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:600,display:"inline-flex",alignItems:"center",gap:3 }}>
                              {b.type==="traditionnel" ? <><Target size={10}/> Traditionnel</> : b.type==="electronique" ? <><Zap size={10}/> Électronique</> : <><Building2 size={10}/> Bar</>}
                            </span>
                            {(recosParBar[b.slug]||0) > 0 && (
                              <span style={{ background:"#f97316",color:"#fff",fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:800,display:"inline-flex",alignItems:"center",gap:3 }}><ThumbsUp size={10}/> {recosParBar[b.slug]}</span>
                            )}
                          </div>
                        </div>
                        <div style={{ display:"flex",flexDirection:"column",alignItems:"flex-end",gap:6,flexShrink:0 }}>
                          {b._dist!=null&&b._dist!==Infinity&&<span style={{ color:"#60a5fa",fontWeight:700,fontSize:13 }}>{b._dist<1?(b._dist*1000).toFixed(0)+" m":b._dist.toFixed(1)+" km"}</span>}
                          <span style={{ background:"linear-gradient(135deg,#f97316,#ea580c)",color:"#fff",padding:"6px 12px",borderRadius:8,fontSize:12,fontWeight:700 }}>Voir →</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
          )}

          {/* FABs */}
          <div style={{ position:"fixed",bottom:"calc(var(--bas-fixe) + 16px)",right:16,zIndex:250,display:"flex",flexDirection:"column",gap:10,alignItems:"flex-end" }}>
            {barsActifs.length>0&&(
              <button onClick={()=>{ setChipFilter("actifs"); setView("liste"); }} style={{ background:"linear-gradient(135deg,#22c55e,#16a34a)",color:"#fff",border:"none",borderRadius:50,padding:"10px 14px",cursor:"pointer",fontSize:12,fontWeight:700,boxShadow:"0 4px 20px #22c55e55",display:"flex",alignItems:"center",gap:6 }}>
                <Target size={14}/> Partie
              </button>
            )}
            <button onClick={()=>setPage("proposer")} title="Ajouter un bar"
              style={{
                background:"linear-gradient(135deg,#f97316,#ea580c)",
                color:"#fff", border:"none",
                width:56, height:56, borderRadius:"50%",
                cursor:"pointer", fontSize:28, fontWeight:900, lineHeight:1,
                boxShadow:"0 6px 24px #f9731699, inset 0 1px 0 #ffffff44, inset 0 -3px 0 #00000033",
                display:"flex", alignItems:"center", justifyContent:"center",
              }}>
              +
            </button>
          </div>
        </>)}

        {/* ══════════════════════════════════════════════════════════════════════ */}
        {/* ── VUE ASSOCIATIONS ──────────────────────────────────────────────── */}
        {/* ══════════════════════════════════════════════════════════════════════ */}
        {typeVue === "assos" && (<>

          {/* ── Bandeau (image fournie : le titre et le cadre sont dessinés dedans) ──
              Même format que celui des bars (1600×360) pour que les deux onglets voisins aient
              exactement la même hauteur : sinon la page saute en passant de l'un à l'autre.
              Les deux compteurs (« X clubs référencés », « X avec bar affilié ») sont retirés
              comme sur l'onglet Bars — le nombre de clubs est déjà sur l'onglet juste au-dessus.
              `alt` porte le titre, qui n'existe plus qu'en image. */}
          <img src="/associations/bandeau.webp" alt="Les associations"
            width={1600} height={360} decoding="async"
            style={{ display:"block", width:"100%", height:"auto", borderRadius:20, marginBottom:16 }}/>

          {/* Search */}
          <div style={{ position:"relative",marginBottom:14 }}>
            <Search size={15} style={{ position:"absolute",left:13,top:"50%",transform:"translateY(-50%)",pointerEvents:"none" }} color="#64748b"/>
            <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher une association ou une ville…"
              style={{ width:"100%",background:"#13101e",border:`1px solid ${search?"#7c3aed":"#2a2a3e"}`,borderRadius:10,padding:"10px 36px",color:"#f1f5f9",fontSize:16,boxSizing:"border-box",outline:"none" }}/>
            {search&&<button onClick={()=>setSearch("")} aria-label="Effacer la recherche" style={{ position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",color:"#64748b",cursor:"pointer",display:"flex",alignItems:"center" }}><X size={15}/></button>}
          </div>

          {/* Carte/Liste */}
          <div style={{ display:"flex",background:"#13101e",border:"1px solid #2a2a3e",borderRadius:10,overflow:"hidden",marginBottom:14 }}>
            {[
              { v:"carte", Icon:Map, l:"Carte" },
              { v:"liste", Icon:List, l:"Liste" },
            ].map(({ v, Icon:FIcon, l })=>(
              <button key={v} onClick={()=>setView(v)} style={{ flex:1,padding:"9px 0",background:view===v?"#7c3aed":"transparent",color:view===v?"#fff":"#94a3b8",border:"none",cursor:"pointer",fontWeight:view===v?700:400,fontSize:13,transition:"all .15s",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
                <FIcon size={14}/> {l}
              </button>
            ))}
          </div>

          {/* Carte */}
          {view==="carte"&&(
            <div style={{ marginBottom:16,borderRadius:16,overflow:"hidden",border:"1px solid #7c3aed20",boxShadow:"0 0 30px #7c3aed15" }}>
              <LeafletMap bars={[]} associations={filteredAssos} onAssoClick={s=>{setAssoSlug(s);setPage("asso");}} centerVille={search||null} height="48vh"/>
            </div>
          )}

          {/* Liste associations */}
          {view==="liste"&&(
            filteredAssos.length===0
              ? <div style={{ textAlign:"center",padding:"40px 20px",color:"#64748b" }}><div style={{ marginBottom:10,display:"flex",justifyContent:"center" }}><Search size={44} color="#64748b"/></div><p>Aucune association trouvée.</p></div>
              : <div style={{ display:"flex",flexDirection:"column",gap:10 }}>
                  {filteredAssos.map(a=>(
                    <div key={a.slug} onClick={()=>{setAssoSlug(a.slug);setPage("asso");}}
                      style={{ background:"#13101e",border:"1px solid #2a2a3e",borderRadius:14,padding:"16px 18px",cursor:"pointer",transition:"all .15s" }}
                      onMouseEnter={e=>{e.currentTarget.style.borderColor="#7c3aed";e.currentTarget.style.boxShadow="0 0 20px #7c3aed20";}}
                      onMouseLeave={e=>{e.currentTarget.style.borderColor="#2a2a3e";e.currentTarget.style.boxShadow="none";}}>
                      <div style={{ display:"flex",alignItems:"center",gap:14 }}>
                        <div style={{ width:48,height:48,borderRadius:12,background:"linear-gradient(135deg,#7c3aed22,#a78bfa22)",border:"1px solid #7c3aed44",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                          <Users size={24} color="#a78bfa"/>
                        </div>
                        <div style={{ flex:1,minWidth:0 }}>
                          <div style={{ fontWeight:700,fontSize:15,color:"#f1f5f9",marginBottom:3 }}>{a.nom}</div>
                          <div style={{ fontSize:12,color:"#64748b",display:"flex",alignItems:"center",gap:4 }}><MapPin size={11}/> {a.ville}{a.zone?` · ${a.zone}`:""}</div>
                          {a.description&&<div style={{ fontSize:11,color:"#94a3b8",marginTop:3,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>{a.description}</div>}
                        </div>
                        <div style={{ display:"flex",flexDirection:"column",alignItems:"flex-end",gap:6,flexShrink:0 }}>
                          <span style={{ background:"#7c3aed18",color:"#a78bfa",fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:600 }}>Club</span>
                          <ChevronRight size={18} color="#a78bfa"/>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
          )}

          {/* Bloc président */}
          <div style={{ background:"linear-gradient(135deg,#1a1030,#0f0a1e)",border:"1px solid #7c3aed44",borderRadius:16,padding:"18px 20px",marginTop:20 }}>
            <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:8 }}>
              <Crown size={28} color="#a78bfa"/>
              <div>
                <div style={{ fontWeight:800,fontSize:15,color:"#f1f5f9" }}>Vous êtes président de club ?</div>
                <div style={{ fontSize:12,color:"#94a3b8" }}>Demandez l'accès admin pour gérer votre association</div>
              </div>
            </div>
            <button onClick={()=>setPage("proposer-asso")} style={{ background:"linear-gradient(135deg,#7c3aed,#6d28d9)",color:"#fff",border:"none",borderRadius:10,padding:"10px 18px",cursor:"pointer",fontSize:13,fontWeight:700,width:"100%",marginTop:4 }}>
              <Flame size={15}/> Demander accès administrateur
            </button>
          </div>

          {/* FAB asso */}
          <div style={{ position:"fixed",bottom:"calc(var(--bas-fixe) + 16px)",right:16,zIndex:250 }}>
            <button onClick={()=>setPage("proposer-asso")} style={{ background:"linear-gradient(135deg,#7c3aed,#6d28d9)",color:"#fff",border:"none",borderRadius:50,padding:"11px 18px",cursor:"pointer",fontSize:13,fontWeight:700,boxShadow:"0 4px 20px #7c3aed55",display:"flex",alignItems:"center",gap:7 }}>
              <span style={{ fontSize:16 }}>+</span> Ajouter une asso
            </button>
          </div>
        </>)}

        {/* ══════════════════════════════════════════════════════════════════════ */}
        {/* ── VUE TOURNOIS ──────────────────────────────────────────────────── */}
        {/* ══════════════════════════════════════════════════════════════════════ */}
        {typeVue === "tournois" && (<>

          {/* Header rouge/or */}
          <div style={{ background:"linear-gradient(135deg,#1a0a0a,#2a0f0f)",border:"1px solid #dc262630",borderRadius:20,padding:"20px 20px 16px",marginBottom:16,position:"relative",overflow:"hidden" }}>
            <div style={{ position:"absolute",top:-30,right:-30,width:120,height:120,borderRadius:"50%",background:"radial-gradient(circle,#dc262620,transparent)",pointerEvents:"none" }}/>
            <h1 style={{ fontWeight:900,fontSize:22,color:"#fff",marginBottom:8,textShadow:"0 0 20px #ef444488",display:"flex",alignItems:"center",gap:10 }}><Trophy size={22} color="#fbbf24"/> Bars avec tournois</h1>
            <div style={{ display:"flex",gap:16,flexWrap:"wrap" }}>
              <div style={{ display:"flex",alignItems:"center",gap:7 }}>
                <div style={{ width:8,height:8,borderRadius:"50%",background:"#fbbf24",animation:"pulse-dot 2s infinite" }}/>
                <span style={{ fontWeight:700,fontSize:14,color:"#fbbf24" }}>{bars.filter(b=>b.tournois).length}</span>
                <span style={{ fontSize:12,color:"#94a3b8" }}>bars avec tournois</span>
              </div>
            </div>
          </div>

          {/* Search */}
          <div style={{ position:"relative",marginBottom:14 }}>
            <Search size={15} style={{ position:"absolute",left:13,top:"50%",transform:"translateY(-50%)",pointerEvents:"none" }} color="#64748b"/>
            <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher un bar ou une ville…"
              style={{ width:"100%",background:"#1a0f0f",border:`1px solid ${search?"#dc2626":"#3a1a1a"}`,borderRadius:10,padding:"10px 36px",color:"#f1f5f9",fontSize:16,boxSizing:"border-box",outline:"none" }}/>
            {search&&<button onClick={()=>setSearch("")} aria-label="Effacer la recherche" style={{ position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",color:"#64748b",cursor:"pointer",display:"flex",alignItems:"center" }}><X size={15}/></button>}
          </div>

          {/* Carte/Liste */}
          <div style={{ display:"flex",background:"#1a0f0f",border:"1px solid #3a1a1a",borderRadius:10,overflow:"hidden",marginBottom:14 }}>
            {[
              { v:"carte", Icon:Map, l:"Carte" },
              { v:"liste", Icon:List, l:"Liste" },
            ].map(({ v, Icon:FIcon, l })=>(
              <button key={v} onClick={()=>setView(v)} style={{ flex:1,padding:"9px 0",background:view===v?"#dc2626":"transparent",color:view===v?"#fff":"#94a3b8",border:"none",cursor:"pointer",fontWeight:view===v?700:400,fontSize:13,transition:"all .15s",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
                <FIcon size={14}/> {l}
              </button>
            ))}
          </div>

          {/* Carte */}
          {view==="carte"&&(
            <div style={{ marginBottom:16,borderRadius:16,overflow:"hidden",border:"1px solid #dc262620",boxShadow:"0 0 30px #dc262615" }}>
              <LeafletMap bars={filteredBars} associations={[]} onBarClick={s=>{setBarSlug(s);setPage("bar");}} centerVille={search||null} height="48vh" barsActifs={barsActifs} userPos={userPos} recosParBar={recosParBar}/>
            </div>
          )}

          {/* Liste tournois */}
          {view==="liste"&&(
            filteredBars.length===0
              ? <div style={{ textAlign:"center",padding:"40px 20px",color:"#64748b" }}><div style={{ marginBottom:10,display:"flex",justifyContent:"center" }}><Trophy size={44} color="#64748b"/></div><p>Aucun bar avec tournois trouvé.</p></div>
              : <div style={{ display:"flex",flexDirection:"column",gap:10 }}>
                  {filteredBars.map(b=>(
                    <div key={b.id} onClick={()=>{setBarSlug(b.slug);setPage("bar");}}
                      style={{ background:"linear-gradient(135deg,#1a0f0f,#1a1a0f)",border:"1px solid #3a1a1a",borderRadius:14,padding:"16px 18px",cursor:"pointer",transition:"all .15s" }}
                      onMouseEnter={e=>{e.currentTarget.style.borderColor="#fbbf24";e.currentTarget.style.boxShadow="0 0 20px #fbbf2420";}}
                      onMouseLeave={e=>{e.currentTarget.style.borderColor="#3a1a1a";e.currentTarget.style.boxShadow="none";}}>
                      <div style={{ display:"flex",alignItems:"center",gap:14 }}>
                        <div style={{ width:48,height:48,borderRadius:12,background:"linear-gradient(135deg,#fbbf2420,#dc262620)",border:"1px solid #fbbf2444",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}><Trophy size={24} color="#fbbf24"/></div>
                        <div style={{ flex:1,minWidth:0 }}>
                          <div style={{ fontWeight:700,fontSize:15,color:"#f1f5f9",marginBottom:3 }}>{b.nom}</div>
                          <div style={{ fontSize:12,color:"#64748b",marginBottom:5,display:"flex",alignItems:"center",gap:4 }}><MapPin size={11}/> {b.ville}</div>
                          <div style={{ display:"flex",gap:5,flexWrap:"wrap" }}>
                            <span style={{ background:"#fbbf2420",color:"#fbbf24",fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:700,display:"inline-flex",alignItems:"center",gap:3 }}><Trophy size={10}/> Tournois</span>
                            {barsActifs.includes(b.slug)&&<span style={{ background:"#22c55e20",color:"#22c55e",fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:700,display:"inline-flex",alignItems:"center",gap:3 }}><div style={{ width:6,height:6,borderRadius:"50%",background:"#22c55e",animation:"pulse-dot 2s infinite" }}/> Actif ce soir</span>}
                            <span style={{ background:"#f9731618",color:"#f97316",fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:600,display:"inline-flex",alignItems:"center",gap:3 }}><Target size={10}/> {b.cibles} cible{b.cibles>1?"s":""}</span>
                            {(recosParBar[b.slug]||0) > 0 && (
                              <span style={{ background:"#f97316",color:"#fff",fontSize:10,padding:"2px 8px",borderRadius:20,fontWeight:800,display:"inline-flex",alignItems:"center",gap:3 }}><ThumbsUp size={10}/> {recosParBar[b.slug]}</span>
                            )}
                          </div>
                        </div>
                        <span style={{ background:"linear-gradient(135deg,#dc2626,#991b1b)",color:"#fff",padding:"7px 13px",borderRadius:8,fontSize:12,fontWeight:700,flexShrink:0 }}>Voir →</span>
                      </div>
                    </div>
                  ))}
                </div>
          )}
        </>)}

      </div>
    </div>
  );
};

// ── BAR SCORE BLOCK ───────────────────────────────────────────────────────────
const BarScoreBlock = ({ barSlug }) => {
  const [reactions,setReactions]=useState({});
  useEffect(()=>{ db.getReactions(barSlug).then(r=>setReactions(r?.counts||{})).catch(()=>{}); },[barSlug]);
  const total=Object.values(reactions).reduce((a,b)=>a+b,0);
  if(!total) return null;
  const scores=[
    {id:"ambiance",label:"Ambiance",emoji:"🔥"},
    {id:"accueil",label:"Accueil",emoji:"😊"},
    {id:"equipement",label:"Équipement",emoji:"🎯"},
    {id:"soirees",label:"Soirées",emoji:"🏆"},
    {id:"accessibilite",label:"Accès",emoji:"📍"},
  ].map(s=>({...s,count:reactions[s.id]||0})).filter(s=>s.count>0).sort((a,b)=>b.count-a.count).slice(0,4);
  if(!scores.length) return null;
  const max=scores[0].count;
  return (
    <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:14,padding:18,marginBottom:16 }}>
      <h3 style={{ fontWeight:700,fontSize:16,marginBottom:16,color:C.accent }}><EmoText s="⭐ Score du spot" size={16}/></h3>
      <div style={{ display:"flex",flexDirection:"column",gap:11 }}>
        {scores.map(({id,label,emoji,count})=>(
          <div key={id} style={{ display:"flex",alignItems:"center",gap:12 }}>
            <span style={{ width:22,flexShrink:0,display:"inline-flex",justifyContent:"center" }}><EmoIcon e={emoji} size={17} color={C.accent}/></span>
            <span style={{ fontSize:13,color:C.muted,flexShrink:0,width:84 }}>{label}</span>
            <div style={{ flex:1,height:7,background:"#222",borderRadius:4,overflow:"hidden" }}>
              <div style={{ height:"100%",width:`${Math.round(count/max*100)}%`,background:`linear-gradient(to right,${C.accent},#fbbf24)`,borderRadius:4 }}/>
            </div>
            <span style={{ fontSize:12,fontWeight:700,minWidth:30,textAlign:"right",color:C.text }}>×{count}</span>
          </div>
        ))}
      </div>
      <p style={{ color:C.muted,fontSize:11,marginTop:12 }}>{total} vote{total>1?"s":""} de la communauté</p>
    </div>
  );
};

// ── PAGE BAR DETAIL ───────────────────────────────────────────────────────────
const BarDetail = ({ slug, allBars, associations, setBars, setPage, setAssoSlug, isAdmin, joueur, setJoueurId }) => {
  const [bar,setBar]=useState(null); const [loading,setLoading]=useState(true);
  const [showSignal,setShowSignal]=useState(false); const [showEdit,setShowEdit]=useState(false);
  const [userDist,setUserDist]=useState(null);
  const [cover,setCover]=useState(null);
  const [copied,setCopied]=useState(false);
  const [cibleReports,setCibleReports]=useState([]);
  const [cibleSending,setCibleSending]=useState(false);
  const [recos,setRecos]=useState([]); const [recoBusy,setRecoBusy]=useState(false);
  const presenceRef=useRef(null);

  useEffect(()=>{
    setLoading(true); setCover(null); setUserDist(null);
    db.getBar(slug).then(b=>{
      if(b){ // 1 vue / spot / 24 h (dédup localStorage) pour éviter le gonflage du compteur
        const vk="dp_vue_"+slug, last=+(localStorage.getItem(vk)||0), fresh=Date.now()-last>86400000;
        const nv=(b.vues||0)+(fresh?1:0);
        if(fresh){ db.updateBarVues(slug,b.vues||0); try{localStorage.setItem(vk,String(Date.now()));}catch{} setBars(p=>p.map(x=>x.slug===slug?{...x,vues:nv}:x)); }
        setBar({...b,vues:nv});
      }
      setLoading(false);
    }).catch(()=>setLoading(false));
    db.getPhotos(slug).then(p=>{ if(p?.[0]) setCover(p[0].data); }).catch(()=>{});
    db.getCibleReports(slug).then(r=>setCibleReports(r||[])).catch(()=>{});
    db.getRecommandations(slug).then(r=>setRecos(r||[])).catch(()=>setRecos([]));
  },[slug]);

  useEffect(()=>{
    if(!bar?.lat||!bar?.lng) return;
    if(navigator.geolocation) navigator.geolocation.getCurrentPosition(
      pos=>setUserDist(haversine(pos.coords.latitude,pos.coords.longitude,bar.lat,bar.lng)),()=>{}
    );
  },[bar]);

  if(loading) return <Spinner/>;
  if(!bar) return <div style={{ maxWidth:860,margin:"0 auto",padding:"36px 20px",textAlign:"center" }}><Btn onClick={()=>setPage("bars")}>← Retour</Btn></div>;

  const CIBLE_SEUIL = 10;
  const alreadyVotedCible = joueur && cibleReports.some(r => r.joueur_id === joueur.id);

  const handlePasDeCible = async () => {
    if (!joueur) { setPage("connexion"); return; }
    if (alreadyVotedCible || cibleSending) return;
    setCibleSending(true);
    try {
      await db.addCibleReport({ bar_slug: bar.slug, joueur_id: joueur.id });
      setCibleReports([...cibleReports, { joueur_id: joueur.id }]);
      // Plus de suppression automatique côté client (vandalisme/abus possible) :
      // le signalement est enregistré et revu par un admin.
    } catch(e) { /* conflit UNIQUE = déjà voté */ }
    setCibleSending(false);
  };

  const recoCount = recos.length;
  const hasRecommended = !!joueur && recos.some(r => String(r.joueur_id) === String(joueur.id));
  const handleReco = async () => {
    if (!joueur) { setPage("connexion"); return; }
    if (recoBusy) return;
    setRecoBusy(true);
    const jid = joueur.id;
    const wasReco = recos.some(r => String(r.joueur_id) === String(jid));
    // MAJ optimiste immédiate
    setRecos(prev => wasReco ? prev.filter(r => String(r.joueur_id) !== String(jid)) : [...prev, { joueur_id: jid }]);
    try {
      if (wasReco) await db.removeRecommandation(bar.slug, jid);
      else         await db.addRecommandation({ bar_slug: bar.slug, joueur_id: jid });
    } catch(e) {
      // Échec (table absente / réseau / conflit) → on resynchronise depuis la base
      db.getRecommandations(bar.slug).then(r => setRecos(r||[])).catch(()=>{});
    }
    setRecoBusy(false);
  };

  const asso=associations.find(a=>a.nom===bar.association);
  const ti=typeInfo(bar.type);
  const mapsUrl=`https://www.google.com/maps/search/${encodeURIComponent((bar.adresse||bar.nom)+" "+bar.ville)}`;
  const shareUrl=`${window.location.origin}/bars/${bar.slug}`;
  const handleShare=()=>{
    if(navigator.share){ navigator.share({title:bar.nom,text:`${bar.nom} sur DartPoint`,url:shareUrl}).catch(()=>{}); }
    else { try{navigator.clipboard.writeText(shareUrl);}catch{} setCopied(true); setTimeout(()=>setCopied(false),2000); }
  };

  return (
    <div style={{ maxWidth:860,margin:"0 auto",paddingBottom:100 }}>
      {showSignal&&<SignalForm barSlug={bar.slug} barNom={bar.nom} onClose={()=>setShowSignal(false)}/>}
      {showEdit&&<EditBarModal bar={bar} joueur={joueur} onSave={u=>{setBar(u);setBars(p=>p.map(x=>x.slug===slug?u:x));}} onClose={()=>setShowEdit(false)}/>}

      {/* ── HERO COVER ── */}
      <div style={{ position:"relative",height:220,overflow:"hidden" }}>
        {cover
          ? <img src={cover} alt={bar.nom} style={{ width:"100%",height:"100%",objectFit:"cover" }}/>
          : <div style={{ width:"100%",height:"100%",background:`linear-gradient(135deg,${ti.color}44 0%,#111 65%)`,display:"flex",alignItems:"center",justifyContent:"center" }}>
              <EmoIcon e="🍺" size={80} color={C.text} style={{ opacity:.15 }}/>
            </div>
        }
        <div style={{ position:"absolute",inset:0,background:"linear-gradient(to bottom,rgba(0,0,0,.5) 0%,transparent 45%,rgba(15,15,15,.97) 100%)" }}/>
        <button onClick={()=>setPage("bars")} style={{ position:"absolute",top:16,left:16,background:"rgba(0,0,0,.55)",border:"none",color:"#fff",cursor:"pointer",borderRadius:10,padding:"7px 14px",fontSize:13,backdropFilter:"blur(10px)",fontWeight:500,display:"flex",alignItems:"center",gap:6 }}><ArrowLeft size={15}/> Retour</button>
        {(isAdmin||joueur)&&<button onClick={()=>joueur?setShowEdit(true):null} style={{ position:"absolute",top:16,right:16,background:"rgba(0,0,0,.55)",border:`1px solid ${isAdmin?C.yellow+"66":"#ffffff44"}`,color:isAdmin?C.yellow:"#fff",cursor:"pointer",borderRadius:10,padding:"7px 13px",fontSize:12,backdropFilter:"blur(10px)",display:"flex",alignItems:"center",gap:5 }}><Pencil size={13}/> Modifier</button>}
      </div>

      <div style={{ padding:"0 16px" }}>

        {/* ── IDENTITY CARD (overlap hero) ── */}
        <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:"16px 18px",marginTop:-44,position:"relative",zIndex:10,marginBottom:12 }}>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:8,flexWrap:"wrap" }}>
            <div style={{ flex:1,minWidth:0 }}>
              <h1 style={{ fontWeight:800,fontSize:22,marginBottom:8,lineHeight:1.2 }}>{bar.nom}</h1>
              <div style={{ display:"flex",gap:6,flexWrap:"wrap",alignItems:"center" }}>
                {bar.verifie&&<Badge color={C.green} style={{ display:"inline-flex",alignItems:"center",gap:3 }}><Check size={11}/> Vérifié</Badge>}
                <Badge color={ti.color}>{ti.l}</Badge>
                {userDist!=null&&<Badge color="#60a5fa" style={{ display:"inline-flex",alignItems:"center",gap:3 }}><MapPin size={11}/> {userDist<1?(userDist*1000).toFixed(0)+" m":userDist.toFixed(1)+" km"}</Badge>}
              </div>
            </div>
            <span style={{ fontSize:11,color:C.muted,flexShrink:0,marginTop:4,display:"flex",alignItems:"center",gap:4 }}><Eye size={12}/> {bar.vues||0} vues</span>
          </div>
          <p style={{ color:C.muted,fontSize:12,marginTop:10,display:"flex",alignItems:"center",gap:5 }}><MapPin size={13}/> {bar.adresse}{bar.adresse?", ":""}{bar.cp} {bar.ville}</p>
        </div>

        {/* ── JE RECOMMANDE CE BAR (néon orange) ── */}
        <button
          onClick={handleReco}
          disabled={recoBusy}
          aria-pressed={hasRecommended}
          style={{
            width:"100%", marginBottom:14, padding:"13px 16px", borderRadius:14,
            cursor:recoBusy?"default":"pointer", touchAction:"manipulation",
            display:"flex", alignItems:"center", justifyContent:"center", gap:9,
            fontWeight:800, fontSize:15, letterSpacing:.2,
            border:`1px solid ${hasRecommended?C.accent:"transparent"}`,
            background:hasRecommended?C.accentTint:"linear-gradient(135deg,#f97316,#ea580c)",
            color:hasRecommended?C.accent:"#fff",
            boxShadow:hasRecommended?"none":"0 0 18px #f9731266, 0 0 40px #f9731233",
            transition:"box-shadow .15s, transform .1s",
          }}
          onMouseEnter={e=>{ if(!hasRecommended && !recoBusy) e.currentTarget.style.boxShadow="0 0 26px #f97316aa, 0 0 60px #f9731244"; }}
          onMouseLeave={e=>{ if(!hasRecommended) e.currentTarget.style.boxShadow="0 0 18px #f9731266, 0 0 40px #f9731233"; }}
        >
          <ThumbsUp size={18} fill={hasRecommended?C.accent:"none"} color={hasRecommended?C.accent:"#fff"}/>
          {hasRecommended?"Recommandé":"Je recommande ce bar"}
          {recoCount>0 && (
            <span style={{ background:hasRecommended?C.accent:"rgba(0,0,0,.24)", color:"#fff", borderRadius:999, padding:"1px 7px", fontSize:11.5, fontWeight:800, marginLeft:1, lineHeight:1.55, minWidth:15, textAlign:"center" }}>{recoCount}</span>
          )}
        </button>

        {/* ── ACTIONS RAPIDES ── */}
        <div style={{ display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:20 }}>
          {[
            {Icon:MapPin,label:"Itinéraire",fn:()=>window.open(mapsUrl,"_blank")},
            {Icon:Phone,label:"Appeler",fn:()=>{if(bar.tel)window.open(`tel:${bar.tel}`);},off:!bar.tel},
            {Icon:Share2,label:"Partager",fn:handleShare},
            {Icon:Map,label:"Maps",fn:()=>window.open(mapsUrl,"_blank")},
          ].map((b,i)=>(
            <button key={i} onClick={b.fn} disabled={b.off}
              style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:"12px 6px",cursor:b.off?"default":"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:5,opacity:b.off?.35:1,transition:"border-color .15s" }}
              onMouseEnter={e=>{ if(!b.off) e.currentTarget.style.borderColor=C.accent; }}
              onMouseLeave={e=>{ e.currentTarget.style.borderColor=C.border; }}>
              <b.Icon size={22} color={b.off ? C.muted : C.accent}/>
              <span style={{ fontSize:11,color:C.muted,fontWeight:500 }}>{b.label}</span>
            </button>
          ))}
        </div>
        {copied&&<p style={{ textAlign:"center",color:C.green,fontSize:12,marginTop:-12,marginBottom:12,display:"flex",alignItems:"center",justifyContent:"center",gap:5 }}><Check size={13}/> Lien copié !</p>}

        {/* ── PRÉSENCE CE SOIR ── */}
        <div ref={presenceRef}>
          <PresenceSection barSlug={bar.slug} joueur={joueur}/>
        </div>

        {/* ── TOP JOUEURS DU SPOT ── */}
        <MembresBarSection barSlug={bar.slug} setPage={setPage} setJoueurId={setJoueurId}/>

        {/* ── PHOTOS COMMUNAUTÉ ── */}
        <GalerieSection slug={bar.slug} type="bar" isAdmin={isAdmin}/>

        {/* ── SCORE DU SPOT ── */}
        <BarScoreBlock barSlug={bar.slug}/>

        {/* ── AVIS ── */}
        <AvisSection barSlug={bar.slug} isAdmin={isAdmin}/>

        {/* ── INFOS DU SPOT (fusionné) ── */}
        <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:14,padding:18,marginBottom:16 }}>
          <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:16 }}>
            <h3 style={{ fontWeight:700,fontSize:16,color:C.accent,display:"flex",alignItems:"center",gap:7,margin:0 }}><Info size={16} color={C.accent}/> Infos du spot</h3>
            {joueur
              ? <button onClick={()=>setShowEdit(true)} style={{ background:C.accentTint,border:`1px solid ${C.accentBorder}`,color:C.accent,cursor:"pointer",borderRadius:8,padding:"6px 12px",fontSize:12,fontWeight:700,display:"flex",alignItems:"center",gap:5 }}><Pencil size={12}/> Modifier</button>
              : <button onClick={()=>setPage("connexion")} style={{ background:"#1a1a1a",border:`1px solid ${C.border}`,color:C.muted,cursor:"pointer",borderRadius:8,padding:"6px 12px",fontSize:12,fontWeight:600,display:"flex",alignItems:"center",gap:5 }}><Pencil size={12}/> Modifier</button>
            }
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}>
            {[
              [MapPin,"Adresse",(bar.adresse||"—")+(bar.cp?" · "+bar.cp:"")+" "+bar.ville],
              [Clock,"Horaires",bar.horaires||"Non renseignés"],
              [Phone,"Téléphone",bar.tel||"Non renseigné"],
              [Target,"Cibles",bar.cibles != null ? bar.cibles+" cible"+(bar.cibles>1?"s":"") : "Non renseigné"],
              [Trophy,"Tournois",bar.tournois ? <span style={{ display:"flex",alignItems:"center",gap:4 }}><Check size={12} color={C.green}/> Tournois réguliers</span> : "Non"],
              [Building2,"Type de jeu",ti.l],
            ].map(([IconComp,label,value])=>(
              <div key={label} style={{ display:"flex",gap:10,alignItems:"flex-start" }}>
                <IconComp size={15} style={{ marginTop:1,flexShrink:0 }} color={C.accent}/>
                <div>
                  <div style={{ fontSize:10,color:C.muted,marginBottom:2,letterSpacing:.5,fontWeight:700 }}>{label.toUpperCase()}</div>
                  <div style={{ fontSize:13,color:C.text }}>{value}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── PAS DE CIBLE ── */}
        <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:14,padding:"14px 18px",marginBottom:16,display:"flex",alignItems:"center",justifyContent:"space-between",gap:12 }}>
          <div>
            <div style={{ fontWeight:700,fontSize:13,color:C.text,marginBottom:2 }}>Aucune cible ici ?</div>
            <div style={{ fontSize:12,color:C.muted }}>
              {cibleReports.length === 0 ? "Signale si ce bar n'a plus de fléchettes."
                : alreadyVotedCible ? `Tu as signalé ce bar — ${cibleReports.length}/${CIBLE_SEUIL} signalements`
                : `${cibleReports.length}/${CIBLE_SEUIL} joueurs ont signalé l'absence de cible`}
            </div>
          </div>
          <button
            onClick={handlePasDeCible}
            disabled={alreadyVotedCible || cibleSending}
            style={{ flexShrink:0, background: alreadyVotedCible ? "#1a1a1a" : `linear-gradient(135deg,${C.red},#dc2626)`, border: alreadyVotedCible ? `1px solid ${C.border}` : "none", color: alreadyVotedCible ? C.muted : "#fff", borderRadius:10, padding:"9px 16px", fontSize:13, fontWeight:700, cursor: alreadyVotedCible ? "not-allowed" : "pointer", display:"flex", alignItems:"center", gap:6, opacity: cibleSending ? .6 : 1 }}>
            <AlertCircle size={14}/>
            {alreadyVotedCible ? "Signalé" : "Pas de cible"}
          </button>
        </div>

        {/* ── DESCRIPTION ── */}
        {bar.description&&<div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:14,padding:18,marginBottom:16 }}>
          <h3 style={{ fontWeight:700,fontSize:14,marginBottom:10,color:C.accent,display:"flex",alignItems:"center",gap:7 }}><MessageCircle size={14} color={C.accent}/> Description</h3>
          <p style={{ color:C.muted,lineHeight:1.7,fontSize:13 }}>{bar.description}</p>
        </div>}

        {/* ── ASSOCIATION PARTENAIRE ── */}
        {asso&&<div onClick={()=>{setAssoSlug(asso.slug);setPage("asso");}}
          style={{ background:"#120a1a",border:`1px solid #f472b644`,borderRadius:14,padding:16,marginBottom:16,cursor:"pointer",display:"flex",alignItems:"center",gap:14 }}>
          <Users size={28} color="#f472b6" style={{ flexShrink:0 }}/>
          <div>
            <div style={{ fontSize:10,color:"#f472b6",fontWeight:700,marginBottom:4,letterSpacing:.5 }}>ASSOCIATION PARTENAIRE</div>
            <div style={{ fontWeight:700,fontSize:14,marginBottom:2 }}>{asso.nom}</div>
            <div style={{ color:C.muted,fontSize:12 }}>{asso.jours} · Voir la fiche →</div>
          </div>
        </div>}

        {/* ── CARTE (secondaire, réduite) ── */}
        {bar.lat&&<div style={{ marginBottom:16 }}>
          <h3 style={{ fontWeight:600,fontSize:13,marginBottom:10,color:C.muted,display:"flex",alignItems:"center",gap:6 }}><Map size={13}/> Localisation</h3>
          <LeafletMap bars={allBars} onBarClick={()=>{}} centerSlug={bar.slug} height={180}/>
        </div>}

        {/* ── SIGNALER ── */}
        <div style={{ textAlign:"center",paddingTop:4,paddingBottom:16 }}>
          <button onClick={()=>setShowSignal(true)} style={{ background:"none",border:`1px solid ${C.border}`,borderRadius:10,color:C.muted,cursor:"pointer",fontSize:12,padding:"8px 20px",display:"flex",alignItems:"center",gap:6,margin:"0 auto" }}><AlertCircle size={13}/> Signaler une erreur</button>
        </div>
      </div>

      {/* ── STICKY CTA ── */}
      <div className="rf-cta-bas" style={{ position:"fixed",bottom:"var(--bas-fixe)",left:0,right:0,zIndex:200,padding:"10px 16px 22px",background:"linear-gradient(transparent,#0f0f0f 35%)",pointerEvents:"none" }}>
        <div style={{ maxWidth:860,margin:"0 auto",display:"flex",gap:10,pointerEvents:"auto" }}>
          <a href={mapsUrl} target="_blank" rel="noreferrer" style={{ flex:1,textDecoration:"none" }}>
            <button style={{ width:"100%",background:C.card,color:C.text,border:`1px solid ${C.border}`,borderRadius:14,padding:"13px 0",fontSize:14,fontWeight:600,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}><MapPin size={15}/> Itinéraire</button>
          </a>
          <button onClick={()=>{ if(!joueur){setPage("connexion");return;} presenceRef.current?.scrollIntoView({behavior:"smooth",block:"center"}); }}
            style={{ flex:2,background:C.accent,color:"#fff",border:"none",borderRadius:14,padding:"13px 0",fontSize:14,fontWeight:700,cursor:"pointer",boxShadow:"0 4px 20px rgba(249,115,22,.4)",display:"flex",alignItems:"center",justifyContent:"center",gap:6 }}>
            <Target size={15}/> Je joue ici ce soir
          </button>
        </div>
      </div>
    </div>
  );
};

// ── ASSOCIATIONS ──────────────────────────────────────────────────────────────
const Associations = ({ associations, setPage, setAssoSlug }) => {
  const [view,setView]=useState("liste");
  return (
    <div style={{ maxWidth:1100,margin:"0 auto",padding:"36px 20px" }}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:12,marginBottom:6 }}>
        <div><h1 style={{ fontWeight:800,fontSize:26 }}><EmoText s="🫂 Associations & clubs" size={24} gap={8}/></h1><p style={{ color:C.muted,marginTop:4 }}>{associations.length} associations référencées</p></div>
        <div style={{ display:"flex",gap:4 }}>{[["liste","☰"],["carte","🗺️"]].map(([vv,ll])=><button key={vv} onClick={()=>setView(vv)} style={{ background:view===vv?"#7c3aed":"transparent",color:view===vv?"#fff":C.muted,border:`1px solid ${view===vv?"#7c3aed":C.border}`,borderRadius:8,padding:"9px 14px",cursor:"pointer",fontSize:15 }}><EmoText s={ll} size={15}/></button>)}</div>
      </div>
      {view==="carte"?<div style={{ marginBottom:20 }}><LeafletMap associations={associations} onAssoClick={s=>{setAssoSlug(s);setPage("asso");}} height={450}/></div>
      :<div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))",gap:12,marginBottom:20 }}>
        {associations.map(a=>(
          <div key={a.id} onClick={()=>{setAssoSlug(a.slug);setPage("asso");}} style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:18,cursor:"pointer" }}
            onMouseEnter={e=>e.currentTarget.style.borderColor="#7c3aed"} onMouseLeave={e=>e.currentTarget.style.borderColor=C.border}>
            <div style={{ display:"flex",justifyContent:"space-between",flexWrap:"wrap",gap:6,marginBottom:8 }}><h3 style={{ fontWeight:700,fontSize:15 }}>{a.nom}</h3><Badge color={typeInfo(a.type).color}>{typeInfo(a.type).l}</Badge></div>
            <p style={{ color:C.muted,fontSize:12,marginBottom:6 }}><EmoIcon e="📍" size={11} style={{verticalAlign:"-2px",marginRight:4}}/>{a.ville}{a.zone?" — "+a.zone:""}</p>
            <p style={{ color:C.muted,fontSize:12,marginBottom:10 }}>{a.description?.slice(0,100)}…</p>
            <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}><Badge color={C.purple}><EmoIcon e="🗓" size={11} style={{verticalAlign:"-2px",marginRight:3}}/>{a.jours}</Badge></div>
          </div>
        ))}
      </div>}
      <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:20,textAlign:"center" }}>
        <p style={{ color:C.muted,fontSize:14,marginBottom:12 }}>Vous connaissez une association non référencée ?</p>
        <Btn onClick={()=>setPage("proposer-asso")} style={{ background:"#7c3aed",color:"#fff",fontSize:13 }}>🫂 Proposer une association</Btn>
      </div>
      {/* FAB */}
      <div style={{ position:"fixed",bottom:"calc(var(--bas-fixe) + 16px)",right:16,zIndex:250 }}>
        <button onClick={()=>setPage("proposer-asso")} style={{ background:"linear-gradient(135deg,#7c3aed,#6d28d9)",color:"#fff",border:"none",borderRadius:50,padding:"11px 18px",cursor:"pointer",fontSize:13,fontWeight:700,boxShadow:"0 4px 20px #7c3aed55",display:"flex",alignItems:"center",gap:7 }}>
          <span style={{ fontSize:16 }}>+</span> Ajouter une asso
        </button>
      </div>
    </div>
  );
};

// ── Modal de crop circulaire (zoom + drag) ────────────────────────────────────
const CropLogoModal = ({ imageDataUrl, onSave, onClose, label="Cadrer le logo" }) => {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x:0, y:0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x:0, y:0, ox:0, oy:0 });
  const imgRef = useRef(null);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgNat, setImgNat] = useState({ w:0, h:0 });
  const BOX = 260; // taille zone de crop affichée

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

  // Échelle de base : remplir le carré sans déformer (min cover)
  const baseScale = imgNat.w && imgNat.h ? Math.max(BOX/imgNat.w, BOX/imgNat.h) : 1;
  const totalScale = baseScale * zoom;

  const handleSave = () => {
    if (!imgLoaded) return;
    const OUT = 384;
    const canvas = document.createElement("canvas");
    canvas.width = OUT; canvas.height = OUT;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#0a0a14";
    ctx.fillRect(0, 0, OUT, OUT);
    // Échelle équivalente en sortie
    const ratio = OUT / BOX;
    const drawW = imgNat.w * totalScale * ratio;
    const drawH = imgNat.h * totalScale * ratio;
    const dx = (OUT - drawW)/2 + offset.x * ratio;
    const dy = (OUT - drawH)/2 + offset.y * ratio;
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, dx, dy, drawW, drawH);
      const out = canvas.toDataURL("image/jpeg", 0.88);
      onSave(out);
    };
    img.src = imageDataUrl;
  };

  return (
    <div style={{ position:"fixed", inset:0, background:"#000000ee", zIndex:1500, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:16 }}>
      <div style={{ background:"#0d0d14", border:`1px solid ${C.border}`, borderRadius:18, padding:18, maxWidth:340, width:"100%" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:14 }}>
          <div style={{ fontWeight:900, fontSize:15, color:C.text,display:"flex",alignItems:"center",gap:6 }}><EmoIcon e="🎯" size={15}/>{label}</div>
          <button onClick={onClose} style={{ background:"none", border:"none", color:C.muted, fontSize:20, cursor:"pointer", lineHeight:1 }}><X size={18}/></button>
        </div>

        {/* Zone de crop carrée + masque circulaire */}
        <div
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={onPointerUp}
          style={{
            position:"relative", width:BOX, height:BOX, margin:"0 auto 12px",
            background:"#000", borderRadius:12, overflow:"hidden",
            cursor: dragging ? "grabbing" : "grab", touchAction:"none",
            border:`1px solid ${C.border}`,
          }}>
          {imageDataUrl && (
            <img ref={imgRef} src={imageDataUrl} alt=""
              draggable={false}
              style={{
                position:"absolute",
                left:"50%", top:"50%",
                transform:`translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) scale(${totalScale})`,
                transformOrigin:"center center",
                userSelect:"none", pointerEvents:"none",
                maxWidth:"none",
              }}/>
          )}
          {/* Masque circulaire */}
          <div aria-hidden style={{
            position:"absolute", inset:0,
            boxShadow:`0 0 0 9999px #000000bb inset`,
            borderRadius:"50%",
            pointerEvents:"none",
            border:"2px solid #f97316aa",
          }}/>
        </div>

        {/* Zoom — slider + boutons */}
        <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:14 }}>
          <button onClick={()=>setZoom(z => Math.max(0.4, +(z - 0.1).toFixed(2)))}
            style={{ background:"#1a1a1a", border:`1px solid ${C.border}`, color:C.text, borderRadius:8, padding:"4px 10px", fontWeight:900, fontSize:14, cursor:"pointer", lineHeight:1 }}>−</button>
          <input type="range" min={0.4} max={3} step={0.02} value={zoom}
            onChange={e=>setZoom(parseFloat(e.target.value))}
            style={{ flex:1, accentColor:"#f97316" }}/>
          <button onClick={()=>setZoom(z => Math.min(3, +(z + 0.1).toFixed(2)))}
            style={{ background:"#1a1a1a", border:`1px solid ${C.border}`, color:C.text, borderRadius:8, padding:"4px 10px", fontWeight:900, fontSize:14, cursor:"pointer", lineHeight:1 }}>+</button>
          <span style={{ fontSize:11, color:C.text, minWidth:38, textAlign:"right" }}>{zoom.toFixed(2)}x</span>
        </div>

        <div style={{ fontSize:10, color:C.muted, textAlign:"center", marginBottom:12 }}>
          Glisse pour positionner · Zoom pour ajuster
        </div>

        <div style={{ display:"flex", gap:8 }}>
          <button onClick={onClose} style={{ flex:1, background:"#1a1a1a", border:`1px solid ${C.border}`, color:C.muted, borderRadius:10, padding:"10px", fontWeight:700, fontSize:13, cursor:"pointer" }}>Annuler</button>
          <button onClick={handleSave} disabled={!imgLoaded} style={{ flex:1, background:"linear-gradient(135deg,#f97316,#ea580c)", border:"none", color:"#fff", borderRadius:10, padding:"10px", fontWeight:900, fontSize:13, cursor: imgLoaded?"pointer":"not-allowed", boxShadow:"0 4px 14px #f9731666" }}>
            <Check size={14} strokeWidth={3} style={{verticalAlign:"-2px",marginRight:5}}/>Sauvegarder
          </button>
        </div>
      </div>
    </div>
  );
};

const AssoDetail = ({ slug, associations, setAssociations, bars, setPage, setBarSlug, isAdmin, joueur }) => {
  const asso = associations.find(a => a.slug === slug);
  // (garde "asso introuvable" déplacé APRÈS les hooks — voir plus bas — pour respecter les règles des hooks)

  const [tab, setTab] = useState("club");
  const [membres, setMembres] = useState([]);
  const [loadMembres, setLoadMembres] = useState(true);
  const [events, setEvents] = useState([]);
  const [actus, setActus] = useState([]);            // annonces du club (table asso_posts)
  const [actuTexte, setActuTexte] = useState("");
  const [actuEnvoi, setActuEnvoi] = useState(false);
  const [actuLikes, setActuLikes] = useState({});     // ref_id → { count, myLike }
  const [actuComs, setActuComs] = useState({});       // ref_id → commentaires
  const [editingAsso, setEditingAsso] = useState(false);
  const [assoClassesIds, setAssoClassesIds] = useState(null);   // null = pas (encore) su
  const [showAssoNonClasses, setShowAssoNonClasses] = useState(false);
  const [cropImage, setCropImage] = useState(null);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const photoInputRef = useRef(null);

  const handlePhotoSelected = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      // Pré-redimensionne pour limiter la mémoire avant crop
      const img = new Image();
      img.onload = () => {
        const MAX = 900;
        let w = img.width, h = img.height;
        if (w > MAX || h > MAX) {
          if (w > h) { h = Math.round(h * MAX / w); w = MAX; }
          else { w = Math.round(w * MAX / h); h = MAX; }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        setCropImage(canvas.toDataURL("image/jpeg", 0.9));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const savePhoto = async (dataUrl) => {
    setSavingPhoto(true);
    setCropImage(null);
    try {
      await sb(`associations?slug=eq.${encodeURIComponent(slug)}`, {
        method:"PATCH",
        body: JSON.stringify({ photo: dataUrl }),
        prefer:"return=minimal",
      });
      setAssociations(arr => arr.map(a => a.slug === slug ? { ...a, photo: dataUrl } : a));
      window.dpToast?.("Logo enregistré", "success");
    } catch (err) {
      window.dpToast?.(`Erreur logo : ${err?.message || "impossible de sauvegarder"}`, "error", 5000);
    } finally {
      setSavingPhoto(false);
    }
  };
  useEffect(() => {
    // Tous les membres (plus de plafond à 50), et pour chacun : a-t-il au moins un match
    // classé ? (`drix_mouvements(id)` embarqué, 1 ligne max par membre). Avant, on lisait
    // TOUTE la table des mouvements pour le savoir → coupée à 1000 lignes par le serveur
    // → 12 membres actifs d'Euskal Dardoa passaient en « non classés ».
    const base = `joueurs?asso_slug=eq.${encodeURIComponent(slug)}&order=drix.desc,id.asc`;
    sbToutes(`${base}&select=id,pseudo,drix,photo,ville,drix_mouvements(id)&drix_mouvements.resultat=in.(victoire,defaite)&drix_mouvements.limit=1`)
      .then(d => {
        const liste = Array.isArray(d) ? d : [];
        setMembres(liste);
        setAssoClassesIds(new Set(liste.filter(m => (m.drix_mouvements || []).length > 0).map(m => m.id)));
      })
      // Repli : la liste seule (tout le monde affiché « classé », comme avant le calcul)
      .catch(() => { setAssoClassesIds(null); return sbToutes(`${base}&select=id,pseudo,drix,photo,ville`).then(d => setMembres(Array.isArray(d) ? d : [])).catch(() => setMembres([])); })
      .finally(() => setLoadMembres(false));
    sb(`tournois?association=eq.${encodeURIComponent(asso?.nom || "")}&order=date.desc&select=*&limit=10`)
      .then(d => setEvents(Array.isArray(d) ? d : []))
      .catch(() => []);
  }, [slug]);

  // ── Actualité du club ──────────────────────────────────────────────────────
  // Les annonces ont leur propre table (`asso_posts`), mais leurs j'aime et leurs commentaires
  // réutilisent `wall_likes` / `wall_comments` avec `ref_id` = l'id de l'annonce : c'est déjà
  // la convention du Comptoir, donc `LikeButton` et `CommentSection` fonctionnent tels quels,
  // sans une ligne de code en plus ni une table de plus.
  // ⚠️ `catch` silencieux volontaire : tant que Thomas n'a pas lancé le SQL, la table n'existe
  // pas et la requête échoue — la page du club doit continuer à s'afficher normalement.
  const chargerActus = useCallback(async () => {
    try {
      const posts = await sb(`asso_posts?asso_slug=eq.${encodeURIComponent(slug)}&order=date.desc&limit=50&select=*`);
      const liste = Array.isArray(posts) ? posts : [];
      setActus(liste);
      const ids = liste.map(p => p.id).filter(Boolean);
      if (!ids.length) { setActuLikes({}); setActuComs({}); return; }
      const [likes, coms] = await Promise.all([
        sb(`wall_likes?ref_id=in.(${ids.join(",")})&select=ref_id,joueur_id`).catch(() => []),
        sb(`wall_comments?ref_id=in.(${ids.join(",")})&order=date.asc&select=*`).catch(() => []),
      ]);
      const lm = {}; (likes||[]).forEach(l => {
        const e = lm[l.ref_id] || (lm[l.ref_id] = { count:0, myLike:false });
        e.count++; if (l.joueur_id === joueur?.id) e.myLike = true;
      });
      const cm = {}; (coms||[]).forEach(c => { (cm[c.ref_id] || (cm[c.ref_id] = [])).push(c); });
      setActuLikes(lm); setActuComs(cm);
    } catch { setActus([]); }
  }, [slug, joueur?.id]);

  useEffect(() => { chargerActus(); }, [chargerActus]);

  const stats = useMemo(() => {
    const n = membres.length;
    const drixMoyen = n > 0 ? Math.round(membres.reduce((s,m) => s + (m.drix||1000), 0) / n) : null;
    return { n, drixMoyen, totalM: 0, wr: null };
  }, [membres]);

  const badges = useMemo(() => {
    const b = [];
    if (stats.n >= 5) b.push({ Icon:Flame, l:"Club actif" });
    if (stats.wr != null && stats.wr >= 55) b.push({ Icon:Trophy, l:"Club compétitif" });
    if (stats.drixMoyen != null && stats.drixMoyen >= 1100) b.push({ Icon:Gem, l:"Elite" });
    if (events.length > 0) b.push({ Icon:Calendar, l:"Événements" });
    b.push({ Icon:Users, l:"Ambiance" });
    return b;
  }, [stats, events]);

  if (!asso) return null;   // garde APRÈS tous les hooks (évite "rendered fewer hooks than expected")
  const ti = typeInfo(asso.type);
  const isUrl = v => v && (v.startsWith("http://") || v.startsWith("https://"));
  const isTel = v => v && /^[0-9 +().-]{6,}$/.test(v);

  const renderContact = (IconComp, label, val) => {
    if (!val) return null;
    return (
      <div style={{ display:"flex", gap:10, padding:"10px 0", borderBottom:`1px solid ${C.border}` }}>
        <IconComp size={18} color={C.muted} style={{ width:24, flexShrink:0, marginTop:2 }}/>
        <div>
          <div style={{ fontSize:11, color:C.muted, marginBottom:2 }}>{label}</div>
          {isUrl(val) ? (
            <a href={val} target="_blank" rel="noreferrer"
              style={{ fontSize:13, color:"#60a5fa", textDecoration:"none", wordBreak:"break-all", display:"flex",alignItems:"center",gap:5 }}>
              <ExternalLink size={12}/> {val.includes("facebook") ? "Voir sur Facebook" : val.includes("instagram") ? "Instagram" : val}
            </a>
          ) : isTel(val) ? (
            <a href={`tel:${val.replace(/\s/g,"")}`} style={{ fontSize:13, color:"#4ade80", textDecoration:"none" }}>{val}</a>
          ) : (
            <span style={{ fontSize:13 }}>{val}</span>
          )}
        </div>
      </div>
    );
  };

  const TABS = [
    { id:"club", Icon:HomeIcon, l:"Info du club" },
    { id:"membres", Icon:Users, l:`Membres${stats.n > 0 ? ` (${stats.n})` : ""}` },
    { id:"events", Icon:Calendar, l:`Événements${events.length > 0 ? ` (${events.length})` : ""}` },
    { id:"photos", Icon:Camera, l:"Photos" },
  ];

  // ── HEADER — JSX inline (pas de composant imbriqué pour éviter le démontage) ──
  const headerJSX = (
    <div style={{ position:"relative", marginBottom:24, borderRadius:20, overflow:"hidden",
      background:"linear-gradient(135deg,#0a0a0a 0%,#1a0a00 50%,#0a0a0a 100%)",
      border:`1px solid ${C.accent}44`, boxShadow:`0 0 40px ${C.accent}22` }}>
      {/* Bannière déco */}
      <div style={{ position:"absolute", inset:0, background:"radial-gradient(ellipse at 30% 50%, #f9731611 0%, transparent 60%)", pointerEvents:"none" }}/>
      <div style={{ position:"absolute", top:0, right:0, width:200, height:200,
        background:"radial-gradient(circle, #f9731608 0%, transparent 70%)", pointerEvents:"none" }}/>
      <div style={{ padding:"28px 24px 24px" }}>
        {/* Logo + titre */}
        <div style={{ display:"flex", alignItems:"flex-start", gap:18, marginBottom:20 }}>
          <div
            onClick={() => { if (joueur && !savingPhoto) photoInputRef.current?.click(); }}
            title={joueur ? "Cliquer pour changer le logo" : "Connexion requise pour modifier le logo"}
            style={{
              position:"relative",
              width:72, height:72, borderRadius:18,
              background: asso.photo ? "#0a0a14" : `linear-gradient(135deg,${C.accent}33,#7c3aed33)`,
              border:`2px solid ${C.accent}66`,
              display:"flex", alignItems:"center", justifyContent:"center",
              flexShrink:0, overflow:"hidden",
              boxShadow:`0 0 20px ${C.accent}33`,
              cursor: joueur ? "pointer" : "default",
            }}>
            {asso.photo
              ? <img src={asso.photo} alt={asso.nom} style={{ width:"100%", height:"100%", objectFit:"cover" }}/>
              : <Target size={32} color={C.accent}/>}
            {joueur && (
              <div style={{
                position:"absolute", bottom:-2, right:-2,
                background:"#f97316", borderRadius:"50%", width:22, height:22,
                display:"flex", alignItems:"center", justifyContent:"center",
                border:"2px solid #0a0a14",
                boxShadow:"0 0 8px #f9731688",
              }}>
                <Camera size={11} color="#fff"/>
              </div>
            )}
            {savingPhoto && (
              <div style={{ position:"absolute", inset:0, background:"#000000cc", display:"flex", alignItems:"center", justifyContent:"center", fontSize:10, fontWeight:800, color:"#f97316" }}>⏳</div>
            )}
          </div>
          <input ref={photoInputRef} type="file" accept="image/*" style={{ display:"none" }} onChange={handlePhotoSelected}/>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:4 }}>
              <h1 style={{ fontWeight:900, fontSize:24, lineHeight:1.2, margin:0, flex:1 }}>{asso.nom}</h1>
              {joueur ? (
                <button onClick={()=>setEditingAsso(true)}
                  style={{ background:"#ffffff14", border:"1px solid #ffffff22", borderRadius:8,
                    padding:"5px 12px", color:C.muted, fontSize:12, fontWeight:600, cursor:"pointer",
                    flexShrink:0, touchAction:"manipulation", display:"flex", alignItems:"center", gap:5 }}>
                  <Pencil size={13}/> Modifier
                </button>
              ) : (
                <button onClick={()=>setPage("connexion")}
                  style={{ background:"#f9731614", border:"1px solid #f9731644", borderRadius:8,
                    padding:"5px 12px", color:C.accent, fontSize:11, fontWeight:600, cursor:"pointer",
                    flexShrink:0, touchAction:"manipulation", display:"flex", alignItems:"center", gap:5 }}>
                  <Lock size={13}/> Connexion requise
                </button>
              )}
            </div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6, alignItems:"center", marginBottom:8 }}>
              <span style={{ color:C.muted, fontSize:13, display:"flex",alignItems:"center",gap:4 }}><MapPin size={13}/> {asso.ville}</span>
              {asso.zone && <span style={{ color:C.muted, fontSize:13 }}>· {asso.zone}</span>}
              <Badge color={ti.color}>{ti.l}</Badge>
            </div>
            {/* Badges */}
            <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
              {badges.map(b => {
                const BIcon = b.Icon;
                return (
                  <span key={b.l} style={{ background:"#ffffff0d", border:"1px solid #ffffff22", borderRadius:20,
                    padding:"3px 10px", fontSize:11, fontWeight:600, color:"#e2e8f0", display:"inline-flex", alignItems:"center", gap:5 }}>
                    <BIcon size={13}/> {b.l}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* Stats rapides */}
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(90px,1fr))", gap:10 }}>
          {[
            { Icon:Users, v: stats.n > 0 ? stats.n : "—", l:"Membres" },
            { Icon:Gem, v: stats.drixMoyen ? stats.drixMoyen : "—", l:"DRIX moy." },
            { Icon:Calendar, v: events.length > 0 ? events.length : "—", l:"Tournois" },
          ].map(s => (
            <div key={s.l} style={{ background:"#ffffff08", borderRadius:12, padding:"12px 8px", textAlign:"center",
              border:"1px solid #ffffff11" }}>
              {(() => { const SI = s.Icon; return <SI size={20} color={s.v === "—" ? C.muted : C.accent} style={{ marginBottom:4 }}/>; })()}
              <div style={{ fontWeight:800, fontSize:18, color: s.v === "—" ? C.muted : C.accent, lineHeight:1 }}>{s.v}</div>
              <div style={{ fontSize:10, color:C.muted, marginTop:3, fontWeight:600, letterSpacing:.5, textTransform:"uppercase" }}>{s.l}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // ── TAB CLUB — JSX inline ──
  const tabClubJSX = (
    <div>

      {/* Description */}
      {asso.description && (
        <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:20,marginBottom:16 }}>
          <div style={{ fontWeight:700,fontSize:13,color:C.accent,marginBottom:10,letterSpacing:.5,display:"flex",alignItems:"center",gap:6 }}><Info size={14} color={C.accent}/> À PROPOS</div>
          <p style={{ color:"#cbd5e1",lineHeight:1.8,fontSize:13 }}>{asso.description}</p>
        </div>
      )}

      {/* Infos pratiques */}
      <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:20,marginBottom:16 }}>
        <div style={{ fontWeight:700,fontSize:13,color:C.accent,marginBottom:14,letterSpacing:.5,display:"flex",alignItems:"center",gap:6 }}><Info size={14} color={C.accent}/> INFORMATIONS PRATIQUES</div>
        {asso.president_id ? (
          <div style={{ display:"flex", gap:10, padding:"10px 0", borderBottom:`1px solid ${C.border}` }}>
            <Crown size={18} color={C.muted} style={{ width:24, flexShrink:0, marginTop:2 }}/>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontSize:11, color:C.muted, marginBottom:6 }}>Président</div>
              <div style={{ display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
                <div onClick={()=>setPage("profil-joueur-"+asso.president_id)} style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer", minWidth:0 }}>
                  <div style={{ width:34, height:34, borderRadius:"50%", overflow:"hidden", flexShrink:0, background:`linear-gradient(135deg,${C.accent}44,#7c3aed44)`, border:`2px solid ${C.accent}`, display:"flex", alignItems:"center", justifyContent:"center" }}>
                    {asso.president_photo ? <img src={asso.president_photo} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/> : <Target size={16} color={C.accent}/>}
                  </div>
                  <div style={{ fontWeight:700, fontSize:14, color:C.text, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{asso.president_pseudo || asso.president}</div>
                </div>
                <BoutonMessage joueur={joueur} cible={{ id:asso.president_id, pseudo:asso.president_pseudo || asso.president }} setPage={setPage}/>
                <button onClick={()=>setPage("profil-joueur-"+asso.president_id)} style={{ display:"inline-flex", alignItems:"center", gap:5, background:`${C.accent}22`, border:`1px solid ${C.accent}44`, borderRadius:8, padding:"7px 11px", color:C.accent, fontWeight:700, fontSize:12, cursor:"pointer", touchAction:"manipulation" }}><User size={13}/> Profil</button>
              </div>
            </div>
          </div>
        ) : renderContact(Crown, "Président", asso.president)}
        {renderContact(User, "Personne à contacter", asso.contact_nom)}
        {renderContact(Phone, "Téléphone", asso.tel)}
        {renderContact(Calendar, "Jour et heure d'entraînement", asso.jours)}
        {renderContact(MapPin, "Lieu d'entraînement", asso.lieu)}
        {renderContact(Link2, "Contact / Réseaux", asso.contact)}
        {!asso.president && !asso.president_id && !asso.contact_nom && !asso.jours && !asso.lieu && !asso.tel && !asso.contact && (
          <p style={{ color:C.muted,fontSize:13 }}>Aucune information pratique renseignée.</p>
        )}
        {asso.lat && (
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${asso.lat},${asso.lng}`} target="_blank" rel="noreferrer"
            style={{ display:"flex",alignItems:"center",justifyContent:"center",gap:6,marginTop:14,background:`${C.accent}22`,border:`1px solid ${C.accent}44`,borderRadius:10,
              padding:"10px 0",textAlign:"center",color:C.accent,textDecoration:"none",fontWeight:700,fontSize:13 }}>
            <Navigation size={15}/> Itinéraire Google Maps
          </a>
        )}
      </div>

      {/* Bars affiliés */}
      {asso.bars?.length > 0 && (
        <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:20,marginBottom:16 }}>
          <div style={{ fontWeight:700,fontSize:13,color:C.accent,marginBottom:14,letterSpacing:.5,display:"flex",alignItems:"center",gap:6 }}><Building2 size={14} color={C.accent}/> BARS AFFILIÉS</div>
          {asso.bars.map(ref => {
            const b = bars.find(x => x.slug === ref || x.nom === ref);
            return (
              <div key={ref} onClick={b ? ()=>{setBarSlug(b.slug);setPage("bar");} : undefined}
                style={{ display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 0",
                  borderBottom:`1px solid ${C.border}`,cursor:b?"pointer":"default" }}>
                <span style={{ fontWeight:600,display:"flex",alignItems:"center",gap:5 }}><Building2 size={13} color={C.accent}/> {b?.nom || ref}</span>
                {b && <span style={{ color:C.muted,fontSize:12,display:"flex",alignItems:"center",gap:4 }}><MapPin size={11}/> {b.ville} <ChevronRight size={12}/></span>}
              </div>
            );
          })}
        </div>
      )}

      {/* Carte */}
      {asso.lat && (
        <div style={{ borderRadius:16,overflow:"hidden",marginBottom:16,border:`1px solid ${C.border}` }}>
          <div style={{ padding:"14px 20px",background:C.card,borderBottom:`1px solid ${C.border}` }}>
            <div style={{ fontWeight:700,fontSize:13,color:C.accent,letterSpacing:.5,display:"flex",alignItems:"center",gap:6 }}><Map size={14} color={C.accent}/> LOCALISATION</div>
          </div>
          <LeafletMap associations={[asso]} centerSlug={asso.slug} height={260}/>
        </div>
      )}
    </div>
  );

  // ── TAB MEMBRES — JSX inline ──
  const tabMembresJSX = (
    <div>
      <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:16,overflow:"hidden",marginBottom:16 }}>
        <div style={{ padding:"14px 20px",borderBottom:`1px solid ${C.border}`,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
          <div style={{ fontWeight:700,fontSize:15,display:"flex",alignItems:"center",gap:6 }}><Trophy size={15} color={C.accent}/> Classement interne</div>
          <span style={{ fontSize:12,color:C.muted }}>{membres.length} membre{membres.length>1?"s":""}</span>
        </div>
        {loadMembres ? (
          <div style={{ padding:40,textAlign:"center" }}><Spinner/></div>
        ) : membres.length === 0 ? (
          <div style={{ padding:"32px 20px",textAlign:"center" }}>
            <div style={{ marginBottom:12,display:"flex",justifyContent:"center" }}><Users size={40} color={C.muted}/></div>
            <p style={{ color:C.muted,fontSize:14,marginBottom:8 }}>Aucun membre lié à ce club pour l'instant.</p>
            <p style={{ color:C.muted,fontSize:12 }}>Les membres peuvent rejoindre ce club depuis leur profil.</p>
          </div>
        ) : (() => {
          const membresClasses    = membres.filter(m => assoClassesIds === null || assoClassesIds.has(m.id));
          const membresNonClasses = membres.filter(m => assoClassesIds !== null && !assoClassesIds.has(m.id));
          return (
            <>
              {membresClasses.map((m, i) => {
                const isTop = i === 0;
                return (
                  <div key={m.id} onClick={()=>setPage("profil-joueur-"+m.id)}
                    style={{ display:"flex",alignItems:"center",gap:12,padding:"12px 20px",
                      borderBottom:`1px solid ${C.border}`, background: isTop ? `${C.accent}08` : "transparent", cursor:"pointer" }}>
                    <div style={{ width:28,textAlign:"center",flexShrink:0 }}>
                      {i < 3 ? (
                        <span style={{ fontSize:18 }}>{["🥇","🥈","🥉"][i]}</span>
                      ) : (
                        <span style={{ fontWeight:700,color:C.muted,fontSize:14 }}>#{i+1}</span>
                      )}
                    </div>
                    <div style={{ width:40,height:40,borderRadius:"50%",flexShrink:0,
                      background:`linear-gradient(135deg,${C.accent}44,#7c3aed44)`,
                      border:`2px solid ${isTop?C.accent:C.border}`,
                      overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"center" }}>
                      {m.photo ? <img src={m.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <Target size={18} color={C.accent}/>}
                    </div>
                    <div style={{ flex:1,minWidth:0 }}>
                      <div style={{ fontWeight:700,fontSize:14 }}>{m.pseudo}</div>
                      {m.ville && <div style={{ fontSize:11,color:C.muted,display:"flex",alignItems:"center",gap:3 }}><MapPin size={10}/> {m.ville}</div>}
                    </div>
                    <div style={{ textAlign:"right",flexShrink:0 }}>
                      <div style={{ fontWeight:800,fontSize:16,color: isTop?C.accent:"#e2e8f0" }}>{m.drix ?? 1000}</div>
                      <div style={{ fontSize:10,color:C.muted,fontWeight:600 }}>DRIX</div>
                    </div>
                  </div>
                );
              })}
              {membresNonClasses.length > 0 && (
                <div style={{ padding:"0 16px 16px" }}>
                  <button onClick={() => setShowAssoNonClasses(v=>!v)}
                    style={{ width:"100%", background:"#ffffff08", border:`1px solid ${C.border}`, borderRadius:10, padding:"10px 14px", color:C.muted, fontSize:12, fontWeight:700, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"space-between", marginTop:12, touchAction:"manipulation" }}>
                    <span style={{ display:"flex",alignItems:"center",gap:6 }}>
                      <Users size={13} color={C.muted}/>
                      Joueurs non classés
                      <span style={{ background:"#ffffff14",borderRadius:20,padding:"1px 7px",fontSize:11 }}>{membresNonClasses.length}</span>
                    </span>
                    <ChevronDown size={14} style={{ transform:showAssoNonClasses?"rotate(180deg)":"none", transition:"transform 0.2s" }}/>
                  </button>
                  {showAssoNonClasses && membresNonClasses.map(m => (
                    <div key={m.id} onClick={()=>setPage("profil-joueur-"+m.id)}
                      style={{ display:"flex",alignItems:"center",gap:10,padding:"10px 14px",borderBottom:`1px solid ${C.border}`, cursor:"pointer", opacity:0.65 }}>
                      <div style={{ width:34,height:34,borderRadius:"50%",flexShrink:0,background:`${C.accent}22`,border:`1.5px solid ${C.border}`,overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"center" }}>
                        {m.photo ? <img src={m.photo} alt="" style={{ width:"100%",height:"100%",objectFit:"cover" }}/> : <Target size={14} color={C.muted}/>}
                      </div>
                      <div style={{ flex:1,minWidth:0 }}>
                        <div style={{ fontWeight:600,fontSize:13 }}>{m.pseudo}</div>
                        <div style={{ fontSize:11,color:C.muted }}>Aucun match joué</div>
                      </div>
                      <div style={{ textAlign:"right",flexShrink:0 }}>
                        <div style={{ fontWeight:700,fontSize:14,color:C.muted }}>{m.drix??1000}</div>
                        <div style={{ fontSize:10,color:C.muted }}>DRIX</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          );
        })()}
      </div>
    </div>
  );

  // ── TAB ÉVÉNEMENTS — JSX inline via IIFE ──
  const tabEventsJSX = (() => {
    const now = Date.now();
    const upcoming = events.filter(e => new Date(e.date).getTime() >= now).sort((a,b)=>new Date(a.date)-new Date(b.date));
    const past = events.filter(e => new Date(e.date).getTime() < now).sort((a,b)=>new Date(b.date)-new Date(a.date));
    return (
      <div>
        {events.length === 0 ? (
          <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:"40px 20px",textAlign:"center" }}>
            <div style={{ marginBottom:12,display:"flex",justifyContent:"center" }}><Calendar size={40} color={C.muted}/></div>
            <p style={{ color:C.muted,fontSize:14,marginBottom:6 }}>Aucun événement référencé pour ce club.</p>
            <p style={{ color:C.muted,fontSize:12 }}>Les tournois et événements organisés par ce club apparaîtront ici.</p>
          </div>
        ) : (
          <>
            {upcoming.length > 0 && (
              <div style={{ marginBottom:20 }}>
                <div style={{ fontSize:12,fontWeight:700,color:C.accent,letterSpacing:.5,marginBottom:12 }}>À VENIR</div>
                <div style={{ display:"flex",flexDirection:"column",gap:10 }}>
                  {upcoming.map(ev => {
                    const d = new Date(ev.date);
                    return (
                      <div key={ev.id} style={{ background:C.card,border:`1px solid ${C.accent}44`,borderRadius:14,padding:16,
                        boxShadow:`0 0 20px ${C.accent}11` }}>
                        <div style={{ display:"flex",gap:16,alignItems:"flex-start" }}>
                          <div style={{ background:`${C.accent}22`,border:`1px solid ${C.accent}44`,borderRadius:10,padding:"8px 12px",textAlign:"center",minWidth:48,flexShrink:0 }}>
                            <div style={{ fontWeight:800,fontSize:18,color:C.accent,lineHeight:1 }}>{d.getDate()}</div>
                            <div style={{ fontSize:10,color:C.muted,fontWeight:600 }}>{d.toLocaleString("fr",{month:"short"}).toUpperCase()}</div>
                          </div>
                          <div style={{ flex:1 }}>
                            <div style={{ fontWeight:700,fontSize:14,marginBottom:4 }}>{ev.nom}</div>
                            <div style={{ color:C.muted,fontSize:12,display:"flex",alignItems:"center",gap:4 }}><MapPin size={11}/> {ev.ville}{ev.bar ? <><span>·</span><Building2 size={11}/> {ev.bar}</> : ""}</div>
                            {ev.description&&<div style={{ color:C.muted,fontSize:12,marginTop:4 }}>{ev.description.slice(0,80)}…</div>}
                          </div>
                          <Badge color={typeInfo(ev.type).color}>{typeInfo(ev.type).l}</Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {past.length > 0 && (
              <div>
                <div style={{ fontSize:12,fontWeight:700,color:C.muted,letterSpacing:.5,marginBottom:12 }}>PASSÉS</div>
                <div style={{ display:"flex",flexDirection:"column",gap:8 }}>
                  {past.map(ev => (
                    <div key={ev.id} style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:14,opacity:.7 }}>
                      <div style={{ fontWeight:600,fontSize:13 }}>{ev.nom}</div>
                      <div style={{ color:C.muted,fontSize:12 }}>{new Date(ev.date).toLocaleDateString("fr")} · {ev.ville}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
        {/* Encart admin */}
        {(isAdmin || joueur) && (
          <div style={{ marginTop:20,background:"#7c3aed11",border:"1px solid #7c3aed33",borderRadius:14,padding:16,textAlign:"center" }}>
            <p style={{ color:C.muted,fontSize:13,marginBottom:10 }}>Un tournoi organisé par ce club n'est pas répertorié ?</p>
            <button onClick={()=>setPage("proposer-tournoi")} style={{ background:"#7c3aed",color:"#fff",border:"none",borderRadius:10,padding:"9px 20px",fontSize:13,fontWeight:700,cursor:"pointer" }}>
              <EmoIcon e="🏅" size={14} style={{verticalAlign:"-2px",marginRight:5}}/>Proposer un tournoi
            </button>
          </div>
        )}
      </div>
    );
  })();

  // ── ONGLET ACTUALITÉ ────────────────────────────────────────────────────────
  // Qui peut écrire : TOUS les membres du club (leur profil porte `asso_slug`), plus le
  // président et l'admin. Le garde est côté écran, comme partout ailleurs dans l'appli — il
  // cache le formulaire, il n'empêche pas techniquement d'écrire.
  const estPresident = !!joueur && (isAdmin || (asso.president_id && asso.president_id === joueur.id));
  const peutPublier = !!joueur && (estPresident || joueur.asso_slug === slug);
  // Effacer : la sienne pour un membre, n'importe laquelle pour le président et l'admin —
  // sinon un membre pourrait faire disparaître l'annonce d'un autre.
  const peutSupprimer = (p) => !!joueur && (estPresident || p.joueur_id === joueur.id);
  const publierActu = async () => {
    const txt = actuTexte.trim();
    if (!txt || actuEnvoi || !joueur) return;
    setActuEnvoi(true);
    try {
      const r = await sb("asso_posts", { method:"POST", body: JSON.stringify({
        asso_slug: slug, joueur_id: joueur.id, joueur_pseudo: joueur.pseudo,
        joueur_photo: joueur.photo || null, contenu: txt, date: Date.now(),
      }) });
      if (r?.[0]) setActus(a => [r[0], ...a]);
      setActuTexte("");
      window.dpToast?.("Annonce publiée 📣", "success");
    } catch (e) {
      window.dpToast?.("Publication impossible — la table n'existe peut-être pas encore", "error", 5000);
    }
    setActuEnvoi(false);
  };
  const supprimerActu = async (p) => {
    if (!(await confirmer("Supprimer cette annonce ?\n\nElle disparaîtra pour tous les membres.", { danger:true, ok:"Supprimer" }))) return;
    try {
      await sb(`asso_posts?id=eq.${p.id}`, { method:"DELETE", prefer:"return=minimal" });
      setActus(a => a.filter(x => x.id !== p.id));
      window.dpToast?.("Annonce supprimée", "success");
    } catch { window.dpToast?.("Suppression impossible", "error"); }
  };

  const tabActuJSX = (
    <div>
      {peutPublier && (
        <div style={{ background:C.card, border:`1px solid ${C.accent}44`, borderRadius:14, padding:14, marginBottom:16 }}>
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:10 }}>
            <Megaphone size={15} color={C.accent}/>
            <span style={{ fontWeight:800, fontSize:12.5, color:C.accent, letterSpacing:.5 }}>ANNONCE AUX MEMBRES</span>
            <span style={{ marginLeft:"auto", fontSize:10.5, color:C.muted }}>tout le club sera prévenu</span>
          </div>
          <textarea value={actuTexte} onChange={e=>setActuTexte(e.target.value)} maxLength={1000}
            placeholder={`Entraînement annulé, résultats du week-end, nouvelle recrue…`} rows={3}
            style={{ width:"100%", boxSizing:"border-box", background:"#0f0f0f", border:`1px solid ${C.border}`, borderRadius:10,
              padding:"10px 12px", color:C.text, fontSize:13.5, fontFamily:"inherit", resize:"vertical", outline:"none", lineHeight:1.5 }}/>
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginTop:10 }}>
            <span style={{ fontSize:11, color:C.muted }}>{actuTexte.length}/1000</span>
            <button onClick={publierActu} disabled={!actuTexte.trim() || actuEnvoi}
              style={{ background: actuTexte.trim() ? C.accent : "#2a2a2a", color: actuTexte.trim() ? "#fff" : C.muted,
                border:"none", borderRadius:10, padding:"9px 18px", fontWeight:800, fontSize:13,
                cursor: actuTexte.trim() ? "pointer" : "default", touchAction:"manipulation" }}>
              {actuEnvoi ? "Envoi…" : "Publier"}
            </button>
          </div>
        </div>
      )}

      {actus.length === 0 ? (
        <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:28, textAlign:"center", color:C.muted, fontSize:13.5, lineHeight:1.7 }}>
          <Megaphone size={26} color={C.muted} style={{ marginBottom:10 }}/>
          <div>Aucune annonce pour l'instant.</div>
          <div style={{ fontSize:12.5, marginTop:4 }}>
            {peutPublier ? "Écris la première : elle s'affichera ici pour tous les membres du club."
                         : "Le club n'a encore rien publié. Reviens plus tard 🎯"}
          </div>
        </div>
      ) : (
        <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
          {actus.map(p => (
            <div key={p.id} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:14, padding:14 }}>
              <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:10 }}>
                <FeedAvatar photo={p.joueur_photo} pseudo={p.joueur_pseudo} size={36}
                  onClick={p.joueur_id ? ()=>setPage("profil-joueur-"+p.joueur_id) : undefined}/>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontWeight:800, fontSize:13.5, color:C.text }}>{p.joueur_pseudo}</div>
                  <div style={{ fontSize:11, color:C.muted }}>{tempsDepuis(p.date)}</div>
                </div>
                {peutSupprimer(p) && (
                  <button onClick={()=>supprimerActu(p)} aria-label="Supprimer cette annonce"
                    style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", padding:6, touchAction:"manipulation" }}>
                    <Trash2 size={15}/>
                  </button>
                )}
              </div>
              <div style={{ fontSize:14, color:C.text, lineHeight:1.6, whiteSpace:"pre-wrap", wordBreak:"break-word" }}>{p.contenu}</div>
              <div style={{ marginTop:10, paddingTop:10, borderTop:`1px solid ${C.border}` }}>
                <LikeButton refId={p.id} joueur={joueur} initialCount={actuLikes[p.id]?.count || 0} initialMyLike={actuLikes[p.id]?.myLike || false}/>
              </div>
              <CommentSection refId={p.id} joueur={joueur} initialComments={actuComs[p.id] || []}/>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div style={{ maxWidth:860, margin:"0 auto", padding:"20px 16px 88px" }}>
      {/* Modal de crop logo */}
      {cropImage && (
        <CropLogoModal
          imageDataUrl={cropImage}
          label={`Cadrer le logo de ${asso.nom}`}
          onSave={savePhoto}
          onClose={()=>setCropImage(null)}
        />
      )}
      {/* Modal édition */}
      {editingAsso && (
        <EditAssoModal
          asso={asso}
          allBars={bars}
          joueur={joueur}
          onSave={u => { setAssociations(a => a.map(x => x.slug === u.slug ? {...x,...u} : x)); setEditingAsso(false); }}
          onClose={() => setEditingAsso(false)}
        />
      )}

      {/* Retour */}
      <button onClick={() => setPage("bars")}
        style={{ background:"none",border:"none",color:C.muted,cursor:"pointer",marginBottom:20,fontSize:13,display:"flex",alignItems:"center",gap:6 }}>
        <ArrowLeft size={15}/> Retour
      </button>

      {/* HEADER PREMIUM */}
      {headerJSX}

      {/* ONGLETS */}
      <div style={{ display:"flex",gap:0,marginBottom:20,background:C.card,border:`1px solid ${C.border}`,borderRadius:14,overflow:"hidden" }}>
        {TABS.map(t => {
          const TabIcon = t.Icon;
          // Icône AU-DESSUS du texte, et non à côté : à 375 px de large, quatre onglets ne
          // laissent que 85 px chacun. Sur une seule ligne, « Info du club » et « Membres (27) »
          // écrasaient leur icône jusqu'à la faire disparaître. Empilés, chacun a toute la
          // largeur pour son texte et l'icône reste entière.
          return (
            <button key={t.id} onClick={() => setTab(t.id)}
              style={{ flex:1,minWidth:0,padding:"8px 4px",background:tab===t.id?C.accent:"transparent",
                color:tab===t.id?"#fff":C.muted,border:"none",cursor:"pointer",fontWeight:tab===t.id?700:400,
                fontSize:11.5,transition:"all .15s",lineHeight:1.2,
                display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:3 }}>
              <TabIcon size={15} style={{ flexShrink:0 }}/>
              <span style={{ maxWidth:"100%",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis" }}>{t.l}</span>
            </button>
          );
        })}
      </div>

      {/* ── ACTUALITÉ DU CLUB — bouton à part, SOUS la barre d'onglets ──
          Il n'est pas dans la barre exprès : c'est le seul endroit où le club PARLE à ses
          membres, les quatre autres ne font que présenter des informations. Pleine largeur,
          il se remarque. */}
      <button onClick={() => setTab("actu")}
        style={{ width:"100%", marginTop:-8, marginBottom:20, padding:"12px 14px", borderRadius:14,
          border:`1px solid ${tab==="actu" ? C.accent : C.border}`,
          background: tab==="actu" ? `linear-gradient(135deg,${C.accent}28,${C.accent}0c)` : C.card,
          color: tab==="actu" ? C.accent : C.text, fontWeight:800, fontSize:13, cursor:"pointer",
          display:"flex", alignItems:"center", justifyContent:"center", gap:8, touchAction:"manipulation",
          transition:"all .15s" }}>
        <Megaphone size={16} color={tab==="actu" ? C.accent : C.muted}/>
        Actualité du club
        {actus.length > 0 && (
          <span style={{ minWidth:20, padding:"1px 6px", borderRadius:10, background:C.accent, color:"#fff", fontSize:11, fontWeight:800 }}>{actus.length}</span>
        )}
      </button>

      {/* CONTENU ONGLETS */}
      {tab === "club"    && tabClubJSX}
      {tab === "membres" && tabMembresJSX}
      {tab === "events"  && tabEventsJSX}
      {tab === "actu"    && tabActuJSX}
      {tab === "photos"  && <GalerieSection slug={asso.slug} type="asso" isAdmin={isAdmin}/>}
    </div>
  );
};

// ── TOURNOIS ──────────────────────────────────────────────────────────────────
const Tournois = ({ tournois, setPage, setTournoiSlug }) => {
  const [view,setView]=useState("liste");
  const upcoming=useMemo(()=>[...tournois].filter(t=>new Date(t.date)>=new Date()).sort((a,b)=>new Date(a.date)-new Date(b.date)),[tournois]);
  const past=useMemo(()=>[...tournois].filter(t=>new Date(t.date)<new Date()).sort((a,b)=>new Date(b.date)-new Date(a.date)),[tournois]);
  const TCard=({t})=>{ const d=new Date(t.date); const isPast=d<new Date(); return (
    <div onClick={()=>{setTournoiSlug(t.slug);setPage("tournoi-detail");}} style={{ background:C.card,border:`1px solid ${isPast?C.border:C.yellow+"44"}`,borderRadius:12,padding:20,cursor:"pointer",opacity:isPast?.7:1 }}
      onMouseEnter={e=>e.currentTarget.style.borderColor=C.yellow} onMouseLeave={e=>e.currentTarget.style.borderColor=isPast?C.border:C.yellow+"44"}>
      <div style={{ display:"flex",justifyContent:"space-between",flexWrap:"wrap",gap:8,marginBottom:10 }}><h3 style={{ fontWeight:700,fontSize:16 }}>{t.nom}</h3><Badge color={isPast?C.muted:C.green}>{isPast?"Passé":"À venir"}</Badge></div>
      <p style={{ color:C.yellow,fontWeight:600,fontSize:14,marginBottom:6 }}><EmoIcon e="📅" size={12} style={{verticalAlign:"-2px",marginRight:5}}/>{d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</p>
      <p style={{ color:C.muted,fontSize:13 }}><EmoIcon e="📍" size={12} style={{verticalAlign:"-2px",marginRight:5}}/>{t.ville}{t.bar?" — "+t.bar:""}</p>
    </div>
  );};
  return (
    <div style={{ maxWidth:1000,margin:"0 auto",padding:"36px 20px" }}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:12,marginBottom:20 }}>
        <h1 style={{ fontWeight:800,fontSize:26 }}><EmoText s="🏅 Tournois & événements" size={24} gap={8}/></h1>
        <div style={{ display:"flex",gap:4 }}>{[["liste","☰"],["carte","🗺️"]].map(([vv,ll])=><button key={vv} onClick={()=>setView(vv)} style={{ background:view===vv?C.yellow:"transparent",color:view===vv?"#000":C.muted,border:`1px solid ${view===vv?C.yellow:C.border}`,borderRadius:8,padding:"9px 14px",cursor:"pointer",fontSize:15 }}><EmoText s={ll} size={15}/></button>)}</div>
      </div>
      {view==="carte"?<LeafletMap tournois={upcoming} onTournoiClick={s=>{setTournoiSlug(s);setPage("tournoi-detail");}} height={450}/>
      :<>
        {upcoming.length>0&&<><h2 style={{ fontWeight:700,fontSize:18,marginBottom:14,color:C.green }}><EmoText s="📅 À venir" size={16}/></h2><div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(300px,1fr))",gap:14,marginBottom:32 }}>{upcoming.map(t=><TCard key={t.id} t={t}/>)}</div></>}
        {past.length>0&&<><h2 style={{ fontWeight:700,fontSize:18,marginBottom:14,color:C.muted }}><EmoText s="📆 Passés" size={16}/></h2><div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(300px,1fr))",gap:14 }}>{past.map(t=><TCard key={t.id} t={t}/>)}</div></>}
      </>}
      <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:20,marginTop:28,textAlign:"center" }}>
        <Btn onClick={()=>setPage("proposer-tournoi")} style={{ background:C.yellow,color:"#000",fontSize:13 }}>🏅 Proposer un tournoi</Btn>
      </div>
    </div>
  );
};

const TournoiDetail = ({ slug, tournois, setTournois, bars, setPage, setBarSlug, joueur }) => {
  const [inscrits, setInscrits] = useState([]);
  const [monInscription, setMonInscription] = useState(null);
  const [loadingInscription, setLoadingInscription] = useState(false);
  const [showEdit, setShowEdit] = useState(false);

  // ⚠️ Hooks AVANT tout return conditionnel : ce useEffect doit rester au-dessus du
  // `if (!t) return null` (sinon nombre de hooks variable → crash « rendered fewer hooks »).
  useEffect(() => {
    db.getInscrits(slug).then(r => {
      setInscrits(r||[]);
      if (joueur) setMonInscription((r||[]).find(i => i.joueur_id === joueur.id) || null);
    }).catch(()=>{});
  }, [slug, joueur?.id]);

  const t = tournois.find(x=>x.slug===slug);
  if (!t) return null;
  const d = new Date(t.date); const isPast = d < new Date(); const bar = bars.find(b=>b.nom===t.bar);
  const isCreateur = joueur && t.createur_id && joueur.id === t.createur_id;
  const placesMax = parseInt(t.places) || null;
  const complet = placesMax && inscrits.length >= placesMax;

  const sInscrire = async () => {
    if (!joueur || loadingInscription) return;
    setLoadingInscription(true);
    const r = await db.addInscription({ tournoi_slug: slug, joueur_id: joueur.id, joueur_pseudo: joueur.pseudo, date: Date.now() });
    if (r?.[0]) { setInscrits(x=>[...x,r[0]]); setMonInscription(r[0]); }
    setLoadingInscription(false);
  };

  const seDesinscrire = async () => {
    if (!joueur || loadingInscription) return;
    setLoadingInscription(true);
    await db.deleteInscription(slug, joueur.id);
    setInscrits(x=>x.filter(i=>i.joueur_id!==joueur.id));
    setMonInscription(null);
    setLoadingInscription(false);
  };

  return (
    <div style={{ maxWidth:860,margin:"0 auto",padding:"36px 20px" }}>
      {showEdit && <EditTournoiModal tournoi={t} onSave={u=>{setTournois(ts=>ts.map(x=>x.slug===u.slug?{...x,...u}:x));setShowEdit(false);}} onClose={()=>setShowEdit(false)}/>}
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:10,marginBottom:18 }}>
        <button onClick={()=>setPage("bars")} style={{ background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:13 }}>← Retour</button>
        {isCreateur && <Btn onClick={()=>setShowEdit(true)} style={{ fontSize:12,background:"transparent",border:`1px solid ${C.yellow}`,color:C.yellow,padding:"6px 14px" }}>✏️ Modifier le tournoi</Btn>}
      </div>
      <div style={{ display:"flex",justifyContent:"space-between",flexWrap:"wrap",gap:10,marginBottom:6 }}><h1 style={{ fontWeight:800,fontSize:28 }}>{t.nom}</h1><Badge color={isPast?C.muted:C.green}>{isPast?"Passé":"À venir"}</Badge></div>
      <p style={{ color:C.yellow,fontWeight:600,fontSize:16,marginBottom:20 }}><EmoIcon e="📅" size={14} style={{verticalAlign:"-2px",marginRight:6}}/>{d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</p>
      {t.createur_pseudo && <p style={{ color:C.muted,fontSize:12,marginBottom:16 }}><EmoIcon e="🎯" size={12} style={{verticalAlign:"-2px",marginRight:5}}/>Organisé par <strong style={{ color:C.text }}>{t.createur_pseudo}</strong></p>}
      <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:12,marginBottom:16 }}>
        <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:18 }}>
          {[["📍","Ville",t.ville],["🍺","Bar",t.bar||"—"],["📞","Contact",t.contact||"—"]].map(([i,l,v])=>(
            <div key={l} style={{ display:"flex",gap:8,marginBottom:10 }}><EmoIcon e={i} size={15} color={C.muted}/><div><div style={{ fontSize:11,color:C.muted }}>{l}</div><div style={{ fontSize:13 }}>{v}</div></div></div>
          ))}
        </div>
        <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:18 }}>
          {[["Format",t.format||"—"],["Niveau",t.niveau==="tous"?"Tous niveaux":t.niveau||"—"],["Prix",t.prix||"Gratuit"],["Places",placesMax?`${inscrits.length} / ${placesMax}`:"Non limité"]].map(([l,v])=>(
            <div key={l} style={{ display:"flex",justifyContent:"space-between",borderBottom:`1px solid ${C.border}`,paddingBottom:7,marginBottom:7 }}><span style={{ color:C.muted,fontSize:12 }}>{l}</span><span style={{ fontWeight:500,fontSize:13 }}>{v}</span></div>
          ))}
        </div>
      </div>
      {t.description&&<div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:18,marginBottom:12 }}><p style={{ color:C.muted,lineHeight:1.7,fontSize:14 }}>{t.description}</p></div>}
      {bar&&<div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:18,marginBottom:16,cursor:"pointer" }} onClick={()=>{setBarSlug(bar.slug);setPage("bar");}}><p style={{ fontWeight:600 }}><EmoIcon e="🍺" size={13} style={{verticalAlign:"-2px",marginRight:5}}/>{bar.nom} — {bar.ville} →</p></div>}
      {t.lat&&<div style={{ marginBottom:16 }}><LeafletMap tournois={[t]} centerSlug={t.slug} height={200}/></div>}
      {t.lien&&<a href={t.lien} target="_blank" rel="noreferrer"><Btn style={{ marginBottom:16 }}>🔗 Plus d'infos</Btn></a>}

      {/* ── INSCRIPTIONS ── */}
      {!isPast && (
        <div style={{ background:C.card,border:`1px solid ${C.yellow}44`,borderRadius:12,padding:20,marginBottom:16 }}>
          <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:10,marginBottom:14 }}>
            <h3 style={{ fontWeight:700,fontSize:15,color:C.yellow }}><EmoIcon e="🏅" size={14} style={{verticalAlign:"-2px",marginRight:5}}/>Inscriptions{inscrits.length>0?` (${inscrits.length}${placesMax?" / "+placesMax:""})`:""}</h3>
            {joueur
              ? monInscription
                ? <button onClick={seDesinscrire} disabled={loadingInscription} style={{ background:"#7f1d1d",border:`1px solid #ef444444`,color:"#ef4444",borderRadius:8,padding:"7px 14px",cursor:"pointer",fontWeight:600,fontSize:13 }}>
                    {loadingInscription?"…":"❌ Se désinscrire"}
                  </button>
                : <button onClick={sInscrire} disabled={loadingInscription||complet} style={{ background:complet?"#1a1a1a":"#14532d",border:`1px solid ${complet?"#555":"#22c55e44"}`,color:complet?C.muted:"#22c55e",borderRadius:8,padding:"7px 14px",cursor:complet?"not-allowed":"pointer",fontWeight:600,fontSize:13 }}>
                    {loadingInscription?"…":complet?"Complet":"✅ S'inscrire"}
                  </button>
              : <span style={{ color:C.muted,fontSize:12 }}>Connectez-vous pour vous inscrire</span>
            }
          </div>
          {inscrits.length===0
            ? <p style={{ color:C.muted,fontSize:13 }}>Aucune inscription pour l'instant.</p>
            : <div style={{ display:"flex",flexWrap:"wrap",gap:8 }}>
                {inscrits.map((i,idx)=>(
                  <div key={i.id} style={{ background:i.joueur_id===joueur?.id?"#14532d":"#111",border:`1px solid ${i.joueur_id===joueur?.id?"#22c55e44":C.border}`,borderRadius:20,padding:"5px 14px",fontSize:13,fontWeight:500,display:"flex",alignItems:"center",gap:6 }}>
                    <span style={{ color:C.muted,fontSize:11 }}>#{idx+1}</span> {i.joueur_pseudo}
                  </div>
                ))}
              </div>
          }
        </div>
      )}
    </div>
  );
};

// ── FORMULAIRES PROPOSER ──────────────────────────────────────────────────────
// Sélecteur de position sur carte — clic/glisser pour placer le pin, + géocodage de l'adresse
// `quoi` / `icone` / `couleur` : le composant sert maintenant AUSSI aux associations. Par
// défaut il reste réglé sur le bar, donc les appels existants ne bougent pas — sans ça, la page
// « Proposer une association » demandait de « positionner le bar » et plantait une chope sur la
// carte, au milieu d'un écran entièrement rehabillé en violet pour les clubs.
function MapPicker({ value, onChange, address, ville, cp, height=220, quoi="le bar", icone="beer", couleur=C.accent }) {
  const divRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const cbRef = useRef(onChange);
  cbRef.current = onChange;
  const [ready, setReady] = useState(!!window.L);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  // Pose le pin SANS prévenir le parent. Séparé de `place` exprès : quand c'est le PARENT qui
  // donne la position (bouton « Je suis dans le bar », choix d'une adresse), le rappeler
  // ferait un aller-retour sans fin — il nous renverrait la position qu'il vient d'envoyer.
  const poserPin = (lat, lng, fly = true) => {
    const L = window.L, map = mapRef.current;
    if (!map || lat == null || lng == null) return;
    lat = +(+lat).toFixed(6); lng = +(+lng).toFixed(6);
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    } else {
      const icon = L.divIcon({ className:"", html:`<div style="width:38px;height:38px;background:${couleur};border:3px solid #fff;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.6);cursor:grab">${lmSvg(icone,{size:18,color:"#fff"})}</div>`, iconSize:[38,38], iconAnchor:[19,19] });
      const m = L.marker([lat, lng], { icon, draggable:true }).addTo(map);
      m.on("dragend", () => { const p = m.getLatLng(); cbRef.current({ lat:+p.lat.toFixed(6), lng:+p.lng.toFixed(6) }); });
      markerRef.current = m;
    }
    if (fly) map.setView([lat, lng], Math.max(map.getZoom() || 5, 15));
  };

  // Pose le pin ET prévient le parent — pour les gestes faits DANS la carte (clic, glisser).
  const place = (lat, lng, fly = true) => {
    if (lat == null || lng == null || !mapRef.current) return;
    poserPin(lat, lng, fly);
    cbRef.current({ lat:+(+lat).toFixed(6), lng:+(+lng).toFixed(6) });
  };

  // Chargement de Leaflet (partagé avec LeafletMap via window.L)
  useEffect(() => {
    if (window.L) { setReady(true); return; }
    if (!document.querySelector('script[src*="leaflet.min.js"]')) {
      const css = document.createElement("link"); css.rel="stylesheet"; css.href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"; document.head.appendChild(css);
      const js = document.createElement("script"); js.src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"; document.head.appendChild(js);
    }
    const iv = setInterval(() => { if (window.L) { clearInterval(iv); setReady(true); } }, 120);
    return () => clearInterval(iv);
  }, []);

  // Init de la carte
  useEffect(() => {
    if (!ready || !divRef.current || mapRef.current) return;
    if (divRef.current._leaflet_id) { try { window.L.map(divRef.current).remove(); } catch(e) {} divRef.current._leaflet_id = undefined; }
    const has = value && value.lat != null;
    const map = window.L.map(divRef.current, { scrollWheelZoom:false }).setView(has ? [value.lat, value.lng] : [46.6, 2.4], has ? 15 : 5);
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution:"© OpenStreetMap", maxZoom:19 }).addTo(map);
    map.on("click", e => place(e.latlng.lat, e.latlng.lng, false));
    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 120);
    if (has) place(value.lat, value.lng, false);
    return () => { try { map.remove(); } catch(e) {} mapRef.current = null; markerRef.current = null; };
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // ⚠️ La carte doit SUIVRE la position donnée de l'extérieur : bouton « Je suis dans le bar »,
  // adresse choisie dans la liste, brouillon restauré. Sans ça le pin ne bougeait jamais — on
  // lisait « Position : 43.49…, -1.47… » sous une carte affichant la France entière, et le
  // joueur, croyant que rien n'était pris, tapait sur la carte : à ce niveau de zoom, un doigt
  // vaut plusieurs kilomètres, et le clic ÉCRASAIT la position GPS exacte.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!value || value.lat == null) {
      if (markerRef.current) { markerRef.current.remove(); markerRef.current = null; }
      return;
    }
    const lat = +(+value.lat).toFixed(6), lng = +(+value.lng).toFixed(6);
    const cur = markerRef.current?.getLatLng();
    // Déjà au bon endroit : c'est notre propre clic/glisser qui revient, on ne touche à rien
    // (sinon la carte se recentrerait à chaque petit déplacement du pin).
    if (cur && +cur.lat.toFixed(6) === lat && +cur.lng.toFixed(6) === lng) return;
    poserPin(lat, lng, false);
    map.setView([lat, lng], Math.max(map.getZoom() || 5, 16));
  }, [value?.lat, value?.lng, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const geocoder = async () => {
    const q = [address, cp, ville, "France"].filter(s => s && s.trim()).join(", ");
    if (!q || q === "France") { setMsg("Renseigne d'abord l'adresse ou la ville."); return; }
    setBusy(true); setMsg("");
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`);
      const j = await r.json();
      if (j && j[0]) { place(parseFloat(j[0].lat), parseFloat(j[0].lon)); setMsg("📍 Adresse localisée — déplace le point si ce n'est pas exact."); }
      else setMsg("Adresse introuvable — clique sur la carte pour placer le point.");
    } catch { setMsg("Localisation indisponible — clique sur la carte pour placer le point."); }
    setBusy(false);
  };

  const clear = () => { if (markerRef.current) { markerRef.current.remove(); markerRef.current = null; } cbRef.current(null); setMsg(""); };

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:8, flexWrap:"wrap" }}>
        <label style={{ fontSize:13, fontWeight:500, color:C.muted }}>Position sur la carte</label>
        <button type="button" onClick={geocoder} disabled={busy}
          style={{ background:`${couleur}22`, border:`1px solid ${couleur}66`, borderRadius:8, color:couleur, fontWeight:700, fontSize:12, padding:"6px 11px", cursor:busy?"default":"pointer" }}>
          {busy ? "…" : "📍 Localiser l'adresse"}
        </button>
      </div>
      <div style={{ position:"relative", height, borderRadius:12, overflow:"hidden", border:`1px solid ${C.border}` }}>
        {!ready && <div style={{ position:"absolute", inset:0, background:"#1a1f2e", display:"flex", alignItems:"center", justifyContent:"center", gap:8, zIndex:10, color:C.muted, fontSize:13 }}><EmoIcon e="🗺️" size={15}/>Chargement de la carte…</div>}
        <div ref={divRef} style={{ width:"100%", height:"100%", isolation:"isolate" }} />
      </div>
      <div style={{ fontSize:12, color: value && value.lat != null ? C.green : C.muted }}>
        {value && value.lat != null
          ? <><EmoIcon e="✅" size={12} color={C.green} style={{verticalAlign:"-2px",marginRight:4}}/>Position : {(+value.lat).toFixed(5)}, {(+value.lng).toFixed(5)} · <span onClick={clear} style={{ color:C.red, cursor:"pointer", textDecoration:"underline" }}>effacer</span></>
          : `Clique sur la carte (ou « Localiser l'adresse ») pour positionner ${quoi} — tu peux ensuite déplacer le point.`}
      </div>
      {msg && <div style={{ fontSize:12, color:C.yellow }}>{msg}</div>}
    </div>
  );
}

// ── PROPOSER UN BAR ───────────────────────────────────────────────────────────
// Pensé pour quelqu'un DEBOUT DANS LE BAR, au téléphone : d'abord OÙ (position GPS ou
// recherche d'adresse qui remplit tout d'un coup), ensuite QUOI, et le reste en option.
const CHIPS_CIBLES = ["1", "2", "3", "4", "5", "6+"];
const CHIPS_TOURNOIS = [{ v:"nsp", l:"Je ne sais pas" }, { v:"oui", l:"Oui" }, { v:"non", l:"Non" }];
const BROUILLON_BAR = "dp_proposer_bar";

const Chip = ({ actif, onClick, children, couleur = C.accent }) => (
  <button type="button" onClick={onClick}
    style={{ padding:"9px 13px", borderRadius:11, cursor:"pointer", fontSize:13.5, fontWeight:actif?800:600,
      border:`1px solid ${actif ? couleur : C.border}`, background: actif ? couleur+"22" : "transparent",
      color: actif ? couleur : C.muted, touchAction:"manipulation", transition:"all .15s" }}>
    {children}
  </button>
);

const Proposer = ({ bars, onSubmit, setPage, setBarSlug }) => {
  const vide = { nom:"", adresse:"", ville:"", cp:"", type:"electronique", cibles:"1", tournois:"nsp", tel:"", commentaire:"", lat:null, lng:null };
  // Brouillon : au bar la 4G est souvent mauvaise. Si l'envoi échoue ou si l'appli est fermée,
  // tout était perdu et il fallait TOUT retaper. On garde donc la saisie dans le téléphone.
  const [f, setF] = useState(() => {
    try { const b = JSON.parse(localStorage.getItem(BROUILLON_BAR) || "null"); return b && typeof b === "object" ? { ...vide, ...b } : vide; }
    catch { return vide; }
  });
  const [sent, setSent] = useState(null);          // le bar créé (pour « Voir le bar »)
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [recherche, setRecherche] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [cherche, setCherche] = useState(false);
  const [geoEtat, setGeoEtat] = useState("");      // "" | "en cours" | message d'erreur
  const [photo, setPhoto] = useState(null);        // dataURL, envoyée après la création
  const [montrerErreurs, setMontrerErreurs] = useState(false);   // rouge seulement après un essai
  const photoRef = useRef(null);
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => { try { localStorage.setItem(BROUILLON_BAR, JSON.stringify(f)); } catch { /* quota plein */ } }, [f]);

  // ── Recherche d'adresse : suggestions au fil de la frappe ──
  useEffect(() => {
    const q = recherche.trim();
    if (q.length < 3) { setSuggestions([]); return undefined; }
    const ctrl = new AbortController();
    setCherche(true);
    const t = setTimeout(async () => {
      const r = await chercherAdresse(q, ctrl.signal);
      setSuggestions(r); setCherche(false);
    }, 350);   // on attend une pause dans la frappe : sinon une requête par lettre
    return () => { clearTimeout(t); ctrl.abort(); setCherche(false); };
  }, [recherche]);

  const choisirAdresse = (a) => {
    setF((p) => ({ ...p, adresse:a.rue || p.adresse, ville:a.ville || p.ville, cp:a.cp || p.cp, lat:a.lat, lng:a.lng }));
    setRecherche(""); setSuggestions([]); setGeoEtat("");
  };

  const jeSuisDansLeBar = () => {
    if (!navigator.geolocation) { setGeoEtat("Ton téléphone ne donne pas la position."); return; }
    setGeoEtat("en cours");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude:lat, longitude:lng } = pos.coords;
        const a = await adresseDepuisPosition(lat, lng);
        setF((p) => ({ ...p, lat, lng, adresse:a?.rue || p.adresse, ville:a?.ville || p.ville, cp:a?.cp || p.cp }));
        setGeoEtat("");
      },
      () => setGeoEtat("Position refusée. Autorise la localisation, ou cherche l'adresse à la main."),
      { enableHighAccuracy:true, timeout:10000 }
    );
  };

  // ── Doublons ──
  // 1) même nom + même ville, en ignorant accents, ponctuation et « bar / le / chez »…
  const doublon = useMemo(() => {
    const n = nomNu(f.nom), v = nomNu(f.ville);
    if (!n || !v) return null;
    return bars.find((b) => memeNom(b.nom, f.nom) && nomNu(b.ville) === v) || null;
  }, [f.nom, f.ville, bars]);
  // 2) et surtout : les bars DÉJÀ enregistrés à moins de 300 m de la position choisie. C'est ce
  //    qui attrape « Le Central » vs « Café Central », que la comparaison de noms rate toujours.
  const voisins = useMemo(() => {
    if (f.lat == null || f.lng == null) return [];
    return bars
      .filter((b) => b.lat != null && b.lng != null)
      .map((b) => ({ b, d: distanceM(f.lat, f.lng, b.lat, b.lng) }))
      .filter((x) => x.d <= 300 && (!doublon || x.b.slug !== doublon.slug))
      .sort((a, b) => a.d - b.d).slice(0, 3);
  }, [f.lat, f.lng, bars, doublon]);

  const aPosition = f.lat != null && f.lng != null;
  const manquants = [!f.nom.trim() && "le nom du bar", !f.ville.trim() && "la ville"].filter(Boolean);
  const valid = manquants.length === 0 && !doublon;

  const choisirPhoto = (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const MAX = 900; let w = img.width, h = img.height;
        if (w > MAX) { h = Math.round(h * MAX / w); w = MAX; }
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        setPhoto(c.toDataURL("image/jpeg", 0.7));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const envoyer = async () => {
    if (sending) return;
    // Le bouton reste CLIQUABLE même quand il manque quelque chose : un bouton gris qui ne
    // réagit pas n'explique rien — c'est exactement ce qui a bloqué Thomas. On accepte le
    // geste, et on montre en rouge ce qu'il reste à remplir.
    if (!valid) { setMontrerErreurs(true); return; }
    setErr(""); setSending(true);
    const bar = await onSubmit(f);
    // La photo part APRÈS la création : le bar doit exister pour qu'on puisse l'y rattacher,
    // et une photo qui échoue ne doit jamais faire perdre l'ajout du bar.
    if (bar && photo) {
      try { await db.addPhoto({ bar_slug: bar.slug, pseudo:"Contributeur", data:photo, date:Date.now() }); }
      catch { /* tant pis pour la photo */ }
    }
    setSending(false);
    if (bar) { try { localStorage.removeItem(BROUILLON_BAR); } catch { /* ignore */ } setSent(bar); }
    else setErr("L'ajout a échoué (réseau ou bar en double). Réessaie — ta saisie est gardée.");
  };

  if (sent) return (
    <div style={{ maxWidth:600, margin:"80px auto", padding:"0 20px", textAlign:"center" }}>
      <ConfettiBurst data={confettiData}/>
      <div style={{ marginBottom:12, display:"flex", justifyContent:"center" }}><EmoIcon e="🎉" size={54}/></div>
      <h2 style={{ fontWeight:900, fontSize:24, marginBottom:8, color:C.accent }}>Bravo ! Tu as ajouté un bar</h2>
      <p style={{ color:C.muted, marginBottom:22 }}>{sent.nom} est maintenant dans la liste des bars.{photo ? " Ta photo sera visible après validation." : ""}</p>
      <div style={{ display:"flex", flexDirection:"column", gap:10, maxWidth:320, margin:"0 auto" }}>
        {setBarSlug && setPage && (
          <Btn onClick={() => { setBarSlug(sent.slug); setPage("bar"); }} style={{ padding:"13px 22px", fontSize:15 }}>Voir le bar →</Btn>
        )}
        <button onClick={() => { setSent(null); setF(vide); setPhoto(null); setRecherche(""); }}
          style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:11, padding:"12px 20px", color:C.text, fontSize:14, fontWeight:700, cursor:"pointer", touchAction:"manipulation" }}>
          ➕ En ajouter un autre
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ maxWidth:660, margin:"0 auto", padding:"28px 20px 40px" }}>
      <h1 style={{ fontWeight:800, fontSize:26, marginBottom:6 }}><EmoText s="➕ Proposer un bar" size={24} gap={8}/></h1>
      <p style={{ color:C.muted, fontSize:13.5, marginBottom:20 }}>Deux infos suffisent : où il est, et comment il s&apos;appelle.</p>

      {/* ── 1. OÙ ────────────────────────────────────────────────────────────── */}
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:16, padding:16, marginBottom:14 }}>
        <div style={{ fontSize:11.5, fontWeight:800, color:C.accent, letterSpacing:1, marginBottom:12 }}>1 · OÙ EST CE BAR ?</div>

        <button onClick={jeSuisDansLeBar} disabled={geoEtat === "en cours"}
          style={{ width:"100%", padding:"14px", borderRadius:13, border:`1px solid ${C.accent}`, cursor:"pointer",
            background:`linear-gradient(135deg,${C.accent}28,${C.accent}0c)`, color:C.accent, fontWeight:800, fontSize:15,
            display:"flex", alignItems:"center", justifyContent:"center", gap:9, touchAction:"manipulation" }}>
          <Navigation size={17}/>{geoEtat === "en cours" ? "Recherche de ta position…" : "Je suis dans le bar"}
        </button>
        {geoEtat && geoEtat !== "en cours" && <p style={{ color:C.yellow, fontSize:12.5, marginTop:8 }}>{geoEtat}</p>}

        <div style={{ display:"flex", alignItems:"center", gap:10, margin:"14px 0 12px" }}>
          <div style={{ flex:1, height:1, background:C.border }}/>
          <span style={{ color:C.muted, fontSize:11.5 }}>ou cherche l&apos;adresse</span>
          <div style={{ flex:1, height:1, background:C.border }}/>
        </div>

        <div style={{ position:"relative" }}>
          <Search size={15} color={C.muted} style={{ position:"absolute", left:13, top:"50%", transform:"translateY(-50%)", pointerEvents:"none" }}/>
          <input value={recherche} onChange={(e) => setRecherche(e.target.value)}
            placeholder="Ex : 12 rue de la Mairie, Bayonne"
            style={{ width:"100%", boxSizing:"border-box", background:"#0f0f0f", border:`1px solid ${C.border}`, borderRadius:11,
              padding:"11px 14px 11px 36px", color:C.text, fontSize:14, outline:"none", fontFamily:"inherit" }}/>
          {cherche && <span style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", color:C.muted, fontSize:11 }}>…</span>}
        </div>
        {suggestions.length > 0 && (
          <div style={{ marginTop:8, border:`1px solid ${C.border}`, borderRadius:11, overflow:"hidden" }}>
            {suggestions.map((a, i) => (
              <button key={i} onClick={() => choisirAdresse(a)}
                style={{ width:"100%", textAlign:"left", background:"#0f0f0f", border:"none", borderTop:i?`1px solid ${C.border}`:"none",
                  padding:"11px 13px", color:C.text, fontSize:13.5, cursor:"pointer", touchAction:"manipulation" }}>
                <MapPin size={12} color={C.accent} style={{ verticalAlign:"-1px", marginRight:6 }}/>{a.label}
                {a.approx && <span style={{ color:C.muted, fontSize:11.5 }}> — centre de la commune, à ajuster</span>}
              </button>
            ))}
          </div>
        )}

        {aPosition && (
          <div style={{ marginTop:12, background:"#0a1a0a", border:`1px solid ${C.green}44`, borderRadius:11, padding:"11px 13px", display:"flex", alignItems:"center", gap:9 }}>
            <Check size={15} color={C.green} style={{ flexShrink:0 }}/>
            <span style={{ fontSize:13, color:C.text }}>{[f.adresse, f.cp, f.ville].filter(Boolean).join(" · ") || "Position placée sur la carte"}</span>
          </div>
        )}
      </div>

      {/* ── 2. LE BAR ────────────────────────────────────────────────────────── */}
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:16, padding:16, marginBottom:14 }}>
        <div style={{ fontSize:11.5, fontWeight:800, color:C.accent, letterSpacing:1, marginBottom:12 }}>2 · LE BAR</div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:13 }}>
          <Field label="Nom *" value={f.nom} onChange={set("nom")} placeholder="Ex : Le Central" erreur={montrerErreurs && !f.nom.trim()}/>
          <Field label="Ville *" value={f.ville} onChange={set("ville")} placeholder="Ex : Bayonne" erreur={montrerErreurs && !f.ville.trim()}/>
        </div>

        {doublon && (
          <div style={{ marginTop:12, background:"#1a0f00", border:`1px solid ${C.yellow}44`, borderRadius:11, padding:13 }}>
            <p style={{ color:C.yellow, fontSize:13, margin:0 }}>
              <EmoIcon e="⚠️" size={13} style={{ verticalAlign:"-2px", marginRight:5 }}/>« {doublon.nom} » à {doublon.ville} est déjà référencé.
            </p>
          </div>
        )}
        {!doublon && voisins.length > 0 && (
          <div style={{ marginTop:12, background:"#1a0f00", border:`1px solid ${C.yellow}33`, borderRadius:11, padding:13 }}>
            <p style={{ color:C.yellow, fontSize:12.5, margin:"0 0 8px", fontWeight:700 }}>
              {voisins.length === 1 ? "Un bar est déjà enregistré tout près" : `${voisins.length} bars sont déjà enregistrés tout près`} — c&apos;est peut-être le même :
            </p>
            {voisins.map(({ b, d }) => (
              <button key={b.slug} onClick={() => { if (setBarSlug && setPage) { setBarSlug(b.slug); setPage("bar"); } }}
                style={{ display:"block", width:"100%", textAlign:"left", background:"none", border:"none", padding:"4px 0", color:C.text, fontSize:13, cursor:"pointer" }}>
                • {b.nom} <span style={{ color:C.muted }}>— à {d} m</span>
              </button>
            ))}
          </div>
        )}

        <div style={{ marginTop:14 }}>
          <label style={{ fontSize:13, fontWeight:500, color:C.muted, display:"block", marginBottom:7 }}>Type de cibles</label>
          <div style={{ display:"flex", gap:7, flexWrap:"wrap" }}>
            {TYPES.map((t) => <Chip key={t.v} actif={f.type === t.v} onClick={() => set("type")(t.v)}>{t.l}</Chip>)}
          </div>
        </div>

        <div style={{ marginTop:14 }}>
          <label style={{ fontSize:13, fontWeight:500, color:C.muted, display:"block", marginBottom:7 }}>Nombre de cibles</label>
          <div style={{ display:"flex", gap:7, flexWrap:"wrap" }}>
            {CHIPS_CIBLES.map((n) => <Chip key={n} actif={f.cibles === n} onClick={() => set("cibles")(n)}>{n}</Chip>)}
          </div>
        </div>

        <div style={{ marginTop:14 }}>
          <label style={{ fontSize:13, fontWeight:500, color:C.muted, display:"block", marginBottom:7 }}>Des tournois y sont organisés ?</label>
          <div style={{ display:"flex", gap:7, flexWrap:"wrap" }}>
            {CHIPS_TOURNOIS.map((t) => <Chip key={t.v} actif={f.tournois === t.v} onClick={() => set("tournois")(t.v)}>{t.l}</Chip>)}
          </div>
        </div>
      </div>

      {/* ── 3. EN PLUS (facultatif) ──────────────────────────────────────────── */}
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:16, padding:16, marginBottom:14 }}>
        <div style={{ fontSize:11.5, fontWeight:800, color:C.muted, letterSpacing:1, marginBottom:12 }}>3 · EN PLUS <span style={{ fontWeight:500 }}>(facultatif)</span></div>

        <input ref={photoRef} type="file" accept="image/*" capture="environment" onChange={choisirPhoto} style={{ display:"none" }}/>
        {photo ? (
          <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:13 }}>
            <img src={photo} alt="" style={{ width:64, height:64, borderRadius:11, objectFit:"cover" }}/>
            <div style={{ flex:1, fontSize:13, color:C.muted }}>Photo ajoutée</div>
            <button onClick={() => setPhoto(null)} style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", padding:6 }}><Trash2 size={15}/></button>
          </div>
        ) : (
          <button onClick={() => photoRef.current?.click()}
            style={{ width:"100%", padding:"12px", borderRadius:11, border:`1px dashed ${C.border}`, background:"none",
              color:C.muted, fontSize:13.5, fontWeight:600, cursor:"pointer", marginBottom:13,
              display:"flex", alignItems:"center", justifyContent:"center", gap:8, touchAction:"manipulation" }}>
            <Camera size={16}/>Photo du bar ou de la cible
          </button>
        )}

        <Field label="Commentaire" value={f.commentaire} onChange={set("commentaire")} placeholder="Ambiance, horaires, prix de la partie…" as="textarea"/>
      </div>

      {/* ── Carte ─────────────────────────────────────────────────────────────── */}
      <div style={{ marginBottom:14 }}>
        <MapPicker value={aPosition ? { lat:f.lat, lng:f.lng } : null}
          onChange={(c) => setF((p) => ({ ...p, lat:c ? c.lat : null, lng:c ? c.lng : null }))}
          address={f.adresse} ville={f.ville} cp={f.cp}/>
      </div>

      {err && <div style={{ background:"#1a0000", border:`1px solid ${C.red}44`, borderRadius:11, padding:12, marginBottom:12 }}><p style={{ color:C.red, fontSize:13, margin:0 }}>{err}</p></div>}

      <Btn onClick={envoyer} disabled={sending || !!doublon} style={{ padding:"14px 22px", fontSize:15.5 }}>
        {sending ? "Envoi…" : "Envoyer →"}
      </Btn>
      {/* Dire PRÉCISÉMENT ce qui manque, et le COMPTER. Le message fixe « Il manque le nom et
          la ville » s'affichait même quand la ville était remplie : on la voyait à l'écran et on
          cherchait en vain ce qui n'allait pas, sans comprendre pourquoi le bouton restait gris. */}
      {manquants.length > 0 && !doublon && (
        <p style={{ color: montrerErreurs ? C.red : C.muted, fontSize:12.5, textAlign:"center", marginTop:9, fontWeight: montrerErreurs ? 700 : 400 }}>
          {montrerErreurs
            ? `${manquants.length} champ${manquants.length > 1 ? "s" : ""} à remplir : ${manquants.join(" et ")}.`
            : `Il manque ${manquants.join(" et ")}.`}
        </p>
      )}
    </div>
  );
};

// ── PROPOSER UNE ASSOCIATION ──────────────────────────────────────────────────
// Même logique que « Proposer un bar » : d'abord OÙ, ensuite le club, et le reste en option.
// Les chiffres justifiaient la refonte : sur 245 clubs enregistrés, les jours d'entraînement et
// le lieu — les deux infos que cherche vraiment un joueur — n'étaient remplis que dans 4 % des
// cas, noyés au milieu de dix champs.
const BROUILLON_ASSO = "dp_proposer_asso";

const ProposerAsso = ({ onSubmit, associations = [], bars = [], setPage, setAssoSlug }) => {
  const vide = { nom:"", ville:"", zone:"", type:"electronique", jours:"", lieu:"", tel:"", contact:"",
                 contact_nom:"", description:"", bar:"", adresse:"", cp:"", lat:null, lng:null };
  const [f, setF] = useState(() => {
    try { const b = JSON.parse(localStorage.getItem(BROUILLON_ASSO) || "null"); return b && typeof b === "object" ? { ...vide, ...b } : vide; }
    catch { return vide; }
  });
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const [recherche, setRecherche] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [cherche, setCherche] = useState(false);
  const [geoEtat, setGeoEtat] = useState("");
  const [montrerErreurs, setMontrerErreurs] = useState(false);
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => { try { localStorage.setItem(BROUILLON_ASSO, JSON.stringify(f)); } catch { /* quota plein */ } }, [f]);

  useEffect(() => {
    const q = recherche.trim();
    if (q.length < 3) { setSuggestions([]); return undefined; }
    const ctrl = new AbortController();
    setCherche(true);
    const t = setTimeout(async () => { const r = await chercherAdresse(q, ctrl.signal); setSuggestions(r); setCherche(false); }, 350);
    return () => { clearTimeout(t); ctrl.abort(); setCherche(false); };
  }, [recherche]);

  const choisirAdresse = (a) => {
    setF((p) => ({ ...p, adresse:a.rue || p.adresse, ville:a.ville || p.ville, cp:a.cp || p.cp, lat:a.lat, lng:a.lng }));
    setRecherche(""); setSuggestions([]); setGeoEtat("");
  };

  const jeSuisAuClub = () => {
    if (!navigator.geolocation) { setGeoEtat("Ton téléphone ne donne pas la position."); return; }
    setGeoEtat("en cours");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude:lat, longitude:lng } = pos.coords;
        const a = await adresseDepuisPosition(lat, lng);
        setF((p) => ({ ...p, lat, lng, adresse:a?.rue || p.adresse, ville:a?.ville || p.ville, cp:a?.cp || p.cp }));
        setGeoEtat("");
      },
      () => setGeoEtat("Position refusée. Autorise la localisation, ou cherche l'adresse à la main."),
      { enableHighAccuracy:true, timeout:10000 }
    );
  };

  // Doublons : par le nom, puis par la proximité. Trois clubs portent DÉJÀ le même nom dans des
  // villes différentes (ACDC, Darts Devil, Royal Moderne des Yvelines) — on ne bloque donc
  // jamais sur le nom seul, on prévient.
  const doublon = useMemo(() => {
    const n = nomNu(f.nom), v = nomNu(f.ville);
    if (!n || !v) return null;
    return associations.find((a) => memeNom(a.nom, f.nom) && nomNu(a.ville) === v) || null;
  }, [f.nom, f.ville, associations]);
  const voisins = useMemo(() => {
    if (f.lat == null || f.lng == null) return [];
    return associations
      .filter((a) => a.lat != null && a.lng != null)
      .map((a) => ({ a, d: distanceM(f.lat, f.lng, a.lat, a.lng) }))
      .filter((x) => x.d <= 1000 && (!doublon || x.a.slug !== doublon.slug))   // 1 km : un club rayonne plus large qu'un bar
      .sort((x, y) => x.d - y.d).slice(0, 3);
  }, [f.lat, f.lng, associations, doublon]);

  const aPosition = f.lat != null && f.lng != null;
  const manquants = [!f.nom.trim() && "le nom du club", !f.ville.trim() && "la ville"].filter(Boolean);
  const valid = manquants.length === 0;

  const envoyer = async () => {
    if (sending) return;
    if (!valid) { setMontrerErreurs(true); return; }
    setErr(""); setSending(true);
    const ok = await onSubmit({ ...f, type_prop:"association" });
    setSending(false);
    if (ok === false) { setErr("L'envoi a échoué. Réessaie — ta saisie est gardée."); return; }
    try { localStorage.removeItem(BROUILLON_ASSO); } catch { /* ignore */ }
    setSent(true);
  };

  if (sent) return (
    <div style={{ maxWidth:600, margin:"80px auto", padding:"0 20px", textAlign:"center" }}>
      <ConfettiBurst data={confettiData}/>
      <div style={{ display:"flex", justifyContent:"center" }}><EmoIcon e="🎉" size={54}/></div>
      <h2 style={{ fontWeight:900, fontSize:24, marginTop:12, color:"#a78bfa" }}>Bravo ! Tu as ajouté une association</h2>
      {/* Le titre félicite, la ligne du dessous reste honnête : elle n'est pas encore publique. */}
      <p style={{ color:C.muted, marginTop:8, marginBottom:22 }}>{f.nom} sera visible après validation par un admin.</p>
      <button onClick={() => { setSent(false); setF(vide); setRecherche(""); setMontrerErreurs(false); }}
        style={{ background:"none", border:`1px solid ${C.border}`, borderRadius:11, padding:"12px 20px", color:C.text, fontSize:14, fontWeight:700, cursor:"pointer", touchAction:"manipulation" }}>
        ➕ En proposer une autre
      </button>
    </div>
  );

  return (
    <div style={{ maxWidth:660, margin:"0 auto", padding:"28px 20px 40px" }}>
      <h1 style={{ fontWeight:800, fontSize:26, marginBottom:6 }}><EmoText s="🫂 Proposer une association" size={24} gap={8}/></h1>
      <p style={{ color:C.muted, fontSize:13.5, marginBottom:8 }}>Deux infos suffisent : le nom du club et sa ville.</p>
      {/* Dit AVANT de remplir, pas seulement après l'envoi : un bar est publié tout de suite,
          une association attend un admin — autant le savoir en arrivant. */}
      <p style={{ color:C.muted, fontSize:12.5, marginBottom:20, display:"flex", alignItems:"center", gap:6 }}>
        <Info size={13} color={C.muted}/>Une association est vérifiée par un admin avant d&apos;apparaître.
      </p>

      {/* ── 1. OÙ ────────────────────────────────────────────────────────────── */}
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:16, padding:16, marginBottom:14 }}>
        <div style={{ fontSize:11.5, fontWeight:800, color:"#a78bfa", letterSpacing:1, marginBottom:12 }}>1 · OÙ SE TROUVE LE CLUB ?</div>

        <button onClick={jeSuisAuClub} disabled={geoEtat === "en cours"}
          style={{ width:"100%", padding:"14px", borderRadius:13, border:"1px solid #a78bfa", cursor:"pointer",
            background:"linear-gradient(135deg,#a78bfa28,#a78bfa0c)", color:"#a78bfa", fontWeight:800, fontSize:15,
            display:"flex", alignItems:"center", justifyContent:"center", gap:9, touchAction:"manipulation" }}>
          <Navigation size={17}/>{geoEtat === "en cours" ? "Recherche de ta position…" : "Je suis au club"}
        </button>
        {geoEtat && geoEtat !== "en cours" && <p style={{ color:C.yellow, fontSize:12.5, marginTop:8 }}>{geoEtat}</p>}

        <div style={{ display:"flex", alignItems:"center", gap:10, margin:"14px 0 12px" }}>
          <div style={{ flex:1, height:1, background:C.border }}/>
          <span style={{ color:C.muted, fontSize:11.5 }}>ou cherche l&apos;adresse</span>
          <div style={{ flex:1, height:1, background:C.border }}/>
        </div>

        <div style={{ position:"relative" }}>
          <Search size={15} color={C.muted} style={{ position:"absolute", left:13, top:"50%", transform:"translateY(-50%)", pointerEvents:"none" }}/>
          <input value={recherche} onChange={(e) => setRecherche(e.target.value)}
            placeholder="Ex : Salle des fêtes, Bayonne"
            style={{ width:"100%", boxSizing:"border-box", background:"#0f0f0f", border:`1px solid ${C.border}`, borderRadius:11,
              padding:"11px 14px 11px 36px", color:C.text, fontSize:14, outline:"none", fontFamily:"inherit" }}/>
          {cherche && <span style={{ position:"absolute", right:12, top:"50%", transform:"translateY(-50%)", color:C.muted, fontSize:11 }}>…</span>}
        </div>
        {suggestions.length > 0 && (
          <div style={{ marginTop:8, border:`1px solid ${C.border}`, borderRadius:11, overflow:"hidden" }}>
            {suggestions.map((a, i) => (
              <button key={i} onClick={() => choisirAdresse(a)}
                style={{ width:"100%", textAlign:"left", background:"#0f0f0f", border:"none", borderTop:i?`1px solid ${C.border}`:"none",
                  padding:"11px 13px", color:C.text, fontSize:13.5, cursor:"pointer", touchAction:"manipulation" }}>
                <MapPin size={12} color="#a78bfa" style={{ verticalAlign:"-1px", marginRight:6 }}/>{a.label}
                {a.approx && <span style={{ color:C.muted, fontSize:11.5 }}> — centre de la commune, à ajuster</span>}
              </button>
            ))}
          </div>
        )}

        {aPosition && (
          <div style={{ marginTop:12, background:"#0a1a0a", border:`1px solid ${C.green}44`, borderRadius:11, padding:"11px 13px", display:"flex", alignItems:"center", gap:9 }}>
            <Check size={15} color={C.green} style={{ flexShrink:0 }}/>
            <span style={{ fontSize:13, color:C.text }}>{[f.adresse, f.cp, f.ville].filter(Boolean).join(" · ") || "Position placée sur la carte"}</span>
          </div>
        )}
      </div>

      {/* ── 2. LE CLUB ───────────────────────────────────────────────────────── */}
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:16, padding:16, marginBottom:14 }}>
        <div style={{ fontSize:11.5, fontWeight:800, color:"#a78bfa", letterSpacing:1, marginBottom:12 }}>2 · LE CLUB</div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:13 }}>
          <Field label="Nom *" value={f.nom} onChange={set("nom")} placeholder="Ex : Les Darts du Coin" erreur={montrerErreurs && !f.nom.trim()}/>
          <Field label="Ville *" value={f.ville} onChange={set("ville")} placeholder="Ex : Bayonne" erreur={montrerErreurs && !f.ville.trim()}/>
        </div>

        {doublon && (
          <div style={{ marginTop:12, background:"#1a0f00", border:`1px solid ${C.yellow}44`, borderRadius:11, padding:13 }}>
            <p style={{ color:C.yellow, fontSize:13, margin:0 }}>
              <EmoIcon e="⚠️" size={13} style={{ verticalAlign:"-2px", marginRight:5 }}/>« {doublon.nom} » à {doublon.ville} est déjà référencé.
            </p>
          </div>
        )}
        {!doublon && voisins.length > 0 && (
          <div style={{ marginTop:12, background:"#1a0f00", border:`1px solid ${C.yellow}33`, borderRadius:11, padding:13 }}>
            <p style={{ color:C.yellow, fontSize:12.5, margin:"0 0 8px", fontWeight:700 }}>
              {voisins.length === 1 ? "Un club est déjà enregistré tout près" : `${voisins.length} clubs sont déjà enregistrés tout près`} — c&apos;est peut-être le même :
            </p>
            {voisins.map(({ a, d }) => (
              <button key={a.slug} onClick={() => { if (setAssoSlug && setPage) { setAssoSlug(a.slug); setPage("asso"); } }}
                style={{ display:"block", width:"100%", textAlign:"left", background:"none", border:"none", padding:"4px 0", color:C.text, fontSize:13, cursor:"pointer" }}>
                • {a.nom} <span style={{ color:C.muted }}>— à {d < 1000 ? d + " m" : (d/1000).toFixed(1) + " km"}</span>
              </button>
            ))}
          </div>
        )}

        <div style={{ marginTop:14 }}>
          <label style={{ fontSize:13, fontWeight:500, color:C.muted, display:"block", marginBottom:7 }}>Type de cibles</label>
          <div style={{ display:"flex", gap:7, flexWrap:"wrap" }}>
            {TYPES.slice(0,3).map((t) => <Chip key={t.v} actif={f.type === t.v} onClick={() => set("type")(t.v)} couleur="#a78bfa">{t.l}</Chip>)}
          </div>
        </div>

        {/* Jours et Lieu REMONTÉS ici : ce sont les deux infos que cherche un joueur, et elles
            étaient enterrées au milieu du formulaire (remplies dans 4 % des cas seulement). */}
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:13, marginTop:14 }}>
          <Field label="Jours d'entraînement" value={f.jours} onChange={set("jours")} placeholder="Ex : Vendredi 20h"/>
          <Field label="Où vous jouez" value={f.lieu} onChange={set("lieu")} placeholder="Ex : Bar des Sports"/>
        </div>
      </div>

      {/* ── 3. CONTACT ───────────────────────────────────────────────────────── */}
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:16, padding:16, marginBottom:14 }}>
        <div style={{ fontSize:11.5, fontWeight:800, color:C.muted, letterSpacing:1, marginBottom:12 }}>3 · CONTACT <span style={{ fontWeight:500 }}>(facultatif)</span></div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:13 }}>
          <Field label="Qui contacter" value={f.contact_nom} onChange={set("contact_nom")} placeholder="Ex : Jean, président"/>
          <Field label="Téléphone ou e-mail" value={f.contact} onChange={set("contact")} placeholder="Ex : 06 12 34 56 78"/>
        </div>
      </div>

      {/* ── 4. EN PLUS ───────────────────────────────────────────────────────── */}
      <div style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:16, padding:16, marginBottom:14 }}>
        <div style={{ fontSize:11.5, fontWeight:800, color:C.muted, letterSpacing:1, marginBottom:12 }}>4 · EN PLUS <span style={{ fontWeight:500 }}>(facultatif)</span></div>
        {bars.length > 0 && (
          <div style={{ marginBottom:13 }}>
            <Field label="Bar où le club joue" as="select" value={f.bar} onChange={set("bar")}
              options={[{ v:"", l:"— aucun / je ne sais pas —" }, ...bars.slice().sort((a,b)=>(a.nom||"").localeCompare(b.nom||"","fr")).map((b) => ({ v:b.nom, l:`${b.nom} — ${b.ville}` }))]}/>
          </div>
        )}
        <Field label="Description" value={f.description} onChange={set("description")} placeholder="Ambiance, niveau, comment nous rejoindre…" as="textarea"/>
      </div>

      {/* ── Carte ─────────────────────────────────────────────────────────────── */}
      <div style={{ marginBottom:14 }}>
        <MapPicker value={aPosition ? { lat:f.lat, lng:f.lng } : null}
          onChange={(c) => setF((p) => ({ ...p, lat:c ? c.lat : null, lng:c ? c.lng : null }))}
          address={f.adresse} ville={f.ville} cp={f.cp}
          quoi="le club" icone="users" couleur="#7c3aed"/>
      </div>

      {err && <div style={{ background:"#1a0000", border:`1px solid ${C.red}44`, borderRadius:11, padding:12, marginBottom:12 }}><p style={{ color:C.red, fontSize:13, margin:0 }}>{err}</p></div>}

      <Btn onClick={envoyer} disabled={sending} style={{ padding:"14px 22px", fontSize:15.5, background:"#7c3aed", color:"#fff", WebkitTextFillColor:"#fff" }}>
        {sending ? "Envoi…" : "Envoyer →"}
      </Btn>
      {manquants.length > 0 && (
        <p style={{ color: montrerErreurs ? C.red : C.muted, fontSize:12.5, textAlign:"center", marginTop:9, fontWeight: montrerErreurs ? 700 : 400 }}>
          {montrerErreurs
            ? `${manquants.length} champ${manquants.length > 1 ? "s" : ""} à remplir : ${manquants.join(" et ")}.`
            : `Il manque ${manquants.join(" et ")}.`}
        </p>
      )}
    </div>
  );
};

const ProposerTournoi = ({ onSubmit, joueur, onCreated }) => {
  const [f,setF]=useState({nom:"",ville:"",date:"",bar:"",association:"",type:"electronique",format:"individuel",niveau:"tous",prix:"",dotations:"",places:"",description:"",contact:"",lien:""});
  const [sent,setSent]=useState(false); const [loading,setLoading]=useState(false);
  const set=k=>v=>setF(p=>({...p,[k]:v})); const valid=f.nom.trim()&&f.ville.trim()&&f.date;

  const soumettre = async () => {
    if (!valid || loading) return;
    setLoading(true);
    if (joueur) {
      // Joueur connecté → enregistrement direct dans tournois
      const slug = slugify(f.nom+"-"+f.ville+"-"+f.date);
      const r = await db.addTournoi({ ...f, slug, createur_id: joueur.id, createur_pseudo: joueur.pseudo, source:"user", lat:null, lng:null });
      if (r?.[0] && onCreated) onCreated(r[0]);
    } else {
      // Non connecté → proposition admin
      await onSubmit({...f, type_prop:"tournoi"});
    }
    setLoading(false);
    setSent(true);
  };

  if (sent) return (
    <div style={{ maxWidth:600,margin:"80px auto",padding:"0 20px",textAlign:"center" }}>
      <div style={{ display:"flex",justifyContent:"center" }}><EmoIcon e="✅" size={50} color={C.green}/></div>
      <h2 style={{ fontWeight:700,marginTop:12 }}>{joueur?"Tournoi créé !":"Merci !"}</h2>
      <p style={{ color:C.muted,marginTop:8 }}>{joueur?"Votre tournoi est en ligne. Vous pouvez le modifier depuis sa page.":"Votre proposition est en attente de validation."}</p>
    </div>
  );

  return (
    <div style={{ maxWidth:660,margin:"0 auto",padding:"36px 20px" }}>
      <h1 style={{ fontWeight:800,fontSize:26,marginBottom:joueur?8:24 }}><EmoIcon e="🏅" size={24} style={{verticalAlign:"-2px",marginRight:8}}/>{joueur?"Créer un tournoi":"Proposer un tournoi"}</h1>
      {joueur && <p style={{ color:C.green,fontSize:13,marginBottom:20 }}><EmoIcon e="✅" size={13} color={C.green} style={{verticalAlign:"-2px",marginRight:5}}/>Connecté en tant que <strong>{joueur.pseudo}</strong> — le tournoi sera publié directement.</p>}
      <div style={{ display:"flex",flexDirection:"column",gap:13 }}>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:13 }}><Field label="Nom *" value={f.nom} onChange={set("nom")} placeholder="Open Bayonne 2025"/><Field label="Ville *" value={f.ville} onChange={set("ville")} placeholder="Ex : Bayonne"/></div>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:13 }}><Field label="Date *" value={f.date} onChange={set("date")} type="date" placeholder=""/><Field label="Bar organisateur" value={f.bar} onChange={set("bar")} placeholder="Ex : Le Central"/></div>
        <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:13 }}>
          <Field label="Type" as="select" value={f.type} onChange={set("type")} options={TYPES.slice(0,3)}/>
          <Field label="Format" as="select" value={f.format} onChange={set("format")} options={[{v:"individuel",l:"Individuel"},{v:"equipes",l:"Équipes"},{v:"mixte",l:"Mixte"}]}/>
          <Field label="Niveau" as="select" value={f.niveau} onChange={set("niveau")} options={[{v:"tous",l:"Tous niveaux"},{v:"intermediaire",l:"Intermédiaire"},{v:"competiteur",l:"Compétiteur"}]}/>
        </div>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:13 }}><Field label="Prix" value={f.prix} onChange={set("prix")} placeholder="5€"/><Field label="Places" value={f.places} onChange={set("places")} placeholder="32"/></div>
        <Field label="Description" value={f.description} onChange={set("description")} placeholder="Présentez votre tournoi…" as="textarea"/>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:13 }}><Field label="Contact" value={f.contact} onChange={set("contact")} placeholder="email ou tél"/><Field label="Lien" value={f.lien} onChange={set("lien")} placeholder="https://..."/></div>
        <Btn onClick={soumettre} disabled={!valid||loading} style={{ marginTop:4,padding:"13px 22px",fontSize:15,background:C.yellow,color:"#000" }}>
          {loading?"Création…":joueur?"🏅 Créer le tournoi →":"Envoyer →"}
        </Btn>
      </div>
    </div>
  );
};

// ── STATS PREVIEW (partagé onboarding + à propos) ────────────────────────────
const StatsPreviewBlock = ({ gradientIdSuffix="" }) => {
  const drixPts = [118,132,125,148,162,155,178,196,185,218,240,228,262];
  const svgW=280, svgH=76;
  const dMin=Math.min(...drixPts), dMax=Math.max(...drixPts);
  const toX=i=>(i/(drixPts.length-1))*svgW;
  const toY=v=>svgH-((v-dMin)/(dMax-dMin))*(svgH-16)-8;
  const lineD=drixPts.map((v,i)=>`${i===0?"M":"L"}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(" ");
  const areaD=`${lineD} L${svgW},${svgH} L0,${svgH} Z`;
  const lastX=toX(drixPts.length-1), lastY=toY(drixPts[drixPts.length-1]);

  const danger=78, gR=42, gCx=52, gCy=52;
  const gCirc=2*Math.PI*gR, gDash=gCirc*(danger/100), gColor="#ef4444";
  const areaId=`sp-area${gradientIdSuffix}`, glowId=`sp-glow${gradientIdSuffix}`;

  return (
    <div style={{ marginBottom:16, borderRadius:18, background:"linear-gradient(145deg,#0d0d1e,#080812)", border:"1px solid #a78bfa30", padding:"18px 16px", boxShadow:"0 0 40px #a78bfa0a" }}>
      <div style={{ fontWeight:800, fontSize:15, color:"#f1f5f9", marginBottom:3 }}><EmoText s="📊 Retrouve tes stats" size={15}/></div>
      <div style={{ color:"#4b5563", fontSize:12.5, marginBottom:16 }}>Ta progression DRIX, visible en temps réel</div>

      {/* Courbe DRIX */}
      <div style={{ background:"#07071a", borderRadius:14, padding:"12px 10px 6px", marginBottom:16, overflow:"hidden" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8, paddingLeft:2, paddingRight:2 }}>
          <span style={{ fontSize:11, color:"#4b5563", fontWeight:600 }}>DRIX</span>
          <span style={{ fontSize:11.5, fontWeight:800, color:"#a78bfa" }}>+144 pts cette saison</span>
        </div>
        <svg width="100%" viewBox={`0 0 ${svgW} ${svgH}`} preserveAspectRatio="none" style={{ display:"block", overflow:"visible" }}>
          <defs>
            <linearGradient id={areaId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.28"/>
              <stop offset="100%" stopColor="#a78bfa" stopOpacity="0"/>
            </linearGradient>
            <filter id={glowId}>
              <feGaussianBlur stdDeviation="2" result="blur"/>
              <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
          </defs>
          <path d={areaD} fill={`url(#${areaId})`}/>
          <path d={lineD} fill="none" stroke="#a78bfa" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" filter={`url(#${glowId})`}/>
          <circle cx={lastX} cy={lastY} r="5" fill="#a78bfa" stroke="#07071a" strokeWidth="2.5"/>
          <circle cx={lastX} cy={lastY} r="9" fill="none" stroke="#a78bfa" strokeOpacity="0.3" strokeWidth="1.5">
            <animate attributeName="r" values="6;12;6" dur="2s" repeatCount="indefinite"/>
            <animate attributeName="stroke-opacity" values="0.5;0;0.5" dur="2s" repeatCount="indefinite"/>
          </circle>
          <text x={lastX} y={lastY-13} textAnchor="middle" fill="#a78bfa" fontSize="11" fontWeight="800">262</text>
        </svg>
        <div style={{ display:"flex", justifyContent:"space-between", padding:"4px 2px 0", marginTop:2 }}>
          {["Jan","Mar","Mai","Juil","Sep","Nov","Jan"].map((m,i)=>(
            <span key={i} style={{ fontSize:9.5, color:"#2a2a3a" }}>{m}</span>
          ))}
        </div>
      </div>

      {/* Jauge dangerosité */}
      <div style={{ display:"flex", alignItems:"center", gap:14, background:"#07071a", borderRadius:14, padding:"14px" }}>
        <div style={{ flexShrink:0 }}>
          <svg width={gCx*2} height={gCy*2} viewBox={`0 0 ${gCx*2} ${gCy*2}`}>
            <circle cx={gCx} cy={gCy} r={gR} fill="none" stroke="#1a0a0a" strokeWidth="9"/>
            <circle cx={gCx} cy={gCy} r={gR} fill="none" stroke={gColor} strokeWidth="9" strokeLinecap="round"
              strokeDasharray={`${gDash.toFixed(1)} ${gCirc.toFixed(1)}`}
              transform={`rotate(-90 ${gCx} ${gCy})`}
              style={{ filter:`drop-shadow(0 0 8px ${gColor}99)` }}/>
            <text x={gCx} y={gCy-5} textAnchor="middle" dominantBaseline="middle" fill="#f1f5f9" fontSize="22" fontWeight="900" fontFamily="Inter,sans-serif">{danger}</text>
            <text x={gCx} y={gCy+14} textAnchor="middle" fill="#64748b" fontSize="9" fontWeight="600" fontFamily="Inter,sans-serif">/100</text>
          </svg>
        </div>
        <div style={{ flex:1 }}>
          <div style={{ fontWeight:900, fontSize:16, color:gColor, marginBottom:4, letterSpacing:.3 }}><EmoText s="⚡ Dangerosité" size={16}/></div>
          <div style={{ fontSize:12.5, color:"#94a3b8", lineHeight:1.65 }}>
            Un score calculé sur tes victoires, ton niveau DRIX et ta régularité. Plus tu joues, plus tu deviens <span style={{ color:gColor, fontWeight:700 }}>redoutable</span>.
          </div>
          <div style={{ marginTop:8, display:"flex", gap:6, flexWrap:"wrap" }}>
            {[["🟢","0–30","#22c55e"],["🟡","30–60","#eab308"],["🟠","60–80","#f97316"],["🔴","80+","#ef4444"]].map(([e,l,col],i)=>(
              <div key={i} style={{ fontSize:10, color:i===2?"#f97316":i===3?"#ef4444":"#4b5563", fontWeight:i>=2?700:400, display:"flex", alignItems:"center", gap:3 }}><EmoIcon e={e} size={9} color={col} fill={col}/>{l}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// ── À PROPOS & CONTACT ────────────────────────────────────────────────────────
const APropos = ({ bars, setPage }) => (
  <div style={{ maxWidth:680,margin:"0 auto",padding:"36px 20px 60px" }}>
    <h1 style={{ fontWeight:800,fontSize:26,marginBottom:8 }}>ℹ️ À propos de DartPoint</h1>
    <p style={{ color:C.muted,fontSize:14,marginBottom:28 }}>Tout ce qu'il faut savoir pour bien démarrer.</p>

    {/* ── Guide DartPoint (sections onboarding) ── */}
    {ONBOARDING_SECTIONS.slice(0,3).map((s,i)=>(
      <div key={i} style={{
        marginBottom:14, borderRadius:16,
        background: s.highlight
          ? `linear-gradient(135deg,${s.accent}14,#12120a)`
          : `linear-gradient(135deg,#111118,#0d0d14)`,
        border:`1px solid ${s.accent}${s.highlight?"44":"25"}`,
        padding:"18px 16px",
        boxShadow: s.highlight ? `0 0 28px ${s.accent}10` : "none",
      }}>
        <div style={{ display:"flex",alignItems:"center",gap:12,marginBottom:10 }}>
          <div style={{ width:44,height:44,borderRadius:13,background:`${s.accent}18`,border:`1px solid ${s.accent}33`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:21,flexShrink:0 }}>
            <EmoIcon e={s.emoji} size={22} color={s.accent}/>
          </div>
          <h2 style={{ fontWeight:800,fontSize:16,color:"#f1f5f9",margin:0,lineHeight:1.3 }}>{s.title}</h2>
        </div>
        <p style={{ color:"#94a3b8",fontSize:13.5,lineHeight:1.75,margin:0,marginBottom:s.sub?10:0 }}>{s.body}</p>
        {s.sub&&(
          <div style={{ marginTop:10,background:`${s.accent}12`,border:`1px solid ${s.accent}30`,borderRadius:10,padding:"8px 13px",fontSize:12.5,fontWeight:700,color:s.accent }}>
            {s.sub}
          </div>
        )}
      </div>
    ))}

    {/* ── Bloc visuel stats ── */}
    <StatsPreviewBlock gradientIdSuffix="-ap"/>

    {ONBOARDING_SECTIONS.slice(3).map((s,i)=>(
      <div key={i+3} style={{
        marginBottom:14, borderRadius:16,
        background: s.highlight
          ? `linear-gradient(135deg,${s.accent}14,#12120a)`
          : `linear-gradient(135deg,#111118,#0d0d14)`,
        border:`1px solid ${s.accent}${s.highlight?"44":"25"}`,
        padding:"18px 16px",
        boxShadow: s.highlight ? `0 0 28px ${s.accent}10` : "none",
      }}>
        <div style={{ display:"flex",alignItems:"center",gap:12,marginBottom:10 }}>
          <div style={{ width:44,height:44,borderRadius:13,background:`${s.accent}18`,border:`1px solid ${s.accent}33`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:21,flexShrink:0 }}>
            <EmoIcon e={s.emoji} size={22} color={s.accent}/>
          </div>
          <h2 style={{ fontWeight:800,fontSize:16,color:"#f1f5f9",margin:0,lineHeight:1.3 }}>{s.title}</h2>
        </div>
        <p style={{ color:"#94a3b8",fontSize:13.5,lineHeight:1.75,margin:0,marginBottom:s.sub?10:0 }}>{s.body}</p>
        {s.sub&&(
          <div style={{ marginTop:10,background:`${s.accent}12`,border:`1px solid ${s.accent}30`,borderRadius:10,padding:"8px 13px",fontSize:12.5,fontWeight:700,color:s.accent }}>
            {s.sub}
          </div>
        )}
      </div>
    ))}

    {/* ── Bloc infos + CTA ── */}
    <div style={{ background:"linear-gradient(135deg,#1a0800,#111)",border:`1px solid ${C.accent}44`,borderRadius:14,padding:22,textAlign:"center",marginTop:8 }}>
      <p style={{ fontWeight:700,fontSize:15,marginBottom:16,color:C.text }}>{bars.length} bars référencés · {bars.filter(b=>b.verifie).length} vérifiés</p>
      <div style={{ display:"flex",gap:10,justifyContent:"center",flexWrap:"wrap" }}>
        <Btn onClick={()=>setPage("proposer")} style={{ fontSize:13 }}>Proposer un bar</Btn>
        <Btn onClick={()=>setPage("contact")} variant="ghost" style={{ fontSize:13 }}>Nous contacter</Btn>
      </div>
    </div>
  </div>
);

const MentionsLegales = () => (
  <div style={{ maxWidth:760, margin:"0 auto", padding:"36px 20px" }}>
    <h1 style={{ fontWeight:800, fontSize:28, marginBottom:32 }}><EmoText s="⚖️ Mentions légales" size={26} gap={9}/></h1>
    {[
      ["🏢 Éditeur du site", `Le site DartPoint (dart-point.vercel.app) est édité par :\n\nThomas Siméon\n32 Eskolako Bidea\n64480 Larressore\nFrance\nContact : t.simeon64(at)gmail.com`],
      ["🎯 Propriété intellectuelle", `L'ensemble du contenu de ce site (textes, structure, logo, code, données) est la propriété exclusive de Thomas Siméon et est protégé par les lois françaises et internationales relatives à la propriété intellectuelle.\n\nToute reproduction, représentation, modification ou exploitation, totale ou partielle, sans autorisation écrite préalable de Thomas Siméon est strictement interdite.`],
      ["⚠️ Responsabilité", `Les informations publiées sur DartPoint (adresses, horaires, équipements des bars) sont fournies à titre indicatif et peuvent ne pas être exhaustives ou à jour.\n\nThomas Siméon ne saurait être tenu responsable des erreurs, omissions ou indisponibilités des informations, ni des dommages directs ou indirects résultant de l'utilisation du site.`],
      ["👥 Contenu communautaire", `Les photos et avis publiés par les utilisateurs restent leur propriété. En les soumettant sur DartPoint, ils accordent à Thomas Siméon une licence d'utilisation non exclusive pour les afficher sur le site.\n\nTout contenu illicite, diffamatoire ou portant atteinte aux droits de tiers peut être signalé à t.simeon64(at)gmail.com et sera supprimé dans les meilleurs délais.`],
      ["🔒 Données personnelles", `DartPoint collecte uniquement les données nécessaires au fonctionnement du service (pseudo, mot de passe chiffré).\n\nConformément au RGPD, vous disposez d'un droit d'accès, de rectification et de suppression de vos données. Contactez : t.simeon64(at)gmail.com`],
      ["🌐 Hébergement", `Ce site est hébergé par :\nVercel Inc.\n440 N Barranca Ave #4133\nCovina, CA 91723\nÉtats-Unis\nhttps://vercel.com`],
    ].map(([titre, texte]) => (
      <div key={titre} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, padding:22, marginBottom:14 }}>
        <h2 style={{ fontWeight:700, fontSize:17, marginBottom:12 }}><EmoText s={titre} size={16} gap={8}/></h2>
        <p style={{ color:C.muted, lineHeight:1.8, fontSize:14, whiteSpace:"pre-line" }}>{texte}</p>
      </div>
    ))}
    <p style={{ color:C.muted, fontSize:12, textAlign:"center", marginTop:20 }}>Dernière mise à jour : avril 2026</p>
  </div>
);

const Contact = () => {
  const [f,setF]=useState({nom:"",email:"",sujet:"",message:""});
  const [sent,setSent]=useState(false);
  const [sending,setSending]=useState(false);
  const [err,setErr]=useState("");
  const set=k=>v=>setF(p=>({...p,[k]:v}));

  const send = async () => {
    if(!f.email||!f.message){setErr("Remplis au moins l'email et le message.");return;}
    setSending(true); setErr("");
    try {
      await db.addProposition({
        nom: f.nom||"Anonyme",
        ville: f.email,
        slug: `contact-${Date.now()}`,
        statut: "non_lu",
        date: Date.now(),
        commentaire: f.sujet ? `[${f.sujet}]\n${f.message}` : f.message,
        type_prop: "contact",
      });
      setSent(true);
    } catch(e) {
      console.error("Contact send error:", e);
      setErr("Erreur : " + (e?.message || "envoi impossible") + ". Réessaie plus tard.");
    } finally { setSending(false); }
  };

  if(sent) return (
    <div style={{ maxWidth:580,margin:"80px auto",padding:"0 20px",textAlign:"center" }}>
      <div style={{ marginBottom:16,display:"flex",justifyContent:"center" }}><EmoIcon e="✉️" size={60} color={C.accent}/></div>
      <h2 style={{ fontWeight:800,fontSize:22,marginBottom:10 }}>Message envoyé !</h2>
      <p style={{ color:"#94a3b8",fontSize:15 }}>On te répondra dès que possible à <strong>{f.email}</strong>.</p>
    </div>
  );

  return (
    <div style={{ maxWidth:580,margin:"0 auto",padding:"36px 20px" }}>
      <h1 style={{ fontWeight:800,fontSize:26,marginBottom:24 }}><EmoText s="✉️ Contact" size={24} gap={8}/></h1>
      <div style={{ display:"flex",flexDirection:"column",gap:13 }}>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:13 }}>
          <Field label="Nom" value={f.nom} onChange={set("nom")} placeholder="Jean Dupont"/>
          <Field label="Email *" value={f.email} onChange={set("email")} placeholder="vous@email.com" type="email"/>
        </div>
        <Field label="Sujet" value={f.sujet} onChange={set("sujet")} placeholder="Partenariat, correction…"/>
        <Field label="Message *" value={f.message} onChange={set("message")} placeholder="Votre message…" as="textarea"/>
        {err && <p style={{ color:"#ef4444",fontSize:13,margin:0 }}>{err}</p>}
        <Btn onClick={send} style={{ padding:"13px 22px",fontSize:15 }} disabled={sending}>
          {sending ? "Envoi…" : "Envoyer →"}
        </Btn>
      </div>
    </div>
  );
};

// ── ADMIN ─────────────────────────────────────────────────────────────────────
const AdminLogin = ({ onLogin }) => {
  const [pw,setPw]=useState(""); const [err,setErr]=useState(false);
  const [checking,setChecking]=useState(false);
  const tryLogin = async () => {
    if (!pw || checking) return;
    setChecking(true); setErr(false);
    const ok = await verifyAdminPassword(pw);
    if (ok) { try { sessionStorage.setItem("dp_admin_pw", pw); } catch (e) { /* ignore */ } onLogin(); } else setErr(true);
    setChecking(false);
  };
  return (
    <div style={{ maxWidth:380,margin:"80px auto",padding:"0 20px" }}>
      <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:14,padding:28,textAlign:"center" }}>
        <div style={{ marginBottom:12,display:"flex",justifyContent:"center" }}><EmoIcon e="🔐" size={38} color={C.muted}/></div>
        <h2 style={{ fontWeight:700,fontSize:19,marginBottom:18 }}>Administration</h2>
        <input type="password" value={pw} onChange={e=>setPw(e.target.value)} placeholder="Mot de passe" disabled={checking}
          onKeyDown={e=>e.key==="Enter"&&tryLogin()}
          style={{ width:"100%",background:"#111",border:`1px solid ${err?C.red:C.border}`,borderRadius:8,padding:"11px 14px",color:C.text,fontSize:14,marginBottom:10,opacity:checking?.6:1 }}/>
        {err&&<p style={{ color:C.red,fontSize:12,marginBottom:10 }}>Mot de passe incorrect</p>}
        <Btn onClick={tryLogin} disabled={checking||!pw} style={{ width:"100%",padding:"11px" }}>{checking?"Vérification…":"Accéder →"}</Btn>
      </div>
    </div>
  );
};

// ── ADMIN COCKPIT ─────────────────────────────────────────────────────────────

// Couleurs priorité
const PRIO = {
  urgent:    { bg:"#ef444418", border:"#ef4444", text:"#ef4444", label:"🔴 Urgent" },
  important: { bg:"#f59e0b18", border:"#f59e0b", text:"#f59e0b", label:"🟠 Important" },
  normal:    { bg:"#22c55e18", border:"#22c55e", text:"#22c55e", label:"🟢 Normal" },
};

const AdminKpiCard = ({ icon, label, count, prio="normal", onClick }) => {
  const p = PRIO[prio];
  return (
    <div onClick={onClick} style={{ background:`linear-gradient(135deg,${p.bg},#1a1a1a)`, border:`1px solid ${p.border}44`, borderRadius:14, padding:"18px 20px", cursor:onClick?"pointer":"default", transition:"transform .15s, box-shadow .15s", display:"flex", flexDirection:"column", gap:6, minWidth:140 }}
      onMouseEnter={e=>{ if(onClick){e.currentTarget.style.transform="translateY(-2px)"; e.currentTarget.style.boxShadow=`0 8px 24px ${p.border}22`;}}}
      onMouseLeave={e=>{ e.currentTarget.style.transform=""; e.currentTarget.style.boxShadow=""; }}>
      <div style={{ display:"flex" }}><EmoIcon e={icon} size={22}/></div>
      <div style={{ fontSize:28, fontWeight:900, color:p.text, lineHeight:1 }}>{count ?? "—"}</div>
      <div style={{ fontSize:11, color:C.muted, fontWeight:600, letterSpacing:.5 }}>{label}</div>
      {prio !== "normal" && <div style={{ fontSize:10, color:p.text, marginTop:2 }}>{p.label}</div>}
    </div>
  );
};

const AdminJoueurs = ({ addLog }) => {
  const [recherche, setRecherche] = useState("");
  const [tous, setTous]           = useState([]);       // liste complète chargée
  const [loading, setLoading]     = useState(true);
  const [drixVal, setDrixVal]     = useState({});       // { [id]: string }
  const [setDrix, setSetDrix]     = useState({});       // { [id]: string } valeur absolue
  const [saving, setSaving]       = useState({});
  const [msg, setMsg]             = useState({});
  const [expanded, setExpanded]   = useState({});

  const [fiche, setFiche] = useState({}); // { [id]: { stats, duels, presences, mouvements } }
  const [ficheLoading, setFicheLoading] = useState({});
  const [tri, setTri] = useState("drix");   // drix | pseudo | recent | ancien

  // Chargement initial — tous les joueurs
  useEffect(()=>{
    sbAdmin("select", "joueurs", { select: "id,pseudo,nom,prenom,email,ville,drix,date_inscription,photo,bar_slug,asso_slug", order: "drix.desc", limit: 500 })
      .then(r=>{ setTous(r||[]); setLoading(false); })
      .catch(()=>setLoading(false));
  },[]);

  // Charger la fiche détaillée d'un joueur à l'ouverture
  const chargerFiche = async (j) => {
    if (fiche[j.id] || ficheLoading[j.id]) return;
    setFicheLoading(f=>({...f,[j.id]:true}));
    const [stats, duels, presences, mouvements] = await Promise.all([
      // pas de colonne « moyenne » dans stats_joueurs : la lecture échouait et le bloc restait vide
      sb(`stats_joueurs?joueur_id=eq.${j.id}&select=victoires,defaites,parties&order=id.asc&limit=1`).catch(()=>[]),
      sb(`duels?or=(challenger_id.eq.${j.id},defie_id.eq.${j.id})&statut=eq.termine&select=id,date&order=date.desc&limit=1`).catch(()=>[]),
      sb(`presences?joueur_id=eq.${j.id}&select=date_jour&limit=1000`).catch(()=>[]),
      sb(`drix_mouvements?joueur_id=eq.${j.id}&select=variation,date&order=date.desc&limit=5&or=(resultat.is.null,resultat.neq.saison)`).catch(()=>[]),
    ]);
    setFiche(f=>({...f,[j.id]:{ stats:stats?.[0]||null, lastDuel:duels?.[0]||null, nbPresences:(presences||[]).length, mouvements:mouvements||[] }}));
    setFicheLoading(f=>({...f,[j.id]:false}));
  };

  // Filtre local — pseudo, mais aussi nom, prenom et ville : en tant qu'admin on cherche
  // souvent quelqu'un dont on connait le vrai nom sans se rappeler son pseudo.
  // On compare sans accents ni majuscules, sinon « Simeon » ne trouvait pas « Siméon ».
  const joueurs = useMemo(() => {
    const sansAccent = (v) => (v || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const q = sansAccent(recherche.trim());
    const liste = q
      ? tous.filter(j => [j.pseudo, j.nom, j.prenom, j.ville].some(v => sansAccent(v).includes(q)))
      : [...tous];
    const d = (j) => Number(j.date_inscription) || 0;
    if (tri === "pseudo") liste.sort((a, b) => (a.pseudo || "").localeCompare(b.pseudo || "", "fr", { sensitivity:"base" }));
    else if (tri === "recent") liste.sort((a, b) => d(b) - d(a));
    else if (tri === "ancien") liste.sort((a, b) => d(a) - d(b));
    else liste.sort((a, b) => (b.drix || 0) - (a.drix || 0));
    return liste;
  }, [tous, recherche, tri]);

  const setField = (id, field, val) => setTous(x=>x.map(j=>j.id===id?{...j,[field]:val}:j));

  const appliquerDrix = async (j, delta) => {
    if (!delta || isNaN(delta)) return;
    setSaving(s=>({...s,[j.id]:true}));
    const newDrix = Math.max(0,(j.drix||1000)+Number(delta));
    await Promise.all([
      sb(`joueurs?id=eq.${j.id}`,{method:"PATCH",body:JSON.stringify({drix:newDrix}),prefer:"return=minimal"}),
      sb("drix_mouvements",{method:"POST",body:JSON.stringify({
        joueur_id:j.id, joueur_pseudo:j.pseudo, adversaire_pseudo:"Admin",
        variation:Number(delta), drix_avant:j.drix||1000, drix_apres:newDrix,
        resultat:Number(delta)>0?"victoire":"defaite", date:Date.now(),
      })}),
    ]).catch(()=>{});
    setField(j.id,"drix",newDrix);
    setMsg(m=>({...m,[j.id]:`✅ ${j.drix||1000} → ${newDrix} DRIX`}));
    setDrixVal(d=>({...d,[j.id]:""}));
    addLog?.(`DRIX ${Number(delta)>0?"+":""}${delta}`, j.pseudo, Number(delta)>0?"success":"warning");
    setTimeout(()=>setMsg(m=>({...m,[j.id]:""})),4000);
    setSaving(s=>({...s,[j.id]:false}));
  };

  const fixerDrix = async (j, valeur) => {
    const v = parseInt(valeur);
    if (isNaN(v)||v<0) return;
    const delta = v-(j.drix||1000);
    await appliquerDrix(j, delta);
    setSetDrix(d=>({...d,[j.id]:""}));
  };

  // (nettoyerJoueur retiré : le nettoyage des tables liées est désormais fait côté serveur
  //  par admin-ops — ops supprimeJoueur / banJoueur, clé service-role.)

  const supprimerCompte = async (j) => {
    if (!(await confirmer(`⚠️ Supprimer définitivement ${j.pseudo} ?\n\nCela supprimera aussi :\n• Ses liens d'amitié\n• Son historique DRIX\n• Ses présences\n\nCette action est irréversible.\n\n⚠️ Préférable : utiliser "Anonymiser (RGPD)" pour conserver l'intégrité des stats des autres joueurs.`, { danger:true }))) return;
    setSaving(s=>({...s,[j.id]:true}));
    try {
      // Suppression complète côté serveur (service-role) : tables liées + joueur.
      await sbAdmin("supprimeJoueur", "joueurs", { id: j.id });
      // Retirer de l'UI
      setTous(x=>x.filter(p=>p.id!==j.id));
      addLog?.("Compte supprimé", j.pseudo, "danger");
      setMsg(m=>({...m,[j.id]:"✅ Compte et données associées supprimés."}));
    } catch(e) {
      await alerter(`❌ Erreur lors de la suppression de ${j.pseudo} :\n${e.message}`);
      setSaving(s=>({...s,[j.id]:false}));
    }
  };

  // ── ANONYMISATION RGPD ──────────────────────────────────────────────────────
  // Conforme article 17 RGPD. Garde l'historique des matchs intact pour ne pas
  // fausser les stats des autres joueurs.
  const anonymiserCompte = async (j) => {
    if (!(await confirmer(`🕵️ Anonymiser le compte de ${j.pseudo} (RGPD) ?\n\n• Le pseudo devient "Joueur supprimé #${j.id}"\n• Email, nom, prénom, photo, ville → effacés\n• Amis, messages, présences → supprimés\n• Historique des matchs et DRIX → CONSERVÉS (intégrité des stats des autres joueurs)\n\nLe joueur ne pourra plus se connecter.`, { danger:true, ok:"Anonymiser" }))) return;
    setSaving(s=>({...s,[j.id]:true}));
    try {
      // Anonymisation complète côté serveur (service-role) : password_hash sentinelle (NOT
      // NULL) + effacement amis/messages/présences. Voir Edge Function admin-ops (op anonymiseJoueur).
      await sbAdmin("anonymiseJoueur", "joueurs", { id: j.id });
      // Retire de l'UI
      setTous(x=>x.filter(p=>p.id!==j.id));
      addLog?.("Compte anonymisé (RGPD)", j.pseudo, "warning");
      setMsg(m=>({...m,[j.id]:"✅ Compte anonymisé. Stats des autres joueurs préservées."}));
    } catch(e) {
      await alerter(`❌ Erreur lors de l'anonymisation de ${j.pseudo} :\n${e.message}`);
      setSaving(s=>({...s,[j.id]:false}));
    }
  };

  const banirJoueur = async (j) => {
    if (!(await confirmer(`🚫 BANNIR ${j.pseudo} ?\n\nCela va :\n• Remettre ses DRIX à 0\n• Supprimer son compte et toutes ses données\n\nIrréversible.`, { danger:true, ok:"Bannir" }))) return;
    setSaving(s=>({...s,[j.id]:true}));
    try {
      // Ban complet côté serveur (service-role) : DRIX à 0 + log + nettoyage + suppression.
      await sbAdmin("banJoueur", "joueurs", { id: j.id }, { pseudo: j.pseudo, drix: j.drix||1000 });
      // Retirer de l'UI
      setTous(x=>x.filter(p=>p.id!==j.id));
      addLog?.("Joueur banni", j.pseudo, "danger");
    } catch(e) {
      await alerter(`❌ Erreur ban ${j.pseudo} :\n${e.message}`);
      setSaving(s=>({...s,[j.id]:false}));
    }
  };

  const resetDrix = async (j) => {
    if (!(await confirmer(`🔄 Remettre les DRIX de ${j.pseudo} à 1000 ?`, { danger:true, ok:"Réinitialiser" }))) return;
    await appliquerDrix(j, 1000-(j.drix||1000));
    addLog?.("DRIX réinitialisé", j.pseudo, "warning");
  };

  return (
    <div>
      {/* Barre de recherche */}
      <div style={{display:"flex",gap:10,marginBottom:16,alignItems:"center"}}>
        <input
          value={recherche}
          onChange={e=>setRecherche(e.target.value)}
          placeholder="🔍 Pseudo, nom, prénom ou ville…"
          style={{flex:1,background:"#111",border:`1px solid ${C.border}`,borderRadius:10,padding:"10px 14px",color:C.text,fontSize:14}}
        />
        {recherche&&<button onClick={()=>setRecherche("")} style={{background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:18}}><X size={18}/></button>}
        <div style={{color:C.muted,fontSize:12,whiteSpace:"nowrap"}}>{joueurs.length} joueur{joueurs.length!==1?"s":""}</div>
      </div>

      {/* Tri — la liste arrivait toujours par DRIX decroissant, sans moyen de la reordonner. */}
      <div style={{display:"flex",gap:6,flexWrap:"wrap",alignItems:"center",marginBottom:16}}>
        <span style={{color:C.muted,fontSize:12,marginRight:2}}>Trier par</span>
        {[["drix","DRIX"],["pseudo","Nom (A→Z)"],["recent","Inscription · récents"],["ancien","Inscription · anciens"]].map(([k,l])=>(
          <button key={k} onClick={()=>setTri(k)} style={{
            background: tri===k ? `${C.accent}33` : "#1a1a1a",
            border: `1px solid ${tri===k?C.accent:C.border}`,
            color: tri===k ? C.accent : C.muted,
            borderRadius:10, padding:"7px 12px", cursor:"pointer",
            fontWeight: tri===k?700:500, fontSize:12, touchAction:"manipulation",
          }}>{l}</button>
        ))}
      </div>

      {loading && <Spinner/>}

      {!loading && joueurs.length === 0 && (
        <div style={{textAlign:"center",padding:50,color:C.muted}}>
          {recherche ? `Aucun joueur correspondant à "${recherche}"` : "Aucun joueur inscrit."}
        </div>
      )}

      {joueurs.map(j=>{
        const isOpen = !!expanded[j.id];
        return (
          <div key={j.id} style={{background:C.card,border:`1px solid ${isOpen?C.accent:C.border}`,borderRadius:14,marginBottom:10,overflow:"hidden",transition:"border-color .2s"}}>
            {/* Header carte — cliquable pour ouvrir */}
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"14px 18px",cursor:"pointer"}}
              onClick={()=>{ setExpanded(x=>({...x,[j.id]:!x[j.id]})); if(!expanded[j.id]) chargerFiche(j); }}>
              <div style={{display:"flex",alignItems:"center",gap:12}}>
                {j.photo
                  ? <img src={j.photo} style={{width:42,height:42,borderRadius:"50%",objectFit:"cover",border:`2px solid ${C.accent}`}} alt=""/>
                  : <div style={{width:42,height:42,borderRadius:"50%",background:`${C.accent}22`,border:`1px solid ${C.accent}44`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20,fontWeight:700}}>{(j.pseudo||"?")[0].toUpperCase()}</div>}
                <div>
                  <div style={{fontWeight:800,fontSize:15}}>{j.pseudo}</div>
                  <div style={{fontSize:11,color:C.muted,marginTop:2}}>
                    {j.date_inscription ? `Inscrit le ${new Date(j.date_inscription).toLocaleDateString("fr-FR")}` : "—"}
                    {j.bar_slug && <span style={{marginLeft:8,display:"inline-flex",alignItems:"center",gap:3}}><EmoIcon e="🍺" size={11}/>{j.bar_slug}</span>}
                  </div>
                </div>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:16}}>
                <div style={{textAlign:"right"}}>
                  <div style={{fontSize:20,fontWeight:900,color:C.accent}}>{j.drix??1000}</div>
                  <div style={{fontSize:10,color:C.muted,letterSpacing:1}}>DRIX</div>
                </div>
                <EmoIcon e="▼" size={15} color={C.muted} style={{transform:isOpen?"rotate(180deg)":"",transition:"transform .2s"}}/>
              </div>
            </div>

            {/* Panel de gestion */}
            {isOpen && (
              <div style={{borderTop:`1px solid ${C.border}`,padding:"18px 18px",display:"flex",flexDirection:"column",gap:18}}>

                {/* ── FICHE CLIENT ── */}
                <div style={{background:"#0a0f1a",border:`1px solid ${C.blue}22`,borderRadius:12,padding:16}}>
                  <div style={{fontSize:12,color:C.blue,fontWeight:700,letterSpacing:.5,marginBottom:12}}><EmoText s="👤 FICHE CLIENT" size={12} gap={5}/></div>
                  {ficheLoading[j.id] ? (
                    <div style={{color:C.muted,fontSize:13}}>Chargement...</div>
                  ) : (
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
                      {/* Identité */}
                      <div style={{gridColumn:"1/-1",display:"flex",alignItems:"center",gap:14,marginBottom:4}}>
                        {j.photo
                          ? <img src={j.photo} style={{width:56,height:56,borderRadius:"50%",objectFit:"cover",border:`2px solid ${C.blue}`}} alt=""/>
                          : <div style={{width:56,height:56,borderRadius:"50%",background:`${C.blue}22`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:24}}>{(j.pseudo||"?")[0].toUpperCase()}</div>}
                        <div>
                          <div style={{fontWeight:900,fontSize:17,color:C.text}}>{j.prenom||"—"} {j.nom||""}</div>
                          <div style={{fontSize:13,color:C.accent,fontWeight:700}}>@{j.pseudo}</div>
                        </div>
                      </div>
                      {/* Email */}
                      <div style={{background:"#ffffff08",borderRadius:8,padding:"8px 12px"}}>
                        <div style={{fontSize:10,color:C.muted,marginBottom:2}}><EmoText s="✉️ EMAIL" size={10} gap={4}/></div>
                        <div style={{fontSize:13,color:C.text,wordBreak:"break-all"}}>{j.email||"—"}</div>
                      </div>
                      {/* Ville */}
                      <div style={{background:"#ffffff08",borderRadius:8,padding:"8px 12px"}}>
                        <div style={{fontSize:10,color:C.muted,marginBottom:2}}><EmoText s="📍 VILLE" size={10} gap={4}/></div>
                        <div style={{fontSize:13,color:C.text}}>{j.ville||"—"}</div>
                      </div>
                      {/* Inscription */}
                      <div style={{background:"#ffffff08",borderRadius:8,padding:"8px 12px"}}>
                        <div style={{fontSize:10,color:C.muted,marginBottom:2}}><EmoText s="📅 INSCRIPTION" size={10} gap={4}/></div>
                        <div style={{fontSize:13,color:C.text}}>{j.date_inscription?new Date(j.date_inscription).toLocaleDateString("fr-FR","long"):"—"}</div>
                      </div>
                      {/* Bar */}
                      <div style={{background:"#ffffff08",borderRadius:8,padding:"8px 12px"}}>
                        <div style={{fontSize:10,color:C.muted,marginBottom:2}}><EmoText s="🍺 BAR" size={10} gap={4}/></div>
                        <div style={{fontSize:13,color:C.text}}>{j.bar_slug||"—"}</div>
                      </div>
                      {/* Connexions */}
                      <div style={{background:"#ffffff08",borderRadius:8,padding:"8px 12px"}}>
                        <div style={{fontSize:10,color:C.muted,marginBottom:2}}><EmoText s="🔌 CONNEXIONS (jours)" size={10} gap={4}/></div>
                        <div style={{fontSize:20,fontWeight:900,color:C.blue}}>{fiche[j.id]?.nbPresences??"—"}</div>
                      </div>
                      {/* Dernière activité */}
                      <div style={{background:"#ffffff08",borderRadius:8,padding:"8px 12px"}}>
                        <div style={{fontSize:10,color:C.muted,marginBottom:2}}><EmoText s="⏱ DERNIÈRE PARTIE" size={10} gap={4}/></div>
                        <div style={{fontSize:13,color:C.text}}>{fiche[j.id]?.lastDuel ? new Date(fiche[j.id].lastDuel.date).toLocaleDateString("fr-FR") : "—"}</div>
                      </div>
                      {/* Stats */}
                      {fiche[j.id]?.stats && (
                        <div style={{gridColumn:"1/-1",background:"#ffffff08",borderRadius:8,padding:"8px 12px",display:"flex",gap:20}}>
                          <div><div style={{fontSize:10,color:C.muted}}><EmoText s="🏆 VICTOIRES" size={10} gap={4}/></div><div style={{fontSize:18,fontWeight:900,color:C.green}}>{fiche[j.id].stats.victoires??0}</div></div>
                          <div><div style={{fontSize:10,color:C.muted}}><EmoText s="💀 DÉFAITES" size={10} gap={4}/></div><div style={{fontSize:18,fontWeight:900,color:C.red}}>{fiche[j.id].stats.defaites??0}</div></div>
                          <div><div style={{fontSize:10,color:C.muted}}><EmoText s="🎯 PARTIES" size={10} gap={4}/></div><div style={{fontSize:18,fontWeight:900,color:C.text}}>{fiche[j.id].stats.parties??0}</div></div>
                          <div><div style={{fontSize:10,color:C.muted}}><EmoText s="📊 WR" size={10} gap={4}/></div><div style={{fontSize:18,fontWeight:900,color:C.yellow}}>{fiche[j.id].stats.parties>0?Math.round((fiche[j.id].stats.victoires/fiche[j.id].stats.parties)*100):0}%</div></div>
                        </div>
                      )}
                      {/* Derniers mouvements DRIX */}
                      {fiche[j.id]?.mouvements?.length>0 && (
                        <div style={{gridColumn:"1/-1",background:"#ffffff08",borderRadius:8,padding:"8px 12px"}}>
                          <div style={{fontSize:10,color:C.muted,marginBottom:6}}><EmoText s="💎 DERNIERS MOUVEMENTS DRIX" size={10} gap={4}/></div>
                          {fiche[j.id].mouvements.map((m,i)=>(
                            <div key={i} style={{display:"flex",justifyContent:"space-between",fontSize:12,color:m.variation>0?C.green:C.red,padding:"2px 0"}}>
                              <span>{new Date(m.date).toLocaleDateString("fr-FR")}</span>
                              <span style={{fontWeight:700}}>{m.variation>0?"+":""}{m.variation} DRIX</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Section DRIX */}
                <div style={{background:"#0a1a0a",border:`1px solid ${C.green}22`,borderRadius:12,padding:16}}>
                  <div style={{fontSize:12,color:C.green,fontWeight:700,letterSpacing:.5,marginBottom:12}}><EmoText s="💎 GESTION DRIX" size={12} gap={5}/></div>

                  {/* Boutons delta rapides */}
                  <div style={{marginBottom:10}}>
                    <div style={{fontSize:11,color:C.muted,marginBottom:6}}>Ajuster (delta)</div>
                    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                      {[-500,-200,-100,-50,-10,10,50,100,200,500].map(v=>(
                        <button key={v} onClick={()=>appliquerDrix(j,v)} disabled={saving[j.id]}
                          style={{background:v>0?"#10b98118":"#ef444418",color:v>0?"#10b981":"#ef4444",border:`1px solid ${v>0?"#10b98133":"#ef444433"}`,borderRadius:6,padding:"5px 10px",cursor:"pointer",fontSize:12,fontWeight:700,opacity:saving[j.id]?.5:1}}>
                          {v>0?"+":""}{v}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Ajustement personnalisé */}
                  <div style={{display:"flex",gap:8,marginBottom:10,flexWrap:"wrap"}}>
                    <div style={{flex:1,minWidth:140}}>
                      <div style={{fontSize:11,color:C.muted,marginBottom:4}}>Delta personnalisé (+/-)</div>
                      <div style={{display:"flex",gap:6}}>
                        <input type="number" value={drixVal[j.id]||""} onChange={e=>setDrixVal(d=>({...d,[j.id]:e.target.value}))}
                          placeholder="ex: +150 ou -80"
                          style={{flex:1,background:"#111",border:`1px solid ${C.border}`,borderRadius:8,padding:"8px 10px",color:C.text,fontSize:13}}/>
                        <button onClick={()=>appliquerDrix(j,drixVal[j.id])} disabled={saving[j.id]||!drixVal[j.id]}
                          style={{background:"#10b98122",color:"#10b981",border:`1px solid #10b98155`,borderRadius:8,padding:"8px 14px",cursor:"pointer",fontWeight:700,fontSize:13,opacity:(saving[j.id]||!drixVal[j.id])?.5:1}}>
                          Appliquer
                        </button>
                      </div>
                    </div>
                    <div style={{flex:1,minWidth:140}}>
                      <div style={{fontSize:11,color:C.muted,marginBottom:4}}>Fixer à une valeur absolue</div>
                      <div style={{display:"flex",gap:6}}>
                        <input type="number" value={setDrix[j.id]||""} onChange={e=>setSetDrix(d=>({...d,[j.id]:e.target.value}))}
                          placeholder="ex: 1250"
                          style={{flex:1,background:"#111",border:`1px solid ${C.border}`,borderRadius:8,padding:"8px 10px",color:C.text,fontSize:13}}/>
                        <button onClick={()=>fixerDrix(j,setDrix[j.id])} disabled={saving[j.id]||!setDrix[j.id]}
                          style={{background:"#1e3a5f",color:C.blue,border:`1px solid ${C.blue}55`,borderRadius:8,padding:"8px 14px",cursor:"pointer",fontWeight:700,fontSize:13,opacity:(saving[j.id]||!setDrix[j.id])?.5:1}}>
                          Fixer
                        </button>
                      </div>
                    </div>
                  </div>

                  <button onClick={()=>resetDrix(j)} disabled={saving[j.id]}
                    style={{background:"#1a1200",color:C.yellow,border:`1px solid ${C.yellow}44`,borderRadius:8,padding:"6px 14px",cursor:"pointer",fontWeight:600,fontSize:12}}>
                    <EmoIcon e="🔄" size={12} style={{verticalAlign:"-2px",marginRight:4}}/>Remettre à 1000
                  </button>

                  {msg[j.id] && <div style={{marginTop:10,padding:"8px 12px",background:"#10b98118",border:`1px solid #10b98133`,borderRadius:8,fontSize:13,color:"#10b981",fontWeight:600}}>{msg[j.id]}</div>}
                </div>

                {/* Section actions */}
                <div style={{background:"#1a0000",border:`1px solid ${C.red}22`,borderRadius:12,padding:16}}>
                  <div style={{fontSize:12,color:C.red,fontWeight:700,letterSpacing:.5,marginBottom:12}}><EmoText s="⚠️ ACTIONS ADMINISTRATIVES" size={12} gap={5}/></div>
                  <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                    <button onClick={()=>anonymiserCompte(j)} disabled={saving[j.id]}
                      style={{background:"#1a1a00",color:"#a3a3a3",border:`1px solid #a3a3a355`,borderRadius:8,padding:"9px 16px",cursor:"pointer",fontWeight:700,fontSize:13,display:"flex",alignItems:"center",gap:6}}
                      title="Anonymise le compte selon RGPD Art. 17 — préserve l'intégrité des stats des autres joueurs">
                      <EmoIcon e="🕵️" size={14}/>Anonymiser (RGPD)
                    </button>
                    <button onClick={()=>supprimerCompte(j)} disabled={saving[j.id]}
                      style={{background:"#1a0000",color:C.red,border:`1px solid ${C.red}55`,borderRadius:8,padding:"9px 16px",cursor:"pointer",fontWeight:700,fontSize:13,display:"flex",alignItems:"center",gap:6}}>
                      <EmoIcon e="🗑" size={14}/>Supprimer le compte
                    </button>
                    <button onClick={()=>banirJoueur(j)} disabled={saving[j.id]}
                      style={{background:"#1a0014",color:"#f43f5e",border:`1px solid #f43f5e55`,borderRadius:8,padding:"9px 16px",cursor:"pointer",fontWeight:700,fontSize:13,display:"flex",alignItems:"center",gap:6}}>
                      <EmoIcon e="🚫" size={14}/>Bannir (DRIX 0 + suppression)
                    </button>
                  </div>
                  <div style={{marginTop:10,fontSize:11,color:C.muted}}><EmoIcon e="⚠️" size={11} style={{verticalAlign:"-2px",marginRight:4}}/>Ces actions sont irréversibles et seront enregistrées dans les logs.<br/><EmoIcon e="💡" size={11} style={{verticalAlign:"-2px",marginRight:4}}/><strong>Anonymisation</strong> = recommandé pour suppression à la demande du joueur (RGPD). <strong>Suppression</strong> = efface définitivement, casse les stats. <strong>Ban</strong> = pour comportement abusif.</div>
                </div>

              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// AdminDuels — Vue admin des duels avec annulation et correction de score
// ══════════════════════════════════════════════════════════════════════════════
const AdminDuels = ({ addLog }) => {
  const [duels, setDuels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtre, setFiltre] = useState("conteste");
  const [recherche, setRecherche] = useState("");
  const [working, setWorking] = useState({});
  const [editScore, setEditScore] = useState(null); // { id, sc, sd }

  const fetchDuels = useCallback(async () => {
    setLoading(true);
    const q = filtre === "tous"
      ? "duels?order=date.desc&limit=200&select=*"
      : `duels?statut=eq.${filtre}&order=date.desc&limit=200&select=*`;
    const r = await sb(q).catch(()=>[]);
    setDuels(r||[]);
    setLoading(false);
  }, [filtre]);

  useEffect(()=>{ fetchDuels(); }, [fetchDuels]);

  // Annuler un duel → rend les DRIX et corrige les stats, via la fonction
  // partagée annulerDrixDuDuel (la même que la contestation joueur).
  // ⚠️ Depuis le 21/08/2026, une contestation rend DÉJÀ les DRIX toute seule.
  // Passer ici sur un duel « contesté » ne retire donc rien de plus : la
  // fonction partagée calcule le solde restant, qui vaut alors 0.
  // Annulations déjà parties (une par duel). La sonde de solde et le prompt prennent
  // du temps : sans ce verrou, deux appuis lanceraient deux annulations qui liraient
  // toutes les deux d.statut === "termine" en mémoire et retireraient la victoire
  // DEUX fois. Le remboursement des DRIX, lui, reste protégé par le calcul du solde.
  const annulEnVol = useRef({});

  const annulerDuel = async (d) => {
    if (!d?.id || annulEnVol.current[d.id]) return;
    annulEnVol.current[d.id] = true;
    try { await annulerDuelInterne(d); } finally { delete annulEnVol.current[d.id]; }
  };

  const annulerDuelInterne = async (d) => {
    // ⚠️ NE PAS déduire du statut si les DRIX ont déjà été rendus. Les duels
    // contestés AVANT le 21/08/2026 sont en statut « conteste » sans avoir jamais
    // été remboursés (l'ancien bouton ne faisait que changer le statut). Le seul
    // juge fiable est le SOLDE réellement restant sur le duel.
    // ⚠️ Le solde se compte PAR JOUEUR, jamais en bloc : les deux variations d'un
    // duel sont exactement opposées par construction (AppJoueurs.jsx:5504), donc un
    // total global vaut TOUJOURS zéro et ne dirait strictement rien.
    let reste = null;                       // true / false / null = inconnu
    if (d.type !== "amical") {
      const mv = await sb(`drix_mouvements?duel_id=eq.${d.id}&select=joueur_id,variation`).catch(()=>null);
      if (Array.isArray(mv) && mv.length) {
        const solde = {};
        mv.forEach(m => { solde[m.joueur_id] = (solde[m.joueur_id] || 0) + Number(m.variation || 0); });
        // « il reste des DRIX » dès qu'UN des deux joueurs n'a pas été remboursé.
        reste = Object.values(solde).some(v => v !== 0);
      }
      else if (Array.isArray(mv)) reste = false;   // aucun mouvement rattaché
    }
    const info =
      d.type === "amical" ? `\nℹ️ Partie AMICALE : aucun DRIX en jeu. L'annulation retirera seulement le match des statistiques.\n`
      : reste === true    ? `\n⚠️ Il reste des DRIX à rendre sur ce duel.\n`
      : reste === false   ? `\nℹ️ Aucun DRIX ne reste à rendre sur ce duel (déjà remboursé, ou aucun mouvement rattaché).\n`
      : "";
    const note = window.prompt(
      `⚠️ Annuler ce duel ?\n\n${d.challenger_pseudo} vs ${d.defie_pseudo}\nStatut : ${d.statut}\n` +
      info +
      `\nMotif de l'annulation (sera enregistré) :`
    );
    if (!note) return;
    setWorking(w=>({...w,[d.id]:true}));
    try {
      // L'admin a le droit au repli par fenêtre de temps : c'est le seul moyen de
      // rattraper les tout premiers duels, dont les mouvements n'ont pas de duel_id.
      const r = await annulerDrixDuDuel(d, { parQui: "Admin", replierSurLeTemps:true });
      if (!r.ok) { await alerter("Annulation impossible : " + (r.raison || "?")); setWorking(w=>({...w,[d.id]:false})); return; }

      await sb(`duels?id=eq.${d.id}`, { method:"PATCH", body:JSON.stringify({
        statut:"annule_admin", admin_action:"annule_admin", admin_note: note
      }), prefer:"return=minimal" });

      // Le journal dit ce qui s'est VRAIMENT passé : « + stats » seulement si la
      // victoire a réellement été retirée (elle ne l'est qu'au premier passage).
      const n = (r.rendus || []).length;
      addLog?.([n ? `DRIX rendus à ${n} joueur(s)` : "aucun DRIX à rendre",
                r.statsFaites ? "stats corrigées" : "stats déjà à jour"].join(", "),
               `Duel annulé — ${d.challenger_pseudo} vs ${d.defie_pseudo}`, "danger");
      if (r.echecs && r.echecs.length) {
        await alerter("⚠️ L'annulation est passée, mais pas complètement :\n" + r.echecs.map(e => "• " + e).join("\n") +
          "\n\nUne trace manquante veut dire que ce duel pourrait être remboursé une 2e fois. Ne le ré-annule pas.");
      }
      await fetchDuels();
    } catch(e) {
      await alerter("Erreur annulation : " + e.message);
    }
    setWorking(w=>({...w,[d.id]:false}));
  };

  // Corriger le score → modifie nbManches sans recalcul DRIX automatique
  const corrigerScore = async (d) => {
    if (!editScore || editScore.id !== d.id) return;
    const note = window.prompt("Motif de la correction (sera enregistré) :");
    if (!note) return;
    setWorking(w=>({...w,[d.id]:true}));
    try {
      const scC = parseInt(editScore.sc); const scD = parseInt(editScore.sd);
      if (isNaN(scC)||isNaN(scD)) { await alerter("Scores invalides"); return; }
      const gagnant_id = scC>scD ? d.challenger_id : d.defie_id;
      await sb(`duels?id=eq.${d.id}`, { method:"PATCH", body:JSON.stringify({
        manches_challenger: scC, manches_defie: scD, gagnant_id,
        admin_action:"score_corrige", admin_note: note
      }), prefer:"return=minimal" });
      addLog?.(`Score corrigé`, `${d.challenger_pseudo} vs ${d.defie_pseudo} → ${scC}-${scD}`, "warning");
      setEditScore(null);
      await fetchDuels();
    } catch(e) {
      await alerter("Erreur correction : " + e.message);
    }
    setWorking(w=>({...w,[d.id]:false}));
  };

  const filtres = [
    ["conteste", "⚠️ Contestés", C.red],
    ["en_cours", "🎯 En cours", C.accent],
    ["termine",  "✅ Terminés",  C.green],
    ["annule",   "❌ Annulés",   C.muted],
    ["annule_admin", "🛡 Annulés admin", "#a78bfa"],
    ["tous",     "📋 Tous",      C.blue],
  ];

  const duelsFiltres = recherche
    ? duels.filter(d => (d.challenger_pseudo||"").toLowerCase().includes(recherche.toLowerCase()) || (d.defie_pseudo||"").toLowerCase().includes(recherche.toLowerCase()))
    : duels;

  const stColor = (s) => s==="conteste"?C.red : s==="en_cours"?C.accent : s==="termine"?C.green : s==="annule_admin"?"#a78bfa" : C.muted;

  return (
    <div>
      {/* Filtres */}
      <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:14}}>
        {filtres.map(([k,l,col])=>(
          <button key={k} onClick={()=>setFiltre(k)} style={{
            background: filtre===k ? `${col}33` : "#1a1a1a",
            border: `1px solid ${filtre===k?col:C.border}`,
            color: filtre===k ? col : C.muted,
            borderRadius: 10, padding: "8px 14px", cursor:"pointer",
            fontWeight: filtre===k?700:500, fontSize:12,
          }}><EmoText s={l}/></button>
        ))}
      </div>

      <div style={{display:"flex",gap:10,marginBottom:14,alignItems:"center"}}>
        <input value={recherche} onChange={e=>setRecherche(e.target.value)} placeholder="🔍 Filtrer par pseudo…"
          style={{flex:1,background:"#111",border:`1px solid ${C.border}`,borderRadius:10,padding:"10px 14px",color:C.text,fontSize:14}}/>
        <div style={{color:C.muted,fontSize:12,whiteSpace:"nowrap"}}>{duelsFiltres.length} duel{duelsFiltres.length!==1?"s":""}</div>
      </div>

      {loading && <Spinner/>}

      {!loading && duelsFiltres.length===0 && (
        <div style={{textAlign:"center",padding:50,color:C.muted}}>Aucun duel pour ce filtre.</div>
      )}

      {duelsFiltres.map(d => {
        const scC = d.manches_challenger ?? 0;
        const scD = d.manches_defie ?? 0;
        const date = d.date ? new Date(d.date).toLocaleString("fr-FR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}) : "—";
        const editing = editScore?.id === d.id;
        return (
          <div key={d.id} style={{background:C.card,border:`1px solid ${stColor(d.statut)}33`,borderRadius:12,padding:14,marginBottom:10}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:10,marginBottom:8}}>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:14,fontWeight:700}}>
                  <span style={{color:d.gagnant_id===d.challenger_id?C.green:C.text}}>{d.challenger_pseudo||"?"}</span>
                  <span style={{color:C.muted,margin:"0 8px"}}>vs</span>
                  <span style={{color:d.gagnant_id===d.defie_id?C.green:C.text}}>{d.defie_pseudo||"?"}</span>
                </div>
                <div style={{fontSize:11,color:C.muted,marginTop:2}}>
                  {d.mode||"?"} · {(d.manches||1)>1 ? `Premier à ${d.manches}` : "1 manche"} · {date}
                  {d.bar_slug && <span style={{marginLeft:6}}>· 🍺 {d.bar_slug}</span>}
                </div>
              </div>
              <div style={{textAlign:"right"}}>
                {editing ? (
                  <div style={{display:"flex",gap:4,alignItems:"center"}}>
                    <input type="number" min="0" value={editScore.sc} onChange={e=>setEditScore({...editScore,sc:e.target.value})}
                      style={{width:40,background:"#111",border:`1px solid ${C.accent}`,borderRadius:6,padding:"4px 6px",color:C.text,fontSize:14,textAlign:"center"}}/>
                    <span style={{color:C.muted}}>-</span>
                    <input type="number" min="0" value={editScore.sd} onChange={e=>setEditScore({...editScore,sd:e.target.value})}
                      style={{width:40,background:"#111",border:`1px solid ${C.accent}`,borderRadius:6,padding:"4px 6px",color:C.text,fontSize:14,textAlign:"center"}}/>
                  </div>
                ) : (
                  <div style={{fontSize:18,fontWeight:900,color:stColor(d.statut)}}>{scC}–{scD}</div>
                )}
                <div style={{fontSize:10,color:stColor(d.statut),textTransform:"uppercase",letterSpacing:1,fontWeight:700,marginTop:2}}>{d.statut}</div>
              </div>
            </div>

            {/* Trace admin */}
            {d.admin_action && (
              <div style={{background:"#1a0014",border:`1px solid #a78bfa33`,borderRadius:8,padding:"6px 10px",fontSize:11,color:"#a78bfa",marginBottom:8}}>
                <EmoIcon e="🛡" size={11} color="#a78bfa" style={{verticalAlign:"-2px",marginRight:4}}/><strong>{d.admin_action}</strong>
                {d.admin_note && <div style={{color:C.muted,marginTop:2,fontStyle:"italic"}}>"{d.admin_note}"</div>}
              </div>
            )}

            {/* Actions */}
            <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
              {!editing && d.statut !== "annule_admin" && (
                <button onClick={()=>setEditScore({id:d.id,sc:String(scC),sd:String(scD)})} disabled={working[d.id]}
                  style={{background:"#1a1200",color:C.yellow,border:`1px solid ${C.yellow}44`,borderRadius:6,padding:"6px 12px",cursor:"pointer",fontSize:12,fontWeight:600}}>
                  <EmoIcon e="✏️" size={12} style={{verticalAlign:"-2px",marginRight:4}}/>Corriger score
                </button>
              )}
              {editing && (
                <>
                  <button onClick={()=>corrigerScore(d)} disabled={working[d.id]}
                    style={{background:C.green,color:"#fff",border:"none",borderRadius:6,padding:"6px 12px",cursor:"pointer",fontSize:12,fontWeight:700}}>
                    <EmoIcon e="💾" size={12} style={{verticalAlign:"-2px",marginRight:4}}/>Enregistrer
                  </button>
                  <button onClick={()=>setEditScore(null)}
                    style={{background:"#1a1a1a",color:C.muted,border:`1px solid ${C.border}`,borderRadius:6,padding:"6px 12px",cursor:"pointer",fontSize:12}}>
                    Annuler
                  </button>
                </>
              )}
              {!editing && d.statut !== "annule_admin" && (
                <button onClick={()=>annulerDuel(d)} disabled={working[d.id]}
                  style={{background:"#1a0000",color:C.red,border:`1px solid ${C.red}55`,borderRadius:6,padding:"6px 12px",cursor:"pointer",fontSize:12,fontWeight:600}}>
                  <EmoIcon e="🛡" size={12} style={{verticalAlign:"-2px",marginRight:4}}/>Annuler & rollback DRIX
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// AdminTournois — Gestion complète des tournois publics depuis l'admin
// ══════════════════════════════════════════════════════════════════════════════
const AdminTournois = ({ tournois, setTournois, setEditTournoi, setTournoiSlug, setPage, addLog }) => {
  const [working, setWorking] = useState({});
  const [openId, setOpenId] = useState(null);
  const [inscrits, setInscrits] = useState({});
  const [showResultats, setShowResultats] = useState(null);
  const [filtreStatut, setFiltreStatut] = useState("tous");

  const loadInscrits = async (slug) => {
    const r = await db.getInscrits(slug).catch(()=>[]);
    setInscrits(x=>({...x,[slug]:r||[]}));
  };

  const toggleOpen = (t) => {
    if (openId === t.id) { setOpenId(null); return; }
    setOpenId(t.id);
    if (!inscrits[t.slug]) loadInscrits(t.slug);
  };

  const retirerJoueur = async (t, joueur_id, pseudo) => {
    if (!(await confirmer(`Retirer ${pseudo} du tournoi ?`, { danger:true, ok:"Retirer" }))) return;
    await db.deleteInscription(t.slug, joueur_id).catch(()=>{});
    await loadInscrits(t.slug);
    addLog?.("Joueur retiré du tournoi", `${pseudo} - ${t.nom}`, "warning");
  };

  const cloturerTournoi = async (t) => {
    if (!(await confirmer(`Clôturer "${t.nom}" ?\n\nLes inscriptions seront bloquées.`))) return;
    setWorking(w=>({...w,[t.id]:true}));
    await db.updateTournoi(t.slug, { statut:"termine" }).catch(()=>{});
    setTournois(arr=>arr.map(x=>x.slug===t.slug?{...x,statut:"termine"}:x));
    addLog?.("Tournoi clôturé", t.nom, "info");
    setWorking(w=>({...w,[t.id]:false}));
  };

  const annulerTournoi = async (t) => {
    const motif = window.prompt(`Annuler "${t.nom}" ?\n\nMotif (sera affiché aux inscrits) :`);
    if (!motif) return;
    setWorking(w=>({...w,[t.id]:true}));
    await db.updateTournoi(t.slug, { statut:"annule", description: `${t.description||""}\n\n⚠️ ANNULÉ : ${motif}` }).catch(()=>{});
    setTournois(arr=>arr.map(x=>x.slug===t.slug?{...x,statut:"annule"}:x));
    addLog?.("Tournoi annulé", `${t.nom} — ${motif}`, "danger");
    setWorking(w=>({...w,[t.id]:false}));
  };

  const supprimerTournoi = async (t) => {
    if (!(await confirmer(`🗑 Supprimer définitivement "${t.nom}" ?\n\nToutes les inscriptions seront supprimées. Irréversible.`, { danger:true }))) return;
    setWorking(w=>({...w,[t.id]:true}));
    try {
      // Supprime les inscriptions liées
      await sb(`tournoi_inscriptions?tournoi_slug=eq.${encodeURIComponent(t.slug)}`, { method:"DELETE", prefer:"return=minimal" }).catch(()=>{});
      await db.deleteTournoi(t.slug);
      setTournois(arr=>arr.filter(x=>x.slug!==t.slug));
      addLog?.("Tournoi supprimé", t.nom, "danger");
    } catch(e) {
      await alerter("Erreur : " + e.message);
    }
    setWorking(w=>({...w,[t.id]:false}));
  };

  const publierResultats = async (t, podium) => {
    setWorking(w=>({...w,[t.id]:true}));
    try {
      const champ = inscrits[t.slug]?.find(i=>i.joueur_id===podium.first);
      const second = inscrits[t.slug]?.find(i=>i.joueur_id===podium.second);
      const third = inscrits[t.slug]?.find(i=>i.joueur_id===podium.third);
      const podiumTxt = `🥇 ${champ?.pseudo||"?"} · 🥈 ${second?.pseudo||"?"} · 🥉 ${third?.pseudo||"?"}`;
      await db.updateTournoi(t.slug, {
        statut: "termine",
        resultats: podiumTxt,
        gagnant_id: podium.first,
        gagnant_pseudo: champ?.pseudo || null,
      }).catch(()=>{});
      // Publication sur le Comptoir (table propositions)
      await db.addProposition({
        nom: t.nom, ville: t.ville, slug: t.slug,
        type_prop: "resultats_tournoi",
        statut: "info",
        date: Date.now(),
        commentaire: `🏆 Résultats publiés : ${podiumTxt}`,
      }).catch(()=>{});
      setTournois(arr=>arr.map(x=>x.slug===t.slug?{...x,statut:"termine",resultats:podiumTxt}:x));
      addLog?.("Résultats tournoi publiés", `${t.nom} — ${podiumTxt}`, "success");
      setShowResultats(null);
    } catch(e) {
      await alerter("Erreur publication : " + e.message);
    }
    setWorking(w=>({...w,[t.id]:false}));
  };

  const stColor = (s) => s==="termine"?C.green : s==="annule"?C.red : s==="publie"?C.accent : C.muted;
  const stLabel = (s) => s==="termine"?"✅ Terminé" : s==="annule"?"❌ Annulé" : s==="publie"?"📅 À venir" : (s||"—");

  const filtresTournois = [
    ["tous","📋 Tous"],
    ["publie","📅 À venir"],
    ["termine","✅ Terminés"],
    ["annule","❌ Annulés"],
  ];

  const tournoisFiltres = filtreStatut === "tous"
    ? tournois
    : tournois.filter(t => (t.statut||"publie") === filtreStatut);

  return (
    <div>
      {/* Filtres */}
      <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:14}}>
        {filtresTournois.map(([k,l])=>(
          <button key={k} onClick={()=>setFiltreStatut(k)} style={{
            background: filtreStatut===k ? `${C.accent}33` : "#1a1a1a",
            border: `1px solid ${filtreStatut===k?C.accent:C.border}`,
            color: filtreStatut===k ? C.accent : C.muted,
            borderRadius: 10, padding: "8px 14px", cursor:"pointer",
            fontWeight: filtreStatut===k?700:500, fontSize:12,
          }}><EmoText s={l}/></button>
        ))}
        <div style={{marginLeft:"auto",color:C.muted,fontSize:12,alignSelf:"center"}}>{tournoisFiltres.length} tournoi{tournoisFiltres.length!==1?"s":""}</div>
      </div>

      {tournoisFiltres.length === 0 && (
        <div style={{textAlign:"center",padding:50,color:C.muted}}>Aucun tournoi pour ce filtre.</div>
      )}

      <div style={{display:"flex",flexDirection:"column",gap:10}}>
        {tournoisFiltres.map(t => {
          const isOpen = openId === t.id;
          const lst = inscrits[t.slug] || [];
          return (
            <div key={t.id} style={{background:C.card,border:`1px solid ${isOpen?C.accent:C.border}`,borderRadius:12,overflow:"hidden"}}>
              <div style={{padding:"14px 16px",display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,cursor:"pointer"}} onClick={()=>toggleOpen(t)}>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontWeight:700,fontSize:14,marginBottom:3}}>{t.nom}</div>
                  <div style={{color:C.muted,fontSize:12}}><EmoIcon e="📍" size={11} style={{verticalAlign:"-2px",marginRight:3}}/>{t.ville} · <EmoIcon e="📅" size={11} style={{verticalAlign:"-2px",marginRight:3}}/>{t.date||"—"} {t.bar && <span>· <EmoIcon e="🍺" size={11} style={{verticalAlign:"-2px",marginRight:3}}/>{t.bar}</span>}</div>
                  {t.resultats && <div style={{color:C.yellow,fontSize:12,marginTop:4,fontWeight:600}}>{t.resultats}</div>}
                </div>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <span style={{fontSize:11,color:stColor(t.statut),fontWeight:700,padding:"3px 8px",background:`${stColor(t.statut)}22`,borderRadius:6}}>{stLabel(t.statut)}</span>
                  <EmoIcon e="▼" size={13} color={C.muted} style={{transform:isOpen?"rotate(180deg)":"",transition:"transform .2s"}}/>
                </div>
              </div>

              {isOpen && (
                <div style={{borderTop:`1px solid ${C.border}`,padding:"14px 16px"}}>
                  {/* Inscrits */}
                  <div style={{marginBottom:14}}>
                    <div style={{fontSize:12,color:C.muted,fontWeight:700,letterSpacing:.5,marginBottom:8}}><EmoIcon e="👥" size={12} style={{verticalAlign:"-2px",marginRight:5}}/>INSCRITS ({lst.length})</div>
                    {lst.length === 0 ? (
                      <div style={{color:C.muted,fontSize:12,fontStyle:"italic"}}>Aucun inscrit.</div>
                    ) : (
                      <div style={{maxHeight:200,overflowY:"auto",background:"#0a0a0a",borderRadius:8,padding:"4px 8px"}}>
                        {lst.map(i=>(
                          <div key={i.id||i.joueur_id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"6px 4px",borderBottom:`1px solid ${C.border}`,fontSize:13}}>
                            <div>
                              <span style={{fontWeight:600}}>{i.pseudo||"?"}</span>
                              {i.date && <span style={{color:C.muted,fontSize:11,marginLeft:8}}>{new Date(i.date).toLocaleDateString("fr-FR")}</span>}
                            </div>
                            <button onClick={()=>retirerJoueur(t, i.joueur_id, i.pseudo)} style={{background:"transparent",border:"none",color:C.red,cursor:"pointer",fontSize:11,padding:"2px 6px"}}><EmoIcon e="✕" size={11} style={{verticalAlign:"-1px",marginRight:3}}/>Retirer</button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                    <button onClick={()=>setEditTournoi(t)} style={{background:"#1a1200",color:C.yellow,border:`1px solid ${C.yellow}44`,borderRadius:6,padding:"6px 12px",cursor:"pointer",fontSize:12}}><EmoIcon e="✏️" size={12} style={{verticalAlign:"-2px",marginRight:4}}/>Éditer</button>
                    {t.statut !== "termine" && t.statut !== "annule" && (
                      <button onClick={()=>cloturerTournoi(t)} disabled={working[t.id]} style={{background:`${C.green}22`,color:C.green,border:`1px solid ${C.green}55`,borderRadius:6,padding:"6px 12px",cursor:"pointer",fontSize:12,fontWeight:600}}><EmoIcon e="✅" size={12} style={{verticalAlign:"-2px",marginRight:4}}/>Clôturer</button>
                    )}
                    {t.statut !== "annule" && (
                      <button onClick={()=>setShowResultats({...t})} style={{background:`${C.yellow}22`,color:C.yellow,border:`1px solid ${C.yellow}55`,borderRadius:6,padding:"6px 12px",cursor:"pointer",fontSize:12,fontWeight:600}}><EmoIcon e="🏆" size={12} style={{verticalAlign:"-2px",marginRight:4}}/>Publier résultats</button>
                    )}
                    {t.statut !== "annule" && t.statut !== "termine" && (
                      <button onClick={()=>annulerTournoi(t)} disabled={working[t.id]} style={{background:"#1a0014",color:"#f43f5e",border:`1px solid #f43f5e55`,borderRadius:6,padding:"6px 12px",cursor:"pointer",fontSize:12,fontWeight:600}}><EmoIcon e="⚠️" size={12} style={{verticalAlign:"-2px",marginRight:4}}/>Annuler</button>
                    )}
                    <button onClick={()=>supprimerTournoi(t)} disabled={working[t.id]} style={{background:"#1a0000",color:C.red,border:`1px solid ${C.red}55`,borderRadius:6,padding:"6px 12px",cursor:"pointer",fontSize:12,fontWeight:600}}><EmoIcon e="🗑" size={12} style={{verticalAlign:"-2px",marginRight:4}}/>Supprimer</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal publication résultats */}
      {showResultats && (
        <ModalResultats
          tournoi={showResultats}
          inscrits={inscrits[showResultats.slug]||[]}
          onClose={()=>setShowResultats(null)}
          onPublish={(podium)=>publierResultats(showResultats, podium)}
          working={!!working[showResultats.id]}
        />
      )}
    </div>
  );
};

// Modal pour saisir et publier le podium
const ModalResultats = ({ tournoi, inscrits, onClose, onPublish, working }) => {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [third, setThird] = useState("");

  const peutPublier = first && (first !== second) && (first !== third) && (!second || second !== third);

  return (
    <div style={{position:"fixed",inset:0,background:"#000c",zIndex:9999,display:"flex",alignItems:"center",justifyContent:"center",padding:14}}
      onClick={onClose}>
      <div onClick={e=>e.stopPropagation()} style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:14,padding:22,maxWidth:480,width:"100%",maxHeight:"90vh",overflowY:"auto"}}>
        <h3 style={{margin:0,fontSize:18,fontWeight:800,marginBottom:6}}><EmoText s="🏆 Publier les résultats" size={17}/></h3>
        <div style={{color:C.muted,fontSize:13,marginBottom:18}}>{tournoi.nom} · {tournoi.ville}</div>

        {inscrits.length === 0 ? (
          <div style={{color:C.muted,fontSize:13,textAlign:"center",padding:30}}>Aucun inscrit dans ce tournoi.</div>
        ) : (
          <>
            {[["🥇","1ʳᵉ place",first,setFirst],["🥈","2ᵉ place",second,setSecond],["🥉","3ᵉ place",third,setThird]].map(([emoji,label,val,setter])=>(
              <div key={label} style={{marginBottom:14}}>
                <label style={{fontSize:12,color:C.muted,display:"flex",alignItems:"center",gap:5,marginBottom:6}}><EmoIcon e={emoji} size={14} color={C.yellow}/>{label}</label>
                <select value={val} onChange={e=>setter(e.target.value)} style={{width:"100%",background:"#111",border:`1px solid ${C.border}`,borderRadius:8,padding:"10px 12px",color:C.text,fontSize:14}}>
                  <option value="">— Sélectionner —</option>
                  {inscrits.map(i=><option key={i.id||i.joueur_id} value={i.joueur_id}>{i.pseudo}</option>)}
                </select>
              </div>
            ))}
            <div style={{fontSize:11,color:C.muted,marginBottom:14,padding:"8px 10px",background:"#0a0a0a",borderRadius:8}}>
              <EmoIcon e="💡" size={12} color={C.yellow} style={{verticalAlign:"-2px",marginRight:5}}/>Les résultats seront publiés sur le Comptoir et le tournoi sera marqué comme terminé.
            </div>
            <div style={{display:"flex",gap:8}}>
              <button onClick={onClose} style={{flex:1,background:"#1a1a1a",color:C.muted,border:`1px solid ${C.border}`,borderRadius:10,padding:"11px",cursor:"pointer",fontSize:14}}>Annuler</button>
              <button onClick={()=>onPublish({first,second,third})} disabled={!peutPublier||working}
                style={{flex:2,background:peutPublier?`linear-gradient(135deg,${C.accent},#ea580c)`:"#1a1a1a",color:peutPublier?"#fff":C.muted,border:"none",borderRadius:10,padding:"11px",cursor:peutPublier?"pointer":"default",fontSize:14,fontWeight:800}}>
                {working ? "Publication…" : "🏆 Publier"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const Admin = ({ joueur, bars, setBars, associations, setAssociations, tournois, setTournois, setPage, setBarSlug, setAssoSlug, setTournoiSlug, onLogout }) => {
  const [tab, setTab]               = useState("dashboard");
  const [propositions, setPropositions] = useState([]);
  const [signalements, setSignalements] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [editBar, setEditBar]       = useState(null);
  const [editAsso, setEditAsso]     = useState(null);
  const [editTournoi, setEditTournoi] = useState(null);
  const [globalSearch, setGlobalSearch] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [joueursList, setJoueursList] = useState([]);
  const [avisCount, setAvisCount]   = useState(0);
  const [adminLogs, setAdminLogs]   = useState([]);
  const [stats, setStats]           = useState({ matchsDuJour:0, matchsJour:0, matchsSemaine:0, joueursActifs:0, nouveauxJoueurs:0, totalJoueurs:0, connexionsJour:0 });
  const [kpiDetail, setKpiDetail]   = useState(null); // "nouveaux" | "connexions" | "matchsJour" | "matchsSemaine" | null
  const [valBusy, setValBusy]       = useState({});   // anti-double-clic sur les validations
  const [connexionsDetail, setConnexionsDetail] = useState([]);
  const [matchsRecents, setMatchsRecents] = useState([]); // duels terminés des 7 derniers jours (détail jour/semaine)

  // Charge les logs persistés au montage
  useEffect(()=>{
    sb(`admin_logs?order=date.desc&limit=200&select=*`)
      .then(r=>setAdminLogs((r||[]).map(l=>({
        ...l,
        date: new Date(Number(l.date)).toLocaleString("fr-FR")
      }))))
      .catch(()=>{});
  },[]);

  const addLog = (action, cible, type="info") => {
    const localEntry = { id:Date.now(), action, cible, type, date:new Date().toLocaleString("fr-FR"), admin_pseudo: joueur?.pseudo||"admin" };
    setAdminLogs(l => [localEntry, ...l.slice(0,199)]);
    // Persistance via l'Edge Function (service key) → journal non falsifiable par l'anon
    sbAdmin("insert", "admin_logs", null, {
      action, cible, type, admin_pseudo: joueur?.pseudo||"admin", date: Date.now()
    }).catch(()=>{});
  };

  const viderLogs = async () => {
    if (!(await confirmer("⚠️ Supprimer définitivement tous les logs admin ?", { danger:true }))) return;
    await sbAdmin("purge", "admin_logs").catch(()=>{});
    setAdminLogs([]);
  };

  // Charge le détail connexions quand on ouvre le modal
  useEffect(()=>{
    if (kpiDetail !== "connexions") return;
    const today = new Date().toISOString().split("T")[0];
    sb(`presences?date_jour=eq.${today}&select=joueur_id`).catch(()=>[]).then(async pres=>{
      if (!pres || pres.length===0) { setConnexionsDetail([]); return; }
      const ids = [...new Set(pres.map(p=>p.joueur_id))];
      const joueurs = await sb(`joueurs?id=in.(${ids.join(",")})&select=id,pseudo,photo,ville`).catch(()=>[]);
      setConnexionsDetail((joueurs||[]).map(j=>({...j, joueur_id:j.id})));
    });
  },[kpiDetail]);

  const fetchAdminStats = () => {
    const weekAgo = Date.now() - 7*24*60*60*1000;
    const today = new Date().toISOString().split("T")[0];
    const sd = new Date(); sd.setHours(0,0,0,0); const startTodayMs = sd.getTime(); // minuit local
    const sw = new Date(); const dow = sw.getDay(); sw.setDate(sw.getDate() - (dow===0 ? 6 : dow-1)); sw.setHours(0,0,0,0); const startWeekMs = sw.getTime(); // lundi 00:00 de cette semaine
    Promise.all([
      db.getPropositions(),
      db.getSignalements(),
      fetch(`${SB_URL}/rest/v1/avis?valide=eq.false&select=id`,{headers:{"apikey":SB_KEY,"Authorization":`Bearer ${SB_KEY}`}}).then(r=>r.json()).catch(()=>[]),
      sb(`joueurs?order=date_inscription.desc&limit=500&select=id,pseudo,drix,date_inscription,photo`).catch(()=>[]),
      sb(`duels?statut=eq.en_cours&select=id`).catch(()=>[]),
      sb(`presences?date_jour=eq.${today}&select=joueur_id`).catch(()=>[]),
      sb(`duels?statut=eq.termine&type=eq.drix&date=gte.${startWeekMs}&order=date.desc&limit=500&select=id,challenger_pseudo,defie_pseudo,challenger_id,defie_id,gagnant_id,score_challenger,score_defie,mode,manches,date`).catch(()=>[]),
    ]).then(([p,s,av,j,duels,pres,matchs])=>{
      setPropositions(p||[]);
      setSignalements(s||[]);
      setAvisCount((av||[]).length);
      const jList = j||[];
      setJoueursList(jList);
      const uniqueConns = new Set((pres||[]).map(x=>x.joueur_id)).size;
      const mList = matchs||[];
      setMatchsRecents(mList);
      setStats({
        matchsDuJour: (duels||[]).length,
        matchsJour: mList.filter(m=>(m.date||0) >= startTodayMs).length,
        matchsSemaine: mList.length,
        joueursActifs: uniqueConns,
        nouveauxJoueurs: jList.filter(x=>x.date_inscription&&new Date(x.date_inscription).getTime()>weekAgo).length,
        totalJoueurs: jList.length,
        connexionsJour: uniqueConns,
      });
      setLoading(false);
    }).catch(()=>setLoading(false));
  };

  useEffect(()=>{
    fetchAdminStats();
    const interval = setInterval(()=>{
      const today = new Date().toISOString().split("T")[0];
      sb(`presences?date_jour=eq.${today}&select=joueur_id`).catch(()=>[]).then(pres=>{
        const uniqueConns = new Set((pres||[]).map(x=>x.joueur_id)).size;
        setStats(s=>({...s, connexionsJour: uniqueConns}));
      });
    }, 30000);
    return () => clearInterval(interval);
  },[]);

  // Trouve un identifiant libre en interrogeant la BASE. L'ancienne version ne regardait que la
  // liste affichée à l'écran : si elle était périmée (autre session, page rechargée, seconde
  // validation), l'insertion partait quand même et Postgres la rejetait avec un message brut
  // « violates unique constraint associations_slug_key » en pleine figure de l'admin.
  const slugLibre = async (table, base) => {
    for (let n = 0; n < 30; n++) {
      const essai = n === 0 ? base : `${base}-${n + 1}`;
      try {
        const d = await sb(`${table}?slug=eq.${encodeURIComponent(essai)}&select=slug&limit=1`);
        if (!Array.isArray(d) || d.length === 0) return essai;
      } catch { return essai; }   // base injoignable : on tente, l'appelant gère l'échec
    }
    return `${base}-${Date.now()}`;
  };

  const validerBar=async p=>{
    const slug = await slugLibre("bars", slugify(p.nom+"-"+p.ville));
    // La position CHOISIE par le contributeur prime : il a posé le point sur la carte ou utilisé
    // son GPS. Ne géocoder que s'il n'a rien donné — sinon on remplaçait un point exact par une
    // approximation, parfois dans une autre commune du même nom.
    let lat=p.lat??null,lng=p.lng??null;
    if(lat==null||lng==null)try{const q=encodeURIComponent(`${p.adresse||p.nom}, ${p.ville}, France`);const geo=await fetch(`https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=1`);const gd=await geo.json();if(gd?.[0]){lat=parseFloat(gd[0].lat);lng=parseFloat(gd[0].lon);}if(lat==null){const q2=encodeURIComponent(`${p.ville}, France`);const g2=await fetch(`https://nominatim.openstreetmap.org/search?q=${q2}&format=json&limit=1`);const d2=await g2.json();if(d2?.[0]){lat=parseFloat(d2[0].lat);lng=parseFloat(d2[0].lon);}}}catch(e){}
    const nb={slug,nom:p.nom,ville:p.ville,cp:p.cp||"",adresse:p.adresse||"",tel:p.tel||"",type:p.type||"electronique",cibles:parseInt(p.cibles)||1,horaires:p.horaires||"",description:p.commentaire||p.description||"",tournois:p.tournois==="oui",association:null,source:"user",verifie:true,vues:0,lat,lng};
    try{
      const r=await db.addBar(nb);
      if(!r?.[0]) throw new Error("création refusée");
      setBars(b=>[...b,r[0]]);
      await db.updateProposition(p.id,{statut:"publie"});
      setPropositions(x=>x.map(y=>y.id===p.id?{...y,statut:"publie"}:y));
      addLog("Bar validé",p.nom,"success");
    }catch(e){ addLog("Échec validation bar",p.nom,"danger"); const brut=String(e?.message||e);
      // Traduire les erreurs de base : l'admin n'a pas à lire du JSON Postgres.
      await alerter(brut.includes("23505") ? `« ${p.nom} » existe déjà — cette proposition a sans doute déjà été validée.`
        : `❌ Échec de la validation de « ${p.nom} » :
${brut.slice(0,200)}`); }
  };
  const validerAsso=async p=>{
    const slug = await slugLibre("associations", slugify(p.nom+"-"+p.ville));
    // Même règle que pour les bars : la position donnée par le contributeur prime sur le géocodage.
    let lat=p.lat??null,lng=p.lng??null;
    if(lat==null||lng==null)try{const q=encodeURIComponent(`${p.lieu?p.lieu+", ":""}${p.ville}, France`);const geo=await fetch(`https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=1`);const gd=await geo.json();if(gd?.[0]){lat=parseFloat(gd[0].lat);lng=parseFloat(gd[0].lon);}}catch(e){}
    const nb={slug,nom:p.nom,ville:p.ville,zone:p.zone||"",type:p.type||"electronique",jours:p.jours||"À confirmer",lieu:p.lieu||"",tel:p.tel||"",contact:p.contact||"",president:p.president||"",contact_nom:p.contact_nom||"",description:p.description||"",bars:[],source:"user",verifie:true,lat,lng};
    try{
      const r=await db.addAssociation(nb);
      if(!r?.[0]) throw new Error("création refusée");
      setAssociations(a=>[...a,r[0]]);
      await db.updateProposition(p.id,{statut:"publie"});
      setPropositions(x=>x.map(y=>y.id===p.id?{...y,statut:"publie"}:y));
      addLog("Association validée",p.nom,"success");
    }catch(e){ addLog("Échec validation asso",p.nom,"danger"); const brut=String(e?.message||e);
      // Traduire les erreurs de base : l'admin n'a pas à lire du JSON Postgres.
      await alerter(brut.includes("23505") ? `« ${p.nom} » existe déjà — cette proposition a sans doute déjà été validée.`
        : `❌ Échec de la validation de « ${p.nom} » :
${brut.slice(0,200)}`); }
  };
  const validerTournoi=async p=>{
    const base=slugify(p.nom+"-"+p.ville+"-"+(p.date||"")); let slug=base,n=2;
    while(tournois.some(t=>t.slug===slug)) slug=`${base}-${n++}`;   // slug unique
    let lat=null,lng=null;
    try{const q=encodeURIComponent(`${p.bar?p.bar+", ":""}${p.ville}, France`);const geo=await fetch(`https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=1`);const gd=await geo.json();if(gd?.[0]){lat=parseFloat(gd[0].lat);lng=parseFloat(gd[0].lon);}}catch(e){}
    const nb={slug,nom:p.nom,ville:p.ville,date:p.date||"",bar:p.bar||"",association:p.association||"",type:p.type||"electronique",format:p.format||"individuel",niveau:p.niveau||"tous",prix:p.prix||"",dotations:p.dotations||"",places:p.places||"",description:p.description||"",contact:p.contact||"",lien:p.lien||"",source:"user",statut:"publie",lat,lng};
    try{
      const r=await db.addTournoi(nb);
      if(!r?.[0]) throw new Error("création refusée");
      setTournois(t=>[...t,r[0]]);
      await db.updateProposition(p.id,{statut:"publie"});
      setPropositions(x=>x.map(y=>y.id===p.id?{...y,statut:"publie"}:y));
      addLog("Tournoi validé",p.nom,"success");
    }catch(e){ addLog("Échec validation tournoi",p.nom,"danger"); const brut=String(e?.message||e);
      // Traduire les erreurs de base : l'admin n'a pas à lire du JSON Postgres.
      await alerter(brut.includes("23505") ? `« ${p.nom} » existe déjà — cette proposition a sans doute déjà été validée.`
        : `❌ Échec de la validation de « ${p.nom} » :
${brut.slice(0,200)}`); }
  };
  const refuser=async(id,nom)=>{await db.updateProposition(id,{statut:"refuse"});setPropositions(x=>x.map(y=>y.id===id?{...y,statut:"refuse"}:y));addLog("Proposition refusée",nom||id,"warning");};

  const allPending = propositions.filter(p=>p.statut==="en_attente" && p.type_prop !== "president_club");
  const barsAjoutes = propositions.filter(p=>p.statut==="auto_accepte" && !p.type_prop);
  const demandesClubs = propositions.filter(p=>p.type_prop==="president_club");
  const demandesClubsPending = demandesClubs.filter(p=>p.statut==="en_attente");
  const sigPending = signalements.filter(s=>!s.traite);
  const contacts = propositions.filter(p=>p.type_prop==="contact");
  const contactsNonLus = contacts.filter(p=>p.statut==="non_lu");
  const modifications = propositions.filter(p=>p.type_prop==="modif_bar"||p.type_prop==="modif_asso").sort((a,b)=>(b.date||0)-(a.date||0));
  const totalUrgent = allPending.length + sigPending.length + avisCount + demandesClubsPending.length;

  // Global search
  const doSearch = (q) => {
    if (!q.trim()) { setSearchResults(null); return; }
    const lq = q.toLowerCase();
    setSearchResults({
      bars: bars.filter(b=>b.nom?.toLowerCase().includes(lq)||b.ville?.toLowerCase().includes(lq)),
      assos: associations.filter(a=>a.nom?.toLowerCase().includes(lq)||a.ville?.toLowerCase().includes(lq)),
      tournois: tournois.filter(t=>t.nom?.toLowerCase().includes(lq)||t.ville?.toLowerCase().includes(lq)),
      joueurs: joueursList.filter(j=>j.pseudo?.toLowerCase().includes(lq)),
    });
  };

  // ── STYLES ──
  const tabBtn = (t) => ({
    background: tab===t ? `${C.accent}22` : "transparent",
    color: tab===t ? C.accent : C.muted,
    border: `1px solid ${tab===t ? C.accent : C.border}`,
    cursor:"pointer", padding:"8px 14px", borderRadius:10,
    fontSize:12, fontWeight:600, whiteSpace:"nowrap", position:"relative",
  });

  const LOG_COLORS = { success:"#22c55e", warning:"#f59e0b", danger:"#ef4444", info:"#60a5fa" };
  const LOG_ICONS  = { success:"✅", warning:"⚠️", danger:"🗑", info:"ℹ️" };

  // ── RENDER TABS ──
  const renderPending = () => (
    <div>
      {allPending.length===0
        ? <div style={{textAlign:"center",padding:60,color:C.muted,display:"flex",alignItems:"center",justifyContent:"center",gap:8}}><EmoIcon e="📭" size={16}/>Aucune proposition en attente.</div>
        : allPending.map(p=>{
            const isAsso=p.type_prop==="association"; const isTournoi=p.type_prop==="tournoi";
            return (
              <div key={p.id} style={{background:C.card,border:`1px solid ${C.accent}33`,borderRadius:14,padding:20,marginBottom:12}}>
                <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
                  <EmoIcon e={isAsso?"🫂":isTournoi?"🏅":"🎯"} size={20} color={C.accent}/>
                  <div>
                    <div style={{fontWeight:800,fontSize:15}}>{p.nom}</div>
                    <div style={{color:C.muted,fontSize:12}}><EmoIcon e="📍" size={11} style={{verticalAlign:"-2px",marginRight:4}}/>{p.ville}{p.date?" · "+p.date:""} · {isAsso?"Association":isTournoi?"Tournoi":"Bar"}</div>
                  </div>
                  <div style={{marginLeft:"auto",background:PRIO.urgent.bg,border:`1px solid ${PRIO.urgent.border}`,borderRadius:8,padding:"3px 10px",fontSize:11,color:PRIO.urgent.text,display:"inline-flex",alignItems:"center",gap:4}}><EmoIcon e="🔴" size={8} color={PRIO.urgent.text} fill={PRIO.urgent.text}/>Urgent</div>
                </div>
                {(p.description||p.commentaire)&&<p style={{color:"#cbd5e1",fontSize:12,fontStyle:"italic",background:"#111",padding:"8px 12px",borderRadius:8,marginBottom:12}}>"{(p.description||p.commentaire||"").slice(0,150)}"</p>}
                <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                  <Btn variant="success" disabled={valBusy[p.id]} onClick={async()=>{ if(valBusy[p.id])return; setValBusy(b=>({...b,[p.id]:true})); try{ await (isAsso?validerAsso(p):isTournoi?validerTournoi(p):validerBar(p)); } finally { setValBusy(b=>{ const n={...b}; delete n[p.id]; return n; }); } }} style={{fontSize:12}}>{valBusy[p.id]?"…":<EmoText s="✅ Valider & Publier" size={13}/>}</Btn>
                  <Btn variant="danger" onClick={()=>refuser(p.id,p.nom)} style={{fontSize:12}}>❌ Refuser</Btn>
                </div>
              </div>
            );
          })}
    </div>
  );

  const renderBars = () => (
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))",gap:10}}>
      {bars.map(b=>(
        <div key={b.id} style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:14}}>
          <div onClick={()=>{setBarSlug(b.slug);setPage("bar");}} style={{cursor:"pointer",marginBottom:10}}>
            <div style={{fontWeight:700,fontSize:14,display:"flex",alignItems:"center",gap:6}}>{b.nom}{b.verifie&&<EmoIcon e="✅" size={12} color={C.green}/>}</div>
            <div style={{color:C.muted,fontSize:12}}><EmoIcon e="📍" size={11} style={{verticalAlign:"-2px",marginRight:3}}/>{b.ville} · <EmoIcon e="👁" size={11} style={{verticalAlign:"-2px",marginRight:3}}/>{b.vues||0} vues</div>
          </div>
          <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
            <button onClick={()=>db.toggleVerifie(b.slug,!b.verifie).then(()=>{setBars(x=>x.map(y=>y.slug===b.slug?{...y,verifie:!y.verifie}:y));addLog(b.verifie?"Bar dévérifié":"Bar vérifié",b.nom,"info");})} style={{background:b.verifie?"#14532d":"#111",border:`1px solid ${b.verifie?C.green:C.border}`,borderRadius:6,color:b.verifie?C.green:C.muted,cursor:"pointer",fontSize:11,padding:"4px 8px"}}>{b.verifie?<EmoText s="✅ Vérifié" size={11}/>:"Vérifier"}</button>
            <button onClick={()=>setEditBar(b)} style={{background:"#1a1200",border:`1px solid ${C.yellow}44`,borderRadius:6,color:C.yellow,cursor:"pointer",fontSize:11,padding:"4px 8px"}}><EmoIcon e="✏️" size={11} style={{verticalAlign:"-2px",marginRight:4}}/>Éditer</button>
            <button onClick={async()=>{let lat=null,lng=null;try{const q=encodeURIComponent(`${b.adresse||b.nom}, ${b.ville}, France`);const geo=await fetch(`https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=1`);const gd=await geo.json();if(gd?.[0]){lat=parseFloat(gd[0].lat);lng=parseFloat(gd[0].lon);}if(!lat){const q2=encodeURIComponent(`${b.ville}, France`);const geo2=await fetch(`https://nominatim.openstreetmap.org/search?q=${q2}&format=json&limit=1`);const gd2=await geo2.json();if(gd2?.[0]){lat=parseFloat(gd2[0].lat);lng=parseFloat(gd2[0].lon);}}}catch(e){}if(lat){await db.updateBar(b.slug,{lat,lng});setBars(x=>x.map(y=>y.slug===b.slug?{...y,lat,lng}:y));await alerter("✅ GPS mis à jour!");}else{await alerter("❌ Adresse introuvable");}}} style={{background:"#0f1a0f",border:`1px solid ${C.green}44`,borderRadius:6,color:C.green,cursor:"pointer",fontSize:11,padding:"4px 8px"}}><EmoIcon e="📍" size={11} style={{verticalAlign:"-2px",marginRight:4}}/>GPS</button>
            <button onClick={async()=>{if(!(await confirmer("Supprimer ce bar ?", { danger:true })))return;await db.deleteBar(b.slug);setBars(x=>x.filter(y=>y.slug!==b.slug));addLog("Bar supprimé",b.nom,"danger");}} style={{background:"#1a0000",border:`1px solid ${C.red}44`,borderRadius:6,color:C.red,cursor:"pointer",fontSize:11,padding:"4px 8px"}}><EmoIcon e="🗑" size={12}/></button>
          </div>
        </div>
      ))}
    </div>
  );

  const renderAssos = () => (
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))",gap:10}}>
      {associations.map(a=>(
        <div key={a.id} style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:12,padding:14}}>
          <div onClick={()=>{setAssoSlug(a.slug);setPage("asso");}} style={{cursor:"pointer",marginBottom:10}}>
            <div style={{fontWeight:700,fontSize:14}}>{a.nom}</div>
            <div style={{color:C.muted,fontSize:12}}><EmoIcon e="📍" size={11} style={{verticalAlign:"-2px",marginRight:4}}/>{a.ville} · {a.type}</div>
          </div>
          <div style={{display:"flex",gap:5}}>
            <button onClick={()=>setEditAsso(a)} style={{background:"#1a1200",border:`1px solid ${C.yellow}44`,borderRadius:6,color:C.yellow,cursor:"pointer",fontSize:11,padding:"4px 8px"}}><EmoIcon e="✏️" size={11} style={{verticalAlign:"-2px",marginRight:4}}/>Éditer</button>
            <button onClick={async()=>{if(!(await confirmer("Supprimer ?", { danger:true })))return;await db.deleteAssociation(a.slug);setAssociations(x=>x.filter(y=>y.slug!==a.slug));addLog("Asso supprimée",a.nom,"danger");}} style={{background:"#1a0000",border:`1px solid ${C.red}44`,borderRadius:6,color:C.red,cursor:"pointer",fontSize:11,padding:"4px 8px"}}><EmoIcon e="🗑" size={12}/></button>
          </div>
        </div>
      ))}
    </div>
  );

  const renderTournois = () => <AdminTournois tournois={tournois} setTournois={setTournois} setEditTournoi={setEditTournoi} setTournoiSlug={setTournoiSlug} setPage={setPage} addLog={addLog}/>;

  const renderSignalements = () => (
    sigPending.length===0
      ? <div style={{textAlign:"center",padding:60,color:C.muted,display:"flex",alignItems:"center",justifyContent:"center",gap:8}}><EmoIcon e="✅" size={16} color={C.green}/>Aucun signalement actif.</div>
      : sigPending.map(s=>(
          <div key={s.id} style={{background:C.card,border:`1px solid ${C.red}44`,borderRadius:14,padding:18,marginBottom:12}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8}}>
              <div>
                <div style={{fontWeight:800,fontSize:15,color:C.red,display:"flex",alignItems:"center",gap:6}}><EmoIcon e="⚠️" size={14} color={C.red}/>{s.type==="bug" ? "🐛 Bug signalé" : s.bar_nom}</div>
                <div style={{color:C.muted,fontSize:12}}>{s.type} · {new Date(s.date).toLocaleDateString("fr-FR")}</div>
              </div>
              <div style={{background:PRIO.urgent.bg,border:`1px solid ${PRIO.urgent.border}`,borderRadius:8,padding:"3px 10px",fontSize:11,color:PRIO.urgent.text,display:"inline-flex",alignItems:"center",gap:4}}><EmoIcon e="🔴" size={8} color={PRIO.urgent.text} fill={PRIO.urgent.text}/>Urgent</div>
            </div>
            <p style={{color:"#cbd5e1",fontSize:13,background:"#111",padding:"10px 14px",borderRadius:10,marginBottom:12}}>{s.message}</p>
            <div style={{display:"flex",gap:8}}>
              {s.type!=="bug" && <Btn variant="ghost" onClick={()=>{setBarSlug(s.bar_slug);setPage("bar");}} style={{fontSize:12}}>👁 Voir le bar</Btn>}
              <Btn variant="success" onClick={async()=>{await db.updateSignalement(s.id,{traite:true});setSignalements(x=>x.map(y=>y.id===s.id?{...y,traite:true}:y));addLog("Signalement traité",s.bar_nom,"success");}} style={{fontSize:12}}>✅ Marquer traité</Btn>
            </div>
          </div>
        ))
  );

  const renderDashboard = () => {
    const weekAgo = Date.now() - 7*24*60*60*1000;
    const nouveauxJoueurs = joueursList.filter(x=>x.date_inscription&&new Date(x.date_inscription).getTime()>weekAgo).sort((a,b)=>new Date(b.date_inscription)-new Date(a.date_inscription));

    return (
    <div style={{display:"flex",flexDirection:"column",gap:24}}>
      {/* KPI Cards */}
      <div>
        <div style={{fontSize:13,color:C.muted,fontWeight:700,letterSpacing:1,marginBottom:12}}><EmoText s="📊 INDICATEURS CLÉS" size={13} gap={6}/></div>
        <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
          <AdminKpiCard icon="⏳" label="En attente" count={allPending.length} prio={allPending.length>0?"urgent":"normal"} onClick={()=>setTab("pending")}/>
          <AdminKpiCard icon="💬" label="Avis à modérer" count={avisCount} prio={avisCount>0?"important":"normal"} onClick={()=>setTab("avismod")}/>
          <AdminKpiCard icon="⚠️" label="Signalements" count={sigPending.length} prio={sigPending.length>0?"urgent":"normal"} onClick={()=>setTab("signalements")}/>
          <AdminKpiCard icon="👥" label="Total joueurs" count={stats.totalJoueurs} prio="normal" onClick={()=>setTab("joueurs")}/>
          <AdminKpiCard icon="🆕" label="Nouveaux (7j)" count={stats.nouveauxJoueurs} prio={stats.nouveauxJoueurs>0?"important":"normal"} onClick={()=>setKpiDetail("nouveaux")}/>
          <AdminKpiCard icon="🍺" label="Présences en bar (jour)" count={stats.connexionsJour} prio={stats.connexionsJour>0?"important":"normal"} onClick={()=>setKpiDetail("connexions")}/>
          <AdminKpiCard icon="🎯" label="Matchs joués (jour)" count={stats.matchsJour} prio={stats.matchsJour>0?"important":"normal"} onClick={()=>setKpiDetail("matchsJour")}/>
          <AdminKpiCard icon="📅" label="Matchs joués (semaine)" count={stats.matchsSemaine} prio={stats.matchsSemaine>0?"important":"normal"} onClick={()=>setKpiDetail("matchsSemaine")}/>
          <AdminKpiCard icon="🎯" label="Bars référencés" count={bars.length} prio="normal"/>
          <AdminKpiCard icon="🫂" label="Associations" count={associations.length} prio="normal"/>
          <AdminKpiCard icon="🏅" label="Tournois" count={tournois.length} prio="normal"/>
        </div>
      </div>

      {/* Modal détail KPI */}
      {kpiDetail && (
        <div style={{position:"fixed",inset:0,background:"#000000cc",zIndex:9999,display:"flex",alignItems:"center",justifyContent:"center",padding:16}} onClick={()=>setKpiDetail(null)}>
          <div style={{background:"#111",border:`1px solid ${C.border}`,borderRadius:18,padding:24,maxWidth:520,width:"100%",maxHeight:"80vh",overflowY:"auto",position:"relative"}} onClick={e=>e.stopPropagation()}>
            <button onClick={()=>setKpiDetail(null)} style={{position:"absolute",top:14,right:14,background:"#222",border:`1px solid ${C.border}`,color:C.muted,borderRadius:8,padding:"4px 10px",cursor:"pointer",fontSize:13}}><X size={18}/></button>

            {kpiDetail==="nouveaux" && (<>
              <div style={{fontSize:15,fontWeight:800,marginBottom:16,display:"flex",alignItems:"center",gap:8}}>
                <EmoIcon e="🆕" size={15} color="#f59e0b"/><span>Nouveaux joueurs (7 derniers jours)</span>
                <span style={{background:"#f59e0b22",color:"#f59e0b",borderRadius:8,padding:"2px 10px",fontSize:12,fontWeight:700,marginLeft:4}}>{nouveauxJoueurs.length}</span>
              </div>
              {nouveauxJoueurs.length===0 ? (
                <div style={{textAlign:"center",padding:40,color:C.muted}}>Aucun nouveau joueur cette semaine</div>
              ) : nouveauxJoueurs.map(j=>(
                <div key={j.id} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 0",borderBottom:`1px solid ${C.border}`}}>
                  {j.photo
                    ? <img src={j.photo} style={{width:38,height:38,borderRadius:"50%",objectFit:"cover",border:`1px solid ${C.border}`}}/>
                    : <div style={{width:38,height:38,borderRadius:"50%",background:C.card,display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,border:`1px solid ${C.border}`}}><EmoIcon e="👤" size={18} color={C.muted}/></div>
                  }
                  <div style={{flex:1}}>
                    <div style={{fontWeight:700,fontSize:14}}>{j.pseudo}</div>
                    <div style={{fontSize:11,color:C.muted}}>{j.email||"—"} · {j.ville||"Ville non renseignée"}</div>
                  </div>
                  <div style={{textAlign:"right"}}>
                    <div style={{fontSize:12,color:"#f59e0b",fontWeight:700,display:"flex",alignItems:"center",justifyContent:"flex-end",gap:4}}><EmoIcon e="💎" size={11}/>{j.drix} DRIX</div>
                    <div style={{fontSize:10,color:C.muted}}>{j.date_inscription ? new Date(j.date_inscription).toLocaleDateString("fr-FR") : "—"}</div>
                  </div>
                </div>
              ))}
            </>)}

            {kpiDetail==="connexions" && (<>
              <div style={{fontSize:15,fontWeight:800,marginBottom:4,display:"flex",alignItems:"center",gap:8}}>
                <EmoIcon e="📡" size={15} color="#f59e0b"/><span>Connexions aujourd'hui</span>
                <span style={{background:"#f59e0b22",color:"#f59e0b",borderRadius:8,padding:"2px 10px",fontSize:12,fontWeight:700,marginLeft:4}}>{stats.connexionsJour}</span>
              </div>
              <div style={{fontSize:11,color:C.muted,marginBottom:16}}>Joueurs uniques connectés ce jour · Se raffraîchit toutes les 30 sec</div>
              {connexionsDetail.length===0 ? (
                <div style={{textAlign:"center",padding:40,color:C.muted}}>Chargement…</div>
              ) : connexionsDetail.map(j=>(
                <div key={j.joueur_id} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 0",borderBottom:`1px solid ${C.border}`}}>
                  {j.photo
                    ? <img src={j.photo} style={{width:36,height:36,borderRadius:"50%",objectFit:"cover",border:`1px solid ${C.border}`}}/>
                    : <div style={{width:36,height:36,borderRadius:"50%",background:C.card,display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,border:`1px solid ${C.border}`}}><EmoIcon e="👤" size={16} color={C.muted}/></div>
                  }
                  <div style={{flex:1}}>
                    <div style={{fontWeight:700,fontSize:14}}>{j.pseudo||j.joueur_id}</div>
                    <div style={{fontSize:11,color:C.muted}}>{j.ville||""}</div>
                  </div>
                  <div style={{fontSize:11,color:"#10b981",fontWeight:600,display:"flex",alignItems:"center",gap:4}}><EmoIcon e="🟢" size={9} color="#10b981" fill="#10b981"/>Aujourd'hui</div>
                </div>
              ))}
            </>)}

            {(kpiDetail==="matchsJour" || kpiDetail==="matchsSemaine") && (() => {
              const sd0 = new Date(); sd0.setHours(0,0,0,0);
              const liste = kpiDetail==="matchsJour" ? matchsRecents.filter(m=>(m.date||0) >= sd0.getTime()) : matchsRecents;
              return (<>
                <div style={{fontSize:15,fontWeight:800,marginBottom:4,display:"flex",alignItems:"center",gap:8}}>
                  <EmoIcon e="🎯" size={15} color="#f59e0b"/><span>{kpiDetail==="matchsJour" ? "Matchs joués aujourd'hui" : "Matchs joués cette semaine (depuis lundi)"}</span>
                  <span style={{background:"#f59e0b22",color:"#f59e0b",borderRadius:8,padding:"2px 10px",fontSize:12,fontWeight:700,marginLeft:4}}>{liste.length}</span>
                </div>
                <div style={{fontSize:11,color:C.muted,marginBottom:16}}>Duels terminés (DRIX) · les plus récents d'abord</div>
                {liste.length===0
                  ? <div style={{textAlign:"center",padding:40,color:C.muted}}>Aucun match joué sur cette période</div>
                  : liste.map(m=>{
                      const cGagne = m.gagnant_id && m.gagnant_id===m.challenger_id;
                      const dGagne = m.gagnant_id && m.gagnant_id===m.defie_id;
                      return (
                        <div key={m.id} style={{display:"flex",alignItems:"center",gap:10,padding:"10px 0",borderBottom:`1px solid ${C.border}`}}>
                          <div style={{flex:1,minWidth:0}}>
                            <div style={{fontWeight:700,fontSize:14,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
                              <span style={{color:cGagne?"#10b981":C.text}}>{m.challenger_pseudo||"?"}</span>
                              <span style={{color:C.muted,margin:"0 6px",fontWeight:400}}>vs</span>
                              <span style={{color:dGagne?"#10b981":C.text}}>{m.defie_pseudo||"?"}</span>
                            </div>
                            <div style={{fontSize:11,color:C.muted}}>{m.mode||"duel"} · {(m.manches||1)>1 ? `Premier à ${m.manches}` : "1 manche"} · {m.date?new Date(m.date).toLocaleString("fr-FR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"—"}</div>
                          </div>
                          <div style={{textAlign:"right",whiteSpace:"nowrap"}}>
                            <div style={{fontSize:9,color:C.muted,letterSpacing:.5}}>MOY.</div>
                            <div style={{fontWeight:800,fontSize:14}}>{Math.round(m.score_challenger||0)} <span style={{color:C.muted,fontWeight:400}}>–</span> {Math.round(m.score_defie||0)}</div>
                          </div>
                        </div>
                      );
                    })}
              </>);
            })()}
          </div>
        </div>
      )}

      {/* Analytics */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(300px,1fr))",gap:16}}>
        {/* Plateforme */}
        <div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:20}}>
          <div style={{fontSize:13,color:C.accent,fontWeight:700,letterSpacing:.5,marginBottom:16}}><EmoText s="📈 ANALYTICS PLATEFORME" size={13} gap={6}/></div>
          {[
            ["🎯 Bars", bars.length, `${bars.filter(b=>b.verifie).length} vérifiés`],
            ["🫂 Associations", associations.length, `${associations.length} actives`],
            ["🏅 Tournois", tournois.length, `${tournois.filter(t=>new Date(t.date)>new Date()).length} à venir`],
            ["👥 Joueurs", stats.totalJoueurs, `${stats.nouveauxJoueurs} nouveaux cette semaine`],
            ["⏳ Propositions", allPending.length, `en attente de validation`],
          ].map(([label, count, sub])=>(
            <div key={label} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 0",borderBottom:`1px solid ${C.border}`}}>
              <div>
                <div style={{fontSize:13,fontWeight:600}}><EmoText s={label} size={13} gap={6}/></div>
                <div style={{fontSize:11,color:C.muted}}>{sub}</div>
              </div>
              <div style={{fontSize:22,fontWeight:900,color:C.text}}>{count}</div>
            </div>
          ))}
        </div>

        {/* Sécurité */}
        <div style={{background:C.card,border:`1px solid ${C.red}33`,borderRadius:16,padding:20}}>
          <div style={{fontSize:13,color:C.red,fontWeight:700,letterSpacing:.5,marginBottom:16}}><EmoText s="🔒 SÉCURITÉ" size={13} gap={6}/></div>
          {[
            { label:"Signalements actifs", count:sigPending.length, prio:sigPending.length>0?"urgent":"normal" },
            { label:"Avis en attente", count:avisCount, prio:avisCount>3?"important":"normal" },
            { label:"Propositions non traitées", count:allPending.length, prio:allPending.length>0?"important":"normal" },
          ].map(sec=>(
            <div key={sec.label} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 0",borderBottom:`1px solid ${C.border}`}}>
              <div style={{fontSize:13,fontWeight:600}}>{sec.label}</div>
              <div style={{background:PRIO[sec.prio].bg,color:PRIO[sec.prio].text,border:`1px solid ${PRIO[sec.prio].border}44`,borderRadius:8,padding:"2px 10px",fontSize:12,fontWeight:700}}>
                {sec.count} {PRIO[sec.prio].label.split(" ")[0]}
              </div>
            </div>
          ))}
          <div style={{marginTop:14,padding:12,background:"#0f1a0f",borderRadius:10,border:`1px solid ${C.green}22`}}>
            <div style={{fontSize:12,color:C.green,fontWeight:600}}><EmoText s="🛡️ Statut global" size={12}/></div>
            <div style={{fontSize:11,color:C.muted,marginTop:4}}>{totalUrgent===0?"Plateforme saine — aucune urgence.":`${totalUrgent} élément(s) nécessitent attention.`}</div>
          </div>
        </div>

        {/* Actions rapides */}
        <div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:20}}>
          <div style={{fontSize:13,color:C.yellow,fontWeight:700,letterSpacing:.5,marginBottom:16}}><EmoText s="⚡ ACTIONS RAPIDES" size={13} gap={6}/></div>
          {[
            {icon:"➕",label:"Ajouter un bar",color:C.accent,action:()=>setPage("proposer")},
            {icon:"🏅",label:"Ajouter un tournoi",color:C.yellow,action:()=>setPage("proposer-tournoi")},
            {icon:"🫂",label:"Ajouter une association",color:"#a78bfa",action:()=>setPage("proposer-asso")},
            {icon:"👤",label:"Gérer les joueurs",color:C.blue,action:()=>setTab("joueurs")},
            {icon:"⏳",label:`Voir les ${allPending.length} propositions`,color:allPending.length>0?C.red:C.muted,action:()=>setTab("pending")},
            {icon:"⚠️",label:`Signalements (${sigPending.length})`,color:sigPending.length>0?C.red:C.muted,action:()=>setTab("signalements")},
          ].map(a=>(
            <button key={a.label} onClick={a.action} style={{width:"100%",background:"#0f0f0f",border:`1px solid ${C.border}`,borderRadius:10,padding:"10px 14px",cursor:"pointer",display:"flex",alignItems:"center",gap:10,marginBottom:8,color:a.color,fontWeight:600,fontSize:13,textAlign:"left",transition:"background .15s"}}
              onMouseEnter={e=>e.currentTarget.style.background="#1a1a1a"}
              onMouseLeave={e=>e.currentTarget.style.background="#0f0f0f"}>
              <EmoIcon e={a.icon} size={16} style={{verticalAlign:"-2px",marginRight:5}}/>{a.label}
            </button>
          ))}
        </div>
      </div>

      {/* Logs récents */}
      <div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:16,padding:20}}>
        <div style={{fontSize:13,color:C.muted,fontWeight:700,letterSpacing:.5,marginBottom:14}}><EmoText s="📜 ACTIVITÉ RÉCENTE (session)" size={13} gap={6}/></div>
        {adminLogs.length===0
          ? <div style={{textAlign:"center",color:C.muted,padding:30,fontSize:13}}>Aucune action effectuée dans cette session.</div>
          : adminLogs.slice(0,10).map(log=>(
              <div key={log.id} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 0",borderBottom:`1px solid ${C.border}`}}>
                <EmoIcon e={LOG_ICONS[log.type]||"ℹ️"} size={16}/>
                <div style={{flex:1}}>
                  <span style={{fontWeight:600,fontSize:13}}>{log.action}</span>
                  <span style={{color:C.muted,fontSize:12}}> — {log.cible}</span>
                </div>
                <span style={{fontSize:11,color:C.muted,whiteSpace:"nowrap"}}>{log.date}</span>
              </div>
            ))}
      </div>
    </div>
  );};

  const renderLogs = () => (
    <div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
        <div style={{fontSize:13,color:C.muted}}>Historique des actions admin</div>
        {adminLogs.length>0&&<button onClick={viderLogs} style={{background:"#1a0000",color:C.red,border:`1px solid ${C.red}44`,borderRadius:8,padding:"6px 12px",cursor:"pointer",fontSize:12}}><EmoIcon e="🗑" size={12} style={{verticalAlign:"-2px",marginRight:4}}/>Vider</button>}
      </div>
      {adminLogs.length===0
        ? <div style={{textAlign:"center",padding:60,color:C.muted}}>Aucune action enregistrée.</div>
        : adminLogs.map(log=>(
            <div key={log.id} style={{background:C.card,border:`1px solid ${LOG_COLORS[log.type]||C.border}33`,borderRadius:12,padding:"14px 18px",marginBottom:8,display:"flex",alignItems:"center",gap:14}}>
              <EmoIcon e={LOG_ICONS[log.type]||"ℹ️"} size={20}/>
              <div style={{flex:1}}>
                <div style={{fontWeight:700,fontSize:14,color:LOG_COLORS[log.type]||C.text}}>{log.action}</div>
                <div style={{fontSize:12,color:C.muted}}>Cible : {log.cible}</div>
              </div>
              <div style={{fontSize:11,color:C.muted,textAlign:"right"}}>
                <div>{log.admin_pseudo||"Admin"}</div>
                <div>{typeof log.date==="number"?new Date(log.date).toLocaleString("fr-FR"):log.date}</div>
              </div>
            </div>
          ))}
    </div>
  );

  // ── DEMANDES CLUBS (présidents) ──
  const renderBarsAjoutes = () => (
    <div>
      {barsAjoutes.length === 0 ? (
        <div style={{ textAlign:"center", padding:60, color:C.muted }}>
          <div style={{ marginBottom:12,display:"flex",justifyContent:"center" }}><EmoIcon e="🍺" size={40} color={C.muted}/></div>
          <p>Aucun bar ajouté par des utilisateurs pour l'instant.</p>
        </div>
      ) : (
        <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
          <div style={{ fontSize:12, color:C.muted, marginBottom:4 }}>
            {barsAjoutes.length} bar{barsAjoutes.length>1?"s":""} ajouté{barsAjoutes.length>1?"s":""} directement par des utilisateurs — vérification possible via l'onglet <EmoIcon e="🎯" size={11} style={{verticalAlign:"-2px",margin:"0 2px"}}/>Bars.
          </div>
          {barsAjoutes.map(p => (
            <div key={p.id} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, padding:16 }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:12 }}>
                <div>
                  <div style={{ fontWeight:700, fontSize:15, marginBottom:4 }}><EmoIcon e="🍺" size={14} style={{verticalAlign:"-2px",marginRight:5}}/>{p.nom} <span style={{ color:C.muted, fontWeight:400, fontSize:13 }}>— {p.ville}</span></div>
                  {p.commentaire && <div style={{ fontSize:12, color:C.muted, lineHeight:1.6 }}>{p.commentaire}</div>}
                  <div style={{ fontSize:11, color:"#374151", marginTop:6 }}>{new Date(p.date).toLocaleDateString("fr", { day:"2-digit", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit" })}</div>
                </div>
                <span style={{ background:"#22c55e18", color:"#22c55e", border:"1px solid #22c55e33", borderRadius:20, padding:"3px 10px", fontSize:11, fontWeight:700, flexShrink:0 }}><EmoText s="✅ Ajouté" size={10}/></span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderDemandes = () => (
    <div>
      {demandesClubs.length === 0 ? (
        <div style={{ textAlign:"center", padding:60, color:C.muted }}>
          <div style={{ marginBottom:12,display:"flex",justifyContent:"center" }}><EmoIcon e="👑" size={40} color={C.muted}/></div>
          <div>Aucune demande de club reçue.</div>
        </div>
      ) : (
        <>
          {/* En attente */}
          {demandesClubsPending.length > 0 && (
            <div style={{ marginBottom:24 }}>
              <div style={{ fontSize:11, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:1, marginBottom:12 }}>
                <EmoIcon e="⏳" size={11} style={{verticalAlign:"-2px",marginRight:4}}/>En attente — {demandesClubsPending.length} demande{demandesClubsPending.length>1?"s":""}
              </div>
              {demandesClubsPending.map(p => {
                const lines = (p.commentaire||"").split("\n");
                const club = lines[0]?.replace("Club: ","") || p.ville || "";
                const role = lines[1]?.replace("Rôle: ","") || "";
                const tel  = lines[2]?.replace("Tél: ","") || "";
                const msg  = lines.slice(4).join("\n").trim();
                return (
                  <div key={p.id} style={{ background:"linear-gradient(135deg,#7c3aed0a,#f9731608)", border:"1px solid #7c3aed44", borderRadius:16, padding:20, marginBottom:12 }}>
                    <div style={{ display:"flex", alignItems:"flex-start", gap:14, marginBottom:14 }}>
                      <div style={{ width:46, height:46, borderRadius:12, background:"#7c3aed22", border:"1px solid #7c3aed44", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}><EmoIcon e="👑" size={22} color="#a78bfa"/></div>
                      <div style={{ flex:1 }}>
                        <div style={{ fontWeight:800, fontSize:16, marginBottom:3 }}>{p.nom}</div>
                        <div style={{ color:"#a78bfa", fontWeight:600, fontSize:13, marginBottom:2 }}>{role}</div>
                        <div style={{ color:C.muted, fontSize:12 }}><EmoIcon e="🏛️" size={11} style={{verticalAlign:"-2px",marginRight:4}}/>{club}</div>
                      </div>
                      <div style={{ background:"#ef444420", border:"1px solid #ef444440", borderRadius:8, padding:"3px 10px", fontSize:11, color:C.red, fontWeight:700, flexShrink:0,display:"inline-flex",alignItems:"center",gap:4 }}><EmoIcon e="🔴" size={8} color={C.red} fill={C.red}/>Nouveau</div>
                    </div>
                    <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:14 }}>
                      {tel && (
                        <div style={{ background:"#ffffff08", borderRadius:10, padding:"10px 12px" }}>
                          <div style={{ fontSize:10, color:C.muted, marginBottom:3, fontWeight:600, textTransform:"uppercase", letterSpacing:.5 }}><EmoText s="📞 Téléphone" size={10} gap={4}/></div>
                          <div style={{ fontWeight:600, fontSize:13 }}>{tel}</div>
                        </div>
                      )}
                      <div style={{ background:"#ffffff08", borderRadius:10, padding:"10px 12px" }}>
                        <div style={{ fontSize:10, color:C.muted, marginBottom:3, fontWeight:600, textTransform:"uppercase", letterSpacing:.5 }}><EmoText s="📅 Date" size={10} gap={4}/></div>
                        <div style={{ fontWeight:600, fontSize:13 }}>{p.date ? new Date(p.date).toLocaleDateString("fr-FR") : "—"}</div>
                      </div>
                    </div>
                    {msg && (
                      <div style={{ background:"#111", borderRadius:10, padding:"10px 14px", marginBottom:14, borderLeft:"3px solid #7c3aed" }}>
                        <div style={{ fontSize:10, color:C.muted, marginBottom:4, fontWeight:600, textTransform:"uppercase", letterSpacing:.5 }}><EmoText s="💬 Message" size={10} gap={4}/></div>
                        <p style={{ color:"#cbd5e1", fontSize:13, lineHeight:1.7, margin:0 }}>{msg}</p>
                      </div>
                    )}
                    <div style={{ display:"flex", gap:8 }}>
                      <button onClick={async()=>{ await db.updateProposition(p.id,{statut:"publie"}); setPropositions(x=>x.map(y=>y.id===p.id?{...y,statut:"publie"}:y)); addLog("Demande club acceptée",p.nom,"success"); }}
                        style={{ flex:1, background:"#14532d", color:C.green, border:`1px solid ${C.green}44`, borderRadius:10, padding:"11px", fontWeight:700, fontSize:13, cursor:"pointer" }}>
                        <EmoIcon e="✅" size={13} style={{verticalAlign:"-2px",marginRight:5}}/>Accepter
                      </button>
                      <button onClick={()=>refuser(p.id,p.nom)}
                        style={{ flex:1, background:"#1a0000", color:C.red, border:`1px solid ${C.red}44`, borderRadius:10, padding:"11px", fontWeight:700, fontSize:13, cursor:"pointer" }}>
                        <EmoIcon e="❌" size={13} style={{verticalAlign:"-2px",marginRight:5}}/>Refuser
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {/* Traitées */}
          {demandesClubs.filter(p=>p.statut!=="en_attente").length > 0 && (
            <div>
              <div style={{ fontSize:11, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:1, marginBottom:12 }}><EmoText s="✅ Traitées" size={11} gap={4}/></div>
              {demandesClubs.filter(p=>p.statut!=="en_attente").map(p => {
                const lines = (p.commentaire||"").split("\n");
                const club = lines[0]?.replace("Club: ","") || p.ville || "";
                const role = lines[1]?.replace("Rôle: ","") || "";
                return (
                  <div key={p.id} style={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:12, padding:"14px 16px", marginBottom:8, display:"flex", alignItems:"center", gap:12, opacity:0.65 }}>
                    <EmoIcon e="👑" size={20} color="#a78bfa"/>
                    <div style={{ flex:1 }}>
                      <span style={{ fontWeight:700, fontSize:14 }}>{p.nom}</span>
                      <span style={{ color:C.muted, fontSize:12, marginLeft:8 }}>· {role} · {club}</span>
                    </div>
                    <span style={{ fontSize:11, fontWeight:700, color:p.statut==="publie"?C.green:C.red }}>
                      {p.statut==="publie"?<EmoText s="✅ Acceptée" size={11}/>:<EmoText s="❌ Refusée" size={11}/>}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );

  const markContactLu = async (id) => {
    await db.updateProposition(id, { statut: "lu" }).catch(()=>{});
    setPropositions(x => x.map(p => p.id===id ? {...p, statut:"lu"} : p));
  };

  const renderContacts = () => (
    <div>
      {contacts.length === 0 ? (
        <div style={{ textAlign:"center", padding:60, color:C.muted,display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}><EmoIcon e="📭" size={16}/>Aucun message reçu.</div>
      ) : (
        <>
          <div style={{ marginBottom:16, display:"flex", alignItems:"center", gap:10 }}>
            <span style={{ fontWeight:800, fontSize:16, color:C.text }}><EmoText s="✉️ Messages reçus" size={16}/></span>
            {contactsNonLus.length > 0 && (
              <span style={{ background:`${C.accent}22`, border:`1px solid ${C.accent}`, borderRadius:8, padding:"2px 10px", fontSize:12, fontWeight:700, color:C.accent }}>
                {contactsNonLus.length} non lu{contactsNonLus.length>1?"s":""}
              </span>
            )}
          </div>
          {contacts.map(p => {
            const isNonLu = p.statut === "non_lu";
            const sujet = p.commentaire?.startsWith("[") ? p.commentaire.match(/^\[([^\]]*)\]/)?.[1] || "" : "";
            const message = p.commentaire?.startsWith("[") ? p.commentaire.replace(/^\[[^\]]*\]\n?/, "") : p.commentaire || "";
            const dateStr = p.date ? new Date(typeof p.date==="number"?p.date:parseInt(p.date)).toLocaleString("fr-FR",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}) : "—";
            return (
              <div key={p.id} style={{
                background: isNonLu ? `linear-gradient(135deg,${C.accent}10,#111)` : C.card,
                border: `1px solid ${isNonLu ? C.accent+"55" : C.border}`,
                borderRadius:14, padding:"16px 18px", marginBottom:10,
                boxShadow: isNonLu ? `0 0 20px ${C.accent}12` : "none",
              }}>
                <div style={{ display:"flex", alignItems:"flex-start", gap:12, marginBottom:10 }}>
                  <div style={{ width:40, height:40, borderRadius:12, background:`${C.accent}18`, border:`1px solid ${C.accent}33`, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}><EmoIcon e="✉️" size={18} color={C.accent}/></div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap", marginBottom:2 }}>
                      <span style={{ fontWeight:800, fontSize:15, color:C.text }}>{p.nom}</span>
                      {isNonLu && <span style={{ background:C.accent, borderRadius:6, padding:"1px 8px", fontSize:10, fontWeight:700, color:"#fff" }}>NOUVEAU</span>}
                    </div>
                    <div style={{ color:C.muted, fontSize:12 }}><EmoIcon e="📧" size={11} style={{verticalAlign:"-2px",marginRight:3}}/>{p.ville} · <EmoIcon e="🕒" size={11} style={{verticalAlign:"-2px",marginRight:3}}/>{dateStr}</div>
                    {sujet && <div style={{ marginTop:4, color:"#60a5fa", fontSize:12, fontWeight:600 }}><EmoIcon e="📌" size={11} color="#60a5fa" style={{verticalAlign:"-2px",marginRight:4}}/>{sujet}</div>}
                  </div>
                </div>
                <div style={{ background:"#0a0a0a", borderRadius:10, padding:"12px 14px", fontSize:13.5, color:"#cbd5e1", lineHeight:1.7, whiteSpace:"pre-wrap", wordBreak:"break-word" }}>
                  {message}
                </div>
                <div style={{ marginTop:10, display:"flex", gap:8, alignItems:"center" }}>
                  <a href={`mailto:${p.ville}?subject=Re: ${sujet||"DartPoint"}`}
                    style={{ background:"#1a1a2e", border:`1px solid #60a5fa44`, borderRadius:8, padding:"6px 14px", fontSize:12, fontWeight:700, color:"#60a5fa", textDecoration:"none", cursor:"pointer" }}>
                    ↩️ Répondre
                  </a>
                  {isNonLu && (
                    <button onClick={()=>markContactLu(p.id)}
                      style={{ background:"#141a14", border:`1px solid ${C.green}44`, borderRadius:8, padding:"6px 14px", fontSize:12, fontWeight:700, color:C.green, cursor:"pointer" }}>
                      <EmoIcon e="✅" size={12} style={{verticalAlign:"-2px",marginRight:4}}/>Marquer comme lu
                    </button>
                  )}
                  <button onClick={async()=>{
                    if(!(await confirmer(`Supprimer définitivement ce message de ${p.nom} ?`, { danger:true }))) return;
                    try {
                      await sb(`propositions?id=eq.${p.id}`, { method:"DELETE", prefer:"return=minimal" });
                      setPropositions(arr => arr.filter(x => x.id !== p.id));
                      addLog?.("Message supprimé", p.nom, "danger");
                    } catch(e) {
                      await alerter("Erreur : " + e.message);
                    }
                  }}
                    style={{ marginLeft:"auto", background:"#1a0000", border:`1px solid ${C.red}44`, borderRadius:8, padding:"6px 14px", fontSize:12, fontWeight:700, color:C.red, cursor:"pointer" }}>
                    <EmoIcon e="🗑" size={12} style={{verticalAlign:"-2px",marginRight:4}}/>Supprimer
                  </button>
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );

  const TABS = [
    ["dashboard","📊 Dashboard"],
    ["pending",`⏳ En attente${allPending.length>0?` (${allPending.length})`:""}`,allPending.length>0?"urgent":null],
    ["contacts",`✉️ Messages${contactsNonLus.length>0?` (${contactsNonLus.length})`:""}`,contactsNonLus.length>0?"urgent":null],
    ["bars-ajoutes",`🆕 Bars ajoutés${barsAjoutes.length>0?` (${barsAjoutes.length})`:""}`,barsAjoutes.length>0?"important":null],
    ["demandes-clubs",`👑 Clubs${demandesClubsPending.length>0?` (${demandesClubsPending.length})`:""}`,demandesClubsPending.length>0?"urgent":null],
    ["modifications",`✏️ Modifs${modifications.length>0?` (${modifications.length})`:""}`,modifications.length>0?"important":null],
    ["avismod",`💬 Avis${avisCount>0?` (${avisCount})`:""}`,avisCount>0?"important":null],
    ["photomod","📸 Photos",null],
    ["allbars",`🎯 Bars (${bars.length})`],
    ["allassos",`🫂 Assos (${associations.length})`],
    ["alltournois",`🏅 Tournois (${tournois.length})`],
    ["signalements",`⚠️ Signalements${sigPending.length>0?` (${sigPending.length})`:""}`,sigPending.length>0?"urgent":null],
    ["joueurs","👤 Joueurs"],
    ["duels","⚔️ Duels"],
    ["logs",`📜 Logs${adminLogs.length>0?` (${adminLogs.length})`:""}`,null],
  ];

  return (
    <div style={{maxWidth:1100,margin:"0 auto",padding:"0 0 60px"}}>
      {editBar&&<EditBarModal bar={editBar} onSave={u=>{setBars(b=>b.map(x=>x.slug===u.slug?u:x));setEditBar(null);addLog("Bar édité",u.nom,"info");}} onClose={()=>setEditBar(null)}/>}
      {editAsso&&<EditAssoModal asso={editAsso} allBars={bars} onSave={u=>{setAssociations(a=>a.map(x=>x.slug===u.slug?{...x,...u}:x));setEditAsso(null);addLog("Association éditée",u.nom,"info");}} onClose={()=>setEditAsso(null)}/>}
      {editTournoi&&<EditTournoiModal tournoi={editTournoi} onSave={u=>{setTournois(t=>t.map(x=>x.slug===u.slug?u:x));setEditTournoi(null);addLog("Tournoi édité",u.nom,"info");}} onClose={()=>setEditTournoi(null)}/>}

      {/* ── HEADER ── */}
      <div style={{background:"linear-gradient(135deg,#1a0a00,#0f0f0f)",borderBottom:`1px solid ${C.accent}33`,padding:"24px 20px 20px",marginBottom:0}}>
        <div style={{maxWidth:1060,margin:"0 auto"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",flexWrap:"wrap",gap:12,marginBottom:16}}>
            <div>
              <h1 style={{fontWeight:900,fontSize:26,margin:0,display:"flex",alignItems:"center",gap:8}}><EmoIcon e="⚙️" size={24} color={C.accent}/><span style={{background:`linear-gradient(90deg,${C.accent},${C.yellow})`,WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent"}}>Administration</span></h1>
              <p style={{color:C.muted,fontSize:13,marginTop:4}}>Centre de contrôle Dart Point</p>
            </div>
            <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}>
              <button onClick={onLogout} title="Déconnexion admin" style={{background:"#1a0000",border:`1px solid ${C.red}44`,borderRadius:10,padding:"9px 14px",color:C.red,fontWeight:700,fontSize:12,cursor:"pointer",display:"inline-flex",alignItems:"center",gap:6}}><EmoIcon e="🔓" size={13}/>Déconnexion</button>
              <div style={{background:`${C.accent}15`,border:`1px solid ${C.accent}33`,borderRadius:10,padding:"8px 14px",textAlign:"center"}}>
                <div style={{fontSize:11,color:C.muted}}>DATE</div>
                <div style={{fontWeight:700,fontSize:13,color:C.accent}}>{new Date().toLocaleDateString("fr-FR",{day:"2-digit",month:"short",year:"numeric"})}</div>
              </div>
              <div style={{background:`${C.green}15`,border:`1px solid ${C.green}33`,borderRadius:10,padding:"8px 14px",textAlign:"center"}}>
                <div style={{fontSize:11,color:C.muted}}>JOUEURS</div>
                <div style={{fontWeight:700,fontSize:13,color:C.green}}>{stats.totalJoueurs} inscrits</div>
              </div>
              {totalUrgent>0&&<div style={{background:`${C.red}15`,border:`1px solid ${C.red}`,borderRadius:10,padding:"8px 14px",textAlign:"center",animation:"pulse 2s infinite"}}>
                <div style={{fontSize:11,color:C.red}}>URGENCES</div>
                <div style={{fontWeight:900,fontSize:16,color:C.red}}>{totalUrgent}</div>
              </div>}
            </div>
          </div>

          {/* Recherche globale */}
          <div style={{position:"relative"}}>
            <input
              value={globalSearch}
              onChange={e=>{setGlobalSearch(e.target.value);doSearch(e.target.value);}}
              placeholder="🔍 Rechercher un joueur, bar, tournoi, association…"
              style={{width:"100%",background:"#111",border:`1px solid ${C.border}`,borderRadius:12,padding:"12px 16px",color:C.text,fontSize:14,boxSizing:"border-box"}}/>
            {searchResults&&(
              <div style={{position:"absolute",top:"100%",left:0,right:0,background:"#1a1a1a",border:`1px solid ${C.border}`,borderRadius:12,zIndex:100,maxHeight:320,overflowY:"auto",marginTop:4,padding:8}}>
                {["bars","assos","tournois","joueurs"].map(cat=>{
                  const items = searchResults[cat]||[];
                  if(!items.length) return null;
                  const labels = {bars:"🎯 Bars",assos:"🫂 Associations",tournois:"🏅 Tournois",joueurs:"👤 Joueurs"};
                  return (
                    <div key={cat}>
                      <div style={{fontSize:10,color:C.muted,fontWeight:700,letterSpacing:1,padding:"6px 8px"}}>{labels[cat]}</div>
                      {items.slice(0,4).map(item=>(
                        <div key={item.id||item.slug} style={{padding:"8px 12px",borderRadius:8,cursor:"pointer",fontSize:13}} onClick={()=>{
                          setGlobalSearch(""); setSearchResults(null);
                          if(cat==="bars"){setBarSlug(item.slug);setPage("bar");}
                          else if(cat==="assos"){setAssoSlug(item.slug);setPage("asso");}
                          else if(cat==="tournois"){setTournoiSlug(item.slug);setPage("tournoi-detail");}
                          else setTab("joueurs");
                        }}
                          onMouseEnter={e=>e.currentTarget.style.background="#2a2a2a"}
                          onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                          <span style={{fontWeight:600}}>{item.nom||item.pseudo}</span>
                          <span style={{color:C.muted,fontSize:11,marginLeft:8}}><EmoIcon e="📍" size={10} style={{verticalAlign:"-1px",marginRight:3}}/>{item.ville||`${item.drix??1000} DRIX`}</span>
                        </div>
                      ))}
                    </div>
                  );
                })}
                {Object.values(searchResults).every(a=>!a.length)&&<div style={{textAlign:"center",padding:20,color:C.muted,fontSize:13}}>Aucun résultat</div>}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── TABS ── */}
      <div style={{background:"#111",borderBottom:`1px solid ${C.border}`,position:"sticky",top:0,zIndex:50}}>
        <div style={{maxWidth:1060,margin:"0 auto",padding:"0 20px",overflowX:"auto",display:"flex",gap:4,paddingTop:8,paddingBottom:8}}>
          {TABS.map(([t,l,prio])=>(
            <button key={t} onClick={()=>setTab(t)} style={{...tabBtn(t),position:"relative",flexShrink:0}}>
              <EmoText s={l}/>
              {prio&&<span style={{position:"absolute",top:-4,right:-4,width:8,height:8,borderRadius:"50%",background:PRIO[prio].border,display:"block"}}/>}
            </button>
          ))}
        </div>
      </div>

      {/* ── CONTENT ── */}
      <div style={{maxWidth:1060,margin:"0 auto",padding:"24px 20px"}}>
        {loading ? <Spinner/>
          : tab==="dashboard"       ? renderDashboard()
          : tab==="pending"         ? renderPending()
          : tab==="contacts"        ? renderContacts()
          : tab==="bars-ajoutes"    ? renderBarsAjoutes()
          : tab==="demandes-clubs"  ? renderDemandes()
          : tab==="modifications"    ? (
            <div style={{ padding:"0 20px" }}>
              <h2 style={{ fontWeight:800, fontSize:18, marginBottom:16, color:C.accent }}><EmoText s="✏️ Historique des modifications" size={17}/></h2>
              {modifications.length === 0 ? (
                <div style={{ textAlign:"center", padding:40, color:C.muted }}>Aucune modification enregistrée</div>
              ) : (
                <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
                  {modifications.map(m => {
                    const isBar = m.type_prop==="modif_bar";
                    const date = m.date ? new Date(m.date).toLocaleString("fr-FR",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}) : "—";
                    return (
                      <div key={m.id} style={{ background:C.card, border:`1px solid ${isBar?C.accent+"44":"#a78bfa44"}`, borderRadius:12, padding:"14px 16px" }}>
                        <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:6, flexWrap:"wrap" }}>
                          <EmoIcon e={isBar?"🍺":"🫂"} size={16} color={isBar?C.accent:"#a78bfa"}/>
                          <span style={{ fontWeight:800, fontSize:14, color:C.text }}>{m.nom}</span>
                          <span style={{ fontSize:11, color:C.muted,display:"inline-flex",alignItems:"center",gap:3 }}><EmoIcon e="📍" size={10}/>{m.ville}</span>
                          <span style={{ marginLeft:"auto", fontSize:11, color:C.muted }}>{date}</span>
                          <span style={{ background:isBar?C.accent+"22":"#a78bfa22", border:`1px solid ${isBar?C.accent+"44":"#a78bfa44"}`, borderRadius:20, padding:"2px 10px", fontSize:10, fontWeight:700, color:isBar?C.accent:"#a78bfa" }}>
                            {isBar?"BAR":"ASSO"}
                          </span>
                        </div>
                        {/* La trace tient sur deux lignes : qui a modifié quoi, puis les ANCIENNES
                            valeurs. Sans `pre-wrap` la seconde ligne se collait à la première et
                            devenait illisible — or c'est elle qui permet de restaurer une fiche. */}
                        {(() => {
                          const lignes = String(m.commentaire || "").split(/\r?\n/);
                          const tete = lignes[0];
                          const avant = lignes.slice(1).join("\n");
                          return (
                            <>
                              <p style={{ fontSize:12, color:C.muted, margin:0, lineHeight:1.6 }}>{tete}</p>
                              {avant && (
                                <details style={{ marginTop:6 }}>
                                  <summary style={{ fontSize:11.5, color:C.yellow, cursor:"pointer", fontWeight:700 }}>Voir les valeurs d&apos;avant</summary>
                                  <pre style={{ fontSize:11, color:C.text, background:"#0f0f0f", border:`1px solid ${C.border}`, borderRadius:8,
                                    padding:"9px 11px", marginTop:6, whiteSpace:"pre-wrap", wordBreak:"break-word", fontFamily:"inherit" }}>{avant}</pre>
                                </details>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )
          : tab==="avismod"         ? <AvisAdminSection/>
          : tab==="photomod"        ? <AdminPhotos/>
          : tab==="allbars"     ? renderBars()
          : tab==="allassos"    ? renderAssos()
          : tab==="alltournois" ? renderTournois()
          : tab==="signalements"? renderSignalements()
          : tab==="joueurs"     ? <AdminJoueurs addLog={addLog}/>
          : tab==="duels"       ? <AdminDuels addLog={addLog}/>
          : tab==="logs"        ? renderLogs()
          : null}
      </div>
    </div>
  );
};

// ── BADGES RECAP MODAL ────────────────────────────────────────────────────────
const BadgesRecapModal = ({ badges, onClose, setPage }) => (
  <div style={{ position:"fixed",inset:0,background:"#000c",zIndex:1000,display:"flex",alignItems:"center",justifyContent:"center",padding:20 }} onClick={onClose}>
    <div style={{ background:"#1a1a1a",border:"1px solid #fbbf2466",borderRadius:20,padding:28,maxWidth:380,width:"100%",textAlign:"center" }} onClick={e=>e.stopPropagation()}>
      <div style={{ marginBottom:8,display:"flex",justifyContent:"center" }}><EmoIcon e="🏅" size={40} color={C.yellow}/></div>
      <h2 style={{ fontWeight:900, fontSize:20, color:"#fbbf24", marginBottom:4 }}>Badge{badges.length>1?"s":""} débloqué{badges.length>1?"s":""}!</h2>
      <p style={{ color:"#94a3b8", fontSize:13, marginBottom:20 }}>Félicitations !</p>
      <div style={{ display:"flex", flexDirection:"column", gap:10, marginBottom:24 }}>
        {badges.map(b=>(
          <div key={b.id} style={{ background:b.couleur+"18", border:`1px solid ${b.couleur}44`, borderRadius:12, padding:"12px 16px", display:"flex", alignItems:"center", gap:12 }}>
            <span style={{ fontSize:28 }}>{b.emoji}</span>
            <div style={{ textAlign:"left" }}>
              <div style={{ fontWeight:700, fontSize:14, color:b.couleur }}>{b.nom}</div>
              <div style={{ fontSize:11, color:"#94a3b8" }}>{b.desc}</div>
            </div>
          </div>
        ))}
      </div>
      <div style={{ display:"flex", gap:10 }}>
        <button onClick={()=>{onClose();setPage("profil-badges");}} style={{ flex:1,background:"#fbbf2422",border:"1px solid #fbbf2466",color:"#fbbf24",borderRadius:10,padding:"10px",cursor:"pointer",fontWeight:700,fontSize:13 }}>Voir mes badges</button>
        <button onClick={onClose} style={{ flex:1,background:"#ffffff12",border:"1px solid #ffffff22",color:"#fff",borderRadius:10,padding:"10px",cursor:"pointer",fontWeight:700,fontSize:13 }}>Continuer</button>
      </div>
    </div>
  </div>
);

// ── SCOREUR LIBRE (sans compte, noms saisis manuellement) ─────────────────────
const ScoreurLibre = ({ setPage }) => {
  const [phase, setPhase] = useState("config"); // "config" | "jeu" | "stats"
  const [config, setConfig] = useState({ nom1:"Joueur 1", nom2:"Joueur 2", mode:"501", manches:1 });
  const [resultat, setResultat] = useState(null);

  const CL = { bg:"#0a0a0f", card:"#13131f", border:"#1e1e2e", text:"#e2e8f0", sub:"#94a3b8", accent:"#f97316", green:"#22c55e" };

  const handleResultat = (r) => {
    setResultat(r);
    setPhase("stats");
  };

  const rejouer = () => {
    setResultat(null);
    setPhase("jeu"); // relance direct le scoreur avec la même config
  };

  const backToConfig = () => {
    setResultat(null);
    setPhase("config");
  };

  // ── Config screen ──
  if (phase === "config") {
    const modeOptions = ["301","501","701"];
    const manchesOptions = [1,3,5,7];
    return (
      <div style={{ minHeight:"100vh", background:CL.bg, fontFamily:"Inter,sans-serif", padding:"24px 16px" }}>
        <div style={{ maxWidth:480, margin:"0 auto" }}>
          {/* Header */}
          <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:28 }}>
            <button onClick={()=>setPage("home")} style={{ background:"none",border:"none",color:CL.sub,cursor:"pointer",padding:0,display:"flex",alignItems:"center" }}>
              <ArrowLeft size={22} color={CL.sub}/>
            </button>
            <div>
              <div style={{ fontWeight:900, fontSize:22, color:CL.text, display:"flex",alignItems:"center",gap:8 }}><Zap size={22} color={CL.accent}/> Scoreur rapide</div>
              <div style={{ fontSize:12, color:CL.sub }}>Sans compte • Aucune donnée enregistrée</div>
            </div>
          </div>

          {/* Noms */}
          <div style={{ background:CL.card, borderRadius:16, padding:20, marginBottom:14, border:`1px solid ${CL.border}` }}>
            <div style={{ fontSize:13, fontWeight:700, color:CL.sub, marginBottom:14, textTransform:"uppercase", letterSpacing:1 }}>Joueurs</div>
            {["nom1","nom2"].map((k,i)=>(
              <div key={k} style={{ marginBottom:12 }}>
                <div style={{ fontSize:12, color:CL.sub, marginBottom:6 }}>Joueur {i+1}</div>
                <input
                  value={config[k]}
                  onChange={e=>setConfig(c=>({...c,[k]:e.target.value}))}
                  placeholder={`Joueur ${i+1}`}
                  style={{ width:"100%", background:"#0a0a14", border:`1px solid ${CL.border}`, borderRadius:10, padding:"12px 14px", color:CL.text, fontSize:15, fontWeight:700, boxSizing:"border-box", outline:"none" }}
                />
              </div>
            ))}
          </div>

          {/* Mode */}
          <div style={{ background:CL.card, borderRadius:16, padding:20, marginBottom:14, border:`1px solid ${CL.border}` }}>
            <div style={{ fontSize:13, fontWeight:700, color:CL.sub, marginBottom:14, textTransform:"uppercase", letterSpacing:1 }}>Mode de jeu</div>
            <div style={{ display:"flex", gap:8, marginBottom:16 }}>
              {modeOptions.map(m=>(
                <div key={m} onClick={()=>setConfig(c=>({...c,mode:m}))} style={{
                  flex:1, padding:"12px 0", textAlign:"center", borderRadius:10, cursor:"pointer", fontWeight:800, fontSize:16,
                  background: config.mode===m ? CL.accent : "#0a0a14",
                  color: config.mode===m ? "#fff" : CL.sub,
                  border: `2px solid ${config.mode===m ? CL.accent : CL.border}`,
                  transition:"all .15s",
                }}>{m}</div>
              ))}
            </div>
            <div style={{ fontSize:13, fontWeight:700, color:CL.sub, marginBottom:10 }}>Nombre de manches</div>
            <div style={{ display:"flex", gap:8 }}>
              {manchesOptions.map(n=>(
                <div key={n} onClick={()=>setConfig(c=>({...c,manches:n}))} style={{
                  flex:1, padding:"10px 0", textAlign:"center", borderRadius:10, cursor:"pointer", fontWeight:800, fontSize:15,
                  background: config.manches===n ? "#7c3aed" : "#0a0a14",
                  color: config.manches===n ? "#fff" : CL.sub,
                  border: `2px solid ${config.manches===n ? "#7c3aed" : CL.border}`,
                  transition:"all .15s",
                }}>{n}</div>
              ))}
            </div>
          </div>

          <button
            onClick={()=>setPhase("jeu")}
            style={{ width:"100%", padding:"16px", borderRadius:14, border:"none", background:`linear-gradient(135deg,${CL.accent},#ea580c)`, color:"#fff", fontWeight:900, fontSize:18, cursor:"pointer", boxShadow:"0 6px 24px #f9731644", display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}
          >
            <Target size={18}/> Lancer la partie
          </button>
        </div>
      </div>
    );
  }

  // ── Jeu screen ──
  if (phase === "jeu") {
    // On passe un faux "duel" null mais on surcharge config via props — on utilise onResultat
    // Le Scoreur en mode non-duel commence par la config screen… on lui passe initialConfig
    return (
      <ScoreurLibreWrapper
        config={config}
        onResultat={handleResultat}
        onBack={backToConfig}
        onRejouer={rejouer}
      />
    );
  }

  // ── Stats screen ──
  if (phase === "stats" && resultat) {
    const { gagnantNom, scoreC, scoreD, moyC, moyD, joueurs: jData = [], manchesDetail = [] } = resultat;
    const j0 = jData[0] || { nom: config.nom1, manchesGagnees: scoreC, tours:[], flechettes:0, totalPoints:0 };
    const j1 = jData[1] || { nom: config.nom2, manchesGagnees: scoreD, tours:[], flechettes:0, totalPoints:0 };
    const gagnantIdx = gagnantNom === j0.nom ? 0 : 1;
    const perdantIdx = 1 - gagnantIdx;

    const playerStat = (j, isWinner) => {
      const tours = j.tours || [];
      const moy = j.flechettes > 0 ? Math.round((j.totalPoints / j.flechettes) * 3 * 10) / 10 : 0;
      const nb180 = tours.filter(v=>v===180).length;
      const nb140 = tours.filter(v=>v>=140&&v<180).length;
      const nb100 = tours.filter(v=>v>=100&&v<140).length;
      const bestVolee = tours.length > 0 ? Math.max(...tours) : 0;
      return { moy, nb180, nb140, nb100, bestVolee, tours };
    };

    const stats = [j0, j1].map((j, i) => ({ ...j, ...playerStat(j, i === gagnantIdx) }));

    const StatRow = ({ label, v0, v1, highlight }) => (
      <div style={{ display:"grid", gridTemplateColumns:"1fr auto 1fr", alignItems:"center", gap:8, padding:"8px 0", borderBottom:`1px solid ${CL.border}` }}>
        <div style={{ textAlign:"right", fontWeight: highlight===0?"900":"600", color: highlight===0?CL.green:CL.text, fontSize:15 }}>{v0}</div>
        <div style={{ textAlign:"center", fontSize:11, color:CL.sub, minWidth:90 }}>{label}</div>
        <div style={{ textAlign:"left", fontWeight: highlight===1?"900":"600", color: highlight===1?CL.green:CL.text, fontSize:15 }}>{v1}</div>
      </div>
    );

    const highlight = (a, b, highIsBetter=true) => {
      if (a === b) return -1;
      return highIsBetter ? (a > b ? 0 : 1) : (a < b ? 0 : 1);
    };

    return (
      <div style={{ minHeight:"100vh", background:CL.bg, fontFamily:"Inter,sans-serif", padding:"24px 16px" }}>
        <div style={{ maxWidth:480, margin:"0 auto" }}>
          {/* Winner banner */}
          <div style={{ background:"linear-gradient(135deg,#14532d,#166534)", borderRadius:20, padding:"28px 20px", textAlign:"center", marginBottom:16 }}>
            <div style={{ marginBottom:8, display:"flex",justifyContent:"center" }}><Trophy size={56} color={CL.green}/></div>
            <div style={{ fontSize:13, color:"#86efac", fontWeight:700, marginBottom:4 }}>VAINQUEUR</div>
            <div style={{ fontSize:28, fontWeight:900, color:CL.green }}>{gagnantNom}</div>
            <div style={{ fontSize:15, color:"#86efac", marginTop:6 }}>
              {j0.manchesGagnees} – {j1.manchesGagnees}
            </div>
          </div>

          {/* Stats comparison */}
          <div style={{ background:CL.card, borderRadius:16, padding:20, marginBottom:16, border:`1px solid ${CL.border}` }}>
            {/* Headers */}
            <div style={{ display:"grid", gridTemplateColumns:"1fr auto 1fr", gap:8, marginBottom:12 }}>
              <div style={{ textAlign:"right", fontWeight:800, fontSize:14, color: gagnantIdx===0?CL.green:CL.text, display:"flex",alignItems:"center",justifyContent:"flex-end",gap:4 }}>
                {j0.nom} {gagnantIdx===0?<Trophy size={14} color={CL.green}/>:""}
              </div>
              <div style={{ minWidth:90 }}/>
              <div style={{ textAlign:"left", fontWeight:800, fontSize:14, color: gagnantIdx===1?CL.green:CL.text, display:"flex",alignItems:"center",gap:4 }}>
                {gagnantIdx===1?<Trophy size={14} color={CL.green}/>:""} {j1.nom}
              </div>
            </div>

            <StatRow
              label="Manches gagnées"
              v0={j0.manchesGagnees}
              v1={j1.manchesGagnees}
              highlight={highlight(j0.manchesGagnees, j1.manchesGagnees)}
            />
            <StatRow
              label="Moyenne"
              v0={stats[0].moy}
              v1={stats[1].moy}
              highlight={highlight(stats[0].moy, stats[1].moy)}
            />
            <StatRow
              label="Fléchettes"
              v0={j0.flechettes}
              v1={j1.flechettes}
              highlight={highlight(j0.flechettes, j1.flechettes, false)}
            />
            <StatRow
              label="Volées"
              v0={(j0.tours||[]).length}
              v1={(j1.tours||[]).length}
              highlight={highlight((j0.tours||[]).length, (j1.tours||[]).length, false)}
            />
            <StatRow
              label="Meilleure volée"
              v0={stats[0].bestVolee || "—"}
              v1={stats[1].bestVolee || "—"}
              highlight={highlight(stats[0].bestVolee, stats[1].bestVolee)}
            />
            <StatRow
              label="180"
              v0={stats[0].nb180}
              v1={stats[1].nb180}
              highlight={highlight(stats[0].nb180, stats[1].nb180)}
            />
            <StatRow
              label="140+"
              v0={stats[0].nb140}
              v1={stats[1].nb140}
              highlight={highlight(stats[0].nb140, stats[1].nb140)}
            />
            <StatRow
              label="100+"
              v0={stats[0].nb100}
              v1={stats[1].nb100}
              highlight={highlight(stats[0].nb100, stats[1].nb100)}
            />
          </div>

          {/* Détail manches */}
          {manchesDetail.length > 0 && (
            <div style={{ background:CL.card, borderRadius:16, padding:20, marginBottom:16, border:`1px solid ${CL.border}` }}>
              <div style={{ fontSize:13, fontWeight:700, color:CL.sub, marginBottom:14, textTransform:"uppercase", letterSpacing:1 }}>Détail des manches</div>
              {manchesDetail.map((m, i) => (
                <div key={i} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom: i<manchesDetail.length-1?`1px solid ${CL.border}`:"none" }}>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:700, fontSize:13, color:CL.green, display:"flex",alignItems:"center",gap:5 }}><Trophy size={12} color={CL.green}/> {m.winner}</div>
                    <div style={{ fontSize:11, color:CL.sub }}>{m.winner_volees} volées · moy {fmtMoy(m.winner_moy)}</div>
                  </div>
                  <div style={{ fontSize:11, color:CL.sub, padding:"0 12px" }}>Manche {i+1}</div>
                  <div style={{ flex:1, textAlign:"right" }}>
                    <div style={{ fontWeight:700, fontSize:13, color:CL.text }}>{m.loser}</div>
                    <div style={{ fontSize:11, color:CL.sub }}>{m.loser_volees} volées · moy {fmtMoy(m.loser_moy)} · reste {m.reste_loser}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Boutons */}
          <button onClick={rejouer} style={{
            width:"100%", padding:"15px", borderRadius:14, border:"2px solid #f9731677",
            background:`linear-gradient(135deg,${CL.accent},#ea580c)`, color:"#fff",
            fontWeight:900, fontSize:17, cursor:"pointer", marginBottom:10,
            boxShadow:"0 0 24px #f9731655, 0 4px 20px #ea580c44",
            animation:"rejouer-glow 2.2s ease-in-out infinite",
          display:"flex",alignItems:"center",justifyContent:"center",gap:8,
          }}><RefreshCw size={16}/> Rejouer le match</button>
          <style>{`@keyframes rejouer-glow{0%,100%{box-shadow:0 0 18px #f9731655,0 4px 20px #ea580c44}50%{box-shadow:0 0 38px #f97316aa,0 6px 36px #ea580c88}}`}</style>
          <div style={{ display:"flex", gap:10 }}>
            <button onClick={()=>setPage("home")} style={{ flex:1, padding:"13px", borderRadius:12, border:`1px solid ${CL.border}`, background:CL.card, color:CL.sub, fontWeight:800, fontSize:15, cursor:"pointer", display:"flex",alignItems:"center",justifyContent:"center",gap:8 }}><HomeIcon size={15}/> Accueil</button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

// Wrapper qui initialise le Scoreur en mode libre avec la config personnalisée
const ScoreurLibreWrapper = ({ config, onResultat, onBack, onRejouer }) => {
  // On utilise un duel "fantôme" pour pré-remplir les noms et éviter l'écran de config du Scoreur
  const fakeDuel = {
    id: null,
    challenger_pseudo: config.nom1 || "Joueur 1",
    defie_pseudo: config.nom2 || "Joueur 2",
    mode: config.mode || "501",
    manches: config.manches || 1,
    type: "amical",
    statut: "en_cours",
  };
  // onDuelTermine est volontairement null pour ne pas déclencher onBack après onResultat
  // setPage intercepte "mon-profil" (bouton quitter) pour revenir à la config
  return (
    <Scoreur
      duel={fakeDuel}
      drixData={null}
      onDuelTermine={null}
      setPage={p => { if (p === "mon-profil") onBack(); }}
      onResultat={onResultat}
      onRejouer={onRejouer}
    />
  );
};

// ── SCOREUR DUEL (charge le duel depuis Supabase) ─────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════
//  JOUER EN LIGNE — partie à distance entre 2 téléphones (amical : pas de DRIX,
//  mais compte pour l'XP + les stats). Étape 1 : bouton + invitation + accept.
//  Le scoreur partagé temps réel (chacun saisit ses fléchettes) arrive à l'étape 2.
// ═══════════════════════════════════════════════════════════════════════════
const ONLINE_INVITE_TTL = 75000; // 75 s avant expiration d'une invitation sans réponse

// Premier joueur tiré "au sort" mais DÉTERMINISTE à partir de l'id du duel :
// les deux téléphones calculent le même résultat sans avoir à se synchroniser.
const onlineStarterIsChallenger = (duelId) => {
  const hex = String(duelId || "").replace(/[^0-9a-f]/gi, "").slice(0, 8) || "0";
  return (parseInt(hex, 16) % 2) === 0;
};

const OnlineOptBtn = ({ active, onClick, children }) => (
  <button onClick={onClick} style={{ flex:1, padding:"11px 0", borderRadius:10, border:"none", cursor:"pointer", fontWeight:800, fontSize:15, background:active?"#34d399":"#1e1e1e", color:active?"#04160e":C.muted, transition:"all .12s" }}>{children}</button>
);

// Écran de partie EN LIGNE — scoreur partagé temps réel.
// Les 2 téléphones lisent/écrivent le journal de volées (live_volees, session_id = id du duel)
// et rejouent la même logique (reduceGameOnline) → état identique des deux côtés.
const ScoreurOnlinePlay = ({ duelId, joueur, setPage }) => {
  const [duel, setDuel] = useState(null);
  const [err, setErr] = useState(false);
  const [volleys, setVolleys] = useState([]);
  const [input, setInput] = useState("");
  const [sessionReady, setSessionReady] = useState(false);
  const [pendingFinish, setPendingFinish] = useState(null); // { val } → popup nb fléchettes (finish)
  const [showVolees, setShowVolees] = useState(false);
  const [showQuit, setShowQuit] = useState(false);
  const [oppAnnonce, setOppAnnonce] = useState(null); // pop-up « l'adversaire a fait X » (3 s)
  const [advPhoto, setAdvPhoto] = useState(null);
  const finalizedRef = useRef(false);
  const deletedRef = useRef(new Set());   // n° de volées annulées (retour), en attente de confirmation serveur
  const maxSeqRef = useRef(-1);           // n° de volée toujours croissant (jamais réutilisé après un retour)
  const lastOppSeenRef = useRef(null);    // n° de la dernière volée adverse déjà annoncée
  const oppAnnonceTimerRef = useRef(null); // timer de fermeture de la pop-up (survit aux re-polls)

  // Charge le duel + la photo de l'adversaire (pour la pop-up d'annonce)
  useEffect(() => {
    sb(`duels?id=eq.${duelId}&select=*`).then(r => {
      const d = r?.[0];
      if (!d) { setErr(true); return; }
      setDuel(d);
      const oppId = joueur.id === d.challenger_id ? d.defie_id : d.challenger_id;
      sb(`joueurs?id=eq.${oppId}&select=photo`).then(x => setAdvPhoto(x?.[0]?.photo || null)).catch(() => {});
    }).catch(() => setErr(true));
  }, [duelId]);

  // S'assure qu'UNE session live partagée existe (id = id du duel → les 2 téléphones
  // pointent la même). live_volees a une clé étrangère vers live_sessions.
  useEffect(() => {
    if (!duel) return;
    const sv = /301/.test(String(duel.mode)) ? 301 : 501;
    const initSt = { moy:0, volees:0, total_pts:0, nb180:0, reste:sv, max_finish:0, busts:0 };
    const mn = duel.manches || 1;
    const base = {
      id: duel.id, mode: duel.mode || "501", format: mn === 1 ? "Bo1" : `Bo${mn*2-1}`,
      joueur1_id: String(duel.challenger_id), joueur1_pseudo: duel.challenger_pseudo, joueur1_drix: 1000,
      joueur2_id: String(duel.defie_id), joueur2_pseudo: duel.defie_pseudo, joueur2_drix: 1000,
      debut: Date.now(), statut: "en_cours", score1: 0, score2: 0, stats_j1: initSt, stats_j2: initSt,
    };
    const create = (withFlag) => sb("live_sessions", { method:"POST", prefer:"return=minimal", body: JSON.stringify(withFlag ? { ...base, en_ligne: true } : base) });
    // On tente avec le drapeau en_ligne (badge Comptoir) ; si la colonne n'existe pas
    // encore, on recrée SANS le drapeau pour que la partie reste jouable (409 = déjà créée = OK).
    create(true)
      .then(() => setSessionReady(true))
      .catch((e) => {
        if (/en_ligne/.test(String(e?.message || e))) create(false).then(() => setSessionReady(true)).catch(() => setSessionReady(true));
        else setSessionReady(true);
      });
  }, [duel]);

  // Poll du journal de volées (temps réel léger, ~1,6 s)
  useEffect(() => {
    if (!duel) return;
    let alive = true;
    const poll = async () => {
      try {
        const rows = await sb(`live_volees?session_id=eq.${duelId}&order=numero_volee.asc&select=joueur_id,numero_volee,score,reste,date`);
        if (!alive) return;
        for (const r of (rows||[])) maxSeqRef.current = Math.max(maxSeqRef.current, r.numero_volee || 0);
        setVolleys(prev => {
          const serverSeqs = new Set((rows||[]).map(r => r.numero_volee));
          // Une volée annulée est confirmée supprimée dès que le serveur ne la renvoie plus
          for (const s of [...deletedRef.current]) if (!serverSeqs.has(s)) deletedRef.current.delete(s);
          const server = (rows||[]).filter(r => !deletedRef.current.has(r.numero_volee));
          const have = new Set(server.map(r => r.numero_volee));
          // On garde nos volées optimistes pas encore renvoyées par le serveur
          const pending = prev.filter(v => v._local && !have.has(v.numero_volee) && !deletedRef.current.has(v.numero_volee));
          return [...server, ...pending].sort((x,y)=>(x.numero_volee-y.numero_volee)||((x.date||0)-(y.date||0)));
        });
      } catch { /* on réessaie au prochain tick */ }
    };
    poll();
    const iv = setInterval(poll, 1600);
    return () => { alive = false; clearInterval(iv); };
  }, [duel, duelId]);

  // ── État dérivé (sûr même si le duel n'est pas encore chargé) ──
  const startScore = duel ? (/301/.test(String(duel.mode)) ? 301 : 501) : 501;
  const manchesToWin = duel?.manches || 1;
  const players = duel ? [duel.challenger_id, duel.defie_id] : [];
  const starterId = duel ? (onlineStarterIsChallenger(duel.id) ? duel.challenger_id : duel.defie_id) : null;
  const state = duel ? reduceGameOnline(volleys, { startScore, manchesToWin, starterId, players }) : null;

  const meId = joueur.id;
  // Raccourcis 26…180 : les scores que TU marques le plus (chaque téléphone joue pour son joueur).
  // ⚠️ Avant les `return` conditionnels plus bas : un hook après un `return` ferait planter React.
  const [mesRaccourcis] = useRaccourcis([{ id: meId }], sb, duelId);
  const advId = duel ? (meId === duel.challenger_id ? duel.defie_id : duel.challenger_id) : null;
  const mePseudo = duel ? (meId === duel.challenger_id ? duel.challenger_pseudo : duel.defie_pseudo) : "";
  const advPseudo = duel ? (meId === duel.challenger_id ? duel.defie_pseudo : duel.challenger_pseudo) : "";
  const me = state ? state.players[meId] : null;
  const adv = state ? state.players[advId] : null;
  const monTour = !!state && state.turn === meId && !state.winnerId;
  const iAmChallenger = duel ? meId === duel.challenger_id : false;
  const inputNum = Math.max(0, Math.min(180, parseInt(input || "0", 10) || 0));
  const winnerId = state?.winnerId || null;

  // Finalisation : SEUL l'hôte (challenger) enregistre le résultat (évite le double comptage).
  useEffect(() => {
    if (!duel || !state || !winnerId || finalizedRef.current || !iAmChallenger) return;
    finalizedRef.current = true;
    (async () => {
      try {
        const f = buildFinalizationData(state, duel);
        const gagnantIsChallenger = f.gagnantId === duel.challenger_id;
        await sb(`duels?id=eq.${duel.id}`, { method:"PATCH", prefer:"return=minimal", body: JSON.stringify({
          statut:"termine", gagnant_id:f.gagnantId, gagnant_pseudo:f.gagnantNom,
          score_manches_challenger:f.scoreC, score_manches_defie:f.scoreD,
          score_challenger:f.moyC, score_defie:f.moyD,
          manches_detail:f.manchesDetail,
          valide_challenger:gagnantIsChallenger, valide_defie:!gagnantIsChallenger,
          date: Date.now(),
        })});
        const bd = await finaliserDuel({ ...duel, gagnant_id:f.gagnantId }, { joueursData:f.joueursData, manchesDetail:f.manchesDetail, moyennes:[f.moyC, f.moyD] });
        sb(`live_sessions?id=eq.${duel.id}`, { method:"PATCH", prefer:"return=minimal", body: JSON.stringify({ statut:"termine", score1:f.scoreC, score2:f.scoreD }) }).catch(()=>{});
        // ── Résultat sur le Comptoir (mention « en ligne » + stats des volées + XP) ──
        const loserNom = gagnantIsChallenger ? duel.defie_pseudo : duel.challenger_pseudo;
        const wM = gagnantIsChallenger ? f.scoreC : f.scoreD, lM = gagnantIsChallenger ? f.scoreD : f.scoreC;
        const wXp = (gagnantIsChallenger ? bd?.challenger?.xp : bd?.defie?.xp) || {};
        const lXp = (gagnantIsChallenger ? bd?.defie?.xp : bd?.challenger?.xp) || {};
        const bestFinish = Math.max(0, ...f.manchesDetail.map(m => m.winner_finish || 0));
        const all180 = f.manchesDetail.reduce((s, m) => s + (m.winner_180 || 0) + (m.loser_180 || 0), 0);
        const highlights = [ all180 > 0 ? `💥 ${all180}×180` : "", bestFinish >= 100 ? `🎯 Finish ${bestFinish}` : "" ].filter(Boolean).join("  ");
        const mkSide = (nom, nbManches, moy, xpObj) => ({ nom, nbManches, moy, elo:0, bonusManches:0, bonusVolees:0, nbVolees:0, bonusFinish:0, nbFinish:0, total:0, xp:xpObj.total||0, xpLines:xpObj.lines||[] });
        const duelPost = {
          duel_id: duel.id, isAmical: true, isRivalite: false, isEnLigne: true, mode: duel.mode || "501",
          headline: `🏆 ${f.gagnantNom} bat ${loserNom} ${wM}-${lM}`,
          highlights: highlights || null,
          winner: mkSide(f.gagnantNom, wM, gagnantIsChallenger ? f.moyC : f.moyD, wXp),
          loser:  mkSide(loserNom, lM, gagnantIsChallenger ? f.moyD : f.moyC, lXp),
          manches: f.manchesDetail,
        };
        const gPhoto = await sb(`joueurs?id=eq.${f.gagnantId}&select=photo`).then(r => r?.[0]?.photo || null).catch(() => null);
        sb("wall_posts", { method:"POST", prefer:"return=minimal", body: JSON.stringify({ joueur_id:f.gagnantId, joueur_pseudo:f.gagnantNom, joueur_photo:gPhoto, contenu:`__DUEL__|${JSON.stringify(duelPost)}`, date:Date.now() }) }).catch(()=>{});
      } catch { /* best-effort : le jeu reste jouable même si l'enregistrement échoue */ }
    })();
  }, [winnerId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Pop-up « l'adversaire a fait X » : comme le bot, on annonce le coup de l'adversaire
  //    pendant 3 s (pseudo + photo + score), puisqu'il joue sur un autre téléphone. ──
  useEffect(() => {
    if (!duel || !advId) return;
    const oppVs = volleys.filter(v => v.joueur_id === advId);
    if (oppVs.length === 0) return;
    const last = oppVs.reduce((m, v) => (v.numero_volee > m.numero_volee ? v : m), oppVs[0]);
    if (last.numero_volee <= (lastOppSeenRef.current ?? -1)) return; // déjà annoncé
    lastOppSeenRef.current = last.numero_volee;
    if (Date.now() - (last.date || 0) > 20000) return; // volée de l'historique (au chargement) → pas d'annonce
    const ns = reduceGameOnline(volleys, { startScore, manchesToWin, starterId, players });
    const ev = ns.lastEvent;
    if (!ev || ev.joueur_id !== advId) return;
    setOppAnnonce({ pseudo: advPseudo, photo: advPhoto, val: ev.val, type: ev.type });
    // Timer stocké dans un ref (PAS de cleanup d'effet) : sinon le poll (~1,6 s) recrée
    // `volleys`, l'effet se relance, son cleanup annulerait la fermeture → pop-up figée.
    if (oppAnnonceTimerRef.current) clearTimeout(oppAnnonceTimerRef.current);
    oppAnnonceTimerRef.current = setTimeout(() => setOppAnnonce(null), 3000);
  }, [volleys, advId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Nettoyage du timer de pop-up UNIQUEMENT au démontage (deps vides).
  useEffect(() => () => { if (oppAnnonceTimerRef.current) clearTimeout(oppAnnonceTimerRef.current); }, []);

  // ── Écrans (après TOUS les hooks) ──
  if (err) return <div style={{ textAlign:"center", padding:60, color:C.muted }}>Partie introuvable.<div><button onClick={()=>setPage("home")} style={{ marginTop:16, background:C.accent, border:"none", color:"#fff", borderRadius:10, padding:"10px 20px", cursor:"pointer", fontWeight:700 }}>Retour</button></div></div>;
  if (!duel || !state) return <Spinner/>;

  // Poste une volée dans le journal partagé.
  // resteField : pour un FINISH = nb fléchettes (1..3) ; sinon = reste résultant.
  const postVolley = (val, resteField) => {
    const seq = Math.max(maxSeqRef.current, ...volleys.map(v => v.numero_volee || 0), -1) + 1;
    maxSeqRef.current = seq;
    deletedRef.current.delete(seq);
    const optimistic = { joueur_id: meId, numero_volee: seq, score: val, reste: resteField, date: Date.now(), _local: true };
    const nextVolleys = [...volleys, optimistic].sort((a, b) => a.numero_volee - b.numero_volee);
    setVolleys(nextVolleys);
    const ns = reduceGameOnline(nextVolleys, { startScore, manchesToWin, starterId, players });
    const mn = ns.players[meId];
    const iAmJ1 = meId === duel.challenger_id;
    const myStats = { moy: mn.flechettes > 0 ? Math.round(mn.totalPoints / mn.flechettes * 3 * 10) / 10 : 0, volees: mn.tours.length, flech: mn.flechettes, total_pts: mn.totalPoints, nb180: mn.tours.filter(v => v === 180).length, reste: mn.reste, max_finish: 0, busts: mn.busts };
    sb("live_volees", { method: "POST", prefer: "return=minimal", body: JSON.stringify({ session_id: duelId, joueur_id: meId, numero_volee: seq, score: val, reste: resteField, date: Date.now() }) })
      .then(() => { sb(`live_sessions?id=eq.${duelId}`, { method: "PATCH", prefer: "return=minimal", body: JSON.stringify(iAmJ1 ? { score1: mn.manches, stats_j1: myStats } : { score2: mn.manches, stats_j2: myStats }) }).catch(() => {}); })
      .catch(() => { setVolleys(prev => prev.filter(v => v.numero_volee !== seq)); window.dpToast?.("Volée non envoyée, réessaie", "error"); });
  };

  const appuyer = (key) => {
    if (key === "del") { setInput(v => v.slice(0, -1)); return; }
    setInput(v => { const nv = (v + key).replace(/^0+(?=\d)/, ""); return parseInt(nv || "0", 10) > 180 ? v : nv.slice(0, 3); });
  };

  const envoyer = (overrideVal) => {
    if (!monTour || pendingFinish) return;
    if (!sessionReady) { window.dpToast?.("Connexion à la partie en cours…", "info"); return; }
    const val = overrideVal !== undefined ? overrideVal : inputNum;
    if (isNaN(val) || val < 0 || val > 180) { setInput(""); return; }
    setInput("");
    const nr = me.reste - val;
    if (nr === 0) { setPendingFinish({ val }); return; }          // FINISH → popup nb fléchettes
    if (nr < 0 || nr === 1) { postVolley(val, me.reste); return; } // BUST (reste inchangé)
    postVolley(val, nr);                                            // volée normale (val=0 = NO SCORE)
  };

  const confirmerFinish = (darts) => {
    if (!pendingFinish) return;
    const { val } = pendingFinish;
    setPendingFinish(null);
    postVolley(val, Math.max(1, Math.min(3, darts)));              // le champ reste porte le nb de fléchettes
  };

  const annuler = () => {
    if (input) { setInput(v => v.slice(0, -1)); return; }
    if (pendingFinish) { setPendingFinish(null); return; }
    // Retour : annule MA dernière volée (uniquement si c'est la dernière du journal)
    const last = volleys.reduce((m, v) => (!m || v.numero_volee > m.numero_volee ? v : m), null);
    if (!last || last.joueur_id !== meId) return;
    const seq = last.numero_volee;
    deletedRef.current.add(seq);
    const next = volleys.filter(v => v.numero_volee !== seq);
    setVolleys(next);
    sb(`live_volees?session_id=eq.${duelId}&numero_volee=eq.${seq}`, { method: "DELETE", prefer: "return=minimal" }).catch(() => {});
    const ns = reduceGameOnline(next, { startScore, manchesToWin, starterId, players });
    const mn = ns.players[meId]; const iAmJ1 = meId === duel.challenger_id;
    sb(`live_sessions?id=eq.${duelId}`, { method: "PATCH", prefer: "return=minimal", body: JSON.stringify(iAmJ1 ? { score1: mn.manches } : { score2: mn.manches }) }).catch(() => {});
  };

  // ── ÉCRAN DE FIN ──
  if (state.winnerId) {
    const jeGagne = state.winnerId === meId;
    return (
      <div style={{ maxWidth:520, margin:"0 auto", padding:"30px 16px", textAlign:"center" }}>
        <div style={{ fontSize:64, marginBottom:10 }}>{jeGagne ? "🏆" : "🎯"}</div>
        <h2 style={{ fontWeight:900, fontSize:26, color:jeGagne?"#22c55e":C.text, marginBottom:6 }}>{jeGagne ? "Victoire !" : "Défaite"}</h2>
        <p style={{ color:C.muted, marginBottom:22 }}>Partie en ligne amicale terminée</p>
        <div style={{ background:"#16161c", border:`1px solid ${C.border}`, borderRadius:16, padding:20, marginBottom:16 }}>
          <div style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:14 }}>
            <div style={{ flex:1, textAlign:"right" }}>
              <div style={{ fontWeight:800, fontSize:15, color:C.text }}>{mePseudo}</div>
              <div style={{ fontSize:11, color:C.muted }}>moy. {moyenneJoueur3(me)}</div>
            </div>
            <div style={{ fontWeight:900, fontSize:30, color:C.accent, minWidth:70 }}>{me.manches}<span style={{ color:C.muted, fontSize:20 }}> - </span>{adv.manches}</div>
            <div style={{ flex:1, textAlign:"left" }}>
              <div style={{ fontWeight:800, fontSize:15, color:C.text }}>{advPseudo}</div>
              <div style={{ fontSize:11, color:C.muted }}>moy. {moyenneJoueur3(adv)}</div>
            </div>
          </div>
          <div style={{ marginTop:14, fontSize:12, color:"#6ee7b7", fontWeight:700 }}>Sans DRIX · XP et stats crédités</div>
        </div>
        <button onClick={()=>setPage("home")} style={{ width:"100%", background:C.accent, border:"none", color:"#fff", borderRadius:12, padding:"14px 0", cursor:"pointer", fontWeight:800, fontSize:15 }}>Quitter</button>
      </div>
    );
  }

  // ── ÉCRAN DE JEU (reproduction fidèle du scoreur Défi/Libre) ──
  const startPseudo = starterId === duel.challenger_id ? duel.challenger_pseudo : duel.defie_pseudo;
  const activeId = state.turn;
  const cards = [
    { id: duel.challenger_id, pseudo: duel.challenger_pseudo, p: state.players[duel.challenger_id] },
    { id: duel.defie_id,      pseudo: duel.defie_pseudo,      p: state.players[duel.defie_id] },
  ];
  const quickScores = mesRaccourcis;   // tes scores les plus fréquents (raccourcisScores.js)
  const disabled = !monTour;
  const tap = (fn) => (e) => { e.preventDefault(); fn(); };
  // RETOUR : on peut toujours corriger SA propre dernière volée, même juste après
  // l'avoir jouée (donc pendant le tour de l'adversaire), tant qu'il n'a pas répondu.
  const lastVolley = volleys.reduce((m, v) => (!m || v.numero_volee > m.numero_volee ? v : m), null);
  const canUndo = !!input || (!!lastVolley && lastVolley.joueur_id === meId && !pendingFinish);

  return (
    <div className="scoreur-wrap" style={{ position:"fixed", inset:0, background:"#0f0f0f", fontFamily:"Inter,sans-serif", display:"flex", flexDirection:"column", overflow:"hidden", zIndex:500, touchAction:"none" }}>
      <style>{`.scoreur-wrap button{touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none}.scoreur-wrap button:active{opacity:.7;transform:scale(.96)}@keyframes scActiveGlow{0%,100%{box-shadow:0 0 0 1px #f9731666,0 0 18px #f9731633}50%{box-shadow:0 0 0 1px #f97316cc,0 0 36px #f9731666}}@keyframes scPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.6;transform:scale(1.25)}}${KEYFRAMES_CARTE_JAUNE}`}</style>

      {/* POP-UP : l'adversaire vient de jouer (pseudo + photo + score, 3 s) */}
      {oppAnnonce && (
        <div style={{ position:"fixed", inset:0, background:"#000000cc", zIndex:9999, display:"flex", alignItems:"center", justifyContent:"center", padding:24 }}>
          <style>{`@keyframes oppPop{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.08)}100%{transform:scale(1);opacity:1}}`}</style>
          <div style={{ background:"linear-gradient(160deg,#0a1f18,#04140e)", border:"2px solid #34d39977", borderRadius:24, padding:"26px 36px 30px", textAlign:"center", boxShadow:"0 0 50px #34d39955", minWidth:240, animation:"oppPop .25s cubic-bezier(.34,1.56,.64,1) both" }}>
            {oppAnnonce.photo
              ? <img src={oppAnnonce.photo} alt="" style={{ width:72, height:72, borderRadius:"50%", objectFit:"cover", border:"2px solid #34d399", boxShadow:"0 0 20px #34d39966", margin:"0 auto 10px", display:"block" }}/>
              : <div style={{ width:72, height:72, borderRadius:"50%", background:"#34d39933", border:"2px solid #34d399", display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 10px" }}><EmoIcon e="🎯" size={30} color="#34d399"/></div>}
            <div style={{ fontSize:14, fontWeight:800, color:"#6ee7b7", letterSpacing:.5, marginBottom:8, display:"flex", alignItems:"center", justifyContent:"center", gap:5 }}><EmoIcon e="🌐" size={13} color="#6ee7b7"/>{oppAnnonce.pseudo}</div>
            {oppAnnonce.type === "bust" ? (
              <div style={{ fontSize:46, fontWeight:900, color:"#ef4444", lineHeight:1 }}>BUST !</div>
            ) : (
              <>
                <div style={{ fontSize:13, color:"#94a3b8", marginBottom:4 }}>a fait</div>
                <div style={{ fontSize:68, fontWeight:900, color:"#fff", lineHeight:1, textShadow:"0 0 28px #34d399aa" }}>{oppAnnonce.val}</div>
                {oppAnnonce.type === "finish" && <div style={{ marginTop:8, fontSize:13, fontWeight:900, color:"#fbbf24", letterSpacing:1 }}>🏆 FINISH !</div>}
              </>
            )}
          </div>
        </div>
      )}

      {/* POPUP FLÉCHETTES (finish) */}
      {pendingFinish && (
        <div style={{ position:"fixed", inset:0, background:"#000000dd", zIndex:9998, display:"flex", alignItems:"center", justifyContent:"center", padding:24 }}>
          <div style={{ background:"#1a1a1a", border:"2px solid #22c55e", borderRadius:20, padding:28, maxWidth:340, width:"100%", textAlign:"center" }}>
            <div style={{ marginBottom:10, display:"flex", justifyContent:"center" }}><EmoIcon e="🏆" size={48} color="#fbbf24"/></div>
            <h3 style={{ fontWeight:900, fontSize:19, color:"#f1f5f9", marginBottom:8 }}><EmoText s="🏆 FINISH !" size={16}/></h3>
            <p style={{ color:"#94a3b8", fontSize:14, marginBottom:20 }}>Combien de fléchettes as-tu utilisées pour finir ?</p>
            <div style={{ display:"flex", gap:10, justifyContent:"center", marginBottom:14 }}>
              {[1,2,3].map(n => (
                <button key={n} onPointerDown={tap(()=>confirmerFinish(n))} style={{ flex:1, padding:"18px 0", borderRadius:14, border:"none", fontWeight:900, fontSize:24, cursor:"pointer", background:"linear-gradient(135deg,#14532d,#16a34a)", color:"#fff" }}>{n}</button>
              ))}
            </div>
            <button onPointerDown={tap(()=>setPendingFinish(null))} style={{ width:"100%", padding:12, borderRadius:12, border:"1px solid #ef444466", background:"#1a0000", color:"#ef4444", fontWeight:700, fontSize:15, cursor:"pointer" }}>
              <EmoIcon e="⬅" size={15} style={{verticalAlign:"-2px",marginRight:6}}/>Retour — j'ai fait une erreur
            </button>
          </div>
        </div>
      )}

      {/* MODALE VOLÉES */}
      {showVolees && (
        <div onClick={()=>setShowVolees(false)} style={{ position:"fixed", inset:0, background:"#000000dd", zIndex:9997, display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:"#111", border:`1px solid ${C.border}`, borderRadius:18, padding:18, maxWidth:400, width:"100%", maxHeight:"80vh", overflowY:"auto" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
              <h3 style={{ fontWeight:900, fontSize:16, color:C.text }}>📊 Volées</h3>
              <button onClick={()=>setShowVolees(false)} style={{ background:"none", border:"none", color:C.muted, cursor:"pointer" }}><X size={18}/></button>
            </div>
            {cards.map(c => (
              <div key={c.id} style={{ marginBottom:12 }}>
                <div style={{ fontSize:12, fontWeight:800, color:"#fbbf24", marginBottom:5 }}>{c.pseudo}{c.id===meId?" (toi)":""} · moy {moyenneJoueur3(c.p)}</div>
                <div style={{ display:"flex", flexWrap:"wrap", gap:5 }}>
                  {c.p.tours.length===0 ? <span style={{ fontSize:12, color:C.muted }}>—</span> : c.p.tours.map((t,i)=>(
                    <span key={i} style={{ fontSize:12, fontWeight:800, minWidth:30, textAlign:"center", padding:"3px 6px", borderRadius:6, background:t>=100?"#14532d":t===0?"#2a1520":"#1a1a1a", color:t>=100?"#4ade80":t===0?"#fca5a5":C.text }}>{t}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODALE QUITTER */}
      {showQuit && (
        <div style={{ position:"fixed", inset:0, background:"#000000dd", zIndex:9999, display:"flex", alignItems:"center", justifyContent:"center", padding:24 }}>
          <div style={{ background:"#1a1a1a", border:"2px solid #7f1d1d", borderRadius:18, padding:24, maxWidth:320, width:"100%", textAlign:"center" }}>
            <div style={{ fontSize:40, marginBottom:8 }}>⚠️</div>
            <h3 style={{ fontWeight:900, fontSize:18, color:C.text, marginBottom:6 }}>Quitter la partie ?</h3>
            <p style={{ color:C.muted, fontSize:13, marginBottom:18 }}>La partie en ligne sera abandonnée.</p>
            <div style={{ display:"flex", gap:10 }}>
              <button onClick={()=>setShowQuit(false)} style={{ flex:1, background:"#1e1e1e", border:`1px solid ${C.border}`, color:C.text, borderRadius:12, padding:"12px 0", cursor:"pointer", fontWeight:800 }}>Continuer</button>
              <button onClick={()=>{ sb(`duels?id=eq.${duelId}`, { method:"PATCH", prefer:"return=minimal", body: JSON.stringify({ statut:"abandonne" }) }).catch(()=>{}); sb(`live_sessions?id=eq.${duelId}`, { method:"PATCH", prefer:"return=minimal", body: JSON.stringify({ statut:"abandonne" }) }).catch(()=>{}); setPage("home"); }} style={{ flex:1, background:"#7f1d1d", border:"none", color:"#fff", borderRadius:12, padding:"12px 0", cursor:"pointer", fontWeight:800 }}>Quitter</button>
            </div>
          </div>
        </div>
      )}

      {/* HEADER */}
      <div style={{ background:"#0a0a0a", padding:"6px 12px", display:"flex", justifyContent:"space-between", alignItems:"center", borderBottom:"1px solid #1a1a1a", flexShrink:0 }}>
        <button onClick={()=>setShowQuit(true)} style={{ background:"#1a0000", border:"1px solid #7f1d1d", color:"#ef4444", cursor:"pointer", fontSize:11, fontWeight:800, padding:"5px 10px", borderRadius:8 }}><EmoIcon e="⚠" size={11} style={{verticalAlign:"-1px",marginRight:4}}/>QUITTER</button>
        <div style={{ textAlign:"center", display:"flex", alignItems:"center", gap:7 }}>
          <span style={{ display:"inline-flex", alignItems:"center", gap:4, fontWeight:900, fontSize:11, color:"#6ee7b7", letterSpacing:1 }}><EmoIcon e="🌐" size={11} color="#6ee7b7"/>EN LIGNE</span>
          <span style={{ color:"#475569", fontSize:10 }}>·</span>
          <span style={{ fontWeight:900, fontSize:12, color:"#fbbf24", letterSpacing:1 }}>{duel.mode}</span>
          <span style={{ color:"#475569", fontSize:10 }}>·</span>
          <span style={{ fontWeight:700, fontSize:10.5, color:"#94a3b8" }}>Premier à {manchesToWin}</span>
        </div>
        <button onClick={()=>setShowVolees(true)} style={{ background:"#0f0a1a", border:"1px solid #4c1d9544", color:"#a78bfa", cursor:"pointer", fontSize:11, fontWeight:800, padding:"5px 10px", borderRadius:8 }}><EmoIcon e="📊" size={11} style={{verticalAlign:"-1px",marginRight:4}}/>VOLÉES</button>
      </div>

      {/* CARTES JOUEURS */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr auto 1fr", padding:"12px 10px", gap:8, alignItems:"stretch", background:"linear-gradient(180deg,#0a0a0a,#0f0f12)", borderBottom:"1px solid #1a1a1a", flexShrink:0 }}>
        {cards.map((c, ci) => {
          const isActif = c.id === activeId;
          const fin = isFinishableScore(c.p.reste); // finish possible → FOND de la carte en rouge
          const jaune = isActif && !fin;   // le joueur qui joue : carte jaune, texte cerné de noir
          const el = (
            <div key={c.id} style={{ position:"relative", overflow:"hidden", borderRadius:14, padding:"10px 8px", textAlign:"center",
              background: fin
                ? (isActif ? "linear-gradient(135deg,#8f1d1d,#3a0808)" : "linear-gradient(135deg,#3a1010,#1a0707)")
                : (isActif ? FOND_CARTE_JAUNE : "linear-gradient(135deg,#0a0a14,#070710)"),
              animation: jaune ? "scActiveJaune 2.4s ease-in-out infinite" : "none",
              border: fin ? `1px solid ${isActif ? "#ef4444" : "#ef444455"}` : (isActif ? "1px solid #000" : "1px solid #1a1a1a"),
              // l'anneau noir est posé EN DUR : si le téléphone « réduit les animations », l'animation
              // (qui le dessine aussi) s'arrête tout de suite et il disparaissait.
              boxShadow: fin && isActif ? "0 0 22px #ef444466, inset 0 0 24px #ef444426" : jaune ? "0 0 0 2px #000" : "none",
              opacity: isActif ? 1 : .55, transform: isActif ? "scale(1)" : "scale(0.96)", transition:"all .3s" }}>
              {/* Le nom (hauteur FIXE : le score ne saute pas au changement de tour). Pas de point
                  orange quand c'est son tour : la carte jaune/rouge le dit déjà. « (toi) » est à
                  part : un pseudo long se coupe (« … ») mais « (toi) » reste toujours lisible. */}
              <div style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:3, height:18, marginBottom:2 }}>
                <span style={{ minWidth:0, fontWeight:800, fontSize: isActif ? 13 : 11, lineHeight:"16px", color:isActif?"#fbbf24":"#64748b", letterSpacing:.5, textTransform:"uppercase", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap",
                  ...(isActif ? { ...texteContoure(1.5), padding:"1px 1.5px" } : {}) }}>{c.pseudo}</span>
                {c.id===meId && <span style={{ flexShrink:0, fontWeight:800, fontSize: isActif ? 10.5 : 9.5, lineHeight:"16px", color:isActif?"#fbbf24":"#64748b", letterSpacing:.3, textTransform:"uppercase",
                  ...(isActif ? { ...texteContoure(1), padding:"1px 1px" } : {}) }}>(toi)</span>}
              </div>
              <div style={{ fontSize:64, fontWeight:900, lineHeight:.95, color:isActif?"#fff":"#475569", margin:"2px 0", fontVariantNumeric:"tabular-nums",
                ...(isActif ? texteContoure(epaisseurContour(64)) : {}) }}>{c.p.reste}</div>
              <div style={{ display:"flex", gap:4, justifyContent:"center", marginTop:4 }}>
                {Array.from({length:manchesToWin}).map((_,mi)=>(
                  <div key={mi} style={{ width:8, height:8, borderRadius:"50%",
                    background: mi<c.p.manches ? (jaune ? "#000" : isActif?"#fbbf24":"#f97316aa") : (isActif ? "transparent" : "#1a1a1a"),
                    boxShadow: jaune ? (mi<c.p.manches ? "none" : "inset 0 0 0 1.5px #000")
                      : isActif ? (mi<c.p.manches ? "0 0 8px #fbbf24" : "inset 0 0 0 1.5px #ffffffaa") : "none" }}/>
                ))}
              </div>
            </div>
          );
          if (ci===0) return [el, (
            <div key="vs" style={{ display:"flex", alignItems:"center", justifyContent:"center", padding:"0 2px" }}>
              <div style={{ width:28, height:28, borderRadius:"50%", background:"linear-gradient(135deg,#f97316,#7c3aed)", display:"flex", alignItems:"center", justifyContent:"center", boxShadow:"0 0 12px #f9731644" }}><Swords size={14} color="#fff"/></div>
            </div>
          )];
          return el;
        })}
      </div>

      {/* STATS LIGNE */}
      <div style={{ padding:"6px 12px", background:"#0a0a0a", borderBottom:"1px solid #1a1a1a", flexShrink:0, display:"flex", alignItems:"center", gap:8, fontSize:11 }}>
        <span style={{ color:"#64748b", fontWeight:700 }}><EmoIcon e="🎯" size={11} style={{verticalAlign:"-1px",marginRight:3}}/>Moy <strong style={{ color:"#94a3b8" }}>{state.players[activeId].mancheMoy}</strong></span>
        <span style={{ color:"#475569" }}>·</span>
        <span style={{ color:"#64748b", fontWeight:700 }}>Préc <strong style={{ color:"#94a3b8" }}>{state.players[activeId].scorePrecedent ?? "—"}</strong></span>
        <span style={{ color:"#475569" }}>·</span>
        <span style={{ color:"#64748b", fontWeight:700 }}><EmoIcon e="🎯" size={11} style={{verticalAlign:"-1px",marginRight:3}}/><strong style={{ color:"#94a3b8" }}>{state.players[activeId].flechettes}</strong></span>
        {volleys.length===0 && <span style={{ marginLeft:"auto", color:"#6ee7b7", fontWeight:700, fontSize:10.5 }}>🎲 {startPseudo} commence</span>}
      </div>

      {/* RACCOURCIS RAPIDES — les 8 se partagent la largeur (pas de défilement : le 180 était
          coupé sur un téléphone de 375 px) ; 44 px de haut (un peu moins sur les écrans très courts,
          sinon le bas du pavé sortait de l'écran d'un iPhone SE), la taille conseillée pour un pouce. */}
      <div style={{ display:"flex", gap:4, padding:"6px 8px", background:"#0a0a0a", flexShrink:0, borderBottom:"1px solid #1a1a1a", opacity:disabled?.4:1 }}>
        {quickScores.map(qs => (
          <button key={qs} onPointerDown={tap(()=>{ if(!disabled) envoyer(qs); })} style={{ flex:"1 1 0", minWidth:0, height:"min(44px, 7.2vh)", padding:0, borderRadius:10, border:"1px solid #2a2a2a", background:"linear-gradient(135deg,#1a1a1a,#0f0f0f)", color:"#fbbf24", fontWeight:900, fontSize:"clamp(14px, 4.3vw, 18px)", fontVariantNumeric:"tabular-nums", cursor:"pointer" }}>{qs}</button>
        ))}
      </div>

      {/* INPUT + VALIDER */}
      <div style={{ padding:"8px 12px", background:"#0a0a0a", flexShrink:0, borderBottom:"1px solid #1a1a1a" }}>
        <div style={{ display:"flex", gap:8, alignItems:"center" }}>
          <div style={{ flex:1, background:"linear-gradient(135deg,#0f0f0f,#1a1a1a)", border:`1px solid ${input?"#f97316aa":"#2a2a2a"}`, borderRadius:12, padding:"10px 16px", display:"flex", alignItems:"center", gap:8 }}>
            <span style={{ fontSize:14, color: disabled?"#a78bfa":input?"#f97316":"#475569" }}>{disabled?"⏳":"⌨️"}</span>
            <span style={{ fontSize: disabled?15:22, fontWeight:900, color: disabled?"#a78bfa":input?"#fff":"#475569", flex:1, fontVariantNumeric:"tabular-nums", letterSpacing:1, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{disabled ? `${advPseudo} joue…` : (input || "Tape un score…")}</span>
          </div>
          <button onPointerDown={tap(()=>{ if(!disabled) (input ? envoyer() : envoyer(0)); })} style={{ minWidth:92, background: input?"linear-gradient(135deg,#22c55e,#16a34a)":"linear-gradient(135deg,#9a3412,#ea580c)", border:"none", borderRadius:12, padding:"11px 16px", fontWeight:900, fontSize:input?14:11.5, color:"#fff", cursor:"pointer", whiteSpace:"nowrap", opacity:disabled?.4:1 }}>{input ? <EmoText s="✓ VALIDER" size={16} gap={6}/> : "NO SCORE"}</button>
        </div>
      </div>

      {/* CLAVIER */}
      <div style={{ padding:"8px 10px 10px", background:"#0a0a0a", flex:1, display:"flex", flexDirection:"column", gap:6 }}>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(3, 1fr)", gap:6, flex:1 }}>
          {["1","2","3","4","5","6","7","8","9"].map(n => (
            <button key={n} onPointerDown={tap(()=>{ if(!disabled) appuyer(n); })} style={{ borderRadius:14, border:"1px solid #2a2a2a", background:"linear-gradient(135deg,#1f1f25,#0f0f15)", color:"#f1f5f9", fontSize:30, fontWeight:800, cursor:"pointer", fontVariantNumeric:"tabular-nums", opacity:disabled?.35:1 }}>{n}</button>
          ))}
          <button onPointerDown={tap(()=>{ if(canUndo) annuler(); })} style={{ borderRadius:14, border:"1px solid #7f1d1d44", background:"linear-gradient(135deg,#2a0a0a,#1a0608)", color:"#ef4444", fontSize:24, fontWeight:800, cursor:"pointer", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", opacity:canUndo?1:.35 }}>
            <span style={{ lineHeight:1 }}>⬅</span><span style={{ fontSize:9, fontWeight:900, letterSpacing:1, marginTop:2 }}>RETOUR</span>
          </button>
          <button onPointerDown={tap(()=>{ if(!disabled) appuyer("0"); })} style={{ borderRadius:14, border:"1px solid #2a2a2a", background:"linear-gradient(135deg,#1f1f25,#0f0f15)", color:"#f1f5f9", fontSize:30, fontWeight:800, cursor:"pointer", opacity:disabled?.35:1 }}>0</button>
          <button onPointerDown={tap(()=>{ if(!disabled) (input ? envoyer() : envoyer(0)); })} style={{ borderRadius:14, border:"none", background: input?"linear-gradient(135deg,#22c55e,#16a34a)":"linear-gradient(135deg,#9a3412,#ea580c)", color:"#fff", fontSize:input?32:13, fontWeight:900, lineHeight:1, cursor:"pointer", letterSpacing:input?0:.5, display:"flex", alignItems:"center", justifyContent:"center", opacity:disabled?.35:1 }}>{input ? "✓" : "NO SCORE"}</button>
        </div>
      </div>
    </div>
  );
};

// petit alias local (moyenne 3 fléchettes) pour l'écran de fin
const moyenneJoueur3 = (p) => (p && p.flechettes > 0 ? Math.round((p.totalPoints / p.flechettes) * 3) : 0);

// Écran de création d'invitation (côté challenger) : config → envoi → attente.
const ScoreurOnlineCreate = ({ adversaireId, joueur, setPage }) => {
  const [adv, setAdv] = useState(null);
  const [form, setForm] = useState({ mode:"501", manches:1 });
  const [invite, setInvite] = useState(null);
  const [phase, setPhase] = useState("config"); // config | waiting | refused | expired
  const [sending, setSending] = useState(false);

  useEffect(() => {
    sb(`joueurs?id=eq.${adversaireId}&select=id,pseudo,photo,drix`)
      .then(r => setAdv(r?.[0] || { id:adversaireId, pseudo:"Joueur" }))
      .catch(() => setAdv({ id:adversaireId, pseudo:"Joueur" }));
  }, [adversaireId]);

  // Attente de la réponse : on interroge le duel toutes les 2,5 s.
  useEffect(() => {
    if (phase !== "waiting" || !invite?.id) return;
    const t0 = Date.now();
    const iv = setInterval(async () => {
      try {
        const r = await sb(`duels?id=eq.${invite.id}&select=statut`);
        const st = r?.[0]?.statut;
        if (st === "en_cours") { clearInterval(iv); setPage("scoreur-online-play-"+invite.id); return; }
        if (st === "refuse")   { clearInterval(iv); setPhase("refused"); return; }
        if (Date.now() - t0 > ONLINE_INVITE_TTL) {
          clearInterval(iv);
          sb(`duels?id=eq.${invite.id}`, { method:"PATCH", body:JSON.stringify({ statut:"abandonne" }), prefer:"return=minimal" }).catch(()=>{});
          setPhase("expired");
        }
      } catch { /* on réessaiera au prochain tick */ }
    }, 2500);
    return () => clearInterval(iv);
  }, [phase, invite?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const envoyer = async () => {
    if (sending || !adv) return;
    setSending(true);
    try {
      const res = await sb("duels", { method:"POST", body:JSON.stringify({
        challenger_id:joueur.id, challenger_pseudo:joueur.pseudo,
        defie_id:adversaireId, defie_pseudo:adv.pseudo,
        statut:"en_attente", type:"amical",
        mode:form.mode, manches:form.manches,
        date:Date.now(), valide_challenger:false, valide_defie:false,
        score_manches_challenger:0, score_manches_defie:0,
      })});
      const nd = Array.isArray(res) ? res[0] : res;
      if (nd?.id) { setInvite(nd); setPhase("waiting"); }
      else throw new Error("no-id");
    } catch {
      window.dpToast?.("Impossible d'envoyer l'invitation. Réessaie dans un instant.", "error", 5000);
    }
    setSending(false);
  };

  const annuler = () => {
    if (invite?.id) sb(`duels?id=eq.${invite.id}`, { method:"PATCH", body:JSON.stringify({ statut:"abandonne" }), prefer:"return=minimal" }).catch(()=>{});
    setPage("profil-joueur-"+adversaireId);
  };

  const advPseudo = adv?.pseudo || "Joueur";

  return (
    <div style={{ maxWidth:520, margin:"0 auto", padding:"20px 16px" }}>
      <button onClick={()=> phase==="waiting" ? annuler() : setPage("profil-joueur-"+adversaireId)}
        style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", display:"flex", alignItems:"center", gap:6, fontSize:14, marginBottom:16, padding:0 }}>
        <ArrowLeft size={16}/> Retour
      </button>

      <div style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:8, marginBottom:6 }}>
        <EmoIcon e="🌐" size={22} color="#6ee7b7"/>
        <h2 style={{ fontWeight:900, fontSize:22, color:C.text, textAlign:"center" }}>Jouer en ligne</h2>
      </div>
      <p style={{ textAlign:"center", color:"#6ee7b7", fontWeight:700, fontSize:13, marginBottom:20 }}>Partie amicale · sans DRIX · compte pour l'XP</p>

      <div style={{ display:"flex", alignItems:"center", gap:14, background:"#16161c", border:`1px solid ${C.border}`, borderRadius:16, padding:14, marginBottom:18 }}>
        <div style={{ width:52, height:52, borderRadius:"50%", overflow:"hidden", flexShrink:0, border:"2px solid #34d399", background:"#34d39922", display:"flex", alignItems:"center", justifyContent:"center" }}>
          {adv?.photo ? <img src={adv.photo} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/> : <RankIcon drix={adv?.drix||1000} size={24}/>}
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ color:C.muted, fontSize:12 }}>Contre</div>
          <div style={{ fontWeight:800, fontSize:17, color:C.text, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{advPseudo}</div>
        </div>
      </div>

      {phase === "config" && (<>
        <div style={{ marginBottom:16 }}>
          <div style={{ fontSize:12, color:C.muted, fontWeight:700, marginBottom:7, letterSpacing:.5 }}>MODE</div>
          <div style={{ display:"flex", gap:8 }}>
            {["501","301"].map(m => <OnlineOptBtn key={m} active={form.mode===m} onClick={()=>setForm(f=>({...f,mode:m}))}>{m}</OnlineOptBtn>)}
          </div>
        </div>
        <div style={{ marginBottom:22 }}>
          <div style={{ fontSize:12, color:C.muted, fontWeight:700, marginBottom:7, letterSpacing:.5 }}>MANCHES GAGNANTES</div>
          <div style={{ display:"flex", gap:8 }}>
            {[1,2,3].map(n => <OnlineOptBtn key={n} active={form.manches===n} onClick={()=>setForm(f=>({...f,manches:n}))}>{n}</OnlineOptBtn>)}
          </div>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:8, background:"#12203a", border:"1px solid #3b82f633", borderRadius:10, padding:"10px 12px", marginBottom:18, color:"#93c5fd", fontSize:12.5, lineHeight:1.4 }}>
          <EmoIcon e="🎲" size={16} color="#93c5fd"/> Le premier joueur est tiré au sort. Chacun marque son score sur son téléphone.
        </div>
        <button onClick={envoyer} disabled={sending || !adv} style={{ width:"100%", background:"linear-gradient(135deg,#34d399,#059669)", border:"none", color:"#04160e", borderRadius:12, padding:"15px 0", cursor:sending?"wait":"pointer", fontWeight:900, fontSize:16, opacity:(sending||!adv)?.7:1 }}>
          {sending ? "Envoi…" : "📨 Envoyer l'invitation"}
        </button>
      </>)}

      {phase === "waiting" && (
        <div style={{ textAlign:"center", padding:"10px 0" }}>
          <div style={{ margin:"0 auto 18px", width:64, height:64, borderRadius:"50%", border:"3px solid #34d39933", borderTopColor:"#34d399", animation:"onlineSpin 1s linear infinite" }}/>
          <style>{`@keyframes onlineSpin{to{transform:rotate(360deg)}}@keyframes onlinePulse{0%,100%{opacity:.4}50%{opacity:1}}`}</style>
          <div style={{ fontWeight:800, fontSize:17, color:C.text, marginBottom:6 }}>En attente de {advPseudo}…</div>
          <div style={{ color:C.muted, fontSize:13, marginBottom:4, animation:"onlinePulse 1.5s ease infinite" }}>Une invitation vient d'apparaître sur son téléphone</div>
          <div style={{ color:"#64748b", fontSize:11, marginBottom:22 }}>(il doit avoir l'appli ouverte)</div>
          <button onClick={annuler} style={{ background:"#1e1e1e", border:`1px solid ${C.border}`, color:C.muted, borderRadius:10, padding:"11px 24px", cursor:"pointer", fontWeight:700, fontSize:14 }}>Annuler</button>
        </div>
      )}

      {phase === "refused" && (
        <div style={{ textAlign:"center", padding:"14px 0" }}>
          <div style={{ fontSize:44, marginBottom:10 }}>🙅</div>
          <div style={{ fontWeight:800, fontSize:17, color:C.text, marginBottom:18 }}>{advPseudo} a refusé l'invitation.</div>
          <button onClick={()=>setPage("profil-joueur-"+adversaireId)} style={{ background:C.accent, border:"none", color:"#fff", borderRadius:10, padding:"12px 26px", cursor:"pointer", fontWeight:800, fontSize:15 }}>Retour</button>
        </div>
      )}

      {phase === "expired" && (
        <div style={{ textAlign:"center", padding:"14px 0" }}>
          <div style={{ fontSize:44, marginBottom:10 }}>⏱️</div>
          <div style={{ fontWeight:800, fontSize:17, color:C.text, marginBottom:8 }}>{advPseudo} n'a pas répondu à temps.</div>
          <div style={{ color:C.muted, fontSize:13, marginBottom:18 }}>Vérifie qu'il a bien l'appli ouverte.</div>
          <div style={{ display:"flex", gap:8, justifyContent:"center" }}>
            <button onClick={()=>{ setInvite(null); setPhase("config"); }} style={{ background:"linear-gradient(135deg,#34d399,#059669)", border:"none", color:"#04160e", borderRadius:10, padding:"12px 22px", cursor:"pointer", fontWeight:800, fontSize:15 }}>Réessayer</button>
            <button onClick={()=>setPage("profil-joueur-"+adversaireId)} style={{ background:"#1e1e1e", border:`1px solid ${C.border}`, color:C.muted, borderRadius:10, padding:"12px 22px", cursor:"pointer", fontWeight:700, fontSize:15 }}>Retour</button>
          </div>
        </div>
      )}
    </div>
  );
};

// Aiguillage : "create" (challenger) ou "play" (partie en cours). Pas de hook ici.
const ScoreurOnline = ({ mode, adversaireId, duelId, joueur, setPage }) =>
  mode === "play"
    ? <ScoreurOnlinePlay duelId={duelId} joueur={joueur} setPage={setPage}/>
    : <ScoreurOnlineCreate adversaireId={adversaireId} joueur={joueur} setPage={setPage}/>;

const ScoreurDuel = ({ duelId, joueur, setPage }) => {
  const [duel, setDuel] = useState(null);
  const [drixData, setDrixData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [newBadges, setNewBadges] = useState([]);
  const [replayOpen, setReplayOpen] = useState(false);
  const [replayForm, setReplayForm] = useState({ mode:"501", manches:1, type:"drix" });
  const [replayLoading, setReplayLoading] = useState(false);

  useEffect(() => {
    sb(`duels?id=eq.${duelId}&select=*`)
      .then(async r => {
        const d = r?.[0];
        if (d) {
          // Calcul DRIX — fallback 1000 si fetch échoue
          let drix1 = 1000, drix2 = 1000;
          try {
            const players = await sb(`joueurs?id=in.(${d.challenger_id},${d.defie_id})&select=id,drix`);
            if (players?.length) {
              const p1 = players.find(p => p.id === d.challenger_id);
              const p2 = players.find(p => p.id === d.defie_id);
              drix1 = p1?.drix || 1000;
              drix2 = p2?.drix || 1000;
            }
          } catch {}
          setDuel({ ...d, challenger_drix: drix1, defie_drix: drix2 });
          // Partie amicale → pas de DRIX affiché
          if (d.type !== "amical") {
            const K   = 32 * Math.max(1, d.manches || 1);
            const EA1 = 1 / (1 + Math.pow(10, (drix2 - drix1) / 400)); // P(challenger gagne)
            const EA2 = 1 - EA1;                                         // P(défié gagne)
            setDrixData({
              challenger: { gain: Math.round(K * EA2), perte: Math.round(K * EA1) },
              defie:      { gain: Math.round(K * EA1), perte: Math.round(K * EA2) },
            });
          }
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [duelId]);

  const handleDuelTermine = async ({ gagnantId } = {}) => {
    if (!joueur) return;
    try {
      const [stats, duels, drixMvts, amis, trn, wtrn, extremes] = await Promise.all([
        sb(`stats_joueurs?joueur_id=eq.${joueur.id}&select=*`).then(r=>r?.[0]),
        sb(`duels?or=(challenger_id.eq.${joueur.id},defie_id.eq.${joueur.id})&order=date.desc&select=*`),
        sb(`drix_mouvements?joueur_id=eq.${joueur.id}&order=date.desc&limit=200&select=drix_apres&or=(resultat.is.null,resultat.neq.saison)`).catch(()=>[]),
        sb(`amis?or=(joueur_id.eq.${joueur.id},ami_id.eq.${joueur.id})&select=statut`).catch(()=>[]),
        sb(`tournois_potes_joueurs?joueur_id=eq.${joueur.id}&select=tournoi_id`).catch(()=>[]),
        tournoisGagnes(sb, joueur.id),   // tournois_potes n'a pas de gagnant_id (voir AppJoueurs)
        // Record DRIX et « Tueur de géants » sur TOUT l'historique (les 200 derniers mouvements
        // ne suffisent plus, et ne contenaient même pas `resultat` / `variation` ici).
        extremesDrix(joueur.id),
      ]);
      const vals = computeBadgeValues(joueur, stats, duels||[], drixMvts||[], amis||[], (trn||[]).length, (wtrn||[]).length, 0, 0, extremes);
      const stored = getBadgesStored(joueur.id);
      const freshUnlocked = ALL_BADGES.filter(b=>b.val(vals)>=b.seuil);
      // On n'efface JAMAIS un badge déjà rangé : une lecture ratée le ferait « redécouvrir »
      // (et republier) au match suivant.
      storeBadgesSet(joueur.id, new Set([...stored, ...freshUnlocked.map(b=>b.id)]));
      // v152 : record DRIX et « Tueur de géants » sont lus sur TOUT l'historique. Les badges
      // retrouvés ainsi sont ANCIENS (≈ 40 joueurs) : la 1re fois, on les range sans annonce.
      const cleV2 = `dp_badges_v2_${joueur.id}`;
      let premiereV2 = false;
      try { premiereV2 = !localStorage.getItem(cleV2); localStorage.setItem(cleV2, "1"); } catch { /* stockage indisponible */ }
      const RETROUVES = new Set(["d_giant", "dr_1200", "dr_1500", "dr_2000"]);
      // ANTI-INONDATION du Comptoir : on ne publie/félicite un badge QUE si on avait déjà
      // une base locale fiable. Si elle est vide (nouvel appareil / cache vidé), republier
      // ferait apparaître TOUTE la liste des anciens badges d'un coup → on enregistre en
      // silence. Et on ne publie jamais une avalanche (>3 d'un coup = base locale périmée).
      const nouveaux = stored.size > 0 ? freshUnlocked.filter(b=>!stored.has(b.id) && !(premiereV2 && RETROUVES.has(b.id))) : [];
      const justUnlocked = nouveaux.length <= 3 ? nouveaux : [];
      if (justUnlocked.length > 0) {
        setNewBadges(justUnlocked);
        // Notification navigateur pour les nouveaux badges
        if ("Notification" in window && Notification.permission === "granted") {
          try {
            const cnt = justUnlocked.length;
            const body = cnt === 1
              ? `Tu as débloqué le badge "${justUnlocked[0].nom}" ! 🏅`
              : `Tu as débloqué ${cnt} nouveaux badges ! 🏅`;
            navigator.serviceWorker?.ready.then(reg => {
              reg.showNotification("🎯 DartPoint", { body, icon:"/icon-192.png", badge:"/icon-192.png", tag:"new-badge" });
            }).catch(() => { try { new Notification("🎯 DartPoint", { body, icon:"/icon-192.png" }); } catch {} });
          } catch {}
        }
        // Publier chaque nouveau badge sur le Comptoir
        for (const badge of justUnlocked) {
          sb("wall_posts", { method:"POST", body:JSON.stringify({
            joueur_id: joueur.id,
            joueur_pseudo: joueur.pseudo,
            joueur_photo: joueur.photo || null,
            contenu: `__BADGE__|${JSON.stringify({id:badge.id,emoji:badge.emoji,nom:badge.nom,desc:badge.desc,couleur:badge.couleur})}`,
            date: Date.now(),
          })}).catch(()=>{});
        }
      }
    } catch (e) {
      console.warn("Badge check failed", e);
    }
  };

  const handleRejouer = async () => {
    if (!duel || replayLoading) return;
    setReplayLoading(true);
    try {
      const res = await sb("duels", { method:"POST", body:JSON.stringify({
        challenger_id: duel.challenger_id, challenger_pseudo: duel.challenger_pseudo,
        defie_id: duel.defie_id, defie_pseudo: duel.defie_pseudo,
        statut:"accepte", type: duel.type,
        mode: duel.mode, manches: duel.manches,
        date: Date.now(), valide_challenger:false, valide_defie:false,
        score_manches_challenger:0, score_manches_defie:0,
      }) });
      const newDuel = Array.isArray(res) ? res[0] : res;
      if (newDuel?.id) setPage("scoreur-duel-"+newDuel.id);
    } catch(e) { console.error("Replay duel:", e); }
    setReplayLoading(false);
  };

  if (loading) return <Spinner/>;
  if (!duel) return <div style={{ textAlign:"center",padding:60,color:C.muted }}>Duel introuvable</div>;

  return (
    <>
      {/* key={duel.id} force le remount complet du Scoreur quand on rejoue un nouveau duel */}
      <Scoreur key={duel.id} duel={duel} drixData={drixData} onDuelTermine={handleDuelTermine} onRejouer={handleRejouer} setPage={setPage}/>
      {newBadges.length > 0 && (
        <BadgesRecapModal badges={newBadges} onClose={()=>setNewBadges([])} setPage={setPage}/>
      )}
    </>
  );
};

// ── FOOTER ────────────────────────────────────────────────────────────────────
const Footer = ({ setPage, onOpenHelp }) => (
  <footer style={{ background:"#111",borderTop:`1px solid ${C.border}`,padding:"24px 20px",marginTop:40 }}>
    <div style={{ maxWidth:1100,margin:"0 auto",display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:12 }}>
      <div><div style={{ fontWeight:800,fontSize:16,color:C.accent,marginBottom:2 }}><EmoText s="🎯 DartPoint" size={16}/></div><p style={{ color:C.muted,fontSize:12 }}>Le guide des bars à fléchettes en France</p></div>
      <div style={{ display:"flex",gap:12,flexWrap:"wrap",alignItems:"center" }}>
      {[["bars","Bars"],["associations","Assos"],["tournois","Tournois"],["joueurs","Joueurs"],["drix","DRIX"],["scoreur","Scoreur"],["jeux","Jeux"],["proposer","Proposer"],["apropos","À propos"],["contact","Contact"],["mentions","Mentions légales"]].map(([p,l])=>(
          <button key={p} onClick={()=>setPage(p)} style={{ background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:12 }}><EmoText s={l}/></button>
        ))}
        {onOpenHelp && (
          <button onClick={onOpenHelp} style={{ background:"none",border:"1px solid #2a2a3a",borderRadius:8,color:"#6b7280",cursor:"pointer",fontSize:12,padding:"3px 10px",display:"flex",alignItems:"center",gap:5,touchAction:"manipulation" }}>
            <EmoIcon e="📋" size={13}/>Aide
          </button>
        )}
        <button onClick={()=>setPage("adminlogin")} aria-label="Admin" style={{ background:"none",border:"none",color:"#3a3a3a",cursor:"pointer",fontSize:11,display:"inline-flex" }}><EmoIcon e="⚙" size={13}/></button>
      </div>
    </div>
  </footer>
);

// ── ONBOARDING ────────────────────────────────────────────────────────────────
const ONBOARDING_SECTIONS = [
  {
    emoji: "🎯",
    title: "Bienvenue sur DartPoint",
    body: "Le premier réseau social dédié aux joueurs de fléchettes en France. DartPoint n'est pas un jeu en ligne — tout se passe en physique, dans les bars, entre amis.",
    accent: "#f97316",
  },
  {
    emoji: "🗺️",
    title: "Trouve où jouer près de chez toi",
    body: "DartPoint recense les bars à fléchettes partout en France avec une carte interactive. Retrouve les adresses, horaires, photos et avis de chaque établissement.",
    sub: "Ton bar n'est pas encore référencé ? Propose-le en 2 minutes depuis la section \"Trouve ton spot\" — c'est gratuit et ça aide toute la communauté !",
    accent: "#22c55e",
  },
  {
    emoji: "👥",
    title: "Un réseau social de la fléchette",
    body: "Crée ton profil, affilie-toi à un bar, défie tes amis en physique et enregistre vos scores ensemble.",
    accent: "#60a5fa",
  },
  {
    emoji: "💎",
    title: "Le système DRIX",
    body: "Un classement ELO propre aux fléchettes. Chaque duel physique te fait gagner ou perdre des points DRIX selon le niveau de ton adversaire.",
    sub: "Monte dans les rangs : Débutant → Amateur → Confirmé → Expert → Élite",
    accent: "#a78bfa",
  },
  {
    emoji: "🎮",
    title: "Les mini-jeux",
    body: "Entraîne-toi avec le Scoreur 501/301, apprends à calculer les finishes, et découvre Le Capital et d'autres jeux pour progresser.",
    accent: "#34d399",
  },
  {
    emoji: "🍺",
    title: "Trouve ton bar",
    body: "Recherche les bars à fléchettes près de chez toi, consulte leurs fiches, photos et avis. Tu connais un bar pas encore référencé ? Propose-le en 2 minutes !",
    accent: "#f97316",
  },
  {
    emoji: "📍",
    title: "Important",
    body: "DartPoint est une communauté. Plus vous êtes nombreux à référencer vos bars et enregistrer vos duels, plus le réseau devient puissant.",
    accent: "#facc15",
    highlight: true,
  },
];


// ── APP ───────────────────────────────────────────────────────────────────────
// ── HELP CONTENT par page ─────────────────────────────────────────────────────
// ── Écran d'accueil / onboarding : carrousel multi-pages « donne envie de créer un compte » ──
const AIDE_PASSEE = "dp_aide_auto_off";
const Onboarding = ({ onDone, setPage, hasAccount = false }) => {
  const SLIDES = [
    { key:"welcome", emoji:"🎯", accent:"#f97316", title:"Bienvenue sur Dart Point",
      body:"Le réseau social des joueurs de fléchettes. Ici, tout se passe en vrai : dans les bars, entre potes. Voici ce qui t'attend 👇", visual:"logo" },
    { key:"communaute", emoji:"👥", accent:"#60a5fa", title:"Rejoins la communauté",
      body:"Crée ton profil, affilie-toi à ton bar ou ton asso, ajoute tes amis et vois qui joue près de chez toi.", benefit:"Tu ne joues plus jamais tout seul" },
    { key:"profil", emoji:"🪪", accent:"#60a5fa", title:"Regarde le profil de tes amis",
      body:"Niveau DRIX, rang, forme du moment, stats détaillées… ouvre le profil de chaque joueur, et suis le tien.", visual:"profil", benefit:"Connais tes adversaires avant de jouer" },
    { key:"drix", emoji:"💎", accent:"#a78bfa", title:"Découvre ton VRAI niveau",
      body:"Le DRIX, c'est ton classement fléchettes (comme aux échecs). Chaque duel réel te fait monter ou descendre. Grimpe les rangs : Débutant → Élite.", visual:"drix", benefit:"Un vrai niveau, rien qu'à toi" },
    { key:"stats", emoji:"📊", accent:"#22c55e", title:"Tes stats et celles des autres",
      body:"Ta moyenne, ton pourcentage de finish, ton historique de matchs… et compare-toi aux autres joueurs.", visual:"stats", benefit:"Suis tes progrès match après match" },
    { key:"jeux", emoji:"🎮", accent:"#34d399", title:"Joue et progresse",
      body:"Scoreur 501/301, Le Capital, Touché-Coulé, Double Down, entraînement au finish… plein de mini-jeux pour t'améliorer.", visual:"games" },
    { key:"tournois", emoji:"🏆", accent:"#f59e0b", title:"Organise et défie",
      body:"Monte des tournois entre potes, lance des défis et suis tes rivalités de la semaine.", benefit:"Des soirées fléchettes mémorables" },
    { key:"final", emoji:"🚀", accent:"#f97316", title:"Prêt à te lancer ?",
      body: hasAccount ? "Te revoilà ! Tout est prêt, à toi de jouer." : "Crée ton compte gratuit et rejoins la communauté Dart Point.", visual:"recap" },
  ];
  const last = SLIDES.length - 1;
  const [idx, setIdx] = useState(0);
  const touchX = useRef(null);
  const s = SLIDES[idx];

  const done = () => { try { localStorage.setItem("dp_onboarding_done", "true"); } catch(e){ /* ignore */ } onDone && onDone(); };
  const creerCompte = () => { done(); setPage && setPage("inscription"); };
  // « Passer » = plus aucun tutoriel : les fiches d'aide ne s'ouvrent plus toutes seules non plus
  // (elles restent dans le menu, « Aide de cette page »).
  const passer = () => { try { localStorage.setItem(AIDE_PASSEE, "1"); } catch { /* stockage indisponible */ } done(); };
  const next = () => setIdx(i => Math.min(last, i + 1));
  const prev = () => setIdx(i => Math.max(0, i - 1));
  const onTS = e => { touchX.current = e.touches[0].clientX; };
  const onTE = e => { if (touchX.current == null) return; const dx = e.changedTouches[0].clientX - touchX.current; touchX.current = null; if (dx < -45) next(); else if (dx > 45) prev(); };

  const Visual = () => {
    if (s.visual === "logo")
      return <img src="/logo dart point/logo bandeau.png" alt="Dart Point" style={{ height:54, objectFit:"contain", filter:"drop-shadow(0 0 22px rgba(249,115,22,.6))" }}/>;
    if (s.visual === "drix")
      return <div style={{ width:"100%" }}><StatsPreviewBlock gradientIdSuffix="-onb"/></div>;
    if (s.visual === "profil")
      return (
        <div style={{ width:"100%", maxWidth:330, textAlign:"left" }}>
          <div style={{ background:"linear-gradient(135deg,#1a1206,#0e0e14)", border:"1px solid #f9731640", borderRadius:16, padding:"14px" }}>
            <div style={{ display:"flex", alignItems:"center", gap:12 }}>
              <div style={{ position:"relative", flexShrink:0 }}>
                <div style={{ width:54, height:54, borderRadius:"50%", border:"2.5px solid #f97316", background:"#20160a", display:"flex", alignItems:"center", justifyContent:"center", fontSize:23, fontWeight:900, color:"#f97316" }}>A</div>
                <div style={{ position:"absolute", top:-4, right:-4, width:21, height:21, borderRadius:"50%", background:"#f97316", color:"#160a02", fontSize:11, fontWeight:900, display:"flex", alignItems:"center", justifyContent:"center", border:"2px solid #0e0e14" }}>18</div>
                <div style={{ position:"absolute", bottom:1, right:1, width:11, height:11, borderRadius:"50%", background:"#22c55e", border:"2px solid #0e0e14" }}/>
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:19, fontWeight:900, color:"#fff", lineHeight:1 }}>Alex</div>
                <div style={{ display:"inline-flex", alignItems:"center", gap:4, background:"#f9731618", border:"1px solid #f9731640", borderRadius:8, padding:"3px 8px", marginTop:6, fontSize:11, fontWeight:800, color:"#f97316" }}><EmoIcon e="🏆" size={11} color="#f97316"/> LÉGENDE</div>
              </div>
            </div>
            <div style={{ display:"flex", alignItems:"baseline", gap:8, marginTop:12 }}>
              <span style={{ fontSize:37, fontWeight:900, color:"#fff", lineHeight:1 }}>1839</span>
              <span style={{ fontSize:14, fontWeight:800, color:"#94a3b8" }}>DRIX</span>
            </div>
            <div style={{ display:"flex", gap:6, marginTop:9 }}>
              <span style={{ display:"inline-flex", alignItems:"center", gap:4, background:"#12121a", border:"1px solid #2a2a33", borderRadius:8, padding:"3px 9px", fontSize:11, fontWeight:700, color:"#f59e0b" }}><EmoIcon e="🏆" size={11} color="#f59e0b"/> #7/41</span>
              <span style={{ display:"inline-flex", alignItems:"center", gap:4, background:"#12121a", border:"1px solid #2a2a33", borderRadius:8, padding:"3px 9px", fontSize:11, fontWeight:700, color:"#22c55e" }}><EmoIcon e="🔥" size={11} color="#22c55e"/> 2 de suite</span>
            </div>
          </div>
          <div style={{ display:"flex", gap:7, marginTop:8 }}>
            {[["🔥","En feu","Forme","#22c55e"],["🏆","51%","Win","#f59e0b"],["⚡","+38","7 j","#22c55e"],["🎯","73","Finish","#f97316"]].map(([e,v,l,c]) => (
              <div key={l} style={{ flex:1, background:"#111118", border:"1px solid #22222c", borderRadius:11, padding:"9px 4px", textAlign:"center" }}>
                <EmoIcon e={e} size={15} color={c}/>
                <div style={{ fontSize:14, fontWeight:900, color:c, marginTop:2 }}>{v}</div>
                <div style={{ fontSize:9, color:"#94a3b8", fontWeight:600 }}>{l}</div>
              </div>
            ))}
          </div>
        </div>
      );
    if (s.visual === "stats")
      return (
        <div style={{ display:"flex", gap:10, width:"100%", justifyContent:"center" }}>
          {[["Moyenne","45.2"],["Finish","38%"],["Meilleur","140"]].map(([l,v]) => (
            <div key={l} style={{ flex:1, maxWidth:112, background:"#12121a", border:"1px solid #22c55e33", borderRadius:14, padding:"12px 8px", textAlign:"center" }}>
              <div style={{ fontSize:22, fontWeight:900, color:"#22c55e" }}>{v}</div>
              <div style={{ fontSize:11, color:"#94a3b8", fontWeight:600, marginTop:2 }}>{l}</div>
            </div>
          ))}
        </div>
      );
    if (s.visual === "games")
      return (
        <div style={{ display:"flex", flexWrap:"wrap", gap:10, justifyContent:"center" }}>
          {[["🎯","Scoreur"],["🃏","Capital"],["🚢","Touché-Coulé"],["🎲","Double Down"],["🏹","Finish"]].map(([e,l]) => (
            <div key={l} style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:5, background:"#12121a", border:"1px solid #34d39933", borderRadius:14, padding:"10px 12px", minWidth:78 }}>
              <EmoIcon e={e} size={24}/>
              <span style={{ fontSize:11, color:"#cbd5e1", fontWeight:700 }}>{l}</span>
            </div>
          ))}
        </div>
      );
    if (s.visual === "recap")
      return (
        <div style={{ display:"flex", flexDirection:"column", gap:8, width:"100%" }}>
          {[["👥","Une communauté de joueurs"],["💎","Ton classement DRIX"],["📊","Tes stats détaillées"],["🎮","Tous les mini-jeux"],["🏆","Tournois & défis"]].map(([e,l]) => (
            <div key={l} style={{ display:"flex", alignItems:"center", gap:10, background:"#111118", border:"1px solid #f9731625", borderRadius:12, padding:"10px 14px" }}>
              <EmoIcon e={e} size={18}/>
              <span style={{ fontSize:13.5, color:"#f1f5f9", fontWeight:700, flex:1 }}>{l}</span>
              <span style={{ color:"#22c55e", fontSize:15, fontWeight:900 }}>✓</span>
            </div>
          ))}
        </div>
      );
    return (
      <div style={{ width:96, height:96, borderRadius:28, background:`${s.accent}16`, border:`1px solid ${s.accent}40`, display:"flex", alignItems:"center", justifyContent:"center", boxShadow:`0 0 40px ${s.accent}22` }}>
        <EmoIcon e={s.emoji} size={46} color={s.accent}/>
      </div>
    );
  };

  return (
    <div style={{ position:"fixed", inset:0, zIndex:9999, background:"#090909", display:"flex", flexDirection:"column" }}>
      <style>{`@keyframes obIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}`}</style>

      {/* Progression + Passer */}
      <div style={{ flexShrink:0, display:"flex", alignItems:"center", justifyContent:"space-between", padding:"calc(8px + env(safe-area-inset-top)) 10px 4px 18px" }}>
        <div style={{ display:"flex", gap:6 }}>
          {SLIDES.map((_, i) => (
            <div key={i} style={{ width:i===idx?22:7, height:7, borderRadius:4, background:i===idx?s.accent:(i<idx?"#3a3a44":"#26262e"), transition:"all .25s" }}/>
          ))}
        </div>
        <button onClick={passer} style={{ background:"none", border:"none", color:"#C9C6C1", fontSize:15, fontWeight:700, cursor:"pointer", padding:"0 10px", minHeight:44, touchAction:"manipulation" }}>Passer</button>
      </div>

      {/* Slide (swipe) */}
      <div onTouchStart={onTS} onTouchEnd={onTE} style={{ flex:1, overflowY:"auto", overflowX:"hidden", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:"10px 24px 20px", textAlign:"center", WebkitOverflowScrolling:"touch" }}>
        <div key={idx} style={{ animation:"obIn .35s ease", display:"flex", flexDirection:"column", alignItems:"center", gap:22, maxWidth:440, width:"100%" }}>
          <div style={{ minHeight:96, display:"flex", alignItems:"center", justifyContent:"center", width:"100%" }}><Visual/></div>
          <div>
            <h2 style={{ fontSize:23, fontWeight:900, color:"#fff", margin:"0 0 10px", lineHeight:1.25 }}>{s.title}</h2>
            <p style={{ fontSize:15, color:"#b6c0cd", lineHeight:1.65, margin:0 }}>{s.body}</p>
          </div>
          {s.benefit && (
            <div style={{ display:"inline-flex", alignItems:"center", gap:7, background:`${s.accent}14`, border:`1px solid ${s.accent}40`, borderRadius:20, padding:"7px 15px", color:s.accent, fontSize:13, fontWeight:800 }}>
              <span>⭐</span>{s.benefit}
            </div>
          )}
        </div>
      </div>

      {/* Bouton bas */}
      <div style={{ flexShrink:0, padding:"12px 20px calc(18px + env(safe-area-inset-bottom))" }}>
        {idx < last ? (
          <button onClick={next} style={{ width:"100%", padding:"16px 0", background:"linear-gradient(135deg,#f97316,#dc4e08)", color:"#fff", border:"none", borderRadius:16, fontWeight:900, fontSize:16, cursor:"pointer", boxShadow:"0 8px 28px #f9731650", touchAction:"manipulation" }}>
            Suivant →
          </button>
        ) : (
          <>
            <button onClick={hasAccount ? done : creerCompte} style={{ width:"100%", padding:"17px 0", background:"linear-gradient(135deg,#f97316,#dc4e08)", color:"#fff", border:"none", borderRadius:16, fontWeight:900, fontSize:17, cursor:"pointer", boxShadow:"0 8px 32px #f9731660", touchAction:"manipulation", letterSpacing:.3 }}>
              {hasAccount ? "C'est parti ! 🎯" : "Créer mon compte 🚀"}
            </button>
            {!hasAccount && (
              <button onClick={done} style={{ width:"100%", marginTop:10, background:"none", border:"none", color:"#94a3b8", fontSize:13.5, fontWeight:700, cursor:"pointer", padding:10, touchAction:"manipulation" }}>
                J'ai lu, fermer
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

const HELP_CONTENT = {
  home:           { emoji:"🏠", title:"Accueil", items:[
    {icon:"🎯",label:"Lancer une partie",text:"Choisis ton jeu : 501, 301, Cricket, Le Capital, Rush Mode ou un tournoi entre potes. Pas besoin de compte pour jouer."},
    {icon:"⚔️",label:"Match DRIX",text:"Choisis un adversaire et règle le match : un match classé change ton score DRIX, un match amical non."},
    {icon:"🍺",label:"Où jouer ?",text:"Trouve les bars et les clubs de fléchettes près de chez toi, sur la carte ou en liste."},
    {icon:"⏱",label:"Défis du jour",text:"Deux défis chaque jour, une tentative chacun : Finish Speedrun et Scoreur Speedrun."},
    {icon:"💬",label:"Le Comptoir",text:"Les matchs, les victoires et les messages de tes amis."},
    {icon:"☰",label:"Menu",text:"Tout le reste est dans le menu, en haut à droite : amis, tournois, autres jeux, proposer un bar…"},
  ]},
  bars:           { emoji:"🍺", title:"Bars & Associations", items:[
    {icon:"🔍",label:"Recherche",text:"Tape le nom d'une ville ou d'un bar pour filtrer les résultats instantanément. Tu peux aussi utiliser ta géolocalisation pour trouver les bars près de toi."},
    {icon:"🗺️",label:"Vue carte / liste",text:"Bascule entre la carte interactive et la liste pour explorer à ta façon. Sur la carte, clique sur un marqueur pour accéder à la fiche du bar."},
    {icon:"⚡",label:"Bars actifs",text:"Le filtre 'Actifs' montre les bars où des joueurs ont signalé leur présence aujourd'hui. Idéal pour trouver où jouer ce soir !"},
    {icon:"👥",label:"Associations",text:"L'onglet Associations liste les clubs affiliés. Clique sur un club pour voir ses membres, son président et ses informations de contact."},
    {icon:"➕",label:"Ajouter un bar",text:"Tu connais un bar pas encore référencé ? Utilise 'Proposer un bar' depuis le menu. Il sera ajouté automatiquement."},
  ]},
  bar:            { emoji:"🍺", title:"Fiche du bar", items:[
    {icon:"📍",label:"Infos pratiques",text:"Adresse, téléphone, type de cibles (électroniques ou sisal), nombre de cibles disponibles et association affiliée."},
    {icon:"👥",label:"Présences",text:"Signale ta présence ce soir pour que les autres joueurs te trouvent. Les présences se réinitialisent chaque jour à minuit."},
    {icon:"⚔️",label:"Défier un joueur",text:"Depuis la liste des joueurs présents, tu peux lancer un défi directement. Le score sera enregistré et affectera vos DRIX."},
    {icon:"📸",label:"Photos",text:"Ajoute des photos du bar pour aider la communauté. Les photos sont modérées avant publication."},
    {icon:"⭐",label:"Avis",text:"Laisse un avis sur le bar (note + commentaire). Les avis des membres de la communauté sont visibles par tous."},
    {icon:"⚠️",label:"Signaler",text:"Si les informations du bar sont incorrectes ou obsolètes, signale-le. Notre équipe corrigera la fiche."},
  ]},
  associations:   { emoji:"🫂", title:"Associations & clubs", items:[
    {icon:"🔍",label:"Trouver un club",text:"Parcours la liste ou la carte pour trouver une association de fléchettes près de chez toi."},
    {icon:"📋",label:"Infos du club",text:"Chaque fiche club affiche les jours et lieux d'entraînement, le président et le contact pour rejoindre le club."},
    {icon:"🍺",label:"Bar affilié",text:"Les associations sont souvent liées à un bar. Clique sur le bar affilié pour voir les présences et les joueurs."},
    {icon:"➕",label:"Proposer un club",text:"Ton club n'est pas encore référencé ? Utilise le bouton 'Proposer une association' en bas de page."},
  ]},
  asso:           { emoji:"🫂", title:"Fiche du club", items:[
    {icon:"🏠",label:"Onglet Club",text:"Infos pratiques du club : jours et lieu d'entraînement, président, contact, bar affilié et carte de localisation."},
    {icon:"👥",label:"Onglet Membres",text:"Classement interne des membres du club par score DRIX. Tu peux cliquer sur un joueur pour voir son profil et le défier."},
    {icon:"📅",label:"Onglet Événements",text:"Les tournois organisés par ce club apparaissent ici, avec les événements à venir et passés."},
    {icon:"✏️",label:"Modifier",text:"Le bouton ✏️ Modifier à côté du nom du club permet de corriger les informations (réservé aux membres et admins)."},
  ]},
  jeux:           { emoji:"🎮", title:"Choisis ton jeu", items:[
    {icon:"🎯",label:"Jeux",text:"501, 301, Cricket, Le Capital, Rush Mode et tournoi entre potes. « Rejouer » reprend les réglages de ta dernière partie libre, avec les scores à zéro."},
    {icon:"🧠",label:"Entraînement",text:"Calcul mental, Finish Speedrun et Scoreur Speedrun."},
    {icon:"⚔️",label:"Compétition",text:"Les matchs qui comptent pour le classement DRIX, tes amis à défier et les défis du jour."},
    {icon:"📊",label:"Ce qui est enregistré",text:"Une partie libre n'est pas enregistrée. Seuls les matchs lancés contre un joueur comptent dans tes stats."},
  ]},
  defi:           { emoji:"⚔️", title:"Défis", items:[
    {icon:"🎯",label:"Lancer un défi",text:"Choisis un ami dans la liste et configure le duel : mode (501/301/Cricket), nombre de manches, et type (classé ou amical). Le duel classé affecte vos DRIX."},
    {icon:"💎",label:"Duels DRIX vs Amical",text:"Un duel 'Classé' modifie vos scores DRIX selon le résultat. Un duel 'Amical' ne change pas les DRIX — idéal pour s'entraîner sans pression."},
    {icon:"📊",label:"Fiche adversaire",text:"Clique sur un ami pour voir sa fiche : dangerosité, taux de victoire, historique face à toi, forme récente et estimation des gains/pertes DRIX."},
    {icon:"⚠️",label:"Contester un résultat",text:"Si un résultat ne correspond pas à la réalité, tu peux le contester dans les 24h. Le duel sera signalé à l'admin."},
    {icon:"👥",label:"Doublette 2v2",text:"Le mode Doublette permet de jouer en équipe de 2. Associe-toi à un ami et affrontez une autre équipe."},
  ]},
  communaute:     { emoji:"👥", title:"Communauté", items:[
    {icon:"📰",label:"Fil d'actualité",text:"Le fil affiche les dernières activités de tes amis : résultats de duels, évolutions DRIX, présences dans les bars et posts publiés."},
    {icon:"✍️",label:"Publier un post",text:"Partage une pensée, une photo de partie ou une victoire avec ta communauté. Tous tes amis verront ton post dans leur fil."},
    {icon:"❤️",label:"Likes & commentaires",text:"Tu peux liker et commenter les posts et résultats de tes amis directement depuis le fil."},
    {icon:"🍺",label:"Présences",text:"Quand un ami signale sa présence dans un bar, ça apparaît dans le fil. Clique pour voir la fiche du bar."},
  ]},
  drix: {
    emoji:"💎", title:"Classement DRIX",
    visual: (
      <div style={{ borderRadius:16, background:"linear-gradient(135deg,#0e0e1e,#0a0a14)", border:"1px solid #1e1e35", padding:"14px 12px" }}>
        {/* Explication ELO — duel visuel */}
        <p style={{ color:"#94a3b8", fontSize:11, fontWeight:700, letterSpacing:1, textTransform:"uppercase", marginBottom:10 }}>Comment les points évoluent ?</p>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-around", marginBottom:14 }}>
          {/* Joueur A */}
          <div style={{ textAlign:"center" }}>
            <div style={{ marginBottom:4,display:"flex",justifyContent:"center" }}><EmoIcon e="🎯" size={28} color={C.accent}/></div>
            <div style={{ fontWeight:800, fontSize:13, color:"#f1f5f9" }}>Toi</div>
            <div style={{ fontSize:12, color:"#a78bfa", fontWeight:700 }}>1 200 pts</div>
            <div style={{ fontSize:10, color:"#94a3b8" }}>Confirmé</div>
          </div>
          {/* Flèches duel */}
          <div style={{ textAlign:"center" }}>
            <div style={{ display:"flex",justifyContent:"center" }}><EmoIcon e="⚔️" size={18} color="#94a3b8"/></div>
            <div style={{ fontSize:9, color:"#4b5572", marginTop:2 }}>DUEL CLASSÉ</div>
          </div>
          {/* Joueur B */}
          <div style={{ textAlign:"center" }}>
            <div style={{ marginBottom:4,display:"flex",justifyContent:"center" }}><EmoIcon e="🎯" size={28} color={C.accent}/></div>
            <div style={{ fontWeight:800, fontSize:13, color:"#f1f5f9" }}>Adversaire</div>
            <div style={{ fontSize:12, color:"#60a5fa", fontWeight:700 }}>1 450 pts</div>
            <div style={{ fontSize:10, color:"#94a3b8" }}>Expert</div>
          </div>
        </div>
        {/* Résultats possibles */}
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:14 }}>
          <div style={{ borderRadius:10, background:"#0d1f0d", border:"1px solid #166534", padding:"10px 12px" }}>
            <div style={{ fontSize:11, fontWeight:700, color:"#22c55e", marginBottom:4 }}><EmoText s="✅ Tu gagnes" size={11}/></div>
            <div style={{ fontSize:13, color:"#f1f5f9", fontWeight:800 }}>+32 pts DRIX</div>
            <div style={{ fontSize:10, color:"#4b7c4b", marginTop:2 }}>Adversaire fort → gros gain</div>
          </div>
          <div style={{ borderRadius:10, background:"#1f0d0d", border:"1px solid #7f1d1d", padding:"10px 12px" }}>
            <div style={{ fontSize:11, fontWeight:700, color:"#ef4444", marginBottom:4 }}><EmoText s="❌ Tu perds" size={11}/></div>
            <div style={{ fontSize:13, color:"#f1f5f9", fontWeight:800 }}>−12 pts DRIX</div>
            <div style={{ fontSize:10, color:"#7c4b4b", marginTop:2 }}>Adversaire fort → petite perte</div>
          </div>
        </div>
        {/* Échelle des rangs */}
        <p style={{ color:"#94a3b8", fontSize:11, fontWeight:700, letterSpacing:1, textTransform:"uppercase", marginBottom:8 }}>Échelle des rangs</p>
        <svg width="100%" height="36" viewBox="0 0 300 36" style={{ display:"block" }}>
          <defs>
            <linearGradient id="hc-ranks" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#60a5fa"/>
              <stop offset="25%" stopColor="#22c55e"/>
              <stop offset="50%" stopColor="#f59e0b"/>
              <stop offset="75%" stopColor="#f97316"/>
              <stop offset="100%" stopColor="#a78bfa"/>
            </linearGradient>
          </defs>
          <rect x="2" y="14" width="296" height="8" rx="4" fill="url(#hc-ranks)" opacity="0.7"/>
          {[["Déb.",0],["Ama.",75],["Conf.",150],["Exp.",225],["Élite",285]].map(([lbl,x],i)=>(
            <g key={i}>
              <circle cx={x===285?295:x+10} cy="18" r="5" fill={["#60a5fa","#22c55e","#f59e0b","#f97316","#a78bfa"][i]}/>
              <text x={x===285?295:x+10} y="34" textAnchor="middle" fontSize="7" fill="#94a3b8">{lbl}</text>
            </g>
          ))}
        </svg>
      </div>
    ),
    items:[
      {icon:"💎",label:"Qu'est-ce que le DRIX ?",text:"Le DRIX est un classement ELO adapté aux fléchettes physiques. Chaque joueur commence à 1 000 points et évolue selon ses duels."},
      {icon:"⚖️",label:"Calcul des points",text:"Battre un joueur plus fort que toi rapporte beaucoup de points. Perdre contre un joueur plus faible en coûte beaucoup. L'écart entre vos DRIX détermine les gains/pertes."},
      {icon:"🏅",label:"Les 9 catégories",text:"Débutant (moins de 900), Amateur (900), Confirmé (1 100), Expert (1 300), Élite (1 500), Légende (1 700), Master Bull (2 500), Titan (3 200) et Mythique (4 000)."},
      {icon:"📊",label:"Historique DRIX",text:"La page Stats affiche l'évolution de ton DRIX, match après match. La variation de chaque match est aussi dans l'historique de ton profil."},
      {icon:"⚔️",label:"Duel classé vs amical",text:"Seuls les duels 'Classés' affectent le DRIX. Un duel 'Amical' te permet de jouer sans pression, sans modifier ton classement."},
    ],
  },
  "mon-profil": {
    emoji:"👤", title:"Mon profil",
    items:[
      {icon:"📊",label:"En haut",text:"Ton DRIX, ta catégorie, ton rang et ce qu'il te manque pour la catégorie suivante. Juste dessous : tes matchs, ton taux de victoire, ta moyenne par volée et ton meilleur finish."},
      {icon:"🎯",label:"Mon jeu",text:"Ton point fort, ta priorité du moment et un entraînement qui va avec. « Voir mes statistiques » ouvre toutes tes courbes."},
      {icon:"📜",label:"Historique",text:"Tous tes matchs, du plus récent au plus ancien, avec le score, l'adversaire et la variation de DRIX. Tes tournois entre potes y sont aussi."},
      {icon:"🏅",label:"Badges",text:"Ton niveau d'expérience et tous les badges, acquis ou à débloquer. Chaque nouveau badge rapporte 100 XP."},
      {icon:"👥",label:"Amis",text:"Tes amis et les demandes à accepter. Touche un ami pour ouvrir sa fiche."},
      {icon:"📱",label:"Mon QR code",text:"Un joueur le scanne avec son téléphone et ouvre ta fiche. Il sert aussi à t'inscrire à un tournoi entre potes."},
      {icon:"⚙️",label:"Réglages",text:"Ton bar, ton association, les vibrations, l'aide, la déconnexion et la suppression du compte."},
    ],
  },
};

// Adresse d'arrivée (lien partagé /bars/<slug> ou /#t=<tournoi>), notée au chargement, AVANT que
// l'appli la remette à « / ». Si la mise à jour automatique (version.txt) recharge la page juste
// après, on recharge CETTE adresse : sinon l'ami qui ouvrait le lien retombait sur l'accueil.
const ADRESSE_ARRIVEE = window.location.pathname + window.location.search + window.location.hash;

export default function App() {
  const [showOnboarding, setShowOnboarding] = useState(() => !localStorage.getItem("dp_onboarding_done"));
  // Annonce de la Tournee generale : une seule fois, et pas pendant l'accueil des
  // nouveaux (deux fenetres superposees au premier lancement = les deux sont fermees
  // sans etre lues).
  const [showAnnonce, setShowAnnonce] = useState(() => {
    try {
      return !!localStorage.getItem("dp_onboarding_done") && !localStorage.getItem(ANNONCE_CLE);
    } catch { return false; }
  });
  const fermerAnnonce = () => {
    try { localStorage.setItem(ANNONCE_CLE, "1"); } catch { /* stockage indisponible */ }
    setShowAnnonce(false);
  };
  const [page,setPage]=useState("home");
  // Tournoi actif (pour le bouton flottant "Reprendre le tournoi")
  const [activeTournoi, setActiveTournoi] = useState(null);
  useEffect(() => { try { setActiveTournoi(JSON.parse(localStorage.getItem("dp_active_tournoi") || "null")); } catch(e) { setActiveTournoi(null); } }, [page]);
  // Expose setPage globally so child modules (AppJoueurs CGU links) can navigate
  window.setPageGlobal = (p) => nav(p);
  const [barSlug,setBarSlug]=useState(null);
  const [assoSlug,setAssoSlug]=useState(null);
  const [tournoiSlug,setTournoiSlug]=useState(null);
  const [joueurId,setJoueurId]=useState(null);
  const [isAdmin,setIsAdmin]=useState(false);
  const [bars,setBars]=useState([]);
  const [associations,setAssociations]=useState([]);
  const [tournois,setTournois]=useState([]);
  const [loading,setLoading]=useState(true);
  const [villeFilter,setVilleFilter]=useState(null);
  const [history,setHistory]=useState(["home"]);
  // ── Help modal global ─────────────────────────────────────────────────────
  const [helpOpen,setHelpOpen]=useState(false);
  const [joueur,setJoueur]=useState(null);
  const [defisCount,setDefisCount]=useState(0);
  const [notifCount,setNotifCount]=useState(0);
  const [actuCount,setActuCount]=useState(0);
  // Badge « Actualité » : nb de j'aime/commentaires reçus non encore vus (poll léger).
  useEffect(() => {
    if (!joueur?.id) { setActuCount(0); return; }
    let stop = false;
    // `leger` : le sondage ne compte que des dates. Inutile de rapatrier la photo de
    // chaque commentateur (du base64 entier) toutes les 45 secondes.
    const poll = () => fetchActuNotifs(joueur.id, { leger:true, assoSlug: joueur.asso_slug || null }).then(ns => {
      if (stop) return;
      let last = 0; try { last = parseInt(localStorage.getItem("dp_actu_lastseen")||"0",10)||0; } catch(e){}
      setActuCount(ns.filter(n => (n.date||0) > last).length);
    }).catch(()=>{});
    poll();
    const iv = setInterval(poll, 45000);
    window.dpActuSeen = () => setActuCount(0);
    return () => { stop = true; clearInterval(iv); if (window.dpActuSeen) delete window.dpActuSeen; };
  }, [joueur?.id, joueur?.asso_slug]);
  const [demandesAmisCount,setDemandesAmisCount]=useState(0);
  const [unreadMessages,setUnreadMessages]=useState(0);
  const [newBadgesCount,setNewBadgesCount]=useState(0);
  const [qrOuvert,setQrOuvert]=useState(false);   // mon QR code, ouvert depuis l'en-tête de « Mon profil »
  const prevDemandesRef = useRef(0);
  // Invitation "jouer en ligne" entrante (détectée par le polling fetchNotifs)
  const [onlineInvite, setOnlineInvite] = useState(null);
  // Détection hors-ligne (bannière globale)
  const [isOffline, setIsOffline] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  useEffect(() => {
    const goOn = () => setIsOffline(false);
    const goOff = () => setIsOffline(true);
    window.addEventListener("online", goOn);
    window.addEventListener("offline", goOff);
    return () => { window.removeEventListener("online", goOn); window.removeEventListener("offline", goOff); };
  }, []);
  const [barsActifs,setBarsActifs]=useState([]);
  // ── Système de toast global ─────────────────────────────────────────────
  const [toasts, setToasts] = useState([]);
  const showToast = useCallback((message, type="info", duration=3000) => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { id, message, type }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), duration);
    if (type === "success" && navigator.vibrate) navigator.vibrate(30);
    if (type === "error" && navigator.vibrate) navigator.vibrate([60, 30, 60]);
  }, []);
  // Expose globalement pour les modules importés
  useEffect(() => { window.dpToast = showToast; return () => { delete window.dpToast; }; }, [showToast]);
  const [installPrompt,setInstallPrompt]=useState(null);
  const [isInstalled,setIsInstalled]=useState(false);
  const [showEmailRequired,setShowEmailRequired]=useState(false);
  // Tant que la vérif/réparation de session du boot n'est pas finie, on n'affiche pas la
  // popup email (évite de la montrer à tort à un joueur dont le cache a perdu l'email).
  const [emailCheckDone,setEmailCheckDone]=useState(false);
  const [emailReqValue,setEmailReqValue]=useState("");
  const [emailReqCgu,setEmailReqCgu]=useState(false);
  const [emailReqLoading,setEmailReqLoading]=useState(false);
  const [emailReqErr,setEmailReqErr]=useState("");
  const [showLegal,setShowLegal]=useState(null); // null | "cgu" | "privacy"
  const [chronoDrixNotif,setChronoDrixNotif]=useState(null);

  // ── Récompense Chrono Finish : minuit automatique ─────────────────────────
  // 1) Au démarrage : n'importe quel utilisateur ouvrant l'app déclenche le check
  //    (le flag `rewarded` en DB + le verrou localStorage évitent la double-attribution)
  // 2) Timer minuit : si l'app reste ouverte, re-déclenche à 00h01 chaque jour
  useEffect(()=>{
    const msUntilMidnight = () => {
      const now   = new Date();
      const minuit = new Date(now);
      minuit.setDate(minuit.getDate() + 1);
      minuit.setHours(0, 1, 0, 0); // 00:01:00
      return Math.max(5000, minuit.getTime() - now.getTime());
    };

    // Récompenses des défis du jour. SÉQUENTIEL (await) : si un même joueur gagne les DEUX
    // speedruns, les deux +20 ciblent joueurs.drix. Lancées en parallèle, le 2e PATCH lit le
    // même DRIX de départ et ÉCRASE le 1er (read-modify-write) → +20 au lieu de +40. En série,
    // le Scoreur lit le DRIX déjà crédité par le Finish, puis ajoute son +20 → +40.
    const distribuerDefisJour = async () => {
      await checkYesterdayReward(null, () => {});
      await checkYesterdayScoreurReward(null, () => {});
    };

    // Check immédiat (idempotent — tourne une fois par jour max grâce au verrou DB)
    distribuerDefisJour();

    // Timer récursif qui tire à 00h01 chaque nuit
    let timer;
    const planifier = () => {
      timer = setTimeout(() => {
        distribuerDefisJour();
        planifier(); // reprogram le lendemain
      }, msUntilMidnight());
    };
    planifier();

    return () => clearTimeout(timer);
  },[]); // eslint-disable-line

  // (La récompense Chrono Scoreur est désormais distribuée au boot + à minuit, comme le
  //  Finish, via checkYesterdayScoreurReward(null) dans l'effet ci-dessus.)

  // Vérification de version — mise à jour automatique sans bandeau
  useEffect(()=>{
    const VERSION_KEY = "dp_version";
    let premiere = true;   // 1re vérification = celle du démarrage
    const check = async () => {
      try {
        const res = await fetch("/version.txt?t=" + Date.now(), { cache:"no-store" });
        if (!res.ok) return;
        const remote = (await res.text()).trim();
        const local = localStorage.getItem(VERSION_KEY);
        if (!local) { localStorage.setItem(VERSION_KEY, remote); return; }
        if (remote !== local) {
          localStorage.setItem(VERSION_KEY, remote);
          // Au démarrage, on recharge le lien d'arrivée (fiche de bar, tournoi) et pas « / »
          if (premiere && ADRESSE_ARRIVEE !== "/") window.history.replaceState(null, "", ADRESSE_ARRIVEE);
          window.location.reload();
        }
      } catch {} finally { premiere = false; }
    };
    check();
    // Revérifier toutes les 2 minutes
    const interval = setInterval(check, 2 * 60 * 1000);
    return () => clearInterval(interval);
  },[]);

  // PWA install detection
  useEffect(()=>{
    // Déjà installé si lancé en standalone
    if (window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone) {
      setIsInstalled(true); return;
    }
    const onPrompt = (e) => { e.preventDefault(); setInstallPrompt(e); };
    const onInstalled = () => { setInstallPrompt(null); setIsInstalled(true); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  },[]);

  const handleInstall = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") { setInstallPrompt(null); setIsInstalled(true); }
  };

  // Boot : on recharge la session du cache. Si le cache n'a pas d'email mais qu'on a un
  // jeton, on re-tire le profil complet via la fonction `auth` (action "session") et on
  // fusionne — répare un cache qui aurait perdu l'email (les lectures publiques ne renvoient
  // plus la PII). emailCheckDone passe à true dans tous les cas → la popup peut alors décider.
  useEffect(()=>{
    let cancelled=false;
    try{
      const j=localStorage.getItem("dp_joueur");
      if(!j){ setEmailCheckDone(true); return; }
      const parsed=JSON.parse(j);
      setJoueur(parsed);
      const tok=localStorage.getItem("dp_token");
      // On appelle `session` des qu'un jeton existe (et plus seulement quand l'email
      // manque) : c'est ce passage qui RENOUVELLE le jeton. Sinon il meurt a 30 jours.
      if(tok && parsed?.id){
        callAuth("session",{ token:tok })
          .then(r=>{
            if(cancelled) return;
            // Jeton accepte -> on range le jeton FRAIS. Jeton refuse (401) -> on
            // l'efface : le garder ferait croire a l'appli qu'on peut ecrire, et le
            // joueur decouvrirait le probleme seulement en tapant son commentaire.
            // ⚠️ SEUL un 401 efface le jeton. Se fier au TEXTE de l'erreur ne suffit
            // pas : quand la base tousse (quota, 5xx, colonne renommee), la fonction
            // `auth` renvoie « Joueur introuvable » en 404 alors que le jeton est bon.
            // On aurait deconnecte tout le monde a la premiere hoquet de Supabase —
            // et definitivement, puisque sans jeton le boot ne redemande plus rien.
            if(r?.token) localStorage.setItem("dp_token", r.token);
            else if(r && r.status === 401) {
              try { localStorage.removeItem("dp_token"); } catch { /* ignore */ }
            }
            if(r?.ok && r.joueur?.email){
              const merged={ ...parsed, ...r.joueur };
              setJoueur(merged);
              localStorage.setItem("dp_joueur", JSON.stringify(merged));
            }
            setEmailCheckDone(true);
          })
          .catch(()=>{ if(!cancelled) setEmailCheckDone(true); });
      } else {
        setEmailCheckDone(true);
      }
    }catch{ setEmailCheckDone(true); }
    return ()=>{ cancelled=true; };
  },[]);

  // Popup email « Une dernière étape » : DÉSACTIVÉE (retirée à la demande de l'utilisateur).
  // L'e-mail est désormais demandé directement à l'inscription, donc plus besoin de le
  // redemander aux comptes existants (ça semait la confusion). La popup ne s'affiche plus jamais.
  useEffect(()=>{ setShowEmailRequired(false); },[joueur?.id, joueur?.email, emailCheckDone]);

  // ── Notification déblocage Défi de la Semaine (1 fois, dès 10 amis) ──────────
  useEffect(() => {
    if (!joueur?.id) return;
    const flagKey = "dp_defi_hebdo_unlocked";
    if (localStorage.getItem(flagKey) === "1") return; // déjà notifié
    sb(`amis?or=(joueur_id.eq.${joueur.id},ami_id.eq.${joueur.id})&statut=eq.accepte&select=id&limit=10`)
      .then(a => {
        if (Array.isArray(a) && a.length >= 10) {
          localStorage.setItem(flagKey, "1");
          showToast("Défi de la Semaine débloqué : un rival t'attend chaque lundi dans Rivalité", "success", 8000);
        }
      }).catch(() => {});
  }, [joueur?.id]); // eslint-disable-line

  // Lien de partage tournoi entre potes (#t=UUID) et fiche d'un bar (/bars/<slug>)
  useEffect(()=>{
    // … ou QR code d'un profil (#j=<identifiant public>). Invité : on saute le tutoriel d'accueil.
    const hash=window.location.hash, lien=pageDeLien(hash);
    if(lien||hash.startsWith("#t=")){
      if(lien){ setShowOnboarding(false); nav(lien); }
      window.history.replaceState(null,"",window.location.pathname);
      return;
    }
    // Bouton « Partager » d'un bar : le lien est /bars/<slug>. Vercel sert l'appli à cette
    // adresse (vercel.json, « rewrites ») ; ici on ouvre la fiche du bar, puis on remet « / »
    // dans la barre d'adresse. Avant : page « NOT_FOUND » de Vercel pour l'ami qui cliquait.
    const m=window.location.pathname.match(/^\/bars\/([^/]+)\/?$/);
    if(m){
      let slug=m[1]; try{ slug=decodeURIComponent(slug); }catch{ /* slug laissé tel quel */ }
      setShowOnboarding(false); setBarSlug(slug); nav("bar");
      window.history.replaceState(null,"","/");
    }
  },[]);

  useEffect(()=>{
    Promise.all([db.getBars(),db.getAssociations(),db.getTournois()])
      .then(([b,a,t])=>{ setBars(b||[]); setAssociations(a||[]); setTournois(t||[]); setLoading(false); })
      .catch(()=>setLoading(false));
  },[]);

  useEffect(()=>{ dbJoueurs.getBarsActifs().then(r=>{ if(r) setBarsActifs([...new Set(r.map(x=>x.bar_slug))]); }).catch(()=>{}); },[]);

  useEffect(()=>{
    if (!joueur) { setDefisCount(0); setNotifCount(0); setDemandesAmisCount(0); setUnreadMessages(0); setNewBadgesCount(0); prevDemandesRef.current=0; return; }
    // Demander la permission de notifications au navigateur
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
    const fetchNotifs = () => {
      const now = Date.now();
      Promise.all([
        sb(`duels?or=(challenger_id.eq.${joueur.id},defie_id.eq.${joueur.id})&statut=eq.accepte&select=id`),
        sb(`amis?ami_id=eq.${joueur.id}&statut=eq.en_attente&select=id`),
        sb(`duels?defie_id=eq.${joueur.id}&statut=eq.termine&valide_defie=eq.false&select=id,date`),
        dbM.getUnreadCount(joueur.id),
        sb(`duels?defie_id=eq.${joueur.id}&statut=eq.en_attente&type=eq.amical&order=date.desc&limit=1&select=*`).catch(()=>[]),
      ]).then(([matchsActifs, demandesAmis, aContester, unread, onlineInv]) => {
        // Invitation "jouer en ligne" reçue (l'adversaire doit avoir l'appli ouverte).
        // On n'interrompt pas un joueur déjà dans un scoreur.
        const inv = (onlineInv||[])[0];
        const onScoreur = (pageRef.current||"").startsWith("scoreur");
        setOnlineInvite(prev => {
          if (inv && (now - (inv.date||0) < 90000) && !onScoreur) return (prev && prev.id===inv.id) ? prev : inv;
          return prev ? null : prev;
        });
        const matchsN = matchsActifs?.length || 0;
        const amisN = demandesAmis?.length || 0;
        const contestN = (aContester||[]).filter(d => now - (d.date||0) < 86400000).length;
        const msgN = unread?.length || 0;
        setDefisCount(matchsN + contestN);
        setNotifCount(matchsN + amisN + contestN);
        setDemandesAmisCount(amisN);
        setUnreadMessages(msgN);
        // Nouveaux badges non vus
        let badgesN = 0;
        try {
          const badgeStored = getBadgesStored(joueur.id).size;
          const badgeSeen = parseInt(localStorage.getItem(`dp_badges_seen_${joueur.id}`) || "0");
          badgesN = Math.max(0, badgeStored - badgeSeen);
          setNewBadgesCount(badgesN);
        } catch {}
        // Synchronise le badge icône de l'appli (PWA home screen)
        const totalBadge = (matchsN + amisN + contestN) + msgN + badgesN;
        try {
          if (totalBadge > 0) {
            navigator.setAppBadge?.(totalBadge);
          } else {
            navigator.clearAppBadge?.();
            // Ferme aussi les notifications SW persistantes
            navigator.serviceWorker?.ready.then(reg => {
              reg.getNotifications().then(notifs => notifs.forEach(n => n.close())).catch(()=>{});
            }).catch(()=>{});
          }
        } catch {}
        // Notification navigateur si nouvelle demande d'ami détectée
        if (amisN > prevDemandesRef.current && prevDemandesRef.current >= 0) {
          const nouvelles = amisN - prevDemandesRef.current;
          if ("Notification" in window && Notification.permission === "granted") {
            try {
              navigator.serviceWorker?.ready.then(reg => {
                reg.showNotification("🎯 Dart Point", {
                  body: nouvelles === 1
                    ? "Tu as une nouvelle demande d'ami !"
                    : `Tu as ${nouvelles} nouvelles demandes d'ami !`,
                  icon: "/icon-192.png",
                  badge: "/icon-192.png",
                  tag: "demande-ami",
                });
              }).catch(()=>{
                new Notification("🎯 Dart Point", {
                  body: nouvelles === 1
                    ? "Tu as une nouvelle demande d'ami !"
                    : `Tu as ${nouvelles} nouvelles demandes d'ami !`,
                  icon: "/icon-192.png",
                });
              });
            } catch(e) {}
          }
        }
        prevDemandesRef.current = amisN;
      }).catch(()=>{});
    };
    fetchNotifs();
    const interval = setInterval(fetchNotifs, 10000);
    // Resynchro badge quand l'utilisateur revient sur l'appli
    const onVisible = () => { if (document.visibilityState === "visible") fetchNotifs(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(interval); document.removeEventListener("visibilitychange", onVisible); };
  },[joueur?.id]);

  const handleLogin=(j)=>{
    const destination = lireDestination();   // la page que le visiteur voulait ouvrir
    oublierDestination(); oublierProfils();
    setJoueur(j); localStorage.setItem("dp_joueur",JSON.stringify(j));
    // Les écrans de connexion sortent de l'historique : « Retour » ne doit pas y ramener.
    // Ma propre fiche, ouverte en visiteur, devient mon espace.
    setHistory(h => { const n = h.filter(x => !pageConnexion(x)).map(x => versMoi(x, j.id)); return n.length ? n : ["home"]; });
    // Une fiche (bar, club, tournoi) ne se rouvre que si l'on sait encore laquelle.
    const perdue = (destination === "bar" && !barSlug) || (destination === "asso" && !assoSlug) || (destination === "tournoi-detail" && !tournoiSlug);
    nav(destination && !perdue ? versMoi(destination, j.id) : "home");
  };
  const deconnecter=()=>{
    oublierProfils(); oublierDestination(); oublierDefiCricket();
    setJoueur(null); localStorage.removeItem("dp_joueur"); localStorage.removeItem("dp_token");
    // L'historique repart de l'accueil : « Retour » ne doit pas parcourir les pages de l'ancien compte.
    setHistory(["home"]); setPage("home"); remettrePosition(0);
  };
  const handleProposal=async f=>{
    // Slug unique : suffixe -2/-3… si un bar partage déjà le même slug (évite l'écrasement par-slug)
    const base = slugify(f.nom+"-"+f.ville);
    let slug = base, n = 2;
    while (bars.some(b => b.slug === slug)) slug = `${base}-${n++}`;
    // Ajout direct dans la table bars (le commentaire devient la description de la fiche)
    const result = await db.addBar({
      nom:f.nom, ville:f.ville, adresse:f.adresse||"", cp:f.cp||"",
      type:f.type, cibles:parseInt(f.cibles)||1, tournois:f.tournois==="oui",
      tel:f.tel||"", description:f.commentaire||"", slug, source:"user", verifie:false,
      lat:f.lat??null, lng:f.lng??null,
    }).catch(()=>null);
    if (!result?.[0]) return null;      // échec → le formulaire affiche l'erreur (pas de faux succès)
    setBars(prev=>[...prev, result[0]]);
    // Log pour l'admin (info seulement, non bloquant)
    db.addProposition({ nom:f.nom, ville:f.ville, slug, statut:"auto_accepte", date:Date.now(), commentaire:`Bar ajouté directement. ${f.commentaire||""}`.trim() }).catch(()=>{});
    return result[0];   // le formulaire en a besoin : slug pour la photo et pour « Voir le bar »
  };
  // ⚠️ Postgres refuse l'insertion ENTIÈRE si UNE seule clé ne correspond à aucune colonne.
  // Le formulaire portait `president` et `contact_nom`, qui n'existent pas dans `propositions` :
  // toute proposition d'association échouait. On ne transmet donc que des colonnes connues —
  // une liste blanche, pour que ce genre d'erreur ne puisse plus revenir en ajoutant un champ.
  const COLONNES_PROPOSITION = ["nom","ville","zone","type","jours","lieu","tel","contact","description",
    "bar","adresse","cp","lat","lng","cibles","tournois","commentaire","pseudo","email","slug","statut",
    "date","type_prop","date_event","format","niveau","prix","dotations","places","lien","association"];
  const handleProposalAsso = async (f) => {
    // « Qui contacter » n'a pas de colonne à lui : on le met devant le contact, ce que l'admin
    // lit très bien (« Jean, président — 06 12 34 56 78 ») et qui ne perd aucune information.
    const contact = [f.contact_nom, f.contact].map(x => (x || "").trim()).filter(Boolean).join(" — ");
    const brut = { ...f, contact, slug:slugify(f.nom+"-"+f.ville), statut:"en_attente", date:Date.now(), type_prop:"association" };
    const payload = {};
    COLONNES_PROPOSITION.forEach(k => { if (brut[k] !== undefined && brut[k] !== "") payload[k] = brut[k]; });
    try { await db.addProposition(payload); return true; }
    catch {
      // Repli : la base n'a peut-être pas encore les colonnes lat/lng (voir le SQL fourni).
      const { lat, lng, ...sansPosition } = payload;   // eslint-disable-line no-unused-vars
      try { await db.addProposition(sansPosition); return true; }
      catch { return false; }
    }
  };
  const handleProposalTournoi=async f=>{ await db.addProposition({...f,slug:slugify(f.nom+"-"+f.ville),statut:"en_attente",date:Date.now(),type_prop:"tournoi"}); };

  // ── NAVIGATION ────────────────────────────────────────────────────────────────
  // nav() : revenir à la page d'où l'on vient dépile l'historique (voir refonte/historique.js)
  // `neuf` : ouverture depuis le menu ou la barre du bas, l'écran repart de zéro. Sinon, revenir à
  // la page d'avant la remet comme elle était (onglet, filtres, position).
  const nav = (cible, neuf = false) => {
    const p = versMoi(cible, joueurRef.current?.id), ici = pageRef.current, h = historyRef.current;
    // « Message » ouvre toujours la conversation demandée, jamais celle laissée ouverte avant.
    const revient = !neuf && !p.startsWith("messages-") && h.length > 1 && h[h.length - 2] === p;
    if (p !== ici) { quitterEcran(ici, window.scrollY); if (!revient) ouvrirEcran(p); }
    // La destination d'après connexion ne survit qu'aux écrans de connexion (et aux CGU qu'on y lit).
    if (!pageConnexion(p)) { if (p !== "mentions") oublierDestination(); }
    else if (!lireDestination() && pageRef.current !== "home" && pageRef.current !== "mentions") retenirDestination(pageRef.current);
    setHistory(h => empiler(h, p));
    setPage(p);
    replacer(p, revient);
  };
  // Une publication ouverte depuis une notification se place toute seule : on n'y touche pas.
  const replacer = (p, revient) => remettrePosition(revient && !p.startsWith("communaute-") ? positionDe(p) : 0);
  // Changer d'onglet dans « Choisis ton jeu » : « Retour » quitte l'écran, il ne remonte pas les onglets.
  const navOnglet = (p) => { setHistory(h => remplacer(h, p)); setPage(p); };

  // goBack() via refs pour éviter les closures périmées
  const historyRef = useRef(history);
  const pageRef    = useRef(page);
  const joueurRef  = useRef(joueur);
  useEffect(() => { joueurRef.current = joueur; }, [joueur]);
  useEffect(() => { historyRef.current = history; }, [history]);
  useEffect(() => { pageRef.current    = page;    }, [page]);

  const RETOUR = "@retour";
  const [pendingNav, setPendingNav] = useState(null);
  const isGamePage = (p) =>
    p === "jeux-capital" || p === "touche-coule" || p === "double-down" || p === "arcade" || p === "scoreur" || p === "scoreur-bot" || p === "scoreur-libre" || p === "scoreur-doublette" ||
    p === "cricket-config" || p === "rush-mode" || p === "chrono-finish" || p === "entrainement-finish" ||
    p === "chrono-scoreur" || p === "horloge-double" ||
    p === "scoreur-501" || p === "scoreur-301" || p === "scoreur-rejouer" || p === "cricket-rejouer" || p === "capital-rejouer" ||
    p.startsWith("scoreur-duel-") || p.startsWith("scoreur-potes-") || p.startsWith("scoreur-bot-") || p.startsWith("scoreur-online-play-");

  // Fin d'un jeu : on revient à l'écran qui l'a lancé (« Défis du jour » ou « Autres jeux »).
  const quitterDefi = (p) => sortirDuJeu((p === "jeux" || p === "jeux-sans") && historyRef.current[historyRef.current.length - 2] === "defis-jour" ? "defis-jour" : p === "jeux" ? "jeux-sans" : p);
  const quitterArcade = (p) => nav(p === "jeux" ? "jeux-flechettes" : p);
  // Un match ou un exercice lancé depuis un profil y revient, sur le même onglet.
  const horsJeu = () => reculer(historyRef.current, (x) => isGamePage(x) || pageConnexion(x) || x.startsWith("scoreur-online-new-"));
  const sortirDuJeu = (p) => {
    const h = horsJeu();
    const profil = estPageProfil(h[h.length - 1]) && ["home", "defi", "mon-profil", "jeux", "jeux-sans", "jeux-flechettes"].includes(p);
    if (!profil) { nav(p); return; }
    ouvrirPage(h);
  };
  const navSafe = (targetPage) => {
    if (isGamePage(pageRef.current)) { setPendingNav(targetPage); }
    else { nav(targetPage, true); }
  };

  const ouvrirPage = (h) => { const p = h[h.length - 1]; setHistory(h); setPage(p); replacer(p, true); };
  // « Quitter la partie ? » : après le « Retour » du téléphone, c'est un vrai retour (onglet, filtres
  // et position retrouvés) ; après un choix dans le menu, on va à la page choisie.
  const quitterPartie = () => {
    const p = pendingNav; setPendingNav(null);
    if (pageRef.current === "cricket-config") oublierDefiCricket();
    if (p === RETOUR) { oublierDestination(); ouvrirPage(horsJeu()); } else nav(p);
  };
  const retour = () => {
    oublierDestination();
    ouvrirPage(reculer(historyRef.current, (x) => isGamePage(x) || pageConnexion(x)));
  };
  // Ma fiche publique ouverte avant de savoir qui je suis (lien partagé) : on passe à mon espace.
  useEffect(() => {
    if (!joueur?.id || versMoi(page, joueur.id) === page) return;
    setHistory(h => h.map(x => versMoi(x, joueur.id))); setPage("mon-profil");
  }, [page, joueur?.id]);

  // ── Auto-ouvre l'aide à la première visite de chaque page ────────────────────
  // Jamais sur l'accueil ni sur « Choisis ton jeu », jamais pour un visiteur devant une page de
  // membre, et plus nulle part si le tutoriel a été passé : l'aide s'ouvrait SOUS le tutoriel et
  // « Passer » semblait en lancer un second.
  useEffect(() => {
    const h = HELP_CONTENT[page];
    let coupee = false; try { coupee = localStorage.getItem(AIDE_PASSEE) === "1"; } catch { /* rien */ }
    const invitation = !joueur && (page === "communaute" || pageReservee(page));   // écran « connecte-toi » : ne rien poser dessus
    if (!h || coupee || invitation || page === "home" || page === "jeux") { setHelpOpen(false); return; }
    const key = `dp_help_seen_${page}`;
    if (!localStorage.getItem(key)) {
      setHelpOpen(true);
      localStorage.setItem(key, "1");
    } else {
      setHelpOpen(false);
    }
  }, [page]);

  // ── Clear badge count quand l'utilisateur arrive sur la page badges ───────────
  useEffect(() => {
    if (page === "profil-badges" && joueur) setNewBadgesCount(0);
  }, [page, joueur?.id]);

  // ── HANDLER POPSTATE — monté UNE SEULE FOIS, utilise les refs ─────────────────
  useEffect(() => {
    // Injecter un état initial pour toujours avoir quelque chose à intercepter
    // L'appli remet elle-même chaque écran à sa place : laissé au navigateur, fermer une fenêtre
    // avec « Retour » faisait remonter la page tout en haut. À régler avant l'entrée ajoutée ici.
    try { window.history.scrollRestoration = "manual"; } catch { /* vieux navigateur */ }
    window.history.pushState({ dp: true }, "");

    const onPop = () => {
      const p = pageRef.current;
      const h = historyRef.current;

      // Lien partagé ouvert alors que l'appli est déjà affichée : seule la fin de l'adresse change,
      // le navigateur ne recharge rien et prévient comme pour un « Retour ».
      if (ouvrirLien()) return;
      // Fenêtre ouverte (défi, QR code) : « Retour » la ferme, sans quitter l'écran.
      if (fermerFenetre()) { window.history.pushState({ dp: true }, ""); return; }

      if (isGamePage(p)) {
        setPendingNav(RETOUR);   // page de jeu : on demande d'abord
      } else if (h.length > 1) {
        // Navigation normale → retour dans l'historique interne
        // (sans rouvrir un jeu déjà quitté)
        const nh = reculer(h, isGamePage), vers = nh[nh.length - 1];
        if (!pageConnexion(vers) && vers !== "mentions" && p !== "mentions") oublierDestination();
        setHistory(nh);
        setPage(vers);
        remettrePosition(vers.startsWith("communaute-") ? 0 : positionDe(vers));
      }
      // Toujours réinjecter un état pour bloquer la sortie de l'appli
      window.history.pushState({ dp: true }, "");
    };

    const ouvrirLien = () => {
      const lien = pageDeLien(window.location.hash);
      if (!lien) return false;
      window.history.replaceState({ dp: true }, "", window.location.pathname);
      window.history.pushState({ dp: true }, "");
      if (isGamePage(pageRef.current)) setPendingNav(lien); else { setShowOnboarding(false); nav(lien); }
      return true;
    };

    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", ouvrirLien);
    return () => { window.removeEventListener("popstate", onPop); window.removeEventListener("hashchange", ouvrirLien); };
  }, []); // [] = monté une seule fois, les refs gèrent la fraîcheur

  // Écrans de la refonte : même gabarit, sans le pied de page (ses liens sont dans le menu).
  const ecranRefonte = page === "home" || !!ONGLETS_JEUX[page] || page === "jeux-flechettes" || page === "defis-jour";
  // Les deux fiches joueur aussi : flèche de retour et logo au centre. Les autres pages du profil
  // gardent l'en-tête complet, avec leur flèche de retour dans la page.
  const ficheJoueur = page === "mon-profil" || idDePage(page) != null;
  const sansPied = ecranRefonte || estPageProfil(page);
  useZoneSure(!isGamePage(page), sansPied);
  const visiteurRefuse = !joueur && pageReservee(page);
  const profil = { bars, associations, setPage:nav, ouvrirBar:(s)=>{ setBarSlug(s); nav("bar"); }, ouvrirAsso:(s)=>{ setAssoSlug(s); nav("asso"); } };
  const compteurs = { defis:notifCount, amis:demandesAmisCount, messages:unreadMessages, badges:newBadgesCount, actu:actuCount };

  if(loading) return (
    <div style={{ height:"100vh",display:"flex",alignItems:"center",justifyContent:"center",background:C.bg,flexDirection:"column",gap:16 }}>
      <EmoIcon e="🎯" size={48} color={C.accent}/>
      <div style={{ width:32,height:32,border:"3px solid #2a2a2a",borderTop:"3px solid #f97316",borderRadius:"50%",animation:"spin 0.8s linear infinite" }}/>
      <p style={{ color:"#94a3b8",fontSize:14 }}>Chargement de DartPoint…</p>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  return (
    <div style={{ minHeight:"100vh",display:"flex",flexDirection:"column",background:C.bg,color:C.text }}>
      {showOnboarding && <Onboarding onDone={()=>setShowOnboarding(false)} setPage={nav} hasAccount={!!joueur}/>}

      {/* Annonce d'ouverture, une seule fois. `joueur` requis : inutile de presenter un
          mur de discussion a quelqu'un qui n'a pas encore de compte. */}
      {showAnnonce && !showOnboarding && joueur && (
        <AnnonceTournee
          onFermer={fermerAnnonce}
          onAller={()=>{ fermerAnnonce(); nav("communaute-tournee"); }}
        />
      )}

      {/* ── Popup email obligatoire (anciens comptes sans email) ── */}
      {showEmailRequired && (
        <div style={{ position:"fixed",inset:0,zIndex:9999,background:"rgba(0,0,0,0.96)",backdropFilter:"blur(12px)",display:"flex",alignItems:"center",justifyContent:"center",padding:20 }}>
          <div style={{ background:"linear-gradient(160deg,#0e0e14,#0b0b10)",border:"1px solid #a78bfa33",borderRadius:24,padding:"28px 24px",maxWidth:380,width:"100%",boxShadow:"0 0 60px rgba(168,85,247,0.2)" }}>
            {/* Icône */}
            <div style={{ width:64,height:64,borderRadius:18,background:"linear-gradient(135deg,#7c3aed,#a78bfa)",display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 20px",boxShadow:"0 0 24px rgba(168,85,247,0.4)" }}>
              <Mail size={28} color="#fff"/>
            </div>
            {/* Titre */}
            <h2 style={{ fontWeight:900,fontSize:20,textAlign:"center",marginBottom:8,color:"#f1f5f9" }}>
              Une dernière étape 🎯
            </h2>
            <p style={{ fontSize:13,color:"#64748b",textAlign:"center",lineHeight:1.6,marginBottom:24 }}>
              DartPoint évolue ! Pour protéger ton compte et récupérer ton mot de passe si tu l'oublies, ajoute ton adresse e-mail.
            </p>
            {/* Champ email */}
            <div style={{ marginBottom:14 }}>
              <label style={{ fontSize:12,fontWeight:700,color:"#94a3b8",display:"block",marginBottom:6 }}>Adresse e-mail *</label>
              <input
                type="email"
                value={emailReqValue}
                onChange={e=>{ setEmailReqValue(e.target.value); setEmailReqErr(""); }}
                placeholder="ton@email.com"
                style={{ width:"100%",background:"#070710",border:`1px solid ${emailReqErr?"#ef4444":emailReqValue.includes("@")?"#a78bfa55":"#1e1e2e"}`,borderRadius:10,padding:"11px 14px",color:"#f1f5f9",fontSize:14,outline:"none",boxSizing:"border-box",transition:"border-color .15s",fontFamily:"inherit" }}
              />
            </div>
            {/* CGU pour anciens comptes */}
            <label style={{ display:"flex",alignItems:"flex-start",gap:10,cursor:"pointer",marginBottom:18,padding:"10px 12px",background:"#0a0a14",borderRadius:10,border:"1px solid #1e1e2e" }}>
              <input type="checkbox" checked={emailReqCgu} onChange={e=>setEmailReqCgu(e.target.checked)}
                style={{ marginTop:2,width:16,height:16,accentColor:"#a78bfa",flexShrink:0,cursor:"pointer" }}/>
              <span style={{ fontSize:12,color:"#64748b",lineHeight:1.5 }}>
                J'accepte les{" "}
                <span onClick={e=>{e.preventDefault();e.stopPropagation();setShowLegal("cgu");}} style={{ color:"#a78bfa",textDecoration:"underline",cursor:"pointer" }}>
                  Conditions d'utilisation
                </span>
                {" "}et la{" "}
                <span onClick={e=>{e.preventDefault();e.stopPropagation();setShowLegal("privacy");}} style={{ color:"#a78bfa",textDecoration:"underline",cursor:"pointer" }}>
                  Politique de confidentialité
                </span>
              </span>
            </label>

            {/* Sous-modal CGU / Politique de confidentialité */}
            {showLegal && (
              <div style={{ position:"fixed",inset:0,zIndex:10000,background:"rgba(0,0,0,0.97)",overflowY:"auto",padding:"20px 16px 40px" }}>
                <div style={{ maxWidth:480,margin:"0 auto" }}>
                  {/* Header */}
                  <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:20,position:"sticky",top:0,background:"rgba(0,0,0,0.97)",paddingTop:4,paddingBottom:12,borderBottom:"1px solid #1e1e2e",zIndex:1 }}>
                    <h2 style={{ fontWeight:900,fontSize:17,color:"#f1f5f9",margin:0 }}>
                      {showLegal==="cgu" ? "Conditions Générales d'Utilisation" : "Politique de Confidentialité"}
                    </h2>
                    <button onClick={()=>setShowLegal(null)} style={{ background:"#1e1e2e",border:"none",borderRadius:8,padding:"6px 10px",color:"#94a3b8",cursor:"pointer",fontSize:13,fontWeight:700,display:"flex",alignItems:"center",gap:4 }}>
                      <X size={14}/> Fermer
                    </button>
                  </div>

                  {showLegal==="cgu" && (
                    <div style={{ fontSize:13,color:"#94a3b8",lineHeight:1.8 }}>
                      {[
                        ["1. Objet", "Les présentes Conditions Générales d'Utilisation (CGU) régissent l'accès et l'utilisation de l'application DartPoint, éditée par Thomas Siméon. En créant un compte, l'utilisateur accepte sans réserve les présentes CGU."],
                        ["2. Accès au service", "DartPoint est accessible gratuitement à toute personne physique âgée d'au moins 13 ans disposant d'un accès à Internet. L'éditeur se réserve le droit de modifier, suspendre ou interrompre le service à tout moment sans préavis."],
                        ["3. Création de compte", "L'utilisateur s'engage à fournir des informations exactes lors de son inscription (pseudo, email, mot de passe). Il est seul responsable de la confidentialité de ses identifiants. Tout compte créé avec de fausses informations pourra être supprimé."],
                        ["4. Utilisation acceptable", "L'utilisateur s'engage à ne pas :\n• Usurper l'identité d'un autre utilisateur\n• Publier des contenus injurieux, diffamatoires ou illicites\n• Tenter d'accéder aux données d'autres utilisateurs\n• Utiliser l'application à des fins commerciales sans autorisation"],
                        ["5. Contenu utilisateur", "Les données de scores, résultats de matchs et publications restent la propriété de l'utilisateur. En les publiant sur DartPoint, il accorde à l'éditeur une licence d'affichage non exclusive et gratuite."],
                        ["6. Propriété intellectuelle", "Le nom DartPoint, son logo, son design et ses fonctionnalités sont protégés par le droit de la propriété intellectuelle. Toute reproduction sans autorisation est interdite."],
                        ["7. Responsabilité", "L'éditeur ne saurait être tenu responsable des dommages directs ou indirects résultant de l'utilisation ou de l'impossibilité d'utilisation du service. Les données de jeu sont indicatives et peuvent comporter des erreurs."],
                        ["8. Suspension et résiliation", "L'éditeur se réserve le droit de suspendre ou supprimer tout compte en cas de violation des présentes CGU, sans préavis ni indemnité. L'utilisateur peut demander la suppression de son compte à tout moment."],
                        ["9. Droit applicable", "Les présentes CGU sont soumises au droit français. En cas de litige, les tribunaux français seront seuls compétents.\n\nDernière mise à jour : mai 2026"],
                      ].map(([titre, texte]) => (
                        <div key={titre} style={{ marginBottom:18 }}>
                          <div style={{ fontWeight:800,color:"#e2e8f0",fontSize:14,marginBottom:6 }}>{titre}</div>
                          <div style={{ whiteSpace:"pre-line" }}>{texte}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {showLegal==="privacy" && (
                    <div style={{ fontSize:13,color:"#94a3b8",lineHeight:1.8 }}>
                      {[
                        ["Responsable du traitement", "Thomas Siméon\nContact : t.simeon64@gmail.com\nApplication : DartPoint"],
                        ["1. Données collectées", "Dans le cadre de votre inscription et utilisation de DartPoint, nous collectons :\n• Pseudo (obligatoire)\n• Nom et prénom (obligatoire)\n• Adresse e-mail (obligatoire)\n• Ville de résidence (optionnel)\n• Scores et résultats de matchs\n• Association ou club de fléchettes (optionnel)\n• Date d'inscription"],
                        ["2. Finalités du traitement", "Vos données sont utilisées pour :\n• Gérer votre compte et authentification\n• Afficher votre profil et vos statistiques\n• Permettre les défis entre joueurs\n• Envoyer des notifications liées à l'application (si activées)\n• Récupération de mot de passe\n• Améliorer le service"],
                        ["3. Base légale", "Le traitement est fondé sur l'exécution du contrat (CGU acceptées) et votre consentement explicite recueilli lors de l'inscription."],
                        ["4. Durée de conservation", "Vos données sont conservées pendant toute la durée d'activité de votre compte. En cas de suppression du compte, vos données personnelles sont effacées dans un délai de 30 jours."],
                        ["5. Partage des données", "Vos données ne sont jamais vendues ni cédées à des tiers. Elles sont hébergées sur les serveurs de Supabase (Supabase Inc., États-Unis) dans le cadre d'un accord de traitement conforme au RGPD."],
                        ["6. Vos droits (RGPD)", "Conformément au Règlement Général sur la Protection des Données (RGPD), vous disposez des droits suivants :\n• Droit d'accès à vos données\n• Droit de rectification\n• Droit à l'effacement (droit à l'oubli)\n• Droit à la portabilité\n• Droit d'opposition\n\nPour exercer ces droits, contactez : t.simeon64@gmail.com\nRéponse sous 30 jours."],
                        ["7. Cookies et stockage local", "DartPoint utilise le stockage local (localStorage) de votre navigateur pour maintenir votre session. Aucun cookie publicitaire ou de tracking tiers n'est utilisé."],
                        ["8. Sécurité", "Les mots de passe sont stockés sous forme de hash cryptographique (SHA-256). Aucun mot de passe n'est stocké en clair. L'accès aux données est protégé par des politiques de sécurité (Row Level Security)."],
                        ["9. Contact et réclamation", "Pour toute question relative à vos données : t.simeon64@gmail.com\n\nVous pouvez également adresser une réclamation à la CNIL : www.cnil.fr\n\nDernière mise à jour : mai 2026"],
                      ].map(([titre, texte]) => (
                        <div key={titre} style={{ marginBottom:18 }}>
                          <div style={{ fontWeight:800,color:"#e2e8f0",fontSize:14,marginBottom:6 }}>{titre}</div>
                          <div style={{ whiteSpace:"pre-line" }}>{texte}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <button onClick={()=>setShowLegal(null)} style={{ width:"100%",background:"linear-gradient(135deg,#7c3aed,#a78bfa)",color:"#fff",border:"none",borderRadius:12,padding:"13px",fontWeight:800,fontSize:15,cursor:"pointer",marginTop:8 }}>
                    ← Retour au formulaire
                  </button>
                </div>
              </div>
            )}
            {/* Erreur */}
            {emailReqErr && (
              <p style={{ color:"#ef4444",fontSize:12,marginBottom:12,display:"flex",alignItems:"center",gap:6 }}>
                <AlertCircle size={13}/> {emailReqErr}
              </p>
            )}
            {/* Bouton valider */}
            <button
              disabled={!emailReqValue.includes("@") || !emailReqCgu || emailReqLoading}
              onClick={async ()=>{
                const email = emailReqValue.trim().toLowerCase();
                if (!email.includes("@") || !email.includes(".")) { setEmailReqErr("Adresse e-mail invalide"); return; }
                if (!emailReqCgu) { setEmailReqErr("Tu dois accepter les conditions d'utilisation"); return; }
                setEmailReqLoading(true); setEmailReqErr("");
                try {
                  await sb(`joueurs?id=eq.${joueur.id}`, {
                    method:"PATCH",
                    body:JSON.stringify({ email, cgu_accepte:true, cgu_date:Date.now() }),
                    prefer:"return=minimal",
                  });
                  const updated = { ...joueur, email, cgu_accepte:true };
                  setJoueur(updated);
                  localStorage.setItem("dp_joueur", JSON.stringify(updated));
                  setShowEmailRequired(false);
                } catch {
                  setEmailReqErr("Erreur lors de la sauvegarde, réessaie.");
                }
                setEmailReqLoading(false);
              }}
              style={{ width:"100%",background:(!emailReqValue.includes("@")||!emailReqCgu)?"#1e1e2e":"linear-gradient(135deg,#7c3aed,#a78bfa)",color:(!emailReqValue.includes("@")||!emailReqCgu)?"#475569":"#fff",border:"none",borderRadius:12,padding:"13px",fontWeight:800,fontSize:15,cursor:(!emailReqValue.includes("@")||!emailReqCgu||emailReqLoading)?"default":"pointer",transition:"all .2s",opacity:emailReqLoading?.6:1 }}>
              {emailReqLoading ? "Enregistrement…" : "Valider mon adresse →"}
            </button>
            <p style={{ fontSize:11,color:"#1e293b",textAlign:"center",marginTop:12 }}>
              Ton email ne sera jamais partagé ni vendu.
            </p>
          </div>
        </div>
      )}

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
        *, *::before, *::after { box-sizing:border-box; margin:0; padding:0; }
        html, body, #root { background:#0B0B0F !important; color:#FFF3D9 !important; color-scheme:dark; }
        body { font-family:'Inter',sans-serif; -webkit-text-fill-color:#FFF3D9; }
        input, select, textarea, button { font-family:inherit; -webkit-text-fill-color:inherit; }
        /* Un exemple doit se VOIR comme un exemple (cf. index.css) */
        ::placeholder { color:#5b6478; -webkit-text-fill-color:#5b6478; font-style:italic; opacity:1; }
        ::-webkit-scrollbar { width:6px; }
        ::-webkit-scrollbar-track { background:#111; }
        ::-webkit-scrollbar-thumb { background:#333; border-radius:3px; }
        @keyframes spin { to { transform:rotate(360deg); } }
        @keyframes dp-notif-pulse { 0%,100%{transform:scale(1);} 50%{transform:scale(1.18);} }
        .leaflet-popup-content-wrapper { background:#fff !important; color:#111 !important; }
.leaflet-popup-content { color:#111 !important; -webkit-text-fill-color:#111 !important; }
.leaflet-popup-tip { background:#fff !important; }
.leaflet-control-zoom a { background:#fff !important; color:#111 !important; -webkit-text-fill-color:#111 !important; border:1px solid #ccc !important; font-weight:900 !important; }
.leaflet-control-zoom a:hover { background:#f97316 !important; color:#fff !important; -webkit-text-fill-color:#fff !important; }
.leaflet-control-attribution { background:rgba(255,255,255,0.85) !important; color:#111 !important; -webkit-text-fill-color:#111 !important; }
.leaflet-control-attribution a { color:#0066cc !important; -webkit-text-fill-color:#0066cc !important; }
      `}</style>
      {/* ── Help modal ── */}
      {helpOpen && (HELP_CONTENT[page] || page === "jeux-flechettes") && (
        <HelpModal {...(HELP_CONTENT[page] || HELP_CONTENT.jeux)} onClose={()=>setHelpOpen(false)}/>
      )}
      {/* Bannière installation PWA */}
      {installPrompt && !isInstalled && (
        <div style={{ position:"fixed",bottom:"calc(var(--bas-fixe) + 12px)",left:"50%",transform:"translateX(-50%)",zIndex:999,width:"calc(100% - 32px)",maxWidth:420 }}>
          <div style={{ background:"linear-gradient(135deg,#1a1a1a,#111)",border:`1px solid ${C.accent}55`,borderRadius:16,padding:"14px 16px",display:"flex",alignItems:"center",gap:12,boxShadow:"0 8px 32px #00000088" }}>
            <EmoIcon e="🎯" size={28} color={C.accent} style={{ flexShrink:0 }}/>
            <div style={{ flex:1 }}>
              <div style={{ fontWeight:700,fontSize:14,color:C.text }}>Installer DartPoint</div>
              <div style={{ fontSize:12,color:C.muted,marginTop:2 }}>Accès rapide depuis ton écran d'accueil</div>
            </div>
            <button onClick={handleInstall}
              style={{ background:C.accent,color:"#fff",border:"none",borderRadius:10,padding:"8px 16px",fontWeight:700,fontSize:13,cursor:"pointer",flexShrink:0,touchAction:"manipulation" }}>
              Installer
            </button>
            <button onClick={()=>setInstallPrompt(null)}
              style={{ background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:18,padding:4,flexShrink:0,lineHeight:1,touchAction:"manipulation" }}>
              <X size={18}/>
            </button>
          </div>
        </div>
      )}
      {/* Modale confirmation quitter partie. Au-dessus des écrans de jeu (jusqu'à 100001) : à 2000,
          elle s'ouvrait DERRIÈRE Double Down et ses règles, et « Retour » semblait ne rien faire. */}
      {pendingNav && (
        <div onClick={()=>setPendingNav(null)} style={{ position:"fixed",inset:0,background:"#000000cc",zIndex:100002,display:"flex",alignItems:"center",justifyContent:"center",padding:20 }}>
          <div onClick={e=>e.stopPropagation()} style={{ position:"relative",background:"#1a1a1a",border:"1px solid #2a2a2a",borderRadius:20,padding:32,maxWidth:320,width:"100%",textAlign:"center",boxShadow:"0 24px 64px #000000aa" }}>
            <button onClick={()=>setPendingNav(null)} aria-label="Fermer" style={{ position:"absolute",top:10,right:10,background:"none",border:"none",color:C.muted,fontSize:22,cursor:"pointer",lineHeight:1,padding:"4px 8px",touchAction:"manipulation" }}><X size={18}/></button>
            <div style={{ marginBottom:12,display:"flex",justifyContent:"center" }}><EmoIcon e="⚠️" size={44} color={C.yellow}/></div>
            <h2 style={{ fontWeight:800,fontSize:19,marginBottom:8,color:C.text }}>Quitter la partie ?</h2>
            <p style={{ color:C.muted,fontSize:14,marginBottom:28,lineHeight:1.6 }}>Ta partie en cours sera perdue et les scores ne seront pas sauvegardés.</p>
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>
              <button onClick={()=>setPendingNav(null)}
                style={{ background:"#14532d",border:"1px solid #22c55e44",borderRadius:12,color:"#22c55e",fontSize:14,fontWeight:700,padding:"13px",cursor:"pointer",touchAction:"manipulation" }}>
                ▶ Continuer
              </button>
              <button onClick={quitterPartie}
                style={{ background:"#7f1d1d",border:"1px solid #ef444444",borderRadius:12,color:"#ef4444",fontSize:14,fontWeight:700,padding:"13px",cursor:"pointer",touchAction:"manipulation" }}>
                <EmoIcon e="🚪" size={14} style={{verticalAlign:"-2px",marginRight:5}}/>Quitter
              </button>
            </div>
          </div>
        </div>
      )}
      <EnTete onRetour={(ecranRefonte && page !== "home") || ficheJoueur ? retour : null} onQr={page === "mon-profil" && joueur ? ()=>setQrOuvert(true) : null} page={page} aller={navSafe} joueur={joueur} isAdmin={isAdmin} lire={sb}
        compteurs={compteurs} titreRang={joueur ? getDrixTitre(joueur.drix ?? 1000).titre : ""}
        bars={bars} barsActifs={barsActifs} associations={associations} tournois={tournois}
        ouvrirBar={(slug)=>{ setBarSlug(slug); navSafe("bar"); }} ouvrirAsso={(slug)=>{ setAssoSlug(slug); navSafe("asso"); }}
        onAide={HELP_CONTENT[page] ? ()=>setHelpOpen(true) : null}
        onDeconnexion={deconnecter}/>
      {isOffline && (
        <div style={{
          position:"sticky", top:0, zIndex:1500,
          background:"linear-gradient(135deg,#7f1d1d,#991b1b)",
          color:"#fff", textAlign:"center",
          padding:"calc(8px + env(safe-area-inset-top)) 14px 8px", fontSize:12, fontWeight:800, letterSpacing:.5,
          boxShadow:"0 2px 12px #ef444466",
          display:"flex", alignItems:"center", justifyContent:"center", gap:8,
        }}>
          <EmoIcon e="📡" size={14} color="#fff"/>Hors connexion — certaines actions ne fonctionneront pas
        </div>
      )}
      {/* ── Toast container ── */}
      {toasts.length > 0 && (
        <div style={{ position:"fixed", top:`calc(env(safe-area-inset-top) + ${isOffline?44:12}px)`, left:"50%", transform:"translateX(-50%)", zIndex:9999, display:"flex", flexDirection:"column", gap:8, pointerEvents:"none", maxWidth:"calc(100% - 24px)" }}>
          {toasts.map(t => {
            const colors = {
              success: { bg:"linear-gradient(135deg,#14532d,#052e16)", border:"#22c55e", icon:"✓" },
              error:   { bg:"linear-gradient(135deg,#7f1d1d,#3a0a0a)", border:"#ef4444", icon:"✕" },
              info:    { bg:"linear-gradient(135deg,#1e3a8a,#0a1e3a)", border:"#60a5fa", icon:"ℹ" },
              warning: { bg:"linear-gradient(135deg,#78350f,#3a1e00)", border:"#fbbf24", icon:"⚠" },
            };
            const c = colors[t.type] || colors.info;
            return (
              <div key={t.id} role={t.type === "error" ? "alert" : "status"} style={{
                background: c.bg,
                border: `1px solid ${c.border}88`,
                borderRadius: 12,
                padding: "10px 16px 10px 12px",
                color: "#f1f5f9",
                fontSize: 13,
                fontWeight: 600,
                boxShadow: `0 4px 20px ${c.border}44`,
                display: "flex", alignItems: "center", gap: 10,
                // Aucun bouton dedans : il laisse passer les appuis, sinon il bloquait 3 s les boutons du haut.
                minWidth: 240, maxWidth: 400,
                animation: "toastIn .3s cubic-bezier(.4,1.4,.6,1) both",
              }}>
                <span style={{ display:"flex", color: c.border }}><EmoIcon e={c.icon} size={15} color={c.border}/></span>
                <span style={{ flex: 1 }}>{t.message}</span>
              </div>
            );
          })}
          <style>{`@keyframes toastIn { from{opacity:0;transform:translateY(-12px)} to{opacity:1;transform:translateY(0)} }`}</style>
        </div>
      )}

      {/* ── Pop-up : invitation "jouer en ligne" reçue ── */}
      {onlineInvite && (() => {
        const inv = onlineInvite;
        const accepter = async () => {
          setOnlineInvite(null);
          try { await sb(`duels?id=eq.${inv.id}`, { method:"PATCH", body:JSON.stringify({ statut:"en_cours" }), prefer:"return=minimal" }); } catch {}
          nav("scoreur-online-play-"+inv.id);
        };
        const refuser = async () => {
          setOnlineInvite(null);
          try { await sb(`duels?id=eq.${inv.id}`, { method:"PATCH", body:JSON.stringify({ statut:"refuse" }), prefer:"return=minimal" }); } catch {}
        };
        return (
          <div style={{ position:"fixed", inset:0, zIndex:1950, background:"rgba(0,0,0,0.92)", backdropFilter:"blur(14px)", display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
            <div style={{ width:"100%", maxWidth:380, background:"linear-gradient(160deg,#0f1a14,#0a0f0d)", border:"1px solid #34d39955", borderRadius:24, padding:"26px 22px", textAlign:"center", boxShadow:"0 20px 60px rgba(52,211,153,0.15)" }}>
              <div style={{ fontSize:44, marginBottom:6, animation:"onlineInvitePulse 1.4s ease infinite" }}>🌐</div>
              <style>{`@keyframes onlineInvitePulse{0%,100%{transform:scale(1)}50%{transform:scale(1.12)}}`}</style>
              <div style={{ fontSize:11, fontWeight:800, letterSpacing:1.5, color:"#6ee7b7", marginBottom:10 }}>INVITATION EN LIGNE</div>
              <div style={{ fontWeight:900, fontSize:21, color:"#fff", marginBottom:4 }}>{inv.challenger_pseudo}</div>
              <div style={{ color:"#cbd5e1", fontSize:15, marginBottom:14 }}>te défie en ligne !</div>
              <div style={{ display:"inline-block", background:"#34d39914", border:"1px solid #34d39944", borderRadius:10, padding:"7px 14px", color:"#6ee7b7", fontWeight:800, fontSize:13, marginBottom:22 }}>
                {inv.mode} · {inv.manches} manche{inv.manches>1?"s":""} · amical
              </div>
              <div style={{ display:"flex", gap:10 }}>
                <button onClick={refuser} style={{ flex:1, background:"#1e1e1e", border:`1px solid ${C.border}`, color:C.muted, borderRadius:12, padding:"14px 0", cursor:"pointer", fontWeight:800, fontSize:15 }}>Refuser</button>
                <button onClick={accepter} style={{ flex:2, background:"linear-gradient(135deg,#34d399,#059669)", border:"none", color:"#04160e", borderRadius:12, padding:"14px 0", cursor:"pointer", fontWeight:900, fontSize:16 }}>✅ Accepter</button>
              </div>
            </div>
          </div>
        );
      })()}

      <main style={{ flex:1 }}>
        {/* Même clé pour les 3 onglets de « Choisis ton jeu » : on ne remonte pas l'écran (le clavier garde sa place). */}
        <ErrorBoundary key={ONGLETS_JEUX[page] ? "jeux" : page} page={page}>
        {visiteurRefuse && <PorteConnexion page={page} onRetour={retour}/>}
        {page==="home"             && <Accueil joueur={joueur} setJoueur={setJoueur} chargerJoueur={dbJoueurs.getJoueur} demandesAmis={demandesAmisCount} aller={nav} lire={sb}/>}
        {(page==="defi" || page==="defi-ami") && joueur && <PageDefi joueur={joueur} setPage={nav} choisirAmi={page==="defi-ami"}/>}
        {/* « communaute » seul = le Comptoir normal. « communaute-<refId> » = arrivée depuis
            l'Actualité : on ouvre le Comptoir SUR la carte concernée. Attention, c'était la
            seule route en égalité stricte : sans ce startsWith on obtenait un écran blanc. */}
        {page.startsWith("communaute") && <PageCommunaute joueur={joueur} setPage={nav} bars={bars}
          // "communaute-tournee" ouvre directement le mur public. Traite AVANT le
          // decoupage focusRefId, sinon "tournee" serait pris pour un id de publication.
          ongletInitial={page === "communaute-tournee" ? "tournee" : "feed"}
          focusRefId={(page.startsWith("communaute-") && page !== "communaute-tournee") ? page.slice("communaute-".length) : null}/>}
        {page==="actualite"        && <PageActualite joueur={joueur} setPage={nav} onOuvrirAsso={(s)=>{ setAssoSlug(s); nav("asso"); }}/>}
        {page==="bars"             && <Bars bars={bars} associations={associations} setPage={nav} setBarSlug={setBarSlug} setAssoSlug={setAssoSlug} villeFilter={villeFilter} setVilleFilter={setVilleFilter} barsActifs={barsActifs}/>}
        {page==="bar"              && <BarDetail slug={barSlug} allBars={bars} associations={associations} setBars={setBars} setPage={nav} setAssoSlug={setAssoSlug} isAdmin={isAdmin} joueur={joueur} setJoueurId={setJoueurId}/>}
        {page==="associations"     && <Associations associations={associations} setPage={nav} setAssoSlug={setAssoSlug}/>}
        {page==="asso"             && <AssoDetail slug={assoSlug} associations={associations} setAssociations={setAssociations} bars={bars} setPage={nav} setBarSlug={setBarSlug} isAdmin={isAdmin} joueur={joueur}/>}
        {page==="tournois"         && <Tournois tournois={tournois} setPage={nav} setTournoiSlug={setTournoiSlug}/>}
        {page==="tournoi-detail"   && <TournoiDetail slug={tournoiSlug} tournois={tournois} setTournois={setTournois} bars={bars} setPage={nav} setBarSlug={setBarSlug} joueur={joueur}/>}
        {page==="joueurs"          && <PageJoueurs joueur={joueur} setPage={nav} setJoueurId={setJoueurId}/>}
        {page==="drix"             && <PageDrix setPage={nav} setJoueurId={setJoueurId} bars={bars} associations={associations} joueur={joueur}/>}
        {idDePage(page) && versMoi(page, joueur?.id) === page && <FicheJoueur key={joueur?.id ?? "visiteur"} id={idDePage(page)} moi={joueur} {...profil}/>}
        {page==="mon-profil"       && joueur && <MonProfil key={joueur.id} joueur={joueur} setJoueur={setJoueur} {...profil} demandes={demandesAmisCount} onBadgesVus={()=>setNewBadgesCount(0)} qr={qrOuvert} setQr={setQrOuvert}/>}
        {page==="profil-stats"     && joueur && <PageStats joueur={joueur} setJoueur={setJoueur} setPage={nav}/>}
        {page==="profil-amis"      && joueur && <PageAmis joueur={joueur} setJoueur={setJoueur} setPage={nav} onRetour={retour}/>}
        {page==="profil-badges"    && joueur && <PageBadges joueur={joueur} setJoueur={setJoueur} setPage={nav} onRetour={retour}/>}
        {page==="profil-historique" && joueur && <PageHistorique joueur={joueur} setJoueur={setJoueur} setPage={nav} onRetour={retour}/>}
        {page==="modifier-profil"  && joueur && <ModifierProfil joueur={joueur} setJoueur={setJoueur} onRetour={retour}/>}
        {page==="reglages"         && joueur && <Reglages joueur={joueur} setJoueur={setJoueur} bars={bars} associations={associations} setPage={nav} onRetour={retour} onDeconnexion={deconnecter}/>}
        {page==="connexion"        && <Connexion onLogin={handleLogin} setPage={nav} associations={associations}/>}
        {page==="inscription"      && <Connexion onLogin={handleLogin} setPage={nav} associations={associations} initMode="register"/>}
        {page==="scoreur"          && <Scoreur setPage={nav} joueur={joueur} setJoueur={setJoueur}/>}
        {(page==="scoreur-501" || page==="scoreur-301") && <Scoreur setPage={nav} joueur={joueur} setJoueur={setJoueur} modeInitial={page.slice(-3)}/>}
        {page==="scoreur-rejouer"  && <Scoreur setPage={nav} joueur={joueur} setJoueur={setJoueur} configInitiale={lireDernierePartie(joueur?.id)}/>}
        {page==="scoreur-bot"      && joueur && <Scoreur setPage={nav} joueur={joueur} setJoueur={setJoueur} botStart/>}
        {page.startsWith("scoreur-bot-") && joueur && <Scoreur setPage={sortirDuJeu} joueur={joueur} setJoueur={setJoueur} botStart initBotAmiId={page.replace("scoreur-bot-","")}/>}
        {page.startsWith("scoreur-online-new-") && joueur && <ScoreurOnline mode="create" adversaireId={page.replace("scoreur-online-new-","")} joueur={joueur} setPage={nav}/>}
        {page.startsWith("scoreur-online-play-") && joueur && <ScoreurOnline mode="play" duelId={page.replace("scoreur-online-play-","")} joueur={joueur} setPage={sortirDuJeu}/>}
        {page==="scoreur-libre"    && <ScoreurLibre setPage={nav}/>}
        {ONGLETS_JEUX[page]        && <ChoisirJeu page={page} onOnglet={navOnglet} joueur={joueur} aller={nav} lire={sb}/>}
        {page==="jeux-flechettes"       && <AutresJeux aller={nav} onAide={()=>setHelpOpen(true)}/>}
        {page==="defis-jour"            && <DefisDuJour joueur={joueur} aller={nav} lire={sb}/>}
        {page==="cricket-config"        && <ConfigCricket joueur={joueur} setPage={sortirDuJeu}/>}
        {page==="cricket-rejouer"       && <ConfigCricket joueur={joueur} setPage={nav} configInitiale={lireDernierePartie(joueur?.id)?.config}/>}
        {page==="jeux-capital"          && <JeuCapital setPage={nav} joueur={joueur}/>}
        {page==="capital-rejouer"       && <JeuCapital setPage={nav} joueur={joueur} nomsInitiaux={lireDernierePartie(joueur?.id)?.noms}/>}
        {page==="touche-coule"          && <ToucheCoule setPage={nav} joueur={joueur}/>}
        {page==="double-down"           && <DoubleDown setPage={sortirDuJeu} joueur={joueur}/>}
        {page==="arcade"                && <Arcade setPage={quitterArcade} joueur={joueur}/>}
        {page==="entrainement-finish"   && <EntrainementFinish setPage={nav} joueur={joueur} setJoueur={setJoueur}/>}
        {page==="chrono-finish"         && <ChronoFinish setPage={quitterDefi} joueur={joueur}/>}
        {page==="chrono-scoreur"        && <ChronoScoreur setPage={quitterDefi} joueur={joueur}/>}
        {page==="horloge-double"        && <HorlogeDouble setPage={sortirDuJeu} joueur={joueur}/>}
        {page==="rush-mode"             && <RushMode setPage={nav} joueur={joueur} setJoueur={setJoueur}/>}
        {page==="tournois-potes"   && <TournoiPotesPage joueur={joueur} setPage={nav}/>}
        {page.startsWith("tournoi-potes-") && <TournoiPotesDetail tournoiId={page.replace("tournoi-potes-","")} joueurConnecte={joueur} setPage={nav}/>}
        {/* Revoir un tournoi déjà joué depuis son profil (lecture seule, aucun bouton de modif) */}
        {page.startsWith("tournoi-revoir-") && <TournoiRevoir tournoiId={page.replace("tournoi-revoir-","")} joueurConnecte={joueur} setPage={nav} onRetour={retour}/>}
        {page.startsWith("tournoi-live-") && <TournoiLiveView tournoiId={page.replace("tournoi-live-","")} joueur={joueur} setPage={nav}/>}
        {page.startsWith("scoreur-potes-") && <ScoreurPotesWrapper matchId={page.replace("scoreur-potes-","")} joueurConnecte={joueur} setPage={nav}/>}
        {page==="messagerie"       && <MessagesPage page={page} joueur={joueur} setPage={nav}/>}
        {page.startsWith("messages-") && (()=>{
          // Nouveau format : "messages-<id>|<encodedPseudo>" (le | est encodé par encodeURIComponent donc safe)
          // Fallback ancien format : "messages-<uuid-v4>-<encodedPseudo>" (5 segments UUID + reste = pseudo)
          const str = page.replace("messages-","");
          let tid, tpseudo;
          if (str.includes("|")) {
            const pipeIdx = str.indexOf("|");
            tid = str.slice(0, pipeIdx);
            tpseudo = decodeURIComponent(str.slice(pipeIdx + 1));
          } else {
            // Ancien format (legacy) — à supprimer dans une prochaine version
            const parts = str.split("-");
            tid = parts.slice(0,5).join("-");
            tpseudo = decodeURIComponent(parts.slice(5).join("-"));
          }
          return <MessagesPage page={page} joueur={joueur} setPage={nav} targetId={tid} targetPseudo={tpseudo}/>;
        })()}
        {page.startsWith("scoreur-duel-") && joueur && <ScoreurDuel duelId={page.replace("scoreur-duel-","")} joueur={joueur} setPage={sortirDuJeu}/>}
        {page==="scoreur-doublette"     && joueur && <ScoreurDoublette joueur={joueur} setPage={nav}/>}
        {page==="apropos"          && <APropos bars={bars} setPage={nav}/>}
        {page==="proposer"         && <Proposer bars={bars} onSubmit={handleProposal} setPage={nav} setBarSlug={setBarSlug}/>}
        {page==="proposer-asso"    && <ProposerAsso onSubmit={handleProposalAsso} associations={associations} bars={bars} setPage={nav} setAssoSlug={setAssoSlug}/>}
        {page==="proposer-tournoi" && <ProposerTournoi onSubmit={handleProposalTournoi} joueur={joueur} onCreated={t=>{setTournois(ts=>[...ts,t]);nav("tournoi-detail");setTournoiSlug(t.slug);}}/>}
        {page==="contact"          && <Contact/>}
      
        {page==="mentions"         && <MentionsLegales/>}
        {page==="adminlogin"       && <AdminLogin onLogin={()=>{setIsAdmin(true);nav("admin");}}/>}
        {page==="admin"            && (isAdmin?<Admin joueur={joueur} bars={bars} setBars={setBars} associations={associations} setAssociations={setAssociations} tournois={tournois} setTournois={setTournois} setPage={nav} setBarSlug={setBarSlug} setAssoSlug={setAssoSlug} setTournoiSlug={setTournoiSlug} onLogout={()=>{try{sessionStorage.removeItem("dp_admin_pw");}catch(e){/*ignore*/}setIsAdmin(false);nav("home");}}/>:<AdminLogin onLogin={()=>{setIsAdmin(true);nav("admin");}}/>)}
        </ErrorBoundary>
      </main>
      {!sansPied && <Footer setPage={nav} onOpenHelp={HELP_CONTENT[page] ? ()=>setHelpOpen(true) : null}/>}

      {/* ── Bouton flottant : reprendre le tournoi en cours ── */}
      {activeTournoi && !isGamePage(page) && page !== "tournoi-potes-"+activeTournoi.id && page !== "tournoi-live-"+activeTournoi.id && (
        <div style={{ position:"fixed", left:"50%", transform:"translateX(-50%)", bottom: joueur ? "calc(62px + env(safe-area-inset-bottom) + 12px)" : "calc(env(safe-area-inset-bottom) + 16px)", zIndex:250, display:"flex", alignItems:"stretch", maxWidth:"calc(100% - 24px)", boxShadow:"0 8px 28px #000000bb", borderRadius:26, overflow:"hidden", border:"1px solid #f9731566" }}>
          <button onClick={()=>nav("tournoi-potes-"+activeTournoi.id)} style={{ background:"linear-gradient(135deg,#f97316,#ea580c)", color:"#fff", border:"none", padding:"11px 18px", fontWeight:800, fontSize:14, cursor:"pointer", display:"inline-flex", alignItems:"center", gap:8, touchAction:"manipulation", overflow:"hidden" }}>
            <span style={{ fontSize:16, flexShrink:0 }}>🏆</span>
            <span style={{ whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis", maxWidth:220 }}>Reprendre : {activeTournoi.nom}</span>
          </button>
          <button onClick={()=>{ try{localStorage.removeItem("dp_active_tournoi");}catch(e){} setActiveTournoi(null); }} aria-label="Masquer" style={{ background:"#c2410c", color:"#fff", border:"none", borderLeft:"1px solid #ffffff33", padding:"0 13px", cursor:"pointer", fontSize:15, fontWeight:700, touchAction:"manipulation", flexShrink:0 }}>✕</button>
        </div>
      )}

      {joueur && !isGamePage(page) && <BarreBas page={page} aller={navSafe} compteurs={compteurs}/>}

      {/* Fenêtre de confirmation Dart Point — montée une seule fois, tout en haut de la pile.
          Sans elle, confirmer() retombe sur la boîte grise du navigateur (cf. uiConfirm.jsx). */}
      <ConfirmHost/>
    </div>
  );
}