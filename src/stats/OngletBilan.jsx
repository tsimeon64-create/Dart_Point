// ── BILAN ──────────────────────────────────────────────────────────────────────
import { ChevronRight, CircleDot, Flag, Target, Trophy } from "lucide-react";
import { Blason } from "../classement/Blason";
import { GRADE_MAX, gradeDe, progressionDe } from "../classement/grades.js";
import { VIDE, compte, nombre, pourcent, rangEcrit } from "../profil/formats.js";
import { entre, estCricket } from "./calculs.js";
import { Coach } from "./Coach";
import { Progression } from "./CourbeMatchs";
import { Ecart } from "./Pieces";

// Ce qui est vrai AUJOURD'HUI, quelle que soit la période : c'est écrit, et la carte est à part.
const CarteDrix = ({ joueur, rang, saison, setPage }) => {
  const drix = joueur.drix ?? 1000, grade = gradeDe(drix), p = progressionDe(drix);
  const suite = p.prochain ? `${nombre(p.restant)} DRIX avant ${p.prochain.titre}` : GRADE_MAX;
  const place = rang.etat === "charge" ? "classement en cours de lecture…" : rang.etat === "erreur" ? "classement indisponible pour le moment" : !rang.valeur.position ? "pas encore classé cette saison"
    : `${rangEcrit(rang.valeur.position)} sur ${compte(rang.valeur.total, "joueur classé", "joueurs classés")}, classement national${saison ? `, saison ${saison}` : ""}`;
  return (
    <button type="button" className="pf-carte st-drix" onClick={() => setPage("drix")} aria-label={`${joueur.pseudo}, aujourd'hui : grade ${grade.titre}, ${nombre(drix)} DRIX, ${suite}. ${place}. Ouvrir le classement.`}>
      <Blason grade={grade} size={92} className="st-blason"/>
      <span className="st-nom"><b className={joueur.pseudo.length > 12 ? "long" : ""}>{joueur.pseudo}</b><span>{grade.titre}</span></span>
      <span className="st-total"><b>{nombre(drix)}</b><span>DRIX</span></span>
      <span className="st-jauge"><b>{pourcent(p.pct)}</b><i><i style={{ width: `${p.pct}%` }}/></i></span>
      <span className="st-avant">{suite}</span>
      <span className="st-place"><small>Aujourd'hui : {place}</small><ChevronRight size={18} aria-hidden="true"/></span>
    </button>
  );
};

const Chiffre = ({ icone: Icone, valeur, nom, sur, ecart, onClick }) => (
  <button type="button" className="pf-carte st-chiffre" onClick={onClick}>
    <Icone size={30} aria-hidden="true" className="st-orange"/>
    <span><span className="st-valeurs"><b>{valeur}</b>{ecart}</span><span>{nom}</span>{sur && <small>{sur}</small>}</span>
  </button>
);
const QuatreChiffres = ({ s, e, precedents, mode, aller }) => {
  const m = s.moyVolee, f = s.fermeture, cricket = estCricket(mode), rien = cricket ? "pas en Cricket" : "pas encore mesuré";
  return (
    <div>
      <div className="st-quatre">
        <Chiffre icone={Target} valeur={m ? nombre(m.valeur, 1) : VIDE} nom="Points par volée" sur={!m ? rien : s.scoring.volees > 0 ? `sur ${compte(s.scoring.volees, "volée")}` : `sur ${compte(m.sur, m.unite)}`} ecart={<Ecart v={e?.volee} decimales={1}/>} onClick={() => aller("scores")}/>
        <Chiffre icone={Trophy} valeur={pourcent(s.tauxVictoire)} nom="Victoires" sur={`${nombre(s.victoires)} sur ${compte(s.matchs, "match")}`} ecart={<Ecart v={e?.victoires} unite="pts"/>} onClick={() => aller("duels")}/>
        <Chiffre icone={Flag} valeur={pourcent(f.taux)} nom="Finitions" sur={f.essais ? `${nombre(f.conclues)} sur ${compte(f.essais, "volée")}` : rien} ecart={<Ecart v={e?.sortie} unite="pts"/>} onClick={() => aller("finitions")}/>
        <Chiffre icone={CircleDot} valeur={nombre(f.meilleur)} nom="Meilleure sortie" sur={f.meilleur ? `sur ${compte(f.total, "sortie")}` : rien} onClick={() => aller("finitions")}/>
      </div>
      {precedents && <p className="pf-mini st-sous">Écarts comparés {`aux ${compte(precedents.duels.length, "match")} d'avant, ${entre(precedents.debut, precedents.fin)}`}.</p>}
    </div>
  );
};

export const OngletBilan = ({ ctx, vide }) => {
  const { page, id, joueur, s, avant, e, f, mode, sur, mvts, rang, nomSaison, objectif, pseudo, setPage, aller, ouvrir } = ctx;
  return (
    <div className="st-cols bilan">
      <div className="pf-col">
        <CarteDrix joueur={joueur} rang={rang} saison={nomSaison} setPage={setPage}/>
        {vide || <QuatreChiffres s={s} e={e} precedents={f.precedents} mode={mode} aller={aller}/>}
      </div>
      {!vide && <>
        <Progression page={page} mode={mode} vues={s.vues} avant={avant.vues} mouvements={mvts} pseudo={pseudo} periode={sur} onOuvrir={ouvrir} versDrix={() => aller("records", "st-drix")}/>
        <Coach s={s} id={id} sur={`(${sur})`} objectif={objectif} setPage={setPage}/>
      </>}
    </div>
  );
};
