// ── DUELS : MON BILAN CONTRE CHACUN ────────────────────────────────────────────
import { useMemo } from "react";
import { Swords, User } from "lucide-react";
import { pageDuel } from "../duel/pages.js";
import { Deplier, Lignes, Pastille, Segments, VoirPlus } from "../profil/Composants";
import { compte, dateCourte, nombre, pourcent } from "../profil/formats.js";
import { pageJoueur } from "../profil/liens.js";
import { useEtatEcran } from "../profil/memoire.js";
import { bilanRivaux, enTete } from "./calculs.js";
import { Avant, Carte, Ecart, Grand, LigneMatch, Liste } from "./Pieces";

const PAR_PAGE = 10;
// Du plus ancien au plus récent, comme sur « Mon profil ».
const Forme = ({ vues }) => <span className="pf-suite">{vues.slice(0, 5).reverse().map((v) => <Pastille key={v.id} gagne={v.gagne}/>)}<span className="rf-cache">{vues.slice(0, 5).map((v) => (v.gagne ? "victoire" : "défaite")).join(", ")}, en commençant par le dernier match</span></span>;

// Un compte supprimé n'a plus d'identifiant : son nom reste, sans lien ni revanche.
export const ActionsRival = ({ id, pseudo, setPage }) => (id
  ? <div className="st-duo">
    <button type="button" className="du-contour" onClick={() => setPage(pageJoueur(id))}><User size={20} aria-hidden="true"/><span>Voir le profil<span className="rf-cache"> de {pseudo}</span></span></button>
    <button type="button" className="du-contour violet" onClick={() => setPage(pageDuel(id))}><Swords size={20} aria-hidden="true"/><span>Prendre ma revanche<span className="rf-cache"> contre {pseudo}</span></span></button>
  </div> : <p className="pf-mini">Ce compte n'existe plus : pas de profil à ouvrir.</p>);

const Rival = ({ r, ouvert, onBascule, variations, onOuvrir, setPage }) => (
  <li className="pf-carte st-rival">
    <Deplier ouvert={ouvert} onBascule={onBascule} titre={<span className="st-rival-tete"><span className="st-qui"><b>{r.pseudo}</b><small>{compte(r.vues.length, "match")} · {compte(r.victoires, "victoire")}, {compte(r.defaites, "défaite")}</small></span><Forme vues={r.vues}/></span>}>
      {ouvert && <><Liste>{r.vues.map((v) => <LigneMatch key={v.id} v={v} variation={variations[v.id]} onOuvrir={onOuvrir}/>)}</Liste><ActionsRival id={r.id} pseudo={r.pseudo} setPage={setPage}/></>}
    </Deplier>
  </li>
);

// Plus de trois à égalité : une liste de noms ne dirait plus rien.
const noms = (t, setPage) => (!t ? null : t.liste.length > 3 ? `${nombre(t.liste.length)} à égalité`
  : t.liste.map((r, i) => <span key={r.cle}>{i > 0 && ", "}{r.id ? <button type="button" className="pf-lien soul neutre serre" onClick={() => setPage(pageJoueur(r.id))}>{r.pseudo}</button> : r.pseudo}</span>));

export const OngletDuels = ({ ctx, vide }) => {
  const { page, s, e, f, variations, mvts, setPage, ouvrir } = ctx;
  const [vue, setVue] = useEtatEcran(page, "duels-vue", "rivaux"), [ouvert, setOuvert] = useEtatEcran(page, "rival", null), [n, setN] = useEtatEcran(page, "duels-n", PAR_PAGE);
  const rivaux = useMemo(() => bilanRivaux(s.vues), [s.vues]);
  if (vide) return vide;
  const plus = (f, mini) => enTete(rivaux, f, mini), principal = plus((r) => r.vues.length, 2), battu = plus((r) => r.victoires, 2), bourreau = plus((r) => r.defaites, 2);
  const invaincu = rivaux.filter((r) => r.vues.length >= 5 && !r.defaites).length, liste = vue === "rivaux" ? rivaux : s.vues;
  return (
    <div className="st-cols">
      <div className="pf-col">
        <Carte titre="Mes résultats" image="duels">
          <Grand valeur={pourcent(s.tauxVictoire)} nom="de victoires"><Ecart v={e?.victoires} unite="pts"/></Grand>
          <Avant precedents={f.precedents} ecarts={[e?.victoires]}/>
          <p>{compte(s.victoires, "victoire")} et {compte(s.defaites, "défaite")}</p>
          <p className="pf-mini">Les matchs abandonnés, contestés ou annulés ne comptent pas.</p>
          <div className="pf-entre"><span className="pf-leg">Forme récente{s.vues[0]?.date ? `, jusqu'au ${dateCourte(s.vues[0].date)}` : ""}</span><Forme vues={s.vues}/></div>
        </Carte>
        <Carte titre="Mes rivaux">
          <Lignes lignes={[
            ["Rival principal", noms(principal, setPage), principal && compte(principal.n, "match")],
            ["Le plus battu", noms(battu, setPage), battu && compte(battu.n, "victoire")],
            ["Gagne le plus contre toi", noms(bourreau, setPage), bourreau && compte(bourreau.n, "défaite")],
            ["Adversaires rencontrés", nombre(rivaux.length)], ["Adversaires battus", nombre(rivaux.filter((r) => r.victoires).length)],
            ["Jamais perdu contre", invaincu > 0 && compte(invaincu, "joueur"), "au moins 5 matchs ensemble"],
          ]}/>
        </Carte>
      </div>
      <div className="pf-col">
        <Segments nom="Classer les duels" liste={[["rivaux", "Par adversaire"], ["matchs", "Tous les matchs"]]} actif={vue} onChange={(v) => { setVue(v); setN(PAR_PAGE); }}/>
        {mvts.etat === "erreur" && <p className="pf-mini" role="status">Les DRIX gagnés ou perdus n'ont pas pu être chargés. <button type="button" className="pf-lien serre" onClick={mvts.relire}>Réessayer</button></p>}
        {vue === "rivaux"
          ? <ul className="st-liste st-rivaux">{rivaux.slice(0, n).map((r) => <Rival key={r.cle} r={r} ouvert={ouvert === r.cle} onBascule={(o) => setOuvert(o ? r.cle : null)} variations={variations} onOuvrir={ouvrir} setPage={setPage}/>)}</ul>
          : <div className="pf-carte"><Liste>{s.vues.slice(0, n).map((v) => <LigneMatch key={v.id} v={v} variation={variations[v.id]} onOuvrir={ouvrir}/>)}</Liste></div>}
        <VoirPlus reste={liste.length - n} onClick={() => setN(n + PAR_PAGE)}/>
      </div>
    </div>
  );
};
