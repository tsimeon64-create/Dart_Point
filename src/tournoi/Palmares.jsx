// ── LE PALMARÈS (maquette 06) ─────────────────────────────────────────────────
// Le résultat sportif d'abord, les points ensuite. Une place qui n'a pas été jouée n'est pas inventée.
import { useMemo, useState } from "react";
import { Deplier, useEnvoi } from "../profil/Composants";
import { pluriel } from "./comptes.js";
import { Action, Avatar, Ecran, Panneau, Rangee } from "./Pieces";
import { BAREME, palmares, texteResultats } from "./resultats.js";
import { sousEcran } from "./Tableau";
import { lienTournoi } from "./Inviter";

const virgule = (n) => n.toFixed(1).replace(".", ",");
export const usePalmares = (c) => useMemo(() => palmares({ joueurs: c.joueurs, matchs: c.matchs, stats: c.stats }), [c.joueurs, c.matchs, c.stats]);

export const Points = ({ c, p }) => (<>
  <p className="tn-note">L'ordre suit les victoires, puis la confrontation directe, le moins de défaites et la différence de manches. Les points résument le parcours.</p>
  <ol className="tn-liste">{p.classement.map((l, i) => (
    <li key={l.equipe.id} className="tn-carte">
      <button type="button" className="tn-qui" onClick={() => c.voirEquipe(l.equipe.id)}>
        <b style={{ width: 26, color: "var(--tn-laiton)" }}>{i + 1}</b><Avatar nom={l.equipe.nom} photo={c.photos[l.equipe.id]}/>
        <span style={{ flex: 1 }}>{l.equipe.nom}<small>{pluriel(l.victoires, "victoire")} · {pluriel(l.defaites, "défaite")}{l.moyenne ? ` · moyenne ${virgule(l.moyenne)}` : ""}</small></span>
        <b style={{ color: "var(--tn-laiton)", fontSize: 18, whiteSpace: "nowrap" }}>{pluriel(l.points, "pt")}</b></button>
      {l.detail?.length > 0 && <p className="tn-sous">{l.detail.map((d) => `${d.titre} : ${d.n} × ${d.vaut} = ${d.total}`).join(" · ")}</p>}
      {!l.detail && <p className="tn-sous">Points gardés tels quels : ce tournoi date d'un ancien barème.</p>}
    </li>))}</ol>
  <section className="tn-carte"><h2 className="tn-titre">Le barème</h2><dl className="tn-rangees">{BAREME.map(([quoi, combien]) => <div key={quoi} style={{ display: "flex", justifyContent: "space-between", gap: 14, padding: "10px 0" }}><dt className="tn-sous">{quoi}</dt><dd style={{ flex: "0 1 auto", fontWeight: 800, textAlign: "right" }}>{combien}</dd></div>)}</dl></section>
</>);

// Le corps, commun au tournoi terminé et à sa relecture.
export const CorpsPalmares = ({ c, p }) => {
  const { doublette } = c, s = doublette ? "s" : "", mvpEstChampion = p.mvp && p.champion?.id === p.mvp.equipe.id, m = p.mvp;
  const voir = (j) => () => c.voirEquipe(j.id);
  return (<>
    {p.champion ? <Panneau sur={[`Champion${s}`, mvpEstChampion && "MVP"]} titre={p.champion.nom} texte={`${p.finale.score.join(" - ")} contre ${p.finaliste?.nom || "?"} · ${pluriel(p.champion.victoires || 0, "victoire")}`} image="tp-coupe"/>
      : <Panneau sur={["Tournoi arrêté"]} titre="Pas de finale jouée" texte={`${pluriel(p.joues, "match terminé", "matchs terminés")}. Le classement ci-dessous s'arrête là.`} image="tp-tableau"/>}
    {c.bandeau}{c.annonce}
    <div className="tn-liste large">
      {p.finaliste && <Rangee cible="deux" image="tp-podium" titre={p.finaliste.nom} sous={`Finaliste${s} · ${pluriel(p.finaliste.victoires || 0, "victoire")}`} action="2e" onClick={voir(p.finaliste)}/>}
      {p.troisieme && <Rangee cible="trois" image="tp-mvp" titre={p.troisieme.nom} sous={`Petite finale gagnée ${p.petite.score.join(" - ")}`} action="3e" onClick={voir(p.troisieme)}/>}
      {p.demiFinalistes.map((j) => <Rangee key={j.id} cible={`demi-${j.id}`} image="tp-podium" titre={j.nom} sous={`Demi-finaliste${s}${p.petitePrevue ? " · petite finale non jouée" : ""}`} onClick={voir(j)}/>)}
      {p.consolante && <Rangee cible="conso" image="tp-duel" titre={p.consolante.gagnant?.nom} sous={`Vainqueur${s} de la consolante`} action={p.consolante.score.join(" - ")} onClick={voir(p.consolante.gagnant)}/>}
      {m && !mvpEstChampion && <Rangee cible="mvp" image="tp-mvp" titre={m.equipe.nom} sous={m.pourquoi} action="MVP" onClick={voir(m.equipe)}/>}
    </div>
    {m && mvpEstChampion && <p className="tn-note"><b>MVP :</b> {m.pourquoi}</p>}
    {m && (m.meilleure || m.finish || m.nb180 > 0) && <Deplier titre="Les chiffres du MVP"><p className="tn-sous">{[m.moyenne && `Moyenne ${virgule(m.moyenne)}`, m.meilleure && `meilleure volée ${m.meilleure}`, m.finish && `meilleur finish ${m.finish}`, m.nb180 > 0 && pluriel(m.nb180, "180", "180")].filter(Boolean).join(" · ")}</p></Deplier>}
  </>);
};

export const Palmares = ({ c }) => {
  const p = usePalmares(c), [dit, setDit] = useState(null), [enCours, envoyer] = useEnvoi(), autre = sousEcran(c);
  if (autre) return autre;
  if (c.sous === "points") return <Ecran titre="Classement par points" ou={c.tournoi.nom} onRetour={c.fermer} focus><Points c={c} p={p}/></Ecran>;
  const partager = async () => {
    const texte = texteResultats(c.tournoi, p), url = lienTournoi(c.tournoi.id);
    if (typeof navigator.share === "function") { try { await navigator.share({ title: c.tournoi.nom, text: texte, url }); return; } catch (e) { if (e?.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(`${texte}\n${url}`); setDit("Résultats copiés : colle-les dans un message."); } catch { setDit("Le partage n'est pas possible sur cet appareil."); }
  };
  return (
    <Ecran titre="Palmarès" ou={c.tournoi.nom} onRetour={c.onRetour} outils={c.outils} bas={<Action onClick={partager}>Partager les résultats</Action>}>
      <CorpsPalmares c={c} p={p}/>
      <div className="tn-liste large">
        <Rangee cible="points" image="tp-tableau" titre="Classement par points" sous="Voir le détail du barème" action="Voir" onClick={() => c.ouvrir("points")}/>
        {c.matchs.some(c.dansTableau) && <Rangee cible="arbre" image="tp-duel" titre="Le tableau final" sous="Tour par tour" action="Voir" onClick={() => c.ouvrir("arbre")}/>}
        <Rangee cible="matchs" image="tp-cibles" titre="Tous les matchs" sous={pluriel(p.joues, "match terminé", "matchs terminés")} action="Voir" onClick={() => c.ouvrir("matchs")}/>
        <Rangee cible="poules" image="tp-tirage" titre="Les poules" sous="Classements et scores" action="Voir" onClick={() => c.ouvrir("poules")}/>
      </div>
      {c.moi && <p className="tn-note lien">Envie de remettre ça ?<button type="button" className="tn-lien" disabled={enCours} onClick={() => envoyer(c.rejouer)}>{enCours ? "Création…" : doublettes(c)}</button></p>}
      <p role="status" className="tn-etat" style={{ minHeight: 20 }}>{dit}</p>
    </Ecran>
  );
};
const doublettes = (c) => `Rejouer avec les mêmes ${c.doublette ? "équipes" : "joueurs"}`;
