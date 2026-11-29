import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv, toCsvRow } from "../../scripts/csv.mjs";
import { lignesAffichees, appliquerLignes, COLONNES_SIMPLES } from "../../scripts/photos-csv.mjs";

const PHOTOS = [
  { reference: "P001", source_filename: "a.jpeg", title: "a", description: "", location: "", shot_date: "", tags: [], chapter: "Fera", featured: true, edition_size: 1, remaining_large: 1 },
  { reference: "P002", source_filename: "b.jpeg", title: "b", description: "", location: "", shot_date: "", tags: [], chapter: "Reserve", featured: false, edition_size: 1, remaining_large: 1 },
  { reference: "P003", source_filename: "c.jpeg", title: "c", description: "texte", location: "Islande", shot_date: "2025-01-02", tags: ["glace", "mer"], chapter: "Aqua", featured: false, edition_size: 3, remaining_large: 3 },
  { reference: "P004", source_filename: "d.jpeg", title: "d", description: "", location: "", shot_date: "", tags: [], chapter: "", featured: false, edition_size: 1, remaining_large: 1 },
];
const ORDRE = ["Aqua", "Terra", "Ignis", "Aer", "Fera", "Homo", "Reserve"];

test("lignesAffichees exclut les chapitres masqués et suit l'ordre du site", () => {
  const lignes = lignesAffichees(PHOTOS, ["Reserve"], ORDRE);
  assert.deepEqual(lignes.map((l) => l.reference), ["P003", "P001", "P004"]);
  assert.equal(lignes[0].chapitre, "Aqua");
  assert.equal(lignes[0].fichier, "c.jpeg");
  assert.equal(lignes[0].tags, "glace, mer");
  assert.equal(lignes[2].chapitre, "Autres");
});

test("colonnes simples : pas de chapter, featured ni edition_size", () => {
  assert.deepEqual(COLONNES_SIMPLES, ["reference", "fichier", "chapitre", "title", "description", "location", "shot_date", "tags"]);
});

test("appliquerLignes ne touche pas aux champs dont la colonne est absente", () => {
  const photos = structuredClone(PHOTOS);
  const bilan = appliquerLignes(photos, [{ reference: "P001", title: "Glacier", description: "Un glacier.", tags: "glace; mer" }]);
  const p = photos[0];
  assert.equal(p.title, "Glacier");
  assert.equal(p.description, "Un glacier.");
  assert.deepEqual(p.tags, ["glace", "mer"]);
  assert.equal(p.chapter, "Fera");
  assert.equal(p.featured, true);
  assert.equal(p.edition_size, 1);
  assert.equal(p.location, "", "colonne absente : inchangé");
  assert.equal(bilan.mises_a_jour, 1);
});

test("appliquerLignes conserve les paragraphes et normalise les fins de ligne Windows", () => {
  const photos = structuredClone(PHOTOS);
  appliquerLignes(photos, [{ reference: "P001", description: "Premier paragraphe.\r\n\r\nDeuxième paragraphe.\nTroisième ligne." }]);
  assert.equal(photos[0].description, "Premier paragraphe.\n\nDeuxième paragraphe.\nTroisième ligne.");
});

test("appliquerLignes : cellule vide d'une colonne présente efface la valeur, sauf le titre", () => {
  const photos = structuredClone(PHOTOS);
  appliquerLignes(photos, [{ reference: "P003", title: "", description: "", location: "", shot_date: "", tags: "" }]);
  const p = photos[2];
  assert.equal(p.title, "c", "un titre vide ne remplace pas le titre");
  assert.deepEqual([p.description, p.location, p.shot_date, p.tags], ["", "", "", []]);
});

test("appliquerLignes : référence inconnue signalée, colonnes d'information ignorées", () => {
  const photos = structuredClone(PHOTOS);
  const bilan = appliquerLignes(photos, [{ reference: "P999", title: "x" }, { reference: "P004", chapitre: "Aqua", fichier: "zzz", title: "Nom" }]);
  assert.equal(bilan.inconnues.length, 1);
  assert.equal(photos[3].chapter, "");
  assert.equal(photos[3].source_filename, "d.jpeg");
  assert.equal(photos[3].title, "Nom");
});

test("appliquerLignes : la colonne chapter complète reste prise en compte", () => {
  const photos = structuredClone(PHOTOS);
  const bilan = appliquerLignes(photos, [{ reference: "P004", chapter: "Terra", featured: "oui", edition_size: "3" }]);
  assert.equal(photos[3].chapter, "Terra");
  assert.equal(photos[3].featured, true);
  assert.equal(photos[3].edition_size, 3);
  assert.equal(bilan.messages.length, 0);
  appliquerLignes(photos, [{ reference: "P004", chapter: "Inconnu" }]);
  assert.equal(photos[3].chapter, "Terra", "chapitre inconnu ignoré");
});

test("CSV : séparateur ; détecté, BOM ignoré, accents et retours à la ligne conservés", () => {
  const texte = "﻿reference;title;description\nP001;Été;\"ligne 1\nligne 2; suite\"\n";
  assert.deepEqual(parseCsv(texte), [{ reference: "P001", title: "Été", description: "ligne 1\nligne 2; suite" }]);
});

test("CSV : séparateur , toujours accepté et toCsvRow protège le séparateur choisi", () => {
  assert.deepEqual(parseCsv("reference,title\nP001,Mer\n"), [{ reference: "P001", title: "Mer" }]);
  assert.equal(toCsvRow(["a;b", "c"], ";"), '"a;b";c');
  assert.equal(toCsvRow(["a;b", "c"]), "a;b,c");
});
