// ── LES MATCHS EN DIRECT DE MES AMIS ───────────────────────────────────────────
// Un seul magasin pour la pastille, la bande du fil et la liste : une seule relecture, et jamais
// deux nombres différents. Hors de React, donc testable : node tests/direct-lectures.test.mjs
import { useEffect } from "react";
import { sb } from "../base.js";
import { connaitre } from "../comptoir/annuaire.js";
import { creerMagasin, useMagasin } from "../comptoir/magasin.js";
import { creerBoucle, duelDe, lireDirects, lireTypes, lireVoleesDe, mesAmis } from "./lectures.js";
import { directsVisibles } from "./selection.js";

const CADENCE = 10000, PERIME = 60000;
const VIDE = { moi: null, etat: "charge", matchs: [], amis: new Set(), relu: null };
const VISITEUR = { ...VIDE, etat: "visiteur" };

export const creerDirects = (lire = sb) => {
  const m = creerMagasin(VIDE), types = new Map();
  let moi = null, ecoutants = 0;
  // Le type du duel est ajouté à la session (`type_duel`) : elle ne le connaît pas.
  const typer = (sessions) => sessions.map((s) => ({ ...s, type_duel: types.get(duelDe(s)) ?? null }));

  const boucle = creerBoucle(async ({ signal, actuel, frais = false }) => {
    const l = (chemin) => lire(chemin, { signal }), qui = moi, { etat, relu } = m.lire();
    // Retour après une longue absence (en marche, « ok » a moins de 10 s) : ces matchs ne sont plus « en direct ».
    if (etat === "ok" && Date.now() - relu > PERIME) m.poser({ ...VIDE, moi: qui });
    try {
      const amis = await mesAmis(qui, l, frais), lues = await lireDirects([qui, ...amis], Date.now(), l);
      if (!actuel()) return null;
      const visibles = directsVisibles(lues, { moi: qui, amis, maintenant: Date.now() });
      // Ratées, les volées manquent à la carte (pas de tour), jamais à la liste.
      const volees = visibles.length ? await lireVoleesDe(visibles.map((s) => s.id), l).catch(() => null) : null;
      if (!actuel()) return null;
      const matchs = visibles.map((s) => ({ ...s, volees: volees && volees.filter((v) => v.session_id === s.id) }));
      connaitre({ ids: matchs.flatMap((s) => [s.joueur1_id, s.joueur2_id]) }, lire);   // les photos, une fois par joueur
      m.poser({ moi: qui, etat: "ok", matchs: typer(matchs), amis, relu: Date.now() });
      // Le type arrive après : la liste ne l'attend pas, et s'en passe s'il manque.
      if (await lireTypes(matchs, types, l).catch(() => false) && actuel()) m.poser((e) => ({ ...e, matchs: typer(e.matchs) }));
    } catch {
      // Une panne n'est pas « aucun match » : la dernière liste reste, et l'écran le dit.
      if (actuel()) m.poser((e) => ({ ...e, etat: "erreur" }));
    }
    return CADENCE;
  });

  return {
    lire: m.lire, abonner: m.abonner,
    // Un écran s'y intéresse. Rend de quoi le quitter : au dernier parti, plus rien ne tourne.
    suivre: (id) => {
      // Rien ne passe d'un compte à l'autre, et une vieille liste n'est plus « en direct ».
      const change = id !== moi, vieille = ecoutants === 0 && Date.now() - m.lire().relu > PERIME;
      if (change || vieille) { moi = id; m.poser({ ...VIDE, moi: id }); }
      if (id === null) { boucle.arreter(); return () => {}; }
      if (++ecoutants === 1 || change) boucle.demarrer();
      return () => { if (--ecoutants === 0) boucle.arreter(); };
    },
    relire: () => {
      if (moi === null) return Promise.resolve();
      if (m.lire().etat === "erreur" && !m.lire().matchs.length) m.poser((e) => ({ ...e, etat: "charge" }));
      return boucle.lancer({ frais: true });
    },
  };
};

const directs = creerDirects();
// → { etat: "charge"|"ok"|"erreur"|"visiteur", matchs: [session + type_duel], amis: Set, relu: ms|null, relire() }
export const useDirects = (joueur) => {
  const moi = joueur?.id ?? null, e = useMagasin(directs);
  useEffect(() => directs.suivre(moi), [moi]);
  const { etat, matchs, amis, relu } = moi === null ? VISITEUR : e.moi === moi ? e : VIDE;
  return { etat, matchs, amis, relu, relire: directs.relire };
};
