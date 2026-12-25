// ── INFOS JOUEUR : ce qui n'a pas sa place dans l'en-tête ──────────────────────
import { ageDepuisNaissance, nomDepartement } from "../ffdarts";
import { Lignes, Section } from "./Composants";
import { compte } from "./formats.js";

const CIBLE = { electronique: "Électronique", traditionnel: "Traditionnelle", "les deux": "Électronique et traditionnelle" };
export const InfosJoueur = ({ joueur, carto, bar, asso, ouvrirBar, ouvrirAsso, children }) => {
  const age = ageDepuisNaissance(carto?.date_naissance) ?? joueur.age;
  const lien = (nom, action) => <button type="button" className="pf-lien soul neutre" style={{ minHeight: 32, fontWeight: 800, textAlign: "right" }} onClick={action}>{nom}</button>;
  const lignes = [
    ["Association", asso && lien(asso.nom, () => ouvrirAsso(asso.slug))], ["Bar", bar && lien(bar.nom, () => ouvrirBar(bar.slug))],
    ["Département", carto?.departement && `${carto.departement} · ${nomDepartement(carto.departement)}`], ["Ligue", carto?.ligue && carto.ligue.replace(/^Ligue\s+/i, "")],
    ["Cible", CIBLE[joueur.style_jeu]], ["Âge", age ? compte(age, "an") : null],
  ];
  return <Section titre="Infos joueur">{lignes.some((l) => l[1]) ? <Lignes lignes={lignes}/> : <p className="pf-leg">Aucune information renseignée.</p>}{children}</Section>;
};
