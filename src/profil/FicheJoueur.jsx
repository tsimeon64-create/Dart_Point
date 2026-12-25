// ── FICHE D'UN AUTRE JOUEUR : « quel est son niveau, comment joue-t-il, comment le défier ? » ──
import { useMemo, useState } from "react";
import { ArrowLeft, Bot, Check, Clock, Globe, MessageCircle, Swords, UserPlus, UserRoundCheck, X } from "lucide-react";
import { dbAmis, sbJ } from "../AppJoueurs";
import { demanderConnexion } from "../refonte/destination";
import { Attente, DerniersResultats, Identite, Indicateurs, Onglets, Panne, Perime, Vide, useEnvoi } from "./Composants";
import { FaceAFace, Synthese } from "./Analyse";
import { PanneauBadges } from "./Badges";
import { PanneauHistorique } from "./Historique";
import { InfosJoueur } from "./Infos";
import { SectionsStats } from "./Stats";
import { FenetreDefi, MatchOuvert } from "./FenetreDefi";
import { cleDe, estRelu, lireBadges, lireBase, lireCarto, lireDuelsCommuns, lireMonDrix, lireRang, lireRelation, lireVariations, preparer, useLecture } from "./donnees.js";
import { defisEnCours, faceAFace, texteEcart, variationsParDuel } from "./statsJoueur.js";
import { useEtatEcran } from "./memoire.js";
import { pageJoueur } from "./liens.js";

const estAmi = (r) => /^accept/.test(r?.statut || "");

// Amitié : demander, répondre à sa demande, ou voir où on en est.
const Amitie = ({ moi, joueur, relation, onVisiteur }) => {
  const [enCours, envoyer] = useEnvoi(), r = relation.valeur;
  const demander = () => (moi ? envoyer(async () => {
    try {
      const deja = await lireRelation(moi.id, joueur.id);   // la demande a pu partir d'ailleurs : pas de doublon
      if (deja) relation.poser(deja);
      else {
        const n = await sbJ("amis", { method: "POST", body: JSON.stringify({ joueur_id: moi.id, ami_id: joueur.id, joueur_pseudo: moi.pseudo, ami_pseudo: joueur.pseudo, statut: "en_attente", date: Date.now() }) });
        relation.poser((Array.isArray(n) ? n[0] : n) || { joueur_id: moi.id, ami_id: joueur.id, statut: "en_attente" });
        window.dpToast?.(`Demande envoyée à ${joueur.pseudo}`, "success");
      }
    } catch { window.dpToast?.("La demande n'a pas pu être envoyée. Réessaie.", "error"); }
  }) : onVisiteur());
  if (moi && relation.etat === "charge") return <button type="button" disabled><UserPlus size={18} aria-hidden="true" className="pf-icone"/>Amis…</button>;
  if (moi && relation.etat === "erreur") return <button type="button" onClick={relation.relire}><UserPlus size={18} aria-hidden="true" className="pf-icone"/>Amis : réessayer</button>;
  if (estAmi(r)) return <button type="button" disabled style={{ opacity: 1 }}><UserRoundCheck size={18} aria-hidden="true" className="pf-icone"/>Vous êtes amis</button>;
  if (r) return <button type="button" disabled style={{ opacity: 1 }}><Clock size={18} aria-hidden="true" className="pf-icone"/>{String(r.joueur_id) === String(moi.id) ? "Demande envoyée" : "Demande reçue"}</button>;
  return <button type="button" disabled={enCours} onClick={demander}><UserPlus size={18} aria-hidden="true" className="pf-icone"/>Ajouter en ami</button>;
};
const DemandeRecue = ({ moi, joueur, relation }) => {
  const [enCours, envoyer] = useEnvoi(), r = relation.valeur;
  if (!r || estAmi(r) || String(r.joueur_id) === String(moi.id)) return null;
  const repondre = (oui) => envoyer(async () => {
    try { await (oui ? dbAmis.accepterAmi(r.id) : dbAmis.refuserAmi(r.id)); relation.poser(oui ? { ...r, statut: "accepte" } : null); window.dpToast?.(oui ? `${joueur.pseudo} ajouté à tes amis` : "Demande refusée", oui ? "success" : "info"); }
    catch { window.dpToast?.("Ta réponse n'a pas pu être enregistrée. Réessaie.", "error"); }
  });
  return (
    <div className="pf-carte"><p style={{ fontWeight: 700 }}>{joueur.pseudo} t'a demandé en ami</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
        <button type="button" className="rf-bouton contour petit" disabled={enCours} onClick={() => repondre(true)}><Check size={18} aria-hidden="true"/>Accepter</button><button type="button" className="rf-bouton contour petit" disabled={enCours} onClick={() => repondre(false)}><X size={18} aria-hidden="true"/>Refuser</button></div>
    </div>
  );
};

export const FicheJoueur = ({ id, moi, bars, associations, setPage, onRetour, ouvrirBar, ouvrirAsso }) => {
  const page = pageJoueur(id), cle = (quoi) => cleDe(moi, id, quoi), membre = !!moi;
  const [onglet, setOnglet] = useEtatEcran(page, "onglet", "analyse"), [defi, setDefi] = useState(false);
  const base = useLecture(cle("base"), () => lireBase(id)), b = base.valeur?.joueur && !base.valeur.joueur.anonymise ? base.valeur : null;
  const prep = useMemo(() => (b ? preparer(b) : null), [b]);
  const carto = useLecture(cle("carto"), () => lireCarto(id), !!b), rang = useLecture(cle("rang"), () => lireRang(id), !!b);
  const relation = useLecture(cle("relation"), () => lireRelation(moi.id, id), membre && !!b), communs = useLecture(cle("communs"), () => lireDuelsCommuns(moi.id, id), membre && !!b);
  const frais = useLecture(cleDe(moi, moi?.id, "drix"), () => lireMonDrix(moi.id), membre && !!b);
  const badges = useLecture(cle("badges"), () => lireBadges(b), !!b && estRelu(base) && onglet === "badges", b);
  const mienne = useLecture(cleDe(moi, moi?.id, "base"), () => lireBase(moi.id), membre && !!b && onglet === "stats");
  const mesStats = useMemo(() => (mienne.valeur?.joueur ? preparer(mienne.valeur).stats : null), [mienne.valeur]);
  const face = useMemo(() => (membre && communs.valeur ? faceAFace(communs.valeur, moi.id, id) : null), [membre, communs.valeur, moi?.id, id]);
  const mesVariations = useLecture(cleDe(moi, moi?.id, "variations"), () => lireVariations(moi.id), membre && !!face?.matchs && onglet === "analyse");
  const variations = useMemo(() => (mesVariations.valeur ? variationsParDuel(mesVariations.valeur) : null), [mesVariations.valeur]);

  const retour = <div className="pf-barre"><button type="button" className="pf-lien neutre" onClick={onRetour}><ArrowLeft size={22} aria-hidden="true"/>Retour</button></div>;
  const seul = (contenu) => <div className="rf pf" style={{ maxWidth: 640 }}>{retour}{contenu}</div>;
  if (base.etat === "charge") return seul(<Attente hauteurs={[170, 88, 104, 56, 220]} texte="Chargement de la fiche…"/>);
  if (base.etat === "erreur") return seul(<Panne texte="Impossible de charger cette fiche." onReessayer={base.relire}/>);
  if (!b) return seul(<Vide titre={base.valeur?.joueur ? "Ce compte a été supprimé" : "Joueur introuvable"} texte={base.valeur?.joueur ? "Ses matchs restent dans l'historique de ses adversaires, sans son nom." : "Ce lien ne mène à aucun joueur. Il est peut-être incomplet."}><button type="button" className="rf-bouton contour" onClick={() => setPage("joueurs")}>Voir les joueurs</button></Vide>);

  const j = b.joueur, s = prep.stats, monDrix = frais.valeur ?? moi?.drix ?? null, ecart = membre ? texteEcart(j.drix, monDrix) : null;
  // Seulement une liste qu'on vient de relire : un match tout juste terminé y serait encore « ouvert ».
  const ouverts = membre && communs.frais ? defisEnCours(communs.valeur, moi.id, id) : [];
  // Un visiteur se connecte d'abord, puis revient ICI. Rien n'est lancé à sa place.
  const connexion = () => demanderConnexion(page), agir = (f) => (membre ? f() : connexion()), defier = () => agir(() => setDefi(true));
  const asso = associations.find((a) => a.slug === j.asso_slug), bar = bars.find((x) => x.slug === j.bar_slug);
  return (
    <div className="rf pf deux">
      {retour}
      <div className="pf-col pf-gauche">
        <Identite joueur={j} carto={carto.valeur} club={asso?.nom} rang={rang.etat === "charge" ? undefined : rang.valeur || null} matchs={s.matchs}>
          {ecart && <p className="pf-ecart"><Swords size={18} aria-hidden="true"/>{ecart}</p>}
        </Identite>
        <Perime lecture={base}/>
        <Indicateurs s={s}/>
        <div className="pf-actions">
          <button type="button" className="rf-bouton" onClick={defier}><Swords size={20} aria-hidden="true"/>Défier</button>
          <button type="button" className="rf-bouton contour" style={{ padding: "0 10px" }} onClick={() => agir(() => setPage(`messages-${id}|${encodeURIComponent(j.pseudo)}`))}><MessageCircle size={20} aria-hidden="true"/>Message</button>
          <div className="pf-petites">
            <button type="button" onClick={() => agir(() => setPage(`scoreur-bot-${id}`))}><Bot size={18} aria-hidden="true" className="pf-icone"/>Affronter son bot</button>
            <button type="button" onClick={() => agir(() => setPage(`scoreur-online-new-${id}`))}><Globe size={18} aria-hidden="true" className="pf-icone"/>Jouer en ligne</button>
            <Amitie moi={moi} joueur={j} relation={relation} onVisiteur={connexion}/>
          </div>
        </div>
        {!membre && <p className="pf-mini">Connecte-toi pour défier {j.pseudo} ou lui écrire. Tu reviendras sur cette fiche.</p>}
        {membre && <DemandeRecue moi={moi} joueur={j} relation={relation}/>}
        {ouverts.slice(0, 3).map((d) => <MatchOuvert key={d.id} duel={d} setPage={setPage} onFini={communs.relire}/>)}
        <DerniersResultats s={s}/>
      </div>
      <div className="pf-col pf-droite">
        <Onglets nom={`Fiche de ${j.pseudo}`} panneau="son-panneau" actif={onglet} onChange={setOnglet} liste={[{ cle: "analyse", nom: "Analyse" }, { cle: "stats", nom: "Statistiques" }, { cle: "historique", nom: "Historique" }, { cle: "badges", nom: "Badges" }]}/>
        <div id="son-panneau" role="tabpanel" aria-labelledby={`son-panneau-${onglet}`} className="pf-col">
          {onglet === "analyse" && (<><Synthese page={page} joueur={j} s={s} analyse={prep.analyse} compteurs={b.compteurs}/>{membre && <FaceAFace page={page} moi={moi} joueur={j} lecture={communs} face={face} variations={variations} onDefier={defier} setPage={setPage}/>}</>)}
          {onglet === "stats" && (<>
            {!s.matchs && (s.resetAt > 0 ? <Vide titre="Aucun match depuis sa remise à zéro" texte={`Les chiffres de ${j.pseudo} repartiront à son prochain match.`}/> : <Vide titre="Pas encore de match" texte={`Les chiffres de ${j.pseudo} arriveront après son premier match.`}/>)}
            <SectionsStats page={page} moi={moi} joueur={j} base={b} s={s} setPage={setPage} comparer={mesStats}/>
          </>)}
          {onglet === "historique" && <PanneauHistorique page={page} moi={moi} joueur={j} historique={prep.historiquePublic} setPage={setPage} vide={<Vide titre={s.resetAt > 0 ? "Aucun match depuis sa remise à zéro" : "Pas encore de match"} texte={s.resetAt > 0 ? `Propose un duel à ${j.pseudo}.` : `Propose à ${j.pseudo} son premier duel.`}><button type="button" className="rf-bouton contour" onClick={defier}><Swords size={18} aria-hidden="true"/>Défier {j.pseudo}</button></Vide>}/>}
          {onglet === "badges" && <PanneauBadges joueur={j} lecture={badges} base={base}/>}
        </div>
      </div>
      <div className="pf-col pf-suite-gauche"><InfosJoueur joueur={j} carto={carto.valeur} bar={bar} asso={asso} ouvrirBar={ouvrirBar} ouvrirAsso={ouvrirAsso}/></div>
      {defi && membre && <FenetreDefi moi={moi} monDrix={monDrix ?? 1000} joueur={j} setPage={setPage} onFermer={() => setDefi(false)}/>}
    </div>
  );
};
