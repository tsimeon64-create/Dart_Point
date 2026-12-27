// ── RIVALITÉ DE LA SEMAINE : un bandeau qu'on déplie, jamais une fenêtre ───────
// Chaque lundi, un adversaire est tiré parmi les membres de ton association. Le gagnant prend 50 DRIX,
// le perdant n'en perd aucun.
import { useEffect, useState } from "react";
import { ChevronDown, Swords } from "lucide-react";
import { sb } from "../base.js";
import { Blason } from "../classement/Blason";
import { gradeDe } from "../classement/grades.js";
import { AvatarRang } from "../profil/Composants";
import { cleDe, useLecture } from "../profil/donnees.js";
import { faceAFace } from "../profil/statsJoueur.js";
import { dateCourte, nombre } from "../profil/formats.js";
import { useEtatEcran } from "../profil/memoire.js";
import { pageJoueur } from "../profil/liens.js";
import { chances, cleSemaine, faceEcrite, formatEcrit, resteSemaine, rivaliteJouee, semaineEcrite, tirerRivaux } from "./preparer.js";
import { pageDuel } from "./pages.js";

const PLUS_DEMANDER = "dp_defi_hebdo_asso_skip";
// Le tirage est gardé pour la semaine : quelqu'un qui rejoint l'association le mardi ne change pas le rival
// de tout le monde. `moi` : deux comptes sur le même téléphone n'ont pas le même rival.
const lireRivaux = async (joueur, semaine) => {
  const cle = `dp_rivalite_${semaine}`, lire = (ids, champs) => sb(`joueurs?id=in.(${ids.join(",")})&select=${champs}`);
  let garde = null;
  try { garde = JSON.parse(localStorage.getItem(cle) || "null"); } catch { /* illisible : on retire au sort, le résultat est le même */ }
  let ids = [garde?.rival?.id, garde?.rival2?.id].filter(Boolean);
  if (!ids.length || (garde.moi ? garde.moi !== joueur.id : ids.includes(joueur.id))) {
    const membres = await sb(`joueurs?asso_slug=eq.${encodeURIComponent(joueur.asso_slug)}&select=id,pseudo&order=id&limit=200`);
    const [rival, rival2] = tirerRivaux(membres, joueur.id, semaine);
    ids = [rival?.id, rival2?.id].filter(Boolean);
    if (!ids.length) return [];
    try { localStorage.setItem(cle, JSON.stringify({ moi: joueur.id, rival, rival2: rival2 || null, weekKey: cle })); } catch { /* stockage plein : retiré au sort à chaque visite */ }
  }
  const l = await lire(ids, "id,pseudo,photo,drix,anonymise");
  return ids.map((id) => l.find((j) => String(j.id) === String(id))).filter((j) => j && !j.anonymise);
};

// Une notification par semaine, si le téléphone l'autorise déjà. On ne pose plus la question à l'ouverture de la page.
const notifications = () => ("Notification" in window ? Notification.permission : "denied");
const prevenir = (rival, semaine) => {
  const cle = `dp_rivalite_${semaine}_notif`;
  try {
    if (notifications() !== "granted" || localStorage.getItem(cle)) return;
    localStorage.setItem(cle, "1");
    new Notification("DartPoint : rivalité de la semaine", { body: `Cette semaine, affronte ${rival.pseudo} !`, icon: "/icons/icon-192.png" });
  } catch { /* Android n'accepte pas ce genre de notification : le bandeau suffit */ }
};

const Bandeau = ({ page, titre, texte, children }) => {
  const [ouvert, setOuvert] = useEtatEcran(page, "rivalite", false);
  return (
    <details className="pf-carte pr-violet pr-riv" open={ouvert} onToggle={(e) => { if (e.currentTarget.open !== ouvert) setOuvert(e.currentTarget.open); }}>
      <summary><Swords size={26} aria-hidden="true"/><span><b>{titre}</b><span className="pf-leg">{texte}</span></span><ChevronDown size={22} aria-hidden="true"/></summary>
      <div className="pr-riv-suite">{children}</div>
    </details>
  );
};

const RESULTATS = { gagnee: ["Gagnée", "+50 DRIX pour toi. Prochain rival lundi."], perdue: ["Perdue", "Tu n'as perdu aucun DRIX. Prochain rival lundi."] };
const Rival = ({ r, joueur, monDrix, duels, resultat, setPage }) => {
  const face = faceAFace(duels, joueur.id, r.id), lui = r.drix, pct = lui == null || monDrix == null ? null : chances(monDrix, lui);
  return (
    <div className="pr-rival">
      <div className="pr-rival-haut"><AvatarRang joueur={r}/><span><b>{r.pseudo}</b><span className="pf-leg">{lui == null ? "DRIX illisible" : <><Blason drix={lui} size={18} style={{ verticalAlign: "-4px", marginRight: 5 }}/>{gradeDe(lui).titre} · {nombre(lui)} DRIX</>}</span></span></div>
      {resultat ? <p><b>{RESULTATS[resultat][0]}</b> {RESULTATS[resultat][1]}</p> : pct != null && <p className="pf-leg">D'après vos DRIX, tu as {pct} % de chances de gagner, et {r.pseudo} {100 - pct} %.</p>}
      <p>{faceEcrite(face, joueur, r)}</p>
      {face.vues.length > 0 && (
        <ul className="pf-leg pr-regles">{face.vues.slice(0, 5).map((v) => <li key={v.id}>{dateCourte(v.date)} : {v.gagne ? "gagné" : "perdu"} {nombre(v.moi)} à {nombre(v.lui)}, {formatEcrit(v.duel.mode, v.duel.manches || 1)}{v.duel.type === "rivalite" ? ", rivalité" : ""}</li>)}</ul>
      )}
      <div className="pr-deux">
        {!resultat && <button type="button" className="rf-bouton petit" onClick={() => setPage(pageDuel(r.id, true))}>Défier mon rival</button>}
        <button type="button" className="rf-bouton contour petit" onClick={() => setPage(pageJoueur(r.id))}>Voir sa fiche</button>
      </div>
    </div>
  );
};

// `duels` : mes matchs qu'on vient de relire. Sans eux, on ne sait pas si la rivalité est déjà jouée.
export const Rivalite = ({ page, joueur, monDrix, duels, setPage }) => {
  const semaine = cleSemaine(), [cache, setCache] = useState(() => { try { return localStorage.getItem(PLUS_DEMANDER) === "1"; } catch { return false; } });
  const lecture = useLecture(cleDe(joueur, joueur.id, `rivalite-${semaine}`), () => lireRivaux(joueur, semaine), !!joueur.asso_slug);
  const [, battre] = useState(0), [permission, setPermission] = useState(notifications), rivaux = lecture.valeur || [];
  useEffect(() => { const t = setInterval(() => battre((n) => n + 1), 60000); return () => clearInterval(t); }, []);   // le compte à rebours
  const premier = rivaux[0];
  useEffect(() => { if (premier && permission === "granted") prevenir(premier, semaine); }, [premier, permission, semaine]);

  if (!joueur.asso_slug) return cache ? null : (
    <Bandeau page={page} titre="Rivalité de la semaine" texte="Pour les membres d'une association">
      <p>Choisis ton association : chaque lundi, un de ses membres devient ton rival, avec 50 DRIX à gagner et rien à perdre.</p>
      <div className="pr-deux"><button type="button" className="rf-bouton petit" onClick={() => setPage("reglages")}>Choisir une association</button>
        <button type="button" className="rf-bouton contour petit" onClick={() => { try { localStorage.setItem(PLUS_DEMANDER, "1"); } catch { /* revient à la prochaine visite */ } setCache(true); }}>Ne plus demander</button></div>
    </Bandeau>
  );
  if (lecture.etat === "charge") return <div className="pf-carte pr-violet pf-leg" role="status">Rivalité de la semaine…</div>;
  if (lecture.etat === "erreur") return <div className="pf-carte pr-violet pf-entre"><span className="pf-leg">Rivalité de la semaine indisponible.</span><button type="button" className="pf-lien" onClick={lecture.relire}>Réessayer</button></div>;
  if (!rivaux.length) return <div className="pf-carte pr-violet pf-leg">Pas de rivalité cette semaine : il faut au moins deux joueurs dans ton association.</div>;
  const resultats = rivaux.map((r) => rivaliteJouee(duels, joueur.id, r.id)), noms = rivaux.map((r) => r.pseudo).join(" et ");
  return (
    <Bandeau page={page} titre={resultats.every(Boolean) ? "Rivalité jouée" : "Rivalité de la semaine"} texte={resultats.every(Boolean) ? `${rivaux.length === 1 ? `${RESULTATS[resultats[0]][0]} contre` : "Contre"} ${noms}` : `Contre ${noms} · encore ${resteSemaine()}`}>
      <p className="pf-leg">Semaine {semaineEcrite()}</p>
      {rivaux.map((r, i) => <Rival key={r.id} r={r} joueur={joueur} monDrix={monDrix} duels={duels} resultat={resultats[i]} setPage={setPage}/>)}
      <div><h3 className="pf-h3" style={{ marginBottom: 6 }}>Les règles</h3>
        <ul className="pf-leg pr-regles"><li>Les rivaux sont tirés au sort chaque lundi entre les membres de ton association.</li><li>Joue avant dimanche minuit.</li><li>Victoire : +50 DRIX, quels que soient le jeu et le nombre de manches. Défaite : aucun DRIX perdu.</li>{rivaux.length > 1 && <li>Vous êtes un nombre impair : cette semaine, tu as deux rivaux.</li>}</ul></div>
      {permission === "default" && <button type="button" className="pf-lien" onClick={() => Notification.requestPermission().then(setPermission)}>Me prévenir quand mon rival change</button>}
    </Bandeau>
  );
};
