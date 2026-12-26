// ── HALL OF FAME, ÉVOLUTION, HISTORIQUE ────────────────────────────────────────
import { useEffect, useMemo } from "react";
import { connaitre } from "../comptoir/annuaire.js";
import { cleDe, lireMouvements, useLecture } from "../profil/donnees.js";
import { Attente, Lignes, Panne, Perime, Section, Segments, Vide, VoirPlus } from "../profil/Composants";
import { CourbeDrix } from "../profil/Courbes";
import { parcours } from "./doublettes.js";
import { compte, dateCourte, nombre, rangEcrit, signe } from "../profil/formats.js";
import { useEtatEcran } from "../profil/memoire.js";
import { demanderConnexion } from "../refonte/destination";
import { libelleSaison, palmares, parSaison } from "./calculs.js";
import { lireArchives, lireDerniers } from "./lectures.js";
import { Lien, Ligne, useReprise } from "./Pieces";

const Tete = ({ image, dims: [w, h], titre, children }) => (
  <div className="pf-carte cl-tete"><img alt="" width={w} height={h} decoding="async" src={`/grades/${image}-256.webp`} srcSet={`/grades/${image}-128.webp 128w, /grades/${image}-256.webp 256w`} sizes="84px"/>
    <div><h2 className="pf-h2">{titre}</h2><p className="pf-leg">{children}</p></div></div>
);
const useArchives = (joueur) => useLecture(cleDe(joueur, "tous", "archives"), lireArchives);

// Les photos des joueurs affichés, lues une seule fois chacune.
const Photos = ({ de }) => { const ids = [...new Set(de.map((h) => h.joueur_id).filter(Boolean))].join(","); useEffect(() => { if (ids) connaitre({ ids: ids.split(",") }); }, [ids]); return null; };

// Une ligne d'une saison finie : la place et le score gardés au moment de la clôture.
const ligneArchivee = (h, rang) => ({ id: h.joueur_id, pseudo: h.joueur_pseudo, drix: h.score_final, rang, semaine: null, places: null });

export const HallOfFame = ({ tout, joueur, onOuvrir }) => {
  const archives = useArchives(joueur), saisons = useMemo(() => parSaison(archives.valeur || []), [archives.valeur]);
  const p = useMemo(() => palmares(tout, tout.mouvements), [tout]);
  const de = (x, valeur, note) => x && [<Lien key={x.joueur.id} id={x.joueur.id} pseudo={x.joueur.pseudo} cible={`palmares:${note}`} onOuvrir={onOuvrir}/>, valeur];
  const lignes = [["En tête du classement", de(p.premier, `${nombre(p.premier?.valeur)} DRIX`, "tete")], ["Plus forte progression en 7 jours", de(p.progression, `${signe(p.progression?.valeur)} DRIX`, "progression")],
    ["Plus longue série en cours", de(p.serie, `${nombre(p.serie?.valeur)} victoires`, "serie")], ["Plus gros gain en un match", de(p.gain, `${signe(p.gain?.valeur)} DRIX`, "gain")], ["Plus de matchs classés", de(p.actif, compte(p.actif?.valeur, "match"), "actif")]]
    .filter(([, x]) => x);
  return (<>
    <Tete image="hall-of-fame" dims={[244, 256]} titre="Hall of Fame">Les meilleurs de la saison en cours, puis le podium final de chaque saison passée.</Tete>
    <Section titre={`Saison ${libelleSaison(tout.saison)}, en ce moment`}>
      {lignes.length ? <ul className="cl-palmares">{lignes.map(([quoi, [qui, valeur]]) => <li key={quoi}><span>{quoi}</span>{qui}<strong>{valeur}</strong></li>)}</ul> : <p className="pf-leg">Personne n'est encore classé cette saison.</p>}
    </Section>
    {archives.etat === "charge" ? <Attente hauteurs={[180]} texte="Chargement des saisons passées…"/> : archives.etat === "erreur" ? <Panne texte="Impossible de charger les saisons passées." onReessayer={archives.relire}/> : (<>
      <Perime lecture={archives}/><Photos de={saisons.flatMap((s) => s.lignes.slice(0, 3))}/>
      {!saisons.length && <Vide titre="Pas encore de saison terminée" texte="Le podium final s'affichera ici après la première clôture."/>}
      {saisons.map(({ saison, lignes: l }) => (
        <section key={saison} className="pf-col" aria-label={`Podium final de la saison ${libelleSaison(saison)}`}>
          <h3 className="pf-h2">Saison {libelleSaison(saison)}</h3>
          <ol className="cl-liste">{l.slice(0, 3).map((h, i) => <Ligne key={h.id} j={ligneArchivee(h, h.classement || i + 1)} moi={h.joueur_id === joueur?.id} cible={`fame-${saison}:${h.joueur_id}`} onOuvrir={onOuvrir}/>)}</ol>
        </section>
      ))}
    </>)}
  </>);
};

// « ⏱ Finish Speedrun — 🥇 Vainqueur du jour » → « Finish Speedrun : Vainqueur du jour ».
const sansImages = (t) => String(t || "").replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "").replace(/\s+—\s*/g, " : ").replace(/\s+/g, " ").trim();
const libelleMouvement = (m) => {
  if (m.resultat === "saison") return "Nouvelle saison : remise à 1 000";
  if (m.resultat === "annule") return "Match annulé, DRIX rendus";   // le pseudo de cette ligne est celui de qui a annulé
  if (m.duel_id === null || m.duel_id === undefined) return sansImages(m.adversaire_pseudo) || "Autre mouvement";
  const rivalite = /Rivalité Hebdo\s*$/.test(m.adversaire_pseudo || ""), adv = sansImages(String(m.adversaire_pseudo || "").replace(/Rivalité Hebdo\s*$/, "")) || "un joueur";
  return `${m.resultat === "victoire" ? "Victoire" : "Défaite"} contre ${adv}${rivalite ? " (Rivalité)" : ""}`;
};

export const Evolution = ({ joueur, drix }) => {
  const id = joueur?.id, courbe = useLecture(cleDe(joueur, id, "mouvements"), () => lireMouvements(id), !!id), derniers = useLecture(cleDe(joueur, id, "derniers"), () => lireDerniers(id), !!id);
  const tete = <Tete image="progression" dims={[256, 227]} titre="Mon évolution">Ton DRIX, match après match.</Tete>;
  const chemin = useMemo(() => parcours(courbe.valeur?.mouvements, courbe.valeur?.cartes, joueur?.pseudo, drix), [courbe.valeur, joueur?.pseudo, drix]);
  if (!id) return (<>{tete}<Vide titre="Ta courbe t'attend" texte="Connecte-toi pour voir l'évolution de ton DRIX."><button type="button" className="rf-bouton petit" onClick={() => demanderConnexion("drix")}>Me connecter</button></Vide></>);
  return (<>
    {tete}
    {courbe.etat === "charge" ? <Attente hauteurs={[260]}/> : courbe.etat === "erreur" ? <Panne texte="Impossible de charger ta courbe." onReessayer={courbe.relire}/> : <><Perime lecture={courbe}/><CourbeDrix mouvements={chemin.lignes} doute={chemin.doute} actuel={drix} page="drix"/></>}
    {derniers.etat === "charge" ? <Attente hauteurs={[200]}/> : derniers.etat === "erreur" ? <Panne texte="Impossible de charger tes derniers mouvements." onReessayer={derniers.relire}/> : (
      <Section titre="Derniers mouvements">
        {derniers.valeur.length ? <Lignes lignes={derniers.valeur.map((m) => [libelleMouvement(m), m.resultat === "saison" ? "—" : <span className={m.variation > 0 ? "plus" : m.variation < 0 ? "moins" : undefined}>{m.variation ? signe(m.variation) : "0"}</span>,
          `${m.drix_avant !== null && m.drix_apres !== null ? `${nombre(m.drix_avant)} → ${nombre(m.drix_apres)} DRIX · ` : ""}${dateCourte(m.date)}`])}/> : <p className="pf-leg">Ton premier match classé s'affichera ici.</p>}
      </Section>
    )}
  </>);
};

const PAR_PAGE = 10;
export const Historique = ({ joueur, associations = [], onOuvrir }) => {
  const reprendre = useReprise(), archives = useArchives(joueur), saisons = useMemo(() => parSaison(archives.valeur || []), [archives.valeur]);
  const [voulue, setVoulue] = useEtatEcran("drix", "h-saison", null), [par, setPar] = useEtatEcran("drix", "h-par", "national"), [assoVoulue, setAsso] = useEtatEcran("drix", "h-asso", joueur?.asso_slug || ""), [n, setN] = useEtatEcran("drix", "h-n", PAR_PAGE);
  const tete = <div className="pf-carte cl-tete simple"><div><h2 className="pf-h2">Historique</h2><p className="pf-leg">Le classement final de chaque saison, gardé tel qu'il était à la clôture.</p></div></div>;
  if (archives.etat === "charge") return <>{tete}<Attente hauteurs={[60, 74, 74, 74]}/></>;
  if (archives.etat === "erreur") return <>{tete}<Panne texte="Impossible de charger les saisons passées." onReessayer={archives.relire}/></>;
  if (!saisons.length) return <>{tete}<Vide titre="Pas encore de saison archivée" texte="Le classement final de chaque saison apparaîtra ici, dès la première clôture (début septembre)."/></>;
  const { saison, lignes } = saisons.find((s) => s.saison === voulue) || saisons[0];
  const nomAsso = (slug) => associations.find((a) => a.slug === slug)?.nom || slug;
  const effectif = {}; lignes.forEach((h) => { if (h.asso_slug) effectif[h.asso_slug] = (effectif[h.asso_slug] || 0) + 1; });
  const assos = Object.keys(effectif).sort((a, b) => effectif[b] - effectif[a] || nomAsso(a).localeCompare(nomAsso(b), "fr")), asso = assos.includes(assoVoulue) ? assoVoulue : assos[0];
  const enAsso = par === "asso" && !!asso, liste = (enAsso ? lignes.filter((h) => h.asso_slug === asso) : lignes).map((h, i) => ({ h, rang: enAsso ? i + 1 : h.classement || i + 1 }));
  const moi = joueur && liste.find((x) => x.h.joueur_id === joueur.id), change = (f) => (x) => { f(x); setN(PAR_PAGE); };
  const su = (x) => x !== null && x !== undefined, ligne = (h) => {
    const club = !enAsso && h.asso_slug && nomAsso(h.asso_slug), matchs = su(h.parties) && compte(h.parties, "match");
    return { notes: [club, matchs && (su(h.victoires) ? `${matchs} · ${nombre(h.victoires)} V` : matchs)].filter(Boolean), dit: [club, matchs, su(h.victoires) && compte(h.victoires, "victoire")].filter(Boolean).join(", ") };
  };
  return (<>
    {tete}
    <Perime lecture={archives}/><Photos de={liste.slice(0, n).map((x) => x.h)}/>
    <div className="pf-carte pf-col">
      {saisons.length > 1 ? <label className="pf-champ"><span className="pf-label">Saison</span><select className="pf-saisie" value={saison} onChange={(e) => change(setVoulue)(Number(e.target.value))}>{saisons.map((s) => <option key={s.saison} value={s.saison}>{libelleSaison(s.saison)}</option>)}</select></label>
        : <h3 className="pf-h3">Saison {libelleSaison(saison)}</h3>}
      {assos.length > 0 && <Segments nom="Qui comparer" liste={[["national", "National"], ["asso", "Par association"]]} actif={enAsso ? "asso" : "national"} onChange={change(setPar)}/>}
      {enAsso && <label className="pf-champ"><span className="pf-label">Association</span><select className="pf-saisie" value={asso} onChange={(e) => change(setAsso)(e.target.value)}>{assos.map((a) => <option key={a} value={a}>{nomAsso(a)} ({effectif[a]})</option>)}</select></label>}
      <p className="pf-leg">{compte(liste.length, "joueur classé", "joueurs classés")}{moi && <> · toi : <b>{rangEcrit(moi.rang)}</b> avec {nombre(moi.h.score_final)} DRIX</>}</p>
    </div>
    <ol className="cl-liste">{liste.slice(0, n).map(({ h, rang }) => <Ligne key={h.id} j={{ ...ligneArchivee(h, rang), ...ligne(h) }} moi={h.joueur_id === joueur?.id} cible={`histo:${h.joueur_id}`} onOuvrir={onOuvrir}/>)}</ol>
    <VoirPlus reste={liste.length - n} onClick={() => { reprendre(`histo:${liste[n].h.joueur_id}`); setN(n + 40); }}/>
  </>);
};
