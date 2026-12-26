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
  let fil = nouveau(), enCours = null, fraiche = null, tour = 0, accepte = 0;
  const ajoutes = [], otes = new Set();   // publiées ou supprimées ici : une lecture partie avant ne les connaît pas
  const reagir = (elements) => reactions.charger(elements.map((e) => e.id), moi?.id).catch(() => {});

  const lireSuite = async (remplacer) => {
    const f = remplacer ? nouveau() : fil, debut = horloge(), n = ++tour, avant = ajoutes.length;
    // Une réponse trop tardive ne compte plus : le fil a été relu entre-temps.
    const perimee = () => (remplacer ? n < accepte : f !== fil);
    m.poser((e) => (e.elements.length ? { ...e, suivant: "charge" } : { ...e, etat: "charge" }));
    try {
      const r = await f.suite();
      if (perimee()) return true;
      if (remplacer) { fil = f; accepte = n; }
      m.poser((e) => ({
        etat: "ok", elements: ranger([...(remplacer ? ajoutes.slice(avant) : e.elements), ...r.elements]).filter((x) => !otes.has(x.id)), fini: r.fini, partiel: r.partiel, suivant: null,
        neuves: remplacer ? 0 : e.neuves, relu: remplacer || !e.relu ? debut : e.relu, amis: f.amis ? f.amis().length : null,
      }));
      reagir(r.elements);
      return true;
    } catch {
      if (perimee()) return true;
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
    // N'attend pas une lecture bloquée par le réseau : la nouvelle la remplace. Toucher plusieurs
    // fois ne relit qu'une fois, sauf si la précédente n'a rien donné au bout de huit secondes.
    rafraichir: () => {
      if (fraiche && horloge() - fraiche.le < 8000) return fraiche.p;
      const p = seule(lireSuite(true)).finally(() => { if (fraiche?.p === p) fraiche = null; });
      fraiche = { p, le: horloge() };
      return p;
    },
    ajouter: (element) => { ajoutes.push(element); m.poser((e) => ({ ...e, etat: "ok", elements: ranger([element, ...e.elements]) })); },
    retirer: (id) => { otes.add(id); m.poser((e) => ({ ...e, elements: e.elements.filter((x) => x.id !== id) })); },
    guetter: async () => {
      const { relu, etat } = m.lire();
      if (etat !== "ok" || !relu) return;
      try { const n = await fil.nouveautes(relu); if (relu === m.lire().relu) m.poser((e) => (e.neuves === n ? e : { ...e, neuves: n })); } catch { /* la prochaine fois */ }
    },
  };
};
