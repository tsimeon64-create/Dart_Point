// ── LA TENTATIVE DU JOUR : PARTIR, ENREGISTRER, REPRENDRE ──────────────────────
// Fichier PUR, sans React, réseau injecté : node tests/speedrun-partie.test.mjs
//
// Le contrat de la base n'a pas changé : une ligne par joueur et par jour, créée « abandonne » AVANT le
// chrono (elle consomme la tentative), puis passée « termine » avec son temps. Aucun serveur ne mesure le
// temps : c'est le téléphone. Le décompte 3, 2, 1 tient donc entre la création de la ligne et le départ du
// chrono, sans rien ajouter au temps classé.
//
// Un résultat est rangé sur le téléphone AVANT d'être envoyé (dp_sr_fin_…). Coupure, réponse perdue, appli
// fermée : l'envoi reprend où il en était, et les +5 DRIX ne partent qu'une fois. Mêmes règles que la fin
// d'un duel (src/duel/finDuel.js) : le score ne change que s'il vaut encore ce qu'on a lu, et une réponse
// perdue se vérifie dans l'historique du joueur.
import { sb } from "../base.js";
import { aLaSuite, attendre, borner } from "../classement/ecrireDoublette.js";
import { codeDe, egal, numeroDe, refus, scorePasse } from "../duel/rendre.js";
import { JEUX, decaler } from "./jeux.js";

export const PARTICIPATION = 5, BONUS = 5;
const CLE = "dp_sr_fin_", DOUTE = "dp_sr_doute_", VUES = 30, GARDE_JOURS = 3;
const GAINS = { finish: "⏱ Finish Speedrun — Défi complété", scoreur: "⏱ Scoreur Speedrun — 🎯 Participation" };
export const COLONNES = {
  finish: "id,joueur_id,joueur_pseudo,date_jour,statut,temps_ms,erreurs,splits,rewarded,created_at",
  scoreur: "id,joueur_id,joueur_pseudo,date_jour,statut,temps_ms,erreurs,nb_volees,volees,rewarded,created_at",
};

const telephone = { lire: (c) => localStorage.getItem(c), ecrire: (c, v) => localStorage.setItem(c, v), effacer: (c) => localStorage.removeItem(c), cles: () => Object.keys(localStorage) };
const essayer = (f, sinon = null) => { try { return f(); } catch { return sinon; } };
const reglages = (o = {}) => ({ appel: sb, stockage: telephone, pause: 700, delai: 12000, horloge: Date.now, verrous: globalThis.navigator?.locks, ...o });
const outils = ({ appel, pause, delai }) => ({
  demander: (chemin, opts) => borner(appel(chemin, opts), delai),
  insister: async (f, fois = 3) => { for (let n = 1; ; n++) { try { return await f(); } catch (x) { if (n === fois) throw x; await attendre(pause * n); } } },
});
const nette = (l) => l?.statut === "termine" && Number(l.temps_ms) > 0;
const vierge = (l) => l?.statut === "abandonne" && !Number(l.temps_ms);

// ── Lire ma tentative ──────────────────────────────────────────────────────────
// null : pas encore jouée. Une lecture ratée lève une erreur : on ne dit jamais « à toi de jouer » par erreur.
const mesLignes = async (demander, cle, joueurId, jour) => {
  const l = await demander(`${JEUX[cle].table}?joueur_id=eq.${joueurId}&date_jour=eq.${jour}&select=${COLONNES[cle]}&order=id.asc`);
  if (!Array.isArray(l)) throw new Error("tentative illisible");
  return l;
};
export const lireTentative = async (cle, joueurId, jour, options) => {
  const l = await mesLignes(outils(reglages(options)).demander, cle, joueurId, jour);
  return l.find(nette) || l[0] || null;
};

// ── Partir ─────────────────────────────────────────────────────────────────────
// Rend { ligne } : la tentative est à nous, le décompte peut commencer. { deja } : elle est déjà prise.
// Lève une erreur sinon ; `sure` dit si la tentative est à coup sûr intacte (la base a répondu, ou rien n'est parti).
// Le « doute » noté sur le téléphone n'est levé que par l'écran, au début du décompte (oublierDoute) : partir
// ailleurs pendant l'attente ne fait donc pas perdre une tentative dont on n'a rien vu.
const cleDouteDe = (cle, joueurId, jour) => `${DOUTE}${cle}_${joueurId}_${jour}`;
export const oublierDoute = (cle, joueurId, jour, options) => { essayer(() => reglages(options).stockage.effacer(cleDouteDe(cle, joueurId, jour))); };
const pasParti = (sure) => Object.assign(new Error("départ impossible"), { sure });
export const partir = async (cle, joueur, jour, options) => {
  const o = reglages(options), { demander, insister } = outils(o), { stockage, horloge } = o;
  const cleDoute = cleDouteDe(cle, joueur.id, jour), lire = () => mesLignes(demander, cle, joueur.id, jour);
  const lacher = () => essayer(() => stockage.effacer(cleDoute));
  let lignes;
  try { lignes = await lire(); } catch { throw pasParti(!essayer(() => stockage.lire(cleDoute))); }
  if (lignes.length) {
    // Notre départ d'il y a un instant est passé, mais sa réponse s'est perdue : aucune question n'a été vue.
    // Seulement la ligne créée à CE moment-là : une tentative jouée et quittée ailleurs ne se rejoue pas.
    const doute = Number(essayer(() => stockage.lire(cleDoute))), cree = Date.parse(lignes[0].created_at);
    if (lignes.length === 1 && doute && vierge(lignes[0]) && Math.abs(cree - doute) < 20000) return { ligne: lignes[0].id };
    lacher();
    return { deja: lignes.find(nette) || lignes[0] };
  }
  essayer(() => stockage.ecrire(cleDoute, String(horloge())));
  const commun = { joueur_id: joueur.id, joueur_pseudo: joueur.pseudo, date_jour: jour, statut: "abandonne", temps_ms: 0, erreurs: 0, rewarded: false };
  const corps = cle === "finish" ? { ...commun, splits: [], finishes_ids: [] } : { ...commun, score_initial: 501, nb_volees: 0, volees: [] };
  let id = null;
  try { id = (await demander(JEUX[cle].table, { method: "POST", body: JSON.stringify(corps) }))?.[0]?.id ?? null; }
  catch (x) { if (refus(x)) { lacher(); throw pasParti(true); } }
  // On relit toujours : la réponse a pu se perdre, et un autre téléphone a pu partir au même instant.
  try { lignes = await insister(lire); } catch { if (id === null) throw pasParti(false); lignes = [{ id }]; }
  if (!lignes.length) { if (id !== null) return { ligne: id }; throw pasParti(false); }   // elle peut encore arriver : le doute reste noté
  // Deux départs en même temps : seule la première ligne joue.
  const premiere = lignes[0];
  if (id === null || String(premiere.id) === String(id)) return { ligne: premiere.id };
  lacher();
  return { deja: premiere };
};

// ── Quitter ────────────────────────────────────────────────────────────────────
// La ligne est déjà « abandonne » : la tentative est consommée, même si ceci n'arrive pas.
export const abandonner = async (cle, ligne, { temps_ms, erreurs, nb }, options) => {
  if (cle !== "scoreur") return;   // le Finish n'a jamais rien écrit de plus
  try {
    await reglages(options).appel(`${JEUX[cle].table}?id=eq.${ligne}&statut=eq.abandonne`, { method: "PATCH", prefer: "return=minimal", keepalive: true, body: JSON.stringify({ temps_ms: Math.round(temps_ms), nb_volees: nb, erreurs }) });
  } catch { /* la tentative reste consommée */ }
};

// ── La mémoire du téléphone ────────────────────────────────────────────────────
const enMemoire = {};   // stockage plein ou interdit : le résultat part quand même, mais ne survit pas à une fermeture
const cleFin = (cle, joueurId, jour) => `${CLE}${cle}_${joueurId}_${jour}`;
const garder = (e, stockage) => { if (essayer(() => { stockage.ecrire(e.nom, JSON.stringify(e)); return true; })) delete enMemoire[e.nom]; else enMemoire[e.nom] = e; };
const lireNom = (nom, stockage) => { const e = enMemoire[nom] || essayer(() => JSON.parse(stockage.lire(nom))); return e?.v === 1 && e.ligne != null ? e : null; };
const noms = (stockage) => [...new Set([...Object.keys(enMemoire), ...essayer(() => stockage.cles().filter((c) => c.startsWith(CLE)), [])])];
export const resultatLocal = (cle, joueurId, jour, options) => lireNom(cleFin(cle, joueurId, jour), reglages(options).stockage);
export const enAttente = (options) => { const { stockage } = reglages(options); return noms(stockage).map((n) => lireNom(n, stockage)).filter((e) => e && !e.fini).sort((a, b) => a.date - b.date); };
// L'annonce « +5 DRIX » a été montrée : revenir au bilan ne la rejoue pas.
export const marquerVu = (e, options) => { const { stockage } = reglages(options), l = lireNom(e.nom, stockage); if (l && !l.vu) { l.vu = true; garder(l, stockage); } };

// ── Enregistrer ────────────────────────────────────────────────────────────────
// Le même format qu'avant, avec un détail en plus : les fléchettes (Finish) et chaque réponse (Scoreur).
const corpsFinal = (cle, { temps_ms, erreurs, etapes }) => (cle === "finish"
  ? { statut: "termine", temps_ms, erreurs, splits: etapes, finishes_ids: etapes.map((e) => e.finish) }
  : { statut: "termine", temps_ms, erreurs, nb_volees: etapes.length, volees: etapes });
export const preparerFin = (cle, joueur, jour, ligne, resultat, { horloge = Date.now } = {}) => ({
  v: 1, nom: cleFin(cle, joueur.id, jour), cle, jour, ligne, joueurId: joueur.id, pseudo: joueur.pseudo, date: horloge(), corps: corpsFinal(cle, resultat),
  range: false, autre: false, fini: false, vu: false, drix: { ligne: numeroDe(`speedrun|${cle}|${joueur.id}|${jour}`) }, carte: cle === "finish" ? { id: numeroDe(`speedrun-carte|${joueur.id}|${jour}`) } : null,
});

const dixieme = (ms) => { const t = Math.floor(ms / 100), s = Math.floor(t / 10) % 60, m = Math.floor(t / 600); return m > 0 ? `${m}:${String(s).padStart(2, "0")}.${t % 10}` : `${s}.${t % 10}s`; };
// ⚠️ Texte lu par src/comptoir/modeles.js, qui reconnaît ces cartes à leur première ligne : ne pas le changer.
const texteCarte = ({ jour, pseudo, corps: { temps_ms, erreurs } }) => `⏱ Finish Speedrun — Défi du ${jour.split("-").reverse().join("/")}\n🎯 ${pseudo} a complété les 5 finishes en ${dixieme(temps_ms)} !${erreurs > 0 ? `\n⚠️ ${erreurs} erreur${erreurs > 1 ? "s" : ""}` : "\n✅ Zéro erreur"}\n💎 +5 DRIX`;

const derouler = async (e, o, dire) => {
  const { demander, insister } = outils(o), noter = () => garder(e, o.stockage), op = e.drix, table = JEUX[e.cle].table;
  const poster = (t, l) => demander(t, { method: "POST", prefer: "return=minimal", body: JSON.stringify(l) }).catch((x) => { if (x?.status !== 409 || codeDe(x) === "23503") throw x; });

  // a) Le temps. La ligne doit encore être ouverte : un temps déjà enregistré ne s'écrase jamais.
  const ranger = async () => {
    const pris = await demander(`${table}?id=eq.${e.ligne}&statut=eq.abandonne&select=id`, { method: "PATCH", body: JSON.stringify(e.corps) });
    if (!pris?.length) {
      const l = (await demander(`${table}?id=eq.${e.ligne}&select=statut,temps_ms`))?.[0];
      if (!l) throw new Error("tentative introuvable");
      if (l.statut !== "termine") throw new Error("temps pas encore enregistré");
      if (Number(l.temps_ms) !== e.corps.temps_ms) e.autre = true;   // un autre temps est déjà là : le nôtre ne compte pas
    }
    e.range = true; noter();
  };

  // b) Les +5 DRIX : le score, puis sa ligne d'historique, au numéro toujours le même pour ce joueur et ce jour.
  const relire = async () => {
    const lignes = await demander(`drix_mouvements?joueur_id=eq.${e.joueurId}&select=id,drix_avant,drix_apres,date&order=date.desc,id.desc&limit=${VUES}`) || [];
    const j = (await demander(`joueurs?id=eq.${e.joueurId}&select=drix`))?.[0];
    if (!j) throw new Error("score illisible");   // un score illisible n'est PAS 1 000 : on écraserait le vrai
    const sienne = lignes.find((m) => m.id === op.ligne);
    if (sienne) { Object.assign(op, { avant: sienne.drix_avant, apres: sienne.drix_apres, fait: true, ecrite: true, doute: false }); return; }
    if (op.doute) {
      op.retard = true;
      const pas = lignes.filter((m) => !op.vues.includes(m.id) && Number(m.date) >= op.borne).map((m) => [Number(m.drix_avant), Number(m.drix_apres)]);
      const passe = pas.length === VUES ? null : scorePasse({ avant: op.avant, apres: op.apres, actuel: j.drix ?? 1000, pas });
      if (passe === null) throw new Error("score incertain");
      op.doute = false;
      if (passe) { op.fait = true; return; }
    }
    Object.assign(op, { brut: j.drix ?? null, avant: j.drix || 1000, apres: (j.drix || 1000) + PARTICIPATION, vues: lignes.map((m) => m.id), borne: lignes.length === VUES ? Number(lignes[VUES - 1].date) : 0, lu: true });
  };
  const crediter = async () => {
    if (op.fait) return;
    if (!op.lu || op.doute) { await relire(); noter(); if (op.fait) return; }
    let pris;
    try { pris = await demander(`joueurs?id=eq.${e.joueurId}&${egal("drix", op.brut)}&select=id`, { method: "PATCH", body: JSON.stringify({ drix: op.apres }) }); }
    catch (x) { if (!refus(x)) { op.doute = true; noter(); } throw x; }
    // Le score a bougé entre la lecture et l'écriture : rien n'est passé, on repart du nouveau.
    if (!pris?.length) { if (op.retard) op.doute = true; else op.lu = false; noter(); throw new Error("score changé entre-temps"); }
    op.fait = true; noter();
  };
  const tracer = async () => {
    if (op.ecrite) return;
    await poster("drix_mouvements", { id: op.ligne, joueur_id: e.joueurId, joueur_pseudo: e.pseudo, adversaire_pseudo: GAINS[e.cle], variation: PARTICIPATION, drix_avant: op.avant, drix_apres: op.apres, resultat: "victoire", date: e.date });
    op.ecrite = true; noter();
  };

  if (!e.range) { await insister(ranger); dire(); }
  if (e.autre) { e.fini = true; noter(); return; }
  await insister(crediter); dire();
  await insister(tracer);
  // c) La carte du Finish, comme avant (le Comptoir ne montre que les vainqueurs). Ratée, elle ne retient rien.
  if (e.carte && !e.carte.fait) {
    try { await insister(() => poster("wall_posts", { id: e.carte.id, joueur_id: e.joueurId, joueur_pseudo: e.pseudo, joueur_photo: null, contenu: texteCarte(e), date: e.date })); e.carte.fait = true; }
    catch (x) { if (!refus(x)) throw x; e.carte.fait = "refus"; }
  }
  e.fini = true; noter();
};

// L'écran s'abonne : { etat: "envoi" | "ok" | "echec", e }. Un seul envoi à la fois pour un même résultat.
const abonnes = {}, enCours = {};
const dire = (nom, etat, e) => abonnes[nom]?.forEach((f) => f({ etat, e: { ...e, drix: { ...e.drix } } }));
export const suivre = (nom, f) => { (abonnes[nom] ??= new Set()).add(f); return () => abonnes[nom]?.delete(f); };
const sousVerrou = (nom, { verrous }, travail) => (verrous?.request ? verrous.request(`dp_${nom}`, { mode: "exclusive" }, travail) : travail());

// Ne lève jamais d'erreur. Rend { etat: "ok" | "echec", e }.
export const enregistrer = (nom, options) => (enCours[nom] ??= (async () => {
  const o = reglages(options);
  let e = lireNom(nom, o.stockage), etat = "ok";
  if (!e) { delete enCours[nom]; return { etat: "echec", e: null }; }
  dire(nom, "envoi", e);
  try {
    await aLaSuite(() => sousVerrou(nom, o, async () => {
      e = lireNom(nom, o.stockage) || e;   // un autre onglet a pu avancer pendant l'attente du verrou
      if (!e.fini) await derouler(e, o, () => dire(nom, "envoi", e));
    }));
  } catch (x) { console.warn("Speedrun pas encore enregistré :", x?.message || x); etat = "echec"; }
  delete enCours[nom];
  dire(nom, etat, e);
  return { etat, e };
})());

// Dès la dernière bonne réponse : rangé sur le téléphone d'abord, envoyé ensuite.
export const terminer = (cle, joueur, jour, ligne, resultat, options) => {
  const o = reglages(options), nom = cleFin(cle, joueur.id, jour);
  if (!lireNom(nom, o.stockage)) {
    // Les vieux résultats, déjà envoyés, laissent la place.
    noms(o.stockage).map((n) => lireNom(n, o.stockage)).filter((e) => e?.fini && e.jour < decaler(jour, -GARDE_JOURS)).forEach((e) => { delete enMemoire[e.nom]; essayer(() => o.stockage.effacer(e.nom)); });
    garder(preparerFin(cle, joueur, jour, ligne, resultat, o), o.stockage);
  }
  const e = lireNom(nom, o.stockage), envoi = enregistrer(nom, options);
  return { e, envoi };
};

// À l'ouverture de l'appli, au retour du réseau (voir src/duel/reprise.js). Rend ce qui vient d'être
// enregistré sans qu'aucun écran ne le montre : à annoncer.
export const reprendreSpeedruns = async (options) => {
  const faits = [];
  for (const e of enAttente(options)) {
    const muet = e.drix.fait || abonnes[e.nom]?.size > 0 || !!enCours[e.nom], r = await enregistrer(e.nom, options);
    if (!muet && r.etat === "ok" && !r.e.autre) { marquerVu(r.e, options); faits.push(r.e); }
  }
  return faits;
};

// Bilan ouvert sur un autre téléphone, ou le lendemain : les +5 sont-ils bien dans l'historique ? true, false, ou null si illisible.
export const gainInscrit = async (cle, joueurId, jour, options) => {
  try {
    const { demander } = outils(reglages(options)), debut = Date.parse(`${jour}T00:00:00Z`) - 864e5;
    const l = await demander(`drix_mouvements?joueur_id=eq.${joueurId}&adversaire_pseudo=eq.${encodeURIComponent(GAINS[cle])}&date=gte.${debut}&select=id,date&order=date.asc&limit=20`);
    const numero = numeroDe(`speedrun|${cle}|${joueurId}|${jour}`);
    return Array.isArray(l) ? l.some((m) => m.id === numero || JEUX[cle].jour(new Date(Number(m.date))) === jour) : null;
  } catch { return null; }
};
