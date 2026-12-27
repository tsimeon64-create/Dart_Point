// ── FINITIONS ──────────────────────────────────────────────────────────────────
// Deux mesures qui n'ont pas la même origine : la réussite vient des matchs de la période ; les doubles
// viennent d'un compteur sans date (duels, parties libres, bot). Elles sont dans deux cartes, et c'est écrit.
import { useMemo } from "react";
import { ChevronRight, Flag } from "lucide-react";
import { CibleDoubles, ORDRE_CIBLE } from "../duel/CibleDoubles";
import { enToutesLettres, nomDouble } from "../duel/regles.js";
import { Attente, Lignes, Panne } from "../profil/Composants";
import { accord, compte, dateLongue, nombre, pourcent } from "../profil/formats.js";
import { useEtatEcran } from "../profil/memoire.js";
import { sortiesFrequentes } from "../profil/statsJoueur.js";
import { Decor, Illustration } from "../refonte/Illustration";
import { records, sortiesDatees } from "./calculs.js";
import { Objectif } from "./Coach";
import { Avant, Barre, Carte, Ecart, Grand, LigneRecord, Liste } from "./Pieces";

const TOUS = [...ORDRE_CIBLE.map(String).sort((a, b) => a - b), "B"];
const VISIBLES = 3;
const pageExercice = (cle) => `horloge-double-${cle === "B" ? 50 : cle}`;

// La cible, la liste et l'exercice montrent toujours le même double.
export const OngletFinitions = ({ ctx, vide }) => {
  const { page, s, e, pseudo, sorties, resetAt, objectif, setPage, ouvrir } = ctx, f = s.fermeture;
  const [voulu, setVoulu] = useEtatEcran(page, "double", null), [tous, setTous] = useEtatEcran(page, "doubles-tous", false);
  const compteur = useMemo(() => sorties.valeur || {}, [sorties.valeur]), so = useMemo(() => sortiesFrequentes(compteur), [compteur]);
  const r = useMemo(() => records(s.vues, pseudo), [s.vues, pseudo]), datees = useMemo(() => sortiesDatees(s.vues, pseudo), [s.vues, pseudo]);
  const nb = (cle) => Number(compteur[cle]) || 0, notes = so ? so.liste.map((x) => x.cle) : [], complete = [...notes, ...TOUS.filter((c) => !notes.includes(c))];
  // À égalité, aucun double n'est choisi d'avance : ce serait en faire un favori.
  const choisi = voulu || (so?.premiers.length === 1 ? so.premiers[0].cle : null), courte = notes.slice(0, VISIBLES), maxi = so ? so.liste[0].n : 1;
  const lignes = tous ? complete : choisi && !courte.includes(choisi) ? [...courte, choisi] : courte, lu = sorties.etat === "ok";
  const depuis = resetAt > 0 ? `depuis ta remise à zéro du ${dateLongue(resetAt)}` : "sur tout ton historique";
  return (
    <div className="st-cols">
      <div className="pf-col">
        {vide || <section className="pf-carte st-carte" aria-labelledby="st-reussite">
          <h2 id="st-reussite" className="rf-cache">Réussite en finition</h2>
          <div className="st-reussite"><Illustration nom="finitions" sizes="72px"/>
            {f.essais > 0 ? <div><Grand valeur={nombre(f.conclues)} nom={accord(f.conclues, "sortie réussie", "sorties réussies")}/>
              <p>sur {compte(f.essais, "volée jouée", "volées jouées")} à portée de sortie · <b>{pourcent(f.taux)}</b> <Ecart v={e?.sortie} unite="pts"/></p></div>
              : <p className="pf-leg">Aucune volée à portée de sortie n'est enregistrée sur ces matchs : pas de pourcentage, plutôt qu'un faux 0 %.</p>}
          </div>
          <Avant precedents={ctx.f.precedents} ecarts={[e?.sortie]}/>
          <p className="pf-mini">À portée de sortie : il te restait 170 ou moins, avec une sortie possible. On compte des volées, pas des fléchettes. Une volée nulle compte, un bust ne compte pas.</p>
        </section>}
        <div className="st-cible"><Decor className="st-decor" sizes="(min-width: 900px) 700px, 900px"/><CibleDoubles nom="Choisis un double : la liste et l'exercice suivent" choisi={choisi} onChoisir={setVoulu} compte={compteur}/></div>
      </div>
      <div className="pf-col">
        <Carte titre="Sorties réussies par double" icone={Flag} classe="st-doubles">
          {sorties.etat === "erreur" ? <Panne texte="Les doubles de sortie n'ont pas pu être chargés." onReessayer={sorties.relire}/>
            : !lu ? <Attente hauteurs={[150]} texte="Chargement des doubles…"/>
              : so ? <p><b>{so.premiers.length > 3 ? `${nombre(so.premiers.length)} doubles à égalité` : so.titre} :</b> {so.texte}</p>
                : <p className="pf-leg">Aucune sortie notée pour l'instant. Le scoreur te demande ton double quand tu finis une manche.</p>}
          {lu && <>
            {lignes.length > 0 && <ul className="st-liste">{lignes.map((cle) => (
              <li key={cle}><button type="button" className="st-double" aria-pressed={cle === choisi} onClick={() => setVoulu(cle)}>
                <b><span aria-hidden="true">{nomDouble(cle)}</span><span className="rf-cache">{enToutesLettres(cle)}</span></b><Barre part={(nb(cle) * 100) / maxi}/><b>{nombre(nb(cle))}<span className="rf-cache"> {accord(nb(cle), "sortie")}</span></b>
              </button></li>))}</ul>}
            <button type="button" className="pf-lien" aria-expanded={tous} onClick={() => setTous(!tous)}>{tous ? "Montrer moins de doubles" : "Voir tous les doubles"}</button>
            <p className="pf-mini">{so ? `${compte(so.total, "sortie notée", "sorties notées")} ${depuis}` : `Compteur tenu ${depuis}`} : duels, parties libres et matchs contre le bot. Ce compteur n'est pas daté : il ne suit pas la période choisie. Il ne dit que les réussites, pas les essais.</p>
            {datees.connues > 0 && <p className="pf-mini">Sur les matchs choisis, le double est noté pour {compte(datees.connues, "sortie")} sur {nombre(datees.total)} : {sortiesFrequentes(datees.compte).liste.map((x) => `${x.nom} (${nombre(x.n)})`).join(", ")}.</p>}
          </>}
        </Carte>
        <section className="pf-carte st-travail" aria-live="polite">
          {choisi ? <><p><b>{enToutesLettres(choisi)}</b>{lu && <span>{nb(choisi) ? compte(nb(choisi), "sortie réussie", "sorties réussies") : "aucune sortie notée"}</span>}</p>
            <button type="button" className="du-action st-action" onClick={() => setPage(pageExercice(choisi))}>Travailler {choisi === "B" ? "le bull" : `le ${nomDouble(choisi)}`}<ChevronRight size={22} aria-hidden="true"/></button></>
            : <p><b>Quel double travailler ?</b><span>Touche-le sur la cible ou dans la liste.</span></p>}
        </section>
        {!vide && (f.total > 0 || f.essais > 0) && <Carte titre="Mes sorties">
          <Liste><LigneRecord nom="Meilleure sortie" r={r.sortie} onOuvrir={ouvrir}/><LigneRecord nom="Le plus de sorties en un match" r={r.sorties} onOuvrir={ouvrir}/></Liste>
          {f.total > 0 && <Lignes lignes={[["Sorties de 100 et plus", nombre(f.centEtPlus), `sur ${compte(f.total, "sortie")}`], ["Sortie moyenne", nombre(f.moyen), "la moyenne des scores que tu as fermés"]]}/>}
          {f.essais > 0 && <Objectif objectif={objectif} f={f}/>}
        </Carte>}
      </div>
    </div>
  );
};
