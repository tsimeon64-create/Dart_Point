// ── LIRE LES FILS, PAGE PAR PAGE ───────────────────────────────────────────────
// Le fil Amis mélange quatre tables. Chacune se lit en remontant le temps, avec son propre
// repère. On n'affiche que ce qui est plus récent que la table la moins avancée : sinon un match
// surgirait au milieu de cartes déjà lues.
import { parPaquets, sb } from "../base.js";
import { JOUR } from "../profil/formats.js";
import { jourFinish, jourScoreur, texteTemps } from "../refonte/defisJour.js";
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
  // « Hier » n'est pas le même jour pour les deux jeux entre minuit et 1 h ou 2 h (voir defisJour.js).
  const veille = new Date(maintenant); veille.setDate(veille.getDate() - 1);
  const defis = [["finish", "chrono_finish_scores", jourFinish(new Date(maintenant - JOUR))], ["scoreur", "chrono_scoreur_scores", jourScoreur(veille)]];
  return (await Promise.all(defis.map(async ([jeu, table, hier]) => {
    const jour = hier.split("-").reverse().join("/"), lendemain = new Date(`${hier}T00:01:00`); lendemain.setDate(lendemain.getDate() + 1);
    const w = (await lire(`${table}?date_jour=eq.${hier}&statut=eq.termine&temps_ms=gt.0&order=temps_ms.asc,id.asc&limit=1&select=joueur_id,joueur_pseudo,temps_ms`))?.[0];
    if (!w?.joueur_id) return null;
    const l = await lire(`wall_posts?joueur_id=eq.${w.joueur_id}&date=gte.${Date.parse(`${hier}T00:00:00Z`)}&${PRIVE}&order=date.asc,id.asc&limit=50&${POST}`);
    const vraie = (l || []).map(elementPost).find((e) => e?.carte.genre === "defi" && e.carte.jeu === jeu && e.carte.jour === jour);
    return vraie || elementPost({
      id: `__syn_${jeu}_${hier}`, joueur_id: w.joueur_id, joueur_pseudo: w.joueur_pseudo, date: lendemain.getTime(),
      contenu: jeu === "scoreur" ? `${PREFIXES.scoreur}${JSON.stringify({ type: "chrono_scoreur_vainqueur", temps_ms: w.temps_ms, drix: 5, date_jour: hier })}`
        : `${PREFIXES.finish}${JSON.stringify({ type: "vainqueur", temps_ms: w.temps_ms, temps_label: texteTemps(w.temps_ms), drix: 5, date_label: jour })}`,
    });
  }))).filter(Boolean);
};

const nomsDe = (elements) => elements.filter((e) => e.carte?.genre === "duel" && !e.carte.ids).flatMap((e) => [e.carte.d.winner.nom, e.carte.d.loser.nom]);
const idsDe = (elements) => elements.flatMap((e) => [e.data.joueur_id, ...(e.carte?.ids || [])]);
export const presenter = (elements, lire = sb) => connaitre({ ids: idsDe(elements), noms: nomsDe(elements) }, lire);

// Un résultat contesté ou annulé : la publication, elle, ne change pas. On le vérifie, et on ne dit
// que les DRIX ont été rendus que si la ligne d'annulation existe.
export const signalerContestes = async (elements, lire = sb) => {
  const parDuel = {};
  elements.forEach((e) => { const id = e?.type === "post" && e.carte.genre === "duel" && e.carte.d.duel_id; if (id) (parDuel[id] ??= []).push(e); });
  const l = await parPaquets(Object.keys(parDuel), (ids) => lire(`duels?id=in.(${ids})&statut=in.(conteste,annule_admin)&select=id,statut`)).catch(() => []);
  const rendus = new Set((await parPaquets(l.map((d) => d.id), (ids) => lire(`drix_mouvements?duel_id=in.(${ids})&resultat=eq.annule&select=duel_id`)).catch(() => [])).map((m) => m.duel_id));
  l.forEach((d) => (parDuel[d.id] || []).forEach((e) => { e.conteste = { statut: d.statut, rendus: rendus.has(d.id) }; }));
};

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
  // Une table qui n'a JAMAIS répondu ne retient pas les autres : on affiche le reste, et on le dit.
  // Si elle a déjà répondu, une coupure la fait attendre : sinon ses cartes surgiraient plus haut.
  const muette = (s) => s.erreur && s.avant === depart;
  // Un match refait depuis `duels` attend que les publications de son époque soient lues, panne
  // comprise : sinon la vraie publication arriverait ensuite, et le match paraîtrait deux fois.
  const seuilRefaits = () => Math.max(-Infinity, ...sources.filter((s) => s.genre === "posts" && !s.fini).map((s) => s.avant + 600000));

  return {
    amis: () => amis || [],
    suite: async () => {
      await preparer();
      annonces ??= await lireVainqueurs(horloge(), lire).catch(() => null);
      if (annonces?.length) { reserve = ranger([...reserve, ...annonces]); annonces = []; }
      let prets = [], retard = sources.filter((s) => !s.fini);
      // Les temps des défis restent cachés : un ami qui n'a que ça remplit des pages sans aucune carte.
      for (let i = 0; i < (prets.length ? tour : tour * 4); i++) {
        if (retard.length) await avancer(retard);
        const attente = sources.filter((s) => !s.fini && !muette(s)), seuil = Math.max(-Infinity, ...attente.map((s) => s.avant)), refaits = Math.max(seuil, seuilRefaits());
        reserve = reserve.filter((e) => !rendus.has(String(e.id)) && !(e.ligne && memoire.connu(e.ligne)));
        prets = reserve.filter((e) => e.date > (e.ligne ? refaits : seuil));
        if (prets.length >= 12 || !attente.length || attente.some((s) => s.erreur)) break;
        retard = attente.filter((s) => s.avant >= seuil);   // seules celles qui retiennent les autres
      }
      // Rien à montrer parce que le réseau a lâché : c'est une panne, pas la fin du fil.
      if (sources.every((s) => s.erreur) || (!prets.length && sources.some((s) => s.erreur))) throw new Error("fil illisible");
      const pris = new Set(prets);
      reserve = reserve.filter((e) => !pris.has(e));
      prets.forEach((e) => rendus.add(String(e.id)));
      await signalerContestes(prets, lire);
      presenter(prets, lire);
      return { elements: prets, fini: sources.every((s) => s.fini) && !reserve.length, partiel: sources.some((s) => s.erreur) || annonces === null };
    },
    // Combien de publications d'amis depuis la dernière lecture ? On prévient, on ne bouge pas la page.
    nouveautes: async (depuis) => {
      if (!amis?.length) return 0;
      const l = await parPaquets(amis, (ids) => lire(`wall_posts?joueur_id=in.(${ids})&${PRIVE}&date=gt.${depuis}&date=lte.${horloge() + JOUR}&order=date.desc,id.desc&limit=30&select=id,contenu,date`), 100);
      return l.map(elementPost).filter((e) => e && !rendus.has(String(e.id))).length;
    },
  };
};

// ── Fil Général (mur public) ───────────────────────────────────────────────────
export const creerFilGeneral = ({ moi = null, lire = sb, horloge = Date.now }) => {
  const s = source(lire, { chemin: `wall_posts?type=eq.public&${POST}`, taille: 20 }), rendus = new Set();
  return {
    suite: async () => {
      const elements = ranger((await s.suite(horloge() + JOUR)).map(elementPublic));
      if (s.erreur) throw new Error("fil illisible");
      elements.forEach((e) => rendus.add(String(e.id)));
      presenter(elements, lire);
      return { elements, fini: s.fini, partiel: false };
    },
    // L'heure du téléphone peut retarder sur celle du serveur : ce qui est déjà affiché n'est pas neuf.
    nouveautes: async (depuis) => ((await lire(`wall_posts?type=eq.public&date=gt.${depuis}&date=lte.${horloge() + JOUR}${moi ? `&joueur_id=neq.${moi.id}` : ""}&order=date.desc,id.desc&limit=30&select=id`)) || []).filter((p) => !rendus.has(String(p.id))).length,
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
  if (p?.type === "public") return { fil: "general", element: elementPublic(p) };
  if (p) { const e = elementPost(p); await signalerContestes([e], lire); return amis(e); }
  const d = await un("duels");
  if (d) {
    const m = (await lire(`drix_mouvements?duel_id=eq.${d.id}&select=joueur_id,variation,resultat`).catch(() => [])) || [], e = elementDuel(d, Object.fromEntries(m.filter((x) => x.resultat !== "annule").map((x) => [x.joueur_id, x.variation])));
    return amis(e && { ...e, conteste: ["conteste", "annule_admin"].includes(d.statut) && { statut: d.statut, rendus: m.some((x) => x.resultat === "annule") } });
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
  const d = element.carte?.genre === "duel" ? element.carte.d : null, miens = new Set([moi.id, ...await lireAmis(moi.id, lire)]);
  if (idsDe([element]).some((x) => miens.has(x))) return true;
  // La carte garde les pseudos du jour du match : on demande au match lui-même qui l'a joué. Les noms
  // ne servent plus que pour les vieilles cartes, qui ne disent pas de quel match elles parlent.
  const duel = d?.duel_id ? (await lire(`duels?id=eq.${encodeURIComponent(d.duel_id)}&select=challenger_id,defie_id`))?.[0] : null;
  if (duel ? miens.has(duel.challenger_id) || miens.has(duel.defie_id) : d && [d.winner.nom, d.loser.nom].includes(moi.pseudo)) return true;
  return ((await lire(`wall_comments?ref_id=eq.${element.id}&joueur_id=eq.${moi.id}&select=id&limit=1`)) || []).length > 0;
};

// ── Publier ────────────────────────────────────────────────────────────────────
// Le réseau peut couper APRÈS l'enregistrement : avant de réessayer, on regarde si le message
// n'est pas déjà parti. Sinon il paraîtrait deux fois.
export const dejaPublie = async (moiId, { contenu, photo = null, depuis, publique, sauf = null }, lire = sb) => {
  const l = await lire(`wall_posts?joueur_id=eq.${moiId}&date=gte.${depuis}&${publique ? "type=eq.public" : PRIVE}&order=date.desc,id.desc&limit=5&${POST}`);
  return (l || []).find((p) => p.contenu === contenu && (p.image_url || null) === (photo || null) && !sauf?.has(p.id)) || null;
};
export const publierAmis = async (moi, contenu, photo, ecrire = sb) => {
  const r = await ecrire(`wall_posts?${POST}`, { method: "POST", body: JSON.stringify({ joueur_id: moi.id, joueur_pseudo: moi.pseudo, joueur_photo: moi.photo || null, contenu, image_url: photo || null, date: Date.now() }) });
  if (!r?.[0]?.id) throw new Error("publication non enregistrée");
  return r[0];
};
