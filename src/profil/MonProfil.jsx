// ── MON PROFIL : « où en suis-je et que travailler maintenant ? » ──────────────
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ChevronRight, Pencil, QrCode, Settings, Trophy } from "lucide-react";
import { Attente, DerniersResultats, Identite, Indicateurs, Onglets, Panne, Perime, Vide } from "./Composants";
import { MonCoach } from "./Analyse";
import { PanneauAmis, useAmis } from "./Amis";
import { PanneauBadges } from "./Badges";
import { PanneauHistorique } from "./Historique";
import { InfosJoueur } from "./Infos";
import { QrProfil } from "./QrProfil";
import { badgesVus, cleDe, compterAmis, crediterBadges, estRelu, fusionnerJoueur, lireBadges, lireBase, lireCarto, lireRang, mesBadges, preparer, useLecture } from "./donnees.js";
import { bilansContre } from "./statsJoueur.js";
import { useEtatEcran } from "./memoire.js";
import { useChangerPhoto } from "./photo";

// Ce que partagent « Mon profil » et les pages Amis, Badges et Historique.
const useMonDossier = (joueur, setJoueur) => {
  const id = joueur.id;
  const base = useLecture(cleDe(joueur, id, "base"), () => lireBase(id));
  const b = base.valeur?.joueur ? base.valeur : null, prep = useMemo(() => (b ? preparer(b) : null), [b]);
  const badges = useLecture(cleDe(joueur, id, "badges"), () => lireBadges(b), !!b && estRelu(base), b);
  // L'appli garde mon profil d'une visite à l'autre : on y remet les valeurs fraîches de la base.
  useEffect(() => { if (base.frais && b) fusionnerJoueur(setJoueur, b.joueur); }, [base.frais, b, setJoueur]);
  // 100 XP par nouveau badge, crédités ici et nulle part ailleurs.
  useEffect(() => { if (badges.frais) crediterBadges(id, badges.valeur.acquis).then((j) => { if (j) fusionnerJoueur(setJoueur, j); }).catch(() => {}); }, [badges.frais, badges.valeur, id, setJoueur]);
  return { base, b, prep, badges };
};
const SansMatch = ({ setPage }) => <Vide titre="Pas encore de match" texte="Tes matchs terminés s'afficheront ici, du plus récent au plus ancien."><button type="button" className="rf-bouton" onClick={() => setPage("jeux")}>Jouer ma première partie</button></Vide>;

export const MonProfil = ({ joueur, setJoueur, bars, associations, setPage, ouvrirBar, ouvrirAsso, demandes = 0, onBadgesVus }) => {
  const page = "mon-profil", id = joueur.id;
  const [onglet, setOnglet] = useEtatEcran(page, "onglet", "jeu"), [qr, setQr] = useState(false);
  const { base, b, prep, badges } = useMonDossier(joueur, setJoueur);
  const carto = useLecture(cleDe(joueur, id, "carto"), () => lireCarto(id)), rang = useLecture(cleDe(joueur, id, "rang"), () => lireRang(id));
  const amis = useAmis(joueur, onglet === "amis"), nbAmis = useLecture(cleDe(joueur, id, "nb-amis"), () => compterAmis(id));
  const contre = useMemo(() => (prep ? bilansContre(prep.historique, id) : []), [prep, id]);
  const photo = useChangerPhoto(joueur, setJoueur);
  const nbBadges = mesBadges(id, badges.valeur?.acquis).length;
  const neufs = (() => { try { const vus = localStorage.getItem(`dp_badges_seen_${id}`); return vus == null ? 0 : Math.max(0, nbBadges - Number(vus)); } catch { return 0; } })();
  // Voir l'onglet Badges remet le compteur de nouveautés à zéro.
  useEffect(() => { if (onglet === "badges" && badges.etat === "ok") { badgesVus(id); onBadgesVus?.(); } }, [onglet, badges.etat, nbBadges, id]); // eslint-disable-line react-hooks/exhaustive-deps

  const asso = associations.find((a) => a.slug === joueur.asso_slug), bar = bars.find((x) => x.slug === joueur.bar_slug);
  const recus = amis.valeur ? amis.valeur.demandes.length : demandes;
  return (
    <div className="rf pf deux">
      <div className="pf-acces">
        <button type="button" onClick={() => setPage("modifier-profil")}><Pencil size={17} aria-hidden="true" className="pf-icone"/>Modifier mon profil</button>
        <button type="button" onClick={() => setQr(true)}><QrCode size={17} aria-hidden="true" className="pf-icone"/>Mon QR code</button>
        <button type="button" onClick={() => setPage("reglages")}><Settings size={17} aria-hidden="true" className="pf-icone"/>Réglages</button>
      </div>
      <div className="pf-col pf-gauche">
        <Identite joueur={joueur} carto={carto.valeur} club={asso?.nom} rang={rang.etat === "charge" ? undefined : rang.valeur || null} matchs={prep?.stats.matchs} progression onPhoto={photo.choisir}/>
        {base.etat === "charge" ? <Attente hauteurs={[88, 56]} texte="Chargement de tes chiffres…"/> : !prep ? <Panne texte="Impossible de charger tes chiffres." onReessayer={base.relire}/> : (<><Perime lecture={base}/><Indicateurs s={prep.stats}/><DerniersResultats s={prep.stats}/></>)}
      </div>
      <div className="pf-col pf-droite">
        <Onglets nom="Mon profil" panneau="mon-panneau" actif={onglet} onChange={setOnglet} liste={[
          { cle: "jeu", nom: "Mon jeu" }, { cle: "historique", nom: "Historique" }, { cle: "badges", nom: "Badges", n: nbBadges || null, neuf: onglet === "badges" ? 0 : neufs },
          { cle: "amis", nom: "Amis", n: amis.valeur ? amis.valeur.amis.length : nbAmis.valeur ?? null, neuf: recus }]}/>
        <div id="mon-panneau" role="tabpanel" aria-labelledby={`mon-panneau-${onglet}`} className="pf-col">
          {onglet === "amis" ? <PanneauAmis page={page} joueur={joueur} lecture={amis} rivaux={contre} setPage={setPage}/>
            : base.etat === "charge" ? <Attente hauteurs={[220]}/> : !prep ? <Panne onReessayer={base.relire}/>
              : onglet === "historique" ? <PanneauHistorique page={page} moi={joueur} joueur={joueur} historique={prep.historique} estMoi setPage={setPage} vide={<SansMatch setPage={setPage}/>}/>
                : onglet === "badges" ? <PanneauBadges joueur={joueur} lecture={badges} base={base} estMoi onJouer={() => setPage("jeux")}/>
                  : <MonCoach page={page} joueur={joueur} s={prep.stats} analyse={prep.analyse} compteurs={b.compteurs} setPage={setPage}/>}
        </div>
      </div>
      <div className="pf-col pf-suite-gauche">
        <InfosJoueur joueur={joueur} carto={carto.valeur} bar={bar} asso={asso} ouvrirBar={ouvrirBar} ouvrirAsso={ouvrirAsso}>
          <button type="button" className="pf-ligne-lien" style={{ borderTop: "1px solid var(--rf-bord)" }} onClick={() => setPage("tournois-potes")}><Trophy size={20} aria-hidden="true"/><span><b>Mes tournois</b></span><ChevronRight size={20} aria-hidden="true"/></button>
        </InfosJoueur>
      </div>
      {qr && <QrProfil joueur={joueur} onFermer={() => setQr(false)}/>}
      {photo.element}
    </div>
  );
};

// ── Pages ouvertes depuis le menu : le même contenu, sans la carte ─────────────
const Page = ({ titre, onRetour, children }) => (
  <div className="rf pf" style={{ maxWidth: 760 }}>
    <div className="pf-barre"><button type="button" className="pf-lien neutre" onClick={onRetour}><ArrowLeft size={22} aria-hidden="true"/>Retour</button></div>
    <h1 className="pf-pseudo">{titre}</h1>
    {children}
  </div>
);
export const PageAmis = ({ joueur, setJoueur, setPage, onRetour }) => {
  const { prep } = useMonDossier(joueur, setJoueur), amis = useAmis(joueur);
  const contre = useMemo(() => (prep ? bilansContre(prep.historique, joueur.id) : []), [prep, joueur.id]);
  return <Page titre="Mes amis" onRetour={onRetour}><PanneauAmis page="profil-amis" joueur={joueur} lecture={amis} rivaux={contre} setPage={setPage}/></Page>;
};
export const PageBadges = ({ joueur, setJoueur, setPage, onRetour }) => {
  const { base, prep, badges } = useMonDossier(joueur, setJoueur);
  useEffect(() => { if (badges.etat === "ok") badgesVus(joueur.id); }, [badges.etat, badges.valeur, joueur.id]);
  return <Page titre="Mes badges" onRetour={onRetour}>{base.etat !== "charge" && !prep ? <Panne onReessayer={base.relire}/> : <><Perime lecture={base}/><PanneauBadges joueur={joueur} lecture={badges} base={base} estMoi onJouer={() => setPage("jeux")}/></>}</Page>;
};
export const PageHistorique = ({ joueur, setJoueur, setPage, onRetour }) => {
  const { base, prep } = useMonDossier(joueur, setJoueur);
  return <Page titre="Mon historique" onRetour={onRetour}>{base.etat === "charge" ? <Attente/> : !prep ? <Panne onReessayer={base.relire}/>
    : <><Perime lecture={base}/><PanneauHistorique page="profil-historique" moi={joueur} joueur={joueur} historique={prep.historique} estMoi setPage={setPage} vide={<SansMatch setPage={setPage}/>}/></>}</Page>;
};
