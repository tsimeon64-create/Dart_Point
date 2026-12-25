// ── BADGES ET EXPÉRIENCE ───────────────────────────────────────────────────────
import { Check, Lock, Medal } from "lucide-react";
import { ALL_BADGES, BADGE_CATS, BadgeVisual, getNiveauXP } from "../AppJoueurs";
import { EMOJI_ICON } from "../icons";
import { Attente, Panne, Section } from "./Composants";
import { compte, nombre } from "./formats.js";

const nomFamille = (label) => label.replace(/^[^\p{L}]+/u, "");   // sans l'emoji du début

// Badge sans illustration : une icône de l'application, jamais un émoji.
const IconeBadge = ({ b, ok }) => { const I = EMOJI_ICON[b.emoji] || Medal; return <I size={44} strokeWidth={1.8} color={ok ? "var(--rf-dore)" : "var(--rf-second)"}/>; };

export const PanneauBadges = ({ joueur, lecture, estMoi, onJouer }) => {
  if (lecture.etat === "charge") return <Attente hauteurs={[120, 260, 260]} texte="Chargement des badges…"/>;
  if (lecture.etat === "erreur") return <Panne texte="Impossible de charger les badges." onReessayer={lecture.relire}/>;
  const { valeurs, acquis } = lecture.valeur, faits = new Set(acquis), x = getNiveauXP(joueur.xp || 0);
  return (
    <div className="pf-col">
      <Section titre={`Niveau ${nombre(x.niveau)} · ${x.titre}`}>
        <p style={{ fontWeight: 700 }}>{nombre(x.xp)} XP {estMoi ? "gagnés" : "au total"}</p>
        <div className="pf-jauge doree" role="progressbar" aria-label="Progression vers le prochain niveau" aria-valuemin={0} aria-valuemax={100} aria-valuenow={x.progres}><span style={{ width: `${x.progres}%` }}/></div>
        <p className="pf-leg">{x.palierProchain == null ? "Niveau le plus haut atteint" : `Encore ${nombre(x.restant)} XP pour le niveau ${nombre(x.niveau + 1)}${x.prochainTitre !== x.titre ? ` · ${x.prochainTitre}` : ""}`}</p>
      </Section>
      <Section titre={`${compte(acquis.length, "badge")} sur ${nombre(ALL_BADGES.length)}`}
        note={acquis.length ? "Un badge acquis ne se perd jamais." : estMoi ? "Aucun badge pour l'instant. Le premier arrive dès ton premier match." : "Aucun badge pour l'instant."}>
        {!acquis.length && estMoi && <button type="button" className="rf-bouton plein" onClick={onJouer}>Jouer ma première partie</button>}
      </Section>
      {BADGE_CATS.map((c) => {
        const liste = ALL_BADGES.filter((b) => b.cat === c.id);
        return (
          <Section key={c.id} titre={nomFamille(c.label)} note={`${nombre(liste.filter((b) => faits.has(b.id)).length)} sur ${nombre(liste.length)}`}>
            <ul className="pf-badges">
              {liste.map((b) => {
                const ok = faits.has(b.id), n = Math.max(0, Number(b.val(valeurs)) || 0);
                return (
                  <li key={b.id} className={ok ? "acquis" : ""}>
                    <span className="pf-badge-img" aria-hidden="true"><BadgeVisual b={b} size={84} unlocked={ok} secours={<IconeBadge b={b} ok={ok}/>}/></span>
                    <b>{b.nom}</b><span className="pf-mini">{b.desc}</span>
                    <span className="pf-badge-etat">{ok ? <><Check size={14} strokeWidth={3} aria-hidden="true" style={{ verticalAlign: -2 }}/> Acquis</>
                      : <><Lock size={13} aria-hidden="true" style={{ verticalAlign: -2 }}/> Verrouillé{b.seuil > 1 && <span style={{ display: "block" }}>{nombre(n)} sur {nombre(b.seuil)}</span>}</>}</span>
                  </li>
                );
              })}
            </ul>
          </Section>
        );
      })}
    </div>
  );
};
