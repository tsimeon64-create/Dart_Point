// ── UN PANNEAU PAR-DESSUS LE JEU ───────────────────────────────────────────────
// Une vraie boîte de dialogue : elle prend le clavier, Échap et le « Retour » du téléphone la quittent
// par `onFermer`. Rien ne se valide tout seul : le focus arrive sur le panneau, jamais sur un bouton,
// et le doigt qui se lève de la touche « OK » ne peut rien toucher dedans.
import { useEffect, useId, useRef } from "react";
import { inscrireFenetre } from "../../profil/memoire.js";
import { useGarde } from "./Touche";

export const Panneau = ({ titre, onFermer, classe = "", garde = true, children }) => {
  const ref = useRef(null), id = useId(), fermer = useRef(onFermer), pret = useGarde();
  useEffect(() => { fermer.current = onFermer; });
  useEffect(() => {
    const avant = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    const touche = (e) => {
      if (document.querySelector("[role=alertdialog]")) return;   // une question est posée par-dessus
      if (e.key === "Escape") { e.preventDefault(); fermer.current(); return; }
      if (e.key !== "Tab" || !ref.current) return;
      const l = [...ref.current.querySelectorAll("button:not(:disabled), [tabindex='0']")].filter((x) => !x.closest("[inert]"));
      const ici = document.activeElement, bord = e.shiftKey ? l[0] : l[l.length - 1];
      if (ici === bord || ici === ref.current || !ref.current.contains(ici)) { e.preventDefault(); (e.shiftKey ? l[l.length - 1] : l[0])?.focus(); }
    };
    document.addEventListener("keydown", touche);
    const sortir = inscrireFenetre(() => fermer.current());
    return () => { sortir(); document.removeEventListener("keydown", touche); avant?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div ref={ref} className={`rf sc-panneau ${classe}`} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
      onClickCapture={(e) => { if (garde && !pret()) { e.preventDefault(); e.stopPropagation(); } }}>
      <div className="sc-panneau-corps"><h2 className="du-titre" id={id}>{titre}</h2>{children}</div>
    </div>
  );
};
