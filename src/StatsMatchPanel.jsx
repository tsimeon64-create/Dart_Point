import { useState } from "react";
import { nombre } from "./profil/formats.js";
import { BANDES, statsDepuisManches, statsParMancheDepuisDetail, first9DepuisManches } from "./statsMatch";

// ── LA FICHE DE STATS D'UN MATCH (fin de match, Comptoir, historique du profil) ──
// Deux onglets : « Match » (toute la partie) et « Manche par manche » (une manche à la fois,
// choisie avec des boutons). Les mêmes lignes dans les deux cas.
//   stats : déjà calculé et rangé avec la partie (matchs récents) — sauf le First 9, repris du
//   détail des manches ; sinon on recalcule ce qu'on peut à partir du détail des manches — ce
//   qui demande les volées (First 9, 120+, 170+) ou de savoir qui a commencé (keep/break) reste
//   « — » sur les vieilles parties, et s'affiche normalement sur les nouvelles.
//   Manche par manche : TOUJOURS le détail de chaque manche, enregistré à la fin de la manche sur
//   ses vraies volées. Les chiffres « statsManches » rangés avec les cartes publiées jusqu'en
//   novembre 2026 étaient souvent décalés d'une manche à l'autre (volées redécoupées au mauvais
//   endroit) : on ne les lit plus, la carte se corrige donc toute seule.
//   vue : "match" ou "manches" quand l'écran a déjà ses propres onglets (cartes du Comptoir) ; sans elle, les deux onglets sont ici.
// couleurA / couleurB : la couleur des noms, celle des places à la fin d'un match.
const GRIS = "#C9C6C1", COLONNES = { display: "grid", gridTemplateColumns: "1fr 118px 1fr" };
// Les petites volées d'abord, qui parlent à tout le monde ; puis les tranches, avec les mots de statsMatch.js.
const TRANCHES = [["Moins de 30", (o) => o.moins30], ["26 exactement", (o) => o.n26], ...BANDES.map((b) => [b.label, (o) => o[b.cle]])];
const val = (o, f) => { const v = f(o || {}); return v === null || v === undefined || v === "" ? "—" : v; };
const moyenne = (n) => (n ? nombre(n, 1) : null);
const pourcent = (o) => (o && o.total ? `${Math.round(o.pct)} % (${o.gagnes}/${o.total})` : null);
// Les rôles font lire ces lignes comme un tableau : chaque chiffre est annoncé avec son joueur et sa mesure.
const Ligne = ({ label, lire, a, b }) => (
  <div role="row" style={{ ...COLONNES, alignItems: "center", padding: "6px 0", borderBottom: "1px solid #ffffff0d" }}>
    <div role="cell" style={{ textAlign: "right", fontSize: 15, fontWeight: 700, color: "#e2e8f0" }}>{val(a, lire)}</div>
    <div role="rowheader" style={{ textAlign: "center", fontSize: 13, color: GRIS }}>{label}</div>
    <div role="cell" style={{ textAlign: "left", fontSize: 15, fontWeight: 700, color: "#e2e8f0" }}>{val(b, lire)}</div>
  </div>
);
const EnTete = ({ nomA, nomB, couleurA, couleurB }) => (
  <div role="row" style={{ ...COLONNES, marginBottom: 5 }}>
    <div role="columnheader" style={{ textAlign: "right", fontWeight: 800, fontSize: 14, overflowWrap: "anywhere", color: couleurA }}>{nomA}</div>
    <div role="cell" />
    <div role="columnheader" style={{ textAlign: "left", fontWeight: 800, fontSize: 14, overflowWrap: "anywhere", color: couleurB }}>{nomB}</div>
  </div>
);

export const PanneauStatsMatch = ({ manches = [], stats = null, nomA, nomB, couleurA = "#FFF3D9", couleurB = GRIS, vue = null }) => {
  const [choisi, setOnglet] = useState("match"), onglet = vue || choisi;
  const [mancheSel, setMancheSel] = useState(0);
  if (!Array.isArray(manches) || manches.length === 0) return null;

  const rangees = Array.isArray(stats) && stats.length >= 2;
  const depuisDetail = statsDepuisManches(manches, [nomA, nomB]);
  const duoBrut = rangees ? stats : depuisDetail;
  // Deux chiffres des stats rangées avec la carte sont repris du détail des manches, exact :
  //  - le First 9 (même défaut de découpage des volées que « Manche par manche ») ;
  //  - keep / break quand chaque manche dit qui l'a commencée : sur les cartes contre un bot,
  //    ils étaient inversés quand celui qui avait commencé la 1re manche perdait.
  const departsConnus = manches.every((m) => m && m.starter);
  const duo = duoBrut.map((s) => {
    if (!s || !rangees) return s;
    const f9 = first9DepuisManches(manches, s.nom);
    const d = depuisDetail.find((x) => x && x.nom === s.nom);
    return { ...s, ...(f9 != null ? { first9: f9 } : {}), ...(departsConnus && d ? { keep: d.keep, brk: d.brk } : {}) };
  });
  const sa = duo.find((x) => x && x.nom === nomA) || duo[0] || {};
  const sb2 = duo.find((x) => x && x.nom === nomB) || duo[1] || {};
  const parManche = statsParMancheDepuisDetail(manches, [nomA, nomB]);
  const idxSel = Math.min(Math.max(0, mancheSel), manches.length - 1);

  const enTete = <EnTete nomA={nomA} nomB={nomB} couleurA={couleurA} couleurB={couleurB} />;
  const incomplet = sa.first9 === null || sa.first9 === undefined;

  return (
    <div style={{ marginTop: vue ? 0 : 10, background: "#0b0b12", border: "1px solid #ffffff12", borderRadius: 12, padding: "12px 14px" }}>
      {!vue && <div style={{ display: "flex", gap: 6, marginBottom: 12, background: "#15151c", borderRadius: 10, padding: 4, border: "1px solid #ffffff10" }}>
        {[["match", "Match"], ["manches", "Manche par manche"]].map(([cle, libelle]) => {
          const actif = onglet === cle;
          return (
            <button key={cle} type="button" aria-pressed={actif} onClick={() => setOnglet(cle)} style={{ flex: 1, background: actif ? "#fbbf24" : "transparent",
              color: actif ? "#0f0f0f" : GRIS, WebkitTextFillColor: actif ? "#0f0f0f" : GRIS, minHeight: 44,
              border: "none", borderRadius: 8, padding: "7px 4px", fontWeight: 800, fontSize: 14, cursor: "pointer", touchAction: "manipulation" }}>{libelle}</button>
          );
        })}
      </div>}

      {onglet === "match" ? (<>
        <div role="table" aria-label="Chiffres du match">
          {enTete}
          <Ligne label="Manches" lire={(o) => o.manchesGagnees} a={sa} b={sb2} />
          <Ligne label="Moyenne" lire={(o) => moyenne(o.moyenne)} a={sa} b={sb2} />
          <Ligne label="Moyenne des 9 premières fléchettes" lire={(o) => moyenne(o.first9)} a={sa} b={sb2} />
          <Ligne label="Fléchettes" lire={(o) => o.flechettes || null} a={sa} b={sb2} />
          <Ligne label="Volées" lire={(o) => o.volees || null} a={sa} b={sb2} />
          <Ligne label="Meilleure volée" lire={(o) => o.meilleureVolee || null} a={sa} b={sb2} />
          {TRANCHES.map(([label, lire]) => <Ligne key={label} label={label} lire={lire} a={sa} b={sb2} />)}
          <Ligne label="Meilleure sortie" lire={(o) => o.highFinish || null} a={sa} b={sb2} />
          <Ligne label="Sorties à 100 et plus" lire={(o) => o.finishs100} a={sa} b={sb2} />
          <Ligne label="Meilleure manche" lire={(o) => (o.meilleureManche ? `${o.meilleureManche} fléch.` : null)} a={sa} b={sb2} />
          <Ligne label="Pire manche" lire={(o) => (o.pireManche ? `${o.pireManche} fléch.` : null)} a={sa} b={sb2} />
          <Ligne label="Réussite en fermeture" lire={(o) => (o.checkout && o.checkout.tentatives ? `${Math.round(o.checkout.pct)} % (${o.checkout.reussis}/${o.checkout.tentatives})` : null)} a={sa} b={sb2} />
          <Ligne label="Manches gagnées en commençant" lire={(o) => pourcent(o.keep)} a={sa} b={sb2} />
          <Ligne label="Manches gagnées sans commencer" lire={(o) => pourcent(o.brk)} a={sa} b={sb2} />
        </div>
        {incomplet && (
          <div style={{ fontSize: 13, color: GRIS, marginTop: 9, lineHeight: 1.5 }}>
            La moyenne des 9 premières fléchettes, les volées de 120 à 139 et de 170 à 179, et qui commençait chaque manche n&apos;étaient pas enregistrés pour cette partie :
            ils apparaissent sur les matchs joués à partir d&apos;octobre 2026.
          </div>
        )}
      </>) : (<>
        {manches.length > 1 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
            {manches.map((m, i) => {
              const actif = i === idxSel;
              return (
                <button key={i} type="button" aria-pressed={actif} onClick={() => setMancheSel(i)} style={{ flex: "1 1 auto", minWidth: 78,
                  background: actif ? "#fbbf2422" : "#15151c", border: `1px solid ${actif ? "#fbbf2488" : "#ffffff12"}`,
                  color: actif ? "#fbbf24" : GRIS, WebkitTextFillColor: actif ? "#fbbf24" : GRIS, minHeight: 44,
                  borderRadius: 8, padding: "7px 6px", fontWeight: 800, fontSize: 14, cursor: "pointer", touchAction: "manipulation" }}>
                  Manche {i + 1}
                </button>
              );
            })}
          </div>
        )}
        {(() => {
          const m = manches[idxSel] || {};
          const duoM = parManche[idxSel] || [];
          const ma = duoM.find((x) => x && x.nom === nomA) || duoM[0] || {};
          const mb = duoM.find((x) => x && x.nom === nomB) || duoM[1] || {};
          return (
            <div style={{ background: "#0f0f17", border: "1px solid #ffffff0d", borderRadius: 10, padding: "10px 12px" }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#fbbf24", marginBottom: 7, textAlign: "center" }}>
                Manche {idxSel + 1} — gagnée par {m.winner || "?"}
              </div>
              <div role="table" aria-label={`Chiffres de la manche ${idxSel + 1}`}>
                {enTete}
                <Ligne label="Moyenne" lire={(o) => moyenne(o.moyenne)} a={ma} b={mb} />
                <Ligne label="Moyenne des 9 premières fléchettes" lire={(o) => moyenne(o.first9)} a={ma} b={mb} />
                <Ligne label="Fléchettes" lire={(o) => o.flechettes || null} a={ma} b={mb} />
                <Ligne label="Volées" lire={(o) => o.volees || null} a={ma} b={mb} />
                <Ligne label="Meilleure volée" lire={(o) => o.meilleureVolee || null} a={ma} b={mb} />
                {TRANCHES.map(([label, lire]) => <Ligne key={label} label={label} lire={lire} a={ma} b={mb} />)}
                <Ligne label="Réussite en fermeture" lire={(o) => (o.checkout && o.checkout.tentatives ? `${o.checkout.reussis}/${o.checkout.tentatives}` : null)} a={ma} b={mb} />
                <Ligne label="Fin de manche" lire={(o) => (o.finish ? `sortie ${o.finish}` : (o.reste ? `reste ${o.reste}` : null))} a={ma} b={mb} />
              </div>
            </div>
          );
        })()}
      </>)}
    </div>
  );
};
