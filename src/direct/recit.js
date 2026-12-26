// ── LE RÉCIT D'UN MATCH REGARDÉ ────────────────────────────────────────────────
// Des phrases tirées de l'état (etat.js) et de rien d'autre : mêmes volées, donc mêmes comptes que
// les stats. Que des faits : pas de « domine », pas de pourcentage, pas de cause inventée à un bust.
import { compte } from "../profil/formats.js";

const pts = (n) => compte(n, "pt");
// Deux joueurs au même pseudo : on les distingue, sinon la phrase ne dit plus rien.
const nomsDe = ({ joueurs: [a, b] }) => (a.pseudo === b.pseudo ? [`${a.pseudo} (joueur 1)`, `${b.pseudo} (joueur 2)`] : [a.pseudo, b.pseudo]);
const de = (nom) => (/^[aeiouàâäéèêëîïôöùûü]/i.test(nom) ? `d'${nom}` : `de ${nom}`);
const scoreDe = (score, i) => `${score[i]}–${score[1 - i]}`;

// « 180 », « 141 pts », manches gagnées, busts regroupés… du plus récent au plus ancien.
// → [{ id, type: "180"|"140"|"finition"|"manche"|"bust", joueur, manche, nombre, debut, date, volees, texte }]
//   type "finition" = manche gagnée sur une finition d'au moins 100 (une seule ligne, pas deux).
export const moments = (match) => {
  const noms = nomsDe(match), liste = [], series = [null, null];
  const ajouter = (rang, type, id, v, texte) => { const m = { rang, id: `${type}-${id}`, type, joueur: v.joueur, manche: v.manche, nombre: 1, debut: v.date, date: v.date, volees: v.id === undefined ? [] : [v], texte }; liste.push(m); return m; };
  const gagne = (i, manche, finition) => {
    const derniere = match.resultat?.raison === "victoire" && match.resultat.gagnant === i && manche === match.manche.numero;
    const quoi = match.format.manches === 1 ? "le match" : `la manche ${manche}${derniere ? " et le match" : ""}`;
    return `${noms[i]} gagne ${quoi}${finition ? ` sur une finition à ${finition}` : ""}`;
  };
  match.volees.forEach((v, rang) => {
    const nom = noms[v.joueur], serie = series[v.joueur];
    if (v.bust) {
      // À la suite = aucune volée valable du même joueur entre les deux. Celles de l'adversaire ne coupent pas.
      if (serie && serie.manche === v.manche) Object.assign(serie, { rang, nombre: serie.nombre + 1, date: v.date, volees: [...serie.volees, v], texte: `${serie.nombre + 1} busts ${de(nom)}` });
      else series[v.joueur] = ajouter(rang, "bust", v.id, v, `Bust ${de(nom)}`);
      return;
    }
    series[v.joueur] = null;
    if (v.finition) ajouter(rang, v.marque >= 100 ? "finition" : "manche", v.id, v, gagne(v.joueur, v.manche, v.marque));
    else if (v.marque === 180) ajouter(rang, "180", v.id, v, `180 ${de(nom)}`);
    else if (v.marque >= 140) ajouter(rang, "140", v.id, v, `${nom} marque ${pts(v.marque)}`);
  });
  // Manche gagnée dont la dernière volée n'est pas connue (toujours le cas d'un bot).
  let rang = 0;
  for (const m of match.manches) {
    rang += m.volees.length;
    if (m.terminee && m.gagnant !== null && m.finition === null) ajouter(rang - 0.5, "manche", `m${m.numero}`, { joueur: m.gagnant, manche: m.numero, date: m.volees[m.volees.length - 1]?.date ?? null }, gagne(m.gagnant, m.numero, null));
  }
  return liste.sort((a, b) => b.rang - a.rang).map(({ rang: _, ...m }) => m);
};

// Ce que la dernière volée a changé.
const action = (match, noms) => {
  const v = match.derniere;
  if (!v) return null;
  const nom = noms[v.joueur], score = match.joueurs.map((j) => j.manches), [r0, r1] = match.joueurs.map((j) => j.reste);
  if (v.finition) {
    const [moi, lui] = [score[v.joueur], score[1 - v.joueur]];
    return `${nom} termine à ${v.marque} et ${moi === lui ? "égalise à" : moi > lui ? "mène" : "revient à"} ${scoreDe(score, v.joueur)}`;
  }
  // La manche s'est finie sur une volée inconnue : cette volée-ci est de l'histoire ancienne.
  if (match.manches[match.manches.length - 1].terminee) return null;
  if (v.bust) { const n = moments(match)[0].nombre; return `${n > 1 ? `${n} busts` : "Bust"} ${de(nom)}, qui reste à ${v.reste}`; }
  if (v.marque === 0) return `${nom} ne marque pas et reste à ${v.reste}`;
  const fait = v.marque === 180 ? `180 ${de(nom)}` : `${nom} marque ${pts(v.marque)}`;
  return r0 === r1 ? `${fait} : ${r0} partout` : `${fait}, reste ${v.reste}`;
};

const situation = (match, noms) => {
  const score = match.joueurs.map((j) => j.manches), meneur = score[0] > score[1] ? 0 : 1;
  return score[0] !== score[1] ? `${noms[meneur]} mène ${scoreDe(score, meneur)}` : score[0] > 0 ? `${compte(score[0], "manche")} partout` : null;
};
const enjeu = (match, noms) => {
  const { chances, manche, auTour, derniere, joueurs } = match, score = joueurs.map((j) => j.manches), prefixe = manche.decisive ? "Manche décisive : " : "";
  if (chances) {
    const i = chances.joueur, quoi = chances.match ? "gagner le match" : score[i] + 1 === score[1 - i] ? "égaliser" : "gagner la manche";
    return `${prefixe}${noms[i]} peut ${quoi} sur cette volée`;
  }
  const debut = derniere?.finition || match.manches[match.manches.length - 1]?.terminee;
  if (manche.decisive && debut) return `La manche ${manche.numero} décidera du match`;
  if (manche.decisive && joueurs.every((j) => j.resteConnu)) return `${prefixe}${noms[0]} a ${compte(joueurs[0].reste, "point")} à fermer, ${noms[1]} ${joueurs[1].reste}`;
  if (manche.decisive) return "Manche décisive";
  if (derniere?.finition) return auTour === null ? null : `À ${noms[auTour]} de commencer la manche ${manche.numero}`;
  return situation(match, noms) || (auTour === null ? null : `À ${noms[auTour]} de jouer`);
};

// Une ou deux phrases courtes : la dernière action, puis l'enjeu.
export const phrase = (match) => {
  const noms = nomsDe(match), { etape, resultat, derniere, auTour, joueurs } = match, score = joueurs.map((j) => j.manches);
  const ecrire = (...morceaux) => { const l = morceaux.filter(Boolean); return l.length ? `${l.join(". ")}.` : ""; };
  if (etape === "fini") {
    const g = resultat.gagnant;
    if (resultat.raison === "annulation") return "Match annulé.";
    if (resultat.raison === "egalite") return `Match nul, ${scoreDe(score, 0)}.`;
    if (resultat.raison === "abandon") return ecrire(`${noms[g]} gagne par abandon`, score[0] + score[1] > 0 && `Score à l'arrêt : ${scoreDe(score, 0)}`);
    const fin = derniere?.finition && derniere.joueur === g ? `${noms[g]} termine à ${derniere.marque} et gagne le match` : `${noms[g]} gagne le match`;
    return ecrire(match.format.manches === 1 ? fin : `${fin} ${scoreDe(score, g)}`);
  }
  if (etape === "interrompu") {
    const meneur = score[0] > score[1] ? 0 : 1;
    return ecrire("Retransmission interrompue", score[0] !== score[1] ? `${noms[meneur]} menait ${scoreDe(score, meneur)}` : score[0] > 0 && `Dernier score connu : ${scoreDe(score, 0)}`);
  }
  if (etape === "attente") return auTour === null ? "En attente de la première volée." : `${noms[auTour]} lance en premier.`;
  return ecrire(action(match, noms), enjeu(match, noms)) || "Match en cours.";
};
