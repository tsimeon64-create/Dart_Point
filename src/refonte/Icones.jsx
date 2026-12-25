// Deux dessins que lucide n'a pas. Décoratifs : le nom est porté par le texte à côté.
export const Sifflet = ({ size = 34 }) => (
  <svg width={size} height={size * 0.72} viewBox="0 0 50 36" aria-hidden="true" focusable="false">
    <defs><linearGradient id="rf-or" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFE08A"/><stop offset=".55" stopColor="#F5BB43"/><stop offset="1" stopColor="#A86C12"/></linearGradient></defs>
    <path d="M20 6h26a3 3 0 0 1 3 3v7a3 3 0 0 1-2.4 2.9L33 21.6A15 15 0 1 1 20 6Z" fill="url(#rf-or)"/>
    <circle cx="18" cy="20" r="6.5" fill="#17171F" opacity=".82"/>
    <path d="M27 6h7v6l-7 2z" fill="#17171F" opacity=".82"/>
    <circle cx="7.5" cy="8" r="3.4" fill="none" stroke="#F5BB43" strokeWidth="2.2"/>
  </svg>
);

export const Flechettes = ({ size = 24 }) => {
  const une = <path d="M3 21l7.2-7.2M9.4 13l1.6 1.6 5-5-1.6-1.6zM15.2 7.2l-.4-3.4L18.4.6l1.2 3.8 3.8 1.2-3.2 3.6-3.4-.4z" fill="currentColor" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>;
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{une}<g transform="matrix(-1 0 0 1 24 0)">{une}</g></svg>;
};
