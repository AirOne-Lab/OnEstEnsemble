// Passage entre data/photos.json et le tableur : lignes à éditer, puis application des lignes éditées.

export const COLONNES_SIMPLES = ["reference", "fichier", "chapitre", "title", "description", "location", "shot_date", "tags"];
const AUTRES = "Autres";

export function lignesAffichees(photos, chapitresMasques, ordreChapitres) {
  const rang = (p) => {
    const i = ordreChapitres.indexOf(p.chapter);
    return i === -1 ? ordreChapitres.length : i;
  };
  return photos
    .filter((p) => !chapitresMasques.includes(p.chapter))
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rang(a.p) - rang(b.p) || a.i - b.i)
    .map(({ p }) => ({
      reference: p.reference,
      fichier: p.source_filename || "",
      chapitre: ordreChapitres.includes(p.chapter) ? p.chapter : AUTRES,
      title: p.title || "",
      description: p.description || "",
      location: p.location || "",
      shot_date: p.shot_date || "",
      tags: (p.tags || []).join(", "),
    }));
}

// Ne modifie que les champs dont la colonne existe dans le fichier : un tableur simplifié
// (sans chapter, featured ni edition_size) ne peut donc rien effacer d'autre.
export function appliquerLignes(photos, lignes, chapitresValides = ["Aqua", "Terra", "Ignis", "Aer", "Fera", "Homo", "Reserve"]) {
  const bilan = { mises_a_jour: 0, inconnues: [], messages: [] };
  for (const ligne of lignes) {
    const photo = photos.find((p) => p.reference === ligne.reference);
    if (!photo) {
      bilan.inconnues.push(ligne.reference);
      continue;
    }
    const present = (colonne) => colonne in ligne;
    if (present("title") && ligne.title) photo.title = ligne.title;
    for (const champ of ["description", "location", "shot_date"]) {
      if (present(champ)) photo[champ] = (ligne[champ] || "").replace(/\r\n?/g, "\n");
    }
    if (present("tags")) photo.tags = ligne.tags.split(/[;,]/).map((t) => t.trim()).filter(Boolean);
    if (present("chapter")) {
      if (ligne.chapter && !chapitresValides.includes(ligne.chapter)) {
        bilan.messages.push(`chapter inconnu "${ligne.chapter}" pour ${ligne.reference}, ignoré.`);
      } else {
        photo.chapter = ligne.chapter || "";
      }
    }
    if (present("featured")) photo.featured = /^oui$/i.test(ligne.featured.trim());
    if (present("edition_size") && ligne.edition_size) {
      const taille = Number(ligne.edition_size);
      if ([1, 3, 5].includes(taille)) {
        photo.edition_size = taille;
        photo.remaining_large = taille;
      } else {
        bilan.messages.push(`edition_size invalide (doit être 1, 3 ou 5) pour ${ligne.reference}, ignoré.`);
      }
    }
    bilan.mises_a_jour++;
  }
  return bilan;
}
