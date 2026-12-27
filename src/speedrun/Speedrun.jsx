// ── UN SPEEDRUN DU JOUR, DU DÉBUT À LA FIN ─────────────────────────────────────
// Préparation → décompte → partie → bilan, sur la même page. Revenir sur la page remet le bilan : il vient
// de la base, ou du téléphone tant que l'envoi n'est pas fini. Styles : speedrun.css, préfixe sr-.
import { useCallback, useEffect, useRef, useState } from "react";
import { Attente, Panne, useEnvoi, useVivant } from "../profil/Composants";
import { Bilan, Utilisee } from "./Bilan";
import { Course } from "./Course";
import { Ecran, VersLibre } from "./Pieces";
import { Preparation } from "./Preparation";
import { bilanDe } from "./resume.js";
import { noterCourse } from "./enCours.js";
import { PASSAGE, sortiesDuJour } from "./finish.js";
import { JEUX } from "./jeux.js";
import { lireClassement, lireRecord, sinon } from "./lectures.js";
import { abandonner, enregistrer, gainInscrit, lireTentative, marquerVu, oublierDoute, partir, resultatLocal, suivre, terminer } from "./partie.js";
import { voleesDuJour } from "./scoreur.js";

const termine = (l) => l?.statut === "termine" && Number(l.temps_ms) > 0;
const etatLocal = (e) => ({ etat: e.fini ? "ok" : "envoi", e });
const SOUCIS = {
  jour: "Un nouveau défi vient de commencer : relis la règle, puis démarre.",
  sure: "Le défi n'a pas pu démarrer. Vérifie ta connexion : ta tentative n'est pas consommée.",
  doute: "La connexion a coupé pendant le départ. Réessaie quand elle revient : si ta tentative est déjà partie, tu la retrouves sans la perdre.",
};

// `onDrix(score)` : le nouveau total, dès que la base l'a confirmé.
export const Speedrun = ({ cle, joueur, aller, auxDefis, onDrix }) => {
  const J = JEUX[cle], id = joueur?.id ?? null, vivant = useVivant();
  const [jour, setJour] = useState(() => J.jour()), [aujourdhui, setAujourdhui] = useState(jour);
  const [fin, setFin] = useState(() => { const e = id && resultatLocal(cle, id, jour); return e ? etatLocal(e) : null; });
  const [lu, setLu] = useState({ etat: "charge" }), [course, setCourse] = useState(null), [souci, setSouci] = useState(null);
  const [envoi, envoyer] = useEnvoi(), demande = useRef(0);

  const lire = useCallback(() => {
    const n = ++demande.current, garder = (f) => { if (n === demande.current) f(); };
    const autre = JEUX[J.autre];
    (id ? lireTentative(cle, id, jour) : Promise.resolve(null)).then((ligne) => garder(() => setLu((x) => ({ ...x, etat: "ok", ligne }))), () => garder(() => setLu((x) => (x.etat === "ok" ? x : { ...x, etat: "panne" }))));
    // Le reste arrive à son rythme, et manque sans gêner.
    sinon(lireClassement(cle, jour)).then((classement) => garder(() => setLu((x) => ({ ...x, classement }))));
    if (id) {
      sinon(lireRecord(cle, id, jour)).then((record) => garder(() => setLu((x) => ({ ...x, record }))));
      sinon(lireTentative(autre.cle, id, autre.jour())).then((l) => garder(() => setLu((x) => ({ ...x, autreLibre: l === null }))));
    }
  }, [cle, id, jour, J]);
  // Relu aussi dès que mon temps est enregistré : ma place au classement en dépend.
  const range = fin?.etat === "ok";
  useEffect(() => { lire(); }, [lire, range]);

  // Le résultat encore sur ce téléphone : on suit son envoi, et on le relance s'il attendait.
  const nom = fin?.e.nom ?? null;
  useEffect(() => {
    if (!nom) return undefined;
    const sortir = suivre(nom, (r) => setFin({ etat: r.etat, e: r.e }));
    if (!resultatLocal(cle, id, jour)?.fini) enregistrer(nom);
    return sortir;
  }, [nom]); // eslint-disable-line react-hooks/exhaustive-deps
  const score = fin?.e.drix.fait ? fin.e.drix.apres : null;
  // Le nouveau total ne vaut qu'au moment où les +5 arrivent : rouvrir le bilan plus tard ne doit pas remettre l'ancien.
  const attendus = useRef(!!fin && !fin.e.drix.fait);
  useEffect(() => { if (score && attendus.current) { attendus.current = false; onDrix?.(score); } }, [score]); // eslint-disable-line react-hooks/exhaustive-deps

  // Le jour a changé : la préparation suit toute seule ; un bilan reste affiché et propose le nouveau défi.
  useEffect(() => {
    const voir = () => { if (document.visibilityState === "visible") setAujourdhui(J.jour()); };
    const t = setInterval(voir, 20000); document.addEventListener("visibilitychange", voir);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", voir); };
  }, [J]);
  const changerDeJour = useCallback((j) => { const e = id && resultatLocal(cle, id, j); attendus.current = !!e && !e.drix.fait; setAujourdhui(j); setJour(j); setFin(e ? etatLocal(e) : null); setLu({ etat: "charge" }); setSouci(null); }, [cle, id]);
  const ouvert = !course && !fin && lu.etat === "ok" && !lu.ligne;
  useEffect(() => { if (ouvert && !envoi && aujourdhui !== jour) changerDeJour(aujourdhui); }, [ouvert, envoi, aujourdhui, jour, changerDeJour]);

  // Les +5 d'un bilan relu dans la base (autre téléphone) : sont-ils bien dans l'historique ?
  const ligneFinie = !fin && termine(lu.ligne);
  useEffect(() => {
    if (!ligneFinie || !id) return undefined;
    let ok = true; gainInscrit(cle, id, jour).then((oui) => { if (ok) setLu((x) => ({ ...x, inscrit: oui })); });
    return () => { ok = false; };
  }, [ligneFinie, cle, id, jour]);

  const demarrer = () => envoyer(async () => {
    setSouci(null);
    const j = J.jour();
    if (j !== jour) { changerDeJour(j); setSouci(SOUCIS.jour); return; }
    try {
      const r = await partir(cle, joueur, j);
      if (!vivant.current) return;   // parti ailleurs pendant l'attente : la tentative, jamais vue, l'attend
      if (r.deja) { setLu((x) => ({ ...x, ligne: r.deja })); return; }
      oublierDoute(cle, id, j); noterCourse(true);
      setCourse({ jour: j, ligne: r.ligne, exercice: cle === "finish" ? sortiesDuJour(j) : voleesDuJour(j) });
    } catch (x) { setSouci(x.sure ? SOUCIS.sure : SOUCIS.doute); }
  });
  const finir = (resultat) => {
    const { e } = terminer(cle, joueur, course.jour, course.ligne, resultat);
    attendus.current = true;
    noterCourse(false);
    // Un instant pour voir la dernière réponse juste : ce temps est déjà compté au Finish.
    setTimeout(() => { if (!vivant.current) return; window.scrollTo(0, 0); setFin(etatLocal(resultatLocal(cle, id, course.jour) || e)); setCourse(null); }, cle === "finish" ? PASSAGE : 350);
  };
  const quitter = (ou, parti = false) => {
    noterCourse(false);
    abandonner(cle, course.ligne, ou);
    if (!parti) auxDefis();
  };

  if (course) return <Course cle={cle} exercice={course.exercice} onFini={finir} onQuitter={quitter}/>;
  const suite = { cle, jour, joueur, aller, auxDefis, classement: lu.classement, record: lu.record, autreLibre: lu.autreLibre, nouveau: aujourdhui !== jour, onNouveau: () => changerDeJour(J.jour()) };
  // Un autre temps, déjà enregistré ailleurs, l'emporte sur celui de ce téléphone.
  if (fin && !fin.e.autre) return <Bilan key={fin.e.nom} {...suite} b={bilanDe(cle, jour, fin.e.corps)} envoi={fin.etat} vu={fin.e.vu} onVu={() => marquerVu(fin.e)} onReessayer={() => enregistrer(fin.e.nom)}/>;
  if (termine(lu.ligne)) return <Bilan {...suite} b={bilanDe(cle, jour, lu.ligne)} envoi="ok" vu onVu={() => {}} inscrit={lu.inscrit} autreTemps={!!fin?.e.autre}/>;
  if (lu.ligne) return <Utilisee {...suite}><VersLibre aller={aller}/></Utilisee>;
  if (lu.etat === "ok") return <Preparation {...suite} enCours={envoi} souci={souci} onDemarrer={demarrer}/>;
  return <Ecran cle={cle}><h1 className="sr-titre" tabIndex={-1}>{J.nom}</h1>{lu.etat === "panne" ? <Panne texte="Impossible de savoir si tu as déjà joué aujourd'hui. Ta tentative est intacte." onReessayer={() => { setLu({ etat: "charge" }); lire(); }}/> : <Attente hauteurs={[260, 60, 180]} texte="Chargement du défi…"/>}</Ecran>;
};
