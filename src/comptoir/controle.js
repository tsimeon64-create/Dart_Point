// ── L'ÉTAT D'UN FIL ────────────────────────────────────────────────────────────
// Gardé hors de React : en revenant d'un profil, on retrouve les mêmes cartes, les mêmes
// compteurs et la même place, sans rien relire.
import { sb } from "../base.js";
import { creerMagasin } from "./magasin.js";
import { creerReactions } from "./avis.js";
import { creerFilAmis, creerFilGeneral } from "./lectures.js";
import { ranger } from "./fil.js";

export const creerControle = ({ genre, moi = null, lire = sb, reactions = creerReactions({ lire }), horloge = Date.now }) => {
  const nouveau = () => (genre === "general" ? creerFilGeneral({ moi, lire, horloge }) : creerFilAmis({ moi, lire, horloge }));
  // etat : charge | ok | erreur. `suivant` : null | "charge" | "erreur" (suite du fil).
  const m = creerMagasin({ etat: "charge", elements: [], fini: false, partiel: false, suivant: null, neuves: 0, relu: 0, amis: null });
  let fil = nouveau(), enCours = null;
  const reagir = (elements) => reactions.charger(elements.map((e) => e.id), moi?.id).catch(() => {});

  const lireSuite = async (remplacer) => {
    const f = remplacer ? nouveau() : fil, debut = horloge();
    m.poser((e) => (e.elements.length ? { ...e, suivant: "charge" } : { ...e, etat: "charge" }));
    try {
      const r = await f.suite();
      fil = f;
      m.poser((e) => ({
        etat: "ok", elements: remplacer ? r.elements : ranger([...e.elements, ...r.elements]), fini: r.fini, partiel: r.partiel, suivant: null,
        neuves: remplacer ? 0 : e.neuves, relu: remplacer || !e.relu ? debut : e.relu, amis: f.amis ? f.amis().length : null,
      }));
      reagir(r.elements);
      return true;
    } catch {
      // Une relecture ratée garde les cartes déjà là : une panne n'est pas un fil vide.
      m.poser((e) => ({ ...e, etat: e.elements.length ? "ok" : "erreur", suivant: remplacer ? null : "erreur" }));
      return false;
    }
  };
  // Une seule lecture à la fois : deux demandes de suite liraient deux fois la même page.
  const seule = (p) => { const q = p.finally(() => { if (enCours === q) enCours = null; }); enCours = q; return q; };
  const suite = () => enCours || seule(lireSuite(false));

  return {
    genre, magasin: m, reactions, suite,
    rafraichir: () => seule((enCours || Promise.resolve()).then(() => lireSuite(true))),
    ajouter: (element) => m.poser((e) => ({ ...e, etat: "ok", elements: ranger([element, ...e.elements]) })),
    retirer: (id) => m.poser((e) => ({ ...e, elements: e.elements.filter((x) => x.id !== id) })),
    guetter: async () => {
      const { relu, etat } = m.lire();
      if (etat !== "ok" || !relu) return;
      try { const n = await fil.nouveautes(relu); if (relu === m.lire().relu) m.poser((e) => (e.neuves === n ? e : { ...e, neuves: n })); } catch { /* la prochaine fois */ }
    },
  };
};
