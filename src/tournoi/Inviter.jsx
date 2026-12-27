// ── INVITER, PARTAGER ─────────────────────────────────────────────────────────
// Le QR et le lien servent à s'inscrire, puis à regarder. Le code, lui, donne le droit de marquer les scores.
import { useEffect, useState } from "react";
import { Copy, ScanLine, Share2 } from "lucide-react";
import QRCode from "qrcode";
import { Deplier, Fenetre, useEnvoi, useVivant } from "../profil/Composants";
import { lireQrProfil } from "../profil/liens.js";
import { sb } from "../base.js";
import { dbTP } from "./base.js";
import { inscrire } from "./inscription.js";
import { avecDelai } from "./saisie.js";
import { Scanner } from "./Scanner";

export const lienTournoi = (id) => `${window.location.origin}${window.location.pathname}#t=${id}`;

export const Inviter = ({ c, onFermer }) => {
  const { tournoi, joueurs, estOrga, peutJouer, doublette, relire, deverrouiller, amis } = c, lien = lienTournoi(tournoi.id), inscriptions = tournoi.statut === "attente", fini = tournoi.statut === "termine";
  const [qr, setQr] = useState(undefined), [dit, setDit] = useState(null), [camera, setCamera] = useState(false), [code, setCode] = useState(""), [faux, setFaux] = useState(false), [enCours, envoyer] = useEnvoi(), vivant = useVivant();
  useEffect(() => { let la = true; QRCode.toDataURL(lien, { width: 480, margin: 1, errorCorrectionLevel: "M", color: { dark: "#0f0f0f", light: "#ffffff" } }).then((u) => { if (la) setQr(u); }, () => { if (la) setQr(null); }); return () => { la = false; }; }, [lien]);
  const copier = async () => { try { await navigator.clipboard.writeText(lien); setDit("Lien copié."); } catch { setDit("Copie impossible : appuie longuement sur le lien."); } };
  const ajouter = async (joueur) => {
    const r = await avecDelai(inscrire(dbTP, { tournoiId: tournoi.id, equipe: { membres: [{ nom: joueur.pseudo, id: joueur.id }] }, doublette: false }));
    await relire();
    return r.etat === "ok" ? `${joueur.pseudo} est inscrit.` : r.etat === "erreur" ? r.erreur.texte : "Le tournoi est déjà lancé.";
  };
  const lu = async (texte) => {
    const j = lireQrProfil(texte); if (!j) return "Ce n'est pas le QR code d'un profil Dart Point.";
    try {
      const pseudo = j.pseudo || (await avecDelai(sb(`joueurs?id=eq.${j.id}&select=pseudo`)))?.[0]?.pseudo;
      return pseudo ? await ajouter({ id: j.id, pseudo }) : "Ce joueur n'existe plus.";
    } catch { return "Pas de réseau : scanne-le de nouveau."; }
  };
  const inscrits = new Set(joueurs.map((j) => String(j.joueur_id || "")));
  return (
    <Fenetre titre={inscriptions ? "Inviter des joueurs" : "Partager le tournoi"} onFermer={onFermer} classe="tn">
      {camera ? <><Scanner aide="Vise le QR code du profil d'un joueur (Mon profil, puis Mon QR code). Tu peux en scanner plusieurs à la suite." onLu={lu}/><button type="button" className="tn-bouton contour" onClick={() => setCamera(false)}>Terminer</button></> : <>
        <p className="tn-sous">{inscriptions ? "On scanne ce QR code, ou on ouvre le lien, pour s'inscrire. Pas besoin de compte." : fini ? "Avec ce lien, tout le monde peut voir les résultats." : "Avec ce lien, tout le monde peut suivre le tournoi. Pour marquer les scores, il faut aussi le code."}</p>
        {qr === null ? <p role="alert">Le QR code n'a pas pu être dessiné. Partage le lien.</p> : <div className="pf-qr">{qr ? <img src={qr} alt={`QR code du tournoi ${tournoi.nom}`}/> : <div style={{ width: "min(236px, 60vw)", aspectRatio: 1 }}/>}</div>}
        {/localhost|127\.0\.0\.1/.test(lien) && <p className="tn-alerte">Adresse locale : ce QR code ne marche que sur cet ordinateur.</p>}
        <p className="pf-mini" style={{ overflowWrap: "anywhere", textAlign: "center", userSelect: "all" }}>{lien}</p>
        <div className="tn-deux"><button type="button" className="tn-bouton contour" onClick={copier}><Copy size={18} aria-hidden="true"/>Copier le lien</button>
          {typeof navigator.share === "function" && <button type="button" className="tn-bouton contour" onClick={() => navigator.share({ title: tournoi.nom, url: lien }).catch(() => {})}><Share2 size={18} aria-hidden="true"/>Partager</button>}</div>
        {!fini && (peutJouer ? <div className="tn-carte" style={{ background: "var(--rf-fond)", textAlign: "center" }}><p className="tn-sous">Code à donner aux joueurs, pour marquer les scores</p><p className="tn-code">{tournoi.code}</p></div>
          : <form className="pf-champs" noValidate onSubmit={(e) => { e.preventDefault(); if (code.trim().toUpperCase() === String(tournoi.code || "").toUpperCase()) { deverrouiller(); setDit("C'est bon : tu peux jouer et marquer les scores."); } else setFaux(true); }}>
            <div className="pf-champ"><label htmlFor="tn-cle">Tu joues ? Entre le code donné par l'organisateur</label>
              <input id="tn-cle" className="pf-saisie" value={code} maxLength={12} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} aria-invalid={faux} aria-describedby={faux ? "tn-cle-err" : undefined} onChange={(e) => { setCode(e.target.value); setFaux(false); }}/>
              {faux && <p className="pf-erreur" id="tn-cle-err" role="alert">Ce n'est pas le bon code.</p>}</div>
            <button type="submit" className="tn-bouton" disabled={!code.trim()}>Valider le code</button></form>)}
        {estOrga && inscriptions && !doublette && <>
          <button type="button" className="tn-bouton contour" onClick={() => setCamera(true)}><ScanLine size={20} aria-hidden="true"/>Scanner le profil d'un joueur</button>
          {amis.length > 0 && <Deplier titre={`Mes amis (${amis.length})`}><ul className="pf-choix">{amis.map((a) => { const la = inscrits.has(String(a.id)); return <li key={a.id}><button type="button" disabled={la || enCours} onClick={() => envoyer(async () => { let t; try { t = await ajouter(a); } catch { t = "Pas de réponse du serveur. Vérifie la liste avant de recommencer."; } if (vivant.current) setDit(t); })}><span>{a.pseudo}</span><small className="tn-etat">{la ? "Inscrit" : "Inscrire"}</small></button></li>; })}</ul></Deplier>}</>}
        <p role="status" className="tn-etat" style={{ justifyContent: "center", minHeight: 20 }}>{dit}</p></>}
    </Fenetre>
  );
};
