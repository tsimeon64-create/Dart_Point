// ── DÉFIS DU JOUR ──────────────────────────────────────────────────────────────
// Les deux défis quotidiens : Finish Speedrun et Scoreur Speedrun, une tentative chacun par jour.
// Le compte vient de la BASE (et pas du téléphone) : juste même en changeant d'appareil. Une
// tentative abandonnée compte comme faite, puisqu'elle ne peut pas être rejouée.
//
// ⚠️ Les deux jeux n'écrivent pas la même date : le Finish en heure UTC (getToday,
// AppChronoFinish.jsx), le Scoreur en heure du téléphone (todayLocal, AppChronoScoreur.jsx).
// Entre minuit et 1 h ou 2 h du matin en France, elles diffèrent.
const deux = (n) => String(n).padStart(2, "0");
export const jourFinish = (d = new Date()) => d.toISOString().split("T")[0];
export const jourScoreur = (d = new Date()) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;

export const DEFIS = [
  { cle: "finish",  table: "chrono_finish_scores",  jour: jourFinish },
  { cle: "scoreur", table: "chrono_scoreur_scores", jour: jourScoreur },
];
export const NB_DEFIS = DEFIS.length;

// → { finish: null | { statut, temps_ms }, scoreur: … }. Une lecture ratée lève une erreur :
// l'écran dit que le compte est indisponible, il n'invente pas un « 0/2 ».
export const lireMesDefis = async (lire, joueurId, maintenant = new Date()) => {
  const lignes = await Promise.all(DEFIS.map((d) =>
    lire(`${d.table}?joueur_id=eq.${joueurId}&date_jour=eq.${d.jour(maintenant)}&select=statut,temps_ms&limit=5`)));
  const res = {};
  DEFIS.forEach((d, i) => {
    if (!Array.isArray(lignes[i])) throw new Error("lecture des défis impossible");
    res[d.cle] = lignes[i].find((l) => l.statut === "termine") || lignes[i][0] || null;
  });
  return res;
};

// Le meilleur temps du jour et le nombre de participants, pour chaque défi.
export const lireRecordsDuJour = async (lire, maintenant = new Date()) => {
  const res = {};
  await Promise.all(DEFIS.map(async (d) => {
    const jour = d.jour(maintenant);
    const [record, tous] = await Promise.all([
      lire(`${d.table}?date_jour=eq.${jour}&statut=eq.termine&temps_ms=gt.0&order=temps_ms.asc&limit=1&select=temps_ms,joueur_pseudo`),
      lire(`${d.table}?date_jour=eq.${jour}&select=id`),
    ]);
    res[d.cle] = { record: record?.[0] || null, participants: Array.isArray(tous) ? tous.length : 0 };
  }));
  return res;
};

export const nbFaits = (mes) => (mes ? DEFIS.filter((d) => mes[d.cle]).length : 0);

export const texteRestants = (faits, total = NB_DEFIS) => {
  const reste = Math.max(0, total - faits);
  if (reste === 0) return "Tous relevés aujourd'hui";
  return `${reste} défi${reste > 1 ? "s" : ""} à relever`;
};

export const texteTemps = (ms) => {
  if (!(ms > 0)) return "—";
  const t = Math.floor(ms / 100), m = Math.floor(t / 600), s = Math.floor(t / 10) % 60;
  return m > 0 ? `${m} min ${deux(s)},${t % 10} s` : `${s},${t % 10} s`;
};
