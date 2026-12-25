// La vraie photo du joueur, sinon ses initiales.
export const initiales = (pseudo) => {
  const mots = String(pseudo || "").trim().split(/[\s._-]+/).filter(Boolean);
  if (!mots.length) return "?";
  return (mots.length > 1 ? [...mots[0]][0] + [...mots[1]][0] : [...mots[0]].slice(0, 2).join("")).toUpperCase();
};

export const Avatar = ({ joueur, children }) => (
  <span className="rf-avatar">
    <span>{joueur?.photo ? <img src={joueur.photo} alt=""/> : <span aria-hidden="true">{initiales(joueur?.pseudo)}</span>}</span>
    {children}
  </span>
);
