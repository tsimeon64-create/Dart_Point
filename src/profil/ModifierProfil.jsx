// ── MODIFIER MON PROFIL ────────────────────────────────────────────────────────
import { useEffect, useState } from "react";
import { ArrowLeft, Camera } from "lucide-react";
import { dbJ, sbJ, syncIdentiteComptoir, validerPseudo } from "../AppJoueurs";
import { DEPARTEMENTS, LIGUES, ageDepuisNaissance, chercherDepartementVille, nomDepartement } from "../ffdarts";
import { AvatarRang, Panne, Segments, useVivant } from "./Composants";
import { cleDe, fusionnerJoueur, lireCarto, useLecture } from "./donnees.js";
import { compte } from "./formats.js";
import { useChangerPhoto } from "./photo";

const CIBLES = [["electronique", "Électronique"], ["traditionnel", "Traditionnelle"], ["les deux", "Les deux"]];
const PSEUDO_MAX = 2;

// La base peut ne pas avoir une colonne récente : PostgREST refuse alors TOUTE l'écriture. On
// retire la colonne qu'il désigne et on recommence, au lieu de perdre la ville ou le pseudo.
const ecrire = async (id, patch) => {
  let p = { ...patch };
  for (;;) {
    try { await dbJ.updateJoueur(id, p); return p; } catch (e) {
      const t = String(e?.message), c = /42703|PGRST204/.test(t) && Object.keys(p).find((k) => new RegExp(`['". ]${k}['"\\\\ ]`).test(t));
      if (!c || Object.keys(p).length === 1) throw e;
      p = Object.fromEntries(Object.entries(p).filter(([k]) => k !== c));
    }
  }
};

export const ModifierProfil = ({ joueur, setJoueur, onRetour }) => {
  const id = joueur.id, cleChangements = `dp_pseudo_changes_${id}`;
  const carto = useLecture(cleDe(joueur, id, "carto"), () => lireCarto(id));
  const [debut] = useState({ pseudo: joueur.pseudo || "", ville: joueur.ville || "", cible: joueur.style_jeu || "electronique" });
  const [f, setF] = useState(debut);
  // Ce que le joueur a changé lui-même parmi les trois champs lus à part. Tant qu'il n'y touche
  // pas, on montre la base ; et si la base n'a pas pu être lue, on n'écrit RIEN de tout ça.
  const [touche, setTouche] = useState({});
  const base = carto.valeur || {}, c = { departement: base.departement || "", ligue: base.ligue || "", ...touche }, luOk = carto.etat === "ok";
  // La date de naissance enregistrée n'est jamais relue, même par son propriétaire : la case reste
  // vide. Vide = on n'y touche pas ; null = le joueur a demandé de l'effacer.
  const naissance = touche.date_naissance, effacer = naissance === null;
  const changerNaissance = (v) => setTouche(({ date_naissance: _, ...reste }) => (v === undefined ? reste : { ...reste, date_naissance: v }));
  const [erreur, setErreur] = useState(null), [enCours, setEnCours] = useState(false), [propose, setPropose] = useState(null);
  const changements = Math.max(Number(joueur.pseudo_changes_count) || 0, (() => { try { return parseInt(localStorage.getItem(cleChangements) || "0", 10) || 0; } catch { return 0; } })());
  const photo = useChangerPhoto(joueur, setJoueur), vivant = useVivant();

  // Département proposé d'après la ville, 600 ms après la dernière lettre. Jamais choisi à la
  // place du joueur : « Bay » est une vraie commune, et il tape peut-être « Bayonne ».
  const ville = f.ville.trim();
  useEffect(() => {
    if (ville.length < 2) return undefined;
    let vivant = true;
    const arret = new AbortController();
    const t = setTimeout(() => { chercherDepartementVille(ville, arret.signal).then((r) => { if (vivant) setPropose(r?.departement ? { ville, dep: r.departement } : null); }).catch(() => {}); }, 600);
    return () => { vivant = false; arret.abort(); clearTimeout(t); };
  }, [ville]);
  const dep = propose?.ville === ville && propose.dep !== c.departement ? propose.dep : null;

  // Écran déjà quitté (« Retour » du téléphone) : le message s'affiche par-dessus la page suivante.
  const dire = (texte, parti = texte) => { if (vivant.current) setErreur(texte); else window.dpToast?.(parti, "error"); };
  const enregistrer = async (e) => {
    e.preventDefault();
    if (enCours) return;
    setErreur(null);
    const pseudo = f.pseudo.trim(), change = !!pseudo && pseudo !== joueur.pseudo;
    if (change && changements >= PSEUDO_MAX) { setErreur("Tu as déjà changé deux fois de pseudo."); return; }
    const refus = change && validerPseudo(pseudo);
    if (refus) { setErreur(refus); return; }
    if (naissance && ageDepuisNaissance(naissance) === null) { setErreur("Cette date de naissance n'est pas possible. Vérifie l'année."); return; }
    setEnCours(true);
    try {
      if (change) {
        const pris = await dbJ.getJoueurByPseudoIlike(pseudo);
        if (pris && String(pris.id) !== String(id)) { dire("Ce pseudo est déjà pris."); return; }
      }
      // Seulement ce qui a été changé ici : le reste a pu être modifié depuis un autre appareil.
      const patch = {};
      if (ville !== debut.ville) patch.ville = ville || null;
      if (f.cible !== debut.cible) patch.style_jeu = f.cible;
      const infos = luOk ? Object.fromEntries(Object.entries(touche).map(([k, v]) => [k, v || null])) : {};
      Object.assign(patch, infos);
      if (change) Object.assign(patch, { pseudo, pseudo_changes_count: changements + 1 });
      const ecrit = Object.keys(patch).length ? await ecrire(id, patch) : {};
      const gardees = Object.fromEntries(Object.keys(infos).filter((k) => k in ecrit).map((k) => [k, ecrit[k]]));
      if ("date_naissance" in gardees) { const n = gardees.date_naissance; delete gardees.date_naissance; Object.assign(gardees, { age: ageDepuisNaissance(n), dateConnue: !!n }); }
      if (Object.keys(gardees).length) carto.poser((v) => ({ ...v, ...gardees }));
      const { date_naissance: _, ...visibles } = ecrit;   // la date ne reste pas dans la mémoire du téléphone
      fusionnerJoueur(setJoueur, { id, ...visibles });
      if (change) {
        try { localStorage.setItem(cleChangements, String(changements + 1)); } catch { /* rien */ }
        // Le nouveau pseudo est recopié là où il est affiché. ⚠️ Jamais dans les duels ni dans le
        // détail des manches : les calculs s'appuient sur le pseudo du jour du match.
        const copie = (chemin, corps) => sbJ(chemin, { method: "PATCH", body: JSON.stringify(corps), prefer: "return=minimal" }).catch(() => {});
        copie(`drix_mouvements?joueur_id=eq.${id}`, { joueur_pseudo: pseudo }); copie(`presences?joueur_id=eq.${id}`, { joueur_pseudo: pseudo });
        copie(`amis?joueur_id=eq.${id}`, { joueur_pseudo: pseudo }); copie(`amis?ami_id=eq.${id}`, { ami_pseudo: pseudo });
        syncIdentiteComptoir(id).then((ok) => { if (!ok) ["wall_posts", "wall_comments"].forEach((t) => copie(`${t}?joueur_id=eq.${id}`, { joueur_pseudo: pseudo })); }).catch(() => {});
      }
      window.dpToast?.(change ? "Pseudo et profil enregistrés" : "Profil enregistré", "success");
      if (vivant.current) onRetour();   // déjà parti ? Alors on ne recule pas une deuxième fois.
    } catch { dire("Impossible d'enregistrer pour l'instant. Rien n'a été perdu : réessaie.", "Ton profil n'a pas pu être enregistré. Refais tes changements."); } finally { setEnCours(false); }
  };

  const reste = PSEUDO_MAX - changements, age = ageDepuisNaissance(naissance);
  return (
    <div className="rf pf" style={{ maxWidth: 640 }}>
      <div className="pf-barre"><button type="button" className="pf-lien neutre" disabled={enCours} onClick={onRetour}><ArrowLeft size={22} aria-hidden="true"/>Retour</button></div>
      <h1 className="pf-pseudo">Modifier mon profil</h1>
      <div className="pf-carte pf-info"><AvatarRang joueur={joueur} grand/><button type="button" className="rf-bouton contour" onClick={photo.choisir}><Camera size={18} aria-hidden="true"/>Changer ma photo</button></div>
      <form className="pf-carte pf-champs" onSubmit={enregistrer} noValidate>
        <div className="pf-champ"><label htmlFor="pf-pseudo">Pseudo</label>
          <input id="pf-pseudo" className="pf-saisie" value={f.pseudo} disabled={reste <= 0} maxLength={20} autoComplete="off" aria-describedby="pf-pseudo-note" onChange={(e) => { setErreur(null); setF({ ...f, pseudo: e.target.value }); }}/>
          <span className="pf-mini" id="pf-pseudo-note">{reste <= 0 ? "Tu as déjà utilisé tes deux changements." : reste === 1 ? "Il te reste un changement de pseudo." : "Tu peux changer de pseudo deux fois au total."}</span></div>
        <div className="pf-champ"><label htmlFor="pf-ville">Ville</label><input id="pf-ville" className="pf-saisie" value={f.ville} placeholder="Ex. : Bayonne" onChange={(e) => setF({ ...f, ville: e.target.value })}/></div>
        {carto.etat === "erreur" ? <Panne texte="Ton département, ta ligue et ta date de naissance n'ont pas pu être chargés. Ils ne seront pas modifiés." onReessayer={carto.relire}/> : (<>
          <div className="pf-champ"><label htmlFor="pf-dep">Département</label>
            <select id="pf-dep" className="pf-saisie" disabled={!luOk} value={c.departement} onChange={(e) => setTouche({ ...touche, departement: e.target.value })}><option value="">À choisir</option>{DEPARTEMENTS.map(([n, nom]) => <option key={n} value={n}>{n} · {nom}</option>)}</select>
            {dep && luOk && <button type="button" className="pf-lien" onClick={() => setTouche({ ...touche, departement: dep })}>D'après ta ville : {dep} · {nomDepartement(dep)}. Utiliser</button>}</div>
          <div className="pf-champ"><label htmlFor="pf-ligue">Ligue de fléchettes</label>
            <select id="pf-ligue" className="pf-saisie" disabled={!luOk} value={c.ligue} onChange={(e) => setTouche({ ...touche, ligue: e.target.value })}><option value="">Aucune</option>{LIGUES.map((l) => <option key={l} value={l}>{l}</option>)}</select></div>
          <div className="pf-champ"><label htmlFor="pf-naissance">Date de naissance</label>
            <input id="pf-naissance" type="date" className="pf-saisie" disabled={!luOk} max={new Date().toISOString().slice(0, 10)} value={naissance || ""} aria-describedby="pf-naissance-note" onChange={(e) => changerNaissance(e.target.value || undefined)}/>
            <span className="pf-mini" id="pf-naissance-note">{effacer ? "Ta date sera effacée quand tu enregistreras." : naissance ? (age === null ? "Vérifie l'année." : `Ta fiche affichera ton âge (${compte(age, "an")}), pas ta date.`)
              : base.dateConnue ? `Déjà enregistrée et cachée : ta fiche montre seulement ton âge${base.age == null ? "" : ` (${compte(base.age, "an")})`}. Remplis cette case seulement pour la changer.` : "Ta fiche affichera ton âge, pas ta date."}</span>
            {base.dateConnue && (effacer ? <button type="button" className="pf-lien" onClick={() => changerNaissance()}>Garder ma date de naissance</button>
              : !naissance && <button type="button" className="pf-lien" onClick={() => changerNaissance(null)}>Effacer ma date de naissance</button>)}</div>
        </>)}
        <div className="pf-champ"><span className="pf-label">Type de cible</span><Segments nom="Type de cible" liste={CIBLES} actif={f.cible} onChange={(cible) => setF({ ...f, cible })}/></div>
        <div className="pf-champ"><label htmlFor="pf-email">Adresse e-mail</label><input id="pf-email" className="pf-saisie" readOnly value={joueur.email || "Non renseignée"}/><span className="pf-mini">Visible par toi seul. Elle ne se change pas ici, pour protéger ton compte.</span></div>
        {erreur && <p className="pf-erreur" role="alert">{erreur}</p>}
        <button type="submit" className="rf-bouton plein" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer"}</button>
        <button type="button" className="rf-bouton contour plein" disabled={enCours} onClick={onRetour}>Annuler</button>
      </form>
      {photo.element}
    </div>
  );
};
