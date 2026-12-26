// ── SORTIE ET VOLÉE NULLE : les deux seuls moments où le jeu pose une question ─
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { doublesPossiblesFinish } from "../../voleeFlechettes";
import { CibleDoubles } from "../CibleDoubles";
import { couleurPlace } from "../places.js";
import { doubleConseille, enToutesLettres, flechettesPossibles, nomDouble } from "../regles.js";
import { Panneau } from "./Panneau";
import { Rond } from "./Touche";

const DOUBLES = [...Array.from({ length: 20 }, (_, i) => String(i + 1)), "B"];
const NOMBRES = [1, 2, 3];

// `connu` ({ nb, dbl }) : saisie fléchette par fléchette, le nombre et le double sont déjà sûrs. On confirme seulement.
// `onValider(nb, double)` : double = « 1 »…« 20 », « B », ou null quand on ne le connaît pas.
export const Sortie = ({ joueur, place, val, doubleOut, connu, victoire, onValider, onCorriger }) => {
  const permis = connu ? [connu.nb] : flechettesPossibles(val, doubleOut);
  const [nb, setNb] = useState(permis.length === 1 ? permis[0] : null);
  const [double, setDouble] = useState(connu ? connu.dbl : undefined);   // undefined : pas encore répondu ; null : inconnu
  const [liste, setListe] = useState(false), [rappel, setRappel] = useState(false);
  const tuile = useRef(null), fleche = useRef(false), revenu = useRef(false);

  const possibles = doublesPossiblesFinish(val, nb ?? 3), demande = doubleOut && !connu;
  const conseil = [doubleConseille(val), ...DOUBLES].find((d) => d && possibles.has(d)) ?? null;
  const montre = double ?? conseil, manque = !nb ? "Choisis le nombre de fléchettes." : demande && double === undefined ? "Choisis le dernier double, ou « Double inconnu »." : null;
  // Un double impossible avec ce nombre de fléchettes ne reste pas choisi en silence.
  const choisirNb = (n) => { setNb(n); setRappel(false); if (double && !doublesPossiblesFinish(val, n).has(double)) setDouble(undefined); };
  const choisirDouble = (d) => { setDouble(d); setRappel(false); };
  const revenir = () => { revenu.current = true; setListe(false); };
  // Au retour de la liste seulement : à l'ouverture, aucun bouton ne prend le focus.
  useEffect(() => { if (!liste && revenu.current) tuile.current?.focus({ preventScroll: true }); }, [liste]);

  if (liste) return (
    <Panneau key="liste" titre="Sur quel double ?" classe="sc-liste" garde={false} onFermer={revenir}>
      <div className="sc-cible" onKeyDownCapture={(e) => { fleche.current = e.key !== "Enter" && e.key !== " "; }} onPointerDownCapture={() => { fleche.current = false; }}>
        {/* Aux flèches du clavier on se promène ; un toucher, Entrée ou Espace choisit et revient. */}
        <CibleDoubles nom="Double de la sortie" choisi={double ?? null} possibles={possibles} onChoisir={(d) => { choisirDouble(d); if (!fleche.current) revenir(); }}/>
      </div>
      <div className="sc-doubles" role="group" aria-label="Doubles possibles">
        {DOUBLES.filter((d) => possibles.has(d)).map((d) => <button type="button" key={d} className={`sc-touche court${d === double ? " arme" : ""}`} aria-pressed={d === double} aria-label={enToutesLettres(d)} onClick={() => { choisirDouble(d); revenir(); }}>{nomDouble(d)}</button>)}
      </div>
      <button type="button" className="du-contour" onClick={revenir}>{double ? `Garder ${nomDouble(double)}` : "Retour"}</button>
    </Panneau>
  );
  return (
    <Panneau key="sortie" titre="Confirmer la sortie" classe="sc-sortie" garde={!revenu.current} onFermer={onCorriger}>
      <div className="sc-sortie-qui" style={{ "--du-j": couleurPlace(place) }}>
        <Rond nom={joueur.nom} photo={joueur.photo} place={place}/>
        <span className="sc-nom" title={joueur.nom}>{joueur.nom}</span>
      </div>
      <p className="sc-points du-cadre bois"><b>{val}</b> point{val > 1 ? "s" : ""}</p>
      <section className="sc-sortie-nb">
        <h3 className="du-titre">Fléchettes utilisées</h3>
        <div className="sc-nombres" role="group" aria-label="Fléchettes utilisées">
          {NOMBRES.map((n) => <button type="button" key={n} className={`sc-touche${nb === n ? " arme" : ""}`} aria-pressed={nb === n} disabled={!permis.includes(n)} onClick={() => choisirNb(n)}>{n}</button>)}
        </div>
      </section>
      {doubleOut && (
        <section className="sc-sortie-double">
          <h3 className="du-titre">Dernier double</h3>
          <div className="sc-double">
            <button type="button" ref={tuile} className={`sc-tuile${double ? " choisi" : ""}`} aria-pressed={!!double} disabled={!!connu} aria-label={`${enToutesLettres(montre)}${double ? ", choisi" : ", conseillé"}`} onClick={() => choisirDouble(montre)}>
              <b>{nomDouble(montre)}</b><small>{double ? "Choisi" : "Conseillé"}</small>{double && <Check size={22} strokeWidth={3} aria-hidden="true"/>}
            </button>
            <button type="button" className="sc-mini" aria-label="Choisir sur la cible" disabled={!!connu} onClick={() => setListe(true)}><span inert><CibleDoubles choisi={double ?? null} onChoisir={() => {}}/></span></button>
          </div>
          {demande && <div className="sc-deux">
            <button type="button" className="du-contour" onClick={() => setListe(true)}>Autre double</button>
            <button type="button" className={`du-contour${double === null ? " arme" : ""}`} aria-pressed={double === null} onClick={() => choisirDouble(null)}>Double inconnu</button>
          </div>}
        </section>
      )}
      <div className="sc-sortie-bas">
        <p className="sc-manque" role="status">{rappel ? manque : ""}</p>
        <button type="button" className="du-action" aria-disabled={!!manque || undefined} onClick={() => { if (manque) { setRappel(true); return; } onValider(nb, double ?? null); }}>{victoire ? "Valider la victoire" : "Valider la manche"}</button>
        <button type="button" className="du-contour violet" onClick={onCorriger}>Corriger la volée</button>
      </div>
    </Panneau>
  );
};

// Une volée à zéro : le nombre de fléchettes vraiment lancées sert à la moyenne exacte.
export const VoleeNulle = ({ nom, onChoisir, onCorriger }) => (
  <Panneau titre="Volée nulle" classe="sc-nulle" onFermer={onCorriger}>
    <p className="sc-note">{nom} : combien de fléchettes lancées ? Le reste ne change pas.</p>
    <div className="sc-nombres" role="group" aria-label="Fléchettes lancées">
      {NOMBRES.map((n) => <button type="button" key={n} className="sc-touche" onClick={() => onChoisir(n)}>{n}</button>)}
    </div>
    <button type="button" className="du-contour violet" onClick={onCorriger}>Corriger la volée</button>
  </Panneau>
);
