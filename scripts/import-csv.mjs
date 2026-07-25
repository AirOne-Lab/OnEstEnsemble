#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv } from "./csv.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PHOTOS_JSON = path.join(ROOT, "data", "photos.json");
const CHAPTERS = ["Aqua", "Terra", "Ignis", "Aer", "Fera", "Homo", "Reserve"];

const csvPath = process.argv[2];
if (!csvPath) {
  console.log(`Usage : node scripts/import-csv.mjs <fichier.csv>

Colonnes attendues : reference,title,description,location,shot_date,tags,chapter,featured,edition_size
- tags : plusieurs tags séparés par ";"
- chapter : un des chapitres (${CHAPTERS.join(", ")}), ou vide
- featured : "oui" pour mettre en avant dans la section Selection (en plus de
  son chapitre, pas à la place), vide sinon
- edition_size : laisser vide pour ne pas toucher au stock ; sinon 1 ou 3
  (met aussi à jour remaining_large en conséquence — à utiliser uniquement
  pour la saisie initiale, pas pour une vente).`);
  process.exit(1);
}

const photos = JSON.parse(fs.readFileSync(PHOTOS_JSON, "utf8"));
const rows = parseCsv(fs.readFileSync(path.resolve(csvPath), "utf8"));

let updated = 0;
let notFound = 0;

for (const row of rows) {
  const photo = photos.find((p) => p.reference === row.reference);
  if (!photo) {
    console.log(`Référence inconnue, ignorée : ${row.reference}`);
    notFound++;
    continue;
  }

  if (row.title) photo.title = row.title;
  photo.description = row.description || "";
  photo.location = row.location || "";
  photo.shot_date = row.shot_date || "";
  photo.tags = row.tags ? row.tags.split(";").map((t) => t.trim()).filter(Boolean) : [];

  if (row.chapter && !CHAPTERS.includes(row.chapter)) {
    console.log(`chapter inconnu "${row.chapter}" pour ${row.reference} (attendu : ${CHAPTERS.join(", ")}), ignoré.`);
  } else {
    photo.chapter = row.chapter || "";
  }

  photo.featured = /^oui$/i.test((row.featured || "").trim());

  if (row.edition_size) {
    const size = Number(row.edition_size);
    if (size === 1 || size === 3) {
      photo.edition_size = size;
      photo.remaining_large = size;
    } else {
      console.log(`edition_size invalide (doit être 1 ou 3) pour ${row.reference}, ignoré.`);
    }
  }

  updated++;
}

fs.writeFileSync(PHOTOS_JSON, JSON.stringify(photos, null, 2) + "\n");
console.log(`${updated} photo(s) mise(s) à jour depuis ${csvPath}.${notFound ? ` ${notFound} référence(s) ignorée(s).` : ""}`);
