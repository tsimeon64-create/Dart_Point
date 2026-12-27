// ── LE MATCH D'UN DUEL : chargement, réglages, scoreur, résultat, revanche ─────
// Une page = un duel déjà créé. On relit la base avant de jouer : un match terminé ou annulé ne se
// rejoue pas (ses DRIX compteraient deux fois), on montre son résultat. Une panne ne devient jamais
// « Duel introuvable ». Un résultat resté sur ce téléphone passe avant tout : on le montre et on l'envoie.
import { useCallback, useEffect, useRef, useState } from "react";
import { sb } from "../base.js";
import { Scoreur } from "../AppJeux";
import { BilanBadges } from "../badges/Gagnes";
import { Attente, Panne } from "../profil/Composants";
import { enjeuDrix } from "../profil/statsJoueur.js";
import { pageJoueur } from "../profil/liens.js";
import { confirmer } from "../uiConfirm";
import { ReglagesDuel } from "./ReglagesDuel";
import { annulerDuel, motif } from "./creerDuel.js";
import { EcranFin } from "./EcranFin";
import { enregistrerFin, lireFin, lireResultat, suivreFin } from "./finDuel.js";
import "./commun.css";

const FERMES = { termine: "Ce match est terminé.", conteste: "Ce match est terminé, et son résultat est contesté.", annule_admin: "Ce match a été annulé.", abandonne: "Ce match a été annulé." };

export const lireMatch = async (duelId) => {
  const d = (await sb(`duels?id=eq.${duelId}&select=*`))?.[0];
  if (!d) return null;
  const l = await sb(`joueurs?id=in.(${d.challenger_id},${d.defie_id})&select=id,pseudo,photo,drix`), de = (id) => l.find((j) => String(j.id) === String(id));
  const c = de(d.challenger_id), a = de(d.defie_id);
  // Un DRIX illisible reste inconnu : jamais 1 000 à la place du vrai chiffre.
  return { ...d, challenger_drix: c ? Number(c.drix) || 1000 : null, defie_drix: a ? Number(a.drix) || 1000 : null, challenger_photo: c?.photo || null, defie_photo: a?.photo || null };
};
// Ce que chacun peut gagner ou perdre, avec le calcul du moteur. Rien en amical.
export const enjeuxDe = (d) => {
  if (!d || d.type === "amical" || d.challenger_drix == null || d.defie_drix == null) return null;
  if (d.type === "rivalite") return { challenger: { gain: 50, perte: 0 }, defie: { gain: 50, perte: 0 } };
  return { challenger: enjeuDrix(d.challenger_drix, d.defie_drix, d.manches), defie: enjeuDrix(d.defie_drix, d.challenger_drix, d.manches) };
};
const joueurDe = (d, cote) => ({ id: d[`${cote}_id`], pseudo: d[`${cote}_pseudo`], drix: d[`${cote}_drix`], photo: d[`${cote}_photo`] });

// De quoi montrer un résultat gardé sur ce téléphone, même quand la base ne répond pas.
const duelGarde = ({ duel: { ids, noms, ...d } }) => ({ ...d, challenger_id: ids[0], defie_id: ids[1], challenger_pseudo: noms[0], defie_pseudo: noms[1] });

// badges : ceux que ce match vient de débloquer, annoncés par ScoreurDuel (App.jsx).
export const MatchDuel = ({ duelId, joueur, setPage, onDuelTermine, badges = null }) => {
  const [duel, setDuel] = useState(null), [etat, setEtat] = useState("lecture"), [panneau, setPanneau] = useState(null), [version, setVersion] = useState(0);
  const [garde] = useState(() => lireFin(duelId)), [suivi, setSuivi] = useState(null), [lu, setLu] = useState(null), [frais, setFrais] = useState(null);
  const charger = useCallback(async () => {
    setEtat("lecture");
    try {
      const d = await lireMatch(duelId);
      // Le Cricket a ses propres chiffres : pour lui, un simple message.
      if (d?.gagnant_id && ["termine", "conteste"].includes(d.statut) && Number(d.mode) > 0) setLu(await lireResultat(duelId).catch(() => null));
      setDuel(d); setEtat(!d ? "absent" : FERMES[d.statut] ? "ferme" : "pret");
    } catch { setEtat("panne"); }
  }, [duelId]);
  useEffect(() => { charger(); }, [charger]);

  // Résultat resté sur ce téléphone : les badges s'annoncent une seule fois, que l'envoi parte d'ici ou du retour du
  // réseau. Sans lui (`garde`), c'est le scoreur qui les annonce.
  const annonce = useRef(false), terminer = useRef(null);
  useEffect(() => {
    terminer.current = (r) => { if (!garde || annonce.current || !["ok", "deja"].includes(r?.etat)) return; annonce.current = true; onDuelTermine?.({ gagnantId: garde.duel.ids[r.gagnantIdx] }); };
  });
  useEffect(() => suivreFin(duelId, (r) => { setSuivi(r); terminer.current(r); }), [duelId]);
  const envoyer = useCallback(async () => terminer.current(await enregistrerFin(duelId)), [duelId]);
  useEffect(() => { if (garde) envoyer(); }, [garde, envoyer]);

  // La revanche part des DRIX d'après ce match : relus à l'ouverture, puis dès que le résultat est écrit.
  useEffect(() => {
    if (panneau !== "revanche") return;
    let vivant = true;
    lireMatch(duelId).then((d) => { if (vivant) setFrais(d); }, () => {});
    return () => { vivant = false; };
  }, [panneau, duelId, suivi?.etat]);

  // « Modifier les réglages » a remplacé « Qui commence ? », recréé au retour : son bouton est neuf, le clavier y revient.
  const parti = useRef(false);
  useEffect(() => {
    if (panneau === "reglages") parti.current = true;
    else if (parti.current) { parti.current = false; document.querySelector(".sc-depart .du-contour")?.focus({ preventScroll: true }); }
  }, [panneau]);

  const montre = garde ? { d: duel || duelGarde(garde), r: suivi } : etat === "ferme" && lu ? { d: duel, r: lu } : null;
  if (!montre) {
    if (etat === "lecture") return <div className="rf"><Attente/></div>;
    if (etat === "panne") return <div className="rf du-seul"><Panne onReessayer={charger}/></div>;
    if (etat !== "pret") return (
      <div className="rf du-seul"><p>{etat === "absent" ? "Ce duel est introuvable." : FERMES[duel.statut]}</p>
        <button type="button" className="du-action" onClick={() => setPage("defi")}>Nouveau duel</button></div>
    );
  }

  const leDuel = montre?.d || duel, moiChallenger = String(joueur?.id) === String(leDuel.challenger_id);
  // Pendant la revanche, les DRIX d'avant ce match seraient faux : inconnus tant qu'ils ne sont pas relus.
  const source = panneau === "revanche" ? frais || { ...leDuel, challenger_drix: null, defie_drix: null } : leDuel;
  const moi = joueurDe(source, moiChallenger ? "challenger" : "defie"), adversaire = joueurDe(source, moiChallenger ? "defie" : "challenger");
  const reglages = { mode: leDuel.mode, manches: leDuel.manches || 1, type: leDuel.type || "drix" };
  const annuler = async () => {
    if (await confirmer("Annuler ce duel ?\nAucune fléchette n'a été jouée : rien ne compte, et vos DRIX ne bougent pas.", { ok: "Annuler le duel", annuler: "Garder le duel", danger: true }) !== true) return;
    try { await annulerDuel(duel.id); setPage("defi"); } catch (e) { window.dpToast?.(motif(e, "Impossible d'annuler pour l'instant. Vérifie ta connexion et réessaie."), "error"); }
  };

  // Les réglages remplacent le scoreur : aucune fléchette n'est encore jouée.
  if (panneau === "reglages") return (
    <ReglagesDuel action="modifier" duel={duel} moi={moi} adversaire={adversaire} initial={reglages} onFermer={() => setPanneau(null)} onVoirProfil={() => setPage(pageJoueur(adversaire.id))}
      onPret={({ duel: d, page }) => { if (page !== `scoreur-duel-${duel.id}`) { setPage(page); return; } setDuel({ ...duel, ...d }); setPanneau(null); setVersion((v) => v + 1); }}/>
  );
  return (
    <>
      <div inert={panneau === "revanche"}>
        {montre ? (
          <EcranFin duel={montre.d} mode={reglages.mode} aGagner={reglages.manches} resultat={montre.r || { etat: "envoi" }} fete={false}
            partie={{ noms: [montre.d.challenger_pseudo, montre.d.defie_pseudo], photos: [montre.d.challenger_photo, montre.d.defie_photo], gagnantIdx: 0, scores: [0, 0], manches: [], ...(garde && { ...garde, duel: undefined }) }}
            onReessayer={envoyer} onRejouer={duel ? () => setPanneau("revanche") : null} onTerminer={() => setPage("mon-profil")}><BilanBadges badges={badges}/></EcranFin>
        ) : <Scoreur key={`${duel.id}-${version}`} duel={duel} badges={badges} drixData={enjeuxDe(duel)} setPage={setPage}
          onDuelTermine={onDuelTermine} onRejouer={() => setPanneau("revanche")} onReglages={() => setPanneau("reglages")} onAnnulerDuel={annuler}/>}
      </div>
      {/* La revanche s'ouvre PAR-DESSUS le résultat : la refermer le retrouve, sans rejouer ni réécrire. */}
      {panneau === "revanche" && (
        <div className="rf du-plein" role="dialog" aria-modal="true" aria-label="Revanche">
          <ReglagesDuel action="revanche" moi={moi} adversaire={adversaire} initial={{ ...reglages, type: reglages.type === "rivalite" ? "drix" : reglages.type }}
            onFermer={() => setPanneau(null)} onVoirProfil={null} onPret={({ page }) => setPage(page)}/>
        </div>
      )}
    </>
  );
};
