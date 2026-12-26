// ── TCHAT D'UN MATCH ───────────────────────────────────────────────────────────
// Les messages défilent dans LEUR cadre : la page ne bouge jamais toute seule. Si on a remonté pour
// lire, un nouveau message s'annonce par un bouton au lieu de déplacer la lecture.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, SendHorizontal } from "lucide-react";
import { estSessionExpiree } from "../base.js";
import { garderBrouillon, lireBrouillon, oublierBrouillon } from "../comptoir/brouillons.js";
import { useEnvoi, useVivant } from "../profil/Composants";
import { compte } from "../profil/formats.js";
import { pageJoueur } from "../profil/liens.js";
import { Avatar } from "../refonte/Avatar";
import { demanderConnexion } from "../refonte/destination.js";
import { Reactions } from "./Reactions";
import "./onglets.css";

const MAX = 200, PRES_DU_BAS = 48;
const meme = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);
const cleDe = (m, i) => String(m.id ?? `sans-id-${i}`);
const quand = (m) => {
  const t = Number(m.date) || Date.parse(m.date);
  if (!t) return "";
  const d = new Date(t), h = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? h : `${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}, ${h}`;
};

// Le clavier du téléphone recouvre le bas de l'écran sans que la page le sache : on mesure sa
// hauteur pour garder le champ juste au-dessus. Un zoom avec les doigts ne compte pas.
const useClavier = (ref) => useEffect(() => {
  const vue = window.visualViewport;
  if (!vue) return undefined;
  const mesurer = () => {
    const h = window.innerHeight - vue.height - vue.offsetTop;
    ref.current?.style.setProperty("--do-clavier", `${vue.scale < 1.05 && h > 80 ? Math.round(h) : 0}px`);
  };
  mesurer();
  vue.addEventListener("resize", mesurer); vue.addEventListener("scroll", mesurer);
  return () => { vue.removeEventListener("resize", mesurer); vue.removeEventListener("scroll", mesurer); };
}, [ref]);

const Message = ({ m, moi, setPage }) => {
  const pseudo = m.joueur_pseudo || "Joueur", photo = <Avatar joueur={{ pseudo, photo: m.joueur_photo }}/>;
  return (
    <li className={`${moi ? "moi" : ""}${m.enAttente ? " attente" : ""}`}>
      {m.joueur_id && setPage ? <button type="button" className="do-photo" aria-label={`Voir le profil de ${pseudo}`} onClick={() => setPage(pageJoueur(m.joueur_id))}>{photo}</button> : <span className="do-photo">{photo}</span>}
      <div><p className="do-auteur"><b>{pseudo}{moi && " (toi)"}</b> <small>{m.enAttente ? "Envoi…" : quand(m)}</small></p><p className="do-texte">{m.contenu}</p></div>
    </li>
  );
};

// `descendre` : rempli ici, pour que l'envoi d'un message ramène en bas.
const Messages = ({ messages, lus, joueur, setPage, fini, descendre }) => {
  const cadre = useRef(null), enBas = useRef(true), vus = useRef(new Set()), [neufs, setNeufs] = useState(0);
  const toutVu = () => { vus.current = new Set((messages || []).map(cleDe)); setNeufs(0); };
  const allerEnBas = () => { enBas.current = true; if (cadre.current) cadre.current.scrollTop = cadre.current.scrollHeight; toutVu(); };
  useEffect(() => { descendre.current = allerEnBas; });
  useLayoutEffect(() => {
    if (enBas.current) allerEnBas();
    else setNeufs((messages || []).filter((m, i) => !vus.current.has(cleDe(m, i)) && !meme(m.joueur_id, joueur?.id)).length);
  }, [messages]); // eslint-disable-line
  // Le cadre rétrécit quand le clavier s'ouvre : le dernier message doit rester visible.
  useEffect(() => {
    if (typeof ResizeObserver === "undefined" || !cadre.current) return undefined;
    const vue = new ResizeObserver(() => { const c = cadre.current; if (c && enBas.current) c.scrollTop = c.scrollHeight; });
    vue.observe(cadre.current);
    return () => vue.disconnect();
  }, []);
  const defiler = ({ currentTarget: c }) => {
    enBas.current = c.scrollHeight - c.scrollTop - c.clientHeight < PRES_DU_BAS;
    if (enBas.current) toutVu();
  };
  return (
    <div className="do-cadre">
      <div ref={cadre} className="do-fil" role="log" aria-live="off" aria-label="Messages du match" tabIndex={0} onScroll={defiler}>
        {!messages || (!lus && !messages.length) ? <p className="pf-leg do-vide" role="status">Chargement des messages…</p>
          : messages.length ? <ol className="do-messages">{messages.map((m, i) => <Message key={cleDe(m, i)} m={m} moi={meme(m.joueur_id, joueur?.id)} setPage={setPage}/>)}</ol>
            : <p className="pf-leg do-vide"><b>Personne n'a encore écrit.</b> {fini ? "Laisse un mot aux joueurs !" : "Lance la discussion, encourage les joueurs !"}</p>}
      </div>
      {neufs > 0 && <button type="button" className="rf-bouton do-neufs" onClick={allerEnBas}><ArrowDown size={18} aria-hidden="true"/>{compte(neufs, "nouveau message", "nouveaux messages")}</button>}
    </div>
  );
};

const Ecrire = ({ joueur, lieu, page, envoyer, descendre }) => {
  const [texte, setTexte] = useState(() => lireBrouillon(joueur.id, lieu)?.texte || ""), [erreur, setErreur] = useState(null);
  const [enCours, lancer] = useEnvoi(), vivant = useVivant(), champ = useRef(null), courant = useRef(texte);
  const poser = (t) => { courant.current = t; setTexte(t); garderBrouillon(joueur.id, lieu, { texte: t }); };
  const publier = () => lancer(async () => {
    const contenu = courant.current.trim();
    if (!contenu || contenu.length > MAX) return;
    // Le message s'affiche tout de suite dans le fil : le champ se vide, et on le remplit de nouveau si l'envoi échoue.
    courant.current = ""; setTexte(""); setErreur(null); oublierBrouillon(joueur.id, lieu);
    descendre.current?.(); champ.current?.focus({ preventScroll: true });
    try { await envoyer(contenu); }
    catch (e) {
      const garde = [contenu, courant.current.trim()].filter(Boolean).join(" ");   // plus ce qu'il a tapé entre-temps
      poser(garde);
      if (!vivant.current) { window.dpToast?.("Ton message n'est pas parti. Il est gardé dans le tchat du match.", "error"); return; }
      setErreur(navigator.onLine === false ? { texte: "Tu es hors connexion. Ton message est gardé ici : renvoie-le quand le réseau revient." }
        : estSessionExpiree(e) || e?.status === 403 ? { texte: "Ton message n'a pas été accepté. Il est gardé ici : reconnecte-toi, puis renvoie-le.", session: true }
          : { texte: "Ton message n'est pas parti. Il est gardé ici : réessaie." });
    }
  });
  const trop = texte.length > MAX;
  return (
    <form className="do-ecrire" onSubmit={(e) => { e.preventDefault(); publier(); }}>
      <textarea ref={champ} className="pf-saisie" rows={1} maxLength={MAX} value={texte} placeholder="Écrire un message" aria-label="Écrire un message" enterKeyHint="send"
        onChange={(e) => { poser(e.target.value); setErreur(null); }}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); publier(); } }}/>
      {/* onMouseDown : toucher le bouton ne referme pas le clavier. */}
      <button type="submit" className="rf-bouton" disabled={!texte.trim() || trop || enCours} aria-label="Envoyer le message" onMouseDown={(e) => e.preventDefault()}><SendHorizontal size={22} aria-hidden="true"/></button>
      {texte.length >= 150 && <p className={trop ? "pf-erreur" : "pf-mini"}>{texte.length} / {MAX} caractères{trop && " : raccourcis un peu ton message"}</p>}
      {erreur && <div className="do-echec" role="alert"><p className="pf-erreur">{erreur.texte}</p>{erreur.session && <button type="button" className="pf-lien" onClick={() => demanderConnexion(page)}>Me reconnecter</button>}</div>}
    </form>
  );
};

const Discussion = ({ messages, messagesLus = true, reactions, joueur, match, envoyer, reagir, panneau, setPage, page }) => {
  const racine = useRef(null), descendre = useRef(null);
  useClavier(racine);
  return (
    <section ref={racine} className={`do-tchat${panneau ? " panneau" : ""}`} aria-label="Tchat du match">
      {panneau && <h2 className="pf-h2">Tchat du match</h2>}
      <Reactions reactions={reactions} joueur={joueur} reagir={reagir}/>
      <Messages messages={messages} lus={messagesLus} joueur={joueur} setPage={setPage} fini={match?.etape === "fini"} descendre={descendre}/>
      {joueur ? <Ecrire joueur={joueur} lieu={`direct-${match?.id ?? page}`} page={page} envoyer={envoyer} descendre={descendre}/>
        : <button type="button" className="rf-bouton contour plein" onClick={() => demanderConnexion(page)}>Se connecter pour écrire</button>}
    </section>
  );
};

// `messagesLus` (facultatif, de useMatch) : false tant qu'on ne sait pas si le tchat est vraiment vide.
// `key` : ni brouillon ni position de lecture ne passent d'un match (ou d'un compte) à l'autre.
export const Tchat = ({ panneau = false, ...p }) => <Discussion key={`${p.match?.id}|${p.joueur?.id}`} {...p} panneau={panneau}/>;
