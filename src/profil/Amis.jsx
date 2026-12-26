// ── MES AMIS : DEMANDES, RECHERCHE, TRI ET LISTE ───────────────────────────────
import { useEffect, useMemo, useState } from "react";
import { Check, Search, Star, X } from "lucide-react";
import { dbAmis, sbJ } from "../AppJoueurs";
import { Blason } from "../classement/Blason";
import { gradeDe } from "../classement/grades.js";
import { Attente, AvatarRang, Panne, Perime, Vide, VoirPlus } from "./Composants";
import { cleDe, useLecture } from "./donnees.js";
import { compte, nombre } from "./formats.js";
import { useEtatEcran } from "./memoire.js";
import { pageJoueur } from "./liens.js";

const PAR_PAGE = 30;
export const TRIS = { nom: "Nom", drix: "DRIX", matchs: "Matchs joués ensemble", victoires: "Mes victoires contre eux", defaites: "Mes défaites contre eux" };

const lireAmis = async (id) => {
  const [amis, demandes, envoyees] = await Promise.all([dbAmis.getAmis(id), dbAmis.getDemandesRecues(id), sbJ(`amis?joueur_id=eq.${id}&statut=eq.en_attente&select=*`).catch(() => [])]);
  const ids = [...new Set([...(amis || []).map((a) => (String(a.joueur_id) === String(id) ? a.ami_id : a.joueur_id)), ...(demandes || []).map((d) => d.joueur_id)])];
  const profils = {};
  for (let i = 0; i < ids.length; i += 100) (await sbJ(`joueurs?id=in.(${ids.slice(i, i + 100).join(",")})&select=id,pseudo,photo,drix`) || []).forEach((p) => { profils[p.id] = p; });
  return { amis: amis || [], demandes: demandes || [], envoyees: envoyees || [], profils };
};
export const useAmis = (joueur, actif = true) => useLecture(cleDe(joueur, joueur.id, "amis"), () => lireAmis(joueur.id), actif);

// La liste d'amis, ses favoris et son tri : les mêmes ici et dans « Nouveau duel » (src/duel/NouveauDuel.jsx).
// `rivaux` = bilansContre(…) ; un favori passe toujours devant.
export const useListeAmis = (page, joueur, valeur, rivaux) => {
  const [tri, setTri] = useEtatEcran(page, "amis-tri", "drix");
  const [favoris, setFavoris] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem(`dp_favamis_${joueur.id}`) || "[]").map(String)); } catch { return new Set(); } });
  const liste = useMemo(() => {
    const { amis = [], profils = {} } = valeur || {}, contre = new Map((rivaux || []).map((r) => [String(r.id), r]));
    const l = amis.map((a) => {
      const moiDemandeur = String(a.joueur_id) === String(joueur.id), id = moiDemandeur ? a.ami_id : a.joueur_id, p = profils[id] || {};
      return { cle: a.id, id, pseudo: p.pseudo || (moiDemandeur ? a.ami_pseudo : a.joueur_pseudo) || "Joueur", photo: p.photo || null, drix: p.drix ?? 1000, c: contre.get(String(id)) || { matchs: 0, victoires: 0, defaites: 0 }, fav: favoris.has(String(id)) };
    });
    const parDrix = (a, b) => b.drix - a.drix || a.pseudo.localeCompare(b.pseudo, "fr");
    const cmp = tri === "nom" ? (a, b) => a.pseudo.localeCompare(b.pseudo, "fr", { sensitivity: "base" }) : tri === "drix" ? parDrix : (a, b) => b.c[tri] - a.c[tri] || parDrix(a, b);
    return l.sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || cmp(a, b));
  }, [valeur, rivaux, favoris, tri, joueur.id]);
  const favori = (id) => setFavoris((avant) => {
    const s = new Set(avant), k = String(id);
    if (!s.delete(k)) s.add(k);
    try { localStorage.setItem(`dp_favamis_${joueur.id}`, JSON.stringify([...s])); } catch { /* stockage plein */ }
    return s;
  });
  const rival = liste.reduce((r, a) => (a.c.matchs >= 3 && a.c.matchs > (r?.c.matchs || 0) ? a : r), null);
  return { liste, tri, setTri, favori, rival };
};
export const Etoile = ({ ami, favori }) => (
  <button type="button" className="rf-icone" aria-pressed={ami.fav} aria-label={`${ami.fav ? "Retirer" : "Mettre"} ${ami.pseudo} ${ami.fav ? "des" : "en"} favoris`} onClick={() => favori(ami.id)}><Star size={22} aria-hidden="true" style={{ color: ami.fav ? "var(--rf-dore)" : "var(--rf-second)" }} fill={ami.fav ? "currentColor" : "none"}/></button>
);

const Ligne = ({ p, etiquette, texte, droite, setPage, children }) => (
  <li className="rf-carte pf-joueur">
    <button type="button" onClick={() => setPage(pageJoueur(p.id))}>
      <AvatarRang joueur={p}/>
      <span className="pf-joueur-corps"><b>{p.pseudo}{etiquette && <> <span className="pf-etiquette">{etiquette}</span></>}</b><span className="pf-mini">{texte}</span></span>
      {droite}
    </button>
    {children}
  </li>
);

export const PanneauAmis = ({ page, joueur, lecture, rivaux, setPage }) => {
  const [q, setQ] = useEtatEcran(page, "amis-q", ""), [n, setN] = useEtatEcran(page, "amis-n", PAR_PAGE);
  const { liste, tri, setTri, favori, rival } = useListeAmis(page, joueur, lecture.valeur, rivaux);
  const [autres, setAutres] = useState(null);   // null = rien cherché ; sinon { q, liste | erreur }
  const [occupe, setOccupe] = useState(null);
  const cherche = q.trim();

  // Recherche parmi tous les joueurs, 350 ms après la dernière lettre. Une réponse en retard est jetée.
  useEffect(() => {
    if (cherche.length < 2) return undefined;
    let vivant = true;
    const t = setTimeout(() => {
      sbJ(`joueurs?pseudo=ilike.*${encodeURIComponent(cherche)}*&select=id,pseudo,drix,photo&limit=10`)
        .then((r) => { if (vivant) setAutres({ q: cherche, liste: Array.isArray(r) ? r : [] }); }).catch(() => { if (vivant) setAutres({ q: cherche, erreur: true }); });
    }, 350);
    return () => { vivant = false; clearTimeout(t); };
  }, [cherche]);

  if (lecture.etat === "charge") return <Attente hauteurs={[50, 72, 72, 72, 72]} texte="Chargement de tes amis…"/>;
  if (lecture.etat === "erreur") return <Panne texte="Impossible de charger tes amis." onReessayer={lecture.relire}/>;
  const { demandes, envoyees, profils } = lecture.valeur;

  const repondre = async (d, oui) => {
    if (occupe) return;
    setOccupe(d.id);
    try {
      await (oui ? dbAmis.accepterAmi(d.id) : dbAmis.refuserAmi(d.id));
      lecture.poser((v) => ({ ...v, demandes: v.demandes.filter((x) => x.id !== d.id), amis: oui ? [...v.amis, { ...d, statut: "accepte" }] : v.amis }));
      window.dpToast?.(oui ? `${d.joueur_pseudo || "Joueur"} ajouté à tes amis` : "Demande refusée", oui ? "success" : "info");
    } catch { window.dpToast?.(oui ? "Impossible d'accepter pour l'instant" : "Impossible de refuser pour l'instant", "error"); }
    setOccupe(null);
  };

  const bas = cherche.toLowerCase(), vus = bas ? liste.filter((a) => a.pseudo.toLowerCase().includes(bas)) : liste;
  const amisIds = new Set(liste.map((a) => String(a.id))), monDrix = joueur.drix ?? 1000;
  const resultat = cherche.length >= 2 && autres?.q === cherche ? autres : null;
  const inconnus = (resultat?.liste || []).filter((p) => String(p.id) !== String(joueur.id) && !amisIds.has(String(p.id)));
  const moyenne = liste.length ? Math.round(liste.reduce((x, a) => x + a.drix, 0) / liste.length) : 0;
  const ecart = (x) => (x === monDrix ? "même DRIX" : x > monDrix ? `${nombre(x - monDrix)} de plus` : `${nombre(monDrix - x)} de moins`);
  return (
    <div className="pf-col">
      <Perime lecture={lecture}/>
      {demandes.length > 0 && (<>
        <h2 className="pf-h2">{compte(demandes.length, "demande reçue", "demandes reçues")}</h2>
        <ul className="pf-col" style={{ margin: 0, padding: 0, listStyle: "none" }}>
          {demandes.map((d) => (
            <li key={d.id} className="pf-carte">
              <button type="button" className="pf-lien neutre" style={{ gap: 12, marginBottom: 8 }} onClick={() => setPage(pageJoueur(d.joueur_id))}><AvatarRang joueur={profils[d.joueur_id] || { pseudo: d.joueur_pseudo }}/>{profils[d.joueur_id]?.pseudo || d.joueur_pseudo}</button>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <button type="button" className="rf-bouton petit" disabled={occupe === d.id} onClick={() => repondre(d, true)}><Check size={18} aria-hidden="true"/>Accepter</button>
                <button type="button" className="rf-bouton contour petit" disabled={occupe === d.id} onClick={() => repondre(d, false)}><X size={18} aria-hidden="true"/>Refuser</button>
              </div>
            </li>
          ))}
        </ul>
      </>)}
      <div className="pf-recherche">
        <Search size={20} aria-hidden="true"/>
        <input className="pf-saisie" type="search" autoComplete="off" value={q} onChange={(e) => { setQ(e.target.value); setN(PAR_PAGE); }} placeholder="Rechercher un joueur" aria-label="Rechercher un joueur"/>
        {q && <button type="button" aria-label="Effacer la recherche" onClick={() => setQ("")}><X size={20} aria-hidden="true"/></button>}
      </div>
      {liste.length > 1 && (
        <label className="pf-entre"><span className="pf-leg">{compte(liste.length, "ami")} · {nombre(moyenne)} DRIX en moyenne</span>
          <select className="pf-saisie" style={{ width: "auto", maxWidth: "100%", flex: "1 1 180px" }} aria-label="Trier mes amis" value={tri} onChange={(e) => setTri(e.target.value)}>{Object.entries(TRIS).map(([k, nom]) => <option key={k} value={k}>Trier : {nom}</option>)}</select>
        </label>
      )}
      {!liste.length && !cherche && <Vide titre="Aucun ami pour l'instant" texte="Cherche un joueur par son pseudo, ouvre sa fiche et touche « Ajouter en ami »."/>}
      {bas && !vus.length && liste.length > 0 && <p className="pf-leg">Aucun ami pour « {cherche} ».</p>}
      <ul className="pf-col" style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {vus.slice(0, n).map((a) => (
          <Ligne key={a.cle} p={a} setPage={setPage} etiquette={a === rival ? "Rival" : null}
            texte={<><Blason drix={a.drix} size={18} style={{ verticalAlign: "-4px", marginRight: 5 }}/>{gradeDe(a.drix).titre}{a.c.matchs > 0 && <> · {compte(a.c.matchs, "match")} : {nombre(a.c.victoires)} V, {nombre(a.c.defaites)} D</>}</>}
            droite={<span className="pf-joueur-drix">{nombre(a.drix)}<span className="rf-cache"> DRIX</span><small>{ecart(a.drix)}</small></span>}>
            <Etoile ami={a} favori={favori}/>
          </Ligne>
        ))}
      </ul>
      <VoirPlus reste={vus.length - n} onClick={() => setN(n + PAR_PAGE)}/>
      {cherche.length >= 2 && (<>
        <h2 className="pf-h2">Autres joueurs</h2>
        {!resultat ? <p className="pf-leg" role="status">Recherche…</p> : resultat.erreur ? <p className="pf-leg" role="alert">La recherche n'a pas abouti. Vérifie ta connexion.</p>
          : !inconnus.length ? <p className="pf-leg">Aucun autre joueur pour « {cherche} ».</p> : (
            <ul className="pf-col" style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {inconnus.map((p) => <Ligne key={p.id} p={p} setPage={setPage} texte={<><Blason drix={p.drix} size={18} style={{ verticalAlign: "-4px", marginRight: 5 }}/>{gradeDe(p.drix).titre}</>} droite={<span className="pf-joueur-drix">{nombre(p.drix ?? 1000)}<small>DRIX</small></span>}/>)}
            </ul>
          )}
      </>)}
      {envoyees.length > 0 && !cherche && <p className="pf-leg">{compte(envoyees.length, "demande envoyée", "demandes envoyées")} sans réponse : {envoyees.map((e) => e.ami_pseudo).filter(Boolean).join(", ")}.</p>}
    </div>
  );
};
