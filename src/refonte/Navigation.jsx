import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, Award, BarChart3, Beer, Bell, Bot, Building2, Calendar, CircleHelp, Clock, Crosshair, Flag, Gamepad2, Gem,
  House, Info, KeyRound, LogOut, Mail, MapPin, Menu, MessageCircle, MessageSquareWarning, Plus, QrCode, Scale, Settings, Ship,
  Swords, Target, Trophy, User, UserPlus, Users, X, Zap,
} from "lucide-react";
import { Logo } from "./Illustration";
import { Avatar } from "./Avatar";
import { Blason } from "../classement/Blason";
import { JEU } from "../AppArcade";
import { estPageProfil, idDePage } from "../profil/liens.js";
import { estComptoir } from "../comptoir/route.js";
import { estPageDuel } from "../duel/pages.js";
import { PAGES_DEFIS, estPageSpeedrun } from "../speedrun/jeux.js";

const Pastille = ({ n, enLigne = false }) => (n > 0
  ? <span className={`rf-pastille${enLigne ? " en-ligne" : ""}`} aria-hidden="true">{n > 9 ? "9+" : n}</span> : null);

// ── MENU ───────────────────────────────────────────────────────────────────────
// Tout ce qui n'est pas sur l'accueil reste accessible ici.
const MenuLateral = ({ ouvert, onFermer, retourFocus, page, aller, joueur, isAdmin, compteurs, onDeconnexion, onAide,
  lire, bars, barsActifs, associations, tournois, ouvrirBar, ouvrirAsso, titreRang }) => {
  const ref = useRef(null);
  const [direct, setDirect] = useState(null);
  const [recents, setRecents] = useState([]);

  // Fenêtre modale : le focus y entre, y reste, et revient au bouton du menu à la fermeture.
  useEffect(() => {
    if (!ouvert) return;
    const el = ref.current;
    const declencheur = retourFocus.current;
    el.querySelector("button")?.focus();
    const touche = (e) => {
      if (e.key === "Escape") { e.preventDefault(); onFermer(); return; }
      if (e.key !== "Tab") return;
      const b = [...el.querySelectorAll("button")];
      const bord = e.shiftKey ? b[0] : b[b.length - 1];
      if (document.activeElement === bord) { e.preventDefault(); (e.shiftKey ? b[b.length - 1] : b[0]).focus(); }
    };
    document.addEventListener("keydown", touche);
    const defilement = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", touche);
      document.body.style.overflow = defilement;
      declencheur?.focus({ preventScroll: true });
    };
  }, [ouvert]); // eslint-disable-line

  useEffect(() => {
    if (!ouvert) return;
    let vivant = true;
    const jour = new Date().toISOString().slice(0, 10);
    Promise.all([
      lire(`presences?date_jour=eq.${jour}&select=joueur_id`),
      lire("duels?statut=eq.accepte&select=id&limit=50"),
    ]).then(([p, d]) => { if (vivant) setDirect({ joueurs: new Set((p || []).map((x) => x.joueur_id)).size, matchs: d?.length || 0 }); })
      .catch(() => { if (vivant) setDirect(null); });
    lire("duels?statut=eq.termine&order=date.desc&limit=6&select=id,gagnant_pseudo,challenger_pseudo,score_challenger,score_defie")
      .then((r) => { if (vivant) setRecents(r || []); }).catch(() => {});
    return () => { vivant = false; };
  }, [ouvert]); // eslint-disable-line

  const tournoisDuJour = useMemo(() => {
    const jour = new Date().toISOString().slice(0, 10);
    return tournois.filter((t) => t.date && String(t.date).startsWith(jour)).length;
  }, [tournois]);

  const Item = ({ icone: I, nom, vers, action, n = 0, info, danger = false }) => (
    <button type="button" className={`rf-menu-item${danger ? " danger" : ""}`} aria-current={vers && (page === vers || (vers === "communaute" && estComptoir(page))) ? "page" : undefined}
      onClick={() => { onFermer(); if (action) action(); else aller(vers); }}>
      <I size={20} aria-hidden="true"/>
      <span>{nom}{n > 0 && <span className="rf-cache">, {n} nouveau{n > 1 ? "x" : ""}</span>}</span>
      {info && <small>{info}</small>}
      <Pastille n={n} enLigne/>
    </button>
  );

  return (
    <>
      {ouvert && <div className="rf-voile" onClick={onFermer} aria-hidden="true"/>}
      <div ref={ref} className="rf-menu" id="menu-principal" role="dialog" aria-modal="true" aria-label="Menu" data-ouvert={ouvert ? "oui" : "non"} inert={!ouvert}>
        <div className="rf-menu-haut">
          <Logo/>
          <button type="button" className="rf-icone" aria-label="Fermer le menu" onClick={onFermer}><X size={24} aria-hidden="true"/></button>
        </div>

        {joueur ? (
          <button type="button" className="rf-carte rf-profil" onClick={() => { onFermer(); aller("mon-profil"); }}>
            <Avatar joueur={joueur}/>
            <span className="rf-profil-corps">
              <span className="rf-pseudo">{joueur.pseudo}</span>
              <span className="rf-sous rf-petit rf-grade"><Blason drix={joueur.drix} size={20}/>{titreRang} · {(joueur.drix ?? 1000).toLocaleString("fr-FR")} DRIX</span>
            </span>
          </button>
        ) : (
          <div className="rf-pile">
            <button type="button" className="rf-bouton" onClick={() => { onFermer(); aller("inscription"); }}>Créer un compte</button>
            <button type="button" className="rf-bouton contour" onClick={() => { onFermer(); aller("connexion"); }}>Se connecter</button>
          </div>
        )}

        {joueur && (<>
          <h2>Mon compte</h2>
          <Item icone={User} nom="Mon profil" vers="mon-profil" n={compteurs.badges}/>
          <Item icone={BarChart3} nom="Mes stats" vers="profil-stats"/>
          <Item icone={Users} nom="Mes amis" vers="profil-amis" n={compteurs.amis}/>
          <Item icone={Mail} nom="Messages" vers="messagerie" n={compteurs.messages}/>
          <Item icone={Bell} nom="Actualité" vers="actualite" n={compteurs.actu}/>
          <Item icone={Settings} nom="Réglages" vers="reglages"/>
          {joueur.bar_slug && <Item icone={Beer} nom="Mon bar" action={() => ouvrirBar(joueur.bar_slug)}/>}
          {joueur.asso_slug && <Item icone={Building2} nom="Mon asso" action={() => ouvrirAsso(joueur.asso_slug)}/>}
        </>)}

        <h2>Jouer</h2>
        <Item icone={Gamepad2} nom="Tous les jeux" vers="jeux"/>
        <Item icone={Target} nom="Scoreur" vers="scoreur"/>
        <Item icone={Clock} nom="Défis du jour" vers="defis-jour"/>
        <Item icone={Swords} nom="Rivalité et matchs DRIX" vers="defi" n={compteurs.defis}/>
        <Item icone={Trophy} nom="Tournoi entre potes" vers="tournois-potes"/>
        <Item icone={Bot} nom="Affronte le bot d'un pote" vers="scoreur-bot"/>
        <Item icone={Zap} nom="Double Down" vers="double-down"/>
        <Item icone={Ship} nom="Touché-Coulé" vers="touche-coule"/>
        <Item icone={Crosshair} nom="Horloge Double" vers="horloge-double"/>
        <Item icone={Gamepad2} nom={JEU} vers="arcade" info="Bêta"/>
        {!joueur && <Item icone={Flag} nom="Scoreur rapide" vers="scoreur-libre" info="sans compte"/>}

        <h2>Découvrir</h2>
        <Item icone={MapPin} nom="Bars" vers="bars" info={barsActifs.length > 0 ? `${barsActifs.length} actif${barsActifs.length > 1 ? "s" : ""}` : `${bars.length}`}/>
        <Item icone={Users} nom="Associations" vers="associations" info={`${associations.length}`}/>
        <Item icone={Calendar} nom="Tournois" vers="tournois" info={tournoisDuJour > 0 ? `${tournoisDuJour} aujourd'hui` : null}/>
        <Item icone={MessageCircle} nom="Le Comptoir" vers="communaute"/>
        <Item icone={UserPlus} nom="Joueurs" vers="joueurs"/>
        <Item icone={Gem} nom="Classement DRIX" vers="drix"/>

        <h2>Contribuer</h2>
        <Item icone={Plus} nom="Proposer un bar" vers="proposer"/>
        <Item icone={Plus} nom="Proposer une association" vers="proposer-asso"/>
        <Item icone={Award} nom="Proposer un tournoi" vers="proposer-tournoi"/>
        <Item icone={MessageSquareWarning} nom="Signaler un bug, donner une idée" vers="contact"/>

        <h2>Dart Point</h2>
        {onAide && <Item icone={CircleHelp} nom="Aide de cette page" action={onAide}/>}
        <Item icone={Info} nom="À propos" vers="apropos"/>
        <Item icone={Scale} nom="Mentions légales" vers="mentions"/>
        {isAdmin ? <Item icone={Settings} nom="Administration" vers="admin"/> : <Item icone={KeyRound} nom="Accès admin" vers="adminlogin"/>}
        {joueur && <Item icone={LogOut} nom="Déconnexion" action={onDeconnexion} danger/>}

        {direct && (<>
          <h2>En ce moment</h2>
          <div className="rf-carte rf-direct">
            <span><b>{barsActifs.length}</b> bar{barsActifs.length > 1 ? "s" : ""} actif{barsActifs.length > 1 ? "s" : ""}</span>
            <span><b>{direct.joueurs}</b> joueur{direct.joueurs > 1 ? "s" : ""} aujourd'hui</span>
            <span><b>{direct.matchs}</b> défi{direct.matchs > 1 ? "s" : ""} accepté{direct.matchs > 1 ? "s" : ""}</span>
            <span><b>{tournoisDuJour}</b> tournoi{tournoisDuJour > 1 ? "s" : ""} aujourd'hui</span>
          </div>
        </>)}
        {recents.length > 0 && (<>
          <h2>Derniers matchs</h2>
          <div className="rf-carte" style={{ padding: "10px 14px", fontSize: 14, lineHeight: 1.9 }}>
            {recents.map((d) => (
              <div key={d.id}>{d.gagnant_pseudo || d.challenger_pseudo || "?"} a gagné
                {d.score_challenger != null && d.score_defie != null ? ` ${d.score_challenger}-${d.score_defie}` : ""}</div>
            ))}
          </div>
        </>)}
      </div>
    </>
  );
};

// ── EN-TÊTE ────────────────────────────────────────────────────────────────────
// Partout : logo à gauche, messages, notifications, menu. Sur les écrans de choix du jeu
// (`onRetour`) : flèche de retour, logo au centre, notifications. Sur « Mon profil » (`onQr`) :
// mon QR code et mes réglages à la place des notifications.
export const EnTete = ({ onRetour = null, onQr = null, aller, joueur, compteurs, ...menu }) => {
  const [ouvert, setOuvert] = useState(false);
  const boutonMenu = useRef(null);
  const nonLus = compteurs.messages, actu = compteurs.actu;

  const cloche = joueur && (
    <button type="button" className="rf-icone" onClick={() => aller("actualite")}
      aria-label={actu > 0 ? `Notifications, ${actu} nouvelle${actu > 1 ? "s" : ""}` : "Notifications"}>
      <Bell size={26} strokeWidth={1.8} aria-hidden="true"/><Pastille n={actu}/>
    </button>
  );
  const menuBouton = (
    <button type="button" ref={boutonMenu} className="rf-icone" onClick={() => setOuvert(true)}
      aria-label="Ouvrir le menu" aria-haspopup="dialog" aria-expanded={ouvert} aria-controls="menu-principal">
      <Menu size={26} strokeWidth={1.8} aria-hidden="true"/>
    </button>
  );
  const logo = (
    <button type="button" className="rf-lien-logo" onClick={() => aller("home")} aria-label="Dart Point, accueil"><Logo/></button>
  );

  return (
    <>
      <header className={`rf-entete${onRetour ? " rf-entete-jeux" : ""}`}>
        <div className="rf-entete-rang">
          {onRetour ? (<>
            <button type="button" className="rf-icone" onClick={onRetour} aria-label="Retour"><ArrowLeft size={26} strokeWidth={1.8} aria-hidden="true"/></button>
            {logo}
            {onQr ? <span className="rf-entete-droite">
              <button type="button" className="rf-icone" onClick={onQr} aria-label="Mon QR code"><QrCode size={26} strokeWidth={1.8} aria-hidden="true"/></button>
              <button type="button" className="rf-icone" onClick={() => aller("reglages")} aria-label="Réglages"><Settings size={26} strokeWidth={1.8} aria-hidden="true"/></button>
            </span>
              /* Un visiteur n'a pas de notifications : le menu prend la place de la cloche. */
              : cloche || menuBouton}
          </>) : (<>
            {logo}
            {joueur ? (
              <button type="button" className="rf-icone" onClick={() => aller("messagerie")}
                aria-label={nonLus > 0 ? `Messages, ${nonLus} non lu${nonLus > 1 ? "s" : ""}` : "Messages"}>
                <Mail size={26} strokeWidth={1.8} aria-hidden="true"/><Pastille n={nonLus}/>
              </button>
            ) : (
              <button type="button" className="rf-icone" style={{ width: "auto", padding: "0 10px", fontWeight: 700, fontSize: 15 }} onClick={() => aller("connexion")}>Connexion</button>
            )}
            {cloche}
            {menuBouton}
          </>)}
        </div>
      </header>
      <MenuLateral ouvert={ouvert} onFermer={() => setOuvert(false)} retourFocus={boutonMenu} aller={aller} joueur={joueur} compteurs={compteurs} {...menu}/>
    </>
  );
};

// ── BARRE DU BAS (membres, hors parties) ───────────────────────────────────────
const ONGLETS = [
  { page: "home", nom: "Accueil", icone: House, actif: (p) => p === "home" || p.startsWith("jeux") || p === PAGES_DEFIS || estPageSpeedrun(p) },
  { page: "mon-profil", nom: "Profil", icone: User, compteur: "badges", actif: (p) => p !== "profil-stats" && idDePage(p) == null && estPageProfil(p) },
  { page: "defi", nom: "Rivalité", icone: Swords, compteur: "defis", classe: "rf-violet", actif: (p) => p === "defi" || p === "defi-ami" || estPageDuel(p) },
  { page: "profil-stats", nom: "Stats", icone: BarChart3 },
  { page: "drix", nom: "Classement", icone: Trophy },
];

export const BarreBas = ({ page, aller, compteurs }) => (
  <>
    <div className="rf-barre-place" aria-hidden="true"/>
    <nav className="rf-barre" aria-label="Navigation principale">
      <div>
        {ONGLETS.map(({ page: p, nom, icone: I, compteur, classe = "", actif }) => {
          const n = compteur ? compteurs[compteur] : 0;
          return (
            <button key={p} type="button" onClick={() => aller(p)} aria-label={n > 0 ? `${nom}, ${n} en attente` : nom}
              aria-current={(actif ? actif(page) : page === p) ? "page" : undefined}>
              <span className={`rf-barre-icone ${classe}`}><I size={26} strokeWidth={1.8} aria-hidden="true"/><Pastille n={n}/></span>
              <span>{nom}</span>
            </button>
          );
        })}
      </div>
    </nav>
  </>
);

// Zone de sécurité (encoche, barre de gestes) : l'appli s'étend sous elle seulement quand nos
// en-tête et barre du bas la gèrent. En partie, le scoreur garde le réglage d'avant : son pavé
// occupe tout l'écran et passerait sous la barre de gestes.
// `zoom` : agrandir avec deux doigts est permis sur les écrans refaits. Ailleurs, le blocage
// d'avant reste : les petits champs des anciens écrans feraient zoomer l'iPhone tout seul.
export const useZoneSure = (actif, zoom) => {
  useEffect(() => {
    const m = document.querySelector('meta[name="viewport"]');
    if (m) m.content = `width=device-width, initial-scale=1.0${zoom ? "" : ", maximum-scale=1.0, user-scalable=no"}${actif ? ", viewport-fit=cover" : ""}`;
  }, [actif, zoom]);
};
