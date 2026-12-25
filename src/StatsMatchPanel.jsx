import { useState } from "react";
import { nombre } from "./profil/formats.js";
import { statsDepuisManches, statsParMancheDepuisDetail, first9DepuisManches } from "./statsMatch";

// ── LA FICHE DE STATS D'UN MATCH (Comptoir + historique du profil) ───────────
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
export const PanneauStatsMatch = ({ manches = [], stats = null, nomA, nomB, couleurA = "#22c55e", couleurB = "#94a3b8", profil = false }) => {
  // Dans les profils : textes plus grands, boutons de 44 px, mots français, pas d'émoji.
  const T = profil ? { valeur: 15, petite: 15, nom: 13, petitNom: 13, titre: 14, bouton: 14, haut: 44, gris: "#C9C6C1" } : { valeur: 13, petite: 12.5, nom: 10.5, petitNom: 10, titre: 12, bouton: 11.5, haut: 0, gris: "#64748b" };
  const griserOnglet = profil ? "#C9C6C1" : "#94a3b8", fermeture = profil ? "Réussite en fermeture" : "Checkout";
  if (profil) { couleurA = "#FFF3D9"; couleurB = "#C9C6C1"; }
  const [onglet, setOnglet] = useState("match");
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

  const espace = profil ? " " : "", ecrire = (n) => (!n ? null : profil ? nombre(n, 1) : n);
  const mots = profil ? { f9: "Moyenne des 9 premières", keep: "Manches gagnées en commençant", brk: "Manches gagnées sans commencer" } : { f9: "First 9", keep: "Keep", brk: "Break" };
  const val = (o, f) => { const v = f(o || {}); return (v === null || v === undefined || v === "") ? "—" : v; };
  const pourcent = (o) => (o && o.total ? `${Math.round(o.pct)}${espace}% (${o.gagnes}/${o.total})` : null);
  const Ligne = ({ label, lire, a, b, petit = false }) => (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 118px 1fr", alignItems: "center", padding: petit ? "5px 0" : "6px 0", borderBottom: "1px solid #ffffff0d" }}>
      <div style={{ textAlign: "right", fontSize: petit ? T.petite : T.valeur, fontWeight: 700, color: "#e2e8f0" }}>{val(a, lire)}</div>
      <div style={{ textAlign: "center", fontSize: petit ? T.petitNom : T.nom, color: T.gris }}>{label}</div>
      <div style={{ textAlign: "left", fontSize: petit ? T.petite : T.valeur, fontWeight: 700, color: "#e2e8f0" }}>{val(b, lire)}</div>
    </div>
  );
  const EnTete = () => (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 118px 1fr", marginBottom: 5 }}>
      <div style={{ textAlign: "right", fontWeight: 800, fontSize: T.titre, overflowWrap: "anywhere", color: couleurA }}>{nomA}</div>
      <div />
      <div style={{ textAlign: "left", fontWeight: 800, fontSize: T.titre, overflowWrap: "anywhere", color: couleurB }}>{nomB}</div>
    </div>
  );

  // Les tranches de volées, mêmes libellés dans les deux onglets.
  // « <30 » et « 26 » d'abord : les petites volées, qui parlent à tout le monde.
  const TRANCHES = [["<30", (o) => o.moins30], ["26", (o) => o.n26],
    ["60+", (o) => o.p60], ["80+", (o) => o.p80], ["100+", (o) => o.p100],
    ["120+", (o) => o.p120], ["140+", (o) => o.p140], ["170+", (o) => o.p170], ["180", (o) => o.p180]];
  const incomplet = sa.first9 === null || sa.first9 === undefined;

  return (
    <div style={{ marginTop: 10, background: "#0b0b12", border: "1px solid #ffffff12", borderRadius: 12, padding: "12px 14px" }}>
      <div style={{ display: "flex", gap: 6, marginBottom: 12, background: "#15151c", borderRadius: 10, padding: 4, border: "1px solid #ffffff10" }}>
        {[["match", profil ? "Match" : "🏆 Match"], ["manches", profil ? "Manche par manche" : "🎯 Manche par manche"]].map(([cle, libelle]) => {
          const actif = onglet === cle;
          return (
            <button key={cle} type="button" aria-pressed={actif} onClick={() => setOnglet(cle)} style={{ flex: 1, background: actif ? "#fbbf24" : "transparent",
              color: actif ? "#0f0f0f" : griserOnglet, WebkitTextFillColor: actif ? "#0f0f0f" : griserOnglet, minHeight: T.haut,
              border: "none", borderRadius: 8, padding: "7px 4px", fontWeight: 800, fontSize: T.bouton, cursor: "pointer", touchAction: "manipulation" }}>{libelle}</button>
          );
        })}
      </div>

      {onglet === "match" ? (<>
        <EnTete />
        <Ligne label="Manches" lire={(o) => o.manchesGagnees} a={sa} b={sb2} />
        <Ligne label="Moyenne" lire={(o) => ecrire(o.moyenne)} a={sa} b={sb2} />
        <Ligne label={mots.f9} lire={(o) => ecrire(o.first9)} a={sa} b={sb2} />
        <Ligne label="Fléchettes" lire={(o) => o.flechettes || null} a={sa} b={sb2} />
        <Ligne label="Volées" lire={(o) => o.volees || null} a={sa} b={sb2} />
        <Ligne label="Meilleure volée" lire={(o) => o.meilleureVolee || null} a={sa} b={sb2} />
        {TRANCHES.map(([label, lire]) => <Ligne key={label} label={label} lire={lire} a={sa} b={sb2} />)}
        <Ligne label="Plus gros finish" lire={(o) => o.highFinish || null} a={sa} b={sb2} />
        <Ligne label="Finishs 100+" lire={(o) => o.finishs100} a={sa} b={sb2} />
        <Ligne label="Meilleure manche" lire={(o) => (o.meilleureManche ? `${o.meilleureManche} fléch.` : null)} a={sa} b={sb2} />
        <Ligne label="Pire manche" lire={(o) => (o.pireManche ? `${o.pireManche} fléch.` : null)} a={sa} b={sb2} />
        <Ligne label={fermeture} lire={(o) => (o.checkout && o.checkout.tentatives ? `${Math.round(o.checkout.pct)}${espace}% (${o.checkout.reussis}/${o.checkout.tentatives})` : null)} a={sa} b={sb2} />
        <Ligne label={mots.keep} lire={(o) => pourcent(o.keep)} a={sa} b={sb2} />
        <Ligne label={mots.brk} lire={(o) => pourcent(o.brk)} a={sa} b={sb2} />
        {incomplet && (
          <div style={{ fontSize: T.nom, color: T.gris, marginTop: 9, lineHeight: 1.5 }}>
            {profil ? "La moyenne des 9 premières fléchettes, les volées à 120 et 170 et plus, et qui commençait chaque manche" : "First 9, 120+, 170+, Keep et Break"} n&apos;étaient pas enregistrés pour cette partie :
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
                  color: actif ? "#fbbf24" : griserOnglet, WebkitTextFillColor: actif ? "#fbbf24" : griserOnglet, minHeight: T.haut,
                  borderRadius: 8, padding: "7px 6px", fontWeight: 800, fontSize: T.bouton, cursor: "pointer", touchAction: "manipulation" }}>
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
              <div style={{ fontSize: profil ? 14 : 11, fontWeight: 800, color: "#fbbf24", marginBottom: 7, textAlign: "center" }}>
                Manche {idxSel + 1} — gagnée par {m.winner || "?"}
              </div>
              <EnTete />
              <Ligne petit label="Moyenne" lire={(o) => ecrire(o.moyenne)} a={ma} b={mb} />
              <Ligne petit label={mots.f9} lire={(o) => ecrire(o.first9)} a={ma} b={mb} />
              <Ligne petit label="Fléchettes" lire={(o) => o.flechettes || null} a={ma} b={mb} />
              <Ligne petit label="Volées" lire={(o) => o.volees || null} a={ma} b={mb} />
              <Ligne petit label="Meilleure volée" lire={(o) => o.meilleureVolee || null} a={ma} b={mb} />
              {TRANCHES.map(([label, lire]) => <Ligne petit key={label} label={label} lire={lire} a={ma} b={mb} />)}
              <Ligne petit label={fermeture} lire={(o) => (o.checkout && o.checkout.tentatives ? `${o.checkout.reussis}/${o.checkout.tentatives}` : null)} a={ma} b={mb} />
              <Ligne petit label="Fin de manche" lire={(o) => (o.finish ? `finish ${o.finish}` : (o.reste ? `reste ${o.reste}` : null))} a={ma} b={mb} />
            </div>
          );
        })()}
      </>)}
    </div>
  );
};
