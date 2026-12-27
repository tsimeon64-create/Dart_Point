// ── COMPTER LES INSCRITS ──────────────────────────────────────────────────────
// Une ligne de la base = une équipe (ou un joueur en simple). Une doublette, c'est deux personnes :
// l'ancien bouton écrivait « Lancer (8 joueurs) » pour 8 doublettes, donc pour 16 personnes.
// « d'Aigles », « de Cobras ».
export const deNom = (nom) => `${/^[aeiouyàâéèêëîïôûœæ]/i.test(nom) ? "d'" : "de "}${nom}`;
const nomDe = (m) => String(m?.nom || "").trim();

// Les personnes d'une équipe : seulement les places vraiment prises.
export const personnesDe = (j, doublette) => {
  if (!doublette) return [{ nom: nomDe(j) || "Joueur", id: j.joueur_id || null }];
  if (Array.isArray(j.membres)) return j.membres.filter((m) => nomDe(m)).map((m) => ({ nom: nomDe(m), id: m.id || null }));
  // Très vieux tournois : les prénoms n'étaient pas gardés à part, seulement « A & B » dans le nom.
  return nomDe(j).split(/\s+&\s+/).filter(Boolean).slice(0, 2).map((nom) => ({ nom, id: null }));
};
export const estIncomplete = (j, doublette) => !!doublette && personnesDe(j, doublette).length < 2;

export const compterInscrits = (joueurs, format) => {
  const doublette = format === "doublette", vus = new Set(); let personnes = 0;
  joueurs.forEach((j) => personnesDe(j, doublette).forEach((p) => { if (p.id) { if (vus.has(String(p.id))) return; vus.add(String(p.id)); } personnes++; }));
  const incompletes = joueurs.filter((j) => estIncomplete(j, doublette));
  return { doublette, equipes: joueurs.length, personnes, incompletes, completes: joueurs.length - incompletes.length };
};

export const pluriel = (n, mot, plusieurs = `${mot}s`) => `${n} ${n > 1 ? plusieurs : mot}`;
export const direEquipes = (n, doublette) => (doublette ? pluriel(n, "doublette") : pluriel(n, "joueur"));
// « 8 doublettes · 16 joueurs », « 1 joueur », « Aucun inscrit »
export const direInscrits = (c) => (!c.equipes ? "Aucun inscrit" : c.doublette ? `${pluriel(c.equipes, "doublette")} · ${pluriel(c.personnes, "joueur")}` : pluriel(c.equipes, "joueur"));
