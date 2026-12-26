// ── LIRE LES FILS, PAGE PAR PAGE ───────────────────────────────────────────────
// Le fil Amis mélange quatre tables. Chacune se lit en remontant le temps, avec son propre
// repère. On n'affiche que ce qui est plus récent que la table la moins avancée : sinon un match
// surgirait au milieu de cartes déjà lues.
import { parPaquets, sb } from "../base.js";
import { JOUR } from "../profil/formats.js";
import { texteTemps } from "../refonte/defisJour.js";
import { connaitre } from "./annuaire.js";
import { creerMemoireDuels, elementDuel, elementMouvement, elementPost, elementPresence, enMs, estFabriquee, ranger } from "./fil.js";
import { PREFIXES } from "./modeles.js";

const POST = "select=id,joueur_id,joueur_pseudo,contenu,image_url,date,type";
const PRIVE = "or=(type.is.null,type.neq.public)";   // ⚠️ pas « neq » seul : 1 609 publications n'ont pas de type
const TOUR = 5;

export const lireAmis = async (moiId, lire = sb) => {
  const [a, b] = await Promise.all([
    lire(`amis?joueur_id=eq.${moiId}&statut=eq.accepte&select=ami_id`), lire(`amis?ami_id=eq.${moiId}&statut=eq.accepte&select=joueur_id`)]);
  return [...new Set([...(a || []).map((x) => x.ami_id), ...(b || []).map((x) => x.joueur_id)])].filter((id) => id && id !== moiId);
};

// Une table lue en remontant le temps. `lte` et non `lt` : deux lignes de la même milliseconde
// à cheval sur deux pages feraient disparaître la seconde.
const source = (lire, { chemin, champ = "date", taille }) => {
  const vus = new Set();
  const s = { fini: false, erreur: false, avant: null, suite: async (depart) => {
    s.avant ??= depart;
    try {
      const l = (await lire(`${chemin}&${champ}=lte.${s.avant}&order=${champ}.desc,id.desc&limit=${taille}`)) || [];
      const neuves = l.filter((x) => !vus.has(x.id) && vus.add(x.id)), dernier = enMs(l[l.length - 1]?.[champ]);
      s.erreur = false; s.fini = l.length < taille;
      if (dernier !== null) s.avant = neuves.length ? Math.min(s.avant, dernier) : s.avant - 1;
      return neuves;
    } catch { s.erreur = true; return []; }
  } };
  return s;
};

// ── Vainqueurs du jour ─────────────────────────────────────────────────────────
// Une annonce pour TOUTE la communauté. La vraie publication existe presque toujours ; on ne
// fabrique une carte (sans j'aime ni commentaire) que si le serveur n'a pas pu l'écrire.
export const lireVainqueurs = async (maintenant, lire = sb) => {
  const hier = new Date(maintenant - JOUR).toISOString().slice(0, 10), jour = hier.split("-").reverse().join("/");
  const minuit = new Date(maintenant); minuit.setHours(0, 1, 0, 0);
  const defis = [["finish", "chrono_finish_scores"], ["scoreur", "chrono_scoreur_scores"]];
  return (await Promise.all(defis.map(async ([jeu, table]) => {
    const w = (await lire(`${table}?date_jour=eq.${hier}&statut=eq.termine&temps_ms=gt.0&order=temps_ms.asc&limit=1&select=joueur_id,joueur_pseudo,temps_ms`))?.[0];
    if (!w?.joueur_id) return null;
    const l = await lire(`wall_posts?joueur_id=eq.${w.joueur_id}&date=gte.${Date.parse(`${hier}T00:00:00Z`)}&${PRIVE}&order=date.asc,id.asc&limit=50&${POST}`);
    const vraie = (l || []).map(elementPost).find((e) => e?.carte.genre === "defi" && e.carte.jeu === jeu && e.carte.jour === jour);
    return vraie || elementPost({
      id: `__syn_${jeu}_${hier}`, joueur_id: w.joueur_id, joueur_pseudo: w.joueur_pseudo, date: minuit.getTime(),
      contenu: jeu === "scoreur" ? `${PREFIXES.scoreur}${JSON.stringify({ type: "chrono_scoreur_vainqueur", temps_ms: w.temps_ms, drix: 5, date_jour: hier })}`
        : `${PREFIXES.finish}${JSON.stringify({ type: "vainqueur", temps_ms: w.temps_ms, temps_label: texteTemps(w.temps_ms), drix: 5, date_label: jour })}`,
    });
  }))).filter(Boolean);
};

const nomsDe = (elements) => elements.filter((e) => e.carte?.genre === "duel" && !e.carte.ids).flatMap((e) => [e.carte.d.winner.nom, e.carte.d.loser.nom]);
const idsDe = (elements) => elements.flatMap((e) => [e.data.joueur_id, ...(e.carte?.ids || [])]);
export const presenter = (elements, lire = sb) => connaitre({ ids: idsDe(elements), noms: nomsDe(elements) }, lire);

// ── Fil Amis ───────────────────────────────────────────────────────────────────
const decouper = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, (i + 1) * n).join(","));
export const creerFilAmis = ({ moi, lire = sb, horloge = Date.now, tour = TOUR }) => {
  let amis = null, sources = null, reserve = [], annonces = null;
  const rendus = new Set(), memoire = creerMemoireDuels(), depart = horloge() + JOUR;

  const preparer = async () => {
    amis ??= await lireAmis(moi.id, lire);
    // Par paquets : avec 200 amis, une seule adresse serait trop longue pour le serveur.
    const l = [moi.id, ...amis], s = (genre, chemin, taille, champ) => Object.assign(source(lire, { chemin, taille, champ }), { genre });
    sources ??= [
      ...decouper(l, 100).flatMap((ids) => [
        s("posts", `wall_posts?joueur_id=in.(${ids})&${PRIVE}&${POST}`, 30),
        s("mouvements", `drix_mouvements?joueur_id=in.(${ids})&or=(resultat.is.null,resultat.neq.saison)&select=*`, 100),
        s("presences", `presences?joueur_id=in.(${ids})&select=*`, 20, "heure"),
      ]),
      ...decouper(l, 60).map((ids) => s("duels", `duels?or=(challenger_id.in.(${ids}),defie_id.in.(${ids}))&statut=eq.termine&select=*`, 40)),
    ];
  };
  const avancer = async (choisies) => {
    const lots = { posts: [], duels: [], mouvements: [], presences: [] };
    await Promise.all(choisies.map(async (s) => { lots[s.genre].push(...await s.suite(depart)); }));
    const p = lots.posts.map(elementPost).filter(Boolean), drix = {};
    p.forEach(memoire.noter);
    (await parPaquets(lots.duels.map((d) => d.id), (ids) => lire(`drix_mouvements?duel_id=in.(${ids})&select=duel_id,joueur_id,variation,resultat`)).catch(() => []))
      .forEach((m) => { if (m.resultat !== "annule") (drix[m.duel_id] ??= {})[m.joueur_id] = m.variation; });
    reserve = ranger([...reserve, ...p, ...lots.duels.map((d) => { const e = elementDuel(d, drix[d.id]); return e && { ...e, ligne: d }; }), ...lots.mouvements.map(elementMouvement), ...lots.presences.map(elementPresence)]);
  };
  // Un résultat contesté rend les DRIX, mais la publication, elle, ne change pas : on le vérifie.
  const signalerContestes = async (elements) => {
    const parDuel = {};
    elements.forEach((e) => { const id = e.type === "post" && e.carte.genre === "duel" && e.carte.d.duel_id; if (id) parDuel[id] = e; });
    const l = await parPaquets(Object.keys(parDuel), (ids) => lire(`duels?id=in.(${ids})&statut=in.(conteste,annule_admin)&select=id,statut`)).catch(() => []);
    l.forEach((d) => { if (parDuel[d.id]) parDuel[d.id].conteste = true; });
  };

  return {
    amis: () => amis || [],
    suite: async () => {
      await preparer();
      annonces ??= await lireVainqueurs(horloge(), lire).catch(() => null);
      if (annonces?.length) { reserve = ranger([...reserve, ...annonces]); annonces = []; }
      let prets = [], retard = sources.filter((s) => !s.fini);
      for (let i = 0; i < tour; i++) {
        if (retard.length) await avancer(retard);
        if (sources.every((s) => s.erreur)) throw new Error("fil illisible");
        const attente = sources.filter((s) => !s.fini && !s.erreur), seuil = Math.max(-Infinity, ...attente.map((s) => s.avant));
        reserve = reserve.filter((e) => !(e.ligne && memoire.connu(e.ligne)));
        prets = reserve.filter((e) => e.date > seuil && !rendus.has(String(e.id)));
        if (prets.length >= 12 || !attente.length) break;
        retard = attente.filter((s) => s.avant >= seuil);   // seules celles qui retiennent les autres
      }
      const pris = new Set(prets);
      reserve = reserve.filter((e) => !pris.has(e));
      prets.forEach((e) => rendus.add(String(e.id)));
      await signalerContestes(prets);
      presenter(prets, lire);
      return { elements: prets, fini: sources.every((s) => s.fini) && !reserve.length, partiel: sources.some((s) => s.erreur) || annonces === null };
    },
    // Combien de publications d'amis depuis la dernière lecture ? On prévient, on ne bouge pas la page.
    nouveautes: async (depuis) => {
      if (!amis?.length) return 0;
      const l = await parPaquets(amis, (ids) => lire(`wall_posts?joueur_id=in.(${ids})&${PRIVE}&date=gt.${depuis}&order=date.desc,id.desc&limit=30&select=id,contenu,date`), 100);
      return l.map(elementPost).filter((e) => e && !rendus.has(String(e.id))).length;
    },
  };
};

// ── Fil Général (mur public) ───────────────────────────────────────────────────
export const creerFilGeneral = ({ moi = null, lire = sb, horloge = Date.now }) => {
  const s = source(lire, { chemin: `wall_posts?type=eq.public&${POST}`, taille: 20 });
  return {
    suite: async () => {
      const elements = ranger((await s.suite(horloge() + JOUR)).map(elementPublic));
      if (s.erreur) throw new Error("fil illisible");
      presenter(elements, lire);
      return { elements, fini: s.fini, partiel: false };
    },
    nouveautes: async (depuis) => ((await lire(`wall_posts?type=eq.public&date=gt.${depuis}${moi ? `&joueur_id=neq.${moi.id}` : ""}&order=date.desc,id.desc&limit=30&select=id`)) || []).length,
  };
};
// Sur le mur public, on n'affiche que ce que les joueurs écrivent : aucun format caché.
export const elementPublic = (p) => (enMs(p?.date) ? { id: p.id, type: "post", date: enMs(p.date), data: p, carte: { genre: "texte", texte: p.contenu?.trim() === "📷" ? "" : p.contenu || "" } } : null);

// ── Une carte précise (cloche, lien, retour après connexion) ───────────────────
// L'identifiant ne dit pas de quelle table il vient : on sonde dans l'ordre. Une panne n'est PAS
// « cette publication n'existe plus » : elle remonte, et l'écran propose de réessayer.
export const lireCible = async (id, lire = sb) => {
  if (estFabriquee(id) || !/^[0-9a-z-]{1,64}$/i.test(id)) return null;
  const un = async (table) => (await lire(`${table}?id=eq.${id}&select=*`))?.[0], amis = (element) => element && { fil: "amis", element };
  const p = await un("wall_posts");
  if (p) return p.type === "public" ? { fil: "general", element: elementPublic(p) } : amis(elementPost(p));
  const d = await un("duels");
  if (d) {
    const m = await lire(`drix_mouvements?duel_id=eq.${d.id}&select=joueur_id,variation,resultat`).catch(() => []), e = elementDuel(d, Object.fromEntries((m || []).filter((x) => x.resultat !== "annule").map((x) => [x.joueur_id, x.variation])));
    return amis(e && { ...e, conteste: d.statut === "conteste" || d.statut === "annule_admin" });
  }
  const m = await un("drix_mouvements");
  if (m) return amis(elementMouvement(m));
  return amis(elementPresence(await un("presences")));
};
// Un lien ne donne pas plus de droits que le fil : une carte d'amis s'ouvre si j'en suis l'auteur,
// l'ami ou l'adversaire, ou si j'ai déjà participé à sa discussion. Les vainqueurs du jour sont
// annoncés à toute la communauté.
export const peutVoirCible = async ({ fil, element }, moi, lire = sb) => {
  if (fil === "general" || element.carte?.genre === "defi") return true;
  if (!moi) return false;
  const d = element.carte?.d, miens = new Set([moi.id, ...await lireAmis(moi.id, lire)]);
  if (idsDe([element]).some((x) => miens.has(x))) return true;
  if (d && [d.winner.nom, d.loser.nom].includes(moi.pseudo)) return true;
  return ((await lire(`wall_comments?ref_id=eq.${element.id}&joueur_id=eq.${moi.id}&select=id&limit=1`)) || []).length > 0;
};

// ── Publier ────────────────────────────────────────────────────────────────────
// Le réseau peut couper APRÈS l'enregistrement : avant de réessayer, on regarde si le message
// n'est pas déjà parti. Sinon il paraîtrait deux fois.
export const dejaPublie = async (moiId, contenu, depuis, publique, lire = sb) => {
  const l = await lire(`wall_posts?joueur_id=eq.${moiId}&date=gte.${depuis}&${publique ? "type=eq.public" : PRIVE}&order=date.desc,id.desc&limit=5&${POST}`);
  return (l || []).find((p) => p.contenu === contenu) || null;
};
export const publierAmis = async (moi, contenu, photo, ecrire = sb) => {
  const r = await ecrire(`wall_posts?${POST}`, { method: "POST", body: JSON.stringify({ joueur_id: moi.id, joueur_pseudo: moi.pseudo, joueur_photo: moi.photo || null, contenu, image_url: photo || null, date: Date.now() }) });
  if (!r?.[0]?.id) throw new Error("publication non enregistrée");
  return r[0];
};
