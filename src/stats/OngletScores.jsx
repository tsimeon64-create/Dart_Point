// ── SCORES ─────────────────────────────────────────────────────────────────────
import { ChartColumn, Info } from "lucide-react";
import { Lignes } from "../profil/Composants";
import { compte, nombre, pourcent } from "../profil/formats.js";
import { moyenneExacte, neufPremieres, records, tranches } from "./calculs.js";
import { Avant, Barre, Carte, Ecart, Grand, LigneRecord, Liste } from "./Pieces";

const positif = (n) => (n > 0 ? nombre(n) : null);

// Une manche dont le nombre de fléchettes est impossible : on dit qu'elle est écartée, et où elle est.
export const Ecartees = ({ s, onOuvrir }) => {
  const l = s.ecartees;
  if (!l.length) return null;
  return (
    <div className="st-info" role="note"><Info size={20} aria-hidden="true"/>
      <div><p>{compte(l.length, "manche écartée", "manches écartées")} des records de moyenne et des moyennes par match : nombre de fléchettes impossible.</p>
        {[...new Set(l.map((x) => x.vue))].slice(0, 3).map((v) => <button key={v.id} type="button" className="pf-lien soul" onClick={() => onOuvrir(v)}>Voir le match contre {v.advPseudo}</button>)}</div>
    </div>
  );
};

export const OngletScores = ({ ctx, vide }) => {
  if (vide) return vide;
  const { s, e, f, pseudo, aller, ouvrir } = ctx, sc = s.scoring, m = s.moyVolee;
  const exacte = moyenneExacte(s.vues, pseudo), neuf = neufPremieres(s.vues, pseudo), t = tranches(s.vues, pseudo), r = records(s.vues, pseudo), haut = t && Math.max(...t.liste.map((x) => x.n));
  // Un total de points n'est écrit que s'il est exact : une manche mal mesurée, et il ne reste que les volées.
  const complet = exacte?.manches === s.manches.detaillees;
  return (
    <div className="st-cols">
      <div className="pf-col">
        <Carte titre="Mes points" image="scoring">
          {m ? <Grand valeur={nombre(m.valeur, 1)} nom="points par volée"><Ecart v={e?.volee} decimales={1}/></Grand> : <p className="pf-leg">Aucune moyenne enregistrée sur ces matchs.</p>}
          {sc.volees > 0 && <p className="pf-leg">{complet ? `${nombre(exacte.points)} points en ${compte(exacte.flechettes, "fléchette")}, ${compte(sc.volees, "volée")}.` : `Sur ${compte(sc.volees, "volée")}.`}
            {complet && exacte.flechettes < 3 * sc.volees && " Une volée finie en 1 ou 2 fléchettes compte pour moins d'une volée dans la moyenne."}</p>}
          <Avant precedents={f.precedents} ecarts={[e?.volee]}/>
          <Lignes lignes={[
            ["Moyenne à 3 fléchettes", exacte && nombre(exacte.valeur, 1), exacte && `Le même calcul, mais au nombre exact de fléchettes : 3 × ${nombre(exacte.points)} points ÷ ${nombre(exacte.flechettes)} fléchettes, sur ${compte(exacte.manches, "manche comptée", "manches comptées")}.`],
            ["9 premières fléchettes", neuf ? nombre(neuf.valeur, 1) : "pas encore mesurées", neuf && `pour 3 fléchettes, sur ${compte(neuf.manches, "manche mesurée", "manches mesurées")}`],
            ["Fléchettes lancées", positif(sc.flechettes), sc.flechettesExactes ? null : "environ : les vieux matchs n'ont que les volées"],
          ]}/>
        </Carte>
        <Carte titre="Mes volées" icone={ChartColumn} note={t ? `${compte(t.volees, "volée")}. Chaque volée est comptée une seule fois.` : null}>
          {t ? <dl className="st-tranches">{t.liste.map((x) => <div key={x.cle}><dt>{x.nom}</dt><dd><Barre part={(x.n * 100) / (haut || 1)}/><b>{nombre(x.n)}</b><small>{x.n > 0 && x.pct < 1 ? "< 1 %" : pourcent(x.pct)}</small></dd></div>)}</dl>
            : <p className="pf-leg">La répartition des volées n'est pas enregistrée pour ces matchs.</p>}
          {t && <p className="pf-mini">« 0 à 59 » contient aussi les volées nulles et les busts.{t.sans > 0 && ` ${compte(t.sans, "manche laissée de côté", "manches laissées de côté")} : toutes les tranches n'y sont pas notées.`}</p>}
        </Carte>
      </div>
      <div className="pf-col">
        <Carte titre="Records de score" note="Sur la même période.">
          <Liste>
            <LigneRecord nom="Meilleure moyenne en une manche" r={r.manche} decimales={1} onOuvrir={ouvrir}/>
            <LigneRecord nom="Meilleure moyenne en un match" r={r.match} decimales={1} onOuvrir={ouvrir}/>
            <LigneRecord nom="Meilleure volée" r={r.volee} onOuvrir={ouvrir}/>
            <LigneRecord nom="Le plus de 180 en un match" r={r.maximums} onOuvrir={ouvrir}/>
            <LigneRecord nom="Le plus de volées à 100 et plus" r={r.cent} onOuvrir={ouvrir}/>
          </Liste>
          <Ecartees s={s} onOuvrir={ouvrir}/>
          <button type="button" className="pf-lien" onClick={() => aller("records")}>Tous mes records</button>
        </Carte>
        {sc.volees > 0 && <Carte titre="Paliers" note="Ici les seuils se cumulent : un 180 compte aussi dans « 100 et plus ».">
          <Lignes lignes={[
            ["Volées à 100 et plus", sc.tauxCent != null && pourcent(sc.tauxCent), `${nombre(sc.cent)} sur ${nombre(sc.voleesCent)} volées mesurées`],
            ["Volées à 140 et plus", sc.tauxCentQuarante != null && pourcent(sc.tauxCentQuarante), `sur ${compte(sc.voleesCentQuarante, "volée mesurée", "volées mesurées")}`],
            ["180", sc.n180 != null && nombre(sc.n180), sc.n180 > 0 ? `${nombre(sc.parManche180, 2)} par manche` : null],
            ["Volées à 26", sc.n26 != null && nombre(sc.n26), sc.taux26 != null && `${pourcent(sc.taux26)} des ${nombre(sc.volees26)} volées mesurées`],
          ]}/>
        </Carte>}
      </div>
    </div>
  );
};
