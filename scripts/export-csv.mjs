#!/usr/bin/env node
// Tableau à compléter dans Excel / Numbers / Google Sheets.
//   node scripts/export-csv.mjs              photos affichées sur le site, colonnes simples
//   node scripts/export-csv.mjs --complet    toutes les photos, avec chapter, featured, edition_size
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { toCsvRow } from "./csv.mjs";
import { COLONNES_SIMPLES, lignesAffichees } from "./photos-csv.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PHOTOS_JSON = path.join(ROOT, "data", "photos.json");
const CHAPITRES = ["Aqua", "Terra", "Ignis", "Aer", "Fera", "Homo", "Reserve"];
const ENTETE_COMPLET = ["reference", "title", "description", "location", "shot_date", "tags", "chapter", "featured", "edition_size"];

const args = process.argv.slice(2);
const complet = args.includes("--complet");
const sortie = path.resolve(args.find((a) => !a.startsWith("--")) || "data/photos-import.csv");
const photos = JSON.parse(fs.readFileSync(PHOTOS_JSON, "utf8"));

function chapitresMasques() {
  const fenetre = {};
  new Function("window", fs.readFileSync(path.join(ROOT, "js", "config.js"), "utf8"))(fenetre);
  return fenetre.CONFIG?.HIDDEN_CHAPTERS || [];
}

let contenu;
let nombre;
if (complet) {
  const lignes = [toCsvRow(ENTETE_COMPLET)];
  for (const p of photos) {
    lignes.push(toCsvRow([p.reference, p.title, p.description, p.location, p.shot_date, (p.tags || []).join(";"),
      p.chapter, p.featured ? "oui" : "", p.edition_size]));
  }
  contenu = lignes.join("\n") + "\n";
  nombre = photos.length;
} else {
  const lignes = lignesAffichees(photos, chapitresMasques(), CHAPITRES);
  // Séparateur « ; » et BOM : s'ouvre correctement dans Excel en français et dans Numbers.
  contenu = "﻿" + [toCsvRow(COLONNES_SIMPLES, ";"), ...lignes.map((l) => toCsvRow(COLONNES_SIMPLES.map((c) => l[c]), ";"))].join("\n") + "\n";
  nombre = lignes.length;
}

fs.writeFileSync(sortie, contenu);
console.log(`Export terminé : ${sortie} (${nombre} photos${complet ? "" : " affichées sur le site"})`);
console.log("Ouvrez ce fichier dans Excel / Numbers / Google Sheets, complétez les colonnes, puis réimportez avec :");
console.log(`  node scripts/import-csv.mjs ${path.relative(ROOT, sortie)}`);
