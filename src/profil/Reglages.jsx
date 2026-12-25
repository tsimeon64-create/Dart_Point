// ── RÉGLAGES : AFFILIATIONS, PRÉFÉRENCES, COMPTE ───────────────────────────────
import { useState } from "react";
import { ArrowLeft, ChevronRight, LogOut, Pencil, QrCode, Search } from "lucide-react";
import { callAuth, dbJ } from "../AppJoueurs";
import { reglerVibrations, vibrationsActives } from "../arcadeEffets";
import { JEU } from "../AppArcade";
import { confirmer } from "../uiConfirm";
import { Deplier, Fenetre, Section, VoirPlus, useEnvoi } from "./Composants";
import { fusionnerJoueur } from "./donnees.js";
import { QrProfil } from "./QrProfil";

const PAR_PAGE = 20;
const Affiliation = ({ titre, aucun, chercher, quitter, actuel, liste, onChoisir }) => {
  const [ouvert, setOuvert] = useState(false), [q, setQ] = useState(""), [n, setN] = useState(PAR_PAGE), [enCours, envoyer] = useEnvoi();
  const b = q.trim().toLowerCase(), vus = liste.filter((x) => !b || `${x.nom} ${x.ville || ""}`.toLowerCase().includes(b));
  const choisir = (slug) => envoyer(async () => { if (await onChoisir(slug)) { setOuvert(false); setQ(""); } });
  return (
    <div style={{ padding: "8px 0" }}>
      <div className="pf-entre"><div style={{ minWidth: 0, flex: "1 1 160px" }}><p className="pf-leg">{titre}</p><p style={{ fontWeight: 800, overflowWrap: "anywhere" }}>{actuel ? actuel.nom : aucun}</p>{actuel?.ville && <p className="pf-mini">{actuel.ville}</p>}</div>
        <button type="button" className="rf-bouton contour petit" aria-expanded={ouvert} aria-label={`${ouvert ? "Fermer" : actuel ? "Changer" : "Choisir"} : ${titre.toLowerCase()}`} onClick={() => setOuvert(!ouvert)}>{ouvert ? "Fermer" : actuel ? "Changer" : "Choisir"}</button></div>
      {ouvert && (
        <div className="pf-col" style={{ marginTop: 10 }}>
          <div className="pf-recherche"><Search size={20} aria-hidden="true"/><input className="pf-saisie" type="search" value={q} aria-label={chercher} placeholder={chercher} onChange={(e) => { setQ(e.target.value); setN(PAR_PAGE); }}/></div>
          <ul className="pf-choix">
            {vus.slice(0, n).map((x) => <li key={x.slug}><button type="button" disabled={enCours} aria-pressed={actuel?.slug === x.slug} onClick={() => choisir(x.slug)}><b style={{ minWidth: 0, overflowWrap: "anywhere" }}>{x.nom}</b><span className="pf-mini">{x.ville}</span></button></li>)}
            {!vus.length && <li className="pf-leg">Aucun résultat pour « {q.trim()} ».</li>}
          </ul>
          <VoirPlus reste={vus.length - n} onClick={() => setN(n + PAR_PAGE)}/>
          {actuel && <button type="button" className="rf-bouton contour danger petit" disabled={enCours} onClick={() => choisir(null)}>{quitter}</button>}
        </div>
      )}
    </div>
  );
};

const lireOui = (cle, non) => { try { return localStorage.getItem(cle) !== non; } catch { return true; } };
const Interrupteur = ({ nom, note, depart, poser }) => {
  const [oui, setOui] = useState(depart);
  return <button type="button" role="switch" aria-checked={oui} className="pf-inter" onClick={() => { poser(!oui); setOui(!oui); }}><span><b>{nom}</b>{note && <span className="pf-mini" style={{ display: "block" }}>{note}</span>}</span><span aria-hidden="true"/></button>;
};
const ecrire = (cle, oui, non) => (v) => { try { if (v && oui === null) localStorage.removeItem(cle); else localStorage.setItem(cle, v ? oui : non); } catch { /* stockage indisponible */ } };

// Suppression du compte : deux confirmations, puis la fonction « deleteAccount » du serveur.
const Suppression = ({ onSupprime }) => {
  const [demande, setDemande] = useState(false), [mot, setMot] = useState(""), [enCours, envoyer] = useEnvoi(), [erreur, setErreur] = useState(null);
  const commencer = async () => { if (await confirmer("Supprimer définitivement ton compte Dart Point ?\n\nTon profil, tes amis et tes messages seront effacés.\nC'est irréversible.", { danger: true, ok: "Continuer", annuler: "Annuler" })) { setMot(""); setErreur(null); setDemande(true); } };
  const pret = mot.trim().toUpperCase() === "SUPPRIMER";
  const supprimer = (e) => { e.preventDefault(); if (pret) envoyer(async () => {
    setErreur(null);
    try {
      const r = await callAuth("deleteAccount", { token: localStorage.getItem("dp_token") });
      if (r?.ok) { window.dpToast?.("Ton compte a été supprimé. À bientôt.", "success"); onSupprime(); return; }
      setErreur(r?.error || "Suppression impossible. Reconnecte-toi puis réessaie.");
    } catch { setErreur("Erreur réseau : ton compte n'a pas été supprimé. Réessaie."); }
  }); };
  return (<>
    <p className="pf-leg" style={{ margin: "4px 0 12px" }}>Supprimer ton compte efface définitivement ton profil (pseudo, e-mail, photo, ville), tes amis et tes messages privés. Ton historique de matchs est conservé de façon anonyme pour ne pas fausser les stats des autres joueurs.</p>
    <button type="button" className="rf-bouton contour danger plein" onClick={commencer}>Supprimer mon compte</button>
    {demande && (
      <Fenetre titre="Dernière confirmation" onFermer={() => { if (!enCours) setDemande(false); }}>
        <form className="pf-champs" onSubmit={supprimer}>
          <div className="pf-champ"><label htmlFor="pf-supprimer">Pour confirmer, écris SUPPRIMER</label><input id="pf-supprimer" className="pf-saisie" autoComplete="off" autoCapitalize="characters" value={mot} onChange={(e) => setMot(e.target.value)}/></div>
          {erreur && <p className="pf-erreur" role="alert">{erreur}</p>}
          <button type="button" className="rf-bouton plein" onClick={() => setDemande(false)} disabled={enCours}>Garder mon compte</button>
          <button type="submit" className="rf-bouton danger plein" disabled={!pret || enCours}>{enCours ? "Suppression…" : "Supprimer définitivement"}</button>
        </form>
      </Fenetre>
    )}
  </>);
};

export const Reglages = ({ joueur, setJoueur, bars, associations, setPage, onRetour, onDeconnexion }) => {
  const [qr, setQr] = useState(false);
  const affilier = (colonne) => async (slug) => {
    try {
      await dbJ.updateJoueur(joueur.id, { [colonne]: slug });
      fusionnerJoueur(setJoueur, { id: joueur.id, [colonne]: slug });
      window.dpToast?.(slug ? "Affiliation enregistrée" : "Affiliation retirée", "success");
      return true;
    } catch { window.dpToast?.("Impossible d'enregistrer pour l'instant. Réessaie.", "error"); return false; }
  };
  return (
    <div className="rf pf" style={{ maxWidth: 640 }}>
      <div className="pf-barre"><button type="button" className="pf-lien neutre" onClick={onRetour}><ArrowLeft size={22} aria-hidden="true"/>Retour</button></div>
      <h1 className="pf-pseudo">Réglages</h1>
      <Section titre="Mes informations">
        <button type="button" className="pf-ligne-lien" onClick={() => setPage("modifier-profil")}><Pencil size={20} aria-hidden="true"/><span><b>Modifier mon profil</b><span className="pf-mini" style={{ display: "block" }}>Pseudo, photo, ville, ligue, date de naissance, cible</span></span><ChevronRight size={20} aria-hidden="true"/></button>
        <button type="button" className="pf-ligne-lien" onClick={() => setQr(true)}><QrCode size={20} aria-hidden="true"/><span><b>Mon QR code</b></span><ChevronRight size={20} aria-hidden="true"/></button>
      </Section>
      <Section titre="Mes affiliations" note="Elles sont visibles sur ta fiche.">
        <Affiliation titre="Mon bar" aucun="Aucun bar" chercher="Rechercher un bar" quitter="Quitter ce bar" liste={bars} actuel={bars.find((b) => b.slug === joueur.bar_slug)} onChoisir={affilier("bar_slug")}/>
        <div style={{ borderTop: "1px solid var(--rf-bord)" }}/>
        <Affiliation titre="Mon association" aucun="Aucune association" chercher="Rechercher une association" quitter="Quitter cette association" liste={associations} actuel={associations.find((a) => a.slug === joueur.asso_slug)} onChoisir={affilier("asso_slug")}/>
      </Section>
      <Section titre="Préférences" note="Sur ce téléphone.">
        <Interrupteur nom="Aide à la première visite" note="Ouvre l'explication d'une page la première fois" depart={lireOui("dp_aide_auto_off", "1")} poser={ecrire("dp_aide_auto_off", null, "1")}/>
        <Interrupteur nom="Vibrations dans Double Down" depart={lireOui("dd_vib", "off")} poser={ecrire("dd_vib", "on", "off")}/>
        <Interrupteur nom="Vibrations dans Touché-Coulé" depart={lireOui("tc_vib", "off")} poser={ecrire("tc_vib", "on", "off")}/>
        <Interrupteur nom={`Vibrations dans ${JEU}`} depart={vibrationsActives()} poser={reglerVibrations}/>
      </Section>
      <Section titre="Compte">
        <button type="button" className="pf-ligne-lien" onClick={onDeconnexion}><LogOut size={20} aria-hidden="true"/><span><b>Me déconnecter</b></span></button>
        <div style={{ borderTop: "1px solid var(--rf-bord)" }}><Deplier titre="Zone sensible"><Suppression onSupprime={onDeconnexion}/></Deplier></div>
      </Section>
      {qr && <QrProfil joueur={joueur} onFermer={() => setQr(false)}/>}
    </div>
  );
};
