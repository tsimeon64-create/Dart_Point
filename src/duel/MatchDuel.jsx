// ── LE MATCH D'UN DUEL : chargement, réglages, scoreur, revanche ───────────────
// Une page = un duel déjà créé. On relit la base avant de jouer : un match terminé ou annulé ne se
// rejoue pas (ses DRIX compteraient deux fois), et une panne ne devient jamais « Duel introuvable ».
import { useCallback, useEffect, useState } from "react";
import { sb } from "../base.js";
import { Scoreur } from "../AppJeux";
import { Attente, Panne } from "../profil/Composants";
import { enjeuDrix } from "../profil/statsJoueur.js";
import { pageJoueur } from "../profil/liens.js";
import { confirmer } from "../uiConfirm";
import { ReglagesDuel } from "./ReglagesDuel";
import { annulerDuel } from "./creerDuel.js";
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

export const MatchDuel = ({ duelId, joueur, setPage, onDuelTermine }) => {
  const [duel, setDuel] = useState(null), [etat, setEtat] = useState("lecture"), [panneau, setPanneau] = useState(null), [version, setVersion] = useState(0);
  const charger = useCallback(async () => {
    setEtat("lecture");
    try { const d = await lireMatch(duelId); setDuel(d); setEtat(!d ? "absent" : FERMES[d.statut] ? "ferme" : "pret"); } catch { setEtat("panne"); }
  }, [duelId]);
  useEffect(() => { charger(); }, [charger]);

  if (etat === "lecture") return <div className="rf"><Attente/></div>;
  if (etat === "panne") return <div className="rf du-seul"><Panne onReessayer={charger}/></div>;
  if (etat !== "pret") return (
    <div className="rf du-seul"><p>{etat === "absent" ? "Ce duel est introuvable." : FERMES[duel.statut]}</p>
      <button type="button" className="du-action" onClick={() => setPage("defi")}>Nouveau duel</button></div>
  );

  const moiChallenger = String(joueur?.id) === String(duel.challenger_id);
  const moi = joueurDe(duel, moiChallenger ? "challenger" : "defie"), adversaire = joueurDe(duel, moiChallenger ? "defie" : "challenger");
  const reglages = { mode: duel.mode, manches: duel.manches || 1, type: duel.type || "drix" };
  const annuler = async () => {
    if (await confirmer("Annuler ce duel ?\nAucune fléchette n'a été jouée : rien ne compte, et vos DRIX ne bougent pas.", { ok: "Annuler le duel", annuler: "Garder le duel", danger: true }) !== true) return;
    try { await annulerDuel(duel.id); setPage("defi"); } catch { window.dpToast?.("Impossible d'annuler pour l'instant. Vérifie ta connexion et réessaie.", "error"); }
  };

  // Les réglages remplacent le scoreur : aucune fléchette n'est encore jouée.
  if (panneau === "reglages") return (
    <ReglagesDuel action="modifier" duel={duel} moi={moi} adversaire={adversaire} initial={reglages} onFermer={() => setPanneau(null)} onVoirProfil={() => setPage(pageJoueur(adversaire.id))}
      onPret={({ duel: d, page }) => { if (page !== `scoreur-duel-${duel.id}`) { setPage(page); return; } setDuel({ ...duel, ...d }); setPanneau(null); setVersion((v) => v + 1); }}/>
  );
  return (
    <>
      <div inert={panneau === "revanche"}>
        <Scoreur key={`${duel.id}-${version}`} duel={duel} drixData={enjeuxDe(duel)} moiId={joueur?.id} setPage={setPage}
          onDuelTermine={onDuelTermine} onRejouer={() => setPanneau("revanche")} onReglages={() => setPanneau("reglages")} onAnnulerDuel={annuler}/>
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
