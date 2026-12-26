// La photo d'une publication : jamais déformée ni coupée, une place réservée, et le plein écran.
import { useState } from "react";
import { Fenetre } from "../profil/Composants";
import { taillePhoto } from "./taillePhoto.js";

const formes = new Map();   // au retour d'un profil, la carte garde sa hauteur : la page ne bouge pas
const cadre = ({ l, h }) => Math.min(2.2, Math.max(0.8, l / h));
const formeDe = (id, src) => { if (!formes.has(id)) { const t = taillePhoto(src); if (t) formes.set(id, cadre(t)); } return formes.get(id) || 4 / 3; };
export const Photo = ({ id, src, auteur }) => {
  const [forme, setForme] = useState(() => formeDe(id, src)), [grand, setGrand] = useState(false), [panne, setPanne] = useState(false);
  if (panne) return <p className="cp-photo-panne pf-leg">Cette photo n'est plus disponible.</p>;
  const charger = (e) => { const { naturalWidth: l, naturalHeight: h } = e.currentTarget; if (l && h) { const f = cadre({ l, h }); formes.set(id, f); setForme(f); } };
  return (<>
    <button type="button" className="cp-photo" style={{ aspectRatio: forme }} onClick={() => setGrand(true)} aria-label={`Agrandir la photo de ${auteur}`}>
      <img src={src} alt="" loading="lazy" decoding="async" onLoad={charger} onError={() => setPanne(true)}/>
    </button>
    {grand && <Fenetre titre={`Photo de ${auteur}`} classe="cp-plein" onFermer={() => setGrand(false)}><img src={src} alt={`Photo publiée par ${auteur}`}/></Fenetre>}
  </>);
};
