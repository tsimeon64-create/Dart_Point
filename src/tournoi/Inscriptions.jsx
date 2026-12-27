// ── LES INSCRIPTIONS (maquette 02) ────────────────────────────────────────────
import { useEffect, useState } from "react";
import { Bell, BellRing } from "lucide-react";
import { Fenetre } from "../profil/Composants";
import { alerter, confirmer } from "../uiConfirm.jsx";
import { dbTP } from "./base.js";
import { compterInscrits, direEquipes, estIncomplete, personnesDe, pluriel } from "./comptes.js";
import { chezMoi } from "./donnees.js";
import { FormEquipe } from "./FormEquipe";
import { inscrire, modifierEquipe, retirer } from "./inscription.js";
import { Inviter } from "./Inviter";
import { Action, Avatar, Choix, Ecran, Panneau, Rangee } from "./Pieces";
import { avecDelai } from "./saisie.js";

// Arrivé par le QR code : le formulaire s'ouvre tout seul, une seule fois par tournoi.
const ouvertsSeuls = new Set();
const alertesPossibles = () => { try { return "Notification" in window; } catch { return false; } };

export const Inscriptions = ({ c }) => {
  const { tournoi, joueurs, doublette, estOrga, moi, maLigne, sous, ouvrir, fermer, relire, amis, photos } = c;
  const [fenetre, setFenetre] = useState(null), [cible, setCible] = useState(null), [permis, setPermis] = useState(() => alertesPossibles() && Notification.permission === "granted");
  const n = compterInscrits(joueurs, tournoi.format), peutEntrer = !maLigne && !estOrga;
  useEffect(() => {
    if (!peutEntrer || ouvertsSeuls.has(tournoi.id)) return undefined;
    ouvertsSeuls.add(tournoi.id); const t = setTimeout(() => setFenetre("moi"), 0); return () => clearTimeout(t);
  }, [peutEntrer, tournoi.id]);
  const demanderAlertes = () => { try { Notification.requestPermission().then((p) => setPermis(p === "granted")); } catch { /* téléphone sans notification */ } };
  const envoyer = async (equipe, plus) => { const r = await inscrire(dbTP, { tournoiId: tournoi.id, equipe, doublette, ...plus }); return r; };
  const entre = (r) => {
    chezMoi.ecrire(`dp_tp_joined_${tournoi.id}`, "1"); if (r.joueur?.id) chezMoi.ecrire(`dp_tp_myrow_${tournoi.id}`, String(r.joueur.id));
    c.deverrouiller(); if (alertesPossibles() && Notification.permission === "default") demanderAlertes();
    setFenetre(null); c.annoncer("C'est bon, tu es inscrit."); relire();
  };
  const retirerEquipe = async (j, question) => {
    if (!(await confirmer(question, { ok: "Retirer", annuler: "Garder", danger: true }))) return;
    try { const r = await avecDelai(retirer(dbTP, { tournoiId: tournoi.id, id: j.id })); if (r.etat === "ferme") await alerter("Le tournoi vient d'être lancé.\nOn ne peut plus retirer personne."); setFenetre(null); }
    catch { await alerter("L'inscription n'a pas été retirée\nPas de réponse du serveur. Réessaie dans un instant."); }
    relire();
  };
  const choisirPlace = async (place) => {
    if (place === "joue") { if (!maLigne) setFenetre("moi"); else setFenetre(null); return; }
    if (!maLigne) { setFenetre(null); return; }
    await retirerEquipe(maLigne, `Ne plus participer ?\n« ${maLigne.nom} » sera retiré de la liste. Tu restes l'organisateur.`);
  };
  const lancer = async () => {
    if (n.incompletes.length && !(await confirmer(`${pluriel(n.incompletes.length, "équipe incomplète", "équipes incomplètes")} : ${n.incompletes.map((j) => j.nom).join(", ")}.\nTu peux la compléter dans « Équipes inscrites », ou continuer comme ça.`, { titre: "Il manque du monde", ok: "Continuer", annuler: "Revenir" }))) return;
    c.regler("poules");
  };
  const mot = doublette ? "équipe" : "joueur";

  const fenetres = (<>
    {fenetre === "inviter" && <Inviter c={c} onFermer={() => setFenetre(null)}/>}
    {fenetre === "place" && <Fenetre titre="Ta place dans le tournoi" onFermer={() => setFenetre(null)} classe="tn">
      <p className="tn-sous">Organiser et jouer sont deux choses différentes : tu n'es compté parmi les joueurs que si tu participes.</p>
      <Choix un nom="Ta place" actif={maLigne ? "joue" : "organise"} onChange={choisirPlace} liste={[["organise", "J'organise uniquement", "Tu lances les matchs et tu entres les scores."], ["joue", "Je participe", maLigne ? `Avec « ${maLigne.nom} ».` : doublette ? "On te demandera ton partenaire." : "Tu es ajouté à la liste des joueurs."]]}/></Fenetre>}
    {fenetre === "moi" && <FormEquipe titre={estOrga ? "Je participe" : "M'inscrire au tournoi"} intro={doublette ? "Tournoi en doublette : inscris ton équipe de deux." : moi ? null : "Écris le nom que les autres verront."} bouton="Valider l'inscription" doublette={doublette} moi={moi} joueurs={joueurs} amis={amis} avecPhoto onEnvoyer={envoyer} onFini={entre} onFermer={() => setFenetre(null)}/>}
    {fenetre === "ajouter" && <FormEquipe titre={doublette ? "Ajouter une équipe" : "Ajouter un joueur"} intro={amis.length ? "Un ami, ou quelqu'un sans compte." : "Pas besoin de compte."} bouton="Ajouter" doublette={doublette} joueurs={joueurs} amis={amis} onEnvoyer={envoyer} onFini={(r) => { c.annoncer(`${r.joueur?.nom || "L'équipe"} : inscription enregistrée.`); setFenetre(null); relire(); }} onFermer={() => setFenetre(null)}/>}
    {fenetre === "modifier" && cible && <FormEquipe titre={cible.nom} bouton="Enregistrer" doublette={doublette} sauf={cible.id} joueurs={joueurs} amis={amis}
      depart={{ nom: doublette ? cible.nom : "", compte: cible.joueur_id, membres: doublette ? [0, 1].map((i) => { const p = personnesDe(cible, true)[i]; return p || { nom: "", id: null }; }) : [{ nom: cible.nom, id: cible.joueur_id }] }}
      onEnvoyer={(equipe) => modifierEquipe(dbTP, { tournoiId: tournoi.id, id: cible.id, equipe, doublette })} onFini={() => { setFenetre(null); relire(); }} onFermer={() => setFenetre(null)}
      onRetirer={() => retirerEquipe(cible, `Retirer « ${cible.nom} » ?\n${doublette ? "Cette équipe" : "Ce joueur"} pourra se réinscrire tant que le tournoi n'est pas lancé.`)}/>}
  </>);

  if (sous === "equipes") return (
    <Ecran titre={doublette ? "Équipes inscrites" : "Joueurs inscrits"} ou={tournoi.nom} onRetour={fermer} focus bas={estOrga ? <Action onClick={() => setFenetre("ajouter")}>{doublette ? "Ajouter une équipe" : "Ajouter un joueur"}</Action> : null}>
      <p className="tn-note">{doublette ? `${pluriel(n.completes, "équipe complète", "équipes complètes")} · ${pluriel(n.incompletes.length, "incomplète")}` : pluriel(n.equipes, "joueur")}{estOrga && n.equipes > 0 && " · Touche une ligne pour la modifier ou la retirer."}</p>
      {joueurs.length ? <ul className="tn-liste large">{joueurs.map((j) => (
        <li key={j.id}><Rangee cible={`e-${j.id}`} moi={maLigne?.id === j.id} marque={<Avatar nom={j.nom} photo={photos[j.id]} taille={44}/>} titre={j.nom}
          sous={<>{doublette ? personnesDe(j, true).map((p) => p.nom).join(" et ") : j.joueur_id ? "Compte Dart Point" : "Sans compte"}{estIncomplete(j, doublette) && <b className="tn-etat attend" style={{ display: "block" }}>Il manque un joueur</b>}</>}
          action={estOrga ? "Modifier" : maLigne?.id === j.id ? "Toi" : null} onClick={() => { if (estOrga) { setCible(j); setFenetre("modifier"); } else c.voirEquipe(j.id); }}/></li>))}</ul>
        : <div className="tn-carte"><p>Personne n'est encore inscrit.</p></div>}
      {fenetres}
    </Ecran>
  );

  const manque = joueurs.length < 2;
  return (
    <Ecran titre="Inscriptions" onRetour={c.onRetour} outils={c.outils} bas={estOrga ? <Action inactive={manque} onClick={lancer}>Configurer les poules</Action> : peutEntrer ? <Action onClick={() => setFenetre("moi")}>M'inscrire</Action> : null}>
      <Panneau sur={[tournoi.nom]} titre={n.equipes ? direEquipes(n.equipes, doublette) : "Aucun inscrit"} texte={[doublette && n.personnes > 0 && pluriel(n.personnes, "joueur"), tournoi.mode || "501", doublette ? null : "En simple"].filter(Boolean).join(" · ")} image={doublette ? "tp-doublette" : "tp-simple"}/>
      {c.bandeau}
      {maLigne && !estOrga && <div className="tn-carte laiton"><span className="tn-corps"><b className="tn-titre">Tu es inscrit{doublette ? ` : ${maLigne.nom}` : ""}</b><span className="tn-sous">En attente du lancement par {tournoi.createur_pseudo}.{estIncomplete(maLigne, doublette) && " Il manque ton partenaire : dis-le à l'organisateur."}</span></span>
        {alertesPossibles() && (permis ? <span className="tn-etat"><BellRing size={18} aria-hidden="true"/>Ton téléphone sonnera quand un match du tableau final t'attendra.</span> : Notification.permission === "denied" ? null : <button type="button" className="tn-bouton contour" onClick={demanderAlertes}><Bell size={18} aria-hidden="true"/>Me prévenir pour le tableau final</button>)}</div>}
      <div className="tn-liste large">
        <Rangee cible="inviter" image="tp-scan" titre={estOrga ? "Inviter des joueurs" : "Partager le tournoi"} sous="QR du tournoi, code ou lien" action="Ouvrir" onClick={() => setFenetre("inviter")}/>
        {estOrga ? <Rangee cible="place" image="tp-simple" titre={tournoi.createur_pseudo || "Organisateur"} sous={maLigne ? `Organise et joue${doublette ? ` avec « ${maLigne.nom} »` : ""}` : "Organisateur uniquement"} action="Modifier" onClick={() => setFenetre("place")}/>
          : <Rangee image="tp-simple" titre={tournoi.createur_pseudo || "Organisateur"} sous="Organise le tournoi"/>}
        <Rangee cible="equipes" image={doublette ? "tp-doublette" : "tp-simple"} titre={doublette ? "Équipes inscrites" : "Joueurs inscrits"} sous={!n.equipes ? "Personne pour l'instant" : doublette ? `${pluriel(n.completes, "complète")} · ${pluriel(n.incompletes.length, "incomplète")}` : pluriel(n.equipes, "joueur")} action="Voir" onClick={() => ouvrir("equipes")}/>
        {estOrga && <Rangee cible="ajouter" image="tp-tirage" titre={doublette ? "Ajouter une équipe" : "Ajouter un joueur"} sous="Avec ou sans compte" action="Ajouter" onClick={() => setFenetre("ajouter")}/>}
      </div>
      <p className="tn-note">{manque ? `Il faut au moins 2 ${mot}s pour lancer.${n.equipes === 1 ? ` Il en manque ${doublette ? "une" : "un"}.` : ""}` : n.incompletes.length ? `À compléter : ${n.incompletes.map((j) => j.nom).join(", ")}.` : doublette ? "Toutes les équipes sont complètes." : `${pluriel(n.equipes, "joueur prêt", "joueurs prêts")}.`}</p>
      {fenetres}
    </Ecran>
  );
};
