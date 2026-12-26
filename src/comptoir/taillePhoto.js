// ── LARGEUR ET HAUTEUR D'UNE PHOTO, SANS LA DESSINER ───────────────────────────
// Les photos du fil sont écrites en base64 dans la publication : leurs dimensions sont au début du
// fichier. On réserve la bonne place dès le premier affichage, et la page ne saute pas.
// Rend { l, h }, ou null quand on ne sait pas (adresse web, format inconnu, fichier abîmé).
const octets = (src, n) => {
  const m = /^data:image\/[a-z+.-]+;base64,/i.exec(src || ""); if (!m) return null;
  const debut = src.slice(m[0].length, m[0].length + Math.ceil(n / 3) * 4);
  try { const t = atob(debut.slice(0, debut.length - (debut.length % 4))); return Uint8Array.from(t, (c) => c.charCodeAt(0)); } catch { return null; }
};
const texte = (o, i, n) => String.fromCharCode(...o.slice(i, i + n));
const juste = (l, h) => (l > 0 && h > 0 ? { l, h } : null);

// Un appareil photo peut ranger la photo couchée et noter « à tourner » : dans ce cas on ne devine pas.
// (Safari écrit aussi ce bloc dans les photos qu'il réduit, sans rien à tourner.)
const aTourner = (o, debut, fin) => {
  const v = new DataView(o.buffer), petit = texte(o, debut, 2) === "II";
  const ifd = debut + v.getUint32(debut + 4, petit), n = v.getUint16(ifd, petit);
  for (let i = 0; i < n && ifd + 14 + i * 12 <= fin; i++) if (v.getUint16(ifd + 2 + i * 12, petit) === 0x0112) return v.getUint16(ifd + 10 + i * 12, petit) !== 1;
  return false;
};
const jpeg = (o) => {
  const deux = (i) => (o[i] << 8) | o[i + 1];
  for (let i = 2; i + 9 < o.length;) {
    if (o[i] !== 0xff) return null;
    const m = o[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m === 0xe1 && texte(o, i + 4, 4) === "Exif" && aTourner(o, i + 10, i + 2 + deux(i + 2))) return null;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return juste(deux(i + 7), deux(i + 5));
    i += 2 + deux(i + 2);
  }
  return null;
};
const png = (o) => { const v = new DataView(o.buffer); return juste(v.getUint32(16), v.getUint32(20)); };
const webp = (o) => {
  const v = new DataView(o.buffer), genre = texte(o, 12, 4), trois = (i) => o[i] | (o[i + 1] << 8) | (o[i + 2] << 16);
  if (genre === "VP8X") return juste(trois(24) + 1, trois(27) + 1);
  if (genre === "VP8 ") return juste(v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff);
  if (genre === "VP8L") { const b = v.getUint32(21, true); return juste((b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1); }
  return null;
};

export const taillePhoto = (src) => {
  const o = octets(src, 8192); if (!o || o.length < 30) return null;
  try {
    if (o[0] === 0xff && o[1] === 0xd8) return jpeg(o);
    if (texte(o, 1, 3) === "PNG") return png(o);
    if (texte(o, 0, 4) === "RIFF" && texte(o, 8, 4) === "WEBP") return webp(o);
  } catch { /* fichier abîmé : on lit au-delà de sa fin */ }
  return null;
};
